import { flights } from "./db";
import { day, move, type Flight, type Query } from "../lib/model";
import { city, codes, zone } from "../lib/india";
export const ports = codes.map((_id) => ({
  _id,
  name: city(_id)[0],
  airportName: city(_id)[1],
  zone,
  country: "IN",
}));
function distance(a: string, b: string) {
  const [, , x, y] = city(a),
    [, , u, v] = city(b);
  return Math.round(
    Math.hypot(x - u, (y - v) * Math.cos(((x + u) * Math.PI) / 360)) * 111,
  );
}
const departures = [
  "14:20",
  "07:15",
  "10:45",
  "18:40",
  "21:10",
  "06:25",
  "12:35",
];
const aircraft = [
  "Boeing 737 MAX 8",
  "Airbus A320neo",
  "Airbus A321neo",
  "Boeing 737-800",
];
function schedule(from: string, to: string, date: string): Flight[] {
  const route = codes.indexOf(from) * codes.length + codes.indexOf(to);
  const example = from === "BLR" && to === "NAG";
  const km = distance(from, to);
  const hubs = ["HYD", "BOM", "DEL", "BLR", "CCU", "AMD"]
    .filter((a) => a !== from && a !== to)
    .sort(
      (a, b) =>
        distance(a, from) +
        distance(a, to) -
        distance(b, from) -
        distance(b, to),
    );
  const base = example ? 5418 : Math.round(2050 + km * 2.7);
  const delta = [0, 210, 430, -12, 180, 0, 2][new Date(date).getUTCDay()];
  return departures.map((time, i) => {
    const stops = i === 6 ? hubs.slice(0, 2) : i === 5 ? hubs.slice(0, 1) : [];
    const path = [from, ...stops, to];
    const duration = stops.length
      ? path
          .slice(1)
          .reduce(
            (sum, c, k) => sum + 45 + 5 * Math.ceil(distance(path[k], c) / 60),
            stops.length * 80,
          )
      : (example ? 120 : 50 + Math.ceil(km / 60) * 5) + [0, -10, 5, 0, 10][i];
    const depart = new Date(date + "T" + time + ":00+05:30").toISOString();
    const via = stops.join(" · ");
    return {
      _id: [date, from, to, stops.join(""), i].join("-"),
      date,
      from,
      to,
      depart,
      arrive: new Date(Date.parse(depart) + duration * 60000).toISOString(),
      duration,
      via,
      zones: path.map(() => zone),
      number: "TW " + (1000 + route * 10 + i),
      aircraft: aircraft[i % 4],
      rows: [32, 30, 38, 31][i % 4],
      width: 6,
      taken: [],
      currency: "INR",
      base: (base + delta + [0, 2, 320, 530, 170, 829, 1970][i]) * 100,
      status: "Scheduled",
      terminals: [from === "BLR" ? "2" : "1", to === "DEL" ? "3" : "1"],
      mealIncluded: i % 2 === 1,
      onTime: 91 + ((i + route) % 10),
    };
  });
}
async function write(batch: Flight[]) {
  if (!batch.length) return;
  await flights.bulkWrite(
    batch.map((f) => ({
      updateOne: {
        filter: { _id: f._id },
        update: { $setOnInsert: f },
        upsert: true,
      },
    })),
    { ordered: false },
  );
}
export async function generate(dates: Set<string>) {
  const pairs = [
    "BLR NAG",
    "BOM DEL",
    "BOM GOI",
    "DEL BLR",
    "BLR BOM",
    "BLR HYD",
    "CCU DEL",
    "MAA BOM",
    "PNQ DEL",
    "BLR GOI",
    "NAG BOM",
    "NAG DEL",
    "HYD DEL",
    "AMD BOM",
    "COK BLR",
    "CCU BLR",
  ];
  for (const date of dates)
    await write(
      pairs.flatMap((pair) => {
        const [a, b] = pair.split(" ");
        return [...schedule(a, b, date), ...schedule(b, a, date)];
      }),
    );
  // Include every city in the initial inventory.
  for (const from of codes.slice(1))
    await write([
      ...schedule(from, "BLR", move(day(), 7)),
      ...schedule("BLR", from, move(day(), 7)),
    ]);
}
export async function roll(q: Query, today = day()) {
  for (const { date, from, to } of q.legs) {
    const dates = Array.from({ length: 2 * q.flex + 1 }, (_, i) =>
      move(date, i - q.flex),
    ).filter((d) => d >= move(today, -1) && d <= move(today, 365));
    const existing = await flights.distinct("date", {
      from,
      to,
      date: { $in: dates },
      _id: { $regex: "--0$" },
    });
    await write(
      dates
        .filter((d) => !existing.includes(d))
        .flatMap((d) => schedule(from, to, d)),
    );
  }
}
