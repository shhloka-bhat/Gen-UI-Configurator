import { useState, useEffect } from "react";
import type { Flight, Booking, Ticket } from "@/lib/model";
import { money } from "@/lib/model";
import { api, useHost } from "@/lib/host";
import { scenarios } from "@/lib/replays";
import { Card, Section, Button, Rows } from "./ui";
type Report = {
  flights: Flight[];
  bookings: Booking[];
  tickets: Ticket[];
  searches: number;
  count: number;
  revenue: { _id: string; amount: number }[];
  events: {
    _id: string;
    session: string;
    at: string;
    name: string;
    surface: string;
    value: string;
  }[];
};
export default function Admin() {
  const { dev } = useHost();
  const [r, set] = useState<Report>(),
    [term, filter] = useState(""),
    [flight, edit] = useState<Flight>(),
    [msg, notify] = useState("");
  async function run(op = "admin", values: object = {}) {
    try {
      if (op !== "admin") await api(op, values);
      set(await api<Report>("admin", { term }));
      notify(op === "admin" ? "" : "Saved.");
    } catch (e) {
      notify((e as Error).message);
    }
  }
  useEffect(() => {
    api<Report>("admin")
      .then(set)
      .catch((e) => notify(e.message));
  }, []);
  return (
    <Section hero tone="mist" label="Operations" title="Admin portal">
      <p role="status">{msg}</p>
      {r && (
        <>
          <Card title="Booking activity">
            <Rows
              rows={{
                "Consented searches (30 days)": r.searches,
                Bookings: r.count,
                ...Object.fromEntries(
                  r.revenue.map((x) => [
                    "Confirmed · " + x._id,
                    money(x.amount, x._id),
                  ]),
                ),
              }}
            />
          </Card>
          <div className="two">
            <Card title="Schedules and inventory">
              <label>
                Flight ID prefix
                <input
                  placeholder="2027-06-19-BLR-NAG"
                  value={term}
                  onChange={(e) => filter(e.target.value)}
                />
              </label>
              <Button onClick={() => run()}>Find flights</Button>
              <div className="scroll stack">
                {r.flights.map((f) => (
                  <button className="plain" key={f._id} onClick={() => edit(f)}>
                    {f._id} · {f.status} · {f.taken.length} booked
                  </button>
                ))}
              </div>
            </Card>
            <form
              key={flight?._id}
              className="card stack"
              onSubmit={(e) => {
                e.preventDefault();
                const v = Object.fromEntries(new FormData(e.currentTarget));
                run("flight", {
                  ...v,
                  rows: +v.rows,
                  width: +v.width,
                  duration: +v.duration,
                  base: +v.base,
                });
              }}
            >
              <h4>Save flight or use a new ID to create</h4>
              <small>
                Booked flights allow only fare and status updates. Times are
                UTC.
              </small>
              <div className="two">
                {(
                  [
                    "_id",
                    "number",
                    "from",
                    "to",
                    "depart",
                    "duration",
                    "aircraft",
                    "rows",
                    "width",
                    "currency",
                    "base",
                    "status",
                  ] as const
                ).map((k) => (
                  <label key={k}>
                    {k === "base" ? "Base in minor units" : k}
                    {k === "status" ? (
                      <select name={k} defaultValue={flight?.status}>
                        {["Scheduled", "Delayed", "Cancelled"].map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                    ) : (
                      <input name={k} required defaultValue={flight?.[k]} />
                    )}
                  </label>
                ))}
              </div>
              <Button>Save flight</Button>
            </form>
          </div>
          <form
            className="card group"
            onSubmit={(e) => {
              e.preventDefault();
              run("airport", Object.fromEntries(new FormData(e.currentTarget)));
            }}
          >
            <h4>Add or update airport</h4>
            <div className="three">
              {["_id", "name", "zone"].map((k, i) => (
                <label key={k}>
                  {["IATA code", "City", "IANA time zone"][i]}
                  <input required name={k} />
                </label>
              ))}
            </div>
            <Button>Save airport</Button>
          </form>
          <div className="two">
            <Card title="Booking review">
              <div className="scroll stack">
                {r.bookings.map((b) => (
                  <div className="line" key={b._id}>
                    {b._id} · {b.status}
                    {b.status !== "Cancelled" && (
                      <button
                        className="plain"
                        onClick={() =>
                          run(b.status === "Confirmed" ? "void" : "release", {
                            id: b._id,
                          })
                        }
                      >
                        {b.status === "Confirmed"
                          ? "Hold for review"
                          : "Release"}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </Card>
            <Card title="Support">
              {r.tickets.map((t) => (
                <div key={t._id}>
                  {t.body} · {t.status}{" "}
                  {t.status === "Open" && (
                    <button
                      className="plain"
                      onClick={() => run("resolve", { id: t._id })}
                    >
                      Resolve
                    </button>
                  )}
                </div>
              ))}
            </Card>
          </div>
          {dev && (
            <Card title="Development journey inspector">
              <div className="bar">
                {Object.keys(scenarios).map((scenario) => (
                  <Button
                    secondary
                    key={scenario}
                    onClick={() => run("replay", { scenario })}
                  >
                    {scenario}
                  </Button>
                ))}
                <Button onClick={() => run("resetReplay")}>
                  Reset replays
                </Button>
              </div>
              <div className="scroll">
                {r.events.map((e) => (
                  <p key={e._id}>
                    {e.at} · {e.session.slice(0, 20)} · {e.surface} · {e.name}{" "}
                    {e.value}
                  </p>
                ))}
              </div>
            </Card>
          )}
        </>
      )}
    </Section>
  );
}
