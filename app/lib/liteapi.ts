/**
 * Server-only LiteAPI (Nuitee Connect) client.
 *
 * The API key MUST never reach the browser. Every function here is called
 * exclusively from route handlers under app/api/.
 *
 * Key resolution order:
 *   1. Cloudflare Worker binding (production) — set via `wrangler secret put`
 *   2. process.env (local dev via .env)
 */

const LITE_BASE = "https://api.liteapi.travel/v3.0";

import { getEnv } from "./env";

async function getApiKey(): Promise<string> {
  const env = await getEnv();
  if (env.LITEAPI_KEY) return env.LITEAPI_KEY;
  throw new Error(
    "LITEAPI_KEY is not configured. " +
    "Vercel: add it under Project Settings → Environment Variables. " +
    "Cloudflare: run `wrangler secret put LITEAPI_KEY`."
  );
}

async function liteFetch<T>(
  path: string,
  init: { method?: "GET" | "POST"; body?: unknown } = {}
): Promise<T> {
  const key = await getApiKey();
  const res = await fetch(`${LITE_BASE}${path}`, {
    method: init.method ?? "GET",
    headers: {
      "X-API-Key": key,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new LiteApiError(
      `LiteAPI ${res.status} on ${path}`,
      res.status,
      detail.slice(0, 500)
    );
  }

  return (await res.json()) as T;
}

export class LiteApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public detail: string
  ) {
    super(message);
    this.name = "LiteApiError";
  }
}

/* ------------------------------------------------------------------ */
/* Airports                                                            */
/* ------------------------------------------------------------------ */

export type Airport = {
  iata: string;
  name: string;
  city: string;
  country: string;
  hasAirlineService?: boolean;
};

export async function searchAirports(query: string): Promise<Airport[]> {
  if (query.trim().length < 2) return [];

  const raw = await liteFetch<{
    data?: Array<{ airports?: Airport[] }>;
  }>(`/data/flights/airports?q=${encodeURIComponent(query.trim())}`);

  const list = raw.data?.[0]?.airports ?? [];
  return list
    .filter((a) => a.iata)
    .slice(0, 8)
    .map((a) => ({
      iata: a.iata,
      name: a.name,
      city: a.city,
      country: a.country,
      hasAirlineService: a.hasAirlineService,
    }));
}

/* ------------------------------------------------------------------ */
/* Flight search                                                       */
/* ------------------------------------------------------------------ */

export type FlightSearchParams = {
  origin: string;
  destination: string;
  departDate: string; // YYYY-MM-DD
  returnDate?: string; // YYYY-MM-DD — omit for one-way
  adults: number;
  children?: number;
  infants?: number;
  cabinClass?: "ECONOMY" | "PREMIUM_ECONOMY" | "BUSINESS" | "FIRST";
  maxStops?: number;
  currency?: string;
};

export type Segment = {
  originCode: string;
  originName: string;
  destinationCode: string;
  destinationName: string;
  departureTime: string;
  arrivalTime: string;
  durationMinutes: number;
  carrierName: string;
  carrierCode: string;
  carrierLogo: string;
  operatedBy: string | null;
  flightNumber: string;
  direction: string;
};

export type FlightResult = {
  journeyKey: string;
  offerId: string;
  total: number;
  currency: string;
  totalDurationMinutes: number;
  stops: number;
  isCheapest: boolean;
  cabin: string | null;
  fareFamily: string | null;
  seatsRemaining: number | null;
  refundable: boolean;
  changeable: boolean;
  hasCarryOnBag: boolean;
  hasCheckedBag: boolean;
  segments: Segment[];
};

/**
 * The raw /flights/rates payload is ~1MB for a single route. We map it down to
 * a slim shape before it crosses the wire to the browser — this matters on
 * Cloudflare Workers where response size and CPU time are both bounded.
 */
