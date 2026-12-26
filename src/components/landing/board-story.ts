// The story of two boards, as one GSAP timeline after another, so it can be stopped in the middle of any move. Between
// two pairs the night falls and the names change in the dark: there is never a cut (docs/design-notes.md section 9).
import gsap from "gsap";
import type { RoundVerdict } from "@/core/last-round";

/** A board. Its days are counted back from the deadline: 13 is 13 days before it, -8 is 8 days after. */
export type BoardRow = { name: string; verdict: RoundVerdict; result: number; from: number; to: number; facts: string[] };

/** Where a marksheet comes to rest, in percent of its height down from the horizon: over it, half-way through, or in the sea. */
export const REST = { ready: -112, tight: -50, late: 14 };
/** Where the night stops on a student's side, in percent of its width out from the middle. */
export const NIGHT = { ready: 35, tight: 35, late: 0 };
/** The two marksheets turn a little to each other, in degrees. */
export const LEAN = [9, -9];

const DAY = 66; // the night, with all the days still to come
const AFLOAT = 30; // a marksheet that waits for its result
const SUNK = 80; // too deep to be seen
const PER_DAY = 0.035; // seconds
const out = (i: number) => (i ? 1 : -1);
/** Both sides of a marksheet while it waits: its back is on show, and its face will come round from the middle, out of the light. */
const waiting = (i: number) => ({ back: { rotationY: LEAN[i], rotationX: -5 }, face: { rotationY: LEAN[i] - 180 * out(i), rotationX: 5 } });
/** How much light falls on a marksheet: 1 by day, facing the horizon. */
const lit = (light: number) => ({ filter: `brightness(${light})` });
const NIGHT_LIGHT = lit(0.6);

/**
 * From the night to the result of these two, and the time to read it. `clock` holds the day on show and `write` prints
 * it. Labels: "day" when the days begin to run, "end" at the result.
 */
