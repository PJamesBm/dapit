import "server-only";
import { hashPassword } from "./auth";
import type { Query } from "./db";
import { monthlyPay } from "./pay";
import type { Attrs, PriceUnit } from "./types";

// Made-up people and places for practice mode (npm run practice). They never touch your real data.
export const samplePassword = "dapit-demo";
export const samplePeople = [
  { u: "maria", name: "Maria Ceniza", as: "Landlady with two dorms", verified: "Property owner", city: "Cebu City", town: "Carcar", school: "", work: "Ceniza Rooms", months: 14, bio: "I rent out rooms to students and new workers. Message me any time before 9 pm. Visits are always free." },
  { u: "jun", name: "Jun Abellana", as: "Runs Abellana Grill House", verified: "Business owner", city: "Cebu City", town: "Cebu City", school: "", work: "Abellana Grill House", months: 9, bio: "Third generation of our family at the grill." },
  { u: "tala", name: "Tala Villarin", as: "Hiring for Bright Kabayo Studio", verified: "Employer", city: "Mandaue", town: "Bogo", school: "", work: "Bright Kabayo Studio", months: 7, bio: "I read every application myself." },
  { u: "ana", name: "Ana Repollo", as: "Student looking for a room", verified: null, city: "Cebu City", town: "Dumaguete", school: "Studying in Talamban", work: "", months: 3, bio: "Second year student. I like quiet rooms and loud barbecue." },
  { u: "paolo", name: "Paolo Dy", as: "", verified: null, city: "Cebu City", town: "", school: "", work: "", months: 5, bio: "" },
  { u: "rica", name: "Rica Montebon", as: "Weekend food hunter", verified: null, city: "Cebu City", town: "Toledo", school: "", work: "", months: 8, bio: "" },
  { u: "admin", name: "Site Admin", as: "Keeps the site safe", verified: "Site team", city: "Cebu City", town: "", school: "", work: "", months: 15, bio: "" },
];

