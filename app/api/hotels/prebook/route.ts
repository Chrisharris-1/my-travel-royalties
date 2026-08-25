import { prebookHotel, paymentEnvironment, LiteApiError } from "../../../lib/liteapi";
import { resolveAddons } from "../../../lib/addons";
import { createSession, transition } from "../../../lib/session";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: {
    offerId?: string;
    addonIds?: string[];
    destinationCode?: string;
    checkin?: string;
    checkout?: string;
    expectedTotal?: number;
  };

  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Malformed request." }, { status: 400 });
  }

  const offerId = (body.offerId ?? "").trim();
  if (!offerId) {
    return Response.json({ error: "An offer is required." }, { status: 400 });
  }

  // Client sends add-on IDs only. Prices are resolved server-side — see
  // app/lib/addons.ts for why the client is never trusted with `value`.
  const { addons, total: addonTotal, skipped } = resolveAddons(
    Array.isArray(body.addonIds) ? body.addonIds : [],
    {
      destinationCode: body.destinationCode,
      startDate: body.checkin,
      endDate: body.checkout,
    }
  );

  try {
    const result = await prebookHotel({ offerId, addons });

    const session = await createSession({
      offerId,
      verifiedPrice: result.total ?? 0,
      currency: result.currency ?? "USD",
      status: "VERIFIED",
    });

    await transition(session.sessionId, "PREBOOKED", {
      product: "hotel",
      prebookId: result.prebookId,
      transactionId: result.transactionId,
      secretKey: result.secretKey,
      addons: addons.length ? JSON.stringify(body.addonIds) : null,
      verifiedPrice: result.total ?? 0,
      currency: result.currency ?? "USD",
    });

    return Response.json({
      sessionId: session.sessionId,
      secretKey: result.secretKey,
      publicKey: await paymentEnvironment(),
      total: result.total,
      currency: result.currency,
      addonTotal,
      refundable: result.refundableTag === "RFN",
      cancelBy: result.cancelBy,
      skippedAddons: skipped,
    });
  } catch (error) {
    console.error("[hotels/prebook]", error);
    const message =
      error instanceof LiteApiError && error.status === 400
        ? "This rate is no longer available. Please search again."
        : "We could not hold this rate. Please try again.";
    return Response.json({ error: message }, { status: 502 });
  }
}
