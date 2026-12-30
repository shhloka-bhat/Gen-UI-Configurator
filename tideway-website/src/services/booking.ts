import { z } from "zod";
import {
  selection,
  quote,
  mapRows,
  count,
  type Booking,
  type Selection,
  type Price,
} from "../lib/model";
import { bookings, client, flights, users, now, locks, quotes } from "./db";
import type { ClientSession } from "mongodb";
export function insist(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}
export const windowHours = Number(process.env.CHECKIN_HOURS || 48);
export const payload = z.object({
  s: selection,
  ref: z.string().regex(/^[A-Z0-9]{6,32}$/),
  version: z.number().int().nonnegative(),
  names: z.array(z.string().trim().min(2).max(60)).max(18),
  amount: z.number().int(),
  expires: z.number(),
  action: z.enum(["pay", "change", "cancel", "check"]),
});
export type RequestData = z.infer<typeof payload>;
export async function inventory(s: Selection, session?: ClientSession) {
  const fs = await flights.find({ _id: { $in: s.ids } }, { session }).toArray();
  const sorted = s.ids.map((id) => fs.find((f) => f._id === id)!);
  insist(
    fs.length === s.q.legs.length && s.ids.length === fs.length,
    "Choose one flight for every leg.",
  );
  sorted.forEach((f, i) => {
    const l = s.q.legs[i];
    insist(
      f.from === l.from &&
        f.to === l.to &&
        Math.abs(Date.parse(f.date) - Date.parse(l.date)) <=
          s.q.flex * 86400000 &&
        f.currency === sorted[0].currency,
      "Check the selected route and currency.",
    );
    insist(
      f.status !== "Cancelled" && Date.parse(f.depart) > now(),
      "This flight is unavailable.",
    );
    if (i)
      insist(
        Date.parse(f.depart) >= Date.parse(sorted[i - 1].arrive) + 3600000,
        "Allow at least one hour between flights.",
      );
  });
  if (s.lock) {
    const lock = await locks.findOne(
      { _id: s.lock, expires: { $gt: new Date() } },
      { session },
    );
    if (lock && JSON.stringify(lock.ids) === JSON.stringify(s.ids))
      sorted.forEach((f, i) => {
        f.base = lock.bases[i];
      });
  }
  return sorted;
}
export function changePrice(price: Price, old: Booking, changed: boolean) {
  const fee =
    (old.fees || 0) +
    (changed && old.fare === "Standard" ? 150000 * count(old.q) : 0);
  return {
    ...price,
    total: price.total + fee,
    items: { ...price.items, "Change fee": fee },
  };
}
export async function issueQuote(
  owner: string,
  ref: string,
  s: Selection,
  amount: number,
) {
  const fs = await inventory(s);
  const old = await bookings.findOne({ _id: ref, owner });
  const base = quote(fs, s);
  const price = old
    ? changePrice(base, old, s.ids.join() !== old.ids.join())
    : base;
  insist(
    price.total === amount,
    "Fare changed. Refresh to review the latest price.",
  );
  const expires = new Date(Date.now() + 900000);
  await quotes.updateOne(
    { _id: owner + ":" + ref },
    { $set: { expires, amount, terms: JSON.stringify(s) } },
    { upsert: true },
  );
  return expires.getTime();
}
export async function commit(owner: string, data: RequestData) {
  const { ref, action, s, names, version, amount, expires } = data;
  return client.withSession((session) =>
    session.withTransaction(async () => {
      const old = await bookings.findOne({ _id: ref }, { session });
      const user = await users.findOne({ _id: owner }, { session });
      insist(user, "Sign in again.");
      if (action === "pay" && old) {
        insist(old.owner === owner, "Reference in use.");
        return old;
      }
      if (action !== "pay") {
        insist(
          old &&
            old.owner === owner &&
            old.version === version &&
            old.status === "Confirmed",
          "Refresh your trips and try again.",
        );
        insist(
          old.checked.length === 0 || action === "check",
          "Already checked in.",
        );
        if (action === "check") {
          const index = old.ids.findIndex((id) => !old.checked.includes(id));
          insist(index >= 0, "Already checked in.");
          const f = await flights.findOne({ _id: old.ids[index] }, { session });
          const remaining = f ? Date.parse(f.depart) - now() : 0;
          insist(
            f &&
              f.status !== "Cancelled" &&
              remaining > 0 &&
              remaining <= windowHours * 3600000,
            "Outside the check-in window or flight cancelled.",
          );
          const result = await bookings.findOneAndUpdate(
            { _id: ref },
            { $push: { checked: f._id }, $inc: { version: 1 } },
            { session, returnDocument: "after" },
          );
          return result;
        }
        insist(
          Date.parse(old.flights[0].depart) > now(),
          "Trip already started.",
        );
        for (const [i, id] of old.ids.entries())
          await flights.updateOne(
            { _id: id },
            { $pull: { taken: { $in: old.seats[i] } } },
            { session },
          );
        if (action === "cancel") {
          const refund = old.fare === "Flex" ? old.price.total : 0;
          insist(amount === refund, "Review the refund.");
          await bookings.updateOne(
            { _id: ref },
            { $set: { status: "Cancelled" }, $inc: { version: 1 } },
            { session },
          );
          await client.db().collection("payments").insertOne(
            {
              ref,
              owner,
              amount: -refund,
              currency: old.price.currency,
              at: new Date(),
              demo: true,
            },
            { session },
          );
          if (refund && old.price.miles)
            await users.updateOne(
              { _id: owner },
              {
                $inc: { balance: old.price.miles },
                $push: {
                  history: {
                    at: new Date().toISOString(),
                    miles: old.price.miles,
                    reason: "Refund " + ref,
                  },
                },
              },
              { session },
            );
          return { refund };
        }
        insist(
          old.fare === s.fare &&
            old.promo === s.promo &&
            old.q.special === s.q.special &&
            old.miles === s.miles &&
            JSON.stringify(old.names) === JSON.stringify(names) &&
            old.q.cabin === s.q.cabin &&
            old.q.adults === s.q.adults &&
            old.q.infants === s.q.infants &&
            JSON.stringify(old.q.ages) === JSON.stringify(s.q.ages) &&
            old.ids.length === s.ids.length &&
            old.ids.length === s.q.legs.length &&
            old.flights.every(
              (f, i) => f.from === s.q.legs[i].from && f.to === s.q.legs[i].to,
            ),
          "Keep the same passengers, cabin and route.",
        );
        if (old.fare === "Basic")
          insist(
            old.ids.join() === s.ids.join(),
            "Basic fares cannot change flights.",
          );
      }
      insist(
        expires >= Date.now() &&
          (await quotes.findOne(
            {
              _id: owner + ":" + ref,
              expires: new Date(expires),
              terms: JSON.stringify(s),
              amount,
            },
            { session },
          )),
        "Quote expired. Review your total again.",
      );
      const fs = await inventory(s, session);
      insist(
        !old || old.price.currency === fs[0].currency,
        "Keep the original currency.",
      );
      const n = count(s.q);
      insist(
        names.length === n + s.q.infants && s.seats.length === fs.length,
        "Complete traveller details.",
      );
      const seats = fs.map((f, i) => {
        const available = mapRows(f, s.q.cabin)
          .flat()
          .filter((a) => !f.taken.includes(a));
        const chosen = s.seats[i].filter(Boolean);
        insist(
          chosen.length <= n &&
            new Set(chosen).size === chosen.length &&
            chosen.every((a) => available.includes(a)) &&
            available.length >= n,
          "Seat unavailable. Refresh the seat map.",
        );
        return [
          ...chosen,
          ...available.filter((a) => !chosen.includes(a)),
        ].slice(0, n);
      });
      const base = quote(fs, s);
      const price = old
        ? changePrice(base, old, s.ids.join() !== old.ids.join())
        : base;
      insist(
        price.total === amount,
        "Fare changed. Refresh and review the new price.",
      );
      for (const [i, f] of fs.entries()) {
        const r = await flights.updateOne(
          { _id: f._id, taken: { $nin: seats[i] } },
          { $push: { taken: { $each: seats[i] } } },
          { session },
        );
        insist(r.modifiedCount, "Seat conflict. Choose another seat.");
      }
      const debit = price.miles - (old?.price.miles || 0);
      insist(user.balance >= debit, "Insufficient miles.");
      await users.updateOne(
        { _id: owner },
        {
          $unset: { draft: "" },
          ...(debit
            ? {
                $inc: { balance: -debit },
                $push: {
                  history: {
                    at: new Date().toISOString(),
                    miles: -debit,
                    reason: "Booking " + ref,
                  },
                },
              }
            : {}),
        },
        { session },
      );
      const booking: Booking = {
        ...s,

        seats,
        reserved: s.seats,
        fees: price.total - base.total,
        _id: ref,
        owner,
        version: version + 1,
        names,
        price,
        flights: fs.map((f) => ({ ...f, taken: [] })),
        at: new Date().toISOString(),
        status: "Confirmed",
        checked: [],
      };
      delete booking.lock;
      await bookings.replaceOne({ _id: ref }, booking, {
        upsert: true,
        session,
      });
      await client
        .db()
        .collection("payments")
        .insertOne(
          {
            ref,
            owner,
            amount: amount - (old?.price.total || 0),
            currency: price.currency,
            at: new Date(),
            demo: true,
          },
          { session },
        );
      return booking;
    }),
  );
}
