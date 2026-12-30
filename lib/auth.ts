import "server-only";
import { randomBytes, scrypt, timingSafeEqual, createHash } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { one, query } from "./db";
import { emptyPrefs, type Me } from "./types";

const COOKIE = "dapit_session";
const DAYS = 30;

/* Passwords: only a one-way "hash" is stored, so even someone who steals the database cannot read them. */
const derive = (password: string, salt: Buffer) =>
  new Promise<Buffer>((ok, fail) => scrypt(password.normalize("NFKC"), salt, 64, { N: 32768, r: 8, p: 1, maxmem: 128 * 1024 * 1024 }, (e, k) => (e ? fail(e) : ok(k))));

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `scrypt:${salt.toString("base64")}:${(await derive(password, salt)).toString("base64")}`;
}
const decoy = `scrypt:${randomBytes(16).toString("base64")}:${randomBytes(64).toString("base64")}`; // fits no password
export async function checkPassword(password: string, stored: string | null | undefined) {
  // With no such account, a decoy is checked anyway. Otherwise the faster answer would reveal which emails exist.
  const [, salt, key] = (stored ?? decoy).split(":");
  const good = Buffer.from(key, "base64");
  const same = timingSafeEqual(good, await derive(password, Buffer.from(salt, "base64")));
  return same && !!stored;
}

/* Sessions: the browser keeps a random token in a cookie, the database keeps only its fingerprint. */
export const fingerprint = (token: string) => createHash("sha256").update(token).digest("hex");

async function ticket() {
  const token = randomBytes(32).toString("base64url");
  const device = ((await headers()).get("user-agent") ?? "").slice(0, 200);
  const expires = new Date(Date.now() + DAYS * 86400_000);
  if (Math.random() < 0.02) await query("delete from sessions where expires_at < now()"); // tidying up now and then is enough
  const give = async () => (await cookies()).set(COOKIE, token, {
    httpOnly: true, // page scripts cannot read it
    sameSite: "lax", // other websites cannot use it to act as you
    secure: process.env.NODE_ENV === "production",
    path: "/", expires,
  });
  return { hash: fingerprint(token), device, expires: expires.toISOString(), give };
}
export async function startSession(userId: string) {
  const t = await ticket();
  await query("insert into sessions (token_hash, user_id, device, expires_at) values ($1,$2,$3,$4)", [t.hash, userId, t.device, t.expires]);
  await t.give();
}
/** A new account, the first line of its history and its session, all in one trip to the database. */
export async function createAccount(name: string, email: string, username: string, passwordHash: string) {
  const t = await ticket();
  const u = await one<{ id: string }>(`with u as (insert into users (name, email, username, password_hash) values ($1,$2,$3,$4) returning id),
    e as (insert into events (user_id, type, detail) select id, 'joined', '' from u),
    s as (insert into sessions (token_hash, user_id, device, expires_at) select $5, id, $6, $7::timestamptz from u)
    select id from u`, [name, email, username, passwordHash, t.hash, t.device, t.expires]);
  await t.give();
  return u!.id;
}
export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await query("delete from sessions where token_hash = $1", [fingerprint(token)]);
  jar.delete(COOKIE);
}
export async function sessionKey() {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? fingerprint(token) : null;
}

/* Who is asking? cache() means one page view asks the database only once. */
export const getMe = cache(async (): Promise<Me | null> => {
  const key = await sessionKey();
  if (!key) return null;
  const u = await one(
    `select u.id, u.username, u.name, u.email, u.role, u.avatar, u.verified_as, u.prefs, u.email_ok
     from sessions s join users u on u.id = s.user_id
     where s.token_hash = $1 and s.expires_at > now() and u.status = 'active'`, [key]);
  if (!u) return null;
  return { id: u.id, username: u.username, name: u.name, email: u.email, role: u.role, avatar: u.avatar, verified: !!u.verified_as, emailOk: u.email_ok, prefs: { ...emptyPrefs, ...u.prefs } };
});
export async function needMe(back = "/") {
  return (await getMe()) ?? redirect(`/login?next=${encodeURIComponent(back)}`);
}

/* Slows down guessing and spam: at most `max` tries per `minutes`. */
export async function tooMany(key: string, max: number, minutes: number) {
  if (Math.random() < 0.02) await query("delete from rate_hits where at < now() - interval '1 day'");
  // Counts the earlier tries and writes down this one, in one trip.
  const row = await one<{ n: number }>(`with h as (select count(*)::int as n from rate_hits where key = $1::text and at > now() - make_interval(mins => $2::int)),
    put as (insert into rate_hits (key) select $1::text from h where h.n < $3::int)
    select n from h`, [key, minutes, max]);
  return (row?.n ?? 0) >= max;
}
export async function visitorIp() {
  return (await headers()).get("x-forwarded-for")?.split(",")[0].trim() || "local";
}

// Only allow going "back" to our own pages, never to another website.
export const safeNext = (s: unknown) => (typeof s === "string" && /^\/(?![/\\])/.test(s) ? s : "/");
