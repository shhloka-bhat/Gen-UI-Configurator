import type { signals } from "./model";
type Step = [(typeof signals)[number], string, string?];
export const scenarios = {
  "First flight": [
    ["help_opened", "help"],
    ["airport_selected", "home"],
    ["route_searched", "home"],
    ["fare_viewed", "flight"],
  ],
  "Flexible budget": [
    ["budget_changed", "home", "150"],
    ["flexible_dates_enabled", "home"],
    ["flight_compared", "search"],
  ],
  "Returning traveller": [
    ["trip_viewed", "my-trips"],
    ["miles_viewed", "account"],
    ["check_in_started", "check-in"],
  ],
  "Business cabin": [
    ["cabin_selected", "home", "Business"],
    ["fare_viewed", "flight"],
    ["fare_selected", "flight", "Flex"],
  ],
  "Family of four": [
    ["traveller_count_changed", "home", "4"],
    ["seat_selected", "booking", "Nearby"],
    ["baggage_selected", "booking", "1"],
  ],
  "Business to family": [
    ["cabin_selected", "home", "Business"],
    ["booking_completed", "booking"],
    ["trip_viewed", "my-trips"],
    ["cabin_selected", "home", "Economy"],
    ["traveller_count_changed", "home", "4"],
    ["route_searched", "home"],
  ],
} satisfies Record<string, Step[]>;