export async function searchFlights(
  params: FlightSearchParams
): Promise<FlightResult[]> {
  const legs: Array<Record<string, string>> = [
    {
      origin: params.origin.toUpperCase(),
      destination: params.destination.toUpperCase(),
      date: params.departDate,
      direction: "OUTBOUND",
    },
  ];

  if (params.returnDate) {
    legs.push({
      origin: params.destination.toUpperCase(),
      destination: params.origin.toUpperCase(),
      date: params.returnDate,
      direction: "INBOUND",
    });
  }

  const filters: Record<string, unknown> = { showCheapestOfferOnly: true };
  if (params.cabinClass) filters.cabinClass = params.cabinClass;
  if (typeof params.maxStops === "number" && params.maxStops >= 0) {
    filters.maxStops = params.maxStops;
  }

  const body: Record<string, unknown> = {
    legs,
    adults: params.adults,
    currency: params.currency ?? "USD",
    filters,
    sort: { sortBy: "price", sortOrder: "asc" },
  };
  if (params.children) body.children = params.children;
  if (params.infants) body.infants = params.infants;

  type RawJourney = {
    journeyKey?: string;
    isCheapest?: boolean;
    totalDuration?: { minutes?: number };
    cheapestOffer?: {
      offerId?: string;
      pricing?: { display?: { total?: number; currency?: string } };
      baggage?: { hasCarryOnBag?: boolean; hasCheckedBag?: boolean };
      fare?: { family?: string; seatsRemaining?: number };
      segmentFares?: Array<{ cabin?: string }>;
      terms?: { refundable?: boolean; changeable?: boolean };
    };
    segments?: Array<{
      originCode?: string;
      originName?: string;
      destinationCode?: string;
      destinationName?: string;
      departureTime?: string;
      arrivalTime?: string;
      direction?: string;
      duration?: { minutes?: number };
      carrier?: {
        marketingCode?: string;
        marketingName?: string;
        marketingLogo?: string;
        operatingName?: string;
      };
      flight?: { marketingNumber?: string };
    }>;
  };

  const raw = await liteFetch<{ data?: Array<{ journeys?: RawJourney[] }> }>(
    "/flights/rates",
    { method: "POST", body }
  );

  const journeys = raw.data?.[0]?.journeys ?? [];

  return journeys
    .map((j): FlightResult | null => {
      const offer = j.cheapestOffer;
      const total = offer?.pricing?.display?.total;
      if (!offer?.offerId || typeof total !== "number") return null;

      const segments: Segment[] = (j.segments ?? []).map((s) => ({
        originCode: s.originCode ?? "",
        originName: s.originName ?? "",
        destinationCode: s.destinationCode ?? "",
        destinationName: s.destinationName ?? "",
        departureTime: s.departureTime ?? "",
        arrivalTime: s.arrivalTime ?? "",
        durationMinutes: s.duration?.minutes ?? 0,
        carrierName: s.carrier?.marketingName ?? "Airline",
        carrierCode: s.carrier?.marketingCode ?? "",
        carrierLogo: s.carrier?.marketingLogo ?? "",
        operatedBy:
          s.carrier?.operatingName &&
          s.carrier.operatingName !== s.carrier.marketingName
            ? s.carrier.operatingName
            : null,
        flightNumber: s.flight?.marketingNumber ?? "",
        direction: s.direction ?? "OUTBOUND",
      }));

      const outbound = segments.filter((s) => s.direction === "OUTBOUND");

      return {
        journeyKey: j.journeyKey ?? offer.offerId,
        offerId: offer.offerId,
        total,
        currency: offer.pricing?.display?.currency ?? "USD",
        totalDurationMinutes: j.totalDuration?.minutes ?? 0,
        stops: Math.max(outbound.length - 1, 0),
        isCheapest: Boolean(j.isCheapest),
        cabin: offer.segmentFares?.[0]?.cabin ?? null,
        fareFamily: offer.fare?.family ?? null,
        seatsRemaining: offer.fare?.seatsRemaining ?? null,
        refundable: Boolean(offer.terms?.refundable),
        changeable: Boolean(offer.terms?.changeable),
        hasCarryOnBag: Boolean(offer.baggage?.hasCarryOnBag),
        hasCheckedBag: Boolean(offer.baggage?.hasCheckedBag),
        segments,
      };
    })
    .filter((r): r is FlightResult => r !== null)
    .sort((a, b) => a.total - b.total);
}

/* ------------------------------------------------------------------ */
/* Offer verification                                                  */
/* ------------------------------------------------------------------ */

export type VerifiedOffer = {
  offerId: string;
  expiration: string;
  total: number;
  currency: string;
  base: number;
  taxes: number;
  fees: number;
  fareFamily: string | null;
  cabin: string | null;
  seatsRemaining: number | null;
  passengers: { adults: number; children: number; infants: number };
  refundable: boolean;
  changeable: boolean;
  terms: Array<{ level: string; message: string }>;
  includedBags: Array<{ description: string; pieces: number; weightKg?: number }>;
  paidBags: Array<{
    description: string;
    pieces: number;
    weightKg?: number;
    amount: number;
    currency: string;
  }>;
  seatReservation: string | null;
  segments: Segment[];
  /** Present only when verify detected a change vs. the searched offer. */
  priceChange: {
    changed: boolean;
    oldTotal: number;
    newTotal: number;
    messages: string[];
    cabinChanged: boolean;
    fareChanged: boolean;
  } | null;
};

/**
 * Re-prices an offer against the airline immediately before checkout.
 *
 * This is NOT optional: fares move between search and booking (currency
 * shifts, inventory changes). Always surface `priceChange` to the customer
 * and make them re-consent before taking payment.
 */
