import { Go } from "@/components/Go";
import { getMe } from "@/lib/auth";
import { getListing, placesOf } from "@/lib/listings";

export const metadata = { title: "Directions", description: "Directions that use the landmarks you can see, with a voice." };
export default async function GoPage({ searchParams }: { searchParams: Promise<{ listing?: string; to?: string; name?: string }> }) {
  const q = await searchParams, me = await getMe();
  const l = typeof q.listing === "string" ? await getListing(q.listing, me) : null;
  const [lat, lng] = String(q.to ?? "").split(",").map(Number);
  const to = l ? { lat: l.lat, lng: l.lng, name: l.title, rough: l.approx, id: l.id }
    : q.to && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng, name: String(q.name ?? "Chosen spot").slice(0, 60), rough: false } : null;
  return <main><Go to={to} places={me ? await placesOf(me.id) : []} /></main>;
}
