import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { randomUUID, createHash } from "node:crypto";
import {
  airports,
  locks,
  flights,
  users,
  bookings,
  tickets,
  events,
  sessions,
  token,
  dev,
  now,
  hash,
  searches,
} from "@/services/db";
import {
  selection,
  criteria,
  move,
  defaults,
  profile,
  signals,
  airport,
} from "@/lib/model";
import {
  inventory,
  issueQuote,
  commit,
  insist,
  payload,
  windowHours,
} from "@/services/booking";
import { roll } from "@/services/schedule";
import { scenarios } from "@/lib/replays";
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
const localDev =
  dev &&
  /^mongodb:\/\/(localhost|127\.0\.0\.1):/.test(process.env.MONGODB_URI || "");
const id = z.string().min(1).max(100);
async function handle(req: NextRequest) {
  insist(
    req.headers.get("content-type") === "application/json" &&
      (!req.headers.get("origin") ||
        new URL(req.headers.get("origin")!).host === req.headers.get("host")),
    "Invalid origin.",
  );
  const raw = await req.text();
  insist(raw.length < 32000, "Request too large.");
  const body = JSON.parse(raw),
    op = body.op;
  const jar = await cookies(),
    key = digest(jar.get("tw")?.value || "");
  const session = await sessions.findOne({
    _id: key,
    expires: { $gt: new Date() },
  });
  const u =
    session && (dev || !session.owner.startsWith("demo"))
      ? await users.findOne({ _id: session.owner })
      : null;
  async function login(owner: string, recovery?: string) {
    const value = token(),
      expires = new Date(Date.now() + 604800000);
    if (session) await sessions.deleteOne({ _id: key });
    await sessions.insertOne({ _id: digest(value), owner, expires });
    jar.set("tw", value, {
      httpOnly: true,
      sameSite: "lax",
      secure:
        process.env.NODE_ENV === "production" &&
        req.nextUrl.protocol === "https:",
      expires,
      path: "/",
    });
    return { recovery };
  }
  if (op === "init") {
    return {
      ports: await airports.find().sort({ name: 1 }).toArray(),
      user: u
        ? {
            _id: u._id,
            email: u.email,
            profile: u.profile,
            balance: u.balance,
            admin: u.admin,
            history: u.history,
            recent: u.recent,
            draft: u.draft,
          }
        : null,
      dev: localDev,
      now: now(),
      windowHours,
    };
  }
  if (op === "logout") {
    await sessions.deleteOne({ _id: key });
    jar.delete("tw");
    return true;
  }
  if (["login", "register", "reset"].includes(op)) {
    const email = z.email().max(160).parse(body.email).toLowerCase(),
      password = z.string().min(8).max(128).parse(body.password);
    const account = await users.findOne({ email });
    const salt = token(),
      recovery = token();
    if (op === "register") {
      insist(!account, "Account already exists.");
      const _id = randomUUID();
      await users.insertOne({
        _id,
        email,
        hash: await hash(password, salt),
        salt,
        recovery: digest(recovery),
        admin: false,
        balance: 24850,
        history: [
          {
            at: new Date().toISOString(),
            miles: 24850,
            reason: "Welcome miles",
          },
        ],
        profile: defaults,
        recent: [],
      });
      return login(_id, recovery);
    }
    if (op === "reset") {
      insist(
        account && account.recovery === digest(id.parse(body.code)),
        "Invalid recovery code.",
      );
      const result = await users.updateOne(
        { _id: account._id, recovery: account.recovery },
        {
          $set: {
            hash: await hash(password, salt),
            salt,
            recovery: digest(recovery),
          },
        },
      );
      insist(result.modifiedCount, "Code already used.");
      await sessions.deleteMany({ owner: account._id });
      return login(account._id, recovery);
    }
    insist(
      account && account.hash === (await hash(password, account.salt)),
      "Incorrect email or password.",
    );
    return login(account._id);
  }
  if (op === "lock") {
    const s = selection.parse(body.s);
    const fs = await inventory({ ...s, lock: undefined });
    const bases = fs.map((f) => f.base);
    insist(
      JSON.stringify(bases) === JSON.stringify(body.bases),
      "Fares have changed. Refresh your selection.",
    );
    const _id = token();
    await locks.insertOne({
      _id,
      bases,
      ids: s.ids,
      expires: new Date(Date.now() + 900000),
    });
    return _id;
  }
  if (op === "lockedFlights") return inventory(selection.parse(body.s));
  if (op === "search") {
    const q = criteria.parse(body.q);
    await roll(q, new Date(now()).toISOString().slice(0, 10));
    if (u && body.record)
      await users.updateOne(
        { _id: u._id },
        { $push: { recent: { $each: [q], $position: 0, $slice: 5 } } },
      );
    if (u?.profile.consent && body.record)
      await searches.insertOne({ subject: digest(u._id), at: new Date() });
    return Promise.all(
      q.legs.map((l) =>
        flights
          .find({
            from: l.from,
            to: l.to,
            date: { $gte: move(l.date, -q.flex), $lte: move(l.date, q.flex) },
            depart: { $gt: new Date(now()).toISOString() },
            status: { $ne: "Cancelled" },
          })
          .sort({ base: 1 })
          .toArray(),
      ),
    );
  }
  if (op === "support") {
    const _id = token().slice(0, 10);
    await tickets.insertOne({
      _id,
      owner: u?._id || "",
      body: z.string().trim().min(5).max(1000).parse(body.body),
      status: "Open",
    });
    return _id;
  }
  insist(u, "Sign in to continue.");
  const owner = u._id,
    subject = digest(owner);
  if (op === "profile") {
    const p = profile.parse(body.profile);
    await users.updateOne({ _id: owner }, { $set: { profile: p } });
    return true;
  }
  if (op === "draft") {
    await users.updateOne(
      { _id: owner },
      { $set: { draft: z.string().max(24000).parse(body.draft) } },
    );
    return true;
  }
  if (op === "clear") {
    await events.deleteMany({ subject });
    await searches.deleteMany({ subject });
    await users.updateOne({ _id: owner }, { $set: { recent: [] } });
    return true;
  }
  if (op === "event") {
    insist(u.profile.consent, "Consent required.");
    const _id = z.uuid().parse(body.id),
      name = z.enum(signals).parse(body.name),
      surface = z
        .enum([
          "home",
          "search",
          "flight",
          "booking",
          "my-trips",
          "check-in",
          "help",
          "account",
          "admin",
          "cabins",
          "family",
        ])
        .parse(body.surface);
    const counts = Array.from({ length: 10 }, (_, i) => String(i));
    const allowed: Partial<Record<typeof name, string[]>> = {
      cabin_selected: ["Economy", "Premium Economy", "Business"],
      fare_selected: ["Basic", "Standard", "Flex"],
      budget_changed: ["0", "4000", "6000", "8000"],
      trip_type_changed: ["One way", "Round trip", "Multi-city"],
      seat_selected: ["Nearby", "Window", "Aisle"],
      baggage_selected: counts,
      traveller_count_changed: counts,
    };
    const value = z.enum(allowed[name] || [""]).parse(body.value);
    await events.updateOne(
      { _id },
      {
        $setOnInsert: {
          _id,
          subject,
          session: digest(key),
          name,
          surface,
          value,
          at: new Date(),
        },
      },
      { upsert: true },
    );
    return true;
  }
  if (op === "quote")
    return issueQuote(
      owner,
      payload.shape.ref.parse(body.ref),
      selection.parse(body.s),
      z.number().int().parse(body.amount),
    );
  if (op === "commit") return commit(owner, payload.parse(body));
  if (op === "trips") {
    const list = await bookings.find({ owner }).sort({ at: -1 }).toArray();
    const fs = await flights
      .find({ _id: { $in: list.flatMap((b) => b.ids) } })
      .toArray();
    return list.map((b) => ({
      ...b,
      flights: b.flights.map((f, i) => {
        const live = fs.find((x) => x._id === f._id);
        return live
          ? {
              ...live,
              taken: live.taken.filter((a) => !b.seats[i].includes(a)),
            }
          : f;
      }),
    }));
  }
  if (op === "tickets") return tickets.find({ owner }).toArray();
  insist(u.admin, "Administrator access required.");
  if (op === "admin") {
    const filter = body.term
      ? {
          _id: {
            $regex:
              "^" +
              z
                .string()
                .regex(/^[A-Za-z0-9-]{1,50}$/)
                .parse(body.term),
          },
        }
      : {};
    return {
      tickets: await tickets.find().limit(100).toArray(),
      bookings: await bookings.find().sort({ at: -1 }).limit(100).toArray(),
      flights: await flights
        .find(filter)
        .sort({ depart: 1 })
        .limit(30)
        .toArray(),
      searches: await searches.countDocuments(),
      count: await bookings.countDocuments(),
      revenue: await bookings
        .aggregate([
          { $match: { status: "Confirmed" } },
          {
            $group: {
              _id: "$price.currency",
              amount: { $sum: "$price.total" },
            },
          },
        ])
        .toArray(),
      events: localDev
        ? await events.find().sort({ at: -1 }).limit(100).toArray()
        : [],
    };
  }
  if (op === "replay" && localDev) {
    const scenario = z
      .enum(Object.keys(scenarios))
      .parse(body.scenario) as keyof typeof scenarios;
    await events.insertMany(
      scenarios[scenario].map(([name, surface, value = ""], i) => ({
        _id: randomUUID(),
        subject: "synthetic",
        session: scenario,
        at: new Date(Date.now() + i),
        name,
        surface,
        value,
      })),
    );
    return true;
  }
  if (op === "resetReplay" && localDev) {
    await events.deleteMany({ subject: "synthetic" });
    return true;
  }
  if (op === "resolve") {
    await tickets.updateOne(
      { _id: id.parse(body.id) },
      { $set: { status: "Resolved" } },
    );
    return true;
  }
  if (op === "void") {
    const r = await bookings.updateOne(
      { _id: id.parse(body.id), status: "Confirmed" },
      { $set: { status: "Review requested" } },
    );
    return !!r.modifiedCount;
  }
  if (op === "release") {
    await bookings.updateOne(
      { _id: id.parse(body.id), status: "Review requested" },
      { $set: { status: "Confirmed" } },
    );
    return true;
  }
  if (op === "airport") {
    const p = z
      .object({ _id: airport, name: id, zone: z.literal("Asia/Kolkata") })
      .parse(body);
    new Intl.DateTimeFormat("en", { timeZone: p.zone });
    await airports.replaceOne({ _id: p._id }, p, { upsert: true });
    return true;
  }
  if (op === "flight") {
    const f = z
      .object({
        _id: id,
        number: id,
        from: airport,
        to: airport,
        aircraft: id,
        rows: z.number().int().min(6).max(80),
        width: z.literal([5, 6]),
        base: z.number().int().positive().max(10000000),
        currency: z.literal("INR"),
        depart: z.iso.datetime(),
        duration: z.number().int().min(30).max(1400),
        status: z.enum(["Scheduled", "Delayed", "Cancelled"]),
      })
      .parse(body);
    const ports = await airports
      .find({ _id: { $in: [f.from, f.to] } })
      .toArray();
    insist(ports.length === 2, "Check airports.");
    const zones = [f.from, f.to].map(
      (c) => ports.find((p) => p._id === c)!.zone,
    );
    const prev = await flights.findOne({ _id: f._id });
    if (prev?.taken.length) {
      await flights.updateOne(
        { _id: f._id },
        { $set: { status: f.status, base: f.base } },
      );
      return true;
    }
    const date = new Date(f.depart).toLocaleDateString("sv-SE", {
      timeZone: zones[0],
    });
    await flights.replaceOne(
      { _id: f._id, taken: { $size: 0 } },
      {
        ...prev,
        ...f,
        zones,
        date,
        depart: new Date(f.depart).toISOString(),
        arrive: new Date(
          Date.parse(f.depart) + f.duration * 60000,
        ).toISOString(),
        taken: [],
        via: prev?.via || "",
      },
      { upsert: true },
    );
    return true;
  }
  throw Error("Unknown request.");
}
export async function POST(req: NextRequest) {
  try {
    return NextResponse.json(await handle(req));
  } catch (e) {
    const message =
      e instanceof z.ZodError
        ? "Check the entered values and try again."
        : e instanceof Error && e.constructor === Error
          ? e.message
          : "Unable to complete request. Check MongoDB and try again.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
