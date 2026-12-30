// The outline of Cebu province, drawn through the sea around it, so Bohol, Negros and Leyte stay out.
// Each corner is [longitude, latitude]. Bantayan, Malapascua, Camotes, Mactan and Olango are inside.
export const outline = [
  [123.3, 9.385], [123.265, 9.47], [123.27, 9.72], [123.31, 9.9], [123.34, 10.02], [123.4, 10.14], [123.47, 10.25], [123.54, 10.4], [123.6, 10.55], [123.7, 10.72], [123.74, 10.9], [123.7, 11.02], [123.58, 11.06], [123.58, 11.38], [123.8, 11.42], [124, 11.6], [124.2, 11.55], [124.2, 11.2],
  [124.12, 10.9], [124.22, 10.87], [124.62, 10.87], [124.66, 10.7], [124.55, 10.55], [124.25, 10.54], [124.14, 10.4], [124.16, 10.28], [124.13, 10.2], [123.95, 10.13], [123.85, 10.08], [123.73, 9.95], [123.66, 9.8], [123.56, 9.62], [123.45, 9.42], [123.36, 9.385],
];
export const box = { west: 123.26, south: 9.38, east: 124.67, north: 11.61 };

// Is a point inside? Draw a line from it to the side, and count how many borders it crosses. An odd number means inside.
export function inCebu(lng, lat) {
  let inside = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [x1, y1] = outline[i], [x2, y2] = outline[j];
    if (y1 > lat !== y2 > lat && lng < ((x2 - x1) * (lat - y1)) / (y2 - y1) + x1) inside = !inside;
  }
  return inside;
}
