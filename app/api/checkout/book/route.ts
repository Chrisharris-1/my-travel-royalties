import { bookFlight, bookHotel, LiteApiError } from "../../../lib/liteapi";
import {
  requireSession,
  transition,
  recordBooking,
  findBookingBySession,
  SessionError,
} from "../../../lib/session";

export const dynamic = "force-dynamic";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Finalises a booking after the customer has paid.
 *
 * By the time this runs, LiteAPI's payment wrapper has already confirmed the
 * Stripe PaymentIntent — the card is charged. That single fact drives every
 * decision below:
 *
 *   - `transactionId` is read from the DB, never from the request body.
 *   - /flights/bookings is idempotent on prebookId, so 5xx is safe to retry.
 *   - If every retry fails we do NOT surface an error. The money is gone; the
 *     job is to complete or refund, not to alarm the customer.
 */
export async function POST(request: Request) {
  let sessionId = "";
  try {
    const body = (await request.json()) as { sessionId?: string };
    sessionId = (body.sessionId ?? "").trim();
  } catch {
    return Response.json({ error: "Malformed request body." }, { status: 400 });
  }

  if (!sessionId) {
    return Response.json({ error: "Session is required." }, { status: 400 });
  }

  // Already booked? Return it rather than double-booking on a refresh.
  const existing = await findBookingBySession(sessionId).catch(() => null);
  if (existing) {
    return Response.json({
      booking: {
        bookingId: existing.bookingId,
        bookingRef: existing.bookingRef,
        status: existing.status,
        total: existing.totalCharged,
        currency: existing.currency,
      },
    });
  }

  let session;
  try {
    session = await requireSession(sessionId, ["PREBOOKED", "BOOKING"]);
  } catch (error) {
    if (error instanceof SessionError) {
      return Response.json(
        { error: error.message, code: error.code },
        { status: error.code === "EXPIRED" ? 409 : 400 }
      );
    }
    throw error;
  }

  if (!session.prebookId || !session.transactionId) {
    return Response.json(
      { error: "This checkout has no payment session. Please start again." },
      { status: 400 }
    );
  }

  await transition(sessionId, "BOOKING").catch(() => {});

  const prebookId = session.prebookId;
  const transactionId = session.transactionId;

  let lastError: unknown = null;

  // 502/503 are retryable here precisely because the endpoint is idempotent.
  const payload = (() => {
    try {
      return JSON.parse(session.passengerPayload ?? "{}") as {
        contact?: { email?: string; firstName?: string; lastName?: string; phoneNumber?: string };
        guests?: Array<{
          occupancyNumber: number; firstName: string; lastName: string; email: string;
        }>;
      };
    } catch {
      return {};
    }
  })();

  const contactEmail = payload.contact?.email ?? null;
  const isHotel = session.product === "hotel";

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const result = isHotel
        ? await bookHotel({
            prebookId,
            transactionId,
            holder: {
              firstName: payload.contact?.firstName ?? "",
              lastName: payload.contact?.lastName ?? "",
              email: payload.contact?.email ?? "",
              phone: payload.contact?.phoneNumber ?? "",
            },
            guests: payload.guests ?? [],
          })
        : await bookFlight({ prebookId, transactionId });

      // Flights return an airline PNR; hotels return a property confirmation
      // code. Both land in the same `bookingRef` column.
      const reference =
        "bookingRef" in result ? result.bookingRef : result.confirmationCode;

      await recordBooking({
        sessionId,
        bookingId: result.bookingId,
        bookingRef: reference,
        status: result.status,
        totalCharged: result.total ?? session.verifiedPrice,
        currency: result.currency ?? session.currency,
        contactEmail,
        providerPayload: result.raw,
      });

      await transition(sessionId, "CONFIRMED");

      return Response.json({
        booking: {
          bookingId: result.bookingId,
          bookingRef: reference,
          status: result.status,
          total: result.total ?? session.verifiedPrice,
          currency: result.currency ?? session.currency,
        },
      });
    } catch (error) {
      lastError = error;

      // 409 means a booking already exists — do not retry into a duplicate.
      if (error instanceof LiteApiError && error.status === 409) break;

      const retryable =
        error instanceof LiteApiError && error.status >= 500;
      if (!retryable || attempt === 2) break;

      await sleep(1000 * 2 ** attempt); // 1s, 2s
    }
  }

  // Every retry failed, but the card has been charged.
  console.error("[checkout/book] PAYMENT CAPTURED, BOOKING FAILED", {
    sessionId,
    prebookId,
    error: String(lastError),
  });

  await transition(sessionId, "PAYMENT_CAPTURED_BOOKING_FAILED", {
    lastError: String(lastError).slice(0, 400),
  }).catch(() => {});

  // 202, not an error status: the customer's payment succeeded.
  return Response.json(
    {
      pending: true,
      message:
        "Your payment was received and we are confirming your booking with the airline. " +
        "You will get an email shortly. If you do not hear from us within 30 minutes, call (888) 398-2677.",
    },
    { status: 202 }
  );
}
