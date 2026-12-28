import { ease, span } from "./ease";
import { STROKES } from "./holds";
import { mix, type Fingers } from "./rig";

/**
 * How he types: one finger after the other lifts off its key, presses one, holds it for a moment and lets it go. All the other fingers rest on
 * their keys. The loop ends as it begins.
 */
const LOOP = 3.6;
/** When each stroke begins (seconds), which finger (0 the first one, 4 the thumb) and which of its keys. */
type Stroke = readonly [at: number, finger: number, key: 0 | 1];
const SCORE: Record<"L" | "R", readonly Stroke[]> = {
  L: [[0, 1, 0], [0.38, 0, 0], [0.74, 3, 0], [1.1, 0, 1], [1.72, 2, 0], [2.08, 1, 1], [2.46, 0, 0], [2.84, 1, 0]],
  R: [[0.2, 0, 0], [0.56, 2, 0], [0.92, 1, 0], [1.28, 0, 1], [1.48, 4, 0], [1.9, 3, 0], [2.27, 1, 1], [2.65, 0, 0], [3.03, 1, 0], [3.24, 4, 0]],
};
/** How long a stroke takes: up, down, held, and back up with the key. */
const [UP, DOWN, HELD, BACK] = [0.15, 0.11, 0.05, 0.13];
/** The keys that move, in the order of the laptop's mesh: his left hand's six, his right hand's six, the space bar. */
const MOVING: readonly (readonly [finger: number, key: 0 | 1])[] = [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0], [3, 0]];
export const KEY_COUNT = 2 * MOVING.length + 1;
/** How far a key goes down, in metres. */
export const TRAVEL = 0.002;

/** One hand at a moment: its fingers, and which key goes down how far (0 to 1). */
function hand(side: "L" | "R", s: number) {
  const now = ((s % LOOP) + LOOP) % LOOP;
  const downs: [finger: number, key: 0 | 1, k: number][] = [];
  const fingers = STROKES.flatMap((ways, finger) => {
    const its = SCORE[side].filter((stroke) => stroke[1] === finger);
    if (!its.length) return ways[0];
    // the stroke he is in or after, and the one before: the loop's last ones come before its first
    const n = its.length;
    const i = its.filter(([at]) => at <= now).length + n - 1;
    const [at, , key] = its[i % n];
    const before = its[(i + n - 1) % n][2];
    const t = i < n ? now + LOOP - at : now - at;
    const [rest, over, pressed] = ways.slice(key * 3, key * 3 + 3);
    if (t < UP) return mix(ways[before * 3], over, ease(t / UP));
    if (t < UP + DOWN + HELD) {
      const k = ease(span(t, UP, UP + DOWN));
      // on its way from 9 mm over the key (the thumb: 7) it meets the key just before the end
      const high = finger === 4 ? 3.5 : 4.5;
      downs.push([finger, key, Math.max(0, k * (high + 1) - high)]);
      return mix(over, pressed, k);
    }
    const k = ease(span(t, UP + DOWN + HELD, UP + DOWN + HELD + BACK));
    if (k < 1) downs.push([finger, key, 1 - k]);
    return mix(pressed, rest, k);
  });
  return { fingers, downs };
}

/** Both hands at the keyboard. `busy` 0: they rest on it. */
export const typed = (side: "L" | "R", s: number, busy: number): Fingers => mix(AT_REST, hand(side, s).fingers, busy);
export const AT_REST: Fingers = STROKES.flatMap((ways) => ways[0]);
/** How far down each moving key is, in metres. */
export function keysAt(s: number, busy: number) {
  const down = new Array<number>(KEY_COUNT).fill(0);
  (["L", "R"] as const).forEach((side, n) => {
    for (const [finger, key, k] of hand(side, s).downs) {
      const at = finger === 4 ? KEY_COUNT - 1 : n * MOVING.length + MOVING.findIndex(([f, q]) => f === finger && q === key);
      down[at] = Math.max(down[at], TRAVEL * k * busy);
    }
  });
  return down;
}
