import { iconSizes } from "../../../design/design-config";
import { useState } from "react";
import { ArrowLeftRight, ChevronRight, ChevronDown } from "lucide-react";
import {
  type Query,
  cabins,
  criteria,
  count,
  day,
  move,
  specials,
} from "@/lib/model";
import { useActions, useHost } from "@/lib/host";
import { city } from "@/lib/india";
import { Field } from "../ui";
import { Party } from "./SearchForm";
export default function SearchBar({
  q,
  onSpecial,
}: {
  q: Query;
  onSpecial: (v: Query["special"]) => void;
}) {
  const { ports, now } = useHost(),
    actions = useActions();
  const [draft, set] = useState(q),
    [open, toggle] = useState(false),
    [error, fail] = useState("");
  const l = draft.legs[0],
    back = draft.legs[1],
    multi = draft.legs.length > 2 || (back && back.to !== l.from);
  function update(p: Partial<Query>) {
    set((d) => ({ ...d, ...p }));
  }
  function patch(p: Partial<typeof l>) {
    const first = { ...l, ...p },
      legs = [first, ...draft.legs.slice(1).map((v) => ({ ...v }))];
    if (back) {
      legs[1].from = first.to;
      if (!multi) legs[1].to = first.from;
    }
    for (let k = 1; k < legs.length; k++)
      if (legs[k].date < legs[k - 1].date)
        legs[k].date = move(legs[k - 1].date, 1);
    update({ legs });
  }
  const people = count(draft) + draft.infants;
  return (
    <div className="queryShell">
      <form
        className="desk group"
        onSubmit={(e) => {
          e.preventDefault();
          const query = { ...draft, special: q.special };
          if (!criteria.safeParse(query).success)
            return fail("Check your airports and dates.");
          toggle(false);
          fail("");
          actions.navigate(query);
        }}
      >
        <div className="routeBar">
          {(["from", "to"] as const).map((key) => (
            <div key={key} className="routeCell">
              <label>
                {key === "from" ? "From" : "To"}
                <select
                  value={l[key]}
                  onChange={(e) => patch({ [key]: e.target.value })}
                >
                  {ports.map((p) => (
                    <option key={p._id} value={p._id}>
                      {p._id} - {city(p._id)[0]}
                    </option>
                  ))}
                </select>
              </label>
              {key === "from" && (
                <button
                  className="swap"
                  type="button"
                  aria-label="Swap airports"
                  onClick={() => patch({ to: l.from, from: l.to })}
                >
                  <ArrowLeftRight size={iconSizes.navigation} />
                </button>
              )}
            </div>
          ))}
          <label className="routeCell">
            Departure
            <input
              type="date"
              min={day(new Date(now))}
              required
              value={l.date}
              onChange={(e) => {
                if (e.target.value) patch({ date: e.target.value });
              }}
            />
          </label>
          {multi ? (
            <a href="/" className="routeCell">
              Multi-city<b>Edit route</b>
            </a>
          ) : (
            <label className="routeCell">
              Return
              <input
                aria-label="Return date"
                type="date"
                value={back?.date || ""}
                min={l.date}
                onChange={(e) =>
                  update({
                    legs: e.target.value
                      ? [l, { from: l.to, to: l.from, date: e.target.value }]
                      : [l],
                  })
                }
              />
            </label>
          )}
          <div className="routeCell">
            <button
              type="button"
              className="tight"
              aria-expanded={open}
              onClick={() => toggle(!open)}
            >
              Travellers &amp; Class
              <b>
                {people} Traveller{people > 1 ? "s" : ""}, {draft.cabin}
                <ChevronDown size={iconSizes.badge} />
              </b>
            </button>
            {open && (
              <div className="partyPop card stack">
                <Party q={draft} update={update} />
                <Field
                  label="Cabin"
                  options={cabins}
                  value={draft.cabin}
                  set={(v) => update({ cabin: v as Query["cabin"] })}
                />
                <button
                  type="button"
                  className="btn"
                  onClick={() => toggle(false)}
                >
                  Done
                </button>
              </div>
            )}
          </div>
          <button className="btn searchButton">
            Search <ChevronRight size={iconSizes.action} />
          </button>
        </div>
        <div className="bar specials">
          <b>
            Special fares <span>(optional)</span>
          </b>
          {specials.map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={q.special === v}
              onClick={() => onSpecial(q.special === v ? undefined : v)}
            >
              {v}
            </button>
          ))}
          {q.special && (
            <small className="success">5% off your demo fare</small>
          )}
        </div>
        {error && <p role="alert">{error}</p>}
      </form>
    </div>
  );
}
