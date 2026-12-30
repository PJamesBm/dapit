import Link from "next/link";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { signIn } from "@/app/actions/account";
import { ActionForm, Input, Submit } from "@/components/forms";
import { getMe, safeNext } from "@/lib/auth";
import { practice, wake } from "@/lib/db";
import { samplePassword } from "@/lib/samples";

export const metadata = { title: "Sign in" };
export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  if (await getMe()) redirect(next);
  after(wake);
  const demo = [["ana", "Ana, a student with saved places"], ["maria", "Maria, a landlady"], ["tala", "Tala, an employer"], ["admin", "Admin, who handles reports"]];
  return (
    <main className="page auth">
      <h1>Sign in</h1>
      <ActionForm action={signIn} className="stack"><input type="hidden" name="next" value={next} /><Input name="email" label="Email" type="email" mode="email" auto="email" /><Input name="password" label="Password" type="password" auto="current-password" /><Submit className="btn wide">Sign in</Submit></ActionForm>
      <p><Link href="/forgot">Forgot your password?</Link></p>
      <p>New here? <Link href="/signup">Create an account</Link></p>
      {practice && (
        <section className="demo"><h2>Try it as someone else</h2><p className="quiet">You are in practice mode. These people are made up. Their password is <code>{samplePassword}</code>.</p>
          {demo.map(([u, t]) => <ActionForm key={u} action={signIn}><input type="hidden" name="email" value={`${u}@example.com`} /><input type="hidden" name="password" value={samplePassword} /><input type="hidden" name="next" value={next} /><Submit className="btn ghost wide">{t}</Submit></ActionForm>)}
        </section>
      )}
    </main>
  );
}
