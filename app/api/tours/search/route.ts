import { searchTours, FeatureNotEnabledError } from "../../../lib/liteapi";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const sp = new URL(request.url).searchParams;

  try {
    const results = await searchTours({
      placeId: sp.get("placeId") ?? undefined,
      query: sp.get("q") ?? undefined,
      currency: (sp.get("currency") ?? "USD").toUpperCase().slice(0, 3),
    });
    return Response.json({ results, count: results.length });
  } catch (error) {
    // Experiences is a separately-enabled LiteAPI product. Be honest about it
    // rather than showing a generic failure.
    if (error instanceof FeatureNotEnabledError) {
      return Response.json(
        {
          results: [],
          notEnabled: true,
          error:
            "Tours and cruises are arranged by your Travel Relationship Manager. " +
            "Call 888-398-2677 and we will build the itinerary with you.",
        },
        { status: 503 }
      );
    }

    console.error("[tours/search]", error);
    return Response.json(
      { results: [], error: "Tour search is temporarily unavailable." },
      { status: 502 }
    );
  }
}
