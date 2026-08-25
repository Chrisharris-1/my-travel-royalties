import { eq } from "drizzle-orm";
import { getDb } from "../../db/index";
import { bookingSessions, bookings } from "../../db/schema";

export type SessionStatus =
  | "SEARCHING"
  | "VERIFIED"
  | "PRICE_CHANGED"
  | "PREBOOKED"
  | "BOOKING"
  | "CONFIRMED"
  | "FAILED"
  | "PAYMENT_CAPTURED_BOOKING_FAILED";

/**
 * TTLs per LiteAPI's architecture guide. Enforced server-side because provider
 * rejections on stale offer/prebook ids are inconsistent and hard to debug.
 */
const TTL_SECONDS: Partial<Record<SessionStatus, number>> = {
  SEARCHING: 30 * 60,
  VERIFIED: 5 * 60,
  PRICE_CHANGED: 5 * 60,
  PREBOOKED: 15 * 60,
  BOOKING: 2 * 60,
};

/** Only these transitions are legal. Anything else is rejected. */
const ALLOWED: Record<SessionStatus, SessionStatus[]> = {
  SEARCHING: ["VERIFIED", "PRICE_CHANGED", "FAILED"],
  VERIFIED: ["PREBOOKED", "FAILED"],
  PRICE_CHANGED: ["VERIFIED", "PREBOOKED", "FAILED"],
  PREBOOKED: ["BOOKING", "FAILED"],
  BOOKING: ["CONFIRMED", "FAILED", "PAYMENT_CAPTURED_BOOKING_FAILED"],
  CONFIRMED: [],
  FAILED: ["SEARCHING"],
  PAYMENT_CAPTURED_BOOKING_FAILED: ["CONFIRMED", "FAILED"],
};

export class SessionError extends Error {
  constructor(
    message: string,
    public code:
      | "NOT_FOUND"
      | "EXPIRED"
      | "BAD_STATE"
      | "ILLEGAL_TRANSITION"
  ) {
    super(message);
    this.name = "SessionError";
  }
}

function expiryFor(status: SessionStatus): Date {
  return new Date(Date.now() + (TTL_SECONDS[status] ?? 15 * 60) * 1000);
}

export type Session = typeof bookingSessions.$inferSelect;

export async function createSession(input: {
  offerId: string;
  verifiedPrice: number;
  currency: string;
  status: Extract<SessionStatus, "VERIFIED" | "PRICE_CHANGED">;
}): Promise<Session> {
  const db = getDb();
  const sessionId = crypto.randomUUID();

  await db.insert(bookingSessions).values({
    sessionId,
    offerId: input.offerId,
    verifiedPrice: input.verifiedPrice,
    currency: input.currency,
    status: input.status,
    expiresAt: expiryFor(input.status),
  });

  return loadSession(sessionId);
}

export async function loadSession(sessionId: string): Promise<Session> {
  const db = getDb();
  const [row] = await db
    .select()
    .from(bookingSessions)
    .where(eq(bookingSessions.sessionId, sessionId))
    .limit(1);

  if (!row) throw new SessionError("Checkout session not found.", "NOT_FOUND");
  return row;
}

/**
 * Loads a session and asserts it is usable: not expired, and currently in one
 * of the expected states. CONFIRMED sessions are exempt from expiry — a
 * completed booking should stay readable.
 */
export async function requireSession(
  sessionId: string,
  expected: SessionStatus[]
): Promise<Session> {
  const s = await loadSession(sessionId);

  if (s.status !== "CONFIRMED" && s.expiresAt.getTime() < Date.now()) {
    throw new SessionError(
      "This checkout session has expired. Please search again.",
      "EXPIRED"
    );
  }

  if (!expected.includes(s.status as SessionStatus)) {
    throw new SessionError(
      `Checkout is at the wrong step (${s.status}).`,
      "BAD_STATE"
    );
  }

  return s;
}

export async function transition(
  sessionId: string,
  next: SessionStatus,
  patch: Partial<typeof bookingSessions.$inferInsert> = {}
): Promise<Session> {
  const db = getDb();
  const current = await loadSession(sessionId);
  const from = current.status as SessionStatus;

  if (from !== next && !ALLOWED[from]?.includes(next)) {
    throw new SessionError(
      `Cannot move from ${from} to ${next}.`,
      "ILLEGAL_TRANSITION"
    );
  }

  await db
    .update(bookingSessions)
    .set({
      ...patch,
      status: next,
      expiresAt: patch.expiresAt ?? expiryFor(next),
      updatedAt: new Date(),
    })
    .where(eq(bookingSessions.sessionId, sessionId));

  return loadSession(sessionId);
}

export async function recordBooking(input: {
  sessionId: string;
  bookingId: string;
  bookingRef: string | null;
  status: string;
  totalCharged: number | null;
  currency: string | null;
  contactEmail: string | null;
  providerPayload: unknown;
}): Promise<void> {
  const db = getDb();
  await db.insert(bookings).values({
    id: crypto.randomUUID(),
    sessionId: input.sessionId,
    bookingId: input.bookingId,
    bookingRef: input.bookingRef,
    status: input.status,
    totalCharged: input.totalCharged,
    currency: input.currency,
    contactEmail: input.contactEmail,
    providerPayload: JSON.stringify(input.providerPayload ?? {}),
  });
}

export async function findBookingBySession(sessionId: string) {
  const db = getDb();
  const [row] = await db
    .select()
    .from(bookings)
    .where(eq(bookings.sessionId, sessionId))
    .limit(1);
  return row ?? null;
}
