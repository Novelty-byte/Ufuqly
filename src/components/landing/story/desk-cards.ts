import { AT, CELL, cut } from "./cards";
import { cameraAt, ease, span } from "./film";
import { stand } from "./gl";
import { about, add, mix, times, turned, type V } from "./rig";

/** A flat picture in the room: where, how large, which way it faces, and which part of the big picture it shows. */
export type Flat = { cut: readonly number[]; size: readonly [number, number]; at: V; right: V; up: V; tint: readonly [number, number, number, number]; /** In front of everything, like letters on a comic's page. */ over?: true; /** A whole card of paper: nothing behind it shows. */ solid?: boolean };
/** A place on the screen: across (-1 to 1), up (-1 to 1), how wide (half screen heights), leaning and turned in degrees. */
type Spot = readonly [x: number, y: number, wide: number, lean: number, turn: number];

/** A comic's pop: a little too far, then back. */
export const pop = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2);
const LAPTOP: V = [0, -0.745, 0.9];
const PAPER = [0.973, 0.957, 0.918] as const;
const BLUE = [0.12, 0.5, 0.68] as const;

/** Where everything stands, for a wide screen and for a tall one. */
const WIDE = {
  search: [0.45, 0.42, 1.25, 2, -8],
  typing: [-0.36, -0.42, 0.62, 0, 0],
// none covers another's words
  found: [[0.55, 0.47, 0.68, 4, -10], [0.845, 0.38, 0.68, -4, -14], [-0.5, 0.05, 0.68, -5, 14], [0.555, -0.01, 0.68, 5, -12], [0.845, -0.12, 0.68, -6, -14], [-0.815, -0.13, 0.68, 4, 18], [0.5, -0.5, 0.68, -3, -8], [-0.56, -0.47, 0.68, 6, 10]],
  enough: [0.12, 0.62, 0.92, 0, 0],
  surprise: [0.09, 0.42, 1.1, 0, 0],
  ufuqly: [0.42, 0.2, 1.3, -2, -10],
  small: [0.2, 0.62, 0.6, 0, 0],
  // a step up for each month
  plan: [[0.09, -0.22, 0.64, -2, 0], [0.34, 0.01, 0.64, 1.5, 0], [0.59, 0.24, 0.64, -1.5, 0], [0.84, 0.47, 0.64, 2, 0]],
  pass: [0.36, 0.05, 1.45, -6, -6],
} as const;
type Spots = { [K in keyof typeof WIDE]: K extends "found" | "plan" ? readonly Spot[] : Spot };
const TALL: Spots = {
  search: [-0.22, 0.32, 0.64, 2, -4],
  typing: [-0.42, -0.36, 0.46, 0, 0],
  found: [[-0.42, 0.6, 0.46, -5, 6], [0.41, 0.575, 0.46, 4, -8], [-0.45, 0.31, 0.46, 5, 10], [0.39, 0.245, 0.46, -5, -10], [0.41, -0.35, 0.44, 6, -8], [-0.46, -0.31, 0.44, -7, 10]], // two fewer: the caption stands there
  enough: [0.62, -0.045, 0.42, 0, 0], // beside his head, between the cards
  surprise: [0.62, 0.08, 0.6, 0, 0],
  ufuqly: [0, 0.4, 0.82, -2, 0],
  small: [0, 0.75, 0.24, 0, 0],
  // two by two, each a little higher than the one before
  plan: [[-0.48, 0.235, 0.4, -2, 0], [0.48, 0.255, 0.4, 1.5, 0], [-0.48, 0.52, 0.4, 1.5, 0], [0.48, 0.54, 0.4, -1.5, 0]],
  pass: [0, 0.36, 0.84, -5, 0],
};

/** On a phone held sideways the caption stands at the bottom right, and the chat button beside it: no window there, and the rest above them. */
const LOW: Spots = { ...WIDE, typing: [-0.42, -0.26, 0.62, 0, 0], found: WIDE.found.map(([x, y, ...how]) => [x, x > 0 ? y + 0.1 : y, ...how] as const), pass: [0.36, 0.24, 1.1, -6, -6] };
const UNDER_CAPTION = 6;

