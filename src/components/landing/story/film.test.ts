import { describe, expect, it } from "vitest";
import { messages as en } from "@/messages/en";
import { messages as ur } from "@/messages/ur-roman";
import { AT, CELL, cut } from "./cards";
import { deskCards } from "./desk-cards";
import { cameraAt, CUTS, END, poseAt, SCENES, UPRIGHT } from "./film";
import { both4, lens, look } from "./gl";
import { apronAt, apronCamera, hallAt, hallCamera, skyCamera, type Actor } from "./journey";
import { add, long, sub, times, type Pose, type V } from "./rig";
import { AT_REST, keysAt, TRAVEL, typed } from "./typing";

const STEP = 0.002;
const desk = (t: number): Actor => ({ pose: poseAt(t, 1), at: [0, 0, 0], turn: 0 });
/** Each place: from when to when it's on the screen, who is in it and where the camera stands. */
const PLACES = [
  { name: "his room", from: 0, to: CUTS[0][1], him: desk, camera: cameraAt },
  { name: "the airport", from: CUTS[0][0], to: CUTS[1][1], him: (t: number) => hallAt(t, 1), camera: hallCamera },
  { name: "the stairs", from: CUTS[1][0], to: CUTS[2][1], him: (t: number) => apronAt(t, 1), camera: apronCamera },
  { name: "the sky", from: CUTS[2][0], to: END, him: undefined, camera: skyCamera },
];
/** The furthest that each thing moves in one step. */
function fastest<K extends string>(from: number, to: number, where: (t: number) => Record<K, V>) {
  let before = where(from);
  const most = Object.fromEntries(Object.keys(before).map((k) => [k, 0])) as Record<K, number>;
  for (let t = from + STEP; t < to; t += STEP) {
    const now = where(t);
    for (const k in now) most[k] = Math.max(most[k], long(sub(now[k], before[k])));
    before = now;
  }
  return most;
}

