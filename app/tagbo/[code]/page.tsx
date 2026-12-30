import { Tagbo } from "@/components/Tagbo";
import { getMe } from "@/lib/auth";
import { placesOf } from "@/lib/listings";

export const metadata = { title: "Tagbo", description: "Your friends want to meet. Add where you start, and Dapit finds a fair place in the middle.", robots: { index: false } };
export default async function SharedTagbo({ params }: { params: Promise<{ code: string }> }) { const me = await getMe(); return <main><Tagbo code={(await params).code.slice(0, 20)} me={me?.name.split(" ")[0]} places={me ? await placesOf(me.id) : []} /></main>; }
