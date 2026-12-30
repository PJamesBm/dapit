import { ListingForm } from "@/components/ListingForm";
import { isKind } from "@/lib/kinds";
import { needMe } from "@/lib/auth";

export const metadata = { title: "Post a listing" };
export default async function Post({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const { kind } = await searchParams;
  await needMe(isKind(kind) ? `/post?kind=${kind}` : "/post");
  return <main className="page narrow"><h1>Post a listing</h1><ListingForm first={isKind(kind) ? kind : undefined} /></main>;
}
