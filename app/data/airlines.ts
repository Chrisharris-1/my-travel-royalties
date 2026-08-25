export type Airline = {
  slug: string;
  iata: string;
  name: string;
  domain: string;
  alliance: string;
  hub: string;
  cabin: string;
  route: string;
  fare: string;
  note: string;
  perks: string[];
  accent: string;
};

export const airlines: Airline[] = [
  {
    slug: "delta",
    iata: "DL",
    name: "Delta Air Lines",
    domain: "delta.com",
    alliance: "SkyTeam",
    hub: "Atlanta",
    cabin: "Delta One, Premium Select, Comfort+",
    route: "New York, Atlanta, Los Angeles, Paris, Tokyo",
    fare: "From $289 domestic and $679 international",
    note: "Strong for business trips, premium cabins, and reliable U.S. connections.",
    perks: ["SkyMiles planning", "Seat upgrade watch", "Premium lounge routing"],
    accent: "#c8102e",
  },
  {
    slug: "american",
    iata: "AA",
    name: "American Airlines",
    domain: "aa.com",
    alliance: "oneworld",
    hub: "Dallas-Fort Worth",
    cabin: "Flagship Business, Premium Economy, Main Cabin Extra",
    route: "Dallas, Miami, Chicago, London, Cancun",
    fare: "From $249 domestic and $599 international",
    note: "A flexible choice for coast-to-coast travel, Caribbean trips, and oneworld mileage.",
    perks: ["AAdvantage options", "Complex connection support", "Family seating review"],
    accent: "#0078d2",
  },
  {
    slug: "united",
    iata: "UA",
    name: "United Airlines",
    domain: "united.com",
    alliance: "Star Alliance",
    hub: "Chicago O'Hare",
    cabin: "Polaris, Premium Plus, Economy Plus",
    route: "Chicago, Denver, San Francisco, Frankfurt, Singapore",
    fare: "From $259 domestic and $649 international",
    note: "Best when you need broad Star Alliance reach and long-haul itinerary support.",
    perks: ["MileagePlus matching", "Polaris route review", "Same-day change guidance"],
    accent: "#005daa",
  },
  {
    slug: "emirates",
    iata: "EK",
    name: "Emirates",
    domain: "emirates.com",
    alliance: "Independent",
    hub: "Dubai",
    cabin: "First Class, Business Class, Premium Economy",
    route: "Dubai, Milan, Athens, Bangkok, Maldives",
    fare: "From $899 international",
    note: "Ideal for luxury long-haul travel, Dubai stopovers, and premium vacation routing.",
    perks: ["Dubai stopover design", "Chauffeur eligibility check", "A380 cabin selection"],
    accent: "#d71920",
  },
  {
    slug: "qatar-airways",
    iata: "QR",
    name: "Qatar Airways",
    domain: "qatarairways.com",
    alliance: "oneworld",
    hub: "Doha",
    cabin: "Qsuite, Business Class, Economy Comfort",
    route: "Doha, Nairobi, Bangkok, Cape Town, Maldives",
    fare: "From $829 international",
    note: "Excellent for Africa, Asia, and premium one-stop itineraries through Doha.",
    perks: ["Qsuite availability", "Stopover planning", "Privilege Club strategy"],
    accent: "#5c0f2f",
  },
  {
    slug: "lufthansa",
    iata: "LH",
    name: "Lufthansa",
    domain: "lufthansa.com",
    alliance: "Star Alliance",
    hub: "Frankfurt",
    cabin: "First Class, Business Class, Premium Economy",
    route: "Frankfurt, Munich, Berlin, Zurich, Vienna",
    fare: "From $699 international",
    note: "A practical fit for Europe-bound trips and Star Alliance connections.",
    perks: ["European rail add-ons", "Miles & More review", "Multi-city fare checks"],
    accent: "#05164d",
  },
];

/**
 * Airline logos are served from LiteAPI's CDN, keyed by IATA carrier code.
 * (Clearbit's free logo API was retired, so `domain` is kept only for the
 * "Visit airline" outbound link.)
 */
export function logoUrl(iata: string) {
  return `https://production.nuitee.flights/static/images/airlines/${iata}.png`;
}

export function getAirline(slug: string) {
  return airlines.find((airline) => airline.slug === slug);
}
