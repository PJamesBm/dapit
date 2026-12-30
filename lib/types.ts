import type { Kind, PriceUnit } from "./kinds";
import type { Group } from "./placeTypes";
export type { Kind, PriceUnit };

// The details that differ per kind of listing live in one flexible "attrs" object.
export type Attrs = {
  cuisines?: string[];
  service?: string[];
  hours?: string;
  stayType?: string;
  bedrooms?: number;
  bathrooms?: number;
  furnished?: boolean;
  who?: "anyone" | "women" | "men";
  includes?: string[];
  depositMonths?: number;
  availableFrom?: string;
  company?: string;
  jobType?: string;
  hoursWeek?: number;
  setup?: string;
  experience?: string;
  website?: string;
  photo?: { src: string; by: string; license: string; page: string }; // a free photo from Wikimedia, with its credit
  extra?: Record<string, string>; // boxes defined in lib/kinds.ts
};

export type ListingStatus = "active" | "paused" | "closed" | "removed";

export type Owner = { id: string; username: string; name: string; avatar: string | null; verified: boolean };

export type Listing = {
  id: string;
  kind: Kind;
  title: string;
  description: string;
  area: string;
  address: string;
  lat: number;
  lng: number;
  approx: boolean;
  priceMin: number | null;
  priceMax: number | null;
  priceUnit: PriceUnit;
  attrs: Attrs;
  status: ListingStatus;
  source: "community" | "sample" | "osm" | "curated" | "atlas";
  ratingAvg: number | null;
  ratingCount: number;
  underReview: boolean;
  createdAt: string;
  updatedAt: string;
  photos: string[];
  owner: Owner | null;
  saved: boolean;
  // Filled in for the person looking:
  km?: number | null;
  nearest?: { label: string; km: number } | null;
  match?: { score: number; reasons: string[] } | null;
  fair?: Fair | null;
  spot?: Spot; // set when this is a place from the big list, not something a person posted
  why?: string; // why it is on a shelf: "Saved by 12 people"
};
// One of the thousands of places from the atlas (lib/atlas.ts). A dropped pin has no id.
export type Spot = { id?: string; name: string; type: string; group: Group; lat: number; lng: number; address: string; town: string; phone: string; web: string; near?: string; listing?: string };

export type Shelf = { id: string; title: string; listings: Listing[] };
// How a rent compares with similar rooms nearby.
export type Fair = { typical: number; count: number; tone: "low" | "good" | "normal" | "high" };

export type Note = { id: string; kind: string; body: string; lat: number; lng: number; yes: number; no: number; mine: boolean; myVote: boolean | null; createdAt: string };

export type Place = { id: string; kind: "home" | "school" | "work" | "other"; label: string; lat: number; lng: number };

export type Prefs = {
  cuisines: string[];
  mealBudget: number | null;
  rentBudget: number | null;
  minSalary: number | null;
  jobTypes: string[];
  maxKm: number;
};
export const emptyPrefs: Prefs = {
  cuisines: [], mealBudget: null, rentBudget: null, minSalary: null, jobTypes: [], maxKm: 2,
};

export type Me = {
  id: string; username: string; name: string; email: string; role: "user" | "admin";
  avatar: string | null; verified: boolean; emailOk: boolean; prefs: Prefs;
};

export type Result = { ok?: string; error?: string; fields?: Record<string, string> };
