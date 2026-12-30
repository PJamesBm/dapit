import type { Query } from "./db";

// Real places in Cebu that people love, so the map is never empty.
// Locations come from Wikipedia (December 2026). The short descriptions are our own. "hook" is the short line under the name.
// The photos are free ones from Wikimedia. Their licenses ask us to name the photographer, so Dapit shows the credit.
// The files are in public/places, made smaller. The names below are only for the link to the original.
const list: [id: string, title: string, area: string, lat: number, lng: number, about: string, hook: string][] = [
  ["1834206", "Magellan's Cross", "Downtown, Cebu City", 10.293544, 123.901953, "The cross that marks the arrival of Magellan's expedition in 1521. It stands in a small chapel with a painted ceiling, a few steps from the Basilica.", "Where 1521 began"],
  ["30862912", "Basilica del Santo Niño", "Downtown, Cebu City", 10.293889, 123.901389, "Home of the Santo Niño, the small figure of the Child Jesus that Cebu celebrates every January at Sinulog.", "Home of the Santo Niño"],
  ["1834175", "Fort San Pedro", "Downtown, Cebu City", 10.292222, 123.905833, "A three-sided stone fort by the port, from Spanish times. You can walk on top of the walls.", "Walk on the old walls"],
  ["84334144", "Temple of Leah", "Busay, Cebu City", 10.368914, 123.873336, "A grand temple in the hills that a husband built in memory of his wife. Come late in the afternoon for the view of the city lights.", "City lights at dusk"],
  ["16946328", "Cebu Taoist Temple", "Lahug, Cebu City", 10.3338, 123.8877, "Dragons, red roofs and quiet stairs above the city. Dress modestly, it is a place of worship.", "Dragons and a view"],
  ["9904993", "Colon Street", "Downtown, Cebu City", 10.296744, 123.899014, "Known as the oldest street in the Philippines. Loud, busy and full of bargains.", "The oldest street"],
  ["24506289", "Carbon Market", "Downtown, Cebu City", 10.2914, 123.8989, "The big public market of Cebu: fruit, flowers, dried fish, baskets, everything. Go early in the morning.", "Go hungry, go early"],
  ["65501344", "Heritage of Cebu Monument", "Parian, Cebu City", 10.298889, 123.903639, "The history of Cebu in one giant sculpture, from the Battle of Mactan onward.", "History in one sculpture"],
  ["82015873", "Yap-San Diego House", "Parian, Cebu City", 10.29927, 123.90394, "One of the oldest houses in the city, made of coral stone and wood, and still full of old furniture.", "Coral stone and wood"],
  ["14570583", "National Museum, Cebu", "Downtown, Cebu City", 10.291667, 123.904444, "Cebu's branch of the National Museum, in the old customs house near the port.", "In the old customs house"],
  ["68278326", "Plaza Independencia", "Downtown, Cebu City", 10.292917, 123.905556, "A shady old plaza beside Fort San Pedro. Good for a slow walk before sunset.", "Shade before sunset"],
  ["12887854", "Cebu Metropolitan Cathedral", "Downtown, Cebu City", 10.295814, 123.902869, "The main church of the Archdiocese of Cebu, with a thick stone front.", "Thick walls, quiet inside"],
  ["24803862", "Cebu Provincial Capitol", "Capitol Site, Cebu City", 10.316697, 123.890761, "The white dome at the end of Osmeña Boulevard, with the hills behind it.", "The white dome"],
  ["16895560", "Ayala Center Cebu", "Cebu Business Park, Cebu City", 10.317778, 123.905, "A mall around a green garden, where many people meet up.", "A mall with a garden"],
  ["6987714", "Cebu IT Park", "Lahug, Cebu City", 10.3304, 123.9074, "Offices by day, food and lights by night. It hardly sleeps.", "Awake all night"],
  ["31875459", "SM Seaside City", "South Road Properties, Cebu City", 10.280389, 123.881833, "A huge round mall by the sea, with wind from the water.", "Round, and by the sea"],
];

