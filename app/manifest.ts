import type { MetadataRoute } from "next";
import { site } from "@/lib/site";

// Lets phones install the site like an app, and tells PWABuilder how to make the Android app (ANDROID.md).
export default function manifest(): MetadataRoute.Manifest {
  const icon = (src: string, sizes: string, purpose: "any" | "maskable" | "monochrome") => ({ src, sizes, type: "image/png", purpose });
  return {
    id: "/", name: `${site.name}: ${site.tagline}`, short_name: site.name, description: site.description, lang: "en", dir: "ltr",
    start_url: "/", scope: "/", display: "standalone", orientation: "any", background_color: "#ffd21f", theme_color: "#ffffff", categories: ["navigation", "travel", "lifestyle"],
    icons: [icon("/icon-192.png", "192x192", "any"), icon("/icon-512.png", "512x512", "any"), icon("/icon-maskable.png", "512x512", "maskable"), icon("/icon-mono.png", "512x512", "monochrome")],
    // Press the icon long on Android to see these.
    shortcuts: [["Directions", "/go"], ["Tagbo", "/tagbo"], ["Post", "/post"]].map(([name, url]) => ({ name, url, icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }] })),
  };
}
