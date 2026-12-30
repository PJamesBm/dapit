import Link from "next/link";
import { removeAlert } from "@/app/actions/community";
import { ActionForm, Submit } from "@/components/forms";
import { needMe } from "@/lib/auth";
import { query } from "@/lib/db";
import { ago } from "@/lib/format";

export const metadata = { title: "Notifications" };
export default async function Notifications() {
  const me = await needMe("/notifications");
  const [notices, alerts] = await Promise.all([
    query("select id::text, text, href, read_at, created_at from notices where user_id = $1 order by id desc limit 60", [me.id]),
    query("select id, name, params from alerts where user_id = $1 order by created_at desc", [me.id]),
  ]);
  // Opening the page counts as reading. The rows above still remember which ones were new.
  await query("update notices set read_at = now() where user_id = $1 and read_at is null", [me.id]);
  return (
    <main className="page narrow">
      <h1>Notifications</h1>
      {!notices.length && <p className="quiet">Nothing yet. Alerts, price drops, reviews and visits show up here.</p>}
      <ul className="notices">{notices.map((n) => <li key={n.id} className={n.read_at ? undefined : "new"}><Link href={n.href}>{n.text}</Link><span className="quiet">{ago(n.created_at)}</span></li>)}</ul>
      <h2>Your alerts</h2>
      {!alerts.length && <p className="quiet">Set filters on the map, then press &quot;Alert me&quot;. You hear about it when a new listing fits.</p>}
      <ul className="places">{alerts.map((a) => <li key={a.id}><Link href={`/?${a.params}`}>{a.name}</Link><ActionForm action={removeAlert}><input type="hidden" name="id" value={a.id} /><Submit className="link">Remove</Submit></ActionForm></li>)}</ul>
    </main>
  );
}
