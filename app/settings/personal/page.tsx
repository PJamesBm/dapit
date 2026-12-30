import { addPlace, removePlace, savePrefs } from "@/app/actions/account";
import { ActionForm, Checks, Input, Select, SpotInput, Submit } from "@/components/forms";
import { needMe } from "@/lib/auth";
import { placesOf } from "@/lib/listings";
import { cuisines, jobTypes } from "@/lib/options";

export const metadata = { title: "Places and tastes" };
export default async function Personal() {
  const me = await needMe("/settings/personal"), places = await placesOf(me.id), p = me.prefs;
  return (
    <>
      <h1>Your places</h1>
      <p className="quiet">Only you can see these. Results are ranked by how close they are to them.</p>
      <ul className="places">{places.map((x) => <li key={x.id}><b>{x.label}</b><ActionForm action={removePlace}><input type="hidden" name="id" value={x.id} /><Submit className="link">Remove</Submit></ActionForm></li>)}</ul>
      <details className="write" open={!places.length} key={places.length}>
        <summary>Add a place</summary>
        <ActionForm action={addPlace} className="stack">
          <div className="two"><Select name="kind" label="What is it?" options={[["home", "Home"], ["school", "School"], ["work", "Work"], ["other", "Somewhere else"]]} /><Input name="label" label="Call it" max={30} placeholder="Grandma's house" hint="Optional" /></div>
          <SpotInput label="Where is it?" /><Submit className="btn">Save place</Submit>
        </ActionForm>
      </details>
      <h1 className="second">Your tastes</h1>
      <p className="quiet">Leave anything blank to ignore it.</p>
      <ActionForm action={savePrefs} className="stack">
        <Checks name="cuisines" label="Food you love" options={cuisines} value={p.cuisines} />
        <div className="two"><Input name="mealBudget" label="Budget for a meal (₱)" type="number" value={p.mealBudget} /><Input name="rentBudget" label="Budget for rent, a month (₱)" type="number" value={p.rentBudget} /><Input name="minSalary" label="Lowest pay you want, a month (₱)" type="number" value={p.minSalary} />
          <Select name="maxKm" label="How far you like to go" value={String(p.maxKm)} options={[["0.5", "A short walk, 500 m"], ["1", "1 km"], ["1.5", "1.5 km"], ["2", "2 km"], ["3", "3 km"], ["5", "5 km"], ["10", "10 km"]]} /></div>
        <Checks name="jobTypes" label="Work you want" options={jobTypes} value={p.jobTypes} />
        <Submit className="btn">Save tastes</Submit>
      </ActionForm>
    </>
  );
}
