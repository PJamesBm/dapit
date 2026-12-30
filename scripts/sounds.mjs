// How words sound. The voice does not read letters, it reads sounds, written in the phonetic alphabet (IPA).
// English words go through espeak (the "phonemizer" package). Bisaya, Tagalog and local street names go through the rules in this file,
// because an English reader would turn "Banilad" into "bunny lad".

const engine = async (text) => (await import("phonemizer")).phonemize(text, "en-us");
const vowels = "aɛiou";

// Little words that are never stressed. "mga" is written short but said "manga".
const small = { mga: "maŋa", na: "na", sa: "sa", ta: "ta", ka: "ka", ra: "ɾa", ba: "ba", og: "oɡ", ug: "uɡ", nga: "ŋa", ang: "aŋ", lang: "laŋ", kay: "kaj", si: "si", ni: "ni", ko: "ko", mo: "mo", ha: "ha", pa: "pa", kung: "kuŋ", ng: "naŋ" };
// Words where the usual stress rule is wrong: how many syllables from the end the stress sits.
const stress = { diretso: 1, liko: 0, moliko: 0, tuo: 0, wala: 0, unahan: 0, dayon: 1, dinhi: 0, diha: 0, didto: 0, usa: 0, imong: 1, niana: 0, ana: 0, larga: 1, hapit: 0, naabot: 0, naa: 0, naay: 0, dili: 1, oo: 0, atong: 1, gihapon: 0, sakto: 1, duol: 0, layo: 0, tulo: 0, upat: 0, lima: 0, unom: 0, pito: 0, walo: 0, siyam: 0, minuto: 1, karon: 0, sunod: 0, kita: 1, tara: 0, sige: 1, bantay: 0 };

/** Bisaya or Tagalog spelling to sounds. */
export function native(word) {
  const low = word.toLowerCase();
  if (small[low]) return small[low];
  const s = low.normalize("NFD").replace(/n\u0303/g, "ñ").replace(/[\u0300-\u0302\u0304-\u036f]/g, "");
  let p = "";
  const pairs = [["ng", "ŋ"], ["ch", "ʧ"], ["ts", "ʧ"], ["ll", "lj"], ["ñ", "nj"], ["dy", "ʤ"], ["sy", "ʃ"], ["rr", "ɾ"]];
  const one = { a: "a", e: "ɛ", i: "i", o: "o", u: "u", b: "b", d: "d", f: "f", h: "h", j: "h", k: "k", l: "l", m: "m", n: "n", p: "p", q: "k", r: "ɾ", s: "s", t: "t", v: "b", w: "w", x: "ks", y: "j", z: "s" };
  for (let i = 0; i < s.length;) {
    const rest = s.slice(i), pair = pairs.find(([a]) => rest.startsWith(a));
    if (pair) { p += pair[1]; i += 2; }
    else if (/^qu[ei]/.test(rest)) { p += "k"; i += 2; } else if (/^gu[ei]/.test(rest)) { p += "ɡ"; i += 2; }
    else if (/^c[ei]/.test(rest)) { p += "s"; i++; } else if (rest[0] === "c") { p += "k"; i++; }
    else if (/^g[ei]/.test(rest) && word[0] !== word[0].toLowerCase()) { p += "h"; i++; } else if (rest[0] === "g") { p += "ɡ"; i++; }
    else { p += one[rest[0]] ?? ""; i++; }
  }
  if (!/^(tuo|duol|oo|naa)/.test(s)) p = p.replace(/u(?=[aɛio])/g, "w").replace(/i(?=[aɛou])/g, "j");
  const at = [...p].flatMap((c, i) => (vowels.includes(c) ? [i] : []));
  if (!at.length) return p;
  const back = stress[low] ?? (at.length === 1 ? 0 : /[aɛiouns]$/.test(p) ? 1 : 0), v = at[Math.max(0, at.length - 1 - back)];
  return p.slice(0, v) + "ˈ" + p[v] + (back && /^[^aɛiou][aɛiouj]/.test(p.slice(v + 1)) ? "ː" : "") + p.slice(v + 1);
}

// Inside an English sentence, local names keep their own vowels but use the English r and o, so the voice stays smooth.
const soften = (ipa) => ipa.replace(/ɾ/g, "ɹ").replace(/a/g, "ɑ").replace(/o(?!ʊ)/g, "oʊ");

