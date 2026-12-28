import { arm, ease, face, firm, keyed, span, through, type Camera, type Shots } from "./film";
import { LIFT, PAPERS, PULL } from "./holds";
import { mix, type Pose, type V } from "./rig";
import { walk, type Way } from "./walk";

/** Him in the world: his pose, where he stands, and which way he looks (degrees; 0 is towards the camera, 90 to the right). */
export type Actor = { pose: Pose; at: V; turn: number };
const look = (x: number, z: number, down: number, smile: number, neck = 0) => ({ neck: [neck, 0, z * 0.4] as V, head: [x, 0, z * 0.6] as V, face: face({ smile, down: -3, turn: -4, look: [0, down, 0] }) });

// ---------- the airport: he walks to his gate ----------
const FLAT: Way = { pace: 1.2, ground: () => 0, body: () => 0 };
const pulls = firm([-0.25, 0.2, 0.84], [-0.7, 0.7, 0.1], PULL, -3);
const reads = arm([0.115, -0.33, 1.2], [0.9, 0.3, -0.75], [-0.3, -0.42, 0.85], PAPERS.fingers, 30, 2);
const inHall: [number, ReturnType<typeof look>][] = [[4.4, look(9, -22, 9, 0.5, 6)], [5.04, look(9, -22, 9, 0.6, 6)], [5.34, look(-9, -30, -5, 1, -5)], [6.26, look(-10, -30, -5, 1, -5)]];
export function hallAt(t: number, s: number): Actor {
  const far = 4.2 * span(t, 4.4, 6.26);
  const sees = keyed(inHall, t);
  const lower = ease(span(t, 5.09, 5.41));
  const holds = mix(reads, arm([0.17, -0.3, 1.1], [0.9, 0.3, -0.75], [-0.2, -0.55, 0.7], PAPERS.fingers, 30), lower);
  const step = Math.sin((4 * Math.PI * far) / FLAT.pace);
  return { pose: walk(far, FLAT, 0, s, { ...holds, wrist: [holds.wrist[0], holds.wrist[1], holds.wrist[2] + 0.006 * step] }, pulls, sees), at: [-3.1 + far, -0.6, 0], turn: 90 };
}
const HALL: Shots = [
  [4.4, [-2.7, -8.2, 1.7, -2, 0, 2.1, 33]],
  [5.14, [-1.5, -7.6, 1.5, -0.9, 0, 1.8, 32]],
  [5.78, [1.25, -7, 1.3, 1.35, 0, 1.75, 32]],
  [6.26, [1.9, -6.8, 1.25, 1.8, 0, 1.75, 32]],
];
const HALL_TALL: Shots = [
  [4.4, [-2.9, -7.8, 1.6, -2.2, 0, 1.4, 46]],
  [5.14, [-1.5, -7.4, 1.5, -0.8, 0, 1.32, 46]],
  [5.78, [0.05, -7.2, 1.4, 0.35, 0, 1.36, 46]],
  [6.26, [0.7, -7.1, 1.35, 1.1, 0, 1.36, 46]],
];
export const hallCamera = (t: number, shape: number) => through([HALL, HALL_TALL], t, shape);

