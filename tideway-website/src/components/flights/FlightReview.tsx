import { iconSizes } from "../../../design/design-config";
import { useState, useEffect, useRef } from "react";
import {
  Plane,
  ArrowRight,
  BaggageClaim,
  BriefcaseBusiness,
  Armchair,
  Clock,
  LockKeyhole,
  ChevronRight,
  Ticket,
  WifiOff,
  Utensils,
} from "lucide-react";
import {
  type Query,
  type Flight,
  type Selection,
  fares,
  rules,
  count,
  label,
  money,
  quote,
  promos,
} from "@/lib/model";
import { clock, duration, city, zone } from "@/lib/india";
import { api, host, track, useHost, useActions } from "@/lib/host";
type Code = keyof typeof promos;
function AirportTime({ f, end = false }: { f: Flight; end?: boolean }) {
  const code = end ? f.to : f.from,
    at = end ? f.arrive : f.depart;
  return (
    <div className={"airportTime " + (end ? "text-right" : "")}>
      <p>
        {label(new Date(at).toLocaleDateString("sv-SE", { timeZone: zone }))}
      </p>
      <h2>{clock(at)}</h2>
      <b>
        {code} - {city(code)[0]}
      </b>
      <p>{city(code)[1]}</p>
      <small>Terminal {f.terminals?.[end ? 1 : 0] || "TBC"}</small>
    </div>
  );
}
function Itinerary({ f, s }: { f: Flight; s: Selection }) {
  const n = fares.indexOf(s.fare),
    stops = f.via ? f.via.split(" · ").length : 0;
  return (
    <article className="paper loose">
      <div>
        <h2 className="bar">
          {city(f.from)[0]} <ArrowRight size={iconSizes.standard} />{" "}
          {city(f.to)[0]}
        </h2>
        <p>
          <b>{label(f.date)}</b> ·{" "}
          {stops
            ? stops + " stop" + (stops > 1 ? "s" : "") + " via " + f.via
            : "Non-stop"}{" "}
          · {duration(f.duration)} · {s.q.cabin} · {s.fare}
        </p>
      </div>
      <div className="bar">
        <span className="wing">
          <Plane size={iconSizes.standard} />
        </span>
        <b>Tideway Air</b>
        <p>{f.number}</p>
        {f.status !== "Scheduled" ? (
          <span className="badge">{f.status}</span>
        ) : (
          f.onTime && (
            <span className="badge green bar">
              <Clock size={iconSizes.status} />
              {f.onTime}% on time
            </span>
          )
        )}
      </div>
      <div className="infoGrid">
        <div className="timings">
          <AirportTime f={f} />
          <div className="journey">
            {duration(f.duration)}
            <div className="rail" />
          </div>
          <AirportTime f={f} end />
        </div>
        <div className="group">
          <p>Baggage</p>
          <span className="bar">
            <BriefcaseBusiness size={iconSizes.control} />
            Cabin <b>7 kg per traveller</b>
          </span>
          <span className="bar">
            <BaggageClaim size={iconSizes.control} />
            Check-in{" "}
            <b>{n ? n + " × 15 kg per traveller" : "Available as an extra"}</b>
          </span>
        </div>
      </div>
      <div className="bar amenities">
        <Plane size={iconSizes.inline} />
        {f.aircraft}
        <Armchair size={iconSizes.inline} />
        {s.q.cabin === "Business" ? "2 × 2 seats" : "3 × 3 seats"}
        <Utensils size={iconSizes.inline} />
        {f.mealIncluded ? "Meal included" : "Meal on request"}
        <WifiOff size={iconSizes.inline} />
        No Wi-Fi
      </div>
    </article>
  );
}
export default function FlightReview({
  q,
  fs,
  fare,
  select,
}: {
  q: Query;
  fs: Flight[];
  fare: Selection["fare"];
  select: (v: Selection["fare"]) => void;
}) {
  const { user } = useHost(),
    actions = useActions();
  const [promo, apply] = useState<Code | undefined>("NEWYEAR"),
    [code, type] = useState(""),
    [error, fail] = useState(""),
    [all, more] = useState(false),
    [lock, hold] = useState<string>(),
    [message, notify] = useState("");
  const s: Selection = {
    q,
    ids: fs.map((f) => f._id),
    fare,
    bags: 0,
    seats: fs.map(() => []),
    miles: false,
    priority: false,
    meal: user?.profile.meal || "Standard",
    promo,
    lock,
  };
  const price = quote(fs, s),
    valid = fs.every((f) => host.seats(f, q).length >= count(q)),
    flex = fare === "Flex";
  function change(v: Selection["fare"]) {
    select(v);
    track("fare_selected", v);
  }
  async function lockPrice() {
    try {
      const id = await api<string>("lock", { s, bases: fs.map((f) => f.base) });
      hold(id);
      notify(
        "Base fares locked for 15 minutes. Seats are subject to availability.",
      );
    } catch (e) {
      notify((e as Error).message);
    }
  }
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !new URLSearchParams(location.search).has("lock"))
      return;
    started.current = true;
    void lockPrice();
    // Only request a lock on the initial arrival from a result card.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!lock) return;
    const t = setTimeout(() => {
      hold(undefined);
      notify("Lock expired. Your fare will be checked again at checkout.");
    }, 900000);
    return () => clearTimeout(t);
  }, [lock]);
  return (
    <div className="stage mist">
      <div className="desk review">
        <aside className="group">
          <div className="paper loose">
            <h3>Offers for you</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const v = code.trim().toUpperCase();
                if (!Object.hasOwn(promos, v))
                  return fail("Enter a code listed below.");
                apply(v as Code);
                more(true);
                fail("");
                type("");
              }}
            >
              <div className="coupon">
                <input
                  aria-label="Promo code"
                  placeholder="Have a promo code?"
                  value={code}
                  onChange={(e) => type(e.target.value)}
                />
                <button className="plain">Apply</button>
              </div>
              {error && <p role="alert">{error}</p>}
            </form>
            {(Object.keys(promos) as Code[])
              .filter((v, i) => all || i < 3 || v === promo)
              .map((v) => (
                <div key={v} className="offerChoice">
                  <label>
                    <input
                      type="radio"
                      name="offer"
                      checked={promo === v}
                      onChange={() => {
                        apply(v);
                        fail("");
                      }}
                    />
                    <b>{v}</b>
                    <b>{money(promos[v])} off</b>
                  </label>
                  <p className={promo === v ? "success" : ""}>
                    {promo === v
                      ? "Coupon applied. You save " +
                        money(-price.items["Instant off"]) +
                        " on this booking."
                      : "Save " +
                        money(promos[v]) +
                        " on your domestic flight."}
                  </p>
                  <details>
                    <summary>Know more</summary>
                    <p>
                      One code per booking. Applies to the flight fare before
                      extras and miles.
                    </p>
                  </details>
                </div>
              ))}
            <hr />
            <div className="line">
              <button className="plain" onClick={() => more(!all)}>
                {all ? "Show fewer" : "View all offers ›"}
              </button>
              {promo && (
                <button className="plain" onClick={() => apply(undefined)}>
                  Remove offer
                </button>
              )}
            </div>
          </div>
          <div className="paper group">
            <div className="line">
              <h3>Fare summary</h3>
              <p>
                {count(q) + q.infants} traveller
                {count(q) + q.infants === 1 ? "" : "s"}
              </p>
            </div>
            <div className="line">
              Fare type
              <b className={flex ? "success" : ""}>
                {flex ? "Refundable" : "Non-refundable"}
              </b>
            </div>
            {Object.entries(price.items)
              .filter(([, v]) => v)
              .map(([k, v]) => (
                <div key={k} className={"line " + (v < 0 ? "success" : "")}>
                  {k}
                  <b>
                    {v < 0 ? "−" : ""}
                    {money(Math.abs(v))}
                  </b>
                </div>
              ))}
            <hr />
            <div className="line">
              <b>Total</b>
              <h3>{money(price.total)}</h3>
            </div>
          </div>
        </aside>
        <div className="reviewMain group">
          {fs.map((f) => (
            <Itinerary key={f._id} f={f} s={s} />
          ))}
          <div className="paper loose">
            <div className="line">
              <h3>Refund on cancellation</h3>
              <a className="plain" href="#policy">
                Cancellation &amp; rescheduling policy ›
              </a>
            </div>
            <div>
              <b>{fs.map((f) => f.from + " – " + f.to).join(" · ")}</b>
              <div className={"refund " + (flex ? "refundable" : "")}>
                <strong>{flex ? "Fully refundable" : "Non-refundable"}</strong>
                <div>
                  <Ticket size={iconSizes.action} />
                  <Plane size={iconSizes.action} />
                </div>
              </div>
              <div className="line">
                <b>Now</b>
                <div className="text-right">
                  <b>Departure</b>
                  <p>
                    {label(fs[0].date)} · {clock(fs[0].depart)}
                  </p>
                </div>
              </div>
            </div>
            <label className="check">
              <input
                type="checkbox"
                checked={flex}
                onChange={() => change(flex ? "Basic" : "Flex")}
              />
              {flex
                ? "Free cancellation included with Flex"
                : "Add free cancellation with Flex · +" +
                  money(quote(fs, { ...s, fare: "Flex" }).total - price.total)}
            </label>
            <details id="policy">
              <summary>Fare conditions</summary>
              <p>
                Cancel before departure and before checking in. Flex refunds
                your payment and redeemed miles. Standard changes cost ₹1,500
                per seated traveller plus any fare difference. Basic cannot be
                changed.
              </p>
            </details>
          </div>
          <div className="paper group">
            <h3>Choose your fare</h3>
            <div className="fareChoices">
              {fares.map((v, i) => (
                <button
                  key={v}
                  aria-pressed={fare === v}
                  onClick={() => change(v)}
                >
                  <b>{v}</b>
                  <h4>{money(quote(fs, { ...s, fare: v }).total)}</h4>
                  <small>{rules[i]}</small>
                </button>
              ))}
            </div>
            <button className="plain" onClick={() => actions.navigate(q)}>
              Change flights
            </button>
          </div>
          <div className="paper checkoutBar">
            <div className="line">
              <div className="bar">
                <h3>{money(price.total)}</h3>
                {promo && (
                  <del>{money(price.total - price.items["Instant off"])}</del>
                )}
              </div>
              <div className="bar">
                <button
                  className="outline"
                  disabled={!!lock || !valid}
                  onClick={lockPrice}
                >
                  <LockKeyhole size={iconSizes.inline} />
                  {lock ? "Price locked" : "Lock price"}
                </button>
                <button
                  className="btn"
                  disabled={!valid}
                  onClick={() => {
                    track("booking_started");
                    actions.select(s);
                  }}
                >
                  {valid ? "Continue" : "Sold out"}{" "}
                  <ChevronRight size={iconSizes.control} />
                </button>
              </div>
            </div>
            {message && <p role="status">{message}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
