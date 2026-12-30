"use server";
import { revalidatePath } from "next/cache";
import { needMe, tooMany } from "@/lib/auth";
import { one, query } from "@/lib/db";
import { fromParams, toParams } from "@/lib/filters";
import { dayText } from "@/lib/format";
import { isBlocked, validId } from "@/lib/listings";
import { notify } from "@/lib/notices";
import { noteKinds } from "@/lib/options";
import type { Result } from "@/lib/types";

/* ---- Street notes ---- */
export async function addNote(form: FormData): Promise<Result> {
  const me = await needMe("/");
  const kind = String(form.get("kind")), body = String(form.get("body") ?? "").trim();
  const lat = Number(form.get("lat")), lng = Number(form.get("lng"));
  if (!Object.hasOwn(noteKinds, kind)) return { error: "Please fix the marked fields.", fields: { kind: "Choose one" } };
  if (body.length > 200) return { error: "Please fix the marked fields.", fields: { body: "Keep this under 200 characters" } };
  if (kind === "tip" && body.length < 8) return { error: "Please fix the marked fields.", fields: { body: "Write the tip" } };
  if (!form.get("lat") || !(Math.abs(lat) <= 90) || !(Math.abs(lng) <= 180)) return { error: "Tap the map to choose the spot." };
  if (await tooMany(`note:${me.id}`, 10, 60)) return { error: "That is a lot of notes in an hour. Try again later." };
  await query("insert into notes (author_id, kind, body, lat, lng) values ($1,$2,$3,$4,$5)", [me.id, kind, body, lat, lng]);
  return { ok: "Note added. Neighbors can now confirm it." };
}
export async function voteNote(id: string, stillTrue: boolean): Promise<{ yes: number; no: number; error?: string }> {
  const me = await needMe("/");
  const n = validId(id) ? await one("select author_id, yes, no from notes where id = $1 and status = 'active'", [id]) : null;
  if (!n) return { yes: 0, no: 0, error: "This note is gone." };
  if (n.author_id === me.id) return { yes: n.yes, no: n.no, error: "Others decide on your own note." };
  if (await tooMany(`vote:${me.id}`, 60, 60)) return { yes: n.yes, no: n.no, error: "Slow down a little." };
  await query("insert into note_votes (note_id, user_id, still_true) values ($1,$2,$3) on conflict (note_id, user_id) do update set still_true = $3, created_at = now()", [id, me.id, !!stillTrue]);
  const c = await one<{ yes: number; no: number }>(`update notes set yes = (select count(*) from note_votes where note_id = $1 and still_true), no = (select count(*) from note_votes where note_id = $1 and not still_true) where id = $1 returning yes, no`, [id]);
  return c!;
}
export async function removeNote(id: string): Promise<Result> {
  const me = await needMe("/");
  if (validId(id)) await query("delete from notes where id = $1 and author_id = $2", [id, me.id]);
  return { ok: "Note removed" };
}

/* ---- Alerts and notices ---- */
export async function addAlert(params: string, name: string): Promise<Result> {
  const me = await needMe("/");
  const clean = toParams({ ...fromParams(new URLSearchParams(params)), sort: "match" }).toString();
  const have = await query("select params from alerts where user_id = $1", [me.id]);
  if (have.some((a) => a.params === clean)) return { error: "You already have this alert." };
  if (have.length >= 10) return { error: "You can have 10 alerts. Remove one in Notifications first." };
  await query("insert into alerts (user_id, name, params) values ($1,$2,$3)", [me.id, name.trim().slice(0, 120) || "Everything", clean]);
  return { ok: "Alert saved. The bell lights up when something new fits." };
}
export async function removeAlert(form: FormData): Promise<Result> {
  const me = await needMe("/notifications"), id = String(form.get("id"));
  if (validId(id)) await query("delete from alerts where id = $1 and user_id = $2", [id, me.id]);
  revalidatePath("/notifications");
  return { ok: "Alert removed" };
}

/* ---- Visits ---- */
async function myChat(id: string, me: string) {
  const c = validId(id) ? await one("select * from conversations where id = $1 and (starter_id = $2 or other_id = $2)", [id, me]) : null;
  return c ? { id: c.id as string, other: (c.starter_id === me ? c.other_id : c.starter_id) as string } : null;
}
const when = (d: Date) => `${dayText(d)}, ${d.toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" })}`;
async function post(chat: string, me: string, body: string) {
  await query("insert into messages (conversation_id, sender_id, body) values ($1,$2,$3)", [chat, me, body]);
  await query("update conversations set last_at = now() where id = $1", [chat]);
}

export async function askVisit(form: FormData): Promise<Result> {
  const me = await needMe("/messages");
  const chat = await myChat(String(form.get("chat")), me.id);
  if (!chat) return { error: "This chat is not available." };
  if (await isBlocked(me.id, chat.other)) return { error: "You cannot message this person." };
  const raw = String(form.get("at") ?? ""), place = String(form.get("place") ?? "").trim().slice(0, 160);
  // The form sends a time without a zone. This is a Cebu site, so it is read as Philippine time.
  const at = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw) ? new Date(raw + ":00+08:00") : new Date(NaN);
  if (!(+at > Date.now()) || +at > Date.now() + 120 * 86400_000) return { error: "Please fix the marked fields.", fields: { at: "Choose a time in the next four months" } };
  if (await tooMany(`visit:${me.id}`, 10, 60)) return { error: "Too many visits in an hour. Try again later." };
  await query("update visits set status = 'cancelled' where conversation_id = $1 and status = 'asked'", [chat.id]);
  await query("insert into visits (conversation_id, asker_id, at, place) values ($1,$2,$3,$4)", [chat.id, me.id, at.toISOString(), place]);
  await post(chat.id, me.id, `Can we meet on ${when(at)}?${place ? ` Place: ${place}` : ""}`);
  await notify(chat.other, `${me.name} wants to meet on ${when(at)}`, `/messages/${chat.id}`);
  revalidatePath(`/messages/${chat.id}`);
  return { ok: "Sent" };
}
export async function answerVisit(form: FormData): Promise<Result> {
  const me = await needMe("/messages"), id = String(form.get("id")), to = String(form.get("to"));
  const v = validId(id) ? await one("select * from visits where id = $1", [id]) : null;
  const chat = v && (await myChat(v.conversation_id, me.id));
  if (!v || !chat) return { error: "This visit is not available." };
  const mine = v.asker_id === me.id;
  // Only the person who was asked can accept. Either side can cancel.
  if ((to === "accepted" || to === "declined") && (mine || v.status !== "asked")) return { error: "This was already answered." };
  if (to === "cancelled" && !["asked", "accepted"].includes(v.status)) return { error: "This was already cancelled." };
  if (!["accepted", "declined", "cancelled"].includes(to)) return { error: "Unknown answer." };
  await query("update visits set status = $2 where id = $1", [id, to]);
  const text = { accepted: `See you on ${when(new Date(v.at))}.`, declined: `Sorry, ${when(new Date(v.at))} does not work for me.`, cancelled: `I need to cancel our visit on ${when(new Date(v.at))}.` }[to as "accepted"];
  await post(chat.id, me.id, text);
  await notify(chat.other, `${me.name}: ${text}`, `/messages/${chat.id}`);
  revalidatePath(`/messages/${chat.id}`);
  return { ok: "" };
}
