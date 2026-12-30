// Proof for Android that the Dapit app and this website belong to the same person. Without it, the app shows an address bar on top.
// The two values come from the assetlinks.json that PWABuilder gives you. See ANDROID.md.
export const dynamic = "force-dynamic";
export function GET() {
  const name = process.env.ANDROID_PACKAGE?.trim(), prints = (process.env.ANDROID_SHA256 ?? "").split(",").map((x) => x.trim().toUpperCase()).filter((x) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(x));
  return Response.json(name && prints.length ? [{ relation: ["delegate_permission/common.handle_all_urls"], target: { namespace: "android_app", package_name: name, sha256_cert_fingerprints: prints } }] : []);
}
