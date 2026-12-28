import { ease, span } from "./ease";
import { FIST, FLAT, HAIR, HAIR_R, KEYS, POINT, SCRATCH } from "./holds";
import { add, mix, turn, turned, type Arm, type Fingers, type Pose, type V } from "./rig";
import { AT_REST, typed } from "./typing";
export { ease, span };

/** From one key to the next, resting at each. */
export function keyed<T>(keys: readonly (readonly [number, T])[], t: number, way = ease): T {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) return mix(keys[i - 1][1], keys[i][1], way(span(t, keys[i - 1][0], keys[i][0])));
  return keys[keys.length - 1][1];
}
/** Through all the keys without stopping: for the camera. */
export function flowing(keys: readonly (readonly [number, readonly number[]])[], t: number): number[] {
  const n = keys.length;
  if (t <= keys[0][0]) return [...keys[0][1]];
  if (t >= keys[n - 1][0]) return [...keys[n - 1][1]];
  let i = 1;
  while (t >= keys[i][0]) i++;
  const [t1, a] = keys[i - 1];
  const [t2, b] = keys[i];
  const [t0, before] = keys[Math.max(0, i - 2)];
  const [t3, after] = keys[Math.min(n - 1, i + 1)];
  const h = t2 - t1;
  const k = (t - t1) / h;
  return a.map((x, j) => {
    // the slope at a key follows its neighbours, and is flat where they'd make it overshoot
    const s1 = (b[j] - x) / h;
    const s0 = i > 1 ? (x - before[j]) / (t1 - t0) : 0;
    const s2 = i < n - 1 ? (after[j] - b[j]) / (t3 - t2) : 0;
    const m1 = s0 * s1 <= 0 ? 0 : (2 * s0 * s1) / (s0 + s1);
    const m2 = s1 * s2 <= 0 ? 0 : (2 * s1 * s2) / (s1 + s2);
    return x * (2 * k ** 3 - 3 * k * k + 1) + m1 * h * (k ** 3 - 2 * k * k + k) + b[j] * (3 * k * k - 2 * k ** 3) + m2 * h * (k ** 3 - k * k);
  });
}

// ---------- his poses at the desk ----------
const SEAT: V = [0, 0.03, -0.375];
const ZERO: V = [0, 0, 0];
const foot = (x: number, y = -0.4): Pose["legL"] => ({ ankle: [x * 0.13, y, 0.088], knee: [0, -1, 0], foot: ZERO });
const other = ([x, y, z]: V): V => [-x, y, z];
const mirror = ({ wrist, elbow, hand, palm, ...a }: Arm): Arm => ({ ...a, wrist: other(wrist), elbow: other(elbow), hand: other(hand), palm: other(palm), twist: -a.twist });
/** A loose hand: each finger bends a little more than the one before it, and most at its middle joint. */
const loose = (bend: number): Fingers => [...[0, 1, 2, 3].flatMap((n) => [0.75, 1.15, 0.65].map((k) => k * bend * (0.82 + 0.14 * n)).concat(4 - 3 * n)), 0.35 * bend, 0, 0, 0.6 * bend];
export const arm = (wrist: V, elbow: V, hand: V, fingers: number | Fingers = 14, twist = 0, shrug = 0, grip = 0): Arm => ({ wrist, elbow, hand, palm: ZERO, exact: 0, twist, fingers: typeof fingers === "number" ? loose(fingers) : fingers, shrug, grip });
/** A hand that has to stand just so, on a thing or round it. `aside`: turned about the upright axis. */
export function firm(wrist: V, elbow: V, how: { hand: V; palm: V; fingers: Fingers }, shrug = 0, grip = 0, aside = 0): Arm {
  const r = turn([0, 0, aside]);
  return { wrist, elbow, hand: turned(r, how.hand), palm: turned(r, how.palm), exact: 1, twist: 0, fingers: how.fingers, shrug, grip };
}
export const face = (f: Partial<Pose["face"]> = {}): Pose["face"] => ({ smile: 0, annoyed: 0, blink: 0, down: 0, turn: 0, look: ZERO, ...f });

