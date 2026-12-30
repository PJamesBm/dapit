"use server";
import { kinds, type Kind } from "@/lib/kinds";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { needMe, tooMany } from "@/lib/auth";
import { one, query } from "@/lib/db";
import { haveTalked, isBlocked, validId } from "@/lib/listings";
import { reportReasons } from "@/lib/options";
import { notify } from "@/lib/notices";
import { addEvent } from "@/lib/people";
import type { Result } from "@/lib/types";

const isDuplicate = (e: unknown) => (e as { code?: string })?.code === "23505";

export async function toggleSave(listingId: string): Promise<{ saved: boolean }> {
  const me = await needMe("/saved");
  if (!validId(listingId)) return { saved: false };
  const gone = await one("delete from saves where user_id = $1 and listing_id = $2 returning 1 as x", [me.id, listingId]);
  if (gone) return { saved: false };
  const row = await one("insert into saves (user_id, listing_id) select $1::uuid, id from listings where id = $2 returning 1 as x", [me.id, listingId]);
  return { saved: !!row };
}

// Places from the atlas are only a list. The first time someone saves or reviews one, it gets a page of its own on Dapit.
async function pageFor(spotId: string): Promise<string | null> {
  const ref = `atlas:${String(spotId).slice(0, 20)}`, have = await one<{ id: string }>("select id from listings where source_ref = $1", [ref]);
  if (have) return have.id;
  const { spotById } = await import("@/lib/atlas"), s = spotById(String(spotId));
  if (!s) return null;
  const row = await one<{ id: string }>(`insert into listings (kind, title, area, address, lat, lng, pub_lat, pub_lng, price_unit, attrs, source, source_ref) values ($1,$2,$3,$4,$5,$6,$5,$6,$7,$8,'atlas',$9) on conflict (source_ref) do update set updated_at = listings.updated_at returning id`,
    [s.kind, s.name.slice(0, 80), s.town || "Cebu", s.address, s.lat, s.lng, kinds[s.kind].units[0], JSON.stringify({ website: s.web || undefined, extra: { type: s.type, ...(s.phone && { phone: s.phone }) } }), ref]);
  return row!.id;
}
export async function saveSpot(spotId: string): Promise<{ saved: boolean; listing: string }> {
  await needMe();
  const id = await pageFor(spotId);
  if (!id) throw new Error("This place is not on the list anymore.");
  return { ...(await toggleSave(id)), listing: id };
}
export async function openSpot(form: FormData): Promise<Result> {
  await needMe("/?spot=" + encodeURIComponent(String(form.get("spot"))));
  const id = await pageFor(String(form.get("spot")));
  if (!id) return { error: "This place is not on the list anymore." };
  redirect(`/listing/${id}#reviews`);
}

export async function startChat(form: FormData): Promise<Result> {
  const listingId = String(form.get("listing") ?? ""), personId = String(form.get("person") ?? "");
  const me = await needMe(validId(listingId) ? `/listing/${listingId}` : "/messages");
  let other = personId, listing: string | null = null;
  if (validId(listingId)) {
    const l = await one("select owner_id from listings where id = $1 and status <> 'removed'", [listingId]);
    if (!l?.owner_id) return { error: "Nobody manages this listing yet, so there is no one to message." };
    other = l.owner_id; listing = listingId;
  }
  if (!validId(other) || other === me.id) return { error: "You cannot message yourself." };
  if (!(await one("select 1 from users where id = $1 and status = 'active'", [other]))) return { error: "This account is no longer active." };
  if (await isBlocked(me.id, other)) return { error: "You cannot message this person." };
  const old = await one<{ id: string }>(`select id from conversations where listing_id is not distinct from $3::uuid
    and ((starter_id = $1 and other_id = $2) or (starter_id = $2 and other_id = $1)) limit 1`, [me.id, other, listing]);
  if (old) redirect(`/messages/${old.id}`);
  if (await tooMany(`chat:${me.id}`, 20, 60)) return { error: "You started many chats in the last hour. Try again later." };
  const c = await one<{ id: string }>("insert into conversations (listing_id, starter_id, other_id) values ($1,$2,$3) returning id", [listing, me.id, other]);
  redirect(`/messages/${c!.id}`);
}

