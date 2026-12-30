import { askVerification } from "@/app/actions/account";
import { ActionForm, Area, Select, Submit } from "@/components/forms";
import { needMe } from "@/lib/auth";
import { one } from "@/lib/db";
import { ago } from "@/lib/format";

export const metadata = { title: "Verification" };
export default async function Verify() {
  const me = await needMe("/settings/verify");
  const last = await one("select kind, status, created_at from verifications where user_id = $1 order by created_at desc limit 1", [me.id]);
  return (
    <>
      <h1>Get verified</h1>
      <p>A person on our team checks what you send. Verified accounts get a badge, 35 trust points, and can post more in their first week.</p>
      {me.verified && <p className="banner">You are verified.</p>}
      {last?.status === "open" && <p className="banner plainb">We received your request {ago(last.created_at)}. You will see the badge on your profile once it is approved.</p>}
      {last?.status === "declined" && !me.verified && <p className="banner badb">Your last request was declined because we could not confirm it. You can try again with more detail.</p>}
      {last?.status !== "open" && !me.verified && (
        <ActionForm action={askVerification} className="stack">
          <Select name="kind" label="Verify me as" options={["Property owner", "Business owner", "Employer", "Student", "Resident"]} />
          <Area name="details" label="How can we check?" rows={5} max={1000} hint="For example, your business page, the office number we can call, or who can confirm it. Do not send ID numbers or passwords." />
          <Submit className="btn">Send request</Submit>
        </ActionForm>
      )}
    </>
  );
}
