import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import {
  mapRows,
  count,
  quote,
  meals,
  fares,
  rules,
  day,
  local,
  money,
  type Booking,
  type Selection,
  type Flight,
} from "@/lib/model";
import { api, useHost, host, track } from "@/lib/host";
import { Card, Section, Button, Total, Field, Segments } from "../ui";
import { Timeline } from "../flights/Results";
type Draft = {
  s: Selection;
  names: string[];
  step: number;
  ref: string;
  expires: number;
};
function Seats({
  s,
  fs,
  update,
}: {
  s: Selection;
  fs: Flight[];
  update: (v: Partial<Selection>) => void;
}) {
  const [pref, set] = useState<string>(useHost().user!.profile.seat);
  return (
    <Card title="Choose your seats">
      <p>
        Reserve seats for {money(35000, fs[0].currency)} per seat per flight or
        leave them blank for free automatic assignment. Lap infants share an
        adult seat.
      </p>
      <Segments
        choices={["Window", "Aisle", "Nearby"]}
        value={pref}
        set={set}
      />
      {fs.map((f, i) => {
        const rows = mapRows(f, s.q.cabin),
          chosen = s.seats[i],
          n = count(s.q);
        const choose = (a: string[]) => {
          const seats = [...s.seats];
          seats[i] = a;
          update({ seats });
          track("seat_selected", pref);
        };
        function suggest() {
          const free = rows.map((r) => r.filter((a) => !f.taken.includes(a)));
          if (pref === "Nearby") {
            const group = free.find((r) => r.length >= n);
            choose((group || free.flat()).slice(0, n));
            return;
          }
          const preferred = rows
            .flatMap((r) =>
              pref === "Window"
                ? [r[0], r.at(-1)!]
                : r.slice(
                    Math.ceil(r.length / 2) - 1,
                    Math.ceil(r.length / 2) + 1,
                  ),
            )
            .filter((a) => !f.taken.includes(a));
          choose([...new Set([...preferred, ...free.flat()])].slice(0, n));
        }
        return (
          <div className="stack" key={f._id}>
            <h4>
              {f.from} → {f.to} · {chosen.length}/{n}
            </h4>
            <div className="bar">
              <button className="plain" onClick={suggest}>
                Suggest seats
              </button>
              <button className="plain" onClick={() => choose([])}>
                Clear
              </button>
            </div>
            <small>
              {chosen.join(", ") || "No selection"} · Nearby seats depend on
              availability.
            </small>
            <div className="scroll tight">
              {rows.map((row) => (
                <div className="flex justify-center seatRow" key={row[0]}>
                  {row.map((a) => (
                    <button
                      className="seat"
                      key={a}
                      disabled={f.taken.includes(a)}
                      aria-pressed={chosen.includes(a)}
                      onClick={() =>
                        choose(
                          chosen.includes(a)
                            ? chosen.filter((x) => x !== a)
                            : [...chosen, a].slice(-n),
                        )
                      }
                    >
                      {a}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </Card>
  );
}
function Names({
  draft,
  save,
}: {
  draft: Draft;
  save: (names: string[]) => void;
}) {
  const { user } = useHost();
  const { register, handleSubmit } = useForm<{ names: string[] }>({
    defaultValues: { names: draft.names },
  });
  return (
    <form
      className="card group"
      onSubmit={handleSubmit((v) => save(v.names.map((n) => n.trim())))}
    >
      <h4>Traveller details</h4>
      <p>
        Use fictional names only. Choose a saved traveller or type a demo name.
      </p>
      <datalist id="saved">
        {user!.profile.saved.map((n, i) => (
          <option key={i}>{n}</option>
        ))}
      </datalist>
      {Array.from({ length: count(draft.s.q) + draft.s.q.infants }, (_, i) => (
        <label key={i}>
          {i < draft.s.q.adults
            ? "Adult"
            : i < count(draft.s.q)
              ? "Child"
              : "Infant"}{" "}
          {i + 1}
          <input
            {...register(`names.${i}`)}
            list="saved"
            required
            minLength={2}
            maxLength={60}
            pattern=".*\S.*\S.*"
            placeholder="Taylor Demo"
          />
        </label>
      ))}
      <Button>Continue to seats</Button>
    </form>
  );
}
export default function Checkout({
  old,
  close,
}: {
  old?: Booking;
  close?: () => void;
}) {
  const { user, now } = useHost();
  const [draft, set] = useState<Draft>(),
    [fs, load] = useState<Flight[]>([]),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [done, confirm] = useState<Booking>(),
    [alternatives, show] = useState<Flight[]>([]);
  useEffect(() => {
    async function start() {
      if (old) {
        set({
          s: { ...old, seats: old.reserved ?? old.seats },
          ref: old._id,
          names: old.names,
          step: 2,
          expires: Date.now() + 900000,
        });
        load(old.flights);
        return;
      }
      const saved =
        sessionStorage.getItem("checkout:" + user!._id) || user!.draft;
      const fresh = sessionStorage.getItem("selection");
      const d: Draft = fresh
        ? {
            s: JSON.parse(fresh),
            step: 0,
            names: [],
            ref: crypto
              .randomUUID()
              .replaceAll("-", "")
              .slice(0, 12)
              .toUpperCase(),
            expires: Date.now() + 900000,
          }
        : JSON.parse(saved || "null");
      if (!d) throw Error("Choose a flight before booking.");
      const results = d.s.lock ? [] : await host.search(d.s.q);
      const flights = d.s.lock
        ? await api<Flight[]>("lockedFlights", { s: d.s })
        : results.map((list, i) => list.find((f) => f._id === d.s.ids[i])!);
      if (flights.some((f) => !f))
        throw Error("This flight is no longer available.");
      load(flights);
      set(d);
      sessionStorage.removeItem("selection");
      sessionStorage.setItem("checkout:" + user!._id, JSON.stringify(d));
    }
    start().catch((e) => fail(e.message));
  }, [old, user]);
  useEffect(() => {
    if (!draft || old || done) return;
    sessionStorage.setItem("checkout:" + user!._id, JSON.stringify(draft));
    const timer = setTimeout(
      () =>
        void api("draft", { draft: JSON.stringify(draft) }).catch((e) =>
          fail(e.message),
        ),
      250,
    );
    return () => clearTimeout(timer);
  }, [draft, old, user, done]);
  if (done)
    return (
      <Section
        hero
        label="Booking confirmed"
        title={"Your reference · " + done._id}
        tone="sky"
      >
        <Card badge="Confirmed" green title="Your demo itinerary is ready">
          <p>No real payment or reservation was made.</p>
          <a className="btn" href="/my-trips">
            View my trips
          </a>
        </Card>
      </Section>
    );
  if (!draft)
    return (
      <section className="wrap stack">
        {error || "Loading booking…"}
        <a href="/" className="plain">
          Search flights
        </a>
      </section>
    );
  const { step, s, ref, names } = draft;
  const update = (v: Partial<Selection>) =>
    set({ ...draft, s: { ...s, ...v } });
  const base = quote(fs, s);
  const fee =
    (old?.fees || 0) +
    (old && s.fare === "Standard" && old.ids.join() !== s.ids.join()
      ? 150000 * count(s.q)
      : 0);
  const price = fee
    ? {
        ...base,
        items: { ...base.items, "Change fee": fee },
        total: base.total + fee,
      }
    : base;
  const steps = [
    "Review flights",
    "Traveller details",
    "Select seats",
    "Bags, meals and extras",
    "Review your trip",
    "Demo payment",
  ];
  async function pay() {
    wait(true);
    fail("");
    try {
      const b = await api<Booking>("commit", {
        ...draft,
        amount: price.total,
        version: old?.version || 0,
        action: old ? "change" : "pay",
      });
      sessionStorage.removeItem("checkout:" + user!._id);
      confirm(b);
      track("booking_completed");
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <Section
      hero
      tone="sky"
      label={
        (old ? "Manage booking" : "Booking") + " · Step " + (step + 1) + " of 6"
      }
      title={steps[step]}
    >
      <div className="hero">
        <div className="group">
          {old && step === 2 && old.fare !== "Basic" && (
            <Card title="Change a flight">
              <p>
                {old.fare === "Flex"
                  ? "No change fee."
                  : money(150000, fs[0].currency) +
                    " per seated traveller."}{" "}
                Fare differences apply.
              </p>
              {fs.map((f, i) => (
                <div key={f._id} className="stack">
                  <label>
                    {f.from} → {f.to}
                    <input
                      type="date"
                      min={day(new Date(now))}
                      value={s.q.legs[i].date}
                      onChange={async (e) => {
                        const date = e.target.value;
                        if (!date) return;
                        const q = {
                          ...s.q,
                          legs: [{ from: f.from, to: f.to, date }],
                          flex: 0 as const,
                        };
                        const [list] = await host.search(q);
                        show(list);
                        fail(list.length ? "" : "No flights that day.");
                      }}
                    />
                  </label>
                  {alternatives
                    .filter((a) => a.from === f.from && a.to === f.to)
                    .map((a) => (
                      <button
                        className="plain"
                        key={a._id}
                        onClick={() => {
                          const copy = [...fs];
                          copy[i] = a;
                          load(copy);
                          show([]);
                          update({
                            ids: copy.map((x) => x._id),
                            q: {
                              ...s.q,
                              legs: copy.map(({ from, to, date }) => ({
                                from,
                                to,
                                date,
                              })),
                            },
                            seats: s.seats.map((r, k) => (k === i ? [] : r)),
                          });
                        }}
                      >
                        {a.number} · {local(a.depart, a.zones[0])}
                      </button>
                    ))}
                </div>
              ))}
            </Card>
          )}
          {(step === 0 || step >= 4) && (
            <>
              {fs.map((f, i) => (
                <Card key={f._id}>
                  <Timeline f={f} />
                  <p>
                    {s.q.cabin} · {s.fare} ·{" "}
                    {s.seats[i].join(", ") || "Automatic seating"}
                  </p>
                </Card>
              ))}
              <Card title={s.fare + " fare"}>
                <p>{rules[fares.indexOf(s.fare)]}</p>
                {step >= 4 && (
                  <>
                    <p>{names.join(" · ")}</p>
                    <p>
                      {s.meal} meal · {s.bags} extra bags per flight{" "}
                      {s.priority ? "· Priority boarding" : ""}
                    </p>
                  </>
                )}
              </Card>
            </>
          )}
          {step === 1 && (
            <Names
              draft={draft}
              save={(names) => set({ ...draft, names, step: 2 })}
            />
          )}
          {step === 2 && <Seats {...{ fs, s, update }} />}
          {step === 3 && (
            <Card title="Personalise your journey">
              <Field
                label={
                  "Extra 23 kg bags per flight · " +
                  money(180000, price.currency) +
                  " each"
                }
                value={String(s.bags)}
                options={Array.from({ length: 10 }, (_, i) => String(i))}
                set={(v) => {
                  update({ bags: +v });
                  track("baggage_selected", v);
                }}
              />
              <Field
                label="Meal preference"
                options={meals}
                value={s.meal}
                set={(meal) => update({ meal })}
              />
              <label className="check">
                <input
                  type="checkbox"
                  checked={s.priority}
                  onChange={() => update({ priority: !s.priority })}
                />
                Priority boarding · {money(45000, price.currency)} per seat
              </label>
            </Card>
          )}
          {step === 5 && (
            <Card title="Simulated payment only">
              <p>
                No card details are required. This demo won’t charge you or
                issue a real ticket.
              </p>
            </Card>
          )}
          {error && (
            <div className="notice" role="alert">
              {error} <button onClick={() => location.reload()}>Refresh</button>
            </div>
          )}
        </div>
        <div className="group">
          <Total price={price} />
          {old && (
            <h4>
              Difference ·{" "}
              {money(price.total - old.price.total, price.currency)}
            </h4>
          )}
          {!old &&
            step === 4 &&
            user!.balance >= 18000 &&
            (s.miles ||
              base.items["Base fare"] + base.items["Taxes and fees"] >
                4200) && (
              <Card title="Tideway Miles">
                <label className="check">
                  <input
                    type="checkbox"
                    checked={s.miles}
                    onChange={() => {
                      update({ miles: !s.miles });
                      track("miles_redemption_started");
                    }}
                  />
                  Use 18,000 of {user!.balance.toLocaleString()} miles
                </label>
              </Card>
            )}
          <div className="bar">
            {step > (old ? 2 : 0) ? (
              <Button
                secondary
                onClick={() => set({ ...draft, step: step - 1 })}
              >
                Back
              </Button>
            ) : old ? (
              <Button secondary onClick={close}>
                Cancel edits
              </Button>
            ) : null}
            {step !== 1 &&
              (step === 5 ? (
                <Button disabled={busy} onClick={pay}>
                  {old ? "Confirm changes" : "Confirm demo payment"}
                </Button>
              ) : (
                <Button
                  disabled={busy}
                  onClick={async () => {
                    if (step !== 4) return set({ ...draft, step: step + 1 });
                    wait(true);
                    fail("");
                    try {
                      const expires = await api<number>("quote", {
                        ref,
                        s,
                        amount: price.total,
                      });
                      set({ ...draft, step: 5, expires });
                    } catch (e) {
                      fail((e as Error).message);
                    } finally {
                      wait(false);
                    }
                  }}
                >
                  Continue
                </Button>
              ))}
          </div>
        </div>
      </div>
    </Section>
  );
}
