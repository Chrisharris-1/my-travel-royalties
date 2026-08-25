import { cancelBooking, findBookingByPnr, LiteApiError } from "../../../lib/liteapi";

export const dynamic = "force-dynamic";

/**
 * Cancels a booking.
 *
 * Re-authorises with PNR + surname rather than trusting a bookingId from the
 * client — otherwise anyone holding a bookingId could cancel someone else's
 * flight. The id is resolved server-side from credentials the caller proved.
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

  if (!/^[A-Z0-9]{5,8}$/.test(pnr) || lastName.length < 2) {
    return Response.json({ error: "Booking reference and last name are required." }, { status: 400 });
  }

  try {
    const booking = await findBookingByPnr(pnr, lastName);
    if (!booking) {
      return Response.json({ error: "Booking not found." }, { status: 404 });
    }

    if (booking.status.toUpperCase().startsWith("CANCELLED")) {
      return Response.json(
        { error: "This booking has already been cancelled.", alreadyCancelled: true },
        { status: 409 }
      );
    }

    const result = await cancelBooking(booking.bookingId);
    return Response.json({ result });
  } catch (error) {
    console.error("[bookings/cancel]", error);

    // 409 = a cancellation is already in flight upstream.
    if (error instanceof LiteApiError && error.status === 409) {
      return Response.json(
        {
          error:
            "A cancellation for this booking is already being processed. " +
            "Check back shortly before trying again.",
        },
        { status: 409 }
      );
    }

    return Response.json(
      {
        error:
          "We could not cancel this booking automatically. " +
          "Please call 888-398-2677 so we can complete it for you.",
      },
      { status: 502 }
    );
  }
}
