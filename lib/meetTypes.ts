import type { Spot } from "./types";

export type Going = "car" | "motor" | "jeep" | "foot";
export type Want = "food" | "cafe" | "mall" | "outdoors" | "beach" | "drinks";
export type MeetPlace = Spot & { minutes: number[]; votes?: string[] };
export type Meet = { code: string; want: Want; hour: number | null; voted: string | null; places: MeetPlace[]; people: { id: string; name: string; place: string; lat: number; lng: number; going: Going; mine: boolean }[] };

// What do you want to do? Add a line here and it shows up on the page by itself.
export const wants: Record<Want, { label: string; types: RegExp; known?: RegExp }> = {
  food: { label: "Kaon", types: /restaurant|eatery|diner|pizz/, known: undefined },
  cafe: { label: "Kape", types: /cafe|coffee|tea_/ },
  mall: { label: "Mall", types: /shopping_mall/, known: /\b(sm|ayala|gaisano|robinsons|parkmall|city mall|j mall|nustar|island central)\b/i },
  outdoors: { label: "Park", types: /park$|^park|plaza|garden|playground/ },
  beach: { label: "Beach", types: /beach/ },
  drinks: { label: "Drinks", types: /\bbar\b|_bar\b|lounge|brewery/ },
};
export const goings: { id: Going; label: string }[] = [{ id: "jeep", label: "Jeepney" }, { id: "motor", label: "Motor" }, { id: "car", label: "Car" }, { id: "foot", label: "Walk" }];
export const hoursOf: { hour: number | null; label: string }[] = [{ hour: null, label: "Now" }, { hour: 12, label: "Lunch" }, { hour: 15, label: "Merienda" }, { hour: 18.5, label: "Dinner" }, { hour: 21, label: "Late" }];