export function tell(race: HTMLElement, pair: BoardRow[], clock: { left: number }, write: () => void): gsap.core.Timeline {
  const all = gsap.utils.selector(race);
  const lanes = all(".boards-lane");
  const part = (i: number, name: string) => lanes[i].querySelector(name);
  const [veils, sheets, backs, faces] = [".boards-veil", ".boards-sheet", ".boards-back", ".boards-front"].map((name) => all(name));
  const sides = [...backs, ...faces];

  gsap.set(veils, { x: 0, xPercent: 0 });
  gsap.set(sheets, { y: 0, yPercent: SUNK, opacity: 0 });
  gsap.set(sides, { transformPerspective: 640, rotation: (i) => -LEAN[i % 2] / 8, ...NIGHT_LIGHT });
  sheets.forEach((_, i) => {
    gsap.set(backs[i], waiting(i).back);
    gsap.set(faces[i], waiting(i).face);
  });
  gsap.set(all(".boards-say, .boards-shade, .boards-stamp"), { opacity: 0 });

  const tl = gsap.timeline({ defaults: { ease: "power2.inOut" } });
  /** Other words for a student: at `at` the old ones go, and at `then` the new ones come. */
  const says = (i: number, before: string, after: string, at: number, then: number) =>
    tl
      .to(part(i, `[data-say="${before}"]`), { opacity: 0, y: -8, duration: 0.25, ease: "power1.in" }, at)
      .fromTo(part(i, `[data-say="${after}"]`), { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.45, ease: "power2.out", immediateRender: false }, then);

  // a day dawns, and the calendar goes back
  const start = Math.max(...pair.map((b) => b.result)) + 4;
  tl.to(clock, { left: start, duration: 1.5, onUpdate: write }, 0.1)
    .to(veils, { xPercent: (i) => out(i) * DAY, duration: 1.8 }, 0)
    .to(sides, { ...lit(1), duration: 1.5 }, 0.3)
    .to(sheets, { opacity: 1, duration: 0.5, stagger: 0.15 }, 0.5)
    .to(sheets, { yPercent: AFLOAT, duration: 1.3, ease: "power2.out", stagger: 0.15 }, 0.5)
    .fromTo(all('[data-say="waiting"]'), { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.45, ease: "power2.out", immediateRender: false }, 1.4)
    .addLabel("day", 1.9);

  // the days run from one event to the next, and the night comes nearer with them
  let at = 2.2;
  let today = start;
  const run = (day: number) => {
    const duration = 0.3 + (today - day) * PER_DAY;
    tl.to(clock, { left: day, duration, ease: "sine.inOut", onUpdate: write }, at).to(veils, { xPercent: (i) => out(i) * (NIGHT.ready + ((DAY - NIGHT.ready) * day) / start), duration, ease: "sine.inOut" }, at);
    at += duration;
    today = day;
  };
  const events = pair.flatMap((b, i) => [
    { i, day: b.result, ready: false },
    ...(b.verdict === "late" ? [] : [{ i, day: b.verdict === "ready" ? b.to : b.from, ready: true }]),
  ]);
  for (const { i, day, ready } of events.sort((a, b) => b.day - a.day)) {
    run(day);
    const { verdict } = pair[i];
    if (!ready) {
      // the result is out: the marksheet turns over. Its back turns away from the light, its face comes out of it
      tl.to([backs[i], faces[i]], { rotationY: `+=${180 * out(i)}`, duration: 1 }, at).to(sheets[i], { yPercent: REST.late, duration: 1 }, at);
      tl.to(backs[i], { ...lit(0.35), duration: 0.5, ease: "power2.in" }, at);
      tl.fromTo(faces[i], lit(1.12), { ...lit(1), duration: 0.5, ease: "power2.out", immediateRender: false }, at + 0.5);
      says(i, "waiting", "out", at + 0.2, at + 0.5);
      at += 1;
      continue;
    }
    // the papers are ready: it's stamped and goes up through the line. With only quick papers in time, it's half-way
    says(i, "out", "end", at, at + 1.1);
    if (verdict === "ready") {
      tl.fromTo(part(i, ".boards-stamp"), { opacity: 0, scale: 1.7 }, { opacity: 1, scale: 1, duration: 0.32, ease: "power3.in", immediateRender: false }, at);
      tl.to(part(i, ".boards-shade"), { opacity: 1, duration: 0.5 }, at + 1);
      at += 0.3;
    }
    tl.to(sheets[i], { yPercent: REST[verdict], duration: 1.2 }, at);
    at += 1.25;
  }

  // the deadline: the night closes over whoever is late
  run(0);
  pair.forEach(({ verdict }, i) => {
    if (verdict !== "late") return;
    tl.to(veils[i], { xPercent: 0, duration: 1.1 }, at).to(faces[i], { ...NIGHT_LIGHT, duration: 1.1 }, at);
    says(i, "out", "end", at + 0.2, at + 0.5);
  });
  at += 1.2;
  tl.addLabel("end", at).to({}, { duration: 2.8 }, at);

  // they float all the time, in whole swings, so the last one ends with the story
  const swings = Math.round(tl.duration() / 2.4);
  return tl.to(all(".boards-sway"), { y: (i) => -3 * out(i), rotation: (i) => 0.6 * out(i), duration: tl.duration() / swings, ease: "sine.inOut", repeat: swings - 1, yoyo: true }, 0);
}

/** The night falls over both, wherever they are, and they sink back and turn over. */
export function nightfall(race: HTMLElement): gsap.core.Timeline {
  const all = gsap.utils.selector(race);
  return gsap
    .timeline({ defaults: { duration: 1.1, ease: "power2.inOut" } })
    .to(all(".boards-veil"), { xPercent: 0 }, 0)
    .to(all(".boards-back"), { rotationY: (i) => waiting(i).back.rotationY, ...NIGHT_LIGHT }, 0)
    .to(all(".boards-front"), { rotationY: (i) => waiting(i).face.rotationY, ...NIGHT_LIGHT }, 0)
    .to(all(".boards-sway"), { y: 0, rotation: 0 }, 0)
    .to(all(".boards-sheet"), { yPercent: SUNK }, 0)
    .to(all(".boards-sheet"), { opacity: 0, duration: 0.35 }, 0.7)
    .to(all(".boards-say, .boards-shade"), { opacity: 0, duration: 0.3 }, 0);
}
