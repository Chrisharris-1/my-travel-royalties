import { searchFlights, LiteApiError } from "../../../lib/liteapi";
import type { FlightSearchParams } from "../../../lib/liteapi";

export const dynamic = "force-dynamic";

const IATA = /^[A-Za-z]{3}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const CABINS = new Set([
  "ECONOMY",
  "PREMIUM_ECONOMY",
  "BUSINESS",
  "FIRST",
]);

function validate(sp: URLSearchParams):
  | { ok: true; params: FlightSearchParams }
  | { ok: false; message: string } {
  const origin = sp.get("origin") ?? "";
  const destination = sp.get("destination") ?? "";
  const departDate = sp.get("departDate") ?? "";
  const returnDate = sp.get("returnDate") ?? "";

  if (!IATA.test(origin)) return { ok: false, message: "Origin must be a 3-letter airport code." };
  if (!IATA.test(destination)) return { ok: false, message: "Destination must be a 3-letter airport code." };
  if (origin.toUpperCase() === destination.toUpperCase()) {
    return { ok: false, message: "Origin and destination must be different." };
  }
  if (!DATE.test(departDate)) return { ok: false, message: "Departure date is required." };
  if (returnDate && !DATE.test(returnDate)) {
    return { ok: false, message: "Return date is not a valid date." };
  }
  if (returnDate && returnDate < departDate) {
    return { ok: false, message: "Return date cannot be before departure." };
  }

  const today = new Date().toISOString().slice(0, 10);
  if (departDate < today) return { ok: false, message: "Departure date is in the past." };

  const adults = Number(sp.get("adults") ?? 1);
  if (!Number.isInteger(adults) || adults < 1 || adults > 9) {
    return { ok: false, message: "Adults must be between 1 and 9." };
  }

  const children = Number(sp.get("children") ?? 0);
  const infants = Number(sp.get("infants") ?? 0);
  if (children < 0 || children > 8 || infants < 0 || infants > adults) {
    return { ok: false, message: "Passenger counts are not valid." };
  }

  const cabinRaw = (sp.get("cabinClass") ?? "").toUpperCase();
  const cabinClass = CABINS.has(cabinRaw)
    ? (cabinRaw as FlightSearchParams["cabinClass"])
    : undefined;

  const stopsRaw = sp.get("maxStops");
  const maxStops = stopsRaw !== null && stopsRaw !== "" ? Number(stopsRaw) : undefined;

  return {
    ok: true,
    params: {
      origin,
      destination,
      departDate,
      returnDate: returnDate || undefined,
      adults,
      children: children || undefined,
      infants: infants || undefined,
      cabinClass,
      maxStops: Number.isFinite(maxStops) ? maxStops : undefined,
      currency: (sp.get("currency") ?? "USD").toUpperCase().slice(0, 3),
    },
  };
}

export async function GET(request: Request) {
  const result = validate(new URL(request.url).searchParams);

  if (!result.ok) {
    return Response.json({ results: [], error: result.message }, { status: 400 });
  }

  try {
    const results = await searchFlights(result.params);
    return Response.json({ results, count: results.length });
  } catch (error) {
    console.error("[flights/search]", error);
    const message =
      error instanceof LiteApiError && error.status === 401
        ? "Flight search is not configured. Check the API key."
        : "Flight search is temporarily unavailable. Please try again.";
    return Response.json({ results: [], error: message }, { status: 502 });
  }
}
