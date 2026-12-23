// Where each service card stands on the wheel (docs/design-notes.md section 3, "Eduard Bodak"). Pure, so the server
// draws the first frame and the tests can check the loop.

/** Cards stand 120° apart: one upright at the top, and one on its way in at each side. */
const STEP = 120;
/** A card is edge-on at this lean, and shows its back beyond it. */
const EDGE_ON = 57;
/** The wheel's radius, in card widths. */
const RADIUS = 0.9;

/** How far card `i` is from the front, the short way round: 0 is the front, 1 the next, -1 the one before. */
export function away(i: number, at: number, count: number): number {
  const d = (((i - at + count / 2) % count) + count) % count;
  return d - count / 2;
}

/** `at` as the index of the card in front. */
export const front = (at: number, count: number): number => ((Math.round(at) % count) + count) % count;

export type Pose = { transform: string; dim: number; order: number; shown: boolean };

export function pose(i: number, at: number, count: number): Pose {
  const d = away(i, at, count);
  const lean = d * STEP;
  const angle = (lean * Math.PI) / 180;
  const flip = Math.max(-180, Math.min(180, (lean / EDGE_ON) * 90));
  const far = Math.abs(d);
  const x = (Math.sin(angle) * RADIUS * 100).toFixed(2);
  const y = (1 - Math.cos(angle)) * RADIUS;
  return {
    // y is in card widths too, so the wheel is round whatever the card's height
    transform: `translate(${x}%, calc(var(--card-w) * ${y.toFixed(4)})) rotate(${lean.toFixed(2)}deg) rotateY(${flip.toFixed(2)}deg)`,
    dim: Number((far <= 1 ? 1 - far * 0.55 : Math.max(0, 0.45 * (1 - (far - 1) * 2.5))).toFixed(3)),
    order: 10 - Math.round(far * 4),
    shown: far < 1.4,
  };
}
