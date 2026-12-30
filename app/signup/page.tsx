import Link from "next/link";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { signUp } from "@/app/actions/account";
import { ActionForm, Input, Submit, Tick } from "@/components/forms";
import { getMe } from "@/lib/auth";
import { wake } from "@/lib/db";

export const metadata = { title: "Create account" };
export default async function SignUp() {
  if (await getMe()) redirect("/");
  after(wake);
  return (
    <main className="page auth">
      <h1>Create your account</h1>
      <ActionForm action={signUp} className="stack">
        <Input name="name" label="Your name" auto="name" max={60} hint="Shown on your profile" /><Input name="email" label="Email" type="email" mode="email" auto="email" hint="Never shown to anyone" />
        <Input name="password" label="Password" type="password" auto="new-password" hint="At least 10 characters. A short sentence works well." />
        <Tick name="agree" label={<>I will post only real listings and follow the <Link href="/safety">safety rules</Link></>} />
        <Submit className="btn wide">Create account</Submit>
      </ActionForm>
      <p>Already have one? <Link href="/login">Sign in</Link></p>
    </main>
  );
}
