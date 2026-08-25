import { and, eq, inArray, lt, or } from "drizzle-orm";
import { getDb } from "../../db";
import { bookingSessions } from "../../db/schema";
import { bookFlight, LiteApiError } from "./liteapi";
import { recordBooking, findBookingBySession, transition } from "./session";

/**
 * Recovers bookings where the customer's card was charged but
 * POST /flights/bookings never completed.
 *
 * WHY THIS EXISTS RATHER THAN A STRIPE WEBHOOK
 * --------------------------------------------
 * LiteAPI's architecture guide recommends reconciling against Stripe's
 * `payment_intent.succeeded`. That is not available to us: LiteAPI owns the
 * Stripe account and is merchant of record, so we cannot subscribe to its
 * events. LiteAPI's own webhooks cover *booking* lifecycle changes, which by
 * definition cannot fire for a booking that was never created.
 *
 * A server-side sweep closes that gap without depending on any external
 * callback. It is the only mechanism here that catches a customer who paid and
 * then closed the tab.
 */

/** Sessions this old in a paid-but-unbooked state are considered stranded. */
const STRANDED_AFTER_MS = 90 * 1000;

/** Give up auto-retrying after this long and leave it for a human. */
const ABANDON_AFTER_MS = 60 * 60 * 1000;

export type ReconcileOutcome = {
  scanned: number;
  recovered: number;
  stillPending: number;
  abandoned: number;
  details: Array<{ sessionId: string; result: string }>;
};

export async function reconcileStrandedBookings(
  limit = 25
): Promise<ReconcileOutcome> {
  const db = getDb();
  const now = Date.now();
  const cutoff = new Date(now - STRANDED_AFTER_MS);

  // BOOKING  = client likely disconnected mid-call.
  // PAYMENT_CAPTURED_BOOKING_FAILED = provider rejected every inline retry.
  const candidates = await db
    .select()
    .from(bookingSessions)
    .where(
      and(
        inArray(bookingSessions.status, [
          "BOOKING",
          "PAYMENT_CAPTURED_BOOKING_FAILED",
        ]),
        lt(bookingSessions.updatedAt, cutoff),
        or(
          eq(bookingSessions.status, "PAYMENT_CAPTURED_BOOKING_FAILED"),
          eq(bookingSessions.status, "BOOKING")
        )
      )
    )
    .limit(limit);

  const outcome: ReconcileOutcome = {
    scanned: candidates.length,
    recovered: 0,
    stillPending: 0,
    abandoned: 0,
    details: [],
  };

  for (const session of candidates) {
    const { sessionId, prebookId, transactionId } = session;

    // Already recorded by a concurrent request — just settle the status.
    const existing = await findBookingBySession(sessionId).catch(() => null);
    if (existing) {
      await transition(sessionId, "CONFIRMED").catch(() => {});
      outcome.recovered++;
      outcome.details.push({ sessionId, result: "already-booked" });
      continue;
    }

    if (!prebookId || !transactionId) {
      await transition(sessionId, "FAILED", {
        lastError: "Missing prebookId/transactionId during reconciliation.",
      }).catch(() => {});
      outcome.abandoned++;
      outcome.details.push({ sessionId, result: "incomplete-session" });
      continue;
    }

    const age = now - session.updatedAt.getTime();

    try {
      // Idempotent on prebookId, so this is safe even if a previous attempt
      // actually succeeded and we simply never saw the response.
      const result = await bookFlight({ prebookId, transactionId });

      const contactEmail = (() => {
        try {
          return (
            JSON.parse(session.passengerPayload ?? "{}") as {
              contact?: { email?: string };
            }
          ).contact?.email ?? null;
        } catch {
          return null;
        }
      })();

      await recordBooking({
        sessionId,
        bookingId: result.bookingId,
        bookingRef: result.bookingRef,
        status: result.status,
        totalCharged: result.total ?? session.verifiedPrice,
        currency: result.currency ?? session.currency,
        contactEmail,
        providerPayload: result.raw,
      });

      await transition(sessionId, "CONFIRMED");

      outcome.recovered++;
      outcome.details.push({ sessionId, result: `recovered:${result.bookingId}` });
      console.info("[reconcile] recovered", { sessionId, bookingId: result.bookingId });
    } catch (error) {
      const message = String(error).slice(0, 400);

      if (age > ABANDON_AFTER_MS) {
        // Stop retrying. A human needs to either complete this manually or
        // refund the customer — do not let it churn silently forever.
        await transition(sessionId, "PAYMENT_CAPTURED_BOOKING_FAILED", {
          lastError: `ABANDONED after ${Math.round(age / 60000)}m: ${message}`,
        }).catch(() => {});

        outcome.abandoned++;
        outcome.details.push({ sessionId, result: "abandoned-needs-refund" });

        console.error("[reconcile] ABANDONED — REFUND REQUIRED", {
          sessionId,
          prebookId,
          error: message,
        });
        continue;
      }

      const nonRetryable =
        error instanceof LiteApiError &&
        error.status >= 400 &&
        error.status < 500 &&
        error.status !== 409;

      await transition(sessionId, "PAYMENT_CAPTURED_BOOKING_FAILED", {
        lastError: message,
      }).catch(() => {});

      outcome.stillPending++;
      outcome.details.push({
        sessionId,
        result: nonRetryable ? "provider-rejected" : "retry-later",
      });
    }
  }

  if (outcome.scanned > 0) {
    console.info("[reconcile] sweep complete", {
      scanned: outcome.scanned,
      recovered: outcome.recovered,
      stillPending: outcome.stillPending,
      abandoned: outcome.abandoned,
    });
  }

  return outcome;
}

/** Clears expired sessions that never reached payment. Housekeeping only. */
export async function expireStaleSessions(): Promise<number> {
  const db = getDb();
  const result = await db
    .update(bookingSessions)
    .set({ status: "FAILED", updatedAt: new Date() })
    .where(
      and(
        inArray(bookingSessions.status, ["SEARCHING", "VERIFIED", "PRICE_CHANGED"]),
        lt(bookingSessions.expiresAt, new Date())
      )
    );

  return (result as { meta?: { changes?: number } })?.meta?.changes ?? 0;
}
