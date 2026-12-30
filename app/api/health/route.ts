import { query, usesLocalDb } from "@/lib/db";

// Open /api/health to see how fast the database answers. "app" and "database" should be close to each other: sin1 and ap-southeast-1 are both Singapore.
export const dynamic = "force-dynamic";
export async function GET() {
  const time = async () => { const t = performance.now(); await query("select 1"); return Math.round(performance.now() - t); };
  try {
    const start = await time(), ms = await time();
    // Only the region is taken from the address. The name and the password in it are never shown.
    const region = process.env.DATABASE_URL?.split("@").pop()?.match(/\.([a-z]+-[a-z]+-\d+)\./)?.[1] ?? (usesLocalDb ? "this computer" : "unknown");
    return Response.json({ ok: true, app: process.env.VERCEL_REGION ?? "this computer", database: region, firstAnswerMs: start, answerMs: ms, verdict: ms < 20 ? "close together, good" : ms < 80 ? "a bit far" : "too far apart" }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("Health check failed:", (e as Error).message);
    return Response.json({ ok: false }, { status: 503 });
  }
}
