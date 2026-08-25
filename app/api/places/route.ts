import { searchPlaces } from "../../lib/liteapi";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q") ?? "";
  if (q.trim().length < 2) return Response.json({ places: [] });

  try {
    const places = await searchPlaces(q);
    return Response.json(
      { places },
      // Places billing is per-request; cache aggressively.
      { headers: { "Cache-Control": "public, max-age=86400" } }
    );
  } catch (error) {
    console.error("[places]", error);
    return Response.json({ places: [] }, { status: 502 });
  }
}
