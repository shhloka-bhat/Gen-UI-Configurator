import Site from "@/components/Site";
import { notFound } from "next/navigation";
export default async function Page({
  params,
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
  params: Promise<{ path?: string[] }>;
}) {
  const page = (await params).path?.join("/") || "home";
  if (
    ![
      "home",
      "search",
      "flight",
      "booking",
      "my-trips",
      "check-in",
      "account",
      "help",
      "cabins",
      "family",
      "admin",
    ].includes(page)
  )
    notFound();
  return <Site key={page + (await searchParams).q} page={page} />;
}