export async function verifyOffer(offerId: string): Promise<VerifiedOffer> {
  type Raw = {
    data?: Array<{
      journey?: Record<string, unknown>;
      changes?: {
        priceChanged?: boolean;
        cabinChanged?: boolean;
        fareChanged?: boolean;
        messages?: string[];
        pricing?: {
          old?: { display?: { total?: number } };
          new?: { display?: { total?: number } };
        };
      };
    }>;
  };

  const raw = await liteFetch<Raw>("/flights/verify", {
    method: "POST",
    body: { offerId },
  });

  const entry = raw.data?.[0];
  const j = entry?.journey as
    | {
        expiration?: string;
        pricing?: {
          display?: {
            total?: number;
            currency?: string;
            base?: number;
            taxes?: number;
            fees?: number;
          };
        };
        fare?: { family?: string; seatsRemaining?: number };
        segmentFares?: Array<{ cabin?: string }>;
        passengers?: { adults?: number; children?: number; infants?: number };
        terms?: {
          refundable?: boolean;
          changeable?: boolean;
          summary?: Array<{ level?: string; message?: string }>;
        };
        baggage?: {
          included?: Array<{
            description?: string;
            pieces?: number;
            weightKg?: number;
          }>;
          paid?: Array<{
            description?: string;
            pieces?: number;
            weightKg?: number;
            pricing?: { display?: { amount?: number; currency?: string } };
          }>;
        };
        seats?: { seatReservation?: { description?: string } };
        segments?: Array<Record<string, unknown>>;
      }
    | undefined;

  if (!j) throw new LiteApiError("Offer could not be verified", 400, "");

  const display = j.pricing?.display ?? {};
  const currency = display.currency ?? "USD";

  const segments: Segment[] = (j.segments ?? []).map((rs) => {
    const s = rs as {
      originCode?: string;
      originName?: string;
      destinationCode?: string;
      destinationName?: string;
      departureTime?: string;
      arrivalTime?: string;
      direction?: string;
      duration?: { minutes?: number };
      carrier?: {
        marketingCode?: string;
        marketingName?: string;
        marketingLogo?: string;
        operatingName?: string;
      };
      flight?: { marketingNumber?: string };
    };
    return {
      originCode: s.originCode ?? "",
      originName: s.originName ?? "",
      destinationCode: s.destinationCode ?? "",
      destinationName: s.destinationName ?? "",
      departureTime: s.departureTime ?? "",
      arrivalTime: s.arrivalTime ?? "",
      durationMinutes: s.duration?.minutes ?? 0,
      carrierName: s.carrier?.marketingName ?? "Airline",
      carrierCode: s.carrier?.marketingCode ?? "",
      carrierLogo: s.carrier?.marketingLogo ?? "",
      operatedBy:
        s.carrier?.operatingName &&
        s.carrier.operatingName !== s.carrier.marketingName
          ? s.carrier.operatingName
          : null,
      flightNumber: s.flight?.marketingNumber ?? "",
      direction: s.direction ?? "OUTBOUND",
    };
  });

  const ch = entry?.changes;

  return {
    offerId,
    expiration: j.expiration ?? "",
    total: display.total ?? 0,
    currency,
    base: display.base ?? 0,
    taxes: display.taxes ?? 0,
    fees: display.fees ?? 0,
    fareFamily: j.fare?.family ?? null,
    cabin: j.segmentFares?.[0]?.cabin ?? null,
    seatsRemaining: j.fare?.seatsRemaining ?? null,
    passengers: {
      adults: j.passengers?.adults ?? 1,
      children: j.passengers?.children ?? 0,
      infants: j.passengers?.infants ?? 0,
    },
    refundable: Boolean(j.terms?.refundable),
    changeable: Boolean(j.terms?.changeable),
    terms: (j.terms?.summary ?? []).map((t) => ({
      level: t.level ?? "info",
      message: t.message ?? "",
    })),
    includedBags: (j.baggage?.included ?? []).map((b) => ({
      description: b.description ?? "Bag",
      pieces: b.pieces ?? 1,
      weightKg: b.weightKg,
    })),
    paidBags: (j.baggage?.paid ?? []).map((b) => ({
      description: b.description ?? "Bag",
      pieces: b.pieces ?? 1,
      weightKg: b.weightKg,
      amount: b.pricing?.display?.amount ?? 0,
      currency: b.pricing?.display?.currency ?? currency,
    })),
    seatReservation: j.seats?.seatReservation?.description ?? null,
    segments,
    priceChange: ch?.priceChanged
      ? {
          changed: true,
          oldTotal: ch.pricing?.old?.display?.total ?? 0,
          newTotal: ch.pricing?.new?.display?.total ?? display.total ?? 0,
          messages: ch.messages ?? [],
          cabinChanged: Boolean(ch.cabinChanged),
          fareChanged: Boolean(ch.fareChanged),
        }
      : null,
  };
}

