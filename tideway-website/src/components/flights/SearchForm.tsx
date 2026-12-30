import { iconSizes } from "../../../design/design-config";
import { useState, useEffect, useId } from "react";
import { ArrowLeftRight } from "lucide-react";
import {
  type Query,
  type Flight,
  cabins,
  day,
  move,
  label,
  criteria,
  unit,
  money,
  count,
  mapRows,
} from "@/lib/model";
import { useHost, useActions, host, track } from "@/lib/host";
import { Button, Card, Field, Segments, Intro } from "../ui";
export function initial(today: string, home = "BLR"): Query {
  const date = move(today, 14),
    to = home === "BLR" ? "NAG" : "BLR";
  return {
    legs: [{ from: home, to, date }],
    adults: 1,
    ages: [],
    infants: 0,
    cabin: "Economy",
    flex: 3,
    budget: 0,
  };
}
export function AirportField({
  title,
  code,
  set,
  locked = false,
}: {
  locked?: boolean;
  title: string;
  code: string;
  set: (v: string) => void;
}) {
  const { ports } = useHost(),
    id = useId();
  const name = (c: string) => ports.find((p) => p._id === c)?.name;
  const [text, edit] = useState("");
  const [active, focus] = useState(false);
  return (
    <label>
      {title}
      <input
        list={id}
        readOnly={locked}
        required
        placeholder="Enter a city or airport"
        value={
          active ? text : name(code) ? name(code) + " (" + code + ")" : code
        }
        onFocus={() => {
          if (locked) return;
          focus(true);
          edit("");
        }}
        onBlur={() => focus(false)}
        onChange={(e) => {
          const v = e.target.value;
          edit(v);
          const match = ports.find(
            (p) =>
              p.name.toLowerCase() === v.toLowerCase() ||
              p._id === v.toUpperCase() ||
              v === p.name + " (" + p._id + ")",
          );
          set(match ? match._id : v);
          if (match) track("airport_selected");
        }}
      />
      <datalist id={id}>
        {ports.map((p) => (
          <option key={p._id} value={p.name + " (" + p._id + ")"} />
        ))}
      </datalist>
    </label>
  );
}
export function Party({
  q,
  update,
}: {
  q: Query;
  update: (v: Partial<Query>) => void;
}) {
  const counters: [string, number, number, number, (n: number) => void][] = [
    [
      "Adults · 12+",
      q.adults,
      Math.max(1, q.infants),
      9 - q.ages.length,
      (n) => update({ adults: n }),
    ],
    [
      "Children · 2–11",
      q.ages.length,
      0,
      9 - q.adults,
      (n) =>
        update({ ages: Array.from({ length: n }, (_, i) => q.ages[i] ?? 6) }),
    ],
    [
      "Lap infants · under 2",
      q.infants,
      0,
      q.adults,
      (n) => update({ infants: n }),
    ],
  ];
  return (
    <Card title="Who’s travelling?">
      <div className="rows">
        {counters.map(([key, v, min, max, set]) => (
          <div className="row" key={key}>
            {key}
            <div className="counter">
              {[-1, 1].map((d) => (
                <span key={d}>
                  {d === 1 && <output>{v}</output>}
                  <button
                    aria-label={(d > 0 ? "Add " : "Remove ") + key}
                    type="button"
                    disabled={v + d < min || v + d > max}
                    onClick={() => {
                      set(v + d);
                      track("traveller_count_changed", String(v + d));
                    }}
                  >
                    {d === 1 ? "+" : "−"}
                  </button>
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
      {q.ages.length > 0 && (
        <div className="two">
          {q.ages.map((age, i) => (
            <Field
              key={i}
              label={"Child " + (i + 1) + " age"}
              value={String(age)}
              options={Array.from({ length: 10 }, (_, j) => String(j + 2))}
              set={(v) =>
                update({ ages: q.ages.map((a, k) => (k === i ? +v : a)) })
              }
            />
          ))}
        </div>
      )}
    </Card>
  );
}
export function FareStrip({
  fs,
  q,
  index = 0,
  choose,
}: {
  fs: Flight[];
  q: Query;
  index?: number;
  choose: (date: string) => void;
}) {
  const l = q.legs[index];
  const list = Array.from({ length: q.flex * 2 + 1 }, (_, i) =>
    move(l.date, i - q.flex),
  ).map((date) => ({
    date,
    f: fs.find(
      (f) =>
        f.date === date &&
        mapRows(f, q.cabin)
          .flat()
          .filter((a) => !f.taken.includes(a)).length >= count(q),
    ),
  }));
  const min = Math.min(
    ...list.map(({ f }) => (f ? unit(f, q.cabin) : Infinity)),
  );
  return (
    <div className="stack">
      <div className="segments tiles flex-wrap">
        {list.map(({ date, f }) => (
          <button
            type="button"
            disabled={!f}
            key={date}
            aria-pressed={l.date === date}
            className={
              f && unit(f, q.cabin) === min ? "dateTile green" : "dateTile"
            }
            onClick={() => choose(date)}
          >
            {label(date).replace(",", "").split(" ").slice(0, 2).join(" ")}
            <span>{f ? money(unit(f, q.cabin), f.currency) : "—"}</span>
          </button>
        ))}
      </div>
      <small>
        {isFinite(min)
          ? "Lowest shown · " +
            money(min, fs[0].currency) +
            " one-way per adult. Taxes included."
          : "No seats on these dates. Try a different route or date."}
      </small>
    </div>
  );
}
export default function SearchForm({
  preset,
  compact = false,
}: {
  preset?: Query;
  compact?: boolean;
}) {
  const actions = useActions();
  const { ports, user, now } = useHost(),
    today = day(new Date(now));
  const [q, set] = useState<Query>(
    () =>
      preset || {
        ...initial(today, user?.profile.home),
        cabin: user?.profile.cabin || "Economy",
        ...(user && user.profile.cabin !== "Economy" ? { budget: 0 } : {}),
      },
  );
  const [mode, modeSet] = useState(
    q.legs.length === 1
      ? "One way"
      : q.legs.length === 2 && q.legs[1].to === q.legs[0].from
        ? "Round trip"
        : "Multi-city",
  );
  const [fs, load] = useState<Flight[]>([]),
    [error, fail] = useState("");
  const update = (p: Partial<Query>) => set((prev) => ({ ...prev, ...p }));
  const l = q.legs[0],
    round = mode === "Round trip";
  useEffect(() => {
    let alive = true;
    const timer = setTimeout(() => {
      if (criteria.safeParse(q).success)
        host
          .search(q)
          .then((r) => {
            if (alive)
              load(
                r[0].filter(
                  (f) => !f.via && host.seats(f, q).length >= count(q),
                ),
              );
          })
          .catch((e) => fail(e.message));
      else load([]);
    }, 180);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [q]);
  function edit(i: number, patch: Partial<typeof l>) {
    const legs = q.legs.map((leg, k) =>
      k === i ? { ...leg, ...patch } : { ...leg },
    );
    if (round) legs[1] = { ...legs[1], from: legs[0].to, to: legs[0].from };
    for (let k = 1; k < legs.length; k++) {
      legs[k].from = legs[k - 1].to;
      if (legs[k].date < legs[k - 1].date)
        legs[k].date = move(legs[k - 1].date, 1);
    }
    if (patch.date) track("date_changed");
    update({ legs, ...(patch.from || patch.to ? { budget: 0 } : {}) });
  }
  function change(v: string) {
    modeSet(v);
    track("trip_type_changed", v);
    update({
      legs:
        v === "One way"
          ? [l]
          : [
              l,
              {
                from: l.to,
                to: v === "Round trip" ? l.from : "",
                date: move(l.date, 7),
              },
            ],
    });
  }
  const best = fs[0],
    base = fs.find((f) => f.date === l.date),
    saving = best && base ? unit(base, q.cabin) - unit(best, q.cabin) : 0;
  const city = (code: string) =>
    ports.find((p) => p._id === code)?.name || code;
  const currency = best?.currency || "INR";
  const dateField = (i: number, title: string) => (
    <label>
      {title}
      <input
        required
        type="date"
        min={i ? q.legs[i - 1].date : today}
        value={q.legs[i].date}
        onChange={(e) => {
          if (e.target.value) edit(i, { date: e.target.value });
        }}
      />
    </label>
  );
  return (
    <section className="sky" id="book">
      <div className="wrap loose">
        {!compact && (
          <div className="hero">
            <Intro
              label="The low-fare finder"
              title="A better fare is a date away."
              description="Choose your route, compare nearby dates and see the full cost of getting there."
            />
            <div className="stack">
              <Card
                badge={
                  saving ? "Save " + money(saving, currency) : "Fare preview"
                }
                green
              >
                <h3>
                  {best
                    ? money(unit(best, q.cabin), currency) +
                      (saving && base
                        ? " instead of " + money(unit(base, q.cabin), currency)
                        : " one-way")
                    : "Explore nearby dates"}
                </h3>
                <small>
                  {best
                    ? "Fly " +
                      city(l.from) +
                      " to " +
                      city(l.to) +
                      " on " +
                      label(best.date) +
                      (saving ? " instead of " + label(l.date) : "") +
                      "."
                    : "Select a route to see sample fares."}
                </small>
              </Card>
              <p>Illustrative nonstop fares · one-way · per traveller</p>
            </div>
          </div>
        )}
        <form
          className="panel loose"
          onSubmit={(e) => {
            e.preventDefault();
            if (
              !criteria.safeParse(q).success ||
              q.legs.some(
                (a) =>
                  ![a.from, a.to].every((c) => ports.some((p) => p._id === c)),
              )
            )
              return fail("Choose valid airports and dates for each flight.");
            track("route_searched");
            actions.navigate(q);
          }}
        >
          <div className="line">
            <h3>Find a flight</h3>
            <div className="tripWidth">
              <Segments
                choices={["Round trip", "One way", "Multi-city"]}
                value={mode}
                set={change}
              />
            </div>
          </div>
          {q.legs.slice(0, round ? 1 : undefined).map((leg, i) => (
            <div className="two" key={i}>
              <div className="airportPair">
                <AirportField
                  title="From"
                  locked={i > 0}
                  code={leg.from}
                  set={(from) => edit(i, { from })}
                />
                <button
                  type="button"
                  className="accent airportSwap"
                  aria-label="Swap airports"
                  disabled={i > 0}
                  onClick={() => edit(i, { from: leg.to, to: leg.from })}
                >
                  <ArrowLeftRight size={iconSizes.navigation} />
                </button>
                <AirportField
                  title="To"
                  code={leg.to}
                  set={(to) => edit(i, { to })}
                />
              </div>
              <div className="two">
                {dateField(i, "Departure")}
                {round ? (
                  dateField(1, "Return")
                ) : i === 0 ? (
                  <Field
                    label="Cabin class"
                    options={cabins}
                    value={q.cabin}
                    set={(v) => {
                      update({ cabin: v as Query["cabin"], budget: 0 });
                      track("cabin_selected", v);
                    }}
                  />
                ) : i > 1 ? (
                  <button
                    type="button"
                    className="plain"
                    onClick={() => update({ legs: q.legs.slice(0, i) })}
                  >
                    Remove from here
                  </button>
                ) : null}
              </div>
            </div>
          ))}
          {mode === "Multi-city" && q.legs.length < 4 && (
            <button
              className="plain"
              type="button"
              onClick={() =>
                update({
                  legs: [
                    ...q.legs,
                    {
                      from: q.legs.at(-1)!.to,
                      to: "",
                      date: move(q.legs.at(-1)!.date, 1),
                    },
                  ],
                })
              }
            >
              + Add flight
            </button>
          )}
          <div className="two">
            <div className="stack">
              <Party q={q} update={update} />
              {round && (
                <Field
                  label="Cabin class"
                  options={cabins}
                  value={q.cabin}
                  set={(v) => {
                    update({ cabin: v as Query["cabin"], budget: 0 });
                    track("cabin_selected", v);
                  }}
                />
              )}
            </div>
            <div className="stack">
              <Card title="Lowest nonstop fares by day">
                <FareStrip fs={fs} q={q} choose={(date) => edit(0, { date })} />
                <Segments
                  choices={["Exact dates", "± 1 day", "± 3 days"]}
                  value={["Exact dates", "± 1 day", "", "± 3 days"][q.flex]}
                  set={(v) => {
                    update({
                      flex: v === "Exact dates" ? 0 : v === "± 1 day" ? 1 : 3,
                    });
                    track("flexible_dates_enabled");
                  }}
                />
              </Card>
              <div className="tight">
                <b>Max per traveller · each way</b>
                <div className="segments">
                  {[4000, 6000, 8000, 0].map((n) => (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={q.budget === n}
                      onClick={() => {
                        update({ budget: n });
                        track("budget_changed", String(n));
                      }}
                    >
                      {n ? money(n * 100, currency) : "Any fare"}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
          {error && (
            <p role="alert" className="notice">
              {error}
            </p>
          )}
          <div className="line">
            <Button>Search flights</Button>
            <small>
              {count(q) + q.infants} traveller(s) · Sample flights only. No real
              charges.
            </small>
          </div>
        </form>
      </div>
    </section>
  );
}
