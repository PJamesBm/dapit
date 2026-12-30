import { Explore } from "@/components/Explore";
import { getMe } from "@/lib/auth";
import { placesOf } from "@/lib/listings";

export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const start = new URLSearchParams();
  for (const [k, v] of Object.entries(await searchParams)) if (typeof v === "string") start.set(k, v);
  const me = await getMe();
  return <main><Explore start={start.toString()} places={me ? await placesOf(me.id) : []} signedIn={!!me} /></main>;
}
