import { searchAirports, LiteApiError } from "../../lib/liteapi";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q") ?? "";

  if (q.trim().length < 2) {
    return Response.json({ airports: [] });
  }

  try {
    const airports = await searchAirports(q);
    return Response.json(
      { airports },
      { headers: { "Cache-Control": "public, max-age=86400" } }
    );
  } catch (error) {
    const status = error instanceof LiteApiError ? error.status : 500;
    console.error("[airports]", error);
    return Response.json(
      { airports: [], error: "Airport lookup unavailable." },
      { status: status >= 500 ? 502 : status }
    );
  }
}
