import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/hanken-grotesk/index.css";
import "maplibre-gl/dist/maplibre-gl.css";
import "./globals.css";
import "./map.css";
import "./go.css";
import "./tagbo.css";
import "./motion.css";
import "./jeep.css";
import { Header } from "@/components/Header";
import { getMe } from "@/lib/auth";
import { dbMissing } from "@/lib/db";
import { site } from "@/lib/site";

const live = process.env.SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : ""), home = URL.canParse(live) ? live : "http://localhost:3000";
export const metadata: Metadata = { title: { default: `${site.name}: ${site.tagline}`, template: `%s | ${site.name}` }, description: site.description, metadataBase: new URL(home), icons: { apple: "/icon-192.png" }, appleWebApp: { title: site.name } };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#ffffff", interactiveWidget: "resizes-content" };

export default async function Layout({ children }: { children: ReactNode }) {
  if (dbMissing) return (
    <html lang="en"><body><main className="page narrow"><h1>One step left</h1><p>The website is online, but it has no database yet. In Vercel, open Settings, then Environment Variables, add <code>DATABASE_URL</code>, and deploy again. README.md has the steps.</p></main></body></html>
  );
  return <html lang="en" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: `try{var c=localStorage.getItem("calm");if(c==="1"||(c===null&&matchMedia("(prefers-reduced-motion: reduce)").matches))document.documentElement.dataset.calm="1";if(localStorage.getItem("big")==="1")document.documentElement.dataset.big="1"}catch(e){}` }} /></head><body><Header me={await getMe()} apk={process.env.ANDROID_APK || undefined} />{children}</body></html>;
}
