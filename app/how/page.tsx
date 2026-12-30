import Link from "next/link";
import { kindList, kinds } from "@/lib/kinds";
import { site } from "@/lib/site";
import { KindIcon } from "@/components/ui";

export const metadata = { title: "How to post", description: "Put your room, property, job or place on the map in a few minutes." };
const steps = [
  ["Create your free account", "Use a real name. People answer more when they see who they are talking to."],
  ["Press Post and choose what it is", "A room, a job, a food place, a service, an event or a place to visit."],
  ["Write the title and the details", "Say what makes it good and what the rules are. Clear beats long."],
  ["Add the price", "Rent or pay is required, so nobody has to ask \"hm po?\". For rooms, add the deposit too."],
  ["Add photos", "Up to 8, taken in daylight, of the real place."],
  ["Put the pin on the map", "Drag it to the entrance. For rooms you can hide the exact spot: people see a circle, and you share the address in chat."],
  ["Press Post listing", "It is on the map right away. People with an alert that fits hear about it."],
];
export default function How() {
  return (
    <main className="page narrow">
      <h1>How to post on {site.name}</h1>
      <p className="quiet">It is free and takes about five minutes.</p>
      <ol className="steps">{steps.map(([t, d], i) => <li key={t}><b aria-hidden>{i + 1}</b><div><h3>{t}</h3><p>{d}</p></div></li>)}</ol>
      <h2>What do you want to post?</h2>
      <div className="kinds">{kindList.map((k) => <Link key={k} href={`/post?kind=${k}`}><KindIcon kind={k} size={26} />{kinds[k].one}</Link>)}</div>
      <h2>After you post</h2>
      <ul className="prose">
        <li>Answer messages in {site.name}, so both of you have a record.</li>
        <li>People can ask for a visit or an interview in the chat. You accept, or suggest another time.</li>
        <li>Room taken or job filled? Open <Link href="/my">Your listings</Link> and mark it, so nobody asks in vain.</li>
        <li><Link href="/settings">Get verified</Link>. A blue check brings more replies, and new accounts can then post more than 3 listings in their first week.</li>
      </ul>
      <h2>What we take down</h2>
      <ul className="prose"><li>Rooms or jobs that do not exist, or photos taken from someone else.</li><li>Asking for a reservation fee before a visit, or for money to apply for a job.</li><li>The same thing posted many times.</li></ul>
    </main>
  );
}
