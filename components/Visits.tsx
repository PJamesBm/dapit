"use client";
import { useState } from "react";
import { CalendarCheck, CalendarPlus } from "lucide-react";
import { answerVisit, askVisit } from "@/app/actions/community";
import { ActionForm, Input, Submit } from "./forms";

export type Visit = { id: string; mine: boolean; at: string; place: string; status: "asked" | "accepted" };
export function Visits({ chat, visit, kind }: { chat: string; visit: Visit | null; kind: string | null }) {
  const [open, setOpen] = useState(false);
  const word = kind === "work" ? "interview" : "visit";
  const when = visit && new Date(visit.at).toLocaleString("en-PH", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" });
  if (visit) return (
    <div className={`visit ${visit.status}`}>
      <CalendarCheck size={22} aria-hidden />
      <div><b>{when}</b><br />{visit.place && <>{visit.place}. </>}{visit.status === "accepted" ? "You both agreed. Meet in daylight and tell someone where you are going." : visit.mine ? "Waiting for their answer." : `They want to set this ${word}.`}</div>
      <ActionForm action={answerVisit} className="buttons"><input type="hidden" name="id" value={visit.id} />
        {visit.status === "asked" && !visit.mine && <><Submit className="btn" name="to" value="accepted">Accept</Submit><Submit className="btn ghost" name="to" value="declined">Decline</Submit></>}
        {visit.status === "accepted" && <a className="btn ghost" href={`/api/visits/${visit.id}`}>Add to calendar</a>}
        {(visit.mine || visit.status === "accepted") && <Submit className="link" name="to" value="cancelled">Cancel</Submit>}
      </ActionForm>
    </div>
  );
  return (
    <div className="visit none">
      {!open ? <button type="button" className="link" onClick={() => setOpen(true)}><CalendarPlus size={18} aria-hidden /> Set a {word}</button> : (
        <ActionForm action={askVisit} className="visitform" onDone={() => setOpen(false)}><input type="hidden" name="chat" value={chat} />
          <Input name="at" label="Day and time" type="datetime-local" /><Input name="place" label="Where to meet" max={160} placeholder="Front gate" hint="Optional" />
          <div className="buttons"><Submit className="btn">Ask</Submit><button type="button" className="link" onClick={() => setOpen(false)}>Cancel</button></div>
        </ActionForm>
      )}
    </div>
  );
}
