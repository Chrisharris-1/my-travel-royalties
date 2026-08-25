import { index, real, pgTable, text, boolean, timestamp } from "drizzle-orm/pg-core";

/**
 * Ephemeral checkout sessions.
 *
 * Booking state lives here, NOT in the browser. LiteAPI's architecture guide is
 * explicit that sessionStorage/localStorage break mid-flow users on tab close,
 * and that `transactionId` must always be read from the server record rather
 * than from anything the client supplies.
 */
export const bookingSessions = pgTable(
  "booking_sessions",
  {
    sessionId: text("session_id").primaryKey(),

    /** "flight" | "hotel" — decides which book endpoint the confirmation calls. */
    product: text("product").notNull().default("flight"),

    offerId: text("offer_id").notNull(),
    prebookId: text("prebook_id"),

    /** JSON: add-on ids attached at prebook, resolved server-side. */
    addons: text("addons"),

    /** Overwritten on every prebook / attach-services response. Never trust the client for this. */
    transactionId: text("transaction_id"),
    /** Stripe client_secret issued by LiteAPI. Sent to the browser once, never logged. */
    secretKey: text("secret_key"),

    verifiedPrice: real("verified_price"),
    currency: text("currency"),

    /** SEARCHING | VERIFIED | PRICE_CHANGED | PREBOOKED | BOOKING | CONFIRMED | FAILED | PAYMENT_CAPTURED_BOOKING_FAILED */
    status: text("status").notNull().default("SEARCHING"),

    /** Set by the Stripe webhook so a client disconnect can't strand a paid booking. */
    stripeConfirmed: boolean("stripe_confirmed").notNull().default(false),

    passengerPayload: text("passenger_payload"),
    lastError: text("last_error"),

    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    txIdx: index("bs_transaction_idx").on(t.transactionId),
    statusIdx: index("bs_status_idx").on(t.status),
  })
);

/** Confirmed bookings. Permanent — this is your record if LiteAPI is unreachable. */
export const bookings = pgTable(
  "bookings",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id").notNull(),

    bookingId: text("booking_id").notNull(),
    /** Airline PNR / record locator. */
    bookingRef: text("booking_ref"),

    status: text("status").notNull(),
    totalCharged: real("total_charged"),
    currency: text("currency"),

    contactEmail: text("contact_email"),
    providerPayload: text("provider_payload"),

    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    refIdx: index("bk_ref_idx").on(t.bookingRef),
    emailIdx: index("bk_email_idx").on(t.contactEmail),
  })
);
