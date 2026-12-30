import { iconSizes } from "../../../design/design-config";
import { useEffect, useState, useRef } from "react";
import {
  Plane,
  ChevronLeft,
  ChevronRight,
  TicketPercent,
  BadgePercent,
  Zap,
  SlidersHorizontal,
  ChevronDown,
} from "lucide-react";
import {
  type Flight,
  type Query,
  criteria,
  unit,
  money,
  count,
  local,
  fares,
  quote,
  type Selection,
  label,
  move,
  day,
} from "@/lib/model";
import { city, clock, duration } from "@/lib/india";
import { useHost, useActions, host, track } from "@/lib/host";
import { Field, Section, Rows } from "../ui";
import AdaptiveSlot from "../slots/AdaptiveSlot";
import SearchBar from "./SearchBar";
import FlightReview from "./FlightReview";
export const stops = (f: Flight) => (f.via ? f.via.split(" · ").length : 0);
export function Timeline({ f }: { f: Flight }) {
  return (
    <div className="stack">
      <div className="line">
        <span className="badge">{f.via ? "Via " + f.via : "Nonstop"}</span>
        <small>{f.status}</small>
      </div>
      <div className="line">
        <div>
          <h3>{f.from}</h3>
          {local(f.depart, f.zones[0])}
        </div>
        <Plane size={iconSizes.navigation} className="accent" />
        <div className="text-right">
          <h3>{f.to}</h3>
          {local(f.arrive, f.zones[1])}
        </div>
      </div>
      <small>
        {f.number} · {duration(f.duration)} · {f.aircraft} · IST
      </small>
      {f.via && <p>80 min at each connection · {f.via}</p>}
    </div>
  );
}
export default function Results({ details }: { details: boolean }) {
  const [shown, display] = useState<string[]>([]);
  const [q, set] = useState<Query>(),
    [data, load] = useState<Flight[][]>(),
    [error, fail] = useState(""),
    [chosen, pick] = useState<Flight[]>([]),
    [fare, select] = useState<Selection["fare"]>("Basic");
  const actions = useActions();
  useEffect(() => {
    let active = true;
    try {
      const params = new URLSearchParams(location.search),
        query = criteria.parse(JSON.parse(params.get("q") || "null"));
      const ids = params.get("ids")?.split(",") || [],
        tier = fares.find((v) => v === params.get("fare"));
      if (tier) select(tier);
      set(query);
      host
        .search(details ? query : { ...query, flex: 3 }, !details)
        .then((result) => {
          if (!active) return;
          if (details) {
            const list = result.map((items, i) =>
              items.find((f) => f._id === ids[i])!,
            );
            if (list.some((f) => !f))
              return fail("This flight is no longer available.");
            pick(list);
            track("fare_viewed");
          }
          load(result);
        })
        .catch((e) => fail(e.message));
    } catch {
      fail("Choose valid Indian airports and dates.");
    }
    return () => {
      active = false;
    };
  }, [details]);
  if (error)
    return (
      <Section title={error} label="Flight search">
        <a href="/" className="btn">
          New search
        </a>
      </Section>
    );
  if (!q || !data)
    return <section className="wrap loader">Finding flights…</section>;
  if (details)
    return (
      <AdaptiveSlot name="flight">
        <FlightReview q={q} fs={chosen} fare={fare} select={select} />
      </AdaptiveSlot>
    );
  const i = chosen.length;
  function choose(f: Flight, lock = false) {
    const next = [...chosen, f];
    track("flight_viewed");
    const updated = {
      ...q!,
      legs: q!.legs.map((l, k) => ({ ...l, date: next[k]?.date || l.date })),
    };
    if (next.length === q!.legs.length) {
      actions.open(updated, next, fare, lock);
      return;
    }
    pick(next);
    window.scrollTo(0, 0);
  }
  return (
    <AdaptiveSlot name="search">
      <SearchBar
        key={shown.join()}
        q={{
          ...q,
          legs: q.legs.map((leg, k) => ({
            ...leg,
            date: shown[k] || leg.date,
          })),
        }}
        onSpecial={(special) => set({ ...q, special })}
      />
      <Listing
        key={i}
        current={shown[i]}
        onDate={(d) =>
          display(q.legs.map((leg, k) => (k === i ? d : shown[k] || leg.date)))
        }
        {...{ q, fare, select, choose, chosen }}
        fs={data[i]}
        back={(k) => pick(chosen.slice(0, k))}
      />
    </AdaptiveSlot>
  );
}
function Offers() {
  const [offset, shift] = useState(0);
  const offers = [
    ["₹750 off", "Apply NEWYEAR"],
    ["Save 5%", "Select a special fare"],
    ["₹444 off", "Apply FLYINDIA"],
    ["₹255 off", "Apply SALE"],
  ];
  return (
    <div className="offers">
      <button
        aria-label="Previous offer"
        onClick={() => shift((offset + 3) % 4)}
      >
        <ChevronLeft size={iconSizes.standard} />
      </button>
      {[0, 1, 2].map((i) => {
        const [title, note] = offers[(i + offset) % 4];
        return (
          <div key={title}>
            <TicketPercent size={iconSizes.promotion} />
            <div>
              <b>{title}</b>
              <p>{note}</p>
            </div>
          </div>
        );
      })}
      <button aria-label="Next offer" onClick={() => shift((offset + 1) % 4)}>
        <ChevronRight size={iconSizes.standard} />
      </button>
    </div>
  );
}
type ListingProps = {
  current?: string;
  onDate: (d: string) => void;
  q: Query;
  fs: Flight[];
  chosen: Flight[];
  fare: Selection["fare"];
  select: (v: Selection["fare"]) => void;
  choose: (f: Flight, lock?: boolean) => void;
  back: (k: number) => void;
};
function Listing({
  current,
  onDate,
  q,
  fs,
  chosen,
  fare,
  select,
  choose,
  back,
}: ListingProps) {
  const actions = useActions(),
    { now } = useHost(),
    i = chosen.length,
    l = q.legs[i];
  const date = current || l.date;
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = strip.current,
      button = root?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (root && button)
      root.scrollLeft =
        button.offsetLeft -
        root.offsetLeft -
        (root.clientWidth - button.clientWidth) / 2;
  }, [date]);
  const [sort, order] = useState(3),
    [stop, limit] = useState(-1),
    [meal, food] = useState(false),
    [max, budget] = useState(q.budget),
    [start, depart] = useState("Any time"),
    [end, arrive] = useState("Any time"),
    [text, edit] = useState(""),
    [feedback, notify] = useState(""),
    [compare, mark] = useState<Flight[]>([]),
    [expanded, expand] = useState(""),
    [filters, show] = useState(false);
  const options = ["Any time", "Morning", "Afternoon", "Evening"];
  const price = (f: Flight) =>
    Math.round(unit(f, q.cabin, fare) * (q.special?.length ? 0.95 : 1));
  const eligible = fs.filter(
    (f) =>
      host.seats(f, q).length >= count(q) &&
      (!i ||
        Date.parse(f.depart) >= Date.parse(chosen[i - 1].arrive) + 3600000) &&
      (!q.legs[i + 1] || f.date <= q.legs[i + 1].date),
  );
  const today = eligible.filter((f) => f.date === date);
  const matches = (iso: string, v: string) => {
    const h = +clock(iso).slice(0, 2);
    return v === options[0] || options[h < 12 ? 1 : h < 18 ? 2 : 3] === v;
  };
  const score = (f: Flight) =>
    [
      price(f),
      f.duration,
      Date.parse(f.depart),
      Math.round(price(f) / 10000) * 10000 + stops(f) * 50000 + price(f),
    ][sort];
  const list = today
    .filter(
      (f) =>
        (stop < 0 || stops(f) === stop) &&
        (!max || price(f) <= max * 100) &&
        (!meal || f.mealIncluded) &&
        matches(f.depart, start) &&
        matches(f.arrive, end),
    )
    .sort((a, b) => score(a) - score(b));
  const cheapest = Math.min(...list.map(price)),
    fastest = Math.min(...list.map((f) => f.duration));
  const dates = Array.from({ length: 7 }, (_, k) => move(l.date, k - 3));
  const lows = dates.map((d) =>
    Math.min(...eligible.filter((f) => f.date === d).map(price)),
  );
  function reset() {
    limit(-1);
    food(false);
    budget(0);
    depart(options[0]);
    arrive(options[0]);
    edit("");
    notify("");
    select("Basic");
  }
  function smart() {
    const s = text.toLowerCase().replaceAll(",", ""),
      cap = s.match(/(?:under|below|up to|less than|max)\s*₹?\s*(\d+)/);
    const period = options.slice(1).find((v) => s.includes(v.toLowerCase()));
    const stops = /direct|non.?stop|no stops/.test(s)
      ? 0
      : /one stop|1 stop/.test(s)
        ? 1
        : /two stops|2 stops/.test(s)
          ? 2
          : -1;
    if (!period && !cap && stops < 0 && !s.includes("meal"))
      return notify("Try “non-stop under ₹6000” or “morning flights”.");
    limit(stops);
    budget(cap ? +cap[1] : 0);
    depart(period || options[0]);
    food(s.includes("meal"));
    notify("Filters applied below.");
    track("filter_changed");
  }
  function shift(delta: number) {
    const legs = q.legs.map((v, k) => ({
      ...v,
      date: k < i ? chosen[k].date : k === i ? move(v.date, delta) : v.date,
    }));
    for (let k = i + 1; k < legs.length; k++)
      if (legs[k].date < legs[k - 1].date)
        legs[k].date = move(legs[k - 1].date, 1);
    actions.navigate({ ...q, legs });
  }
  return (
    <div className="mist stage">
      <div className="desk listing">
        <aside className={"paper filters " + (filters ? "shown" : "")}>
          <div className="line">
            <button onClick={() => show(!filters)} className="bar">
              <SlidersHorizontal size={iconSizes.navigation} />
              <h4>Filters</h4>
            </button>
            <button className="plain" onClick={reset}>
              Reset
            </button>
          </div>
          <div
            className="filterBody group"
            onChange={() => track("filter_changed")}
          >
            <div className="smart stack">
              <b className="bar accent">
                <Zap size={iconSizes.control} />
                Smart filters
              </b>
              <textarea
                rows={3}
                aria-label="Smart filters"
                placeholder="Try non-stop flights under ₹6000"
                value={text}
                onChange={(e) => edit(e.target.value)}
              />
              <button className="btn" disabled={!text.trim()} onClick={smart}>
                Filter flights
              </button>
              {feedback && <small>{feedback}</small>}
            </div>
            <b>Recommended filters</b>
            <div>
              <label className="check line">
                Non-stop
                <input
                  type="checkbox"
                  checked={stop === 0}
                  onChange={() => limit(stop === 0 ? -1 : 0)}
                />
              </label>
              <label className="check line">
                Free meal available
                <input
                  type="checkbox"
                  checked={meal}
                  onChange={() => food(!meal)}
                />
              </label>
            </div>
            <b>Stops</b>
            <div className="segments tiles">
              {["Non-stop", "1 stop", "2+ stops"].map((v, k) => {
                const low = Math.min(
                  ...today.filter((f) => stops(f) === k).map(price),
                );
                return (
                  <button
                    key={v}
                    aria-pressed={stop === k}
                    onClick={() => limit(stop === k ? -1 : k)}
                  >
                    {v}
                    <span>{isFinite(low) ? money(low) : "—"}</span>
                  </button>
                );
              })}
            </div>
            <label>
              Max per adult (₹)
              <input
                type="number"
                min={0}
                placeholder="Any price"
                value={max || ""}
                onChange={(e) => budget(Math.max(0, +e.target.value))}
              />
            </label>
            <Field
              label="Departure"
              options={options}
              value={start}
              set={depart}
            />
            <Field label="Arrival" options={options} value={end} set={arrive} />
            <Field
              label="Fare and checked bags"
              options={["Basic · none", "Standard · 1 bag", "Flex · 2 bags"]}
              value={
                ["Basic · none", "Standard · 1 bag", "Flex · 2 bags"][
                  fares.indexOf(fare)
                ]
              }
              set={(v) => select(v.split(" ")[0] as Selection["fare"])}
            />
          </div>
        </aside>
        <div className="resultList">
          <Offers />
          {chosen.map((f, k) => (
            <button key={f._id} className="plain" onClick={() => back(k)}>
              ✓ {f.from} → {f.to} · {label(f.date)} · {f.number} · Change
            </button>
          ))}
          <div className="paper dates" ref={strip}>
            <button
              aria-label="Previous week"
              disabled={
                move(l.date, -7) < day(new Date(now)) ||
                (!!i && move(l.date, -7) < chosen[i - 1].date)
              }
              onClick={() => shift(-7)}
            >
              <ChevronLeft size={iconSizes.navigation} />
            </button>
            {dates.map((d, k) => (
              <button
                aria-pressed={date === d}
                key={d}
                disabled={!isFinite(lows[k])}
                onClick={() => {
                  onDate(d);
                  mark([]);
                  track("date_changed");
                }}
              >
                {label(d)}
                <b className={lows[k] === Math.min(...lows) ? "success" : ""}>
                  {isFinite(lows[k]) ? money(lows[k]) : "—"}
                </b>
              </button>
            ))}
            <button
              aria-label="Next week"
              disabled={move(l.date, 7) > move(day(new Date(now)), 365)}
              onClick={() => shift(7)}
            >
              <ChevronRight size={iconSizes.navigation} />
            </button>
          </div>
          <div className="tight">
            <div className="line">
              <b>Sort by</b>
              <span>
                {list.length} flights available · {l.from} to {l.to}
              </span>
            </div>
            <div className="paper sorts">
              {["Price", "Fastest", "Departure", "Smart"].map((v, k) => (
                <button
                  key={v}
                  aria-pressed={sort === k}
                  onClick={() => order(k)}
                >
                  {v}
                  {sort === k ? " ↓" : ""}
                  <small>
                    {
                      [
                        "Low to high",
                        "Shortest first",
                        "Earliest first",
                        "Recommended",
                      ][k]
                    }
                  </small>
                </button>
              ))}
            </div>
          </div>
          {compare.length > 0 && (
            <div className="paper stack">
              <h4>Compare flights</h4>
              <Rows
                rows={Object.fromEntries(
                  compare.map((f) => [
                    f.number + " · " + clock(f.depart),
                    duration(f.duration) + " · " + money(price(f)),
                  ]),
                )}
              />
            </div>
          )}
          {!list.length && (
            <div className="paper stack">
              <h4>No matching flights</h4>
              <p>Try another date, route or filter.</p>
              <button className="plain" onClick={reset}>
                Clear filters
              </button>
            </div>
          )}
          {list.map((f) => {
            const tag =
              price(f) === cheapest
                ? "Cheapest"
                : f.duration === fastest
                  ? "Fastest"
                  : "";
            const total = quote([f], {
              q,
              fare,
              ids: [f._id],
              bags: 0,
              miles: false,
              meal: "Standard",
              priority: false,
              seats: [[]],
            }).total;
            return (
              <article className="paper result" key={f._id}>
                {tag && (
                  <span className="flag">
                    {tag === "Cheapest" ? (
                      <BadgePercent size={iconSizes.badge} />
                    ) : (
                      <Zap size={iconSizes.badge} />
                    )}
                    {tag}
                  </span>
                )}
                <div className="flightRow">
                  <div className="carrier">
                    <span className="wing">
                      <Plane size={iconSizes.carrier} />
                    </span>
                    <div>
                      <b>Tideway Air</b>
                      <p>{f.number}</p>
                    </div>
                  </div>
                  <div className="flightTime">
                    <b>{clock(f.depart)}</b>
                    <p>{f.from}</p>
                  </div>
                  <div className="journey">
                    <span>{duration(f.duration)}</span>
                    <div className="rail" />
                    {f.via
                      ? stops(f) + " stop" + (stops(f) > 1 ? "s" : "")
                      : "Non-stop"}
                  </div>
                  <div className="flightTime">
                    <b>
                      {clock(f.arrive)}
                      {clock(f.arrive) < clock(f.depart) && <sup>+1</sup>}
                    </b>
                    <p>{f.to}</p>
                  </div>
                  <div className="flightCost">
                    <b>{money(price(f))}</b>
                    <small>
                      {count(q) + q.infants > 1
                        ? money(total) + " total"
                        : "Per adult"}
                    </small>
                    <strong className="success">₹750 off available</strong>
                  </div>
                  <div className="rowActions">
                    <button className="btn" onClick={() => choose(f)}>
                      {i + 1 === q.legs.length ? "Book" : "Select flight"}
                    </button>
                    {i + 1 === q.legs.length && (
                      <button
                        className="priceLock"
                        onClick={() => choose(f, true)}
                      >
                        Lock price · 15 min
                      </button>
                    )}
                  </div>
                </div>
                <div className="line resultFoot">
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={compare.includes(f)}
                      onChange={() => {
                        mark(actions.compare(compare, f));
                        track("flight_compared");
                      }}
                    />
                    Compare
                  </label>
                  <small>
                    {f.mealIncluded ? "Free meal · " : ""}
                    {f.aircraft}
                  </small>
                  <button
                    className="plain bar"
                    aria-expanded={expanded === f._id}
                    onClick={() => {
                      expand(expanded === f._id ? "" : f._id);
                      track("flight_viewed");
                    }}
                  >
                    Flight details <ChevronDown size={iconSizes.compact} />
                  </button>
                </div>
                {expanded === f._id && (
                  <div className="stack extraDetails">
                    <Timeline f={f} />
                    <p>
                      {city(f.from)[1]} → {city(f.to)[1]} · {q.cabin} · {fare}
                    </p>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
}
