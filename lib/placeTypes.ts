// What kinds of places the big list has, in words people use, and how each one looks on the map.
export type Group = "food" | "cafe" | "bar" | "hotel" | "shop" | "mall" | "health" | "school" | "church" | "nature" | "sight" | "money" | "fuel" | "travel" | "public" | "sport" | "office";
type Info = { icon: string; weight: number; kind: "eat" | "spot" | "shop" | "service"; match: RegExp };

// The first one that matches wins, so the exact ones come first. "weight" is how much it stands out on the map.
export const groups: Record<Group, Info> = {
  mall: { icon: "M5 8h14l-1 12H6zM9 11V7a3 3 0 0 1 6 0v4", weight: 30, kind: "shop", match: /shopping_mall/ },
  fuel: { icon: "M5 20V5h8v15M4 20h10M7 9h4M13 12h3v5a1.5 1.5 0 0 0 3 0V9l-3-3", weight: 12, kind: "shop", match: /gas_station|fueling/ },
  money: { icon: "M4 9l8-5 8 5M5 9h14M6 9v8M10 9v8M14 9v8M18 9v8M4 19h16", weight: 8, kind: "shop", match: /^bank|\batm\b|credit_union|financial|money_transfer|pawn/ },
  cafe: { icon: "M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10h2a2 2 0 0 1 0 5h-2M9 3v3M12 3v3", weight: 9, kind: "eat", match: /cafe|coffee|smoothie|juice|tea_/ },
  bar: { icon: "M5 5h14l-7 8zM12 13v6M8 20h8", weight: 6, kind: "eat", match: /\bbar\b|_bar\b|lounge|dance_club|nightlife|brewery|winery|distillery|alcoholic_beverage/ },
  food: { icon: "M8 3v7M5.5 3v4.5a2.5 2.5 0 0 0 5 0V3M8 10v11M17 3c-2 1-3 4-3 7v3h3M17 3v18", weight: 8, kind: "eat", match: /restaurant|eatery|food|bakery|dessert|donut|ice_cream|pizz|diner/ },
  hotel: { icon: "M3 19V7M21 19v-5a3 3 0 0 0-3-3h-8v5M3 16h18M6.5 13a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z", weight: 12, kind: "shop", match: /hotel|lodg|resort|\binn\b|hostel|bed_and_breakfast|campground|condominium|apartment/ },
  health: { icon: "M12 5v14M5 12h14", weight: 11, kind: "shop", match: /hospital|clinic|health|pharmac|drug_store|dental|medic|surgery|doctor|diagnostic|care_facility|perinatal|emergency/ },
  school: { icon: "M3 9l9-4 9 4-9 4zM7 11v5c3 2 7 2 10 0v-5M21 9v6", weight: 14, kind: "shop", match: /school|college|university|education|learning|campus|library|tutoring/ },
  church: { icon: "M12 3v6M9.5 5.5h5M6 20v-7l6-4 6 4v7zM10.5 20v-4h3v4", weight: 12, kind: "spot", match: /worship|church|mosque|temple|religious/ },
  nature: { icon: "M12 3l5 7h-3l4 6H6l4-6H7zM12 16v5", weight: 14, kind: "spot", match: /park$|^park|beach|mountain|waterfall|river|lake|nature|garden|trail|island|forest|hot_springs|playground|zoo|aquarium|campsite|plaza/ },
  sight: { icon: "M4 20h16M6 20v-9M10 20v-9M14 20v-9M18 20v-9M3 11h18L12 4z", weight: 13, kind: "spot", match: /museum|historic|monument|castle|fort$|gallery|landmark|attraction|theat|cultural|lighthouse|sculpture|stadium|amusement|casino|arcade|entertainment|cinema|music_venue/ },
  travel: { icon: "M6 16V6a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v10zM6 11h12M8 16v3M16 16v3M9 13.5h.01M15 13.5h.01", weight: 14, kind: "shop", match: /airport|pier|transit|transport|train|bus_|parking|marina|taxi|bridge|ferry/ },
  public: { icon: "M5 21V4M5 5h12l-3 4 3 4H5", weight: 10, kind: "shop", match: /government|police|fire_station|court|embassy|military|jail|prison|community|civic|public_|social|post_office|political/ },
  sport: { icon: "M4 9v6M7 6v12M17 6v12M20 9v6M7 12h10", weight: 6, kind: "shop", match: /gym|sport|fitness|swimming|golf|recreation|skat|yoga|martial/ },
  shop: { icon: "M4 9l1.5-5h13L20 9M4 9a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0A2.7 2.7 0 0 0 20 9M5.5 12v8h13v-8", weight: 5, kind: "shop", match: /store|shop|market|warehouse_club|dealer|retail|supplier|wholesal|boutique/ },
  office: { icon: "M4 8h16v11H4zM9 8V5h6v3M4 13h16", weight: 3, kind: "service", match: /./ },
};
export const groupList = Object.keys(groups) as Group[];
export const groupOf = (type: string): Group => groupList.find((g) => groups[g].match.test(type)) ?? "office";

