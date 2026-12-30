import "@fontsource-variable/inter";
import "./globals.css";
import "../components/flights/flights.css";
export const metadata = {
  title: "Tideway Air · Book flights and manage trips",
  description:
    "Explore illustrative flights, compare fares and manage demo trips.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
