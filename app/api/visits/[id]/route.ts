import { getMe } from "@/lib/auth";
import { one } from "@/lib/db";
import { validId } from "@/lib/listings";

// Downloads the visit as a calendar file that Google Calendar, Outlook and iPhone can open.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, me = await getMe();
  const v = me && validId(id) ? await one(`select v.*, l.title from visits v join conversations c on c.id = v.conversation_id left join listings l on l.id = c.listing_id
    where v.id = $1 and v.status = 'accepted' and (c.starter_id = $2 or c.other_id = $2)`, [id, me.id]) : null;
  if (!v) return new Response("Not found", { status: 404 });
  const stamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, "");
  const clean = (s: string) => s.replace(/[\\;,]/g, "\\$&").replace(/\s+/g, " ");
  const at = new Date(v.at);
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Dapit//Visit//EN", "BEGIN:VEVENT", `UID:${id}@dapit`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(at)}`, `DTEND:${stamp(new Date(+at + 45 * 60_000))}`,
    `SUMMARY:${clean(`Visit: ${v.title ?? "Dapit"}`)}`, `LOCATION:${clean(v.place)}`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  return new Response(ics, { headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'attachment; filename="visit.ics"' } });
}
