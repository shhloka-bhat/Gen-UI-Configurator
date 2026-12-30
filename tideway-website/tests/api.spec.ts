import { test, expect, type APIRequestContext } from "@playwright/test";
import {
  type Query,
  type Flight,
  quote,
  move,
  day,
  type Selection,
  type Booking,
  defaults,
} from "../src/lib/model";
import { randomUUID } from "node:crypto";
const call = (client: APIRequestContext, op: string, data: object = {}) =>
  client.post("/api", { data: { op, ...data } });
const id = () => randomUUID().slice(-12).toUpperCase();
test("transaction isolation, stale quotes, inventory conflicts, miles and check-in", async ({
  playwright,
  request,
}) => {
  const other = await playwright.request.newContext({
    baseURL: "http://127.0.0.1:3087",
  });
  expect((await call(request, "trips")).ok()).toBeFalsy();
  for (const client of [request, other]) {
    const email = id() + "@example.test";
    const reg = await call(client, "register", { email, password: id() });
    expect(reg.ok()).toBeTruthy();
    const { recovery } = await reg.json();
    expect(
      (
        await call(client, "reset", { email, password: id(), code: recovery })
      ).ok(),
    ).toBeTruthy();
    expect((await call(client, "admin")).ok()).toBeFalsy();
  }
  const q: Query = {
    legs: [{ from: "BLR", to: "NAG", date: move(day(), 1) }],
    cabin: "Economy",
    flex: 0,
    adults: 1,
    ages: [],
    infants: 0,
    budget: 0,
  };
  const [[f]]: Flight[][] = await (await call(request, "search", { q })).json();
  const seat = Array.from({ length: 20 }, (_, i) => i + 6 + "A").find(
    (a) => !f.taken.includes(a),
  )!;
  const s: Selection = {
    q,
    ids: [f._id],
    fare: "Flex",
    seats: [[seat]],
    miles: true,
    bags: 1,
    meal: "Standard",
    priority: false,
  };
  const amount = quote([f], s).total;
  async function prepare(client: APIRequestContext) {
    const ref = id();
    const expires = await (
      await call(client, "quote", { ref, s, amount })
    ).json();
    return {
      ref,
      s,
      amount,
      expires,
      action: "pay",
      names: ["Test Traveller"],
      version: 0,
    };
  }
  const a = await prepare(request),
    b = await prepare(other);
  for (const values of [{ amount: 1 }, { expires: 1 }])
    expect(
      (await call(request, "commit", { ...a, ...values })).ok(),
    ).toBeFalsy();
  const booked = await call(request, "commit", a);
  expect(booked.ok(), await booked.text()).toBeTruthy();
  expect((await call(request, "commit", a)).ok()).toBeTruthy();
  expect((await call(other, "commit", b)).ok()).toBeFalsy();
  expect(
    (await call(other, "commit", { ...a, version: 1, action: "cancel" })).ok(),
  ).toBeFalsy();
  expect(await (await call(other, "trips")).json()).toEqual([]);
  expect((await (await call(request, "init")).json()).user.balance).toBe(6850);
  const check = await call(request, "commit", {
    ...a,
    version: 1,
    action: "check",
  });
  expect(check.ok(), await check.text()).toBeTruthy();
  const list: Booking[] = await (await call(request, "trips")).json();
  expect(list).toHaveLength(1);
  expect(list[0].checked).toEqual([f._id]);
  await other.dispose();
});
test("consent and development inspector", async ({ request }) => {
  const email = id() + "@example.test",
    password = id();
  await call(request, "register", { email, password });
  const ev = {
    id: randomUUID(),
    name: "page_view",
    surface: "home",
    value: "",
  };
  await call(request, "profile", { profile: defaults });
  expect((await call(request, "event", ev)).ok()).toBeFalsy();
  await call(request, "profile", { profile: { ...defaults, consent: true } });
  expect(
    (await call(request, "event", { ...ev, value: "private" })).ok(),
  ).toBeFalsy();
  for (let i = 0; i < 2; i++)
    expect((await call(request, "event", ev)).ok()).toBeTruthy();
  await call(request, "login", {
    email: "admin@example.test",
    password: process.env.LOCAL_PASSWORD_2,
  });
  const report = await (await call(request, "admin")).json();
  expect(
    report.events.filter((x: { _id: string }) => x._id === ev.id),
  ).toHaveLength(1);
  await call(request, "login", { email, password });
  await call(request, "clear");
  await call(request, "profile", { profile: defaults });
});
test("rolling schedules and currency pricing", async ({ request }) => {
  const today = day();
  for (const [from, to, currency] of [
    ["BLR", "NAG", "INR"],
    ["DEL", "BOM", "INR"],
    ["PNQ", "CCU", "INR"],
    ["IXE", "SXR", "INR"],
  ]) {
    const q: Query = {
      legs: [
        { from, to, date: move(today, 250) },
        { from: to, to: from, date: move(today, 255) },
      ],
      cabin: "Economy",
      flex: 0,
      adults: 2,
      ages: [6, 8],
      infants: 0,
      budget: 0,
    };
    const lists: Flight[][] = await (
      await call(request, "search", { q })
    ).json();
    const fs = lists.map((l) => l.find((f) => !f.via)!);
    expect(fs.every((f) => f.currency === currency)).toBeTruthy();
    const price = quote(fs, {
      q,
      ids: fs.map((f) => f._id),
      fare: "Basic",
      seats: [
        ["18A", "18B", "19A", "19B"],
        ["18A", "18B", "19A", "19B"],
      ],
      miles: false,
      bags: 1,
      meal: "Standard",
      priority: false,
    });
    expect(price.total).toBe(
      Object.values(price.items).reduce((a, b) => a + b, 0),
    );
    expect(price.items["Reserved seats"]).toBe(280000);
  }
});
test("flight change, fare adjustment, cancellation and support", async ({
  request,
}) => {
  const email = id() + "@example.test",
    password = id();
  await call(request, "register", { email, password });
  const ticket = await (
    await call(request, "support", { body: "Test meal preference request" })
  ).json();
  const ref = id();
  const q: Query = {
    legs: [{ from: "BOM", to: "DEL", date: move(day(), 12) }],
    cabin: "Business",
    flex: 0,
    adults: 1,
    ages: [],
    infants: 0,
    budget: 0,
  };
  const [list]: Flight[][] = await (
    await call(request, "search", { q })
  ).json();
  const s: Selection = {
    q,
    ids: [list[0]._id],
    fare: "Standard",
    seats: [[]],
    miles: false,
    bags: 0,
    meal: "Standard",
    priority: false,
  };
  for (const version of [0, 1]) {
    s.ids = [list[version]._id];
    s.bags = version;
    s.meal = version ? "Vegetarian" : "Standard";
    const amount = quote([list[version]], s).total + version * 150000;
    const expires = await (
      await call(request, "quote", { s, ref, amount })
    ).json();
    const res = await call(request, "commit", {
      s,
      ref,
      amount,
      version,
      expires,
      action: version ? "change" : "pay",
      names: ["Demo Guest"],
    });
    expect(res.ok(), await res.text()).toBeTruthy();
  }
  const cancel = await call(request, "commit", {
    s,
    ref,
    amount: 0,
    version: 2,
    expires: 0,
    action: "cancel",
    names: ["Demo Guest"],
  });
  expect(cancel.ok()).toBeTruthy();
  await call(request, "login", {
    email: "admin@example.test",
    password: process.env.LOCAL_PASSWORD_2,
  });
  expect((await call(request, "resolve", { id: ticket })).ok()).toBeTruthy();
  await call(request, "login", { email, password });
  expect((await (await call(request, "tickets")).json())[0].status).toBe(
    "Resolved",
  );
});
test("password login only and domestic catalog", async ({ request }) => {
  expect((await call(request, "demo", { index: 2 })).ok()).toBeFalsy();
  for (const [i, name] of ["alex", "sam", "admin"].entries()) {
    const r = await call(request, "login", {
      email: name + "@example.test",
      password: process.env["LOCAL_PASSWORD_" + i],
    });
    expect(r.ok()).toBeTruthy();
    const data = await (await call(request, "init")).json();
    expect(data.user.admin).toBe(i === 2);
    expect(data.ports).toHaveLength(26);
    expect(
      data.ports.every((p: { country: string }) => p.country === "IN"),
    ).toBeTruthy();
  }
});
