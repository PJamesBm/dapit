// EVERYTHING DAPIT CAN HOLD.
// To add a new kind of thing (say "Classes" or "Lost and found"), add ONE entry here.
// The buttons on the map, the search, the posting form, the pins and the details page all read this list.

export type PriceUnit = "person" | "month" | "day" | "hour" | "once";
type Extra = { name: string; label: string; hint?: string; type?: "text" | "date"; options?: string[] };
export type KindInfo = {
  sign: string; // the short word on the button above the map
  one: string; // "Room or property"
  many: string; // "rooms"
  icon: string; // a line drawing on a 24 by 24 grid (an SVG path)
  price: string; // label above the price box
  units: PriceUnit[];
  needsPrice: boolean;
  range: boolean; // can it have a "from ... to" price?
  openReviews: boolean; // may anyone signed in review it, or only people who talked with the owner?
  hideSpot: boolean; // offer to hide the exact address?
  titleHint: string;
  aboutHint: string;
  done: string; // the word for "no longer available"
  ask: string; // the message button
  safety?: string;
  extras: Extra[]; // extra boxes for kinds that need no special code
  words: string; // what people type when they want this (English, Bisaya, Tagalog)
};

const info = {
  spot: {
    sign: "Places", icon: "M4 20h16M6 20v-9M10 20v-9M14 20v-9M18 20v-9M3 11h18L12 4z", one: "Place to visit", many: "places to visit", price: "Entrance fee", units: ["person"], needsPrice: false, range: false, openReviews: true, hideSpot: false,
    titleHint: "Lookout over the city", aboutHint: "What makes it special, and when is the best time to go?", done: "Closed", ask: "Message",
    extras: [{ name: "hours", label: "Opening hours" }],
    words: "visit|tourist|spot|spots|attraction|attractions|landmark|landmarks|sightseeing|sights|museum|view|views|overlooking|suroy|laag|laagan|pasyalan|gala",
  },
  eat: {
    sign: "Food", icon: "M7 3v7a2 2 0 0 0 4 0V3M9 12v9M9 3v5M17 3c-2 1-3 4-3 7v3h3M17 3v18", one: "Food place", many: "food places", price: "Typical price per person", units: ["person"], needsPrice: true, range: true, openReviews: true, hideSpot: false,
    titleHint: "Name of the place", aboutHint: "What should people order?", done: "Closed", ask: "Message", extras: [],
    words: "eat|food|foods|restaurant|restaurants|resto|carinderia|eatery|kaon|kaonan|kan-anan|pagkaon|kainan|lunch|dinner|breakfast|snacks|pamahaw|paniudto|panihapon|merienda|hungry|gutom",
  },
  stay: {
    sign: "Rooms", icon: "M3 19v-9M21 19v-5a3 3 0 0 0-3-3h-8v5M3 16h18M6.5 13a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z", one: "Room or property", many: "rooms", price: "Monthly rent", units: ["month"], needsPrice: true, range: false, openReviews: false, hideSpot: true,
    titleHint: "Quiet room near the university", aboutHint: "House rules, nearby stops, what is and is not included.", done: "Taken", ask: "Message owner",
    safety: "Visit the room, meet the owner, and get a signed receipt. Never send a reservation fee for a place you have not seen.", extras: [],
    words: "stay|rent|rental|rentals|for rent|property|properties|boarding house|boarding|lodging|abang|abangan|paupahan|puy-anan|puyanan",
  },
  work: {
    sign: "Jobs", icon: "M4 8h16v11H4zM9 8V5h6v3M4 13h16", one: "Job", many: "jobs", price: "Pay from", units: ["month", "day", "hour"], needsPrice: true, range: true, openReviews: false, hideSpot: false,
    titleHint: "Weekend barista", aboutHint: "Daily tasks, schedule, and how to apply.", done: "Filled", ask: "Message employer",
    safety: "Real employers do not charge for applications, training or uniforms. Meet at the actual workplace.", extras: [],
    words: "job|jobs|work|hiring|vacancy|vacancies|career|careers|employer|trabaho|trabahoan|panarbaho",
  },
  service: {
    sign: "Services", icon: "M14.5 6.5a4 4 0 0 1 5-1l-2.5 2.5 1 2 2 1 1-1a4 4 0 0 1-5.5 3.5L8 21l-3-3 7.5-7.5a4 4 0 0 1 2-4z", one: "Service", many: "services", price: "Starts at", units: ["once", "hour", "day"], needsPrice: false, range: true, openReviews: false, hideSpot: false,
    titleHint: "Aircon cleaning and repair", aboutHint: "What you do, which areas you go to, and how long it takes.", done: "Not available", ask: "Message",
    safety: "Agree on the price in writing before the work starts, and pay when it is done.",
    extras: [{ name: "offers", label: "Kind of service", options: ["Repair", "Cleaning", "Laundry", "Tutoring", "Beauty", "Moving", "Transport", "Printing", "Health", "Other"] }, { name: "hours", label: "Available hours" }],
    words: "service|services|repair|repairs|cleaning|cleaner|laundry|labada|tutor|tutoring|tutorial|plumber|electrician|salon|haircut|mover|movers|lipat|printing|ayo",
  },
  shop: {
    sign: "Shops", icon: "M4 9l1.5-5h13L20 9M4 9a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0A2.7 2.7 0 0 0 20 9M5.5 12v8h13v-8", one: "Shop or business", many: "shops and businesses", price: "Prices start at", units: ["once"], needsPrice: false, range: true, openReviews: true, hideSpot: false,
    titleHint: "Corner bookstore", aboutHint: "What you sell, and what people come back for.", done: "Closed", ask: "Message",
    extras: [{ name: "hours", label: "Opening hours" }],
    words: "shop|shops|shopping|store|stores|tindahan|business|businesses|mall|malls",
  },
  event: {
    sign: "Events", icon: "M5 6h14v14H5zM5 10h14M9 3v4M15 3v4", one: "Event", many: "events", price: "Ticket price", units: ["person"], needsPrice: false, range: true, openReviews: true, hideSpot: false,
    titleHint: "Saturday night market", aboutHint: "What happens, who it is for, and what to bring.", done: "Finished", ask: "Message",
    extras: [{ name: "when", label: "Day", type: "date" }, { name: "hours", label: "Time" }],
    words: "event|events|concert|gig|party|fiesta|bazaar|workshop|tournament|kalingawan|salida",
  },
} satisfies Record<string, KindInfo>;

export type Kind = keyof typeof info;
export const kinds: Record<Kind, KindInfo> = info;
export const kindList = Object.keys(info) as Kind[];
export const isKind = (s: unknown): s is Kind => typeof s === "string" && Object.hasOwn(info, s);
