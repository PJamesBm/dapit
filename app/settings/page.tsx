import Link from "next/link";
import { saveProfile } from "@/app/actions/account";
import { ActionForm, Area, Input, PhotoInput, Submit } from "@/components/forms";
import { needMe } from "@/lib/auth";
import { personById } from "@/lib/people";

export const metadata = { title: "Your profile" };
export default async function Settings({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const me = await needMe("/settings"), p = (await personById(me.id))!, { welcome } = await searchParams;
  return (
    <>
      {welcome && <p className="banner">Welcome, {p.name.split(" ")[0]}. Fill in what you like, then <Link href="/settings/personal">add your home or school</Link> so the map can rank things around you.</p>}
      <h1>Your profile</h1>
      <p className="quiet">Everything on this page is public, except your email, which nobody sees.</p>
      <ActionForm action={saveProfile} className="stack">
        <PhotoInput name="avatar" label="Profile photo" value={p.avatar ? [p.avatar] : []} max={1} /><PhotoInput name="cover" label="Cover photo" value={p.cover ? [p.cover] : []} max={1} />
        <div className="two"><Input name="name" label="Name" value={p.name} max={60} auto="name" hint="Name changes show in your account history" /><Input name="username" label="Username" value={p.username} max={24} /></div>
        <Input name="headline" label="One line about you" value={p.headline} max={80} placeholder="Student looking for a room" />
        <Area name="bio" label="Introduction" value={p.bio} max={600} />
        <div className="two"><Input name="city" label="Lives in" value={p.city} max={60} /><Input name="hometown" label="From" value={p.hometown} max={60} /><Input name="school" label="School" value={p.school} max={80} /><Input name="workplace" label="Works at" value={p.workplace} max={80} /></div>
        <Submit className="btn">Save profile</Submit>
      </ActionForm>
    </>
  );
}
