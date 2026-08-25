import { findBookingByPnr, quoteCancellation, LiteApiError } from "../../../lib/liteapi";

export const dynamic = "force-dynamic";

/**
 * PNR + surname lookup.
 *
 * Both values are required together — a PNR alone would let anyone enumerate
 * other people's itineraries. Failures are deliberately indistinguishable
 * ("not found" for both a wrong PNR and a wrong surname) so the endpoint
 * cannot be used to confirm that a given PNR exists.
 */
export async function POST(request: Request) {
  let pnr = "";
  let lastName = "";

  try {
    const body = (await request.json()) as { pnr?: string; lastName?: string };
    pnr = (body.pnr ?? "").trim().toUpperCase();
    lastName = (body.lastName ?? "").trim();
  } catch {
    return Response.json({ error: "Malformed request." }, { status: 400 });
  }

  if (!/^[A-Z0-9]{5,8}$/.test(pnr)) {
    return Response.json(
      { error: "Enter a valid booking reference (5-8 letters and numbers)." },
      { status: 400 }
    );
  }
  if (lastName.length < 2 || lastName.length > 60) {
    return Response.json(
      { error: "Enter the last name exactly as it appears on the booking." },
      { status: 400 }
    );
  }

  const notFound = Response.json(
    {
      error:
        "We could not find a booking with that reference and last name. " +
        "Check both against your confirmation email, or call 888-398-2677.",
    },
    { status: 404 }
  );

  try {
    const booking = await findBookingByPnr(pnr, lastName);
    if (!booking) return notFound;

    // Best-effort: a failed quote should not hide the booking itself.
    const cancellation = await quoteCancellation(booking.bookingId).catch(
      () => null
    );

    return Response.json({ booking, cancellation });
  } catch (error) {
    console.error("[bookings/lookup]", error);
    if (error instanceof LiteApiError && error.status === 404) return notFound;
    return Response.json(
      { error: "Booking lookup is temporarily unavailable. Please call 888-398-2677." },
      { status: 502 }
    );
  }
}
