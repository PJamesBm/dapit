"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
const links = [["/settings", "Profile"], ["/settings/personal", "Places and tastes"], ["/settings/verify", "Verification"], ["/settings/account", "Account"]];
export function SettingsNav() {
  const path = usePathname();
  return <nav className="sidenav" aria-label="Settings">{links.map(([h, t]) => <Link key={h} href={h} aria-current={path === h ? "page" : undefined}>{t}</Link>)}</nav>;
}
