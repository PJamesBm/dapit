import "server-only";
import { randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { fingerprint } from "./auth";
import { query, usesLocalDb } from "./db";
import { site } from "./site";

// Emails go out through Resend. Without a key: on your PC the email is printed in the terminal, online it is off.
export const canMail = usesLocalDb || !!(process.env.RESEND_API_KEY && process.env.MAIL_FROM);

async function send(to: string, subject: string, text: string) {
  if (!process.env.RESEND_API_KEY) {
    if (usesLocalDb) console.log(`\n--- Email to ${to} ---\n${subject}\n\n${text}\n---\n`);
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST", signal: AbortSignal.timeout(10_000),
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.MAIL_FROM, to, subject, text }),
  });
  if (!res.ok) throw new Error(`Resend answered ${res.status}: ${await res.text()}`);
}

// The address of this site. Online it must come from settings, never from the visitor's request:
// otherwise a trick request could make us email a reset link that points to someone else's website.
async function home() {
  const set = process.env.SITE_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
  if (set) return set.replace(/\/$/, "");
  if (usesLocalDb) return `http://${(await headers()).get("host") ?? "localhost:3000"}`;
  throw new Error("SITE_URL is not set");
}

export async function sendLink(kind: "reset" | "confirm", userId: string, email: string) {
  const token = randomBytes(32).toString("base64url"), hours = kind === "reset" ? 1 : 48;
  await query("delete from email_tokens where expires_at < now() or (user_id = $1 and kind = $2)", [userId, kind]);
  await query("insert into email_tokens (token_hash, user_id, kind, email, expires_at) values ($1,$2,$3,$4, now() + make_interval(hours => $5::int))", [fingerprint(token), userId, kind, email, hours]);
  const link = `${await home()}/${kind}?token=${token}`;
  if (kind === "reset") await send(email, `Set a new ${site.name} password`, `Open this link to choose a new password:\n${link}\n\nIt works once, for one hour. If you did not ask for this, ignore it. Your password has not changed.`);
  else await send(email, `Confirm your email for ${site.name}`, `Open this link to confirm this is your email:\n${link}\n\nIf you did not create an account, ignore this message.`);
}
