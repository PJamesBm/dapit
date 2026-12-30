import type { StyleSpecification } from "maplibre-gl";

// Dapit's own map. The street data comes from OpenFreeMap (free, no key), and the drawing is ours:
// main roads are black with a yellow line in the middle, the same roads as in the logo and on the landing page.
export type Mood = "day" | "night";
export type Light = "day" | "dusk" | "night"; // the light while driving: it follows the real sun
const day = {
  land: "#f7f7f4", town: "#f2f2ee", green: "#dcebd2", water: "#cfe4ee", building: "#e8e8e3",
  small: "#ffffff", smallEdge: "#dadad4", mid: "#bdbdb6", midEdge: "#f7f7f4", main: "#1c1c1b", mainEdge: "#ffffff", stripe: "#ffd21f",
  text: "#2f2f2d", quiet: "#6d6d69", onRoad: "#ffffff", onRoadHalo: "#1c1c1b", waterText: "#5f8ba0", border: "#b9b9b3", city: "#141414", mark: "#6f6f6b", halo: "#ffffff", tall: "#efefea",
};
const night: typeof day = {
  land: "#17181a", town: "#1b1c1e", green: "#1d2a1f", water: "#0f1f2a", building: "#232426",
  small: "#2c2d30", smallEdge: "#1f2022", mid: "#404145", midEdge: "#17181a", main: "#57585c", mainEdge: "#0d0d0e", stripe: "#ffd21f",
  text: "#e4e4e0", quiet: "#a3a39e", onRoad: "#ffffff", onRoadHalo: "#2a2b2d", waterText: "#6f97ab", border: "#4d4e52", city: "#ffffff", mark: "#aaaaa6", halo: "#17181a", tall: "#323336",
};
const name: any = ["coalesce", ["get", "name:en"], ["get", "name"]];
const width = (a: number, b: number, z: number): any => ["interpolate", ["exponential", 1.6], ["zoom"], 10, a, 15, b, 18, z];
const cls = (...v: string[]): any => ["match", ["get", "class"], v, true, false];
const big = ["motorway", "trunk", "primary"], mid = ["secondary", "tertiary"], small = ["minor", "service", "track"];
const round = { "line-cap": "round", "line-join": "round" } as const;
const roads = { source: "streets", "source-layer": "transportation" } as const;
const base = { version: 8 as const, glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf", sources: { streets: { type: "vector" as const, url: "https://tiles.openfreemap.org/planet" } } };

export function mapStyle(mood: Mood = "day"): StyleSpecification {
  const c = mood === "night" ? night : day, halo = { "text-halo-color": c.halo, "text-halo-width": 1.5 };
  return {
    ...base,
    light: { anchor: "map", color: "#ffffff", intensity: 0.2, position: [1.2, 170, 30] },
    layers: [
      { id: "land", type: "background", paint: { "background-color": c.land } },
      { id: "town", type: "fill", source: "streets", "source-layer": "landuse", filter: cls("residential", "suburb", "neighbourhood", "commercial", "retail"), paint: { "fill-color": c.town } },
      { id: "forest", type: "fill", source: "streets", "source-layer": "landcover", filter: cls("wood", "grass", "wetland"), paint: { "fill-color": c.green, "fill-opacity": 0.75 } },
      { id: "park", type: "fill", source: "streets", "source-layer": "park", paint: { "fill-color": c.green } },
      { id: "water", type: "fill", source: "streets", "source-layer": "water", paint: { "fill-color": c.water } },
      { id: "river", type: "line", source: "streets", "source-layer": "waterway", paint: { "line-color": c.water, "line-width": width(0.5, 2, 6) } },
      { id: "runway", type: "line", source: "streets", "source-layer": "aeroway", minzoom: 11, filter: cls("runway", "taxiway"), paint: { "line-color": c.smallEdge, "line-width": width(1, 12, 60) } },
      { id: "building", type: "fill", source: "streets", "source-layer": "building", minzoom: 14.5, paint: { "fill-color": c.building, "fill-opacity": ["interpolate", ["linear"], ["zoom"], 14.5, 0, 15.5, 1] } },
      { id: "path", type: "line", ...roads, minzoom: 15, filter: cls("path"), paint: { "line-color": c.smallEdge, "line-width": 1.2, "line-dasharray": [2, 2] } },
      { id: "small-edge", type: "line", ...roads, minzoom: 13, filter: cls(...small), layout: round, paint: { "line-color": c.smallEdge, "line-width": width(0.4, 5, 22) } },
      { id: "small-road", type: "line", ...roads, minzoom: 13, filter: cls(...small), layout: round, paint: { "line-color": c.small, "line-width": width(0.2, 3.4, 19) } },
      { id: "mid-edge", type: "line", ...roads, minzoom: 10, filter: cls(...mid), layout: round, paint: { "line-color": c.midEdge, "line-width": width(1.4, 7.4, 28) } },
      { id: "mid-road", type: "line", ...roads, minzoom: 10, filter: cls(...mid), layout: round, paint: { "line-color": c.mid, "line-width": width(0.7, 5, 24) } },
      { id: "big-edge", type: "line", ...roads, minzoom: 6, filter: cls(...big), layout: round, paint: { "line-color": c.mainEdge, "line-width": width(3.2, 11.5, 40) } },
      { id: "big-road", type: "line", ...roads, minzoom: 6, filter: cls(...big), layout: round, paint: { "line-color": c.main, "line-width": width(2, 8.4, 34) } },
      { id: "big-stripe", type: "line", ...roads, minzoom: 10.5, filter: cls(...big), layout: round, paint: { "line-color": c.stripe, "line-width": width(0.6, 1.7, 4) } },
      { id: "border", type: "line", source: "streets", "source-layer": "boundary", filter: ["<=", ["get", "admin_level"], 6], paint: { "line-color": c.border, "line-width": 1, "line-dasharray": [4, 3] } },
      // Real building heights, switched on by the 3D button.
      { id: "tall", type: "fill-extrusion", source: "streets", "source-layer": "building", minzoom: 13, layout: { visibility: "none" }, paint: { "fill-extrusion-color": c.tall, "fill-extrusion-height": ["coalesce", ["get", "render_height"], 6], "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0], "fill-extrusion-opacity": 0.94 } },
      // Names of main roads are white on the black road. The small ones are quiet.
      { id: "road-name", type: "symbol", source: "streets", "source-layer": "transportation_name", minzoom: 15, filter: ["!", cls(...big)], layout: { "symbol-placement": "line", "text-field": name, "text-font": ["Noto Sans Regular"], "text-size": ["interpolate", ["linear"], ["zoom"], 15, 10.5, 18, 13.5] }, paint: { "text-color": c.quiet, ...halo } },
      { id: "main-name", type: "symbol", source: "streets", "source-layer": "transportation_name", minzoom: 13.5, filter: cls(...big), layout: { "symbol-placement": "line", "symbol-spacing": 380, "text-field": name, "text-font": ["Noto Sans Bold"], "text-size": ["interpolate", ["linear"], ["zoom"], 13, 10.5, 18, 15] }, paint: { "text-color": c.onRoad, "text-halo-color": c.onRoadHalo, "text-halo-width": 2.6 } },
      { id: "water-name", type: "symbol", source: "streets", "source-layer": "water_name", layout: { "text-field": name, "text-font": ["Noto Sans Italic"], "text-size": 13 }, paint: { "text-color": c.waterText } },
      // Schools, hospitals, terminals. On the map screen, the big list of places (data/) takes over from these.
      { id: "landmark", type: "symbol", source: "streets", "source-layer": "poi", minzoom: 15, filter: ["all", cls("college", "school", "hospital", "park", "bus", "stadium", "town_hall"), ["<=", ["get", "rank"], 25]], layout: { "text-field": name, "text-font": ["Noto Sans Regular"], "text-size": 11.5, "text-max-width": 8 }, paint: { "text-color": c.mark, ...halo } },
      { id: "area-name", type: "symbol", source: "streets", "source-layer": "place", minzoom: 11.5, maxzoom: 16.5, filter: cls("suburb", "neighbourhood", "quarter", "village", "hamlet"), layout: { "text-field": name, "text-font": ["Noto Sans Bold"], "text-size": ["interpolate", ["linear"], ["zoom"], 11, 11, 15, 15], "text-max-width": 8 }, paint: { "text-color": c.text, ...halo, "text-halo-width": 2 } },
      { id: "city-name", type: "symbol", source: "streets", "source-layer": "place", maxzoom: 13.5, filter: cls("city", "town"), layout: { "text-field": name, "text-font": ["Noto Sans Bold"], "text-size": ["match", ["get", "class"], "city", 20, 15] }, paint: { "text-color": c.city, ...halo, "text-halo-width": 2.4 } },
    ],
  };
}

/* ---- Driving ---- Here a road is not a line but a road: as wide as in real life, with lanes and painted lines. */
const scenes = {
  day: { ground: "#e3e1d6", town: "#dcdad0", green: "#a9c98f", water: "#8fc0d8", walk: "#cfcdc4", road: "#55565a", small: "#6a6b6f", paint: "#ffffff", stripe: "#ffc91f", roof: ["#d8cfc2", "#c9c4bb", "#b9674f", "#d9d6cd", "#a9b7bd"], sky: "#5fa8e6", horizon: "#d9ecf6", fog: "#e8eee9", light: 0.42, text: "#26262a", halo: "#ffffff" },
  dusk: { ground: "#a99b8e", town: "#a4968a", green: "#77895f", water: "#7a7f9c", walk: "#97897f", road: "#3f3d42", small: "#4c494e", paint: "#f5e9da", stripe: "#ffc21f", roof: ["#a58d80", "#94837b", "#8b5344", "#a89a8f", "#85868c"], sky: "#3c4a7c", horizon: "#ffb27a", fog: "#e0a68c", light: 0.36, text: "#221d1c", halo: "#f7e6d6" },
  night: { ground: "#1b1d22", town: "#1d1f25", green: "#1d2b22", water: "#0f1d2b", walk: "#2b2d33", road: "#383a40", small: "#31333a", paint: "#d9dbe0", stripe: "#ffc91f", roof: ["#2a2c33", "#26282e", "#332a2a", "#2d2f36", "#25292f"], sky: "#080c18", horizon: "#24304c", fog: "#161b28", light: 0.2, text: "#f1f1ee", halo: "#15171c" },
};
// Meters to pixels: at zoom 14 one meter is 0.213 pixels here, and every zoom level doubles it.
const meters = (m: number): any => ["interpolate", ["exponential", 2], ["zoom"], 13, Math.max(0.6, m * 0.106), 20, m * 13.6];

export function driveStyle(light: Light): StyleSpecification {
  const c = scenes[light], halo = { "text-halo-color": c.halo, "text-halo-width": 1.8 };
  const tallness: any = ["max", 3.5, ["+", ["min", 60, ["to-number", ["get", "render_height"], 5]], ["case", ["<=", ["to-number", ["get", "render_height"], 5], 6], ["*", 1.3, ["%", ["to-number", ["id"], 3], 5]], 0]]];
  const road = (id: string, classes: string[], m: number, color: string, more: any = {}, min = 13) => ({ id, type: "line", ...roads, minzoom: min, filter: ["all", cls(...classes), ["!=", ["get", "brunnel"], "tunnel"]], layout: round, paint: { "line-color": color, "line-width": meters(m), ...more } }) as any;
  return {
    ...base,
    light: { anchor: "map", color: light === "dusk" ? "#ffd2a8" : "#ffffff", intensity: c.light, position: [1.3, light === "dusk" ? 265 : 150, light === "dusk" ? 72 : 38] },
    sky: { "sky-color": c.sky, "horizon-color": c.horizon, "fog-color": c.fog, "sky-horizon-blend": 0.7, "horizon-fog-blend": 0.6, "fog-ground-blend": 0.55, "atmosphere-blend": 0 } as any,
    layers: [
      { id: "land", type: "background", paint: { "background-color": c.ground } },
      { id: "town", type: "fill", source: "streets", "source-layer": "landuse", filter: cls("residential", "suburb", "neighbourhood", "commercial", "retail"), paint: { "fill-color": c.town } },
      { id: "forest", type: "fill", source: "streets", "source-layer": "landcover", filter: cls("wood", "grass", "wetland"), paint: { "fill-color": c.green } },
      { id: "park", type: "fill", source: "streets", "source-layer": "park", paint: { "fill-color": c.green } },
      { id: "water", type: "fill", source: "streets", "source-layer": "water", paint: { "fill-color": c.water } },
      { id: "river", type: "line", source: "streets", "source-layer": "waterway", paint: { "line-color": c.water, "line-width": meters(7) } },
      // Sidewalks first, then the asphalt on top of them, so corners join by themselves.
      road("walk-small", small, 7.6, c.walk), road("walk-mid", mid, 13.5, c.walk), road("walk-big", big, 20, c.walk),
      road("asphalt-small", small, 5.2, c.small), road("asphalt-mid", mid, 9.6, c.road), road("asphalt-big", big, 15.6, c.road),
      // Paint on the road: white at the sides, white dashes between lanes, a double yellow line in the middle of main roads.
      road("side-big", big, 0.17, c.paint, { "line-gap-width": meters(14.6), "line-opacity": 0.85 }, 15.5), road("side-mid", mid, 0.15, c.paint, { "line-gap-width": meters(8.8), "line-opacity": 0.6 }, 15.5),
      road("lane-big", big, 0.17, c.paint, { "line-gap-width": meters(7), "line-dasharray": [18, 26], "line-opacity": 0.9 }, 15.5),
      { ...road("stripe-big", big, 0.18, c.stripe, { "line-gap-width": meters(0.3) }, 15), filter: ["all", cls(...big), ["!=", ["get", "oneway"], 1]] },
      { ...road("stripe-mid", mid, 0.18, c.paint, { "line-dasharray": [16, 22] }, 15.5), filter: ["all", cls(...mid), ["!=", ["get", "oneway"], 1]] },
      { id: "road-name", type: "symbol", source: "streets", "source-layer": "transportation_name", minzoom: 14, layout: { "symbol-placement": "line", "text-field": name, "text-font": ["Noto Sans Bold"], "text-size": 14, "symbol-spacing": 300 }, paint: { "text-color": c.text, ...halo } },
      { id: "tall", type: "fill-extrusion", source: "streets", "source-layer": "building", minzoom: 14, paint: { "fill-extrusion-color": c.roof[3], "fill-extrusion-height": tallness, "fill-extrusion-base": 0, "fill-extrusion-opacity": 1, "fill-extrusion-vertical-gradient": true } },
      // Roofs are a thin lid of another color on top of every house.
      { id: "roof", type: "fill-extrusion", source: "streets", "source-layer": "building", minzoom: 14, paint: { "fill-extrusion-color": ["match", ["%", ["to-number", ["id"], 3], 5], 0, c.roof[0], 1, c.roof[1], 2, c.roof[2], 3, c.roof[3], c.roof[4]], "fill-extrusion-base": tallness, "fill-extrusion-height": ["+", 0.5, tallness], "fill-extrusion-opacity": 1, "fill-extrusion-vertical-gradient": false } },
      { id: "landmark", type: "symbol", source: "streets", "source-layer": "poi", minzoom: 22, layout: {}, paint: {} },
    ],
  };
}
export { scenes };