const english = new Set("street avenue road drive lane highway bridge center centre city park place mall hotel school national high hospital church store house square bank gas station market shop food court tower north south east west saint general the and of business elementary college university medical terminal airport pier beach golden seven eleven metro super okay alright yes no not now then turn left right keep going straight just past near after before here there that look see see you we are our your drug burger king grand royal silver star sun moon blue red green white black one two three hello sorry got careful almost good great perfect nice sure exit capital general global premier marina victoria robinson hall central town village garden gardens heights hills view".split(" "));
const greetings = new Set(["tara", "hapit", "naabot", "larga", "sige", "salamat"]);
/** Does this look like a local name ("Gorordo", "Mabolo") and not an English one ("Shopwise", "Mercury")? */
export function local(word) {
  const w = word.toLowerCase();
  if (greetings.has(w)) return true;
  if (english.has(w) || w.length < 4 || /th|sh|ck|ee|oo|ph|wh|kn|gh|tion|dge|[^aeiou]e$|w[rl]|[^aeiouy]y$|(.)\1/.test(w.replace(/ll/g, "l").replace(/rr/g, "r"))) return false;
  return /^(?:(?:ng|ch|qu|gu|[bdkgpt][rl]|[bcdfghjklmnñpqrstvwyzx])?[aeiouáéíóú](?:ng|ns|[nmlrsdgbktpywx](?![aeiouáéíóú]))?)+$/.test(w.replace(/ll/g, "l").replace(/rr/g, "r").replace(/z$/, "s")) && (w.match(/[aeiouáéíóú]+/g) ?? []).length > 1;
}

// People say distances with Spanish numbers here: 250 is "dos siyentos singkwenta".
const ones = ["", "uno", "dos", "tres", "kwatro", "singko", "says", "syete", "otso", "nwebe", "dyes", "onse", "dose", "trese", "katorse", "kinse", "disisays", "disisyete", "disiotso", "disinwebe"], tens = ["", "", "baynte", "traynta", "kwarenta", "singkwenta", "saysenta", "setenta", "otsenta", "nobenta"];
export function spanish(n) {
  if (n < 20) return ones[n] || "sero";
  if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? ` i ${ones[n % 10]}` : "");
  if (n === 100) return "syen";
  if (n < 1000) return `${n < 200 ? "syento" : { 5: "kinyentos", 7: "setesyentos", 9: "nobesyentos" }[Math.floor(n / 100)] ?? `${ones[Math.floor(n / 100)]} syentos`}${n % 100 ? " " + spanish(n % 100) : ""}`;
  return `${n < 2000 ? "" : spanish(Math.floor(n / 1000)) + " "}mil${n % 1000 ? " " + spanish(n % 1000) : ""}`;
}

const written = (t) => t.replace(/\b([A-ZÑ])\.\s?(?=[A-ZÑ])/g, "$1 ").replace(/7.?Eleven/gi, "seven eleven").replace(/\bSto\.?\b/g, "Santo").replace(/\bSta\.?\b/g, "Santa").replace(/\bBrgy\.?/gi, "Barangay").replace(/\bM\.? ?Lhuillier\b/gi, "em loo ee yay").replace(/\bMcDo\b/g, "mac doe").replace(/\bDapi\b/g, "Dahpee").replace(/[’‘]/g, "'").replace(/&/g, " and ").replace(/[()"“”]/g, " ");

/** A sentence in, sounds out. */
export async function sounds(text, lang) {
  let t = written(text);
  if (lang !== "bis") t = t.replace(/(\d)\.(\d)/g, "$1 point $2");
  else t = t.replace(/(\d+)\.(\d+)/g, (_, a, b) => `${spanish(+a)} punto ${spanish(+b)}`).replace(/\d+/g, (n) => spanish(+n));
  let out = "", waiting = "";
  // English words are read together, so they flow into each other.
  const flush = async () => { const w = waiting.trim(); waiting = ""; if (w) out += " " + (await engine(w)).join(" ").replace(/r/g, "ɹ").replace(/x/g, "k").replace(/ɬ/g, "l").replace(/ʲ/g, "j").trim(); };
  for (const part of t.split(/([\p{L}\d'][\p{L}\d'-]*)/u)) {
    if (!part) continue;
    if (/^[\p{L}\d']/u.test(part)) {
      const lower = part === part.toLowerCase(), isLocal = lang === "bis" ? (lower || small[part.toLowerCase()] || stress[part.toLowerCase()] != null ? !english.has(part.toLowerCase()) : local(part)) : local(part) && (!lower || greetings.has(part));
      if (isLocal) { await flush(); out += " " + (lang === "bis" ? native(part) : soften(native(part))); } else waiting += " " + part;
    } else if (/[,.!?;:…]/.test(part)) { await flush(); out += part.match(/[,.!?;:…]/)[0]; }
  }
  await flush();
  return out.trim();
}
