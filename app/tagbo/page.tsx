import { Tagbo } from "@/components/Tagbo";
import { getMe } from "@/lib/auth";
import { placesOf } from "@/lib/listings";

export const metadata = { title: "Tagbo", description: "Meet in the middle: add where your friends come from, and Dapit finds a place that is fair for everyone." };
export default async function TagboPage() { const me = await getMe(); return <main><Tagbo me={me?.name.split(" ")[0]} places={me ? await placesOf(me.id) : []} /></main>; }
