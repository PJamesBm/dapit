"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { checkPassword, endSession, hashPassword, needMe, safeNext, sessionKey, startSession, tooMany, visitorIp } from "@/lib/auth";
import { one, query, transaction, usesLocalDb } from "@/lib/db";
import { validId } from "@/lib/listings";
import { canMail, sendLink } from "@/lib/mail";
import { addEvent } from "@/lib/people";
import { cuisines, jobTypes } from "@/lib/options";
import type { Result } from "@/lib/types";

// "use server" means: these functions run on the server, and the browser can only ask for them.
// So every one of them must check who is asking and check every value again.

const text = (max: number) => z.string().trim().max(max, `Keep this under ${max} characters`);
const newPassword = z.string().min(10, "Use at least 10 characters").max(200, "That is too long")
  .refine((p) => !/^(.)\1+$|^(password|1234567890|qwertyuiop)/i.test(p), "That password is too easy to guess");
const username = z.string().trim().toLowerCase().regex(/^[a-z0-9_.]{3,24}$/, "Use 3 to 24 letters, numbers, dots or underscores")
  .refine((u) => !/^(admin|support|help|dapit|moderator|staff|deleted)/.test(u), "That username is reserved");

function problems(e: z.ZodError): Result {
  const fields: Record<string, string> = {};
  for (const i of e.issues) fields[String(i.path[0])] ??= i.message;
  return { error: "Please fix the marked fields.", fields };
}
const isDuplicate = (e: unknown) => (e as { code?: string })?.code === "23505";

export async function signUp(form: FormData): Promise<Result> {
  const data = z.object({
    name: text(60).min(2, "Enter your name"), email: z.string().trim().toLowerCase().max(200).pipe(z.email("Enter a real email address")), password: newPassword,
  }).safeParse(Object.fromEntries(form));
  if (!data.success) return problems(data.error);
  if (form.get("agree") !== "on") return { error: "Please fix the marked fields.", fields: { agree: "Tick this to continue" } };
  if (await tooMany(`signup:${await visitorIp()}`, 5, 60)) return { error: "Too many new accounts from this connection. Try again in an hour." };

  const { name, email, password } = data.data;
  if (await one("select 1 from users where email = $1", [email])) return { error: "Please fix the marked fields.", fields: { email: "This email already has an account. Sign in instead." } };
  const base = name.normalize("NFD").toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 16) || "user";
  const hash = await hashPassword(password);
  let id = "";
  for (let i = 0; i < 6 && !id; i++) {
    const handle = i || base.length < 3 || !username.safeParse(base).success ? `${base.replace(/^(admin|support|help|dapit|moderator|staff|deleted)/, "user")}${Math.floor(1000 + Math.random() * 9000)}` : base;
    try {
      const u = await one<{ id: string }>("insert into users (name, email, username, password_hash) values ($1,$2,$3,$4) returning id", [name, email, handle, hash]);
      id = u!.id;
    } catch (e) { if (!isDuplicate(e)) throw e; }
  }
  if (!id) return { error: "Could not create the account. Please try again." };
  // On your own PC, the first account becomes the admin. Online you do that yourself with "npm run make-admin".
  if (usesLocalDb) await query("update users set role = 'admin' where id = $1 and (select count(*) from users) = 1", [id]);
  await addEvent(id, "joined");
  if (canMail) after(() => sendLink("confirm", id, email).catch((e) => console.error("Email failed:", e.message)));
  await startSession(id);
  redirect("/settings?welcome=1");
}

export async function signIn(form: FormData): Promise<Result> {
  const email = String(form.get("email") ?? "").trim().toLowerCase(), password = String(form.get("password") ?? "");
  if (!email || !password || password.length > 200) return { error: "Enter your email and password." };
  if ((await tooMany(`login:${await visitorIp()}`, 30, 15)) || (await tooMany(`login:${email}`, 8, 15))) return { error: "Too many tries. Wait 15 minutes and try again." };
  const u = await one("select id, password_hash, status from users where email = $1", [email]);
  if (!(await checkPassword(password, u?.password_hash))) return { error: "That email and password do not match." };
  if (u!.status !== "active") return { error: "This account is suspended because of confirmed reports." };
  await startSession(u!.id);
  redirect(safeNext(form.get("next")));
}

