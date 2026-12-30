import { answer, type Asked } from "@/lib/ask";
import { placesBeside } from "@/lib/atlas";
import { tooMany, visitorIp } from "@/lib/auth";
import { placesAlong } from "@/lib/route";
import { sign } from "@/lib/voice";

const num = (x: unknown, most = 1e7) => (Number.isFinite(x) ? Math.max(-most, Math.min(most, x as number)) : 0);
const words = (x: unknown, n: number) => String(x ?? "").replace(/[<>{}\n]/g, " ").slice(0, n);
const oneOf = <T,>(x: unknown, list: T[], or: T) => (list.includes(x as T) ? (x as T) : or);

// You asked Dapi something on the way. POST, so your position is never part of a web address. Nothing here is stored.
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const line = (Array.isArray(b.line) ? b.line : []).slice(0, 700).filter((p: any) => Array.isArray(p) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90).map((p: any) => [p[0], p[1]] as [number, number]);
  const text = words(b.text, 160).trim();
  if (!text || line.length < 2) return Response.json({ error: "Ask something first." }, { status: 400 });
  if (await tooMany(`ask:${await visitorIp()}`, 60, 10)) return Response.json({ error: "Too many questions. Wait a minute." }, { status: 429 });
  const a: Asked = {
    text, line, lang: b.lang === "bis" ? "bis" : "en", mode: oneOf(b.mode, ["car", "motor", "bike", "foot"] as const as any, "car") as Asked["mode"], to: words(b.to, 60), me: num(b.me), off: num(b.off), road: words(b.road, 60), door: oneOf(b.door, ["left", "right"], null),
    jam: b.jam ? { at: num(b.jam.at), meters: num(b.jam.meters), heavy: b.jam.heavy === true } : null,
    left: { meters: num(b.left?.meters), seconds: num(b.left?.seconds) },
    turns: (Array.isArray(b.turns) ? b.turns : []).slice(0, 12).map((t: any) => ({ at: num(t.at), turn: words(t.turn, 20), exit: num(t.exit, 9) || undefined, onto: words(t.onto, 60), lat: num(t.lat), lng: num(t.lng), short: "", landmark: t.landmark ? { name: words(t.landmark.name, 60), type: words(t.landmark.type, 40), lat: num(t.landmark.lat), lng: num(t.landmark.lng), where: oneOf(t.landmark.where, ["at", "after", "before"] as any, "at"), side: oneOf(t.landmark.side, ["left", "right"] as any, "right") } : null })) as Asked["turns"],
  };
  // Landmarks from the street map come first: they stand more exactly where they really are.
  const { pois } = await placesAlong(line).catch(() => ({ pois: [] }));
  const say = answer(a, [...pois, ...placesBeside(line)]).slice(0, 380);
  return Response.json({ say, sig: sign(say) }, { headers: { "Cache-Control": "no-store" } });
}