type S = [owner: string, kind: "eat" | "stay" | "work", title: string, area: string, lat: number, lng: number, min: number, max: number | null, unit: string, attrs: Attrs, about: string];
const list: S[] = [
  ["jun", "eat", "Abellana Grill House", "Capitol Site", 10.3151, 123.8932, 180, 350, "person", { cuisines: ["Barbecue", "Filipino"], service: ["Dine-in", "Takeout"], hours: "10 am to 11 pm" }, "Pork barbecue, chorizo and puso over real charcoal. Pay by the stick."],
  ["jun", "eat", "Lechon ni Tiyo Ben", "Guadalupe", 10.3219, 123.8862, 220, 600, "person", { cuisines: ["Lechon", "Filipino"], service: ["Dine-in", "Takeout", "Delivery"], hours: "9 am until sold out" }, "Lechon by the quarter kilo, stuffed with tanglad. Weekends run out by two."],
  ["rica", "eat", "Kusina sa Banilad", "Banilad", 10.3458, 123.9121, 85, 150, "person", { cuisines: ["Filipino"], service: ["Dine-in", "Takeout"], hours: "6 am to 8 pm" }, "Turo-turo with eight dishes a day. One ulam and rice is ₱85."],
  ["rica", "eat", "Sutukil Corner", "Mabolo", 10.3122, 123.9165, 300, 700, "person", { cuisines: ["Seafood", "Filipino"], service: ["Dine-in"], hours: "11 am to 10 pm" }, "Choose the fish, choose how it is cooked: grilled, in soup or raw in vinegar."],
  ["paolo", "eat", "Two Umbrellas Coffee", "Cebu IT Park", 10.3297, 123.9071, 130, 260, "person", { cuisines: ["Cafe", "Desserts"], service: ["Dine-in", "Takeout"], hours: "Open 24 hours" }, "Quiet upstairs, sockets at every table, and Wi-Fi that survives a video call."],
  ["paolo", "eat", "Ramen Otso", "Cebu IT Park", 10.3311, 123.9052, 290, 480, "person", { cuisines: ["Japanese"], service: ["Dine-in"], hours: "11 am to 2 am" }, "Eight seats, three broths. The miso is the one to get."],
  ["rica", "eat", "Gimbap Lane", "Talamban", 10.3667, 123.9162, 110, 240, "person", { cuisines: ["Korean"], service: ["Dine-in", "Takeout", "Delivery"], hours: "10 am to 9 pm" }, "Student-priced gimbap, tteokbokki and corn dogs."],
  ["paolo", "eat", "Noodle Republic of Apas", "Apas", 10.3381, 123.9029, 140, 320, "person", { cuisines: ["Chinese"], service: ["Dine-in", "Delivery"], hours: "10 am to 10 pm" }, "Hand-pulled beef noodles and steamed rice with toppings."],
  ["rica", "eat", "Halal Bites Lahug", "Lahug", 10.3262, 123.8991, 120, 280, "person", { cuisines: ["Halal", "Indian"], service: ["Dine-in", "Takeout", "Delivery"], hours: "9 am to 11 pm" }, "Biryani, kebab and roti."],
  ["paolo", "eat", "Green Kaldero", "Kasambagan", 10.3251, 123.9118, 160, 300, "person", { cuisines: ["Vegetarian"], service: ["Dine-in", "Takeout"], hours: "8 am to 7 pm" }, "Meat-free versions of dishes you grew up with. The sisig fools people."],
  ["jun", "eat", "Panaderia Sto. Niño", "Colon", 10.2972, 123.9001, 40, 120, "person", { cuisines: ["Bakery"], service: ["Takeout"], hours: "5 am to 8 pm" }, "Hot pan de sal at five, torta by nine."],
  ["paolo", "eat", "Forno Business Park", "Cebu Business Park", 10.3169, 123.9061, 450, 1100, "person", { cuisines: ["Italian"], service: ["Dine-in", "Delivery"], hours: "11 am to 11 pm" }, "Wood-fired pizza and handmade pasta. Book ahead on Fridays."],

  ["maria", "stay", "Ceniza Ladies Dorm", "Banilad", 10.3491, 123.9139, 3200, null, "month", { stayType: "Dorm", who: "women", furnished: true, includes: ["Water", "Wi-Fi", "Laundry"], depositMonths: 1, bedrooms: 1 }, "Four to a room with lockers and study desks. Curfew is 11 pm. Caretaker lives on site."],
  ["maria", "stay", "Studio with balcony", "Banilad", 10.3463, 123.9149, 11500, null, "month", { stayType: "Studio", who: "anyone", furnished: true, includes: ["Water", "Aircon", "Own bathroom", "Kitchen"], depositMonths: 2, bedrooms: 1, bathrooms: 1 }, "22 square meters on the third floor. Bring only your clothes."],
  ["maria", "stay", "Bedspace for men near the flyover", "Banilad", 10.3437, 123.9118, 2300, null, "month", { stayType: "Bedspace", who: "men", furnished: true, includes: ["Water", "Electricity", "Wi-Fi"], depositMonths: 1 }, "Lower bunk open now. Six to a room, two bathrooms."],
  ["maria", "stay", "Quiet room for a student", "Talamban", 10.3682, 123.9169, 4500, null, "month", { stayType: "Room", who: "anyone", furnished: true, includes: ["Water", "Wi-Fi"], depositMonths: 1, bedrooms: 1 }, "One room in a family house. Shared kitchen, no smoking."],
  ["paolo", "stay", "Two-bedroom apartment", "Talamban", 10.3719, 123.9187, 14000, null, "month", { stayType: "Apartment", who: "anyone", furnished: false, includes: ["Water", "Parking"], depositMonths: 2, bedrooms: 2, bathrooms: 1 }, "Good for a small family. Tricycle stop outside the gate."],
  ["maria", "stay", "Night-shift friendly dorm", "Apas", 10.3357, 123.9054, 4200, null, "month", { stayType: "Dorm", who: "anyone", furnished: true, includes: ["Water", "Electricity", "Wi-Fi", "Aircon"], depositMonths: 1 }, "Blackout curtains and no curfew. Ten minutes on foot to the offices."],
  ["paolo", "stay", "Condo studio", "Cebu IT Park", 10.3289, 123.9048, 19000, null, "month", { stayType: "Studio", who: "anyone", furnished: true, includes: ["Water", "Aircon", "Own bathroom", "Kitchen", "Wi-Fi"], depositMonths: 2, bedrooms: 1, bathrooms: 1 }, "Pool and gym in the building. Minimum six months."],
  ["paolo", "stay", "Family house with yard", "Guadalupe", 10.3248, 123.8821, 28000, null, "month", { stayType: "House", who: "anyone", furnished: false, includes: ["Parking"], depositMonths: 2, bedrooms: 3, bathrooms: 2 }, "Three bedrooms and a mango tree. Pets are fine."],
  ["maria", "stay", "Bedspace by the Capitol", "Capitol Site", 10.3179, 123.8908, 2500, null, "month", { stayType: "Bedspace", who: "women", furnished: true, includes: ["Water", "Wi-Fi"], depositMonths: 1 }, "Two beds left in a room of four."],
  ["paolo", "stay", "Room with own bathroom", "Mabolo", 10.3149, 123.9129, 6800, null, "month", { stayType: "Room", who: "anyone", furnished: true, includes: ["Water", "Own bathroom", "Aircon"], depositMonths: 1, bedrooms: 1, bathrooms: 1 }, "Submeter for electricity. Own key, own entrance."],

  ["tala", "work", "Junior web developer", "Cebu IT Park", 10.3306, 123.9079, 28000, 38000, "month", { company: "Bright Kabayo Studio", jobType: "Full-time", setup: "Hybrid", experience: "Fresh graduates welcome" }, "You will build small business websites with one senior developer beside you."],
  ["tala", "work", "Graphic design intern", "Cebu IT Park", 10.3318, 123.9066, 450, null, "day", { company: "Bright Kabayo Studio", hoursWeek: 24, jobType: "Internship", setup: "Hybrid", experience: "Student, any course" }, "Three months, three days a week. We sign school papers."],
  ["jun", "work", "Grill cook", "Capitol Site", 10.3154, 123.8926, 16000, 19000, "month", { company: "Abellana Grill House", jobType: "Full-time", setup: "On site", experience: "One year in a kitchen" }, "Six days a week with free meals. Tips are shared equally."],
  ["jun", "work", "Weekend server", "Guadalupe", 10.3214, 123.8867, 90, null, "hour", { company: "Lechon ni Tiyo Ben", hoursWeek: 14, jobType: "Part-time", setup: "On site", experience: "None needed" }, "Saturday and Sunday, eight to three. Good for students."],
  ["tala", "work", "Customer support, night shift", "Apas", 10.3363, 123.9061, 24000, 30000, "month", { company: "Paraluman Support", jobType: "Full-time", setup: "On site", experience: "Good spoken English" }, "Paid training for four weeks. Shuttle after midnight."],
  ["tala", "work", "Bookkeeper", "Cebu Business Park", 10.3186, 123.9044, 25000, 32000, "month", { company: "Tres Marias Trading", jobType: "Full-time", setup: "On site", experience: "Two years" }, "Monthly books and tax filing for three small shops."],
  ["paolo", "work", "Barista", "Cebu IT Park", 10.3294, 123.9074, 95, null, "hour", { company: "Two Umbrellas Coffee", hoursWeek: 30, jobType: "Part-time", setup: "On site", experience: "We will teach you" }, "Morning or graveyard shift. Free coffee, obviously."],
  ["maria", "work", "Dorm caretaker", "Banilad", 10.3488, 123.9133, 14000, null, "month", { company: "Ceniza Rooms", jobType: "Full-time", setup: "On site", experience: "References needed" }, "Live in, with your own room and meals."],
  ["tala", "work", "Math tutor for Grade 9", "Talamban", 10.3701, 123.9159, 300, null, "hour", { company: "Private family", hoursWeek: 6, jobType: "Part-time", setup: "On site", experience: "Has taught before" }, "Two afternoons a week."],
  ["tala", "work", "Event crew for one day", "Mabolo", 10.3131, 123.9151, 900, null, "day", { company: "Salida Events", jobType: "One-time", setup: "On site", experience: "Can lift 20 kg" }, "Setup at noon, pack down at midnight. Dinner included."],
];

