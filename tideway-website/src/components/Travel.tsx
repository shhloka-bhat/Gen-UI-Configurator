import { useState, useEffect } from "react";
import { type Booking, day, move, fares, rules } from "@/lib/model";
import { useHost, useActions, host, track, api } from "@/lib/host";
import { Button, Card, Rows, Intro, Section } from "./ui";
import SearchForm, { initial } from "./flights/SearchForm";
import AdaptiveSlot from "./slots/AdaptiveSlot";
function useStart() {
  const actions = useActions();
  const { now } = useHost();
  return function start(from: string, to: string, business = false) {
    const q = initial(day(new Date(now)), from);
    q.legs[0].to = to;

    q.budget = 0;
    if (business) {
      q.cabin = "Business";
    }
    actions.navigate(q);
  };
}
export function Home() {
  const start = useStart(),
    actions = useActions();
  const { user } = useHost();
  const [pending, setPending] = useState(false);
  const [trip, set] = useState<Booking>();
  useEffect(() => {
    setPending(Boolean(user && sessionStorage.getItem("selection")));
    if (user)
      host
        .trips()
        .then((rows) =>
          set(
            rows
              .filter(
                (b) =>
                  b.status === "Confirmed" &&
                  Date.parse(b.flights[0].depart) > Date.now(),
              )
              .sort((a, b) =>
                a.flights[0].depart.localeCompare(b.flights[0].depart),
              )[0],
          ),
        );
  }, [user]);
  return (
    <AdaptiveSlot name="home">
      {pending && (
        <div className="wrap line resumeTrip">
          <b>Your selected flights are ready to review.</b>
          <a href="/booking" className="btn">
            Resume checkout
          </a>
        </div>
      )}
      <SearchForm />
      {user && (
        <Section
          label="Your travel desk"
          title="Pick up where you left off"
          tone="mist"
        >
          <div className="two">
            <Card title="Recent searches">
              {user.recent.slice(0, 3).map((q, i) => (
                <button
                  key={i}
                  className="plain"
                  onClick={() => actions.navigate(q)}
                >
                  {q.legs[0].from} → {q.legs[0].to} · {q.legs[0].date}
                </button>
              ))}
              <a className="plain" href="/account">
                Saved travellers and preferences
              </a>
            </Card>
            <Card title={trip ? "Upcoming trip · " + trip._id : "My trips"}>
              {trip && (
                <h3>
                  {trip.flights[0].from} → {trip.flights[0].to} ·{" "}
                  {trip.flights[0].date}
                </h3>
              )}
              <a className="btn" href="/my-trips">
                Manage trips
              </a>
            </Card>
          </div>
        </Section>
      )}
      <Section
        label="Featured destinations"
        title="Where will you go next?"
        description="Explore sample routes and compare the lowest fares by day."
      >
        <div className="three">
          {[
            ["BLR", "NAG", "Bengaluru to Nagpur"],
            ["BOM", "GOI", "Mumbai to Goa"],
            ["DEL", "BLR", "New Delhi to Bengaluru"],
          ].map(([a, b, title]) => (
            <Card key={a} badge="Nonstop available" title={title}>
              <h3>
                {a} <span className="accent">→</span> {b}
              </h3>
              <Button onClick={() => start(a, b)}>View fares</Button>
            </Card>
          ))}
        </div>
      </Section>
      <Section
        tone="mist"
        label="Before you book"
        title="Know what comes with your ticket"
        description="Compare the space, baggage and flexibility you need."
      >
        <div className="three">
          {[
            [
              "Cabins and fares",
              "Compare Economy, Premium Economy and Business, including seats and change options.",
              "/cabins",
              "Compare cabins",
            ],
            [
              "Family travel",
              "Plan nearby seats, checked bags and a budget for everyone.",
              "/family",
              "Plan a family trip",
            ],
            [
              "Your first flight",
              "Find out how connections work and prepare for departure with a checklist.",
              "/help",
              "Get travel help",
            ],
          ].map(([t, p, url, cta]) => (
            <Card title={t} key={t}>
              <p>{p}</p>
              <a className="outline" href={url}>
                {cta}
              </a>
            </Card>
          ))}
        </div>
      </Section>
    </AdaptiveSlot>
  );
}
export function Cabins() {
  const start = useStart();
  const [seat, set] = useState("2A");
  return (
    <>
      <section className="night">
        <div className="wrap split">
          <div className="group">
            <Intro
              label="The Tideway Business experience"
              title="Arrive with more room to breathe."
              description="Make the journey part of the trip: more personal space, a quieter start and flexible fare choices."
            />
            <a className="outline" href="#compare">
              Compare cabins and fares
            </a>
          </div>
          <div className="sky pad loose businessText">
            <span className="accent">Tideway Business</span>
            <h2>More space in every row</h2>
            <div className="intro businessCopy">
              Just four seats across. Check the seat map when you choose a
              flight.
            </div>
            <Card title={seat + " · Business suite"} badge="Seat preview" green>
              <div className="segments tiles">
                {["2A", "2B", "2C", "2D"].map((n, i) => (
                  <button
                    key={n}
                    aria-pressed={seat === n}
                    onClick={() => set(n)}
                  >
                    {n}
                    <span>{i === 0 || i === 3 ? "Window" : "Aisle"}</span>
                  </button>
                ))}
              </div>
              <small>
                Illustrative configuration. Aircraft and seats may change.
              </small>
            </Card>
          </div>
        </div>
      </section>
      <Section
        id="compare"
        label="Make it your journey"
        title="Choose your cabin, then your flight"
        description="Sample one-way fares from Mumbai to New Delhi."
      >
        <div className="two">
          <Card title="Choose your cabin">
            <Rows
              rows={{
                "Economy · standard seat": "₹5,400",
                "Premium Economy · extra space": "₹8,640",
                "Business · four seats across": "₹15,120",
              }}
            />
          </Card>
          <Card title="Business fare options">
            <Rows
              rows={{
                "Business Basic": "₹15,120",
                "Business Standard": "₹15,920",
                "Business Flex": "₹16,720",
              }}
            />
          </Card>
        </div>
        <Button onClick={() => start("BOM", "DEL", true)}>
          Search Business flights
        </Button>
      </Section>
      <Section
        tone="mist"
        label="From terminal to touchdown"
        title="Comfort at every stage"
      >
        <div className="two">
          <Card badge="Included" green title="Lounge access in Mumbai">
            <Rows
              rows={{
                Terminal: "T1 · after security",
                Access: "Eligible Business fare",
              }}
            />
          </Card>
          <Card title="The Business cabin">
            <Rows
              rows={{
                "At the airport": "Priority boarding",
                "On board": "Dining and extra legroom",
                "Checked baggage": "Check fare allowance",
              }}
            />
          </Card>
        </div>
      </Section>
    </>
  );
}
export function Family() {
  const { now } = useHost(),
    q = initial(day(new Date(now)), "BOM");
  q.legs[0].to = "GOI";
  q.legs.push({ from: "GOI", to: "BOM", date: move(q.legs[0].date, 7) });
  q.adults = 2;
  q.ages = [6, 8];
  q.flex = 0;
  q.budget = 0;
  const [bags, set] = useState(1);
  return (
    <>
      <Section
        hero
        tone="mist"
        label="Family travel"
        title="The best part is going together."
        description="Plan seats, bags and a budget for everyone before picking a flight."
      >
        <div className="two">
          <Card
            badge="4 seats nearby"
            green
            title="Two adjacent pairs · rows 18–19"
          >
            <Rows
              rows={{ "18A + 18B": "Window pair", "19A + 19B": "Window pair" }}
            />
            <p>Choose Nearby at checkout. Seats depend on availability.</p>
          </Card>
          <Card title="Mumbai to Goa · sample return">
            <label>
              23 kg bags each way
              <input
                type="number"
                min={0}
                max={9}
                value={bags}
                onChange={(e) =>
                  set(Math.min(9, Math.max(0, Math.floor(+e.target.value))))
                }
              />
            </label>
            <Rows
              rows={{
                "2 adults + 2 children": "₹21,000",
                "Bags · ₹1,800 each way":
                  "₹" + (bags * 3600).toLocaleString("en-IN"),
                "Seat selection": "₹2,800",
              }}
            />
            <h3>₹{(23800 + bags * 3600).toLocaleString("en-IN")}</h3>
          </Card>
        </div>
      </Section>
      <SearchForm preset={q} compact />
    </>
  );
}
export function Help() {
  const [done, set] = useState([true, false, false]),
    [message, show] = useState("");
  useEffect(() => {
    track("help_opened");
    const saved = localStorage.getItem("checklist");
    if (saved) set(JSON.parse(saved));
  }, []);
  return (
    <>
      <Section
        hero
        tone="sky"
        label="Help centre"
        title="Let’s get you there, one step at a time."
        description="Illustrative demo policies for your first flight and beyond."
      >
        <div className="two">
          <Card title="What happens next?">
            {[
              "Find a flight",
              "Compare fares",
              "Add your details",
              "Review and pay",
            ].map((n, i) => (
              <div className="tight" key={n}>
                <span className="eyebrow">0{i + 1}</span>
                <h4>{n}</h4>
                <p>
                  {
                    [
                      "Choose where and when you’d like to travel.",
                      "See the bags, seats and changes included.",
                      "Use fictional names for every traveller.",
                      "Double-check your trip and the full price.",
                    ][i]
                  }
                </p>
              </div>
            ))}
            <a className="btn" href="/">
              Find a flight
            </a>
          </Card>
          <div className="stack" id="bags">
            <Card title="Will it fit under the seat?">
              <p>A small personal item is included on every fare.</p>
              <Rows rows={{ "Personal item limit": "40 × 30 × 15 cm" }} />
              <small>Measure the bag including wheels and handles.</small>
            </Card>
            {fares.map((f, i) => (
              <details key={f}>
                <summary>What does {f} include?</summary>
                <p>
                  {rules[i]}. Included bags weigh up to 15 kg each. Extra 23 kg
                  bags are available at checkout.
                </p>
              </details>
            ))}
            <details open>
              <summary>What is a connection?</summary>
              <p>
                You change planes at an airport before reaching your final
                destination.
              </p>
            </details>
          </div>
        </div>
      </Section>
      <Section
        id="prepare"
        label="Travel preparation"
        title="Get ready before you go"
      >
        <div className="two">
          <Card
            title="Before you leave home"
            badge={done.filter(Boolean).length + " of 3 complete"}
          >
            {[
              "Check your photo ID",
              "Confirm your departure terminal",
              "Download boarding pass",
            ].map((s, i) => (
              <label key={s} className="check">
                <input
                  type="checkbox"
                  checked={done[i]}
                  onChange={() => {
                    const next = done.map((v, k) => (i === k ? !v : v));
                    set(next);
                    localStorage.setItem("checklist", JSON.stringify(next));
                  }}
                />
                {s}
              </label>
            ))}
          </Card>
          <Card title="Need help with travel documents?">
            <p>
              Check your airport’s guidance for domestic departures and accepted
              photo identification.
            </p>
            <a className="plain" href="https://www.aai.aero/">
              Airports Authority of India
            </a>{" "}
          </Card>
        </div>
      </Section>
      <Section tone="mist" label="Support" title="Contact us" id="contact">
        <div className="two">
          <form
            className="card group"
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
              try {
                const ref = await api("support", {
                  body: new FormData(form).get("body"),
                });
                show("Ticket " + ref + " · Open");
                form.reset();
              } catch (e) {
                show((e as Error).message);
              }
            }}
          >
            <label>
              How can we help?
              <textarea
                name="body"
                minLength={5}
                maxLength={1000}
                required
                placeholder="Demo requests only. Leave out private details."
              />
            </label>
            <Button>Submit request</Button>
            <p role="status">{message}</p>
          </form>
          <Card title="Accessibility and privacy">
            <p id="accessibility">
              Use the form to request assistance with seating or airport access.
            </p>
            <p id="privacy">
              We store demo bookings and preferences. Opt into usage tracking or
              clear your history in your account.
            </p>
            <p id="terms">
              Demo terms · No actual tickets, charges or rights of carriage. All
              itineraries and boarding passes are invalid for travel.
            </p>
          </Card>
        </div>
      </Section>
    </>
  );
}
