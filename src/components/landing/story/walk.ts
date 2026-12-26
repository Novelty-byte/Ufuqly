import { ease, span } from "./film";
import { about, add, mix, turned, type Arm, type Pose, type V } from "./rig";

/**
 * How he walks: his feet stand still on the ground while his body goes on over them, whatever the speed of the scroll.
 * Everything is given by how far he has come (metres), so it looks the same forwards and backwards.
 */
export type Way = {
  /** Two steps, in metres. */
  pace: number;
  /** How high the ground is, so far along. */
  ground: (far: number) => number;
  /** The same for his body: without steps. */
  body: (far: number) => number;
};
const HEEL = 0.052;
const BALL = 0.118;
const ANKLE = 0.088;

/** One foot: where its ankle is against his body, and where it points. He looks towards -y. */
function step(far: number, way: Way, half: number, high: number) {
  const { pace, ground } = way;
  const f = far / pace + half;
  const n = Math.floor(f);
  const k = f - n;
  const stand = 0.6;
  // the ground under the foot while it stands: his body passes over it at the middle of that time
  const place = (i: number) => (i - half + stand / 2) * pace;
  const from = place(n);
  const to = place(n + 1);
  const go = span(k, stand, 1);
  const on = from + (to - from) * ease(go);
  const [a, b] = [ground(from), ground(to)];
  const up = go > 0 ? a + (b - a) * ease(Math.min(1, go * 1.5)) + Math.sin(Math.PI * go) ** 1.2 * (0.055 + 0.35 * Math.abs(b - a)) : a;
  // it rolls: heel first, then flat, then up from the ball of the foot
  const steep = Math.min(1, pace / 1.1);
  const tilt = go > 0 ? mix(34, -20, ease(Math.min(1, go * 1.15))) * steep : k < 0.1 ? -20 * steep * (1 - k / 0.1) : 34 * steep * ease(span(k, 0.38, stand));
  const pivot: V = [0, tilt > 0 ? -BALL : HEEL, 0];
  const r = about([1, 0, 0], tilt);
  const ankle = add(pivot, turned(r, [0, -pivot[1], ANKLE]));
  return { ankle: [0, ankle[1] - (on - far), ankle[2] + up - high] as V, foot: turned(r, [0, -1, -0.22]) as V, load: k < stand ? Math.sin((Math.PI * k) / stand) : 0 };
}

/** His pose after `far` metres. `calm` 1: he stands. The arms are the caller's. */
export function walk(far: number, way: Way, calm: number, s: number, L: Arm, R: Arm, looks: Partial<Pose>): Pose {
  const { pace } = way;
  const high = way.body(far);
  const l = step(far, way, 0, high);
  const r = step(far, way, 0.5, high);
  const go = 1 - calm;
  const turnOver = Math.sin(2 * Math.PI * (far / pace));
  const bob = Math.cos(4 * Math.PI * (far / pace - 0.05));
  const feet = (f: typeof l, x: number) => ({ ankle: mix([x + 0.012 * x, f.ankle[1], f.ankle[2]] as V, [x * 1.5, 0.01, ANKLE] as V, calm), knee: [x * 0.6, -1, 0.1] as V, foot: mix(f.foot, [x, -1, -0.22] as V, calm) });
  const sway = 0.014 * go * (l.load - r.load);
  const pose: Pose = {
    hips: [sway, 0.012, -0.028 * go - 0.012 + 0.014 * go * bob],
    lean: [3.5 * go, -1.6 * go * (l.load - r.load), 5 * go * turnOver],
    spine: [1, 1.2 * go * (l.load - r.load), -4 * go * turnOver],
    chest: [-1 + 0.5 * Math.sin(s * 1.6), 0, -5 * go * turnOver],
    neck: [0, 0, 2 * go * turnOver],
    head: [-2, 0, 2 * go * turnOver],
    L,
    R,
    legL: feet(l, 0.092),
    legR: feet(r, -0.092),
    face: { smile: 0.8, annoyed: 0, blink: 0, down: -2, turn: -4, look: [0, 0, 0] },
    ...looks,
  };
  const wink = ((s + 1.3) % 3.7) / 0.16;
  if (wink < 1) pose.face = { ...pose.face, blink: Math.max(pose.face.blink, Math.sin(wink * Math.PI)) };
  return pose;
}
/** A stand: a turn about the upright axis and a place, as a table for the graphics card. */
export function placed(at: V, turn = 0) {
  const c = Math.cos((turn * Math.PI) / 180);
  const s = Math.sin((turn * Math.PI) / 180);
  return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, at[0], at[1], at[2], 1]);
}
/** The same for a full turn (three columns). */
export const framed = (r: readonly number[], at: V) => new Float32Array([r[0], r[1], r[2], 0, r[3], r[4], r[5], 0, r[6], r[7], r[8], 0, at[0], at[1], at[2], 1]);
