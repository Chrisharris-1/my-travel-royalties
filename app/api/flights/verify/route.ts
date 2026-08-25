import { verifyOffer, LiteApiError } from "../../../lib/liteapi";
import { createSession } from "../../../lib/session";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let offerId = "";
  try {
    const body = (await request.json()) as { offerId?: string };
    offerId = (body.offerId ?? "").trim();
  } catch {
    return Response.json({ error: "Malformed request body." }, { status: 400 });
  }

  if (!offerId || offerId.length > 4000) {
    return Response.json({ error: "A valid offer is required." }, { status: 400 });
  }

  try {
    const offer = await verifyOffer(offerId);

    // Session is created server-side; the browser only ever holds this id.
    const session = await createSession({
      offerId,
      verifiedPrice: offer.total,
      currency: offer.currency,
      status: offer.priceChange?.changed ? "PRICE_CHANGED" : "VERIFIED",
    });

    return Response.json({ offer, sessionId: session.sessionId });
  } catch (error) {
    console.error("[flights/verify]", error);
    const expired =
      error instanceof LiteApiError &&
      (error.status === 404 ||
        error.status === 400 ||
        error.detail.includes("42001"));

    return Response.json(
      {
        error: expired
          ? "This fare is no longer available. Fares are held briefly — please search again."
          : "We could not confirm this fare. Please try again.",
        expired,
      },
      { status: expired ? 409 : 502 }
    );
  }
}