/* ------------------------------------------------------------------ */
/* Prebook + book                                                      */
/* ------------------------------------------------------------------ */

/**
 * LiteAPI's payment wrapper takes the literal string "sandbox" or "live" as its
 * publicKey, and it MUST match the environment of the API key used to create
 * the payment intent. Deriving it from the key prefix removes a whole class of
 * "works in dev, silently fails in prod" bugs.
 */
export async function paymentEnvironment(): Promise<"sandbox" | "live"> {
  const key = await getApiKey();
  return key.startsWith("sand") ? "sandbox" : "live";
}

export type PrebookContact = {
  firstName: string;
  lastName: string;
  email: string;
  phoneCountryCode: string;
  phoneNumber: string;
};

export type PrebookPassenger = {
  passengerType: 0 | 1 | 2;
  firstName: string;
  lastName: string;
  birthday: string;
  gender: "M" | "F";
  nationality: string;
  documentType: string;
  documentNumber: string;
  documentExpiry: string;
  documentIssueCountry: string;
};

export type PrebookResult = {
  prebookId: string;
  transactionId: string;
  secretKey: string;
  total: number | null;
  currency: string | null;
};

export async function prebookFlight(input: {
  offerId: string;
  contact: PrebookContact;
  passengers: PrebookPassenger[];
}): Promise<PrebookResult> {
  const raw = await liteFetch<{
    data?: Array<Record<string, unknown>> | Record<string, unknown>;
  }>("/flights/prebooks", {
    method: "POST",
    body: {
      offerId: input.offerId,
      contact: input.contact,
      passengers: input.passengers,
      usePaymentSdk: true,
    },
  });

  const d = (Array.isArray(raw.data) ? raw.data[0] : raw.data) as
    | {
        prebookId?: string;
        transactionId?: string;
        secretKey?: string;
        pricing?: { display?: { total?: number; currency?: string } };
        price?: number;
        currency?: string;
      }
    | undefined;

  if (!d?.prebookId || !d.transactionId || !d.secretKey) {
    throw new LiteApiError(
      "Prebook did not return a usable payment session",
      502,
      JSON.stringify(d ?? {}).slice(0, 300)
    );
  }

  return {
    prebookId: d.prebookId,
    transactionId: d.transactionId,
    secretKey: d.secretKey,
    total: d.pricing?.display?.total ?? d.price ?? null,
    currency: d.pricing?.display?.currency ?? d.currency ?? null,
  };
}

export type BookingResult = {
  bookingId: string;
  bookingRef: string | null;
  status: string;
  total: number | null;
  currency: string | null;
  raw: unknown;
};

/**
 * Finalises the reservation. Idempotent on prebookId — LiteAPI returns the
 * existing booking rather than creating a duplicate, which is what makes the
 * retry path in the route handler safe.
 */
export async function bookFlight(input: {
  prebookId: string;
  transactionId: string;
}): Promise<BookingResult> {
  const raw = await liteFetch<{
    data?: Array<Record<string, unknown>> | Record<string, unknown>;
  }>("/flights/bookings", {
    method: "POST",
    body: {
      prebookId: input.prebookId,
      payment: { method: "TRANSACTION_ID", transactionId: input.transactionId },
    },
  });

  const d = (Array.isArray(raw.data) ? raw.data[0] : raw.data) as
    | {
        bookingId?: string;
        id?: string;
        airlinePnr?: string;
        bookingReference?: string;
        status?: string;
        pricing?: { display?: { total?: number; currency?: string } };
      }
    | undefined;

  const bookingId = d?.bookingId ?? d?.id;
  if (!bookingId) {
    throw new LiteApiError(
      "Booking response contained no booking id",
      502,
      JSON.stringify(d ?? {}).slice(0, 300)
    );
  }

  return {
    bookingId,
    bookingRef: d?.airlinePnr ?? d?.bookingReference ?? null,
    status: d?.status ?? "CONFIRMED",
    total: d?.pricing?.display?.total ?? null,
    currency: d?.pricing?.display?.currency ?? null,
    raw: d,
  };
}

export async function getFlightBooking(bookingId: string): Promise<unknown> {
  return liteFetch(`/flights/bookings/${encodeURIComponent(bookingId)}`);
}

/* ------------------------------------------------------------------ */
/* Booking retrieval + cancellation (manage booking)                   */
/* ------------------------------------------------------------------ */

export type ManagedBooking = {
  bookingId: string;
  pnr: string | null;
  status: string;
  total: number | null;
  currency: string | null;
  passengers: Array<{ firstName: string; lastName: string }>;
  segments: Segment[];
  createdAt: string | null;
};

