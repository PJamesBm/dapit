import type { ReactNode } from "react";
import { SettingsNav } from "./SettingsNav";
export default function Layout({ children }: { children: ReactNode }) {
  return <main className="page settings"><SettingsNav /><div>{children}</div></main>;
}
