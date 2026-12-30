// The trust score. Every point is explained on the profile, so nobody has to guess what it means.
export type TrustInput = {
  verified: boolean; createdAt: string | Date; ratingAvg: number | null; ratingCount: number;
  hasPhoto: boolean; hasBio: boolean; upheldReports: number;
};
export type Trust = { score: number; label: string; tone: "good" | "ok" | "new" | "bad"; lines: { text: string; points: number; max: number }[] };

export function trustOf(t: TrustInput): Trust {
  const months = (Date.now() - new Date(t.createdAt).getTime()) / (30.4 * 86400_000);
  const lines = [
    { text: t.verified ? "Verified by our team" : "Not verified yet", points: t.verified ? 35 : 0, max: 35 },
    // Five reviews are needed for full weight, so one friend's 5 stars does not make a stranger "trusted".
    {
      text: t.ratingCount ? `${t.ratingAvg!.toFixed(1)} stars from ${t.ratingCount} ${t.ratingCount === 1 ? "person" : "people"}` : "No reviews yet",
      points: t.ratingCount ? Math.round(35 * Math.min(1, t.ratingCount / 5) * Math.max(0, (t.ratingAvg! - 2) / 3)) : 0, max: 35,
    },
    { text: months >= 6 ? "Account older than 6 months" : months < 1 ? "Joined less than a month ago" : `Joined ${Math.floor(months)} month${Math.floor(months) === 1 ? "" : "s"} ago`, points: Math.min(20, Math.floor(months * 3.4)), max: 20 },
    { text: t.hasPhoto && t.hasBio ? "Profile is filled in" : "Photo or introduction missing", points: (t.hasPhoto ? 5 : 0) + (t.hasBio ? 5 : 0), max: 10 },
  ];
  if (t.upheldReports) lines.push({ text: `${t.upheldReports} report${t.upheldReports === 1 ? "" : "s"} confirmed by our team`, points: -30 * t.upheldReports, max: 0 });
  const score = Math.max(0, Math.min(100, lines.reduce((n, l) => n + l.points, 0)));
  if (t.upheldReports) return { score, label: "Be careful", tone: "bad", lines };
  if (score >= 65) return { score, label: "Trusted", tone: "good", lines };
  if (score >= 30) return { score, label: "Building trust", tone: "ok", lines };
  return { score, label: "New here", tone: "new", lines };
}

// Words that often show up in rental and job scams. Used to show a warning, never to block a message.
const money = /\b(gcash|paymaya|maya|deposit|down ?payment|dp|reservation fee|processing fee|training fee|placement fee|advance|bayad|padala|remit|western union|palawan)\b/i;
const secret = /\b(otp|mpin|pin code|password|cvv)\b/i;
export function warningFor(text: string) {
  if (secret.test(text)) return "Never share a one-time code, PIN or password. No landlord or employer needs it.";
  if (money.test(text)) return "Talk of money: see the place or meet the employer first, and get a receipt. Real employers do not charge you to apply.";
  return null;
}