function mapSegments(raw: unknown[]): Segment[] {
  return (raw ?? []).map((rs) => {
    const s = rs as {
      originCode?: string; originName?: string;
      destinationCode?: string; destinationName?: string;
      departureTime?: string; arrivalTime?: string; direction?: string;
      duration?: { minutes?: number };
      carrier?: {
        marketingCode?: string; marketingName?: string;
        marketingLogo?: string; operatingName?: string;
      };
      flight?: { marketingNumber?: string };
    };
    return {
      originCode: s.originCode ?? "",
      originName: s.originName ?? "",
      destinationCode: s.destinationCode ?? "",
      destinationName: s.destinationName ?? "",
      departureTime: s.departureTime ?? "",
      arrivalTime: s.arrivalTime ?? "",
      durationMinutes: s.duration?.minutes ?? 0,
      carrierName: s.carrier?.marketingName ?? "Airline",
      carrierCode: s.carrier?.marketingCode ?? "",
      carrierLogo: s.carrier?.marketingLogo ?? "",
      operatedBy:
        s.carrier?.operatingName &&
        s.carrier.operatingName !== s.carrier.marketingName
          ? s.carrier.operatingName
          : null,
      flightNumber: s.flight?.marketingNumber ?? "",
      direction: s.direction ?? "OUTBOUND",
    };
  });
}

function toManagedBooking(d: Record<string, unknown>): ManagedBooking {
  const b = d as {
    bookingId?: string; id?: string;
    airlinePnr?: string; bookingReference?: string;
    status?: string; createdAt?: string;
    pricing?: { display?: { total?: number; currency?: string } };
    passengers?: Array<{ firstName?: string; lastName?: string }>;
    journey?: { segments?: unknown[] };
    segments?: unknown[];
  };

  return {
    bookingId: b.bookingId ?? b.id ?? "",
    pnr: b.airlinePnr ?? b.bookingReference ?? null,
    status: b.status ?? "UNKNOWN",
    total: b.pricing?.display?.total ?? null,
    currency: b.pricing?.display?.currency ?? null,
    passengers: (b.passengers ?? []).map((p) => ({
      firstName: p.firstName ?? "",
      lastName: p.lastName ?? "",
    })),
    segments: mapSegments(b.journey?.segments ?? b.segments ?? []),
    createdAt: b.createdAt ?? null,
  };
}

/**
 * PNR + surname lookup — the standard "find my booking" pattern.
 * Both values are required together by the API, which is what keeps this from
 * being an open enumeration endpoint.
 */
export async function findBookingByPnr(
  airlinePnr: string,
  lastName: string
): Promise<ManagedBooking | null> {
  const qs = new URLSearchParams({ airlinePnr, lastName });
  const raw = await liteFetch<{
    data?: Array<{ bookings?: Array<Record<string, unknown>> }>;
  }>(`/flights/bookings?${qs.toString()}`);

  const list = raw.data?.[0]?.bookings ?? [];
  if (!list.length) return null;
  return toManagedBooking(list[0]);
}

export async function getFlightBookingById(
  bookingId: string
): Promise<ManagedBooking | null> {
  const raw = await liteFetch<{
    data?: Array<Record<string, unknown>> | Record<string, unknown>;
  }>(`/flights/bookings/${encodeURIComponent(bookingId)}`);

  const d = Array.isArray(raw.data) ? raw.data[0] : raw.data;
  return d ? toManagedBooking(d) : null;
}

export type CancellationQuote = {
  confidence: string;
  isRefundable: boolean;
  isVoidable: boolean;
  refundAmount: number;
  penaltyAmount: number;
  currency: string;
  destination: string | null;
  hasVouchers: boolean;
};

/**
 * Non-destructive. Returns the POTENTIAL MAXIMUM refund — the airline decides
 * the final figure at cancellation time and it may be lower or zero. Never
 * present this to a customer as a guaranteed amount.
 */
export async function quoteCancellation(
  bookingId: string
): Promise<CancellationQuote> {
  const raw = await liteFetch<{
    data?: Array<Record<string, unknown>> | Record<string, unknown>;
  }>(`/flights/bookings/${encodeURIComponent(bookingId)}/cancellations`);

  const d = (Array.isArray(raw.data) ? raw.data[0] : raw.data) as {
    confidence?: string;
    isRefundable?: boolean;
    isVoidable?: boolean;
    refund?: { amount?: number; currency?: string };
    penalty?: { amount?: number; currency?: string };
    destination?: string;
    vouchers?: unknown[];
  };

  return {
    confidence: d?.confidence ?? "unknown",
    isRefundable: Boolean(d?.isRefundable),
    isVoidable: Boolean(d?.isVoidable),
    refundAmount: d?.refund?.amount ?? 0,
    penaltyAmount: d?.penalty?.amount ?? 0,
    currency: d?.refund?.currency ?? d?.penalty?.currency ?? "USD",
    destination: d?.destination ?? null,
    hasVouchers: Array.isArray(d?.vouchers) && d.vouchers.length > 0,
  };
}

