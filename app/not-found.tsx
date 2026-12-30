import Link from "next/link";
export default function NotFound() {
  return <main className="page narrow"><h1>Nothing here</h1><p>This page was removed, hidden by its owner, or never existed.</p><Link className="btn" href="/">Open the map</Link></main>;
}
