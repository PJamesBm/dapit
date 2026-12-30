// Change the name, the starting point of the map and the list of areas here.
export const site = {
  name: "Dapit",
  tagline: "The map of Cebu that understands you",
  description:
    "Say what you need in English or Bisaya, and Dapit finds it on a living map of Cebu. Rooms, jobs, food, services, events and places to visit.",
  center: { lat: 10.333, lng: 123.905 },
  zoom: 12.4,
};

export type Area = { name: string; city: string; lat: number; lng: number; km: number };

// Barangay centres come from PhilAtlas. IT Park, Business Park and Colon are approximate.
export const areas: Area[] = [
  { name: "Banilad", city: "Cebu City", lat: 10.3476, lng: 123.913, km: 1.5 },
  { name: "Talamban", city: "Cebu City", lat: 10.3695, lng: 123.9178, km: 2 },
  { name: "Lahug", city: "Cebu City", lat: 10.3243, lng: 123.8983, km: 1.5 },
  { name: "Cebu IT Park", city: "Cebu City", lat: 10.3303, lng: 123.9063, km: 0.8 },
  { name: "Apas", city: "Cebu City", lat: 10.3374, lng: 123.9044, km: 1 },
  { name: "Kasambagan", city: "Cebu City", lat: 10.3243, lng: 123.9101, km: 1 },
  { name: "Mabolo", city: "Cebu City", lat: 10.3138, lng: 123.9137, km: 1.2 },
  { name: "Cebu Business Park", city: "Cebu City", lat: 10.3178, lng: 123.905, km: 0.8 },
  { name: "Capitol Site", city: "Cebu City", lat: 10.3165, lng: 123.8915, km: 1 },
  { name: "Guadalupe", city: "Cebu City", lat: 10.3232, lng: 123.8838, km: 1.5 },
  { name: "Colon", city: "Cebu City", lat: 10.2965, lng: 123.9015, km: 0.8 },
];

// Every other city and town in the province. The points are the town centers, good to about a kilometer.
const town = (name: string, lat: number, lng: number, km = 3): Area => ({ name, city: "Cebu", lat, lng, km });
export const towns: Area[] = [
  town("Mandaue", 10.33, 123.935, 3.5), town("Lapu-Lapu", 10.31, 123.955, 5), town("Talisay", 10.252, 123.839, 3.5), town("Cordova", 10.252, 123.949), town("Consolacion", 10.377, 123.957), town("Liloan", 10.4, 124.0), town("Compostela", 10.455, 124.011),
  town("Danao", 10.521, 124.027, 4), town("Carmen", 10.59, 124.018), town("Catmon", 10.717, 124.008), town("Sogod", 10.75, 124.0), town("Borbon", 10.838, 124.024), town("Tabogon", 10.943, 124.027), town("Bogo", 11.051, 124.006, 4), town("San Remigio", 11.079, 123.938), town("Medellin", 11.129, 123.962), town("Daanbantayan", 11.251, 124.009, 4), town("Malapascua", 11.333, 124.115, 2),
  town("Bantayan", 11.168, 123.722, 4), town("Madridejos", 11.267, 123.733), town("Santa Fe", 11.156, 123.807), town("San Francisco", 10.649, 124.381, 4), town("Poro", 10.629, 124.407), town("Tudela", 10.637, 124.472), town("Pilar", 10.809, 124.564),
  town("Minglanilla", 10.245, 123.796), town("Naga", 10.209, 123.758), town("San Fernando", 10.162, 123.708), town("Carcar", 10.107, 123.64, 4), town("Sibonga", 10.019, 123.62), town("Argao", 9.881, 123.596), town("Dalaguete", 9.761, 123.535), town("Alcoy", 9.709, 123.506), town("Boljoon", 9.63, 123.479), town("Oslob", 9.521, 123.431, 4), town("Santander", 9.418, 123.335),
  town("Samboan", 9.529, 123.307), town("Ginatilan", 9.572, 123.33), town("Malabuyoc", 9.655, 123.33), town("Alegria", 9.724, 123.341), town("Badian", 9.869, 123.396), town("Moalboal", 9.95, 123.398), town("Alcantara", 9.972, 123.405), town("Ronda", 10.001, 123.41), town("Dumanjug", 10.056, 123.436), town("Barili", 10.115, 123.509), town("Aloguinsan", 10.223, 123.549), town("Pinamungajan", 10.271, 123.584),
  town("Toledo", 10.377, 123.639, 4), town("Balamban", 10.504, 123.716), town("Asturias", 10.568, 123.717), town("Tuburan", 10.729, 123.825), town("Tabuelan", 10.823, 123.872),
];
export const everywhere = [...areas, ...towns];

// Jeepney fare in Metro Cebu since 28 September 2026 (traditional jeepney). Update these when the LTFRB changes them.
export const fare = { first4km: 14, perExtraKm: 2, asOf: "September 2026" };