export type CancellationResult = {
  bookingId: string;
  status: string;
  cancellationFee: number;
  refundAmount: number;
  currency: string;
  pending: boolean;
};

/** Irreversible. Always show a quote and take explicit consent first. */
export async function cancelBooking(
  bookingId: string
): Promise<CancellationResult> {
  const raw = await liteFetch<{
    data?: Array<Record<string, unknown>> | Record<string, unknown>;
  }>(`/flights/bookings/${encodeURIComponent(bookingId)}/cancellations`, {
    method: "POST",
  });

  const d = (Array.isArray(raw.data) ? raw.data[0] : raw.data) as {
    bookingId?: string;
    status?: string;
    cancellation_fee?: number;
    refund_amount?: number;
    currency?: string;
  };

  const status = d?.status ?? "UNKNOWN";

  return {
    bookingId: d?.bookingId ?? bookingId,
    status,
    cancellationFee: d?.cancellation_fee ?? 0,
    refundAmount: d?.refund_amount ?? 0,
    currency: d?.currency ?? "USD",
    // Still CONFIRMED means the airline hasn't finalised the cancellation yet.
    pending: status === "CONFIRMED",
  };
}

/* ------------------------------------------------------------------ */
/* Places autocomplete (shared by hotels + tours)                      */
/* ------------------------------------------------------------------ */

export type Place = {
  placeId: string;
  name: string;
  address: string;
};

export async function searchPlaces(query: string): Promise<Place[]> {
  if (query.trim().length < 2) return [];

  const qs = new URLSearchParams({
    textQuery: query.trim(),
    type: "locality,airport",
  });

  const raw = await liteFetch<{
    data?: Array<{ placeId?: string; displayName?: string; formattedAddress?: string }>;
  }>(`/data/places?${qs.toString()}`);

  return (raw.data ?? [])
    .filter((p) => p.placeId)
    .slice(0, 6)
    .map((p) => ({
      placeId: p.placeId as string,
      name: p.displayName ?? "",
      address: p.formattedAddress ?? "",
    }));
}

/* ------------------------------------------------------------------ */
/* Hotels                                                              */
/* ------------------------------------------------------------------ */

export type HotelSearchParams = {
  placeId: string;
  checkin: string;
  checkout: string;
  adults: number;
  children?: number[];
  rooms?: number;
  currency?: string;
  guestNationality?: string;
  limit?: number;
};

export type HotelResult = {
  hotelId: string;
  name: string;
  photo: string | null;
  address: string;
  city: string;
  stars: number | null;
  rating: number | null;
  reviewCount: number | null;
  latitude: number | null;
  longitude: number | null;
  offerId: string;
  roomName: string;
  boardName: string;
  total: number;
  currency: string;
  /** Provider's suggested retail. Shown as a strikethrough when higher. */
  suggestedPrice: number | null;
  refundable: boolean;
  cancelBy: string | null;
  /** Taxes NOT in `total` — the guest pays these at the property. */
  taxesAtProperty: number;
  nights: number;
};

/**
 * Hotel availability search.
 *
 * Two shapes worth knowing about in the raw response:
 *   1. Hotel metadata arrives in a sibling `hotels[]` array, not inline with
 *      rates — it has to be joined on hotelId.
 *   2. `taxesAndFees` entries carry an `included` flag. Excluded ones are
 *      collected by the property on arrival and are NOT part of `total`.
 *      Hiding them is the single most common source of "the price changed"
 *      complaints, so they are surfaced separately.
 */
