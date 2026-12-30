import { confirmEmail } from "@/app/actions/email";
import { ActionForm, Submit } from "@/components/forms";

export const metadata = { title: "Confirm email", referrer: "no-referrer" as const };
export default async function Confirm({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  // A button, not an automatic step: some email apps open links by themselves to scan them.
  return <main className="page auth"><h1>Confirm your email</h1><ActionForm action={confirmEmail} className="stack"><input type="hidden" name="token" value={typeof token === "string" ? token : ""} /><Submit className="btn wide">Yes, this is my email</Submit></ActionForm></main>;
}