const said: [who: string, title: string, stars: number, text: string][] = [
  ["ana", "Kusina sa Banilad", 5, "Full lunch for less than a hundred. The monggo on Fridays is worth the line."],
  ["paolo", "Kusina sa Banilad", 4, "Go early, the good dishes are gone by one."],
  ["ana", "Gimbap Lane", 4, "Cheap and filling between classes."],
  ["rica", "Abellana Grill House", 5, "Smoky, sticky, and the vinegar dip is perfect."],
  ["ana", "Abellana Grill House", 5, "Took my parents here. They ordered twice."],
  ["paolo", "Abellana Grill House", 4, "Full by seven, so come at six."],
  ["rica", "Two Umbrellas Coffee", 4, "Good for working. The coffee is only fine."],
  ["ana", "Ramen Otso", 5, "Small, slow, and worth it."],
  ["paolo", "Lechon ni Tiyo Ben", 5, "The skin. That is the review."],
  ["ana", "Panaderia Sto. Niño", 5, "Hot bread before my first jeepney."],
  ["rica", "Forno Business Park", 3, "Nice pizza, but the wait was an hour."],
  ["ana", "Halal Bites Lahug", 4, "Big servings of biryani."],
  ["ana", "Quiet room for a student", 5, "I stayed one semester. Really is quiet."],
  ["rica", "Ceniza Ladies Dorm", 4, "Clean, strict with curfew. The desks are a big help."],
];