export async function setBlock(form: FormData): Promise<Result> {
  const me = await needMe("/settings/account");
  const id = String(form.get("person"));
  if (!validId(id) || id === me.id) return { error: "That does not work." };
  if (form.get("to") === "off") await query("delete from blocks where blocker_id = $1 and blocked_id = $2", [me.id, id]);
  else await query("insert into blocks (blocker_id, blocked_id) select $1::uuid, id from users where id = $2 on conflict do nothing", [me.id, id]);
  revalidatePath("/", "layout");
  return { ok: form.get("to") === "off" ? "Unblocked" : "Blocked. They can no longer message you." };
}

export async function saveReview(form: FormData): Promise<Result> {
  const me = await needMe("/");
  const listing = String(form.get("listing") ?? ""), person = String(form.get("person") ?? "");
  const rating = Number(form.get("rating")), body = String(form.get("body") ?? "").trim();
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { error: "Please fix the marked fields.", fields: { rating: "Choose 1 to 5 stars" } };
  if (body.length < 10 || body.length > 1000) return { error: "Please fix the marked fields.", fields: { body: "Write 10 to 1,000 characters" } };
  if (await tooMany(`review:${me.id}`, 15, 60)) return { error: "That is a lot of reviews in an hour. Try again later." };

  if (validId(listing)) {
    const l = await one("select owner_id, kind from listings where id = $1 and status in ('active','closed')", [listing]);
    if (!l) return { error: "That listing no longer exists." };
    if (l.owner_id === me.id) return { error: "You cannot review your own listing." };
    if (!kinds[l.kind as Kind]?.openReviews && !(await haveTalked(me.id, l.owner_id))) return { error: "You can review this after you and the owner have messaged each other." };
    await query(`insert into reviews (author_id, listing_id, rating, body) values ($1,$2,$3,$4)
      on conflict (author_id, listing_id) do update set rating = $3, body = $4, created_at = now()`, [me.id, listing, rating, body]);
    await query(`update listings set (rating_avg, rating_count) = (select avg(rating)::float8, count(*)::int from reviews where listing_id = $1) where id = $1`, [listing]);
    if (l.owner_id) await notify(l.owner_id, `${me.name} left a ${rating}-star review`, `/listing/${listing}`);
    revalidatePath(`/listing/${listing}`);
    return { ok: "Review posted" };
  }
  if (!validId(person) || person === me.id) return { error: "You cannot review yourself." };
  if (!(await haveTalked(me.id, person))) return { error: "You can review someone after you have messaged each other." };
  await query(`insert into reviews (author_id, subject_id, rating, body) values ($1,$2,$3,$4)
    on conflict (author_id, subject_id) do update set rating = $3, body = $4, created_at = now()`, [me.id, person, rating, body]);
  const who = await one("select username from users where id = $1", [person]);
  await notify(person, `${me.name} left you a ${rating}-star review`, `/u/${who!.username}`);
  revalidatePath("/u/[username]", "page");
  return { ok: "Review posted" };
}
export async function deleteReview(form: FormData): Promise<Result> {
  const me = await needMe("/");
  const id = String(form.get("id"));
  if (!validId(id)) return { error: "That review no longer exists." };
  const r = await one("delete from reviews where id = $1 and author_id = $2 returning listing_id", [id, me.id]);
  if (r?.listing_id) await query(`update listings set (rating_avg, rating_count) = (select avg(rating)::float8, count(*)::int from reviews where listing_id = $1) where id = $1`, [r.listing_id]);
  revalidatePath("/", "layout");
  return { ok: "Review deleted" };
}

export async function sendReport(form: FormData): Promise<Result> {
  const me = await needMe("/");
  const listing = String(form.get("listing") ?? ""), person = String(form.get("person") ?? ""), note = String(form.get("note") ?? "");
  const reason = String(form.get("reason")), details = String(form.get("details") ?? "").trim().slice(0, 1500);
  if (!reportReasons.includes(reason)) return { error: "Please fix the marked fields.", fields: { reason: "Choose a reason" } };
  if (await tooMany(`report:${me.id}`, 10, 60)) return { error: "You sent many reports in the last hour. Try again later." };
  try {
    if (validId(listing)) {
      const row = await one("insert into reports (reporter_id, listing_id, reason, details) select $1::uuid, id, $3::text, $4::text from listings where id = $2 and owner_id is distinct from $1::uuid returning id", [me.id, listing, reason, details]);
      if (!row) return { error: "You cannot report your own listing." };
    } else if (validId(note)) {
      const row = await one("insert into reports (reporter_id, note_id, reason, details) select $1::uuid, id, $3::text, $4::text from notes where id = $2 and author_id <> $1::uuid returning id", [me.id, note, reason, details]);
      if (!row) return { error: "You cannot report your own note. Remove it instead." };
    } else if (validId(person) && person !== me.id) await query("insert into reports (reporter_id, subject_id, reason, details) values ($1,$2,$3,$4)", [me.id, person, reason, details]);
    else return { error: "Nothing to report." };
  } catch (e) { if (isDuplicate(e)) return { error: "You already reported this. Our team is looking at it." }; throw e; }
  return { ok: "Report sent. A person on our team will read it." };
}

