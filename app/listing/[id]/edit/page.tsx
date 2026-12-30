import { notFound } from "next/navigation";
import { ListingForm } from "@/components/ListingForm";
import { needMe } from "@/lib/auth";
import { one } from "@/lib/db";
import { getListing } from "@/lib/listings";

export const metadata = { title: "Edit listing" };
export default async function Edit({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await needMe(`/listing/${id}/edit`);
  const l = await getListing(id, me);
  if (!l || l.owner?.id !== me.id || l.status === "removed") notFound();
  // The owner needs the real spot and address, which the public version leaves out.
  const real = (await one("select lat, lng, address from listings where id = $1", [id]))!;
  return <main className="page narrow"><h1>Edit listing</h1><ListingForm old={{ ...l, lat: real.lat, lng: real.lng, address: real.address }} /></main>;
}
