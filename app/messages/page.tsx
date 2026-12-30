import { needMe } from "@/lib/auth";
import { ChatList } from "./ChatList";

export const metadata = { title: "Messages" };
export default async function Messages() {
  const me = await needMe("/messages");
  return <main className="chatpage"><ChatList me={me.id} /><section className="chat hidephone"><p className="quiet center">Choose a chat to read it.</p></section></main>;
}
