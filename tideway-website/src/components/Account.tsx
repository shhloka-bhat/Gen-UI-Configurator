import { useRouter } from "next/navigation";
import { useState, useEffect } from "react";
import { api, useHost, useActions, track } from "@/lib/host";
import { cabins, meals, type Profile, type Ticket } from "@/lib/model";
import { Button, Card, Section, Field, Rows } from "./ui";
import AdaptiveSlot from "./slots/AdaptiveSlot";
export function Login() {
  const router = useRouter();
  const [mode, set] = useState("login"),
    [error, fail] = useState(""),
    [code, recovery] = useState("");
  async function submit(op: string, data: object) {
    try {
      const result = await api<{ recovery?: string }>(op, data);
      if (result.recovery) recovery(result.recovery);
      else router.replace("/");
    } catch (e) {
      fail((e as Error).message);
    }
  }
  return (
    <Section
      hero
      tone="sky"
      label="Tideway Air"
      title="Your travel desk"
      description="Sign in to book, check in or manage your trips."
    >
      <div className="accountWidth">
        {code ? (
          <Card title="Save this private recovery code">
            <p>You’ll need it to reset your password.</p>
            <code className="break-all">{code}</code>
            <Button onClick={() => router.replace("/")}>Continue</Button>
          </Card>
        ) : (
          <form
            className="panel group"
            onSubmit={(e) => {
              e.preventDefault();
              submit(mode, Object.fromEntries(new FormData(e.currentTarget)));
            }}
          >
            <h3>
              {
                {
                  login: "Sign in",
                  register: "Create an account",
                  reset: "Reset password",
                }[mode]
              }
            </h3>
            <label>
              Email
              <input required name="email" type="email" />
            </label>
            {mode === "reset" && (
              <label>
                Recovery code
                <input required name="code" />
              </label>
            )}
            <label>
              {mode === "reset" ? "New password" : "Password"}
              <input
                required
                type="password"
                name="password"
                minLength={8}
                placeholder="At least 8 characters"
              />
            </label>
            {error && <p className="notice">{error}</p>}
            <Button>
              {mode === "login"
                ? "Sign in"
                : mode === "register"
                  ? "Create account"
                  : "Reset password"}
            </Button>
            <div className="bar">
              {Object.entries({
                login: "Sign in",
                register: "Create account",
                reset: "Forgot password?",
              })
                .filter(([k]) => k !== mode)
                .map(([k, v]) => (
                  <button
                    key={k}
                    type="button"
                    className="plain"
                    onClick={() => {
                      set(k);
                      fail("");
                    }}
                  >
                    {v}
                  </button>
                ))}
            </div>
          </form>
        )}
      </div>
    </Section>
  );
}
export default function Account() {
  const router = useRouter();
  const actions = useActions();
  const { user, ports } = useHost(),
    u = user!;
  const [p, set] = useState(u.profile),
    [tickets, load] = useState<Ticket[]>([]),
    [msg, notify] = useState("");
  useEffect(() => {
    track("miles_viewed");
    api<Ticket[]>("tickets")
      .then(load)
      .catch((e) => notify(e.message));
  }, []);
  function field(
    label: string,
    key: keyof Profile,
    options: readonly string[],
  ) {
    return (
      <Field
        {...{ label, options }}
        value={String(p[key])}
        set={(v) => set({ ...p, [key]: v })}
      />
    );
  }
  return (
    <AdaptiveSlot name="account">
      <Section
        hero
        tone="mist"
        label="Your travel desk"
        title={p.name ? "Welcome, " + p.name : "Your account"}
        description={u.email}
      >
        <div className="bar">
          <a className="btn" href="/my-trips">
            My trips
          </a>
          {u.draft && (
            <a href="/booking" className="outline">
              Resume checkout
            </a>
          )}
          {u.admin && (
            <a href="/admin" className="outline">
              Admin portal
            </a>
          )}
          <button
            className="plain"
            onClick={async () => {
              await api("logout");
              sessionStorage.clear();
              router.replace("/");
            }}
          >
            Sign out
          </button>
        </div>
        <div className="accountWidth">
          <Card title="Saved preferences">
            <label>
              Display name
              <input
                value={p.name}
                onChange={(e) => set({ ...p, name: e.target.value })}
              />
            </label>
            {field(
              "Home airport",
              "home",
              ports.map((x) => x._id),
            )}
            {field("Cabin", "cabin", cabins)}
            {field("Seat preference", "seat", ["Window", "Aisle", "Nearby"])}
            {field("Meal preference", "meal", meals)}
            <label>
              Saved travellers · one fictional name per line
              <textarea
                value={p.saved.join("\n")}
                onChange={(e) =>
                  set({ ...p, saved: e.target.value.split("\n") })
                }
              />
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={p.consent}
                onChange={() => set({ ...p, consent: !p.consent })}
              />
              Allow pseudonymous usage analysis for 30 days
            </label>
            <Button
              onClick={() =>
                api("profile", { profile: p })
                  .then(() => location.reload())
                  .catch((e) => notify(e.message))
              }
            >
              Save preferences
            </Button>
            <button
              className="plain"
              onClick={() => api("clear").then(() => location.reload())}
            >
              Delete usage events and recent searches
            </button>
            {msg}
          </Card>
          <div className="group">
            <Card badge="Silver member" title="Tideway Miles">
              <h2>{u.balance.toLocaleString()} miles</h2>
              <p>
                Redeem 18,000 miles at checkout on eligible bookings. Demo miles
                do not expire.
              </p>
              {u.history.map((x, i) => (
                <Rows
                  key={i}
                  rows={{ [x.at.slice(0, 10) + " · " + x.reason]: x.miles }}
                />
              ))}
              <a href="/" className="btn">
                Use miles
              </a>
            </Card>
            <Card title="Recent searches">
              {!u.recent.length && <p>No searches yet.</p>}
              {u.recent.map((q, i) => (
                <button
                  key={i}
                  className="plain"
                  onClick={() => actions.navigate(q)}
                >
                  {q.legs[0].from} → {q.legs[0].to} · {q.legs[0].date}
                </button>
              ))}
            </Card>
            <Card title="Support tickets">
              {tickets.map((t) => (
                <p key={t._id}>
                  {t._id} · {t.status} · {t.body}
                </p>
              ))}
              <a className="plain" href="/help#contact">
                Contact support
              </a>
            </Card>
          </div>
        </div>
      </Section>
    </AdaptiveSlot>
  );
}
