import { getMe } from "@/lib/auth";
import { fromParams } from "@/lib/filters";
import { atlasFor } from "@/lib/atlasSearch";
import { searchListings } from "@/lib/listings";

// GET /api/listings?kind=stay&max=5000&near=10.3476,123.913,1.5
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams, filters = fromParams(p);
  const view = (p.get("view") ?? "").split(",").map(Number);
  // Two searches at once: what people posted, and every place in the atlas.
  const found = await searchListings(filters, await getMe());
  const more = await atlasFor(filters, (p.get("say") ?? "").slice(0, 120), view.length === 4 && view.every(Number.isFinite) ? (view as [number, number, number, number]) : null, found.listings);
  return Response.json({ ...found, ...more }, { headers: { "Cache-Control": "private, no-store" } });
}
