"use client";
import Link from "next/link";
import { useState } from "react";
import { saveListing } from "@/app/actions/listings";
import { cuisines, includes, jobTypes, services, setups, stayTypes } from "@/lib/options";
import { kindList, kinds, type Kind } from "@/lib/kinds";
import { everywhere as areas } from "@/lib/site";
import type { Listing } from "@/lib/types";
import { KindIcon } from "./ui";
import { ActionForm, Area, Checks, Field, Input, PhotoInput, Select, SpotInput, Submit, Tick } from "./forms";

const every = { person: "For each person", month: "Every month", day: "Every day", hour: "Every hour", once: "One time" };

// The form builds itself from lib/kinds.ts. Food, rooms and jobs have a few special boxes of their own.
export function ListingForm({ old, first }: { old?: Listing; first?: Kind }) {
  const [kind, setKind] = useState<Kind | null>(old?.kind ?? first ?? null);
  const a = old?.attrs ?? {}, k = kind ? kinds[kind] : null;
  return (
    <>
      {!old && (
        <>
          <div className="kinds" role="group" aria-label="What are you posting?">
            {kindList.map((x) => <button key={x} type="button" aria-pressed={kind === x} onClick={() => setKind(x)}><KindIcon kind={x} size={26} />{kinds[x].one}</button>)}
          </div>
          <p className="quiet">{kind ? "" : "Choose what you are posting to start. "}First time? <Link href="/how">See how posting works</Link></p>
        </>
      )}
      {kind && k && (
        <ActionForm action={saveListing} className="stack" key={kind}>
          <input type="hidden" name="kind" value={kind} />{old && <input type="hidden" name="id" value={old.id} />}
          <Input name="title" label={kind === "work" ? "Job title" : kind === "eat" || kind === "spot" ? "Name of the place" : "Title"} value={old?.title} max={80} placeholder={k.titleHint} />
          {kind === "work" && <Input name="company" label="Company or employer" value={a.company} max={80} />}
          <Area name="description" label="Description" value={old?.description} max={3000} rows={6} hint={k.aboutHint} />

          <div className="two">
            <Input name="priceMin" label={`${k.price} (₱)`} type="number" mode="numeric" value={old?.priceMin} hint={k.needsPrice ? undefined : "Write 0 if it is free. Leave empty if it depends."} />
            {k.range && <Input name="priceMax" label="Up to (₱)" type="number" mode="numeric" value={old?.priceMax} hint="Optional" />}
            {k.units.length > 1 && <Select name="priceUnit" label={kind === "work" ? "Paid" : "Charged"} value={old?.priceUnit ?? k.units[0]} options={k.units.map((u) => [u, every[u]] as [string, string])} />}
          </div>

          {kind === "eat" && <><Checks name="cuisines" label="Cuisine" options={cuisines} value={a.cuisines} /><Checks name="service" label="How people can eat" options={services} value={a.service} /><Input name="hours" label="Opening hours" value={a.hours} max={80} placeholder="10 am to 9 pm, closed Mondays" /></>}
          {kind === "stay" && <>
            <div className="two"><Select name="stayType" label="Type" value={a.stayType ?? "Room"} options={stayTypes} /><Select name="who" label="Open to" value={a.who ?? "anyone"} options={[["anyone", "Anyone"], ["women", "Women only"], ["men", "Men only"]]} />
              <Input name="bedrooms" label="Bedrooms" type="number" value={a.bedrooms} /><Input name="bathrooms" label="Bathrooms" type="number" value={a.bathrooms} />
              <Input name="depositMonths" label="Deposit, in months" type="number" value={a.depositMonths} hint="Being clear about this builds trust" /><Input name="availableFrom" label="Free from" type="date" value={a.availableFrom} /></div>
            <Checks name="includes" label="Included in the rent" options={includes} value={a.includes} /><Tick name="furnished" label="Furnished" value={a.furnished} /></>}
          {kind === "work" && <><div className="two"><Select name="jobType" label="Job type" value={a.jobType ?? "Full-time"} options={jobTypes} /><Select name="setup" label="Work place" value={a.setup ?? "On site"} options={setups} /><Input name="hoursWeek" label="Hours a week" type="number" mode="numeric" value={a.hoursWeek} hint="Helps people see their real monthly pay" /></div><Input name="experience" label="Experience needed" value={a.experience} max={120} placeholder="None, we will teach you" /></>}
          {k.extras.length > 0 && <div className="two">{k.extras.map((x) => x.options ? <Select key={x.name} name={`x_${x.name}`} label={x.label} value={a.extra?.[x.name] ?? x.options[0]} options={x.options} /> : <Input key={x.name} name={`x_${x.name}`} label={x.label} type={x.type ?? "text"} value={a.extra?.[x.name]} max={120} hint={x.hint} />)}</div>}
          {kind !== "stay" && <Input name="website" label="Website or page" type="url" mode="url" value={a.website} max={200} placeholder="https://" hint="Optional" />}

          <PhotoInput name="photos" label="Photos" value={old?.photos} hint="Up to 8. Real photos of the actual place get more messages." />
          <SpotInput label="Where is it?" value={old ? { lat: old.lat, lng: old.lng } : null} />
          <div className="two">
            <Field name="area" label="Area">{(p) => <><input {...p} list="areas" defaultValue={old?.area} maxLength={80} placeholder="Banilad, Cebu City" /><datalist id="areas">{areas.map((x) => <option key={x.name} value={`${x.name}, ${x.city}`} />)}</datalist></>}</Field>
            <Input name="address" label="Street address" value={old?.address} max={160} hint="Optional" />
          </div>
          {k.hideSpot && <Tick name="approx" value={old?.approx ?? true} label="Hide the exact spot. People see a point within about 200 m, and you share the address in chat." />}
          <Submit className="btn">{old ? "Save changes" : "Post listing"}</Submit>
        </ActionForm>
      )}
    </>
  );
}