export async function searchHotels(
  params: HotelSearchParams
): Promise<HotelResult[]> {
  const occupancy: Record<string, unknown> = { adults: params.adults };
  if (params.children?.length) occupancy.children = params.children;

  const occupancies = Array.from({ length: params.rooms ?? 1 }, () => occupancy);

  const nights = Math.max(
    1,
    Math.round(
      (new Date(params.checkout).getTime() - new Date(params.checkin).getTime()) /
        86400_000
    )
  );

  type RawRate = {
    name?: string;
    boardName?: string;
    retailRate?: {
      total?: Array<{ amount?: number; currency?: string }>;
      suggestedSellingPrice?: Array<{ amount?: number }>;
      taxesAndFees?: Array<{ included?: boolean; amount?: number }>;
    };
    cancellationPolicies?: {
      refundableTag?: string;
      cancelPolicyInfos?: Array<{ cancelTime?: string }>;
    };
  };

  const raw = await liteFetch<{
    data?: Array<{
      hotelId?: string;
      roomTypes?: Array<{ offerId?: string; rates?: RawRate[] }>;
    }>;
    hotels?: Array<{
      id?: string;
      name?: string;
      main_photo?: string;
      thumbnail?: string;
      address?: string;
      city_name?: string;
      stars?: number;
      rating?: number;
      review_count?: number;
      latitude?: number;
      longitude?: number;
    }>;
  }>("/hotels/rates", {
    method: "POST",
    body: {
      placeId: params.placeId,
      checkin: params.checkin,
      checkout: params.checkout,
      currency: params.currency ?? "USD",
      guestNationality: params.guestNationality ?? "US",
      occupancies,
      includeHotelData: true,
      maxRatesPerHotel: 1,
      limit: params.limit ?? 30,
      timeout: 10,
    },
  });

  const meta = new Map(
    (raw.hotels ?? []).filter((h) => h.id).map((h) => [h.id as string, h])
  );

  const results: HotelResult[] = [];

  for (const entry of raw.data ?? []) {
    const h = meta.get(entry.hotelId ?? "");
    const room = entry.roomTypes?.[0];
    const rate = room?.rates?.[0];
    const totalObj = rate?.retailRate?.total?.[0];

    if (!h || !room?.offerId || typeof totalObj?.amount !== "number") continue;

    const taxesAtProperty = (rate?.retailRate?.taxesAndFees ?? [])
      .filter((t) => t.included === false)
      .reduce((sum, t) => sum + (t.amount ?? 0), 0);

    const ssp = rate?.retailRate?.suggestedSellingPrice?.[0]?.amount ?? null;

    results.push({
      hotelId: entry.hotelId as string,
      name: h.name ?? "Hotel",
      photo: h.main_photo ?? h.thumbnail ?? null,
      address: h.address ?? "",
      city: h.city_name ?? "",
      stars: h.stars ?? null,
      rating: h.rating ?? null,
      reviewCount: h.review_count ?? null,
      latitude: h.latitude ?? null,
      longitude: h.longitude ?? null,
      offerId: room.offerId,
      roomName: rate?.name ?? "Room",
      boardName: rate?.boardName ?? "Room Only",
      total: totalObj.amount,
      currency: totalObj.currency ?? params.currency ?? "USD",
      suggestedPrice: ssp && ssp > totalObj.amount ? ssp : null,
      refundable: rate?.cancellationPolicies?.refundableTag === "RFN",
      cancelBy:
        rate?.cancellationPolicies?.cancelPolicyInfos?.[0]?.cancelTime ?? null,
      taxesAtProperty,
      nights,
    });
  }

  return results.sort((a, b) => a.total - b.total);
}

/* ------------------------------------------------------------------ */
/* Experiences / tours                                                 */
/* ------------------------------------------------------------------ */

export class FeatureNotEnabledError extends Error {
  constructor(public product: string) {
    super(`${product} is not enabled on this LiteAPI account.`);
    this.name = "FeatureNotEnabledError";
  }
}

export type TourResult = {
  tourId: string;
  title: string;
  photo: string | null;
  duration: string | null;
  rating: number | null;
  reviewCount: number | null;
  from: number | null;
  currency: string | null;
};

/**
 * Tours / cruises search.
 *
 * Throws FeatureNotEnabledError on 403 so the UI can show an honest
 * "call us" message rather than a generic failure. Experiences is a
 * separately-enabled product on LiteAPI accounts.
 */
export async function searchTours(params: {
  placeId?: string;
  query?: string;
  currency?: string;
}): Promise<TourResult[]> {
  const qs = new URLSearchParams({
    language: "en",
    currency: params.currency ?? "USD",
  });
  if (params.placeId) qs.set("placeId", params.placeId);
  if (params.query) qs.set("search", params.query);

  try {
    const raw = await liteFetch<{ data?: Array<Record<string, unknown>> }>(
      `/experiences/tours?${qs.toString()}`
    );

    return (raw.data ?? []).map((t) => {
      const d = t as {
        id?: string | number;
        title?: string;
        images?: Array<{ url?: string }>;
        duration?: string;
        rating?: number;
        reviewCount?: number;
        price?: { amount?: number; currency?: string };
      };
      return {
        tourId: String(d.id ?? ""),
        title: d.title ?? "Experience",
        photo: d.images?.[0]?.url ?? null,
        duration: d.duration ?? null,
        rating: d.rating ?? null,
        reviewCount: d.reviewCount ?? null,
        from: d.price?.amount ?? null,
        currency: d.price?.currency ?? null,
      };
    });
  } catch (error) {
    if (error instanceof LiteApiError && error.status === 403) {
      throw new FeatureNotEnabledError("Experiences");
    }
    throw error;
  }
}