export async function addSamples(q: Query) {
  if ((await q("select 1 from users limit 1")).length) return;
  const hash = await hashPassword(samplePassword);
  const ids: Record<string, string> = {};
  for (const p of samplePeople) {
    const joined = new Date(Date.now() - p.months * 30.4 * 86400_000).toISOString();
    const [{ id }] = await q<{ id: string }>(
      `insert into users (username, email, password_hash, name, role, headline, bio, city, hometown, school, workplace, verified_as, created_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning id`,
      [p.u, `${p.u}@example.com`, hash, p.name, p.u === "admin" ? "admin" : "user", p.as, p.bio, p.city, p.town, p.school, p.work, p.verified, joined]);
    ids[p.u] = id;
    await q("insert into events (user_id, type, created_at) values ($1,'joined',$2)", [id, joined]);
    if (p.verified) await q("insert into events (user_id, type, detail, created_at) values ($1,'verified',$2,$3)", [id, p.verified, new Date(+new Date(joined) + 9 * 86400_000).toISOString()]);
  }
  const listing: Record<string, string> = {};
  for (const [i, [o, kind, title, area, lat, lng, min, max, unit, attrs, about]] of list.entries()) {
    const when = new Date(Date.now() - (i * 1.7 + 1) * 86400_000).toISOString();
    const [{ id }] = await q<{ id: string }>(
      `insert into listings (owner_id, kind, title, description, area, lat, lng, pub_lat, pub_lng, price_min, price_max, price_unit, price_sort, attrs, source, created_at, updated_at)
       values ($1,$2,$3,$4,$5,$6,$7,$6,$7,$8,$9,$10,$11,$12,'sample',$13,$13) returning id`,
      [ids[o], kind, title, about, `${area}, Cebu City`, lat, lng, min, max, unit, Math.round(monthlyPay(min, unit as PriceUnit, attrs.jobType, attrs.hoursWeek)), JSON.stringify(attrs), when]);
    listing[title] = id;
  }
  for (const [who, title, stars, text] of said) await q("insert into reviews (author_id, listing_id, rating, body) values ($1,$2,$3,$4)", [ids[who], listing[title], stars, text]);
  await q(`update listings l set rating_avg = r.a, rating_count = r.n from (select listing_id, avg(rating)::float8 a, count(*)::int n from reviews where listing_id is not null group by 1) r where r.listing_id = l.id`);
  for (const [who, about, stars, text] of [["ana", "maria", 5, "Answered every question and gave a receipt for the deposit."], ["rica", "maria", 4, "Fair and quick to fix things."], ["ana", "jun", 5, "Friendly, even on a full Saturday."], ["paolo", "tala", 5, "Clear about pay from the first message."]] as const)
    await q("insert into reviews (author_id, subject_id, rating, body) values ($1,$2,$3,$4)", [ids[who], ids[about], stars, text]);

  // Ana's saved places and tastes, so "For you" has something to work with.
  await q("insert into places (user_id, kind, label, lat, lng) values ($1,'school','School',10.3664,123.9140), ($1,'home','Home',10.3471,123.9126)", [ids.ana]);
  await q("update users set prefs = $2 where id = $1", [ids.ana, JSON.stringify({ cuisines: ["Korean", "Barbecue", "Filipino"], mealBudget: 200, rentBudget: 5000, minSalary: null, jobTypes: ["Part-time", "Internship"], maxKm: 1.5 })]);
  const [{ id: chat }] = await q<{ id: string }>("insert into conversations (listing_id, starter_id, other_id, starter_read_at) values ($1,$2,$3,'epoch') returning id", [listing["Quiet room for a student"], ids.ana, ids.maria]);
  for (const [who, text, min] of [["ana", "Good afternoon po! Is the room still open for January?", 190], ["maria", "Yes, still open. You can see it any day after 4 pm. No payment needed to visit.", 150]] as const)
    await q("insert into messages (conversation_id, sender_id, body, created_at) values ($1,$2,$3,$4)", [chat, ids[who], text, new Date(Date.now() - min * 60_000).toISOString()]);
}

