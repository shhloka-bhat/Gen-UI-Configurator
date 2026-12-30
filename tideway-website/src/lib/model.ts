import { codes } from "./india";
import { z } from "zod";
export const cabins = ["Economy", "Premium Economy", "Business"] as const;
export const fares = ["Basic", "Standard", "Flex"] as const;
export const rules = [
  "7 kg cabin bag · no changes or refund",
  "1 checked bag · paid changes · no refund",
  "2 checked bags · free changes · refundable",
];
export const meals = ["Standard", "Vegetarian", "Vegan", "Child"];
export const airport = z.enum(codes);
export const date = z.iso.date();
export const leg = z.object({ from: airport, to: airport, date });
export const promos = {
  NEWYEAR: 75000,
  SALE: 25500,
  FLYINDIA: 44400,
  TAKEOFF: 30000,
};
export const specials = [
  "Student",
  "Senior Citizen",
  "Armed Forces",
  "Doctors & Nurses",
] as const;
export const criteria = z
  .object({
    legs: z.array(leg).min(1).max(4),
    adults: z.number().int().min(1).max(9),
    ages: z.array(z.number().int().min(2).max(11)).max(8),
    infants: z.number().int().min(0),
    cabin: z.enum(cabins),
    flex: z.literal([0, 1, 3]),
    budget: z.number().nonnegative(),
    special: z.enum(specials).optional(),
  })
  .refine(
    (q) =>
      q.infants <= q.adults &&
      q.adults + q.ages.length <= 9 &&
      q.legs.every(
        (l, i) =>
          l.from !== l.to &&
          (!i || (q.legs[i - 1].to === l.from && l.date >= q.legs[i - 1].date)),
      ),
    "Check route, dates and passenger counts",
  );
export type Query = z.infer<typeof criteria>;
export type Airport = { _id: string; name: string; zone: string };
export type Flight = {
  _id: string;
  from: string;
  to: string;
  date: string;
  depart: string;
  arrive: string;
  duration: number;
  via: string;
  number: string;
  aircraft: string;
  rows: number;
  width: number;
  currency: string;
  base: number;
  status: string;
  taken: string[];
  zones: string[];
  terminals?: string[];
  mealIncluded?: boolean;
  onTime?: number;
};
export const selection = z.object({
  lock: z.string().length(48).nullish(),
  promo: z.enum(Object.keys(promos) as (keyof typeof promos)[]).optional(),
  q: criteria,
  ids: z.array(z.string()).max(4),
  fare: z.enum(fares),
  bags: z.number().int().min(0).max(9),
  priority: z.boolean(),
  miles: z.boolean(),
  meal: z.enum(meals),
  seats: z.array(z.array(z.string().max(4)).max(9)).max(4),
});
export type Selection = z.infer<typeof selection>;
export const profile = z.object({
  name: z.string().trim().max(60),
  home: airport,
  cabin: z.enum(cabins),
  seat: z.enum(["Window", "Aisle", "Nearby"]),
  meal: z.enum(meals),
  saved: z.array(z.string().max(60)).max(18),
  consent: z.boolean(),
});
export type Profile = z.infer<typeof profile>;
export const defaults: Profile = {
  name: "",
  home: "BLR",
  cabin: "Economy",
  seat: "Window",
  meal: "Standard",
  saved: [],
  consent: false,
};
export type User = {
  _id: string;
  email: string;
  profile: Profile;
  balance: number;
  admin: boolean;
  history: { at: string; miles: number; reason: string }[];
  recent: Query[];
};
export type Ticket = { _id: string; body: string; status: string };
export type Booking = Selection & {
  reserved?: string[][];
  fees?: number;
  _id: string;
  owner: string;
  names: string[];
  flights: Flight[];
  price: Price;
  status: string;
  checked: string[];
  at: string;
  version: number;
};
export const day = (d = new Date()) => d.toISOString().slice(0, 10);
export const move = (d: string, n: number) =>
  day(new Date(Date.parse(d) + n * 86400000));
export const label = (d: string) =>
  new Date(d).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
export const local = (s: string, timeZone: string) =>
  new Date(s).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  });
export const money = (n: number, c = "INR") =>
  (c === "INR" ? "₹" : c + " ") +
  (n / 100).toLocaleString("en-IN", {
    minimumFractionDigits: n % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  });
export const count = (q: Query) => q.adults + q.ages.length;
export function mapRows(f: Flight, c: Query["cabin"]) {
  const [start, end] = [
    [6, f.rows],
    [3, 5],
    [1, 2],
  ][cabins.indexOf(c)];
  return Array.from({ length: end - start + 1 }, (_, i) =>
    Array.from(
      "ABCDEF".slice(0, c === "Business" ? 4 : f.width),
      (a) => String(start + i) + a,
    ),
  );
}
export function unit(
  f: Flight,
  c: Query["cabin"],
  fare: Selection["fare"] = "Basic",
) {
  return (
    Math.round((f.base * [1, 1.6, 2.8][cabins.indexOf(c)]) / 100) * 100 +
    fares.indexOf(fare) * 80000
  );
}
export function quote(fs: Flight[], s: Selection) {
  const { q, fare } = s,
    n = count(q),
    currency = fs[0].currency;
  const subtotal = fs.reduce(
    (v, f) =>
      v +
      Math.round(
        unit(f, q.cabin, fare) *
          (q.adults + (q.ages.length * 17) / 22 + q.infants * 0.1),
      ),
    0,
  );
  const tax = Math.round(subtotal * 0.2),
    bags = fs.length * s.bags * 180000,
    priority = s.priority ? n * 45000 : 0,
    seats = s.seats.flat().filter(Boolean).length * 35000;
  const special = q.special ? Math.round(subtotal * 0.05) : 0;
  const coupon = s.promo ? Math.min(promos[s.promo], subtotal - special) : 0;
  const discount = s.miles
    ? Math.min(180000, Math.max(0, subtotal - special - coupon - 4200))
    : 0;
  return {
    currency,
    items: {
      "Base fare": subtotal - tax,
      "Taxes and fees": tax,
      "Extra bags": bags,
      "Reserved seats": seats,
      Priority: priority,
      "Special fare": -special,
      "Instant off": -coupon,
      "Miles credit": -discount,
    },
    total: subtotal + bags + seats + priority - discount - special - coupon,
    miles: discount ? 18000 : 0,
  };
}
export type Price = ReturnType<typeof quote>;
export const signals = [
  "page_view",
  "airport_selected",
  "route_searched",
  "trip_type_changed",
  "date_changed",
  "flexible_dates_enabled",
  "budget_changed",
  "traveller_count_changed",
  "cabin_selected",
  "filter_changed",
  "fare_viewed",
  "flight_viewed",
  "flight_compared",
  "fare_selected",
  "booking_started",
  "seat_selected",
  "baggage_selected",
  "booking_completed",
  "trip_viewed",
  "check_in_started",
  "check_in_completed",
  "miles_viewed",
  "miles_redemption_started",
  "help_opened",
] as const;
