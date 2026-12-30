import { changeEmail, changePassword, deleteAccount, signOutElsewhere } from "@/app/actions/account";
import { askConfirm } from "@/app/actions/email";
import { setBlock } from "@/app/actions/social";
import { ActionForm, Input, Submit } from "@/components/forms";
import { needMe, sessionKey } from "@/lib/auth";
import { query } from "@/lib/db";
import { ago } from "@/lib/format";
import { canMail } from "@/lib/mail";

export const metadata = { title: "Account" };
const deviceName = (ua: string) => `${/Edg/.test(ua) ? "Edge" : /Chrome/.test(ua) ? "Chrome" : /Firefox/.test(ua) ? "Firefox" : /Safari/.test(ua) ? "Safari" : "A browser"} on ${/Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iPhone or iPad" : /Windows/.test(ua) ? "Windows" : /Mac/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "an unknown device"}`;
export default async function Account() {
  const me = await needMe("/settings/account"), here = await sessionKey();
  const [sessions, blocked] = await Promise.all([
    query("select token_hash, device, created_at from sessions where user_id = $1 and expires_at > now() order by created_at desc", [me.id]),
    query("select u.id, u.name from blocks b join users u on u.id = b.blocked_id where b.blocker_id = $1 order by b.created_at desc", [me.id]),
  ]);
  return (
    <>
      <h1>Account</h1>
      <h2>Email</h2>
      <p>You sign in with <b>{me.email}</b>. {me.emailOk ? "It is confirmed." : "It is not confirmed yet."}</p>
      {!me.emailOk && canMail && <ActionForm action={askConfirm}><Submit className="btn ghost">Send confirmation email</Submit></ActionForm>}
      <details className="write"><summary>Change email</summary><ActionForm action={changeEmail} className="stack"><Input name="email" label="New email" type="email" auto="email" /><Input name="password" label="Your password" type="password" auto="current-password" /><Submit className="btn">Change email</Submit></ActionForm></details>
      <h2>Password</h2>
      <details className="write"><summary>Change password</summary><ActionForm action={changePassword} className="stack"><Input name="current" label="Current password" type="password" auto="current-password" /><Input name="next" label="New password" type="password" auto="new-password" hint="At least 10 characters" /><Submit className="btn">Change password</Submit></ActionForm></details>
      <h2>Where you are signed in</h2>
      <ul className="places">{sessions.map((s) => <li key={s.token_hash}><span>{deviceName(s.device)}<br /><span className="quiet">Since {ago(s.created_at)}{s.token_hash === here && ", this device"}</span></span></li>)}</ul>
      {sessions.length > 1 && <ActionForm action={signOutElsewhere}><Submit className="btn ghost">Sign out other devices</Submit></ActionForm>}
      {blocked.length > 0 && <><h2>Blocked people</h2><ul className="places">{blocked.map((b) => <li key={b.id}><b>{b.name}</b><ActionForm action={setBlock}><input type="hidden" name="person" value={b.id} /><Submit className="link" name="to" value="off">Unblock</Submit></ActionForm></li>)}</ul></>}
      <h2>Delete account</h2>
      <details className="write"><summary>Delete my account</summary><p>This erases your profile, places, photos and listings for good. Messages you sent stay visible to the other person, without your name.</p>
        <ActionForm action={deleteAccount} className="stack" confirm="Delete your account for good?"><Input name="password" label="Your password" type="password" auto="current-password" /><Submit className="danger">Delete my account</Submit></ActionForm></details>
    </>
  );
}
