# Tideway Air

One Next.js App Router website for simulated domestic flights between 26 Indian cities. Prices use INR and flight times use IST. The local database is tideway_india. All travellers use the same booking flow. Search and inventory come from MongoDB. Use invented names, emails and support requests. No live tickets or charges are issued.

## Local setup

Use Node 20.19 or newer, npm, MongoDB 7 or later, mongosh and Chrome. The following commands run from the tideway-website directory on macOS or Linux.

```sh
npm ci
cp -n .env.example .env.local
# Before the first local seed set three unique LOCAL_PASSWORD values as described below.
npm run db
npm run seed -- --demo
npm run dev
```

Open [Tideway Air](http://127.0.0.1:3087). Skip the database command while the replica is already running. The local script starts a single-node replica named tideway on loopback port 27187 with data and logs under .mongo. This keeps test inventory separate from the default MongoDB service. Transactions require a replica set. Keep this unauthenticated database and the development server private.

Stop Next with Ctrl+C. To stop only this MongoDB instance, run the following command.

```sh
mongosh 'mongodb://127.0.0.1:27187/admin?directConnection=true' --eval 'db.shutdownServer()'
```

## Accounts and examples

The login screen accepts email and password only. On a fresh installation set LOCAL_PASSWORD_0, LOCAL_PASSWORD_1 and LOCAL_PASSWORD_2 in the ignored .env.local before the first demo seed. These are the two local customers and the local administrator, respectively. Re-running the seed preserves existing password hashes. Without these variables the seed generates inaccessible random passwords. Demo users are for local development only. For a new account, save the private recovery code after registration. Resetting a password rotates the recovery code and revokes existing sessions.

- Search BLR to NAG for a single flight or add a return. Compare seven dates and use the price, departure, duration and recommended sorts. The rule-based text filter supports phrases such as “non-stop under ₹6000”.
- Try the Student special fare, NEWYEAR coupon and 15-minute price lock. A lock covers the base fare only. Inventory is checked again at confirmation.
- Compare BOM to DEL Business fares or plan a family trip to Goa. Multi-city bookings support up to four consecutive legs. Allow an hour between flights.
- Visit My trips to download text itineraries, review changes, cancel or confirm seats. Check-in opens CHECKIN_HOURS before departure, defaulting to 48. Set DEMO_NOW in .env.local to an ISO UTC instant before a booked departure, for example 2027-06-18T12:00:00Z, and restart development. The override only affects simulated flight time. Quote expiry and login sessions use real time.
- Use Help for the travel checklist, illustrative fare rules and support. Sign in before submitting a ticket to track its status.

## Switching to Atlas

Replace MONGODB_URI in the ignored .env.local file with the private Atlas connection string including a database name such as /tideway_india. Use a fresh database for the Indian schedule. Configure Atlas network access for the application host and use a database user allowed to read, write and create indexes on that database. Run `npm run seed` and restart Next. Seeding creates indexes and inserts missing schedule records. It does not transfer existing local users or bookings. The development replay inspector stays disabled on Atlas. To designate an administrator, register a dedicated account and have the database operator set that user's admin field to true in the users collection. Keep credentials off the client.

## Architecture

- src/components holds the site shell, shared controls, flight search and results, checkout, trip management, account, travel information and admin views. The design uses Tailwind, local Inter font files, Lucide and Radix-based buttons. src/app/globals.css defines the common theme.
- src/app/api/route.ts handles JSON POST requests, server-side sessions, user ownership and admin checks. The MongoDB driver is confined to the server and seed scripts. src/lib/model.ts defines Zod schemas, money in minor units, cabin maps and fare calculations.
- scripts/seed.ts prepares 26 airports, schedules, demo users and indexes. src/services/schedule.ts fills missing dates up to 365 days ahead. All times are stored as UTC instants with airport IANA zones. A connecting itinerary is sold as one inventory unit with one seat selection covering all segments. Aircraft and route configuration live on the flight documents. Booked flights allow only status and fare changes.
- src/services/booking.ts issues 15-minute quotes and checks live inventory, fare and account permissions again inside MongoDB transactions. The booking reference provides idempotency. Seats, payment records, miles and bookings update together. Automatic seating is free. Basic excludes flight changes, Standard charges a fee, Flex allows refunds.
- src/components/slots/AdaptiveSlot.tsx renders conventional children at home.experience, search.experience, flight.experience, trips.experience and account.experience. src/lib/host.ts exports HostData and HostActions for future adapters. Use these for searching, comparing, opening details and navigating. Authentication, financial operations, validation and final confirmations remain in the host. No generative engine runs here.
- Account preferences enable optional event tracking. The server checks event names, surfaces and permitted values. Session and subject identifiers are hashed. Usage records expire after 30 days. Delete usage history in Account. Six synthetic journeys in src/lib/replays.ts exercise first flight, flexible budget, returning traveller, Business cabin, family and a switch from Business to family travel. The local admin inspector can replay and clear them.

## Verification

Run the following with the development server running and the local demo database seeded. Leave DEMO_NOW empty. The Playwright suite writes test accounts, events, support tickets and demo reservations. Use a disposable local database. Do not point the tests at production.

```sh
npm run lint
npm run check
npm test
npm run build
```

The site is intended for simulated operations. Before public deployment, add infrastructure-level rate limits, monitoring and backups, review authentication and retention settings, and test the target Atlas cluster. Use HTTPS.

## Developer references

- [API reference](API.md) lists the POST /api request bodies, responses, access requirements and booking sequence.
- [Design system](design/design-config.ts) exports the typed designConfig and iconSizes. Tailwind resolves theme(tideway.*) in [shared styles](src/app/globals.css) and [flight styles](src/components/flights/flights.css). Edit the TypeScript tokens to change the palette, type scale, spacing, controls, elevation, layouts and breakpoints. Component selectors and state behaviour stay in CSS.
