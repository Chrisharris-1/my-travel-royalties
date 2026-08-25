import { searchHotels, LiteApiError } from "../../../lib/liteapi";

export const dynamic = "force-dynamic";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(request: Request) {
  const sp = new URL(request.url).searchParams;

  const placeId = (sp.get("placeId") ?? "").trim();
  const checkin = sp.get("checkin") ?? "";
  const checkout = sp.get("checkout") ?? "";
  const adults = Number(sp.get("adults") ?? 2);
  const rooms = Number(sp.get("rooms") ?? 1);

  if (!placeId) {
    return Response.json({ error: "Choose a destination from the list." }, { status: 400 });
  }
  if (!DATE.test(checkin) || !DATE.test(checkout)) {
    return Response.json({ error: "Check-in and check-out dates are required." }, { status: 400 });
  }
  if (checkout <= checkin) {
    return Response.json({ error: "Check-out must be after check-in." }, { status: 400 });
  }
  if (checkin < new Date().toISOString().slice(0, 10)) {
    return Response.json({ error: "Check-in date is in the past." }, { status: 400 });
  }
  if (!Number.isInteger(adults) || adults < 1 || adults > 12) {
    return Response.json({ error: "Guests must be between 1 and 12." }, { status: 400 });
  }
  if (!Number.isInteger(rooms) || rooms < 1 || rooms > 6) {
    return Response.json({ error: "Rooms must be between 1 and 6." }, { status: 400 });
  }

  const childrenAges = (sp.get("childrenAges") ?? "")
    .split(",")
    .map((v) => Number(v.trim()))
    .filter((n) => Number.isInteger(n) && n >= 0 && n <= 17);

  try {
    const results = await searchHotels({
      placeId,
      checkin,
      checkout,
      adults,
      rooms,
      children: childrenAges.length ? childrenAges : undefined,
      currency: (sp.get("currency") ?? "USD").toUpperCase().slice(0, 3),
      guestNationality: (sp.get("nationality") ?? "US").toUpperCase().slice(0, 2),
    });

    return Response.json({ results, count: results.length });
  } catch (error) {
    console.error("[hotels/search]", error);
    const message =
      error instanceof LiteApiError && error.status === 401
        ? "Hotel search is not configured. Check the API key."
        : "Hotel search is temporarily unavailable. Please try again.";
    return Response.json({ results: [], error: message }, { status: 502 });
  }
}
