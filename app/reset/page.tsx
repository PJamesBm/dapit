import { resetPassword } from "@/app/actions/email";
import { ActionForm, Input, Submit } from "@/components/forms";

export const metadata = { title: "New password", referrer: "no-referrer" as const };
export default async function Reset({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return (
    <main className="page auth">
      <h1>Choose a new password</h1>
      <ActionForm action={resetPassword} className="stack"><input type="hidden" name="token" value={typeof token === "string" ? token : ""} /><Input name="password" label="New password" type="password" auto="new-password" hint="At least 10 characters. You will be signed out everywhere else." /><Submit className="btn wide">Save password</Submit></ActionForm>
    </main>
  );
}
