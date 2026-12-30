import { atlasState, placesInBox, syncGone } from "@/lib/atlas";
// The places on the part of the map you are looking at.
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams, box = (p.get("box") ?? "").split(",").map(Number), z = Number(p.get("z"));
  if (box.length !== 4 || !box.every(Number.isFinite) || !Number.isFinite(z)) return Response.json({ places: [] }, { status: 400 });
  await syncGone();
  return Response.json({ ready: atlasState().ready, places: placesInBox(box as [number, number, number, number], z) }, { headers: { "Cache-Control": "private, max-age=120" } });
}
