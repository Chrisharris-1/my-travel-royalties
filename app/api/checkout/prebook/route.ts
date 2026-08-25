import {
  prebookFlight,
  paymentEnvironment,
  LiteApiError,
} from "../../../lib/liteapi";
import type { PrebookContact, PrebookPassenger } from "../../../lib/liteapi";
import { requireSession, transition, SessionError } from "../../../lib/session";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: {
    sessionId?: string;
    contact?: PrebookContact;
    passengers?: PrebookPassenger[];
    acceptedPrice?: number;
  };

  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Malformed request body." }, { status: 400 });
  }

  const { sessionId, contact, passengers, acceptedPrice } = body;

  if (!sessionId || !contact || !Array.isArray(passengers) || !passengers.length) {
    return Response.json(
      { error: "Session, contact and passenger details are all required." },
      { status: 400 }
    );
  }

  try {
    const session = await requireSession(sessionId, ["VERIFIED", "PRICE_CHANGED"]);

    // The customer must have accepted the price the server actually verified.
    // Never silently absorb a difference — it is a billing discrepancy.
    if (
      typeof acceptedPrice === "number" &&
      session.verifiedPrice !== null &&
      Math.abs(acceptedPrice - session.verifiedPrice) > 0.01
    ) {
      return Response.json(
        {
          error: "The price changed again. Please review the updated total.",
          priceMismatch: true,
          verifiedPrice: session.verifiedPrice,
        },
        { status: 409 }
      );
    }

    const result = await prebookFlight({
      offerId: session.offerId,
      contact,
      passengers,
    });

    await transition(sessionId, "PREBOOKED", {
      prebookId: result.prebookId,
      transactionId: result.transactionId,
      secretKey: result.secretKey,
      passengerPayload: JSON.stringify({ contact, passengers }),
      verifiedPrice: result.total ?? session.verifiedPrice,
      currency: result.currency ?? session.currency,
    });

    // secretKey goes to the browser (the payment SDK needs it).
    // prebookId and transactionId deliberately do NOT.
    return Response.json({
      sessionId,
      secretKey: result.secretKey,
      publicKey: await paymentEnvironment(),
      total: result.total ?? session.verifiedPrice,
      currency: result.currency ?? session.currency,
    });
  } catch (error) {
    console.error("[checkout/prebook]", error);

    if (error instanceof SessionError) {
      return Response.json(
        { error: error.message, code: error.code },
        { status: error.code === "EXPIRED" ? 409 : 400 }
      );
    }

    // Do NOT auto-retry a failed prebook — the provider may have partially
    // reserved. Send the user back to search instead.
    const detail =
      error instanceof LiteApiError && error.status === 400
        ? "The airline rejected these passenger details. Check names and document numbers against the passport."
        : "We could not hold this fare. Please search again.";

    await transition(sessionId, "FAILED", {
      lastError: String(error).slice(0, 400),
    }).catch(() => {});

    return Response.json({ error: detail }, { status: 502 });
  }
}
