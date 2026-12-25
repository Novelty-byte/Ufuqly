/* The way of the plane between two pages, for sky.tsx. Its pictures are posed from the same numbers (poses.mjs, beside
   the plane's Blender file). */

export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const steps = <T,>(n: number, make: (t: number) => T) => Array.from({ length: n + 1 }, (_, i) => make(i / n));

/** How large the plane looks: it comes nearer up to the name and then goes away, all in one curve. */
const size = (t: number) => 1 / (1 + (t - 0.55) ** 2 * (1.3 + 1.5 * t));

/** The way of the plane's tail over a screen of this size: level under the name, so the sky covers no part of it, and
    climbing at both ends. The slope sets in without a jolt, so the plane flows from one part into the next. */
export function course(w: number, h: number, plane: number, name: number, moments: number) {
  const level = name * 0.32; // the letters at the ends stand where it has only begun to bend, by a pixel or two
  const bend = Math.max(plane * 1.2, w / 2 - level);
  const steep = w < h ? 1 : 0.7; // the slope it gets to: a tall screen shows less of the bends
  const height = (x: number) => {
    const from = (Math.abs(x - w / 2) - level) / bend;
    const rise = from < 0 ? 0 : from > 1 ? from - 0.5 : from ** 4 * (from * (from - 3) + 2.5); // the sum of the slope 6t⁵ - 15t⁴ + 10t³
    return h / 2 - Math.sign(x - w / 2) * steep * bend * rise;
  };
  const points = steps(600, (t) => mix(-1, 1.6, t) * w);
  const heights = points.map(height);
  const far = [0]; // how far each point is along the way
  for (let i = 1; i < points.length; i++) far.push(far[i - 1] + Math.hypot(points[i] - points[i - 1], heights[i] - heights[i - 1]));
  // The nose, in radians: the wings go where it points, and they are ahead of the tail. So it turns before the tail does, and softer.
  const lean = [0];
  lean[points.length - 1] = -Math.atan(steep);
  for (let i = points.length - 2; i >= 0; i--) {
    const way = Math.atan2(heights[i + 1] - heights[i], points[i + 1] - points[i]);
    lean[i] = lean[i + 1] + ((way - lean[i + 1]) * (far[i + 1] - far[i])) / (plane * 0.32);
  }

  // The plane keeps its speed, and that looks slower the farther off it is.
  const along = (x: number) => far[points.findIndex((p) => p >= x)];
  const [from, to] = [along(plane * -0.66), along(w + plane * 0.06)]; // out of sight at both ends
  const flown = [0];
  for (const t of steps(moments, (t) => t).slice(1)) flown.push(flown[flown.length - 1] + size(t - 0.5 / moments));
  /** Where the tail is at each moment, how the nose leans there and how large the plane looks. */
  const way = steps(moments, (t) => {
    const s = mix(from, to, flown[Math.round(t * moments)] / flown[moments]);
    const i = far.findIndex((f) => f >= s);
    const part = (s - far[i - 1]) / (far[i] - far[i - 1]);
    return { x: mix(points[i - 1], points[i], part), nose: mix(lean[i - 1], lean[i], part), size: size(t) };
  });
  return { height, way };
}
