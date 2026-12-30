"use client";
import { useState } from "react";
import { X } from "lucide-react";
import { addNote, removeNote, voteNote } from "@/app/actions/community";
import { ago } from "@/lib/format";
import type { Point } from "@/lib/geo";
import { noteKinds } from "@/lib/options";
import type { Note } from "@/lib/types";
import { ActionForm, Input, Select, Submit } from "./forms";
import { Report } from "./Report";
import { NoteIcon } from "./ui";

export function NoteCard({ note, signedIn, onClose, onGone }: { note: Note; signedIn: boolean; onClose: () => void; onGone: () => void }) {
  const [v, setV] = useState({ yes: note.yes, no: note.no }), [mine, setMine] = useState(note.myVote), [error, setError] = useState("");
  async function vote(yes: boolean) {
    if (!signedIn) return setError("Sign in to vote.");
    const r = await voteNote(note.id, yes).catch(() => ({ ...v, error: "Not saved. Check your connection." }));
    setV({ yes: r.yes, no: r.no }); setError(r.error ?? "");
    if (!r.error) setMine(yes);
  }
  return (
    <div className="notecard">
      <button type="button" className="icon shut" aria-label="Close" onClick={onClose}><X size={18} /></button>
      <p className="notehead"><NoteIcon kind={note.kind} /><b>{noteKinds[note.kind]?.label}</b></p>
      {note.body && <p>{note.body}</p>}
      <p className="quiet">Added {ago(note.createdAt)}. {v.yes ? `${v.yes} ${v.yes === 1 ? "person says" : "people say"} it is still true.` : "Nobody has confirmed it yet."}</p>
      {note.mine ? <button type="button" className="link" onClick={async () => { await removeNote(note.id); onGone(); }}>Remove my note</button> : (
        <div className="votes"><button type="button" className="btn ghost" aria-pressed={mine === true} onClick={() => vote(true)}>Still true ({v.yes})</button><button type="button" className="btn ghost" aria-pressed={mine === false} onClick={() => vote(false)}>Not anymore ({v.no})</button></div>
      )}
      {error && <p className="bad">{error}</p>}
      {signedIn && !note.mine && <Report note={note.id} what="this note" />}
    </div>
  );
}

export function NoteForm({ at, onClose, onDone }: { at: Point; onClose: () => void; onDone: (text: string) => void }) {
  return (
    <div className="notecard">
      <button type="button" className="icon shut" aria-label="Close" onClick={onClose}><X size={18} /></button>
      <p className="notehead"><b>What should people know about this spot?</b></p>
      <ActionForm action={addNote} className="stack" onDone={(r) => onDone(r.ok ?? "")}>
        <input type="hidden" name="lat" value={at.lat} /><input type="hidden" name="lng" value={at.lng} />
        <Select name="kind" label="It is about" options={Object.entries(noteKinds).map(([k, v]) => [k, v.label] as [string, string])} />
        <Input name="body" label="Details" max={200} placeholder="Knee deep after one hour of rain" hint="Write about the place, not about people." />
        <Submit className="btn">Add note</Submit>
      </ActionForm>
    </div>
  );
}