/* ------------------------------------------------------------------ */
/* Hotel checkout (prebook -> book) + add-ons                          */
/* ------------------------------------------------------------------ */

/**
 * Ancillary attached at hotel prebook time (Uber transfers, eSIM data).
 *
 * NOTE ON `value`: the API takes the price from the caller and adds it to the
 * billed total. Nothing server-side cross-checks it against a catalogue, so
 * this value must come from a trusted server-side source — never from the
 * browser, or a customer could set their own add-on price to zero.
 */
export type BookingAddon = {
  addon: "uber" | "esimply";
  value: number;
  currency: string;
  addonDetails: {
    package_id?: number;
    destination_code?: string;
    start_date?: string;
    end_date?: string;
  };
};

export type HotelPrebookResult = {
  prebookId: string;
  transactionId: string;
  secretKey: string;
  total: number | null;
  currency: string | null;
  refundableTag: string | null;
  cancelBy: string | null;
};

export async function prebookHotel(input: {
  offerId: string;
  addons?: BookingAddon[];
  voucherCode?: string;
}): Promise<HotelPrebookResult> {
  const body: Record<string, unknown> = {
    offerId: input.offerId,
    usePaymentSdk: true,
  };
  if (input.addons?.length) body.addons = input.addons;
  if (input.voucherCode) body.voucherCode = input.voucherCode;

  const raw = await liteFetch<{
    data?: Array<Record<string, unknown>> | Record<string, unknown>;
  }>("/rates/prebook", { method: "POST", body });

  const d = (Array.isArray(raw.data) ? raw.data[0] : raw.data) as
    | {
        prebookId?: string;
        transactionId?: string;
        secretKey?: string;
        price?: number;
        currency?: string;
        roomTypes?: Array<{
          rates?: Array<{
            cancellationPolicies?: {
              refundableTag?: string;
              cancelPolicyInfos?: Array<{ cancelTime?: string }>;
            };
          }>;
        }>;
      }
    | undefined;

  if (!d?.prebookId || !d.transactionId || !d.secretKey) {
    throw new LiteApiError(
      "Hotel prebook did not return a usable payment session",
      502,
      JSON.stringify(d ?? {}).slice(0, 300)
    );
  }

  const policy = d.roomTypes?.[0]?.rates?.[0]?.cancellationPolicies;

  return {
    prebookId: d.prebookId,
    transactionId: d.transactionId,
    secretKey: d.secretKey,
    total: d.price ?? null,
    currency: d.currency ?? null,
    refundableTag: policy?.refundableTag ?? null,
    cancelBy: policy?.cancelPolicyInfos?.[0]?.cancelTime ?? null,
  };
}

export type HotelGuest = {
  occupancyNumber: number;
  firstName: string;
  lastName: string;
  email: string;
  remarks?: string;
};

export type HotelBookingResult = {
  bookingId: string;
  confirmationCode: string | null;
  status: string;
  total: number | null;
  currency: string | null;
  hotelName: string | null;
  checkin: string | null;
  checkout: string | null;
  raw: unknown;
};

export async function bookHotel(input: {
  prebookId: string;
  transactionId: string;
  holder: { firstName: string; lastName: string; email: string; phone: string };
  guests: HotelGuest[];
  clientReference?: string;
}): Promise<HotelBookingResult> {
  const raw = await liteFetch<{
    data?: Array<Record<string, unknown>> | Record<string, unknown>;
  }>("/rates/book", {
    method: "POST",
    body: {
      prebookId: input.prebookId,
      holder: input.holder,
      guests: input.guests,
      payment: { method: "TRANSACTION_ID", transactionId: input.transactionId },
      ...(input.clientReference ? { clientReference: input.clientReference } : {}),
    },
  });

  const d = (Array.isArray(raw.data) ? raw.data[0] : raw.data) as
    | {
        bookingId?: string;
        id?: string;
        supplierBookingId?: string;
        hotelConfirmationCode?: string;
        status?: string;
        price?: number;
        currency?: string;
        hotel?: { name?: string };
        checkin?: string;
        checkout?: string;
      }
    | undefined;

  const bookingId = d?.bookingId ?? d?.id;
  if (!bookingId) {
    throw new LiteApiError(
      "Hotel booking response contained no booking id",
      502,
      JSON.stringify(d ?? {}).slice(0, 300)
    );
  }

  return {
    bookingId,
    confirmationCode: d?.hotelConfirmationCode ?? d?.supplierBookingId ?? null,
    status: d?.status ?? "CONFIRMED",
    total: d?.price ?? null,
    currency: d?.currency ?? null,
    hotelName: d?.hotel?.name ?? null,
    checkin: d?.checkin ?? null,
    checkout: d?.checkout ?? null,
    raw: d,
  };
}