export async function signOut(): Promise<Result> {
  await endSession();
  redirect("/");
}

export async function saveProfile(form: FormData): Promise<Result> {
  const me = await needMe("/settings");
  const data = z.object({
    name: text(60).min(2, "Enter your name"), username, headline: text(80), bio: text(600), city: text(60), hometown: text(60), school: text(80), workplace: text(80),
    avatar: z.string(), cover: z.string(),
  }).safeParse(Object.fromEntries(form));
  if (!data.success) {
    // The admin's own reserved name may stay as it is.
    const only = data.error.issues.every((i) => i.path[0] === "username") && form.get("username") === me.username;
    if (!only) return problems(data.error);
  }
  const d = Object.fromEntries([...form].map(([k, v]) => [k, String(v).trim()]));
  const handle = data.success ? data.data.username : me.username;
  const photo = async (id: string) => (validId(id) && (await one("select 1 from photos where id = $1 and user_id = $2", [id, me.id])) ? id : null);
  try {
    await query(`update users set name=$2, username=$3, headline=$4, bio=$5, city=$6, hometown=$7, school=$8, workplace=$9, avatar=$10, cover=$11 where id=$1`,
      [me.id, d.name, handle, d.headline, d.bio, d.city, d.hometown, d.school, d.workplace, await photo(d.avatar), await photo(d.cover)]);
  } catch (e) {
    if (isDuplicate(e)) return { error: "Please fix the marked fields.", fields: { username: "Someone already uses this username" } };
    throw e;
  }
  // Name changes are public, because scammers often change names after a bad deal.
  if (d.name !== me.name) await addEvent(me.id, "renamed", me.name);
  revalidatePath("/", "layout");
  return { ok: "Profile saved" };
}

const money = z.preprocess((v) => (v === "" || v == null ? null : Number(v)), z.number().int().min(0).max(10_000_000).nullable());
export async function savePrefs(form: FormData): Promise<Result> {
  const me = await needMe("/settings/personal");
  const data = z.object({ mealBudget: money, rentBudget: money, minSalary: money, maxKm: z.coerce.number().min(0.5).max(20) }).safeParse(Object.fromEntries(form));
  if (!data.success) return problems(data.error);
  const pick = (name: string, from: string[]) => form.getAll(name).map(String).filter((x) => from.includes(x));
  await query("update users set prefs = $2 where id = $1", [me.id, JSON.stringify({ ...data.data, cuisines: pick("cuisines", cuisines), jobTypes: pick("jobTypes", jobTypes) })]);
  return { ok: "Saved. The map now ranks results for you." };
}

export async function addPlace(form: FormData): Promise<Result> {
  const me = await needMe("/settings/personal");
  const data = z.object({
    kind: z.enum(["home", "school", "work", "other"]), label: text(30),
    lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180),
  }).safeParse(Object.fromEntries(form));
  if (!data.success) return problems(data.error);
  const [{ n }] = await query<{ n: number }>("select count(*)::int n from places where user_id = $1", [me.id]);
  if (n >= 10) return { error: "You can save up to 10 places. Remove one first." };
  const { kind, lat, lng } = data.data;
  const label = data.data.label || { home: "Home", school: "School", work: "Work", other: "My place" }[kind];
  await query("insert into places (user_id, kind, label, lat, lng) values ($1,$2,$3,$4,$5)", [me.id, kind, label, lat, lng]);
  revalidatePath("/settings/personal");
  return { ok: `${label} saved` };
}
export async function removePlace(form: FormData): Promise<Result> {
  const me = await needMe("/settings/personal");
  const id = String(form.get("id"));
  if (validId(id)) await query("delete from places where id = $1 and user_id = $2", [id, me.id]);
  revalidatePath("/settings/personal");
  return { ok: "Place removed" };
}

