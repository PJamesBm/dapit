import Link from "next/link";
import { forgot } from "@/app/actions/email";
import { ActionForm, Input, Submit } from "@/components/forms";
import { usesLocalDb } from "@/lib/db";
import { canMail } from "@/lib/mail";

export const metadata = { title: "Forgot password" };
export default function Forgot() {
  return (
    <main className="page auth">
      <h1>Forgot your password?</h1>
      {canMail ? <><p>We will email you a link to choose a new one.</p>
        <ActionForm action={forgot} className="stack"><Input name="email" label="Email" type="email" mode="email" auto="email" /><Submit className="btn wide">Send link</Submit></ActionForm>
        {usesLocalDb && !process.env.RESEND_API_KEY && <p className="banner plainb">You are running this on your own PC, so the email appears in the terminal instead.</p>}</>
        : <p>Email is not set up on this site yet, so passwords cannot be reset. Contact the site team.</p>}
      <p><Link href="/login">Back to sign in</Link></p>
    </main>
  );
}
