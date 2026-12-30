import { useRouter } from "next/navigation";
import { criteria, fares, quote, rules, mapRows } from "./model";
import { createContext, useContext } from "react";
import type {
  Airport,
  User,
  Query,
  Selection,
  Flight,
  Booking,
  signals,
} from "./model";
export type Host = {
  ports: Airport[];
  user: (User & { draft?: string }) | null;
  dev: boolean;
  now: number;
  windowHours: number;
};
export const Context = createContext<Host>({
  ports: [],
  user: null,
  dev: false,
  now: 0,
  windowHours: 48,
});
export const useHost = () => useContext(Context);
export async function api<T>(op: string, data: object = {}): Promise<T> {
  const r = await fetch("/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ op, ...data }),
  });
  const result = await r.json();
  if (!r.ok) throw Error(result.error);
  return result;
}
export const host = {
  search: (q: Query, record = false) =>
    api<Flight[][]>("search", { q, record }),
  trips: () => api<Booking[]>("trips"),
  preferences: async () => (await api<Host>("init")).user?.profile,
  loyalty: async () => {
    const user = (await api<Host>("init")).user;
    return user
      ? { balance: user.balance, eligible: user.balance >= 18000 }
      : null;
  },
  fares: (fs: Flight[], s: Selection) =>
    fares.map((fare, i) => ({
      fare,
      rule: rules[i],
      price: quote(fs, { ...s, fare }),
    })),
  seats: (f: Flight, q: Query) =>
    mapRows(f, q.cabin)
      .flat()
      .filter((a) => !f.taken.includes(a)),
};
export function useActions() {
  const router = useRouter();
  return {
    navigate: (q: Query) =>
      router.push("/search?q=" + encodeURIComponent(JSON.stringify(q))),
    open: (
      q: Query,
      flights: Flight[],
      fare: Selection["fare"],
      lock = false,
    ) =>
      router.push(
        "/flight?" +
          new URLSearchParams({
            q: JSON.stringify(q),
            ids: flights.map((f) => f._id).join(","),
            fare,
            ...(lock ? { lock: "1" } : {}),
          }),
      ),
    select: (s: Selection) => {
      sessionStorage.setItem("selection", JSON.stringify(s));
      router.push("/booking");
    },
    trips: () => router.push("/my-trips"),
    support: () => router.push("/help"),
    compare: (flights: Flight[], f: Flight) =>
      flights.includes(f) ? flights.filter((x) => x !== f) : [...flights, f],
    filter: (q: Query, options: Partial<Query>) =>
      criteria.parse({ ...q, ...options }),
  };
}
export type HostActions = ReturnType<typeof useActions>;
export type HostData = typeof host;
export function track(name: (typeof signals)[number], value = "") {
  if (document.documentElement.dataset.consent === "true")
    void api("event", {
      name,
      value,
      surface: location.pathname.slice(1) || "home",
      id: crypto.randomUUID(),
    }).catch(() => {});
}
