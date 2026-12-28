// Rows go north to south. Each bit belongs to one rider, in legend order.
export const riders = [
  { name: "You", color: "#C94B0A" },
  { name: "Alex", color: "#1558D6" },
  { name: "Sam", color: "#00835A" },
];
// prettier-ignore
export const visits = [
  [0, 0, 2, 2, 2, 6, 4, 0],
  [2, 2, 3, 7, 7, 6, 4, 4],
  [2, 2, 7, 7, 7, 5, 4, 4],
  [0, 1, 1, 7, 0, 0, 4, 4],
  [1, 1, 1, 1, 1, 0, 0, 4],
  [1, 1, 1, 1, 1, 0, 0, 0],
].flat();

export const columns = 8;
export const tileSize = 128;
// Coordinates in the 1024 x 768 OpenStreetMap mosaic.
// prettier-ignore
export const route = [
  [177,161],[171,184],[169,210],[172,230],[169,249],[184,265],[188,284],
  [183,309],[191,328],[198,354],[213,396],[218,423],[219,443],
  [211,470],[203,484],[228,484],[253,485],[285,471],[319,458],
  [349,447],[358,443],[381,451],[390,462],[401,469],[414,467],
  [437,448],[444,448],[457,476],[469,498],[483,508],[499,533],
  [507,529],[539,513],[566,494],[576,489],[603,482],[628,470],
  [647,455],[664,443],[681,438],[731,430],[774,422],[812,417],
  [839,418],[857,410],[892,406],[922,404],[953,399],
];
const distances = [0];
export const crossings = new Map<number, number>();
for (let i = 1; i < route.length; i++) {
  const [x, y] = route[i - 1];
  const dx = route[i][0] - x,
    dy = route[i][1] - y;
  const length = Math.hypot(dx, dy);
  // Sample the polyline at subpixel intervals, keeping only the first entry.
  const steps = Math.ceil(length);
  for (let n = 0; n <= steps; n++) {
    const t = n / steps;
    const k =
      Math.floor((x + t * dx) / tileSize) +
      columns * Math.floor((y + t * dy) / tileSize);
    if (!crossings.has(k)) crossings.set(k, distances[i - 1] + t * length);
  }
  distances.push(distances[i - 1] + length);
}
export const routeLength = distances[distances.length - 1];
export function positionAt(distance: number) {
  const i = Math.max(
    1,
    distances.findIndex((d) => d >= distance),
  );
  const f = (distance - distances[i - 1]) / (distances[i] - distances[i - 1]);
  return route[i].map((v, j) => route[i - 1][j] + (v - route[i - 1][j]) * f);
}

export const stages = [
  { at: 0, control: "" },
  { at: 1.15, control: "#profile-alex" },
  { at: 2.25, control: "#profile-sam" },
  { at: 4.35, control: 'input[value="missing-all"]' },
  { at: 6.35, control: 'input[value="visited-all"]' },
  { at: 8.35, control: 'input[value="missing-any"]' },
];