const keys = firm(KEYS.wrist, [0.8, 0.5, -0.7], { ...KEYS, fingers: AT_REST });
/** The desk's top. */
const TABLE = 0.752;
const typing: Pose = { hips: SEAT, lean: [4, 0, 0], spine: [6, 0, 0], chest: [8, 0, 0], neck: [6, 0, 0], head: [6, 0, 0], L: keys, R: mirror(keys), legL: foot(1), legR: foot(-1), face: face({ look: [0, 6, 0] }) };
const nearer: Pose = { ...typing, lean: [9, 0, 0], spine: [10, 0, 0], chest: [11, 0, 0], neck: [4, 0, 0], head: [-6, 0, -3], face: face({ down: 3, turn: 7, look: [0, 5, 0] }) };
/** One hand scratches his head, the other stays on the keys. */
const lost: Pose = { ...nearer, lean: [3, 3, 0], spine: [5, 3, 0], chest: [6, 3, 0], neck: [3, 4, 0], head: [4, 8, 6], L: firm(SCRATCH.wrist, [1, -0.4, -0.5], SCRATCH, 9, 1), face: face({ annoyed: 0.35, down: 1, turn: -9, look: [0, 7, 0] }) };
const inHair = (how: typeof HAIR) => firm(how.wrist, [1, -0.35, -0.75], how, 10, 1);
const annoyed: Pose = { ...typing, lean: [9, 0, 0], spine: [12, 0, 0], chest: [12, 0, 0], neck: [4, 0, 0], head: [2, 0, 0], L: inHair(HAIR), R: mirror(inHair(HAIR_R)), face: face({ annoyed: 1, down: 7, turn: 17, look: [0, 4, 0] }) };
/** His forehead on the keys. */
const limp = firm([0.3, -0.46, TABLE + FLAT.high], [0.9, 0.2, 0.25], FLAT, 0, 0, 16);
const done: Pose = { ...typing, lean: [19, 0, 0], spine: [15, 0, 0], chest: [13, 0, 0], neck: [14, 0, 0], head: [20, 3, 8], L: limp, R: mirror(limp), face: face({ annoyed: 0.7, down: 3, turn: -8, blink: 1 }) };
/** He looks up from there. */
const seen: Pose = { ...done, lean: [15, 0, 2], spine: [12, 0, 4], chest: [6, 0, 5], neck: [-12, 0, 8], head: [-16, 0, 16], face: face({ down: -6, turn: -4, look: [10, -5, 0] }) };
const rest = firm([0.262, -0.43, TABLE + FLAT.high], [0.8, 0.5, 0.1], FLAT);
const glad: Pose = { ...typing, lean: [3, 0, 0], spine: [4, 0, 0], chest: [3, 0, 0], neck: [2, 0, 0], head: [-5, -3, 20], L: rest, R: mirror(rest), face: face({ smile: 1.35, down: -4, turn: -5, look: [10, -3, 0] }) };
/** A finger on one of the cards beside him. */
const points = (k: number): Pose => ({ ...glad, spine: [4 - k, 0, 5], chest: [3 - k, 0, 7 + 3 * k], neck: [0, 0, 5], head: [-5 - 3 * k, 0, 16 + 4 * k], L: arm([0.35 + 0.03 * k, -0.5 + 0.03 * k, 1.13 + 0.085 * k], [0.7, 0.3, -0.8], [0.55, -0.62, 0.2 + 0.28 * k], POINT, 20, 6) });
const up = arm([0.27, -0.02, 1.86], [1, 0.1, 0.2], [0.1, -0.05, 1], FIST, 0, 16);
const yes: Pose = { ...glad, lean: [-5, 0, 0], spine: [-5, 0, 0], chest: [-6, 0, 0], neck: [-3, 0, 0], head: [-10, 0, 0], L: up, R: mirror(up), face: face({ smile: 2.1, down: -6, turn: -4, blink: 0.2 }) };
const desk: [number, Pose][] = [
  [0, typing], [0.75, typing], [1.05, nearer], [1.2, nearer], [1.38, lost], [1.52, lost], [1.7, annoyed], [1.98, annoyed], [2.14, done], [2.3, done],
  [2.5, seen], [2.62, seen], [2.82, glad], [3.02, glad], [3.16, points(0)], [3.3, points(1)], [3.42, points(2)], [3.54, points(3)], [3.66, glad], [3.84, yes], [3.97, yes], [4.16, glad], [4.6, glad],
];

/** Whether he types, 0 to 1. */
export const busyAt = (t: number) => 1 - ease(span(t, 0.78, 1.0));
/** His pose at a time of the film; `s` is the clock, for what never rests: his fingers, his breath, his eyelids. */
export function poseAt(t: number, s: number): Pose {
  // the head goes first, the hands come last: nobody moves all at once
  const p = mix(keyed(desk, t), keyed(desk, t), 0);
  const first = keyed(desk, t + 0.025);
  const last = keyed(desk, t - 0.03);
  p.head = first.head;
  p.neck = first.neck;
  p.face = first.face;
  p.L = last.L;
  p.R = last.R;
  // on its way to his hair and back a hand goes round his face, and comes to his head from beside it
  for (const [side, x] of [["L", 1], ["R", -1]] as const) {
    const { grip, wrist } = p[side];
    if (grip > 0 && grip < 1) {
      const out = 0.14 * Math.sin(Math.PI * grip) + 0.07 * Math.sqrt(Math.sin(Math.PI * grip));
      p[side] = { ...p[side], wrist: add(wrist, [x * out, -0.4 * out, 0]) };
    }
  }
  // typing
  const busy = busyAt(t);
  if (busy > 0) {
    for (const side of ["L", "R"] as const) p[side] = { ...p[side], fingers: typed(side, s, busy) };
    p.head = [p.head[0] + busy * 1.2 * Math.sin(s * 0.9), p.head[1], p.head[2] + busy * 2.5 * Math.sin(s * 0.47)];
  }
  // "no, no": the head shakes with the hands on it
  const no = ease(span(t, 1.68, 1.78)) * (1 - ease(span(t, 1.94, 2.04)));
  p.head = [p.head[0], p.head[1], p.head[2] + no * 9 * Math.sin((t - 1.7) * 62 + s * 1.3)];
  const breath = Math.sin(s * 1.6);
  p.chest = [p.chest[0] - 0.5 * breath, p.chest[1], p.chest[2]];
  p.neck = [p.neck[0] + 0.4 * breath, p.neck[1], p.neck[2]];
  const wink = (s % 3.9) / 0.16;
  if (wink < 1) p.face = { ...p.face, blink: Math.max(p.face.blink, Math.sin(wink * Math.PI)) };
  return p;
}