describe("the story's film", () => {
  it("has a caption for every scene, in both languages, and each stands long enough to be read", () => {
    for (const { landing } of [en, ur]) expect(landing.story.scenes).toHaveLength(SCENES.length);
    const ends = SCENES.map((to) => Math.min(to, END));
    // a whole screen of scrolling is about 1.27 of the film's time
    ends.forEach((to, i) => expect(to - (ends[i - 1] ?? 0), `scene ${i + 1}`).toBeGreaterThan(0.6));
  });

  it.each(PLACES)("never jumps in $name: the camera and he move smoothly, on a laptop and on a phone", ({ from, to, him, camera }) => {
    for (const shape of [2.2, UPRIGHT]) {
      const { eye, aim } = fastest(from, to, (t) => ({ eye: camera(t, shape).eye, aim: camera(t, shape).to }));
      expect(eye, `camera at shape ${shape}`).toBeLessThan(0.04);
      expect(aim, `its aim at shape ${shape}`).toBeLessThan(0.04);
    }
    if (!him) return;
    const { stands, ...limbs } = fastest(from, to, (t) => {
      const { pose, at } = him(t);
      return { "hand L": pose.L.wrist, "hand R": pose.R.wrist, "foot L": pose.legL.ankle, "foot R": pose.legR.ankle, stands: at };
    });
    for (const [limb, far] of Object.entries(limbs)) expect(far, limb).toBeLessThan(0.03);
    expect(stands, "where he stands").toBeLessThan(0.02);
  });

  it.each(PLACES.filter(({ him }) => him))("bends his fingers and turns his hands without a snap in $name", ({ from, to, him }) => {
    const hands = (t: number) => {
      const { L, R } = (him as (t: number) => Actor)(t).pose satisfies Pose;
      return { fingers: [...L.fingers, ...R.fingers], turns: [...L.hand, ...L.palm, ...R.hand, ...R.palm] };
    };
    const most = { fingers: 0, turns: 0 };
    let before = hands(from);
    for (let t = from + STEP; t < to; t += STEP) {
      const now = hands(t);
      for (const k of ["fingers", "turns"] as const) most[k] = Math.max(most[k], ...now[k].map((x, i) => Math.abs(x - before[k][i])));
      before = now;
    }
    expect(most.fingers, "degrees").toBeLessThan(3);
    expect(most.turns, "of a direction's length").toBeLessThan(0.05);
  });

  it("types one finger after the other, each on its own key, and the loop has no seam", () => {
    const PICTURE = 1 / 60;
    for (const side of ["L", "R"] as const) {
      const at = (s: number) => typed(side, s, 1);
      expect(at(3.6)).toEqual(at(0));
      const busy = new Set<number>();
      for (let s = 0; s < 3.6; s += PICTURE) {
        const now = at(s);
        now.forEach((x, i) => expect(Math.abs(at(s + PICTURE)[i] - x), `joint ${i} at ${s.toFixed(2)}`).toBeLessThan(7));
        // a finger that isn't on one of its keys: at most two at once
        const moving = [0, 1, 2, 3, 4].filter((f) => {
          const next = at(s + PICTURE);
          return now.slice(f * 4, f * 4 + 4).some((x, i) => Math.abs(next[f * 4 + i] - x) > 0.3);
        });
        moving.forEach((f) => busy.add(f));
        expect(moving.length, `fingers moving at ${s.toFixed(2)}`).toBeLessThanOrEqual(2);
      }
      expect(busy.size).toBeGreaterThanOrEqual(4);
      expect(typed(side, 1.234, 0)).toEqual(AT_REST);
    }
    const down = Array.from({ length: 216 }, (_, i) => keysAt(i * PICTURE, 1));
    // every key that moves goes all the way down, and never further
    down[0].forEach((_, key) => expect(Math.max(...down.map((keys) => keys[key])), `key ${key}`).toBeCloseTo(TRAVEL, 4));
  });

  it("cuts no card off at the sides of an upright phone", () => {
    const cards = deskCards(UPRIGHT, [100, 460]);
    const search = String(cut(AT.search).slice(0, 2));
    const wide = { far: 0, t: 0 };
    for (let t = 0; t < CUTS[0][0]; t += 0.01) {
      const { eye, to, wide: angle } = cameraAt(t, UPRIGHT);
      const view = both4(lens(angle, UPRIGHT, 0.05, 60), look(eye, to));
      for (const { at, right, up, size } of cards(t, 1).filter((card) => card.solid || String(card.cut.slice(0, 2)) === search))
        for (const [x, y] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) {
          const p = add(at, add(times(right, x * size[0]), times(up, y * size[1])));
          const on = (row: number) => view[row] * p[0] + view[4 + row] * p[1] + view[8 + row] * p[2] + view[12 + row];
          const far = Math.abs(on(0) / on(3));
          if (far > wide.far) Object.assign(wide, { far, t });
        }
    }
    expect(wide.far, `the furthest corner, at ${wide.t.toFixed(2)}`).toBeLessThan(1);
  });

  it("hangs only cards and words in his room, nothing that runs across it", () => {
    for (const shape of [2.2, UPRIGHT]) {
      const cards = deskCards(shape, [100, 460]);
      for (let t = 0; t < CUTS[0][1]; t += 0.02) for (const { size } of cards(t, 1)) expect(size[0], `at ${t.toFixed(2)}`).toBeLessThan(1.2);
    }
  });

  // the caption: how many lines it has there, and its place, as in landing.css
  it.each([[844, 390, 3], [932, 430, 3], [667, 331, 4]])("leaves every card free of the header and the caption on a phone held sideways, %i by %i", (w, h, lines) => {
    const header = 64;
    const caption = { left: w - 24 - (w / 2 - 144), right: w - 24 + 5 };
    const above = header / h;
    const shape = w / (h - header);
    for (const t of [1.98, 2.2, 3, 3.4, 3.9, 4.3]) {
      // "Then he finds Ufuqly." is shorter
      const top = h - 16 - ((t === 3 ? 2 : lines) * 17.7 + 19);
      const { eye, to, wide } = cameraAt(t, shape);
      const view = both4(lens(wide, shape, 0.05, 60, 1 - above, above), look(eye, to));
      const cards = deskCards(shape, [100, 460], true)(t, 1).filter((card) => card.over);
      expect(cards.length).toBeGreaterThan(0);
      for (const { at, right, up, size } of cards)
        for (const [x, y] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) {
          const p = add(at, add(times(right, x * size[0]), times(up, y * size[1])));
          const [a, b, q] = [0, 1, 3].map((r) => view[r] * p[0] + view[4 + r] * p[1] + view[8 + r] * p[2] + view[12 + r]);
          const [px, py] = [((a / q + 1) / 2) * w, ((1 - b / q) / 2) * h];
          expect(py, `a corner under the header at ${t}`).toBeGreaterThan(header - 8);
          expect(px > caption.left && px < caption.right && py > top, `a corner under the caption at ${t}: ${Math.round(px)}, ${Math.round(py)}`).toBe(false);
        }
    }
  });

  it.each([[1440, 900], [1351, 607], [390, 844]])("lets no card and no cry cover a card's words at %i by %i", (w, h) => {
    // as in story-film.tsx: on an upright screen the scenes take only a part of the height
    const shape = Math.max(w / h, UPRIGHT);
    for (const [t, kind, count, words] of [
      [1.98, AT.found, 8, [[34, 420, 85, 195], [34, 360, 268, 300]]],
      [3.9, AT.plan, 4, [[36, 380, 50, 200], [36, 200, 262, 300]]],
    ] as const) {
      const { eye, to, wide } = cameraAt(t, shape);
      const view = both4(lens(wide, shape, 0.05, 60), look(eye, to));
      const papers = deskCards(shape, [100, 460])(t, 1).flatMap((card) => {
        const n = Array.from({ length: count }, (_, i) => String(cut(kind + i))).indexOf(String(card.cut));
        /** From a place on the drawn card to one on the screen. */
        const on = (x: number, y: number) => {
          const p = add(card.at, add(times(card.right, (x / CELL.w - 0.5) * card.size[0]), times(card.up, (0.5 - y / CELL.h) * card.size[1])));
          const [a, b, q] = [0, 1, 3].map((r) => view[r] * p[0] + view[4 + r] * p[1] + view[8 + r] * p[2] + view[12 + r]);
          return [(a / q) * shape, -b / q];
        };
        if (String(card.cut) === String(cut(AT.enough))) return [{ n: -1, on, edge: [on(10, 75), on(490, 75), on(490, 250), on(10, 250)] }];
        return n < 0 ? [] : [{ n, on, edge: [on(6, 6), on(494, 6), on(494, 322), on(6, 322)] }];
      });
      expect(papers.length).toBeGreaterThanOrEqual(4);
      papers.forEach(({ n, on }, i) => {
        if (n < 0) return;
        for (const [left, right, top, bottom] of words)
          for (const x of [left, (left + right) / 2, right])
            for (const y of [top, bottom]) {
              const [px, py] = on(x, y);
              const above = papers.slice(i + 1).filter(({ edge }) => edge.every(([ax, ay], k) => {
                const [bx, by] = edge[(k + 1) % 4];
                return (bx - ax) * (py - ay) - (by - ay) * (px - ax) > 0;
              }));
              expect(above.map((card) => card.n), `on card ${n} of the scene at ${t}`).toEqual([]);
            }
      });
    }
  });
});
