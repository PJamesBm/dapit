import Link from "next/link";
import { deleteReview, saveReview } from "@/app/actions/social";
import { ago } from "@/lib/format";
import type { Review } from "@/lib/listings";
import { ActionForm, Area, StarInput, Submit } from "./forms";
import { Avatar, Stars } from "./ui";

// Used for places and for people. `ask` says whether this visitor may write one, or why not.
export function Reviews({ list, meId, listing, person, ask }: { list: Review[]; meId?: string; listing?: string; person?: string; ask: true | string }) {
  const mine = list.find((r) => r.authorId === meId);
  return (
    <>
      {list.length === 0 && <p className="quiet">No reviews yet.</p>}
      <ul className="reviews">
        {list.map((r) => (
          <li key={r.id}>
            <Avatar name={r.name} photo={r.avatar} size={40} />
            <div><p><Link href={`/u/${r.username}`}><b>{r.name}</b></Link> <span className="quiet">{ago(r.createdAt)}</span></p><Stars n={r.rating} /><p>{r.body}</p>
              {r.authorId === meId && <ActionForm action={deleteReview} confirm="Delete your review?"><input type="hidden" name="id" value={r.id} /><Submit className="link">Delete</Submit></ActionForm>}</div>
          </li>
        ))}
      </ul>
      {ask === true ? (
        <details className="write" key={mine?.id ?? "new"}>
          <summary>{mine ? "Change your review" : "Write a review"}</summary>
          <ActionForm action={saveReview} className="stack">
            {listing && <input type="hidden" name="listing" value={listing} />}{person && <input type="hidden" name="person" value={person} />}
            <StarInput value={mine?.rating} />
            <Area name="body" label="How was it?" value={mine?.body} max={1000} hint="Say what happened, good or bad." />
            <Submit className="btn">{mine ? "Save review" : "Post review"}</Submit>
          </ActionForm>
        </details>
      ) : <p className="quiet">{ask}</p>}
    </>
  );
}