// ---------- the apron: up the stairs, one last wave, and in ----------
const RUN = 0.28;
const RISE = 0.19;
export const SILL = RISE * 19;
const FOOT = -1.55 - RUN * 18;
const y0 = FOOT - 0.098;
const STAIRS: Way = {
  pace: 2 * RUN,
  ground: (far) => (far + y0 < FOOT ? 0 : Math.min(19, Math.floor((far + y0 - FOOT) / RUN + 1e-6) + 1) * RISE),
  // his body goes up as on a slope, and levels out on the deck
  body: (far) => {
    const z = (far + y0 - FOOT) * (RISE / RUN);
    return SILL - 0.06 * Math.log(1 + Math.exp((SILL - z) / 0.06));
  },
};
const carries = firm([-0.265, 0.0, 0.862], [-0.5, 0.8, 0], LIFT, -4);
const loose = arm([0.235, -0.17, 0.99], [0.7, 0.8, -0.2], [-0.05, -0.8, -0.3], PAPERS.fingers, 10);
export function apronAt(t: number, s: number): Actor {
  const y = keyed([[5.84, -3.2], [6.98, -0.78], [7.5, -0.78], [8.02, 0.45]] as const, t, (k) => k * k * (3 - 2 * k) * 0.35 + k * 0.65);
  const far = y - y0;
  const round = ease(span(t, 6.95, 7.12));
  const back = ease(span(t, 7.46, 7.6));
  const waves = ease(span(t, 7.04, 7.16)) * (1 - ease(span(t, 7.42, 7.54)));
  const stands = ease(span(t, 6.92, 7.0)) * (1 - ease(span(t, 7.5, 7.58)));
  const wag = Math.sin(s * 7.5);
  const wave = arm([0.36 + 0.05 * wag, -0.12, 1.69], [1, 0.1, -0.5], [0.16 + 0.3 * wag, -0.12, 1], PAPERS.fingers, 0, 9);
  const sees = mix(look(-6, 0, -3, 0.9), look(-1, 14, 0, 1.9), waves);
  const pose = walk(far, STAIRS, stands, s, mix(loose, wave, waves), carries, sees);
  // he turns with small steps
  const turning = Math.sin(Math.PI * round) + Math.sin(Math.PI * back);
  const lift = (k: number) => 0.05 * turning * Math.max(0, Math.sin(2 * Math.PI * (round + back) + k));
  pose.legL.ankle = [pose.legL.ankle[0], pose.legL.ankle[1], pose.legL.ankle[2] + lift(0)];
  pose.legR.ankle = [pose.legR.ankle[0], pose.legR.ankle[1], pose.legR.ankle[2] + lift(Math.PI)];
  return { pose, at: [0, y, STAIRS.body(far)], turn: 180 - 180 * round + 180 * back };
}
const APRON: Shots = [
  [5.84, [4.9, -12.4, 2.4, 0.6, -2.1, 3.5, 28]],
  [6.6, [3.9, -10.4, 3.4, 0.45, -1.5, 4, 26]],
  [7.2, [2.3, -7.0, 4.75, 0.25, -0.7, 4.55, 24]],
  [7.55, [2.0, -6.7, 4.8, 0.2, -0.5, 4.55, 24]],
  [8.1, [1.9, -6.8, 4.85, 0.25, 0, 4.6, 24]],
];
const APRON_TALL: Shots = [
  [5.84, [3.9, -12.4, 2.5, 0.3, -2.1, 3.75, 40]],
  [6.6, [3, -10.6, 3.4, 0.2, -1.5, 4.3, 39]],
  [7.2, [1.8, -7.8, 4.6, 0.12, -0.7, 4.75, 38]],
  [7.55, [1.6, -7.5, 4.7, 0.1, -0.5, 4.75, 38]],
  [8.1, [1.5, -7.6, 4.8, 0.15, 0, 4.8, 38]],
];
export const apronCamera = (t: number, shape: number) => through([APRON, APRON_TALL], t, shape);

// ---------- the sky: off to the top right ----------
export function flightAt(t: number, s: number, shape: number) {
  const k = span(t, 7.6, 9.6);
  const tall = shape < 1;
  const at: V = tall ? [-21 + 42 * k, 26 + 20 * k, -17 + 22 * k + 24 * k * k] : [-40 + 80 * k, 22 + 22 * k, -13 + 17 * k + 26 * k * k];
  return { at, yaw: 14 + (tall ? 18 : 0), pitch: 9 + (tall ? 19 : 15) * k, roll: -9 * k + 0.8 * Math.sin(s * 0.7) };
}
export const skyCamera = (t: number, shape: number): Camera => {
  const k = span(t, 7.6, 9.6);
  return shape < 1 ? { eye: [0, -72, -2 + 3 * k], to: [0, 0, 2 + 5 * k], wide: 44 } : { eye: [0, -62, -2 + 3 * k], to: [2 * k, 0, 0.5 + 5 * k], wide: 28 * Math.max(1, 1.8 / shape) };
};
