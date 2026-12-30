import type { ReactNode } from "react";
export default function AdaptiveSlot({
  name,
  children,
}: {
  name: "home" | "search" | "flight" | "trips" | "account";
  children: ReactNode;
}) {
  return <div data-slot={name + ".experience"}>{children}</div>;
}
