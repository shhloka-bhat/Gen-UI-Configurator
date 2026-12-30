import { useEffect, useState } from "react";
import { type Booking, local, money, fares, rules } from "@/lib/model";
import { host, useHost, track, api } from "@/lib/host";
import { Card, Section, Button, Total } from "../ui";
import Checkout from "../booking/Checkout";
import { Timeline } from "../flights/Results";
import AdaptiveSlot from "../slots/AdaptiveSlot";
function download(b: Booking, i?: number) {
  const pass = i !== undefined;
  const text = [
    "TIDEWAY AIR · DEMO " + (pass ? "BOARDING PASS" : "ITINERARY"),
    "NOT VALID FOR TRAVEL",
    b._id + " · " + b.status,
    b.names.join(", "),
    ...b.flights.flatMap((f, k) =>
      pass && i !== k
        ? []
        : [
            f.number +
              " · " +
              f.from +
              " " +
              local(f.depart, f.zones[0]) +
              " → " +
              f.to +
              " " +
              local(f.arrive, f.zones[1]),
            "Seats " + b.seats[k].join(", "),
          ],
    ),
    b.fare + " · " + money(b.price.total, b.price.currency),
  ].join("\n");
  const a = document.createElement("a");
  a.href = "data:text/plain;charset=utf-8," + encodeURIComponent(text);
  a.download = b._id + (pass ? "-boarding-pass" : "-itinerary") + ".txt";
  a.click();
}
export default function Trips({ check = false }: { check?: boolean }) {
  const { now, windowHours } = useHost();
  const [list, set] = useState<Booking[]>(),
    [editing, edit] = useState<Booking>(),
    [error, fail] = useState("");
  useEffect(() => {
    track(check ? "check_in_started" : "trip_viewed");
    host
      .trips()
      .then(set)
      .catch((e) => fail(e.message));
  }, [check]);
  if (editing) return <Checkout old={editing} close={() => edit(undefined)} />;
  async function act(b: Booking, action: string) {
    try {
      await api("commit", {
        action,
        ref: b._id,
        version: b.version,
        names: b.names,
        s: b,
        amount: b.fare === "Flex" ? b.price.total : 0,
        expires: 0,
      });
      if (action === "check") track("check_in_completed");
      set(await host.trips());
      fail("");
    } catch (e) {
      fail((e as Error).message);
    }
  }
  return (
    <AdaptiveSlot name="trips">
      <Section
        hero
        tone="mist"
        label="Your travel desk"
        title={check ? "Online check-in" : "My trips"}
        description={
          check
            ? "Check-in opens " +
              windowHours +
              " hours before your flight. Confirm the assigned seats to continue."
            : "Review your itinerary, update your booking or check in."
        }
      >
        {error && (
          <p role="alert" className="notice">
            {error}
          </p>
        )}
        {!list ? (
          "Loading trips…"
        ) : !list.length ? (
          <Card title="No bookings yet">
            <a href="/" className="btn">
              Find a flight
            </a>
          </Card>
        ) : (
          ["Upcoming", "Past"].map((group, k) => {
            const rows = list.filter(
              (b) => Number(Date.parse(b.flights.at(-1)!.arrive) < now) === k,
            );
            return rows.length ? (
              <div className="group" key={group}>
                <h3>{group}</h3>
                <div className="two">
                  {rows.map((b) => {
                    const next = b.checked.length,
                      f = b.flights[next],
                      hours = f ? (Date.parse(f.depart) - now) / 3600000 : -1,
                      active = b.status === "Confirmed";
                    return (
                      <Card
                        key={b._id}
                        badge={b.status + " · Ref. " + b._id}
                        title={b.names.join(", ")}
                      >
                        {b.flights.map((flight, i) => (
                          <div className="stack" key={flight._id}>
                            <Timeline f={flight} />
                            <b>Seats · {b.seats[i].join(", ")}</b>
                            {b.checked.includes(flight._id) && (
                              <>
                                <span className="badge green">
                                  Checked in · NOT VALID FOR TRAVEL
                                </span>
                                <Button
                                  secondary
                                  onClick={() => download(b, i)}
                                >
                                  Download demo boarding pass
                                </Button>
                              </>
                            )}
                            <hr />
                          </div>
                        ))}
                        <p>
                          {b.fare} · {b.meal} · {b.bags} extra bags
                        </p>
                        <details>
                          <summary>
                            Fare rules and total ·{" "}
                            {money(b.price.total, b.price.currency)}
                          </summary>
                          <p>{rules[fares.indexOf(b.fare)]}</p>
                          <Total price={b.price} />
                        </details>
                        <button className="plain" onClick={() => download(b)}>
                          Download itinerary
                        </button>
                        {active && !k && f && (
                          <>
                            {hours > 0 &&
                            hours <= windowHours &&
                            f.status !== "Cancelled" ? (
                              <Button onClick={() => act(b, "check")}>
                                Confirm seats and check in
                              </Button>
                            ) : (
                              <p>Check-in unavailable · {f.number}</p>
                            )}
                            {!next && hours > 0 && (
                              <>
                                <Button secondary onClick={() => edit(b)}>
                                  Manage seats, extras and flights
                                </Button>
                                <details>
                                  <summary>Cancel booking</summary>
                                  <p>
                                    Simulated refund ·{" "}
                                    {money(
                                      b.fare === "Flex" ? b.price.total : 0,
                                      b.price.currency,
                                    )}{" "}
                                    {b.fare === "Flex" && b.price.miles
                                      ? " + 18,000 miles"
                                      : ""}
                                    . This cancels every flight.
                                  </p>
                                  <Button onClick={() => act(b, "cancel")}>
                                    Confirm cancellation
                                  </Button>
                                </details>
                              </>
                            )}
                          </>
                        )}
                      </Card>
                    );
                  })}
                </div>
              </div>
            ) : null;
          })
        )}
        <a className="btn" href="/">
          Start a new booking
        </a>
      </Section>
    </AdaptiveSlot>
  );
}