/** The cards of the room at a time of the film. `shape`: the screen's width for its height. `low`: a phone held sideways. */
export function deskCards(shape: number, typed: readonly number[], low = false) {
  const spots: Spots = shape < 1 ? TALL : low ? LOW : WIDE;
  const fit = shape < 1 ? 1.08 : Math.min(1, shape / 2.2);
  /** From a place on the screen, as the camera sees it at `t`, to a place in the room. */
  const put = (t: number, far: number, [x, y, wide, lean, turn]: Spot) => {
    const { eye, to, wide: angle } = cameraAt(t, shape);
    const { right, up, back } = stand(eye, to);
    const half = Math.tan((angle * Math.PI) / 360) * far;
    const r = about(back, lean);
    const q = about(up, turn);
    return { at: add(add(eye, times(back, -far)), add(times(right, x * shape * half), times(up, y * half))), right: turned(r, turned(q, right)), up: turned(r, up), wide: wide * fit * half };
  };
  type Put = ReturnType<typeof put>;
  const S = put(0.6, 2.5, spots.search);
  const T = put(0.6, 2.7, spots.typing);
  const F = spots.found.map((spot, i) => put(1.95, 1.75 - 0.05 * (i % 4), spot));
  const E = put(1.9, 1.6, spots.enough);
  const G = put(2.6, 1.9, spots.surprise);
  const U = put(2.8, 2.2, spots.ufuqly);
  const small = put(3.4, 2.45, spots.small);
  const P = spots.plan.map((spot) => put(3.4, 2.4, spot));
  const B = put(4.1, 1.9, spots.pass);

  const out: Flat[] = [];
  const full = (n: number) => ({ cut: cut(n), shape: CELL.h / CELL.w });
  const show = (n: number, p: Put, size: number, fade = 1, from = full(n)) => {
    if (size > 0.01 && fade > 0.004) out.push({ cut: from.cut, size: [p.wide * size, p.wide * size * from.shape], at: p.at, right: p.right, up: p.up, tint: [1, 1, 1, fade], over: true, solid: n <= AT.pass });
  };
  /** Out of the laptop, in a small arc, to its place. */
  const fly = (p: Put, k: number, spin = 0): [Put, number] => {
    const e = ease(k);
    const r = about([0, -1, 0], spin * (1 - e));
    return [{ ...p, at: add(mix(LAPTOP, p.at, e), [0, 0, 0.16 * Math.sin(Math.PI * e)]), right: turned(r, p.right), up: turned(r, p.up) }, 0.08 + 0.92 * pop(k)];
  };
  const drift = (p: Put, s: number, i: number): Put => ({ ...p, at: add(p.at, [0, 0, 0.006 * Math.sin(s * 0.9 + i * 1.7)]) });

  return (t: number, s: number): Flat[] => {
    out.length = 0;
    // 1. he types; what he types stands beside him
    const asks = Math.min(pop(span(t, 0.1, 0.26)), 1 - ease(span(t, 0.98, 1.1)));
    if (asks > 0) {
      const p = drift(S, s, 0);
      const shape1 = 132 / CELL.w;
      show(AT.search, p, asks, 1, { cut: cut(AT.search, 0, 0, CELL.w, 132), shape: shape1 });
      const letters = Math.round(span(t, 0.24, 0.86) * (typed.length - 1));
      const px = (p.wide * asks) / CELL.w;
      const flat = (x0: number, x1: number, high: number, tint: Flat["tint"]) => {
        const x = ((x0 + x1) / 2 - CELL.w / 2) * px;
        const y = (66 - 60) * px;
        out.push({ cut: cut(AT.tick, 216, 16, 24, 24), size: [(x1 - x0) * px, high * px], at: add(p.at, add(times(p.right, x), times(p.up, y))), right: p.right, up: p.up, tint, over: true });
      };
      if (letters < typed.length - 1) flat(typed[letters], CELL.w - 58, 64, [...PAPER, 1]);
      if (letters < typed.length - 1 || Math.sin(s * 6) > 0) flat(typed[letters] + 3, typed[letters] + 8, 46, [...BLUE, 1]);
      const beat = Math.max(0, Math.sin(s * 7.3));
      show(AT.typing, { ...T, at: add(T.at, [0, 0, 0.004 * beat]) }, Math.min(pop(span(t, 0.2, 0.32)), 1 - ease(span(t, 0.86, 0.96))) * (1 + 0.05 * beat));
    }
    // 2. more and more windows; 3. all of them fall
    F.forEach((p, i) => {
      if (low && i === UNDER_CAPTION) return;
      const k = span(t, 1.02 + 0.098 * i, 1.26 + 0.098 * i);
      const fall = Math.max(0, t - (2.34 + 0.02 * ((i * 5) % 8)));
      if (k <= 0 || fall > 0.5) return;
      const [q, size] = fly(drift(p, s, i), k, i % 2 ? 40 : -40);
      const r = about([0, -1, 0], (i % 2 ? 1 : -1) * 260 * fall ** 1.4);
      show(AT.found + i, { ...q, at: add(q.at, [0, 0, -14 * fall * fall]), right: turned(r, q.right), up: turned(r, q.up) }, size);
    });
    show(AT.enough, E, Math.min(pop(span(t, 1.72, 1.8)), 1 - ease(span(t, 2.02, 2.1))) * (1 + 0.03 * Math.sin(s * 23)));
    show(AT.surprise, G, Math.min(pop(span(t, 2.5, 2.58)), 1 - ease(span(t, 2.86, 2.94))));
    // one stays: Ufuqly. Later it stands over the plan
    const comes = span(t, 2.4, 2.66);
    if (comes > 0) {
      const over = ease(span(t, 3.0, 3.22));
      const [q, size] = fly(drift(U, s, 3), comes);
      show(AT.ufuqly, over > 0 ? mix(q, drift(small, s, 3), over) : q, size * (1 - ease(span(t, 3.98, 4.08))));
    }
    // 4. the plan, a card for each month, and a tick on each. At last they come together and are his boarding pass
    const away = ease(span(t, 3.96, 4.12));
    P.forEach((p, i) => {
      const k = span(t, 3.08 + 0.09 * i, 3.3 + 0.09 * i);
      if (k <= 0 || away === 1) return;
      const [flown, size] = fly(drift(p, s, i), k, -25);
      const q = { ...flown, at: mix(flown.at, B.at, away) };
      const now = size * (1 - 0.7 * away);
      show(AT.plan + i, q, now);
      const done = pop(span(t, 3.5 + 0.09 * i, 3.6 + 0.09 * i));
      const px = (p.wide / CELL.w) * now;
      show(AT.tick, { ...q, at: add(q.at, add(times(q.right, (436 - CELL.w / 2) * px), times(q.up, (CELL.h / 2 - 272) * px))), wide: 74 * px }, done, 1, { cut: cut(AT.tick, 4, 4, 124, 124), shape: 1 });
    });
    const pass = span(t, 4.06, 4.24);
    if (pass > 0) show(AT.pass, drift(B, s, 5), pop(pass));
    return out;
  };
}
