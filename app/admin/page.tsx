import { kindList, kinds } from "@/lib/kinds";
import Link from "next/link";
import { notFound } from "next/navigation";
import { resolveReport, resolveVerification, restoreUser } from "@/app/actions/social";
import { ActionForm, Submit } from "@/components/forms";
import { needMe } from "@/lib/auth";
import { query } from "@/lib/db";
import { ago } from "@/lib/format";
import { noteKinds } from "@/lib/options";
import { atlasState } from "@/lib/atlas";

export const metadata = { title: "Admin" };
export default async function Admin() {
  if ((await needMe("/admin")).role !== "admin") notFound();
  const [reports, requests, suspended, counts] = await Promise.all([
    query(`select r.id, r.reason, r.details, r.created_at, r.listing_id, l.title, r.note_id, n.kind as note_kind, n.body as note_body, coalesce(s.name, o.name, a.name) as name, coalesce(s.username, o.username, a.username) as username, w.username as by_user,
        (select count(*) from reports x where x.status='open' and (x.listing_id = r.listing_id or x.note_id = r.note_id))::int as same
      from reports r left join listings l on l.id = r.listing_id left join users o on o.id = l.owner_id left join users s on s.id = r.subject_id left join notes n on n.id = r.note_id left join users a on a.id = n.author_id join users w on w.id = r.reporter_id
      where r.status = 'open' order by same desc, r.created_at limit 100`),
    query("select v.*, u.name, u.username from verifications v join users u on u.id = v.user_id where v.status = 'open' order by v.created_at limit 100"),
    query("select id, name, username from users where status = 'suspended' order by name"),
    query("select kind, count(*)::int as n from listings where status = 'active' group by kind"),
  ]);
  const n = (k: string) => counts.find((c) => c.kind === k)?.n ?? 0;
  const atlas = atlasState();
  return (
    <main className="page">
      <h1>Admin</h1>
      <p className="quiet">On the map now: {kindList.map((k) => `${n(k)} ${kinds[k].many}`).join(", ")}.</p>
      <h2>Reports to check ({reports.length})</h2>
      {!reports.length && <p className="quiet">All clear.</p>}
      <ul className="queue">{reports.map((r) => (
        <li key={r.id}><div><p><b>{r.reason}</b>{r.same > 1 && <span className="tag">{r.same} open reports</span>}</p>
          <p>{r.title ? <>Listing <Link href={`/listing/${r.listing_id}`}>{r.title}</Link>{r.username && <> by <Link href={`/u/${r.username}`}>{r.name}</Link></>}</> : r.note_id ? <>Street note &quot;{noteKinds[r.note_kind]?.label}{r.note_body && `: ${r.note_body}`}&quot; by <Link href={`/u/${r.username}`}>{r.name}</Link></> : <Link href={`/u/${r.username}`}>{r.name}</Link>}</p>
          {r.details && <p className="desc">{r.details}</p>}<p className="quiet">From @{r.by_user}, {ago(r.created_at)}</p></div>
          <ActionForm action={resolveReport} className="buttons"><input type="hidden" name="id" value={r.id} /><Submit className="btn ghost" name="do" value="dismiss">Nothing wrong</Submit>{(r.listing_id || r.note_id) && <Submit className="btn ghost" name="do" value="remove">{r.note_id ? "Remove note" : "Remove listing"}</Submit>}{r.username && <Submit className="danger" name="do" value="suspend">Suspend account</Submit>}</ActionForm></li>))}</ul>
      <h2>Verification requests ({requests.length})</h2>
      {!requests.length && <p className="quiet">Nobody is waiting.</p>}
      <ul className="queue">{requests.map((v) => (
        <li key={v.id}><div><p><Link href={`/u/${v.username}`}><b>{v.name}</b></Link> as {v.kind.toLowerCase()}</p><p className="desc">{v.details}</p><p className="quiet">{ago(v.created_at)}</p></div>
          <ActionForm action={resolveVerification} className="buttons"><input type="hidden" name="id" value={v.id} /><Submit className="btn" name="do" value="approve">Approve</Submit><Submit className="btn ghost" name="do" value="decline">Decline</Submit></ActionForm></li>))}</ul>
      {suspended.length > 0 && <><h2>Suspended accounts</h2><ul className="places">{suspended.map((u) => <li key={u.id}><b>{u.name}</b><ActionForm action={restoreUser}><input type="hidden" name="id" value={u.id} /><Submit className="link">Restore</Submit></ActionForm></li>)}</ul></>}
      <h2>Every place in Cebu</h2>
      {atlas.ready ? <p>{atlas.count.toLocaleString("en-PH")} places, from the Overture Maps release of {atlas.release?.slice(0, 10)}. A new release comes out every month. To get it, run <code>npm run places</code> in your project folder.</p>
        : <p>{atlas.done != null ? `Downloading, ${Math.round(atlas.done * 100)}% done.` : "Not downloaded yet. Run npm run places in your project folder."}{atlas.error && ` Last try: ${atlas.error}`}</p>}
      <p className="quiet">If someone reports a place as closed and you press Remove listing, it also leaves the map and the search.</p>
    </main>
  );
}