export async function changePassword(form: FormData): Promise<Result> {
  const me = await needMe("/settings/account");
  if (await tooMany(`password:${me.id}`, 8, 15)) return { error: "Too many tries. Wait 15 minutes and try again." };
  const next = newPassword.safeParse(form.get("next"));
  if (!next.success) return { error: "Please fix the marked fields.", fields: { next: next.error.issues[0].message } };
  const u = await one("select password_hash from users where id = $1", [me.id]);
  if (!(await checkPassword(String(form.get("current") ?? "").slice(0, 200), u?.password_hash))) return { error: "Please fix the marked fields.", fields: { current: "That is not your current password" } };
  await query("update users set password_hash = $2 where id = $1", [me.id, await hashPassword(next.data)]);
  await query("delete from sessions where user_id = $1 and token_hash <> $2", [me.id, await sessionKey()]);
  revalidatePath("/settings/account");
  return { ok: "Password changed. Other devices were signed out." };
}
export async function changeEmail(form: FormData): Promise<Result> {
  const me = await needMe("/settings/account");
  if (await tooMany(`password:${me.id}`, 8, 15)) return { error: "Too many tries. Wait 15 minutes and try again." };
  const email = z.string().trim().toLowerCase().max(200).pipe(z.email()).safeParse(form.get("email"));
  if (!email.success) return { error: "Please fix the marked fields.", fields: { email: "Enter a real email address" } };
  const u = await one("select password_hash from users where id = $1", [me.id]);
  if (!(await checkPassword(String(form.get("password") ?? "").slice(0, 200), u?.password_hash))) return { error: "Please fix the marked fields.", fields: { password: "That is not your password" } };
  try { await query("update users set email = $2, email_ok = false where id = $1", [me.id, email.data]); }
  catch (e) { if (isDuplicate(e)) return { error: "Please fix the marked fields.", fields: { email: "Another account uses this email" } }; throw e; }
  revalidatePath("/settings/account");
  return { ok: "Email changed" };
}
export async function signOutElsewhere(): Promise<Result> {
  const me = await needMe("/settings/account");
  await query("delete from sessions where user_id = $1 and token_hash <> $2", [me.id, await sessionKey()]);
  revalidatePath("/settings/account");
  return { ok: "Signed out on every other device" };
}

export async function deleteAccount(form: FormData): Promise<Result> {
  const me = await needMe("/settings/account");
  if (await tooMany(`password:${me.id}`, 8, 15)) return { error: "Too many tries. Wait 15 minutes and try again." };
  const u = await one("select password_hash from users where id = $1", [me.id]);
  if (!(await checkPassword(String(form.get("password") ?? "").slice(0, 200), u?.password_hash))) return { error: "Please fix the marked fields.", fields: { password: "That is not your password" } };
  // Personal details are erased. Sent messages stay, without the name, so the other person keeps proof of what was agreed.
  await transaction(async (q) => {
    for (const t of ["sessions", "places", "saves", "events", "verifications", "alerts", "notices", "email_tokens"]) await q(`delete from ${t} where user_id = $1`, [me.id]);
    await q("delete from listings where owner_id = $1", [me.id]);
    await q("delete from notes where author_id = $1", [me.id]);
    await q("delete from photos where user_id = $1", [me.id]);
    await q(`update users set name='Deleted account', username='deleted-' || left(id::text, 8), email=null, password_hash=null, status='deleted', role='user',
      avatar=null, cover=null, headline='', bio='', city='', hometown='', school='', workplace='', prefs='{}', verified_as=null where id=$1`, [me.id]);
  });
  await endSession();
  redirect("/");
}

export async function askVerification(form: FormData): Promise<Result> {
  const me = await needMe("/settings/verify");
  const kinds = ["Property owner", "Business owner", "Employer", "Student", "Resident"];
  const kind = String(form.get("kind")), details = String(form.get("details") ?? "").trim();
  if (!kinds.includes(kind)) return { error: "Choose what you want verified." };
  if (details.length < 30 || details.length > 1000) return { error: "Please fix the marked fields.", fields: { details: "Write 30 to 1,000 characters so we can check it" } };
  try { await query("insert into verifications (user_id, kind, details) values ($1,$2,$3)", [me.id, kind, details]); }
  catch (e) { if (isDuplicate(e)) return { error: "You already have a request waiting." }; throw e; }
  revalidatePath("/settings/verify");
  return { ok: "Request sent" };
}
