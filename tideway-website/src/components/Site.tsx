"use client";
import { iconSizes } from "../../design/design-config";
import { useState, useEffect } from "react";
import { LayoutGrid, Check, UserRound } from "lucide-react";
import { Context, type Host, api, track } from "@/lib/host";
import { Home, Cabins, Family, Help } from "./Travel";
import Account, { Login } from "./Account";
import Trips from "./trips/Trips";
import Checkout from "./booking/Checkout";
import Results from "./flights/Results";
import Admin from "./Admin";
const links = [
  ["Book", "/"],
  ["My trips", "/my-trips"],
  ["Check-in", "/check-in"],
  ["Help", "/help"],
];
function Header({ page, user }: { page: string; user: Host["user"] }) {
  return (
    <header>
      <div className="wrap">
        <a className="brand" href="/">
          <LayoutGrid size={iconSizes.inline} /> Tideway Air
        </a>
        <nav aria-label="Main">
          {links.map(([name, url], i) => {
            const active =
              i === 0
                ? [
                    "home",
                    "search",
                    "flight",
                    "booking",
                    "family",
                    "cabins",
                  ].includes(page)
                : url === "/" + page;
            return (
              <a
                href={url}
                key={name}
                aria-current={active ? "page" : undefined}
                className={active ? "active" : ""}
              >
                {active && <Check size={iconSizes.compact} />}
                {name}
              </a>
            );
          })}
        </nav>
        <a href="/account" className="bar">
          <UserRound size={iconSizes.inline} />
          {user ? "Account" : "Sign in"}
        </a>
      </div>
    </header>
  );
}
function Footer() {
  return (
    <footer>
      <div className="wrap loose">
        <div className="four">
          <div className="tight">
            <h3 className="text-3xl">Tideway Air</h3>A better way to get there.
          </div>
          {Object.entries({
            Fly: [
              ["Book a flight", "/"],
              ["Manage trips", "/my-trips"],
              ["Check-in", "/check-in"],
            ],
            "Travel information": [
              ["Cabins and fares", "/cabins"],
              ["Baggage allowances", "/help#bags"],
              ["Travel requirements", "/help#prepare"],
            ],
            Support: [
              ["Help centre", "/help"],
              ["Accessibility", "/help#accessibility"],
              ["Contact us", "/help#contact"],
            ],
          }).map(([t, items]) => (
            <div className="tight" key={t}>
              <h4>{t}</h4>
              {items.map(([n, url]) => (
                <a key={n} href={url}>
                  {n}
                </a>
              ))}
            </div>
          ))}
        </div>
        <div className="legal bar">
          © 2027 Tideway Air · <a href="/help#privacy">Privacy</a> ·{" "}
          <a href="/help#terms">Terms of carriage</a> · English
        </div>
      </div>
    </footer>
  );
}
export default function Site({ page }: { page: string }) {
  const [ctx, set] = useState<Host>(),
    [error, fail] = useState("");
  useEffect(() => {
    api<Host>("init")
      .then((v) => {
        document.documentElement.dataset.consent = String(
          !!v.user?.profile.consent,
        );
        set(v);
        track("page_view");
        if (location.hash)
          setTimeout(
            () =>
              document.getElementById(location.hash.slice(1))?.scrollIntoView(),
            100,
          );
      })
      .catch((e) => fail(e.message));
  }, []);
  const locked =
    !ctx?.user &&
    ["account", "booking", "my-trips", "check-in", "admin"].includes(page);
  return (
    <>
      <Header page={page} user={ctx?.user || null} />
      <main>
        {ctx ? (
          <Context.Provider value={ctx}>
            {locked ? (
              <Login />
            ) : (
              {
                home: <Home />,
                search: <Results details={false} />,
                flight: <Results details />,
                booking: <Checkout />,
                "my-trips": <Trips />,
                "check-in": <Trips check />,
                help: <Help />,
                family: <Family />,
                cabins: <Cabins />,
                account: <Account />,
                admin: ctx.user?.admin ? (
                  <Admin />
                ) : (
                  <section className="wrap">
                    Administrator access required.
                  </section>
                ),
              }[page]
            )}
          </Context.Provider>
        ) : (
          <section className="wrap loader">
            {error || "Loading Tideway Air…"}
          </section>
        )}
      </main>
      <Footer />
    </>
  );
}
