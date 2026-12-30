import { kinds } from "@/lib/kinds";
import Link from "next/link";
import { setListingStatus } from "@/app/actions/listings";
import { ActionForm, Submit } from "@/components/forms";
import { Cover, Price } from "@/components/ui";
import { needMe } from "@/lib/auth";
import { ago } from "@/lib/format";
import { listingsOf } from "@/lib/listings";

export const metadata = { title: "Your listings" };
const words = { active: "On the map", paused: "Hidden", closed: "Taken", removed: "Removed by our team" };
export default async function Mine() {
  const me = await needMe("/my");
  const list = await listingsOf(me.id, true);
  return (
    <main className="page">
      <div className="headline"><h1>Your listings</h1><Link className="btn" href="/post">Post a listing</Link></div>
      {!list.length && <p className="quiet">You have not posted anything yet.</p>}
      <ul className="items manage">
        {list.map((l) => (
          <li className="item" key={l.id}>
            <Cover l={l} />
            <div className="about"><h3><Link href={`/listing/${l.id}`}>{l.title}</Link></h3><p className="line"><Price l={l} /><span className={`state ${l.status}`}>{words[l.status]}</span></p><p className="quiet">Updated {ago(l.updatedAt)}</p></div>
            {l.status !== "removed" && (
              <div className="buttons">
                <Link className="btn ghost" href={`/listing/${l.id}/edit`}>Edit</Link>
                <ActionForm action={setListingStatus}><input type="hidden" name="id" value={l.id} />
                  {l.status !== "active" && <Submit className="btn ghost" name="to" value="active">Show on map</Submit>}
                  {l.status === "active" && <><Submit className="btn ghost" name="to" value="closed">Mark {kinds[l.kind].done.toLowerCase()}</Submit><Submit className="btn ghost" name="to" value="paused">Hide</Submit></>}
                </ActionForm>
                <ActionForm action={setListingStatus} confirm={`Delete "${l.title}" and its reviews? This cannot be undone.`}><input type="hidden" name="id" value={l.id} /><input type="hidden" name="to" value="delete" /><Submit className="link">Delete</Submit></ActionForm>
              </div>
            )}
          </li>
        ))}
      </ul>
    </main>
  );
}