/* ---- Added in version 2: more rooms, and street notes ---- */
const list2: S[] = [
  ["paolo", "stay", "Studio above a bakery", "Banilad", 10.3502, 123.9122, 9500, null, "month", { stayType: "Studio", who: "anyone", furnished: true, includes: ["Water", "Own bathroom", "Kitchen"], depositMonths: 1, bedrooms: 1, bathrooms: 1 }, "Smells like bread at five in the morning. Stairs only."],
  ["paolo", "stay", "Boarding house for students", "Talamban", 10.3661, 123.9152, 2800, null, "month", { stayType: "Dorm", who: "anyone", furnished: true, includes: ["Water", "Wi-Fi"], depositMonths: 1 }, "Three to a room. Quiet hours after ten."],
  ["rica", "stay", "Ladies bedspace with aircon", "Lahug", 10.3271, 123.8997, 3600, null, "month", { stayType: "Bedspace", who: "women", furnished: true, includes: ["Water", "Electricity", "Aircon", "Wi-Fi"], depositMonths: 1 }, "Four beds, one free. Keypad gate."],
  ["rica", "stay", "Small room, own entrance", "Lahug", 10.3249, 123.8969, 5200, null, "month", { stayType: "Room", who: "anyone", furnished: false, includes: ["Water"], depositMonths: 1, bedrooms: 1 }, "Bare room with a sink. Good for one person."],
  ["paolo", "stay", "Room in a shared apartment", "Kasambagan", 10.3238, 123.9109, 6000, null, "month", { stayType: "Room", who: "anyone", furnished: true, includes: ["Water", "Wi-Fi", "Kitchen", "Laundry"], depositMonths: 1, bedrooms: 1 }, "Two flatmates who both work days."],
  ["rica", "stay", "Room with a view of the hills", "Apas", 10.3392, 123.9021, 5500, null, "month", { stayType: "Room", who: "anyone", furnished: true, includes: ["Water", "Wi-Fi"], depositMonths: 1, bedrooms: 1 }, "Top floor, so it gets warm at noon."],
  ["paolo", "stay", "Brand new room, move in today", "Lahug", 10.3281, 123.8978, 1900, null, "month", { stayType: "Room", who: "anyone", furnished: true, includes: ["Water", "Electricity", "Wi-Fi", "Aircon", "Own bathroom"], depositMonths: 3, bedrooms: 1, bathrooms: 1 }, "Everything included. Reserve now, many are asking."],
  ["jun", "eat", "Carinderia ni Manang Belen", "Lahug", 10.3258, 123.8974, 70, 120, "person", { cuisines: ["Filipino"], service: ["Dine-in", "Takeout"], hours: "6 am to 7 pm" }, "Two ulam and rice for ninety. Soup is free."],
  ["rica", "eat", "Siomai sa Tisa Express", "Apas", 10.3366, 123.9049, 60, 110, "person", { cuisines: ["Chinese"], service: ["Takeout"], hours: "10 am to midnight" }, "Siomai, puso and chili garlic."],
  ["jun", "eat", "Puso and Barbecue Stand", "Cebu IT Park", 10.3288, 123.9069, 95, 180, "person", { cuisines: ["Barbecue"], service: ["Takeout"], hours: "5 pm to 2 am" }, "Two sticks and two puso feeds one hungry person."],
  ["jun", "eat", "Lutong Bahay Mabolo", "Mabolo", 10.3142, 123.9141, 80, 140, "person", { cuisines: ["Filipino"], service: ["Dine-in", "Takeout"], hours: "7 am to 8 pm" }, "Menu changes daily. Ask for the pork humba."],
];
const notes: [who: string, kind: string, lat: number, lng: number, text: string, yes: string[]][] = [
  ["ana", "flood", 10.3449, 123.9126, "Knee deep after an hour of hard rain. Walk on the school side.", ["rica", "paolo", "jun"]],
  ["rica", "dark", 10.3504, 123.9147, "Two street lamps are out.", ["ana"]],
  ["ana", "ride", 10.3674, 123.9158, "Jeepneys stop here even when full. Go before 6:30.", ["rica", "paolo"]],
  ["paolo", "noise", 10.3302, 123.9058, "Bars until 3 am from Thursday to Saturday.", ["ana", "tala"]],
  ["rica", "signal", 10.3371, 123.9038, "Every network works well here.", []],
  ["paolo", "water", 10.3256, 123.8985, "Weak from 6 to 9 in the morning on upper floors.", ["rica"]],
  ["jun", "tip", 10.3161, 123.8921, "Free water refill at the barangay hall.", ["ana"]],
  ["tala", "calm", 10.3692, 123.9181, "Quiet even on weekends.", ["ana"]],
];