const photos: Record<string, [file: string, by: string, license: string]> = {
  "1834206": ["1/17/Magellan%27s_Cross_2024-07-05.jpg", "LMP 2001", "CC BY-SA 4.0"],
  "30862912": ["0/08/Basilica_del_Santo_Ni%C3%B1o_2024-07-05.jpg", "LMP 2001", "CC BY-SA 4.0"],
  "1834175": ["a/ae/Fort_San_Pedro%2C_Cebu-City_%2849063919082%29.jpg", "xiquinhosilva", "CC BY 2.0"],
  "84334144": ["d/d4/Temple_of_Leah_2025-08-24_014.jpg", "Martin Michlmayr", "CC BY-SA 4.0"],
  "16946328": ["3/3f/Taoist_Temple%2C_Cebu.jpg", "Neigo Genetiano", "CC BY-SA 4.0"],
  "9904993": ["0/0f/Colon_Street-Osme%C3%B1a_Boulevard_intersection_close-up_%28Cebu_City%3B_09-05-2022%29.jpg", "Patrickroque01", "CC BY-SA 4.0"],
  "24506289": ["f/f8/Carbon_Market_%28MC_Briones%2C_Cebu_City%3B_01-21-2023%29.jpg", "Patrickroque01", "CC BY-SA 4.0"],
  "65501344": ["5/53/Heritage_of_Cebu_monument.jpg", "Headshop5", "CC0"],
  "82015873": ["5/5f/Yap-San_Diego_Ancestral_House_20260113_02.jpg", "西安兵马俑", "CC BY-SA 4.0"],
  "14570583": ["2/28/National_Museum_of_the_Philippines_in_Cebu%2C_Jan_2024.jpg", "Ralff Nestor Nacor", "CC BY-SA 4.0"],
  "68278326": ["a/ac/Fort_San_Pedro%2C_Plaza_Independencia%2C_Cebu_Port_Pier_1_drone_%28MJ_Cuenco_Avenue%2C_Cebu_City%3B_01-16-2026%29.jpg", "Patrickroque01", "CC BY-SA 4.0"],
  "12887854": ["8/89/Cebu_Cathedral_2024-07-07.jpg", "LMP 2001", "CC BY-SA 4.0"],
  "24803862": ["9/94/Cebu_Capitol_Compund.jpg", "Andrewhaimerl", "CC BY-SA 4.0"],
  "16895560": ["en:9/96/Ayala_Center_Cebu_%282024-04-09%29.jpg", "PaulGorduiz106", "CC BY 4.0"],
  "6987714": ["d/d6/Cebu_IT_Park_top_view_Padrigas_%28Lahug%2C_Cebu_City%3B_01-09-2024%29.jpg", "Patrickroque01", "CC BY-SA 4.0"],
  "31875459": ["en:b/be/SM_Seaside_City_FPV_Drone_Video_4K_0-31.jpg", "KSCRC", "CC BY-SA 3.0"],
};
function photoOf(id: string) {
  const p = photos[id];
  if (!p) return undefined;
  const wiki = p[0].startsWith("en:") ? "en" : "commons", path = p[0].replace("en:", ""), name = path.split("/").pop()!;
  return { src: `/places/${id}.jpg`, by: p[1], license: p[2], page: `https://${wiki === "en" ? "en.wikipedia" : "commons.wikimedia"}.org/wiki/File:${name}` };
}

export async function addFavorites(q: Query) {
  const params: unknown[] = [], rows = list.map(([id, title, area, lat, lng, about, hook], i) => {
    const n = params.push(`wiki:${id}`, title, about, area, lat, lng, JSON.stringify({ photo: photoOf(id), extra: { hook, rank: String(i + 1).padStart(2, "0") } }));
    return `('spot','curated','person',$${n - 6}::text,$${n - 5}::text,$${n - 4}::text,$${n - 3}::text,$${n - 2}::float8,$${n - 1}::float8,$${n - 2}::float8,$${n - 1}::float8,$${n}::jsonb)`;
  });
  // "do nothing" keeps your changes: if an admin removed one of these, it stays removed.
  await q(`insert into listings (kind, source, price_unit, source_ref, title, description, area, lat, lng, pub_lat, pub_lng, attrs) values ${rows.join(",")} on conflict (source_ref) do nothing`, params);
  // Databases from before there were photos get them now. A photo you chose yourself is left alone.
  await q(`update listings l set attrs = l.attrs || jsonb_build_object('photo', p.value) from jsonb_each($1::jsonb) p
    where l.source_ref = p.key and l.source = 'curated' and not (l.attrs ? 'photo')`, [JSON.stringify(Object.fromEntries(Object.keys(photos).map((id) => [`wiki:${id}`, photoOf(id)])))]);
}
