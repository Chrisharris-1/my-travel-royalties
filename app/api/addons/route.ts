import { listAddons } from "../../lib/addons";

export const dynamic = "force-dynamic";

/** Catalogue for the UI. Prices here are display-only — the server re-resolves
 *  them at prebook and ignores anything the client sends back. */
export async function GET() {
  return Response.json({
    addons: listAddons().map((a) => ({
      id: a.id,
      label: a.label,
      description: a.description,
      price: a.price,
      currency: a.currency,
    })),
  });
}