/* ---- For the admin page ---- */
async function needAdmin() {
  const me = await needMe("/admin");
  if (me.role !== "admin") redirect("/");
  return me;
}
export async function resolveReport(form: FormData): Promise<Result> {
  const me = await needAdmin();
  const id = String(form.get("id")), action = String(form.get("do"));
  if (!validId(id) || !["dismiss", "remove", "suspend"].includes(action)) return { error: "Unknown action." };
  const r = await one("select r.*, l.owner_id, l.title, n.author_id from reports r left join listings l on l.id = r.listing_id left join notes n on n.id = r.note_id where r.id = $1 and r.status = 'open'", [id]);
  if (!r) return { error: "This report was already handled." };
  const person = r.subject_id ?? r.owner_id ?? r.author_id;
  if (action === "suspend" && person === me.id) return { error: "You cannot suspend yourself." };
  if (action === "remove" && !r.listing_id && !r.note_id) return { error: "This report is about a person." };
  await query("update reports set status = $2, resolved_at = now(), resolved_by = $3 where id = $1", [id, action === "dismiss" ? "dismissed" : "upheld", me.id]);
  if (action === "remove" && r.note_id) {
    await query("update notes set status = 'removed' where id = $1", [r.note_id]);
    await query("update reports set status = 'dismissed', resolved_at = now(), resolved_by = $2 where note_id = $1 and status = 'open'", [r.note_id, me.id]);
  } else if (action === "remove") {
    await query("update listings set status = 'removed' where id = $1", [r.listing_id]);
    // Others who reported the same listing were right too, but it counts once against the owner.
    await query("update reports set status = 'dismissed', resolved_at = now(), resolved_by = $2 where listing_id = $1 and status = 'open'", [r.listing_id, me.id]);
    if (r.owner_id) await addEvent(r.owner_id, "listing_removed", r.title);
  }
  if (action === "suspend" && person) {
    await query("update users set status = 'suspended' where id = $1 and role <> 'admin'", [person]);
    await query("delete from sessions where user_id = $1", [person]);
    await query("update reports set status = 'dismissed', resolved_at = now(), resolved_by = $2 where subject_id = $1 and status = 'open'", [person, me.id]);
  }
  revalidatePath("/admin");
  return { ok: { dismiss: "Report dismissed", remove: "Removed", suspend: "Account suspended" }[action as "dismiss"] };
}
export async function restoreUser(form: FormData): Promise<Result> {
  await needAdmin();
  const id = String(form.get("id"));
  if (validId(id)) await query("update users set status = 'active' where id = $1 and status = 'suspended'", [id]);
  revalidatePath("/admin");
  return { ok: "Account restored" };
}
export async function resolveVerification(form: FormData): Promise<Result> {
  const me = await needAdmin();
  const id = String(form.get("id")), yes = form.get("do") === "approve";
  if (!validId(id)) return { error: "Unknown request." };
  const v = await one("update verifications set status = $2, resolved_at = now(), resolved_by = $3 where id = $1 and status = 'open' returning user_id, kind", [id, yes ? "approved" : "declined", me.id]);
  if (!v) return { error: "This request was already handled." };
  if (yes) { await query("update users set verified_as = $2 where id = $1", [v.user_id, v.kind]); await addEvent(v.user_id, "verified", v.kind); }
  await notify(v.user_id, yes ? "You are now verified" : "We could not confirm your verification. You can try again.", "/settings/verify");
  revalidatePath("/admin");
  return { ok: yes ? "Approved" : "Declined" };
}
