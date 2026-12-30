"use server";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { fingerprint, hashPassword, needMe, startSession, tooMany, visitorIp } from "@/lib/auth";
import { one, query } from "@/lib/db";
import { canMail, sendLink } from "@/lib/mail";
import type { Result } from "@/lib/types";

export async function forgot(form: FormData): Promise<Result> {
  if (!canMail) return { error: "Email is not set up on this site yet." };
  const email = String(form.get("email") ?? "").trim().toLowerCase().slice(0, 200);
  if (!email.includes("@")) return { error: "Please fix the marked fields.", fields: { email: "Enter your email address" } };
  if ((await tooMany(`forgot:${await visitorIp()}`, 10, 60)) || (await tooMany(`forgot:${email}`, 3, 60))) return { error: "Too many requests. Try again in an hour." };
  const u = await one("select id from users where email = $1 and status = 'active'", [email]);
  // Sent after the answer, and the answer is always the same, so nobody can use this to find out who has an account.
  if (u) after(() => sendLink("reset", u.id, email).catch((e) => console.error("Email failed:", e.message)));
  return { ok: "If that email has an account, a link is on its way. It works for one hour." };
}

export async function resetPassword(form: FormData): Promise<Result> {
  if (await tooMany(`reset:${await visitorIp()}`, 15, 60)) return { error: "Too many tries. Wait an hour." };
  const password = String(form.get("password") ?? "");
  if (password.length < 10 || password.length > 200) return { error: "Please fix the marked fields.", fields: { password: "Use at least 10 characters" } };
  // "delete ... returning" uses the link up in the same step, so it can never work twice.
  const t = await one("delete from email_tokens where token_hash = $1 and kind = 'reset' and expires_at > now() returning user_id, email", [fingerprint(String(form.get("token") ?? ""))]);
  const u = t && (await one("update users set password_hash = $2, email_ok = true where id = $1 and email = $3 and status = 'active' returning id", [t.user_id, await hashPassword(password), t.email]));
  if (!u) return { error: "This link is too old or was already used. Ask for a new one." };
  await query("delete from sessions where user_id = $1", [u.id]);
  await startSession(u.id);
  redirect("/");
}

export async function askConfirm(): Promise<Result> {
  const me = await needMe("/settings/account");
  if (!canMail) return { error: "Email is not set up on this site yet." };
  if (await tooMany(`confirm:${me.id}`, 4, 60)) return { error: "We already sent a few. Check your inbox and spam folder." };
  try { await sendLink("confirm", me.id, me.email); } catch (e) { console.error(e); return { error: "The email could not be sent. Try again later." }; }
  return { ok: `Sent to ${me.email}` };
}
export async function confirmEmail(form: FormData): Promise<Result> {
  const t = await one("delete from email_tokens where token_hash = $1 and kind = 'confirm' and expires_at > now() returning user_id, email", [fingerprint(String(form.get("token") ?? ""))]);
  const u = t && (await one("update users set email_ok = true where id = $1 and email = $2 returning id", [t.user_id, t.email]));
  return u ? { ok: "Your email is confirmed." } : { error: "This link is too old or was already used. You can ask for a new one in Settings, Account." };
}
