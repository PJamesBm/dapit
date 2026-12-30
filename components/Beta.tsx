"use client";
import { useEffect, useRef, useState } from "react";
import { Mark } from "./Logo";

/** The honest note for a first visit. Shown once on every device. Delete <Beta /> from Header.tsx when Dapit is ready. */
export function Beta() {
  const [open, setOpen] = useState(false), box = useRef<HTMLDialogElement>(null);
  useEffect(() => { try { if (!localStorage.getItem("beta")) setOpen(true); } catch {} }, []);
  useEffect(() => { if (open && !box.current?.open) box.current?.showModal(); }, [open]);
  const done = () => { try { localStorage.setItem("beta", "1"); } catch {} box.current?.close(); setOpen(false); setTimeout(() => dispatchEvent(new Event("beta")), 60); };
  if (!open) return null;
  return (
    <dialog ref={box} className="betabox" aria-labelledby="beta" onClose={done}>
      <i className="works" aria-hidden />
      <div>
        <Mark size={84} />
        <h2 id="beta">Dapit is still in beta</h2>
        <p>That means it is new, we are still building it, and it <b>still has many issues</b>.</p>
        <ul><li>Some places are missing, closed, or in the wrong spot.</li><li>Travel times and traffic are estimates.</li><li>Things can break, or change from one day to the next.</li></ul>
        <p>On the road, follow the signs and your own eyes first. Salamat for trying it early!</p>
        <button type="button" className="btn" autoFocus onClick={done}>Okay, I understand</button>
      </div>
    </dialog>
  );
}
