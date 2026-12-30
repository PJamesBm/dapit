import { getMe } from "@/lib/auth";
import { notesIn } from "@/lib/notes";

export async function GET(req: Request) {
  const box = (new URL(req.url).searchParams.get("box") ?? "").split(",").map(Number);
  if (box.length !== 4 || !box.every(Number.isFinite)) return Response.json({ notes: [] });
  return Response.json({ notes: await notesIn(box as [number, number, number, number], (await getMe())?.id) }, { headers: { "Cache-Control": "private, no-store" } });
}
