import { getMe } from "@/lib/auth";
import { shelves } from "@/lib/listings";
export async function GET() {
  return Response.json({ shelves: await shelves(await getMe()) }, { headers: { "Cache-Control": "private, no-store" } });
}
