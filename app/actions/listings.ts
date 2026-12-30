"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { needMe, tooMany } from "@/lib/auth";
import { one, query } from "@/lib/db";
import { blur } from "@/lib/geo";
import { kindList, kinds, type Kind } from "@/lib/kinds";
import { validId } from "@/lib/listings";
import { cuisines, includes, jobTypes, services, setups, stayTypes } from "@/lib/options";
import { tellAlerts, tellPriceDrop } from "@/lib/notices";
import { monthlyPay } from "@/lib/pay";
import { addEvent } from "@/lib/people";
import type { Attrs, Result } from "@/lib/types";

const num = (max: number) => z.preprocess((v) => (v === "" || v == null ? null : Number(v)), z.number("Enter a number").int("No decimals, please").min(0).max(max, "That is too high").nullable());
const schema = z.object({
  kind: z.enum(kindList),
  title: z.string().trim().min(4, "Write a title of at least 4 characters").max(80, "Keep this under 80 characters"),
  description: z.string().trim().min(20, "Tell people a little more, at least 20 characters").max(3000, "Keep this under 3,000 characters"),
  area: z.string().trim().min(2, "Say which area this is in").max(80),
  address: z.string().trim().max(160),
  lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180),
  priceMin: num(10_000_000), priceMax: num(10_000_000),
  priceUnit: z.enum(["person", "month", "day", "hour", "once"]).optional(),
});

