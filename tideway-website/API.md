# Tideway Air API

All 25 operations use **POST /api**. The JSON field `op` selects the handler. The tables give the entire request body and the successful response using TypeScript shape notation. Quoted values are literals, `?` marks an optional field, and capitalised types are defined under [Shared types](#shared-types). Send JSON with double-quoted keys. There is no outer data envelope.

[Public operations](#public-operations) · [Account operations](#account-operations) · [Booking operations](#booking-operations) · [Admin operations](#admin-operations) · [Shared types](#shared-types) · [Event values](#event-values)

## Calling the API

- Use exactly `Content-Type: application/json`. If supplied, the Origin host and port must match Host. The server checks that the decoded body has fewer than 32,000 JavaScript string units.
- A successful operation returns HTTP 200 and a JSON object, array, string, number or boolean. A handler error, including invalid input or denied access, returns HTTP 400 with `{"error":"Sign in to continue."}` or another message. Unsupported HTTP methods are handled by Next.js.
- A successful login, registration or reset sets the seven-day HTTP-only `tw` cookie with SameSite=Lax and path /. Keep it on subsequent requests. The server determines the user and admin role from this session. Logout clears the cookie.
- Flight times use UTC ISO strings. Search dates use Indian calendar dates. Epoch timestamps are milliseconds. Monetary amounts use integer **paise** unless explicitly marked as rupees. All bookings and payments are simulated. Only send fictional passenger details.

Try a guest request against the development server.

```sh
curl -sS http://127.0.0.1:3087/api -H 'Content-Type: application/json' -d '{"op":"init"}'
```

An example flight search follows. Replace the date with a future day within a year of the app clock.

```json
{
  "op": "search",
  "q": {
    "legs": [{"from":"BLR","to":"NAG","date":"2027-01-13"}],
    "adults": 1, "ages": [], "infants": 0,
    "cabin": "Economy", "flex": 0, "budget": 6000
  },
  "record": false
}
```

Example response excerpt with one result in the first leg.

```json
[[
  {
    "_id": "2027-01-13-BLR-NAG--0",
    "from": "BLR", "to": "NAG", "date": "2027-01-13",
    "depart": "2027-01-13T08:50:00.000Z", "arrive": "2027-01-13T10:50:00.000Z",
    "duration": 120, "via": "", "zones": ["Asia/Kolkata","Asia/Kolkata"],
    "number": "TW 1010", "aircraft": "Boeing 737 MAX 8",
    "rows": 32, "width": 6, "taken": [], "currency": "INR",
    "base": 540600, "status": "Scheduled",
    "terminals": ["2","1"], "mealIncluded": false, "onTime": 92
  }
]]
```

## Public operations

| Operation | Request body | HTTP 200 response | Behaviour |
|---|---|---|---|
| `init` | `{op:"init"}` | `{ports:Airport[],user:User or null,dev:boolean,now:number,windowHours:number}` | Airports sorted by city, current session, simulated clock and check-in window. The dev flag requires development mode and local MongoDB. |
| `register` | `{op:"register",email:string,password:string}` | `{recovery:string}` | Creates a customer with 24,850 miles and signs in. Save the recovery code privately. |
| `login` | `{op:"login",email:string,password:string}` | `{}` | Starts a session. Call init for account details. The UI redirects to the homepage. |
| `reset` | `{op:"reset",email:string,password:string,code:string}` | `{recovery:string}` | Supply the new password and existing recovery code. Rotates the code, revokes prior sessions and signs in. |
| `logout` | `{op:"logout"}` | `true` | Deletes the current session if present. |
| `search` | `{op:"search",q:Query,record?:boolean}` | `Flight[][]` | One array per leg in request order, sorted by base fare. An empty leg returns []. Only future, non-cancelled flights within the date range are returned. Cabin availability, price limits and display filters are applied by the UI. |
| `lock` | `{op:"lock",s:Selection,bases:number[]}` | JSON string, 48 hexadecimal characters | Pass each selected flight’s base in leg order. Holds those base fares for 15 minutes. Seats remain available to other travellers. |
| `lockedFlights` | `{op:"lockedFlights",s:Selection}` | `Flight[]` | Set s.lock to the returned lock ID. Returns selected flights in order. An expired, missing or mismatched lock uses current prices. |
| `support` | `{op:"support",body:string}` | JSON string, 10-character ticket ID | Creates an Open ticket. Body length is 5–1,000 after trimming. Guest tickets have an empty owner. |

Email is lowercased and limited to 160 characters. Passwords must contain 8–128 characters. Recovery codes in reset requests must contain 1–100 characters. With record enabled, an authenticated search updates the last five searches. Analytics counts additionally require consent.

## Account operations

All requests below require a signed-in user.

| Operation | Request body | HTTP 200 response | Behaviour |
|---|---|---|---|
| `profile` | `{op:"profile",profile:Profile}` | `true` | Replaces the entire profile, including consent. |
| `draft` | `{op:"draft",draft:string}` | `true` | Stores a string up to 24,000 characters. The UI JSON-serializes its checkout state. Read it from init.user.draft. |
| `clear` | `{op:"clear"}` | `true` | Deletes this user’s tracked events and search history. Preserves bookings and profile. |
| `event` | `{op:"event",id:string,name:string,surface:string,value:string}` | `true` | Requires consent. Use a UUID for id. Repeated IDs are deduplicated. See [Event values](#event-values). |
| `tickets` | `{op:"tickets"}` | `Ticket[]` | Returns the caller’s support tickets. |

## Booking operations

These operations require a signed-in user. The server rechecks the fare and inventory. Never send card credentials or identification numbers.

| Operation | Request body | HTTP 200 response |
|---|---|---|
| `trips` | `{op:"trips"}` | `Booking[]` for the caller, newest first. Live flight data excludes the booking’s own seats from taken. |
| `quote` | `{op:"quote",ref:string,s:Selection,amount:number}` | JSON number, the 15-minute quote expiry in epoch milliseconds. |
| `commit` | `{op:"commit",action:"pay",ref:string,s:Selection,names:string[],version:0,amount:number,expires:number}` | `Booking` with status Confirmed. Retrying the same reference as its owner returns the existing record. |
| `commit` | `{op:"commit",action:"change",ref:string,s:Selection,names:string[],version:number,amount:number,expires:number}` | Updated `Booking` with incremented version. |
| `commit` | `{op:"commit",action:"cancel",ref:string,s:Selection,names:string[],version:number,amount:number,expires:0}` | `{refund:number}` in paise. |
| `commit` | `{op:"commit",action:"check",ref:string,s:Selection,names:string[],version:number,amount:0,expires:0}` | Updated `Booking`. The next eligible flight ID is appended to checked. |

### Quote and commit example

Start with a unique reference of 6–32 uppercase letters or digits. The quote amount must equal the full calculated total. For the sample above, the Basic fare of ₹5,406 less the NEWYEAR discount of ₹750 gives ₹4,656. The authenticated client sends the following.

```json
{
  "op":"quote", "ref":"EXAMPLE123", "amount":465600,
  "s":{
    "q":{"legs":[{"from":"BLR","to":"NAG","date":"2027-01-13"}],"adults":1,"ages":[],"infants":0,"cabin":"Economy","flex":0,"budget":6000},
    "ids":["2027-01-13-BLR-NAG--0"],"fare":"Basic","bags":0,
    "priority":false,"miles":false,"meal":"Standard","seats":[[]],"promo":"NEWYEAR"
  }
}
```

The response is a bare number such as `1798800900000`. For payment, reuse the exact selection, amount and reference, and use the actual returned number. This example uses the existing [client helper](src/lib/host.ts) and a variable named request holding the body above.

```ts
const { ref, amount, s } = request;
const expires = await api<number>("quote", { ref, amount, s });
const booking = await api<Booking>("commit", {
  ref, amount, s, expires, version: 0, action: "pay", names: ["Asha Demo"]
});
```

- Use one name per traveller, including infants. Each trimmed name must be 2–60 characters, with up to 18 names. Use one seat array per flight. Empty arrays request automatic seats.
- For changes, cancellation or check-in, use the current version, reference and names from trips. The booking must belong to the caller and be Confirmed. Changes and cancellations require a future first departure and no completed check-ins.
- Changes require a new quote with the revised total. Preserve travellers, fare, cabin, route, special fare, promo and miles choice. Basic cannot change flights. A Standard flight change adds ₹1,500 per seated traveller. Flex waives that fee. Previous change fees carry forward.
- Cancellation and check-in still require a valid selection and names. They skip quote lookup. Set cancellation amount to price.total for Flex and 0 otherwise. Flex also returns redeemed miles when refunded. Check-in uses the next unchecked flight, its current status and the configured window before departure.

## Admin operations

The session must belong to an administrator. The server derives that role. Both replay operations additionally require development mode and a local MongoDB URI. They are unavailable on Atlas.

| Operation | Request body | HTTP 200 response | Behaviour |
|---|---|---|---|
| `admin` | `{op:"admin",term?:string}` | `AdminReport` | Optional flight ID prefix of 1–50 letters, digits or hyphens. Omitting the prefix returns unfiltered flights. |
| `resolve` | `{op:"resolve",id:string}` | `true` | Sets a matching support ticket to Resolved. |
| `void` | `{op:"void",id:string}` | `boolean` | Places a Confirmed booking on review hold. Returns false if no record changed. Does not cancel or refund. |
| `release` | `{op:"release",id:string}` | `true` | Restores a booking marked Review requested to Confirmed. |
| `airport` | `{op:"airport",_id:string,name:string,zone:"Asia/Kolkata"}` | `true` | Replaces or inserts an airport using a supported code. Only the three listed airport fields are stored. |
| `flight` | `{op:"flight",_id:string,number:string,from:string,to:string,aircraft:string,rows:number,width:number,base:number,currency:"INR",depart:string,duration:number,status:string}` | `true` | Upserts a flight and computes arrival, local date and zones. Occupied flights accept only base and status changes, but still require the full body. |
| `replay` | `{op:"replay",scenario:string}` | `true` | Inserts synthetic journey events. |
| `resetReplay` | `{op:"resetReplay"}` | `true` | Removes synthetic events only. |

IDs, airport names, flight numbers and aircraft names accept 1–100 characters, subject to the airport code list below. Flight origin and destination must be distinct catalog entries. Rows must be 6–80, width 5 or 6, base 1–10,000,000 paise, duration 30–1,400 minutes, all integers. Use a UTC ISO departure ending in Z. Allowed statuses are Scheduled, Delayed and Cancelled. Resolve and release return true even when no document matches.

Replay scenarios are `First flight`, `Flexible budget`, `Returning traveller`, `Business cabin`, `Family of four` and `Business to family`.

## Shared types

The following shapes describe JSON on the wire. Optional fields may be absent. String unions are case-sensitive.

```ts
type AirportCode = "BLR" | "NAG" | "DEL" | "BOM" | "HYD" | "MAA" | "PNQ"
  | "CCU" | "GOI" | "AMD" | "COK" | "JAI" | "LKO" | "IXC" | "GAU"
  | "IXB" | "PAT" | "IDR" | "BBI" | "VNS" | "TRV" | "SXR" | "VTZ" | "CJB" | "ATQ" | "IXE";
type Airport = { _id: AirportCode; name: string; zone: "Asia/Kolkata"; airportName?: string; country?: "IN" };
type Cabin = "Economy" | "Premium Economy" | "Business";
type Meal = "Standard" | "Vegetarian" | "Vegan" | "Child";
type Query = {
  legs: { from: AirportCode; to: AirportCode; date: string }[];
  adults: number; ages: number[]; infants: number; cabin: Cabin;
  flex: 0 | 1 | 3; budget: number;
  special?: "Student" | "Senior Citizen" | "Armed Forces" | "Doctors & Nurses";
};
type Selection = {
  q: Query; ids: string[]; fare: "Basic" | "Standard" | "Flex";
  bags: number; priority: boolean; miles: boolean; meal: Meal; seats: string[][];
  lock?: string | null; promo?: "NEWYEAR" | "SALE" | "FLYINDIA" | "TAKEOFF";
};
type Flight = {
  _id: string; from: AirportCode; to: AirportCode; date: string;
  depart: string; arrive: string; duration: number; via: string; number: string;
  aircraft: string; rows: number; width: number; currency: "INR"; base: number;
  status: "Scheduled" | "Delayed" | "Cancelled"; taken: string[]; zones: string[];
  terminals?: string[]; mealIncluded?: boolean; onTime?: number;
};
type Profile = {
  name: string; home: AirportCode; cabin: Cabin; seat: "Window" | "Aisle" | "Nearby";
  meal: Meal; saved: string[]; consent: boolean;
};
type User = {
  _id: string; email: string; profile: Profile; balance: number; admin: boolean;
  history: { at: string; miles: number; reason: string }[]; recent: Query[]; draft?: string;
};
type Ticket = { _id: string; owner: string; body: string; status: "Open" | "Resolved" };
type Price = {
  currency: "INR"; total: number; miles: number;
  items: { "Base fare": number; "Taxes and fees": number; "Extra bags": number;
    "Reserved seats": number; Priority: number; "Special fare": number;
    "Instant off": number; "Miles credit": number; "Change fee"?: number };
};
type Booking = Selection & {
  _id: string; owner: string; names: string[]; flights: Flight[]; price: Price;
  status: "Confirmed" | "Cancelled" | "Review requested";
  checked: string[]; at: string; version: number; reserved?: string[][]; fees?: number;
};
type AdminReport = {
  tickets: Ticket[]; bookings: Booking[]; flights: Flight[];
  searches: number; count: number; revenue: { _id: string; amount: number }[];
  events: { _id: string; subject: string; session: string; at: string;
    name: string; surface: string; value: string }[];
};
```

- **Query** uses 1–4 continuous legs in nondecreasing YYYY-MM-DD order. Origin and destination differ. Use 1–9 adults, child ages 2–11, at most nine seated travellers and no more lap infants than adults. Counts and ages are integers. Budget is a nonnegative amount in **rupees** per adult per leg, with 0 for unlimited. Flex is the number of days on either side.
- **Selection** uses one flight ID per leg and at least one hour between legs. Use 0–9 extra bags per leg. Each seat array contains up to nine unique seat codes, up to four characters each. The seat must be available in the chosen cabin.
- **Profile** allows a trimmed display name up to 60 characters and up to 18 saved names of at most 60 characters each.
- **AdminReport** includes up to 100 tickets, 100 latest bookings, 30 flights ordered by departure, search and booking counts, and confirmed revenue grouped by currency. Events contains up to 100 recent events locally and is empty on Atlas.

## Event values

Use a string for value, even for numbers. Supported surfaces are `home`, `search`, `flight`, `booking`, `my-trips`, `check-in`, `help`, `account`, `admin`, `cabins` and `family`.

| Event name | Allowed value |
|---|---|
| cabin_selected | Economy, Premium Economy, Business |
| fare_selected | Basic, Standard, Flex |
| budget_changed | 0, 4000, 6000, 8000 |
| trip_type_changed | One way, Round trip, Multi-city |
| seat_selected | Nearby, Window, Aisle |
| baggage_selected, traveller_count_changed | A single digit from 0 through 9 |
| page_view, airport_selected, route_searched, date_changed, flexible_dates_enabled, filter_changed, fare_viewed, flight_viewed, flight_compared, booking_started, booking_completed, trip_viewed, check_in_started, check_in_completed, miles_viewed, miles_redemption_started, help_opened | Empty string `""` |

## Implementation

See the [route handler](src/app/api/route.ts), [validation and pricing](src/lib/model.ts), [booking service](src/services/booking.ts), [airport catalog](src/lib/india.ts) and [replay fixtures](src/lib/replays.ts). Seat-map rendering, sorting, itinerary downloads and boarding-pass downloads run in the browser.
