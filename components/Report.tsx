"use client";
import { useRef } from "react";
import { Flag, X } from "lucide-react";
import { sendReport } from "@/app/actions/social";
import { reportReasons } from "@/lib/options";
import { ActionForm, Area, Select, Submit } from "./forms";

export function Report({ listing, person, note, what }: { listing?: string; person?: string; note?: string; what: string }) {
  const box = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" className="link quietlink" onClick={() => box.current?.showModal()}><Flag size={15} aria-hidden /> Report<span className="word">{what}</span></button>
      <dialog ref={box} aria-label={`Report ${what}`}>
        <button type="button" className="icon shut" aria-label="Close" onClick={() => box.current?.close()}><X size={20} /></button>
        <h2>Report {what}</h2>
        <p>Only our team sees this. We never tell them who reported.</p>
        <ActionForm action={sendReport} className="stack">
          {listing && <input type="hidden" name="listing" value={listing} />}{person && <input type="hidden" name="person" value={person} />}{note && <input type="hidden" name="note" value={note} />}
          <Select name="reason" label="What is wrong?" options={reportReasons} />
          <Area name="details" label="What happened?" hint="Dates, amounts and names help us check faster." max={1500} />
          <Submit className="btn">Send report</Submit>
        </ActionForm>
      </dialog>
    </>
  );
}