export async function saveListing(form: FormData): Promise<Result> {
  const me = await needMe("/post");
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const i of parsed.error.issues) fields[String(i.path[0])] ??= i.message;
    return { error: "Please fix the marked fields.", fields };
  }
  const d = parsed.data;
  if (!form.get("lat")) return { error: "Please fix the marked fields.", fields: { lat: "Put the pin on the map" } };
  const info = kinds[d.kind];
  if (d.priceMin == null && info.needsPrice) return { error: "Please fix the marked fields.", fields: { priceMin: d.kind === "work" ? "Say how much the job pays" : "Enter a price" } };
  if (d.priceMax != null && d.priceMax < (d.priceMin ?? 0)) return { error: "Please fix the marked fields.", fields: { priceMax: "This must be higher than the first amount" } };

  const id = String(form.get("id") ?? "");
  const old = id && validId(id) ? await one("select * from listings where id = $1 and owner_id = $2 and status <> 'removed'", [id, me.id]) : null;
  if (id && !old) return { error: "You can only edit your own listings." };
  if (!old) {
    if (await tooMany(`post:${me.id}`, 10, 60)) return { error: "That is a lot of listings in an hour. Take a break and try again later." };
    // New, unverified accounts start small. Scammers usually post many fake rooms at once.
    const c = await one<{ n: number; fresh: boolean }>(`select (select count(*) from listings where owner_id = u.id and status in ('active','paused'))::int as n,
      (u.verified_as is null and u.created_at > now() - interval '7 days') as fresh from users u where u.id = $1`, [me.id]);
    if (c!.fresh && c!.n >= 3) return { error: "New accounts can have 3 listings in their first week. Get verified to post more." };
    if (c!.n >= 100) return { error: "You have reached 100 listings." };
  }

  // Keep only the details that belong to this kind, and only values we know.
  const s = (k: string, max = 80) => String(form.get(k) ?? "").trim().slice(0, max);
  const many = (k: string, from: string[]) => form.getAll(k).map(String).filter((x) => from.includes(x));
  const pick = (k: string, from: string[]) => (from.includes(s(k)) ? s(k) : undefined);
  const small = (k: string) => { const n = Number(s(k)); return s(k) && Number.isInteger(n) && n >= 0 && n <= 50 ? n : undefined; };
  const site = s("website", 200);
  if (site && !/^https?:\/\/[^\s"'<>]+\.[^\s"'<>]+$/i.test(site)) return { error: "Please fix the marked fields.", fields: { website: "Start with https://" } };
  // Boxes that a kind defines for itself in lib/kinds.ts
  const extras = () => Object.fromEntries(info.extras.map((x) => [x.name, x.options ? pick(`x_${x.name}`, x.options) : x.type === "date" ? s(`x_${x.name}`).match(/^\d{4}-\d{2}-\d{2}$/)?.[0] : s(`x_${x.name}`, 120)]).filter(([, v]) => v)) as Record<string, string>;
  const attrs: Attrs = d.kind === "eat"
    ? { cuisines: many("cuisines", cuisines), service: many("service", services), hours: s("hours") || undefined, website: site || undefined }
    : d.kind === "stay"
      ? { stayType: pick("stayType", stayTypes) ?? "Room", who: (pick("who", ["anyone", "women", "men"]) as Attrs["who"]) ?? "anyone", furnished: form.get("furnished") === "on", includes: many("includes", includes), bedrooms: small("bedrooms"), bathrooms: small("bathrooms"), depositMonths: small("depositMonths"), availableFrom: /^\d{4}-\d{2}-\d{2}$/.test(s("availableFrom")) ? s("availableFrom") : undefined }
      : d.kind !== "work" ? { website: site || undefined, extra: extras() } : { company: s("company") || undefined, jobType: pick("jobType", jobTypes) ?? "Full-time", hoursWeek: Number(s("hoursWeek")) > 0 && Number(s("hoursWeek")) <= 84 ? Math.round(Number(s("hoursWeek"))) : undefined, setup: pick("setup", setups) ?? "On site", experience: s("experience", 120) || undefined, website: site || undefined };
  if (d.kind === "eat" && !attrs.cuisines!.length) return { error: "Please fix the marked fields.", fields: { cuisines: "Choose at least one" } };

  const unit = d.priceUnit && info.units.includes(d.priceUnit) ? d.priceUnit : info.units[0];
  const sort = d.priceMin == null ? null : Math.min(2_000_000_000, Math.round(monthlyPay(d.priceMin, unit, attrs.jobType, attrs.hoursWeek)));
  const wanted = form.getAll("photos").map(String).filter(validId).slice(0, 8);
  const own = wanted.length ? new Set((await query<{ id: string }>("select id from photos where user_id = $1 and id = any($2::uuid[])", [me.id, wanted])).map((p) => p.id)) : new Set();
  const photos = wanted.filter((p) => own.has(p));

  const approx = info.hideSpot && form.get("approx") === "on";
  // If the pin did not move, keep the old public spot. A new random one each time would let people average out the real place.
  const keep = old && approx && old.approx && Math.abs(old.lat - d.lat) < 1e-6 && Math.abs(old.lng - d.lng) < 1e-6;
  const pub = !approx ? d : keep ? { lat: old.pub_lat, lng: old.pub_lng } : blur(d);
  const values = [d.title, d.description, d.area, d.address, d.lat, d.lng, pub.lat, pub.lng, approx, d.priceMin, d.priceMax, unit, sort, JSON.stringify(attrs), `{${photos.join(",")}}`];

  let target = id;
  if (old) {
    await query(`update listings set title=$1, description=$2, area=$3, address=$4, lat=$5, lng=$6, pub_lat=$7, pub_lng=$8, approx=$9, price_min=$10, price_max=$11, price_unit=$12, price_sort=$13, attrs=$14, photos=$15, updated_at=now() where id=$16 and kind=$17`, [...values, id, old.kind]);
    // People who saved it hear about a lower price, at most once a day.
    if (old.status === "active" && old.price_unit === unit && d.priceMin != null && old.price_min > d.priceMin && !(await tooMany(`drop:${id}`, 1, 1440))) after(() => tellPriceDrop(id, d.title, old.price_min, d.priceMin!));
  } else {
    const row = await one<{ id: string }>(`insert into listings (title, description, area, address, lat, lng, pub_lat, pub_lng, approx, price_min, price_max, price_unit, price_sort, attrs, photos, owner_id, kind)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) returning id`, [...values, me.id, d.kind]);
    target = row!.id;
    await addEvent(me.id, "listed", d.title);
    // after() runs once the page has been sent, so nobody waits for it.
    after(() => tellAlerts(target, me.id));
  }
  revalidatePath("/my");
  redirect(`/listing/${target}?done=${old ? "saved" : "posted"}`);
}

export async function setListingStatus(form: FormData): Promise<Result> {
  const me = await needMe("/my");
  const id = String(form.get("id")), to = String(form.get("to"));
  if (!validId(id)) return { error: "That listing no longer exists." };
  if (to === "delete") {
    const gone = await one<{ title: string }>("delete from listings where id = $1 and owner_id = $2 and status <> 'removed' returning title", [id, me.id]);
    revalidatePath("/my");
    return gone ? { ok: `Deleted "${gone.title}"` } : { error: "That listing cannot be deleted." };
  }
  if (!["active", "paused", "closed"].includes(to)) return { error: "Unknown change." };
  // A listing our team removed cannot be switched back on by its owner.
  const row = await one<{ title: string; kind: Kind }>("update listings set status = $3, updated_at = now() where id = $1 and owner_id = $2 and status <> 'removed' returning title, kind", [id, me.id, to]);
  revalidatePath("/my");
  return row ? { ok: { active: "Showing on the map again", paused: "Hidden from the map", closed: `Marked as ${kinds[row.kind].done.toLowerCase()}` }[to as "active"] } : { error: "That listing cannot be changed." };
}