// ---------- the camera: where it stands, what it looks at, how wide it sees (up and down, in degrees) ----------
export type Shot = readonly [number, number, number, number, number, number, number];
const WIDE: Shots = [
  // from above his left hand, so that one sees him type
  [0, [3.35, -3.45, 2.5, -0.12, -0.04, 0.92, 23]],
  [0.9, [2.5, -2.9, 2.08, -0.1, -0.1, 0.96, 22.5]],
  [1.55, [1.38, -2.6, 1.56, -0.08, -0.24, 1.09, 23.5]],
  [2.0, [1.05, -2.35, 1.46, -0.09, -0.28, 1.13, 25]],
  [2.35, [0.95, -2.45, 1.4, -0.06, -0.3, 1.1, 25]],
  [2.8, [0.95, -2.95, 1.45, 0.36, -0.22, 1.17, 25]],
  [3.3, [0.95, -3.2, 1.52, 0.47, -0.2, 1.22, 26]],
  [4.0, [0.8, -3.3, 1.52, 0.45, -0.2, 1.24, 26]],
  [4.5, [0.6, -3.5, 1.55, 0.4, -0.2, 1.24, 26]],
];
/** On an upright screen the scenes are at least this wide for their height, so nothing is cut off; under them the view goes on. */
export const UPRIGHT = 0.56;
/** For a phone held upright: he is in the middle, what he sees above him, the caption below. */
const TALL: Shots = [
  [0, [2.95, -3.75, 2.5, 0.05, -0.04, 0.86, 42]],
  [0.9, [1.85, -3.5, 2.05, 0.02, -0.12, 1.04, 42]],
  [1.55, [1.2, -3.2, 1.66, 0, -0.24, 1.25, 43]],
  [2.0, [0.95, -2.95, 1.56, 0, -0.28, 1.26, 44]],
  [2.35, [0.85, -3.05, 1.5, 0.02, -0.3, 1.28, 44]],
  [2.8, [0.75, -3.4, 1.5, 0.08, -0.22, 1.45, 44]],
  [3.3, [0.7, -3.6, 1.55, 0.1, -0.2, 1.62, 44]],
  [4.5, [0.5, -3.8, 1.6, 0.08, -0.2, 1.62, 44]],
];
export type Shots = readonly (readonly [number, Shot])[];
export type Camera = { eye: V; to: V; wide: number };
/** The camera on its way. `shape`: the screen's width for its height; a laptop's sees higher if it's narrow, so as much fits across. */
export function through([broad, tall]: readonly [Shots, Shots], t: number, shape: number): Camera {
  const [x, y, z, a, b, c, wide] = flowing(shape < 1 ? tall : broad, t);
  const more = shape < 1 ? 1 : Math.max(1, 1.8 / shape);
  return { eye: [x, y, z], to: [a, b, c], wide: (Math.atan(Math.tan((wide * Math.PI) / 360) * more) * 360) / Math.PI };
}
export const cameraAt = (t: number, shape: number) => through([WIDE, TALL], t, shape);

/** From one place to the next, as in a comic: the gap between two panels sweeps across the screen. */
export const CUTS = [[4.42, 4.82], [5.86, 6.26], [7.7, 8.1]] as const;
export const END = 8.9;
/** Until when each caption stands: search, tabs, Ufuqly, plan, gate, wave, flight. */
export const SCENES = [1.18, 2.42, 3.06, 4.74, 6.18, 8.02, Infinity] as const;

/** How bright each lamp of the room is, 0 to 1: the lamp, the laptop, the night, the first sun, the morning. */
export function lampsAt(t: number, s: number) {
  const day = ease(span(t, 3.15, 4.0));
  const lamp = 1 - ease(span(t, 3.3, 3.5));
  const flicker = 1 + 0.07 * Math.sin(s * 3.1) * Math.sin(s * 1.7);
  return { lamp, screen: (0.8 + 0.7 * ease(span(t, 1.0, 1.8)) - 0.5 * ease(span(t, 2.2, 2.5))) * flicker * (1 - 0.7 * day), night: 1 - day, sun: ease(span(t, 3.55, 4.05)), morning: 1.45 * day };
}