export async function addMoreSamples(q: Query) {
  const people = await q<{ id: string; username: string }>("select id, username from users where email like '%@example.com'");
  const ids = Object.fromEntries(people.map((p) => [p.username, p.id]));
  // Only for a database that has the sample people and has not been given these yet.
  if (!["maria", "jun", "tala", "ana", "paolo", "rica"].every((u) => ids[u]) || (await q("select 1 from listings where source = 'sample' and title = $1", [list2[0][2]])).length) return;
  for (const [i, [o, kind, title, area, lat, lng, min, max, unit, attrs, about]] of list2.entries())
    await q(`insert into listings (owner_id, kind, title, description, area, lat, lng, pub_lat, pub_lng, price_min, price_max, price_unit, price_sort, attrs, source, created_at, updated_at)
      values ($1,$2,$3,$4,$5,$6,$7,$6,$7,$8,$9,$10,$8,$11,'sample',$12,$12)`, [ids[o], kind, title, about, `${area}, Cebu City`, lat, lng, min, max, unit, JSON.stringify(attrs), new Date(Date.now() - (i + 1) * 40 * 3600_000).toISOString()]);
  // Databases made with version 1 do not have the hours yet.
  for (const [, kind, title, , , , min, , unit, attrs] of list) if (kind === "work" && attrs.hoursWeek)
    await q("update listings set attrs = attrs || $2::jsonb, price_sort = $3 where source = 'sample' and title = $1", [title, JSON.stringify({ hoursWeek: attrs.hoursWeek }), Math.round(monthlyPay(min, unit as PriceUnit, attrs.jobType, attrs.hoursWeek))]);
  for (const [who, kind, lat, lng, text, yes] of notes) {
    const [{ id }] = await q<{ id: string }>("insert into notes (author_id, kind, body, lat, lng, yes, created_at) values ($1,$2,$3,$4,$5,$6, now() - interval '6 days') returning id", [ids[who], kind, text, lat, lng, yes.length]);
    for (const v of yes) await q("insert into note_votes (note_id, user_id, still_true) values ($1,$2,true)", [id, ids[v]]);
  }
}

// Older versions put the made-up people into your normal local database. This takes them out again,
// with everything that belongs to them. It only looks for the exact sample accounts and sample listings.
export async function removeSamples(q: Query) {
  await q("delete from listings where source = 'sample'");
  await q("delete from users where email = any($1::text[])", [samplePeople.map((p) => `${p.u}@example.com`)]);
  // Someone must be able to open the Admin page on your own PC: the oldest account that is left.
  await q("update users set role = 'admin' where id = (select id from users where status = 'active' order by created_at limit 1) and not exists (select 1 from users where role = 'admin' and status = 'active')");
}
