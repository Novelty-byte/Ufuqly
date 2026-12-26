import { describe, expect, it } from "vitest";
import { messages as en } from "@/messages/en";
import { messages as ur } from "@/messages/ur-roman";
import { cameraAt, CUTS, END, poseAt, SCENES } from "./film";
import { apronAt, apronCamera, hallAt, hallCamera, skyCamera, type Actor } from "./journey";
import { long, sub, type V } from "./rig";

const STEP = 0.002;
const desk = (t: number): Actor => ({ pose: poseAt(t, 1), at: [0, 0, 0], turn: 0 });
/** Each place: from when to when it's on the screen, who is in it and where the camera stands. */
const PLACES = [
  { name: "his room", from: 0, to: CUTS[0][1], him: desk, camera: cameraAt },
  { name: "the airport", from: CUTS[0][0], to: CUTS[1][1], him: (t: number) => hallAt(t, 1), camera: hallCamera },
  { name: "the stairs", from: CUTS[1][0], to: CUTS[2][1], him: (t: number) => apronAt(t, 1), camera: apronCamera },
  { name: "the sky", from: CUTS[2][0], to: END, him: undefined, camera: skyCamera },
];
/** The furthest that something moves in one step, and when. */
function fastest(from: number, to: number, where: (t: number) => V) {
  let most = { far: 0, t: from };
  for (let t = from + STEP; t < to; t += STEP) {
    const far = long(sub(where(t), where(t - STEP)));
    if (far > most.far) most = { far, t };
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
    for (const shape of [2.2, 0.46]) {
      expect(fastest(from, to, (t) => camera(t, shape).eye).far, `camera at shape ${shape}`).toBeLessThan(0.04);
      expect(fastest(from, to, (t) => camera(t, shape).to).far, `its aim at shape ${shape}`).toBeLessThan(0.04);
    }
    if (!him) return;
    for (const part of ["L", "R"] as const) expect(fastest(from, to, (t) => him(t).pose[part].wrist).far, `hand ${part}`).toBeLessThan(0.03);
    for (const part of ["legL", "legR"] as const) expect(fastest(from, to, (t) => him(t).pose[part].ankle).far, `foot ${part}`).toBeLessThan(0.03);
    expect(fastest(from, to, (t) => him(t).at).far, "where he stands").toBeLessThan(0.02);
  });
});
