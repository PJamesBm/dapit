import Link from "next/link";
import { ListingRow } from "@/components/ListingRow";
import { needMe } from "@/lib/auth";
import { savedListings } from "@/lib/listings";

export const metadata = { title: "Saved" };
export default async function Saved() {
  const list = await savedListings(await needMe("/saved"));
  return (
    <main className="page">
      <h1>Saved</h1>
      {!list.length && <div className="blank"><p>Tap the bookmark on any listing to keep it here.</p><Link className="btn" href="/">Open the map</Link></div>}
      <ul className="items grid">{list.map((l) => <ListingRow key={l.id} l={l} />)}</ul>
    </main>
  );
}
