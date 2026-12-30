import { Slot } from "@radix-ui/react-slot";
import type { ReactNode, ButtonHTMLAttributes } from "react";
import { money, type Price } from "@/lib/model";
type Children = { children?: ReactNode };
export function Button({
  asChild = false,
  secondary = false,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  asChild?: boolean;
  secondary?: boolean;
}) {
  const Tag = asChild ? Slot : "button";
  return <Tag className={secondary ? "outline" : "btn"} {...props} />;
}
export function Card({
  children,
  title,
  badge,
  green = false,
}: Children & { title?: ReactNode; badge?: string; green?: boolean }) {
  return (
    <div className="card stack">
      {badge && (
        <span className={"badge " + (green ? "green" : "")}>{badge}</span>
      )}
      {title && <h4>{title}</h4>}
      {children}
    </div>
  );
}
export function Rows({ rows }: { rows: Record<string, ReactNode> }) {
  return (
    <div className="rows">
      {Object.entries(rows).map(([key, value]) => (
        <div key={key} className="row">
          <span>{key}</span>
          <b>{value}</b>
        </div>
      ))}
    </div>
  );
}
export function Total({ price }: { price: Price }) {
  return (
    <Card title="Price breakdown">
      <Rows
        rows={Object.fromEntries(
          Object.entries(price.items)
            .filter(([, v]) => v)
            .map(([k, v]) => [k, money(v, price.currency)]),
        )}
      />
      <h3>
        {money(price.total, price.currency)} {price.currency}
      </h3>
      <small>
        {price.miles ? "18,000 miles redeemed · " : ""}Taxes and fees included ·
        simulated payment
      </small>
    </Card>
  );
}
export function Section({
  label,
  title,
  description,
  children,
  tone = "",
  hero = false,
  id,
}: Children & {
  label: string;
  title: string;
  description?: string;
  tone?: string;
  hero?: boolean;
  id?: string;
}) {
  return (
    <section className={tone} id={id}>
      <div className="wrap loose">
        {hero ? (
          <Intro {...{ label, title, description }} />
        ) : (
          <>
            <div className="eyebrow">{label}</div>
            <h2>{title}</h2>
            {description && <p className="intro">{description}</p>}
          </>
        )}
        {children}
      </div>
    </section>
  );
}
export function Intro({
  label,
  title,
  description,
}: {
  label: string;
  title: string;
  description?: string;
}) {
  return (
    <div className="stack">
      <div className="eyebrow">{label}</div>
      <h1>{title}</h1>
      <p className="lead">{description}</p>
    </div>
  );
}
export function Segments<T extends string>({
  choices,
  value,
  set,
}: {
  choices: readonly T[];
  value: T;
  set: (t: T) => void;
}) {
  return (
    <div className="segments">
      {choices.map((v) => (
        <button
          type="button"
          key={v}
          aria-pressed={v === value}
          onClick={() => set(v)}
        >
          {v}
        </button>
      ))}
    </div>
  );
}
export function Field({
  label,
  options,
  value,
  set,
}: {
  label: string;
  options: readonly string[];
  value: string;
  set: (v: string) => void;
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => set(e.target.value)}>
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </label>
  );
}