// "fast_food_restaurant" becomes "Fast food restaurant".
const better: Record<string, string> = { christian_place_of_worship: "Church", place_of_worship: "Place of worship", place_of_learning: "School", atm: "ATM", lodging: "Place to stay", personal_or_beauty_service: "Beauty and personal care", casual_eatery: "Eatery", historic_site: "Historic site", pharmacy_and_drug_store: "Pharmacy", bank_or_credit_union: "Bank", hardware_home_and_garden_store: "Hardware and home", corporate_or_business_office: "Office", geographic_entities: "Place", shopping: "Shop", auto_dealer: "Car dealer", food_and_drink: "Food and drink", catholic_church: "Catholic church" };
export const typeLabel = (type: string) => { if (!type) return "Place"; if (better[type]) return better[type]; const s = type.replace(/_/g, " ").replace(/\bb2b\b/g, "business").trim(); return s[0].toUpperCase() + s.slice(1); };

// "Botika near me" is about a kind of place, not about a name. These are the words for it, in English, Bisaya and Tagalog.
export const wanted: [RegExp, RegExp, string][] = [
  [/^(hotels?|pension(?: house)?|resorts?|inns?|motels?|hostels?|places? to stay|katulganan)$/, /hotel|resort|\binn\b|hostel|bed_and_breakfast|lodg/, "Hotels"],
  [/^(pharmac(?:y|ies)|drug ?stores?|botika|parmasya)$/, /pharmac|drug_store/, "Pharmacies"],
  [/^(atms?|banks?(?: and atms?)?|atms? and banks?|bangko)$/, /^bank|\batm\b|credit_union/, "Banks and ATMs"],
  [/^(gas(?:oline)?(?: stations?)?|gasolinahan|petrol|fuel)$/, /gas_station|fueling/, "Gas stations"],
  [/^(hospitals?|ospital|tambalanan)$/, /hospital|emergency/, "Hospitals"],
  [/^(clinics?|klinika|doctors?|doktor)$/, /clinic|medical|doctor|outpatient/, "Clinics"],
  [/^(dentists?|dental(?: clinics?)?|dentista)$/, /dental|dentist/, "Dentists"],
  [/^(schools?|eskwelahan|eskuylahan|paaralan|tulunghaan)$/, /school|college|university|place_of_learning/, "Schools"],
  [/^(universit(?:y|ies)|colleges?|unibersidad)$/, /university|college/, "Universities"],
  [/^(church(?:es)?|simbahan)$/, /worship|church/, "Churches"],
  [/^(malls?|shopping malls?)$/, /shopping_mall|department_store/, "Malls"],
  [/^(shops?|stores?|tindahan)$/, /store|shop/, "Shops"],
  [/^(supermarkets?|grocer(?:y|ies)|grocery stores?|merkado|palengke|markets?)$/, /supermarket|grocer|market|warehouse_club|food_and_beverage_store/, "Groceries and markets"],
  [/^(convenience stores?|sari-?sari(?: stores?)?)$/, /convenience/, "Convenience stores"],
  [/^(hardware(?: stores?)?)$/, /hardware/, "Hardware stores"],
  [/^(beach(?:es)?|baybay|dagat)$/, /beach/, "Beaches"],
  [/^(parks?|parke|plaza|playgrounds?)$/, /park$|^park|plaza|playground/, "Parks"],
  [/^(waterfalls?|falls|busay)$/, /waterfall/, "Waterfalls"],
  [/^(gyms?|fitness)$/, /gym|fitness/, "Gyms"],
  [/^(salons?|barber(?:shops?|s)?|parlou?rs?|haircuts?|spas?|massage)$/, /beauty|barber|salon|spa|wellness|massage/, "Salons and spas"],
  [/^(laundry|laundromats?|labada)$/, /laundry/, "Laundry"],
  [/^(cafes?|coffee(?: shops?)?|kapehan|kape)$/, /cafe|coffee/, "Cafes"],
  [/^(baker(?:y|ies)|panaderia|tinapay)$/, /bakery/, "Bakeries"],
  [/^(bars?|clubs?|inuman)$/, /\bbar\b|_bar\b|lounge|dance_club/, "Bars"],
  [/^(police(?: stations?)?|pulis)$/, /police/, "Police stations"],
  [/^(parking(?: lots?)?)$/, /parking/, "Parking"],
  [/^(ports?|piers?|pantalan)$/, /pier|marina|ferry/, "Piers"],
];
// The kinds of food people can choose in the filters, and the types that mean the same.
export const foodTypes: Record<string, RegExp> = { Japanese: /japan|sushi|ramen/, Korean: /korea/, Cafe: /cafe|coffee/, Bakery: /bakery/, Italian: /ital|pizz/, American: /american|burger|chicken|steak|fast_food/, Barbecue: /barbe|bbq|grill/, Lechon: /lechon/, Seafood: /seafood|fish/, Chinese: /chin|dim_sum|noodle/, Vegetarian: /vege|vegan/, Halal: /halal|middle/, Indian: /india/, Desserts: /dessert|ice_cream|cake|donut/, Filipino: /filip/ };
