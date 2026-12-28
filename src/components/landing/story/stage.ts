import { AT, CELL, cut, drawCards, SIGN, type StoryText } from "./cards";
import { deskCards, pop, type Flat } from "./desk-cards";
import { busyAt, cameraAt, CUTS, ease, lampsAt, poseAt, span, type Camera } from "./film";
import { both4, flatLens, lens, look, meshes, NEAREST, picture, programs, undo, type Mesh, type Program } from "./gl";
import { LIFT, PAPERS, PULL } from "./holds";
import { apronAt, apronCamera, flightAt, hallAt, hallCamera, SILL, skyCamera, type Actor } from "./journey";
import { about, add, both, Rig, times, unit, type Pose, type V } from "./rig";
import { keysAt } from "./typing";
import { framed, placed } from "./walk";

export type Lamps = Record<string, { most: number; tint: V }>;
export type StoryFiles = Record<string, string>;
/** A lamp for him and his things: a place and how soft its light falls off, or a direction (the last number 0). */
type Lamp = { at: readonly [number, number, number, number]; glow: V };
/** All that lights him in one place. `from`: how the first lamp sees him, `soft`: see SHADOW in gl.ts; `gate`: what its light has to pass. */
type Light = { on: readonly Lamp[]; up: V; down: V; gate: number; from: Float32Array; soft: readonly [number, number, number, number] };
type Thing = readonly [Mesh, Float32Array];
/** A place of the film: its large pieces, its small ones, its lamps in alphabetical order. */
type Set = { meshes: Mesh[]; light: WebGLTexture[]; lamps: string[] };

const LAMP: V = [-0.318, -0.862, 1.27];
const ROOM_SUN = unit([-0.9, 0.1, 0.37]);
const HALL_SUN = unit([0.62, 0.86, 0.4]);
const APRON_SUN = unit([-0.52, -0.66, 0.54]);
const SKY_SUN = unit([-0.55, -0.5, 0.62]);
const NOWHERE: Lamp = { at: [0, 0, 1, 0], glow: [0, 0, 0] };
/** Something dark under his floor, or the sky would shine through between the boards. */
const UNDER: Flat = { cut: cut(AT.tick, 216, 16, 24, 24), size: [3.8, 6], at: [0, -1, -0.05], right: [1, 0, 0], up: [0, 1, 0], tint: [0.03, 0.02, 0.02, 1] };
const DARK = 1536;
const STILL = placed([0, 0, 0]);
const NIGHT = [[0.16, 0.27, 0.42], [0.1, 0.18, 0.33], [0.06, 0.11, 0.24], [0.04, 0.07, 0.17]];
const DAY = [[1, 0.86, 0.72], [0.95, 0.89, 0.84], [0.72, 0.84, 0.92], [0.44, 0.63, 0.8]];
const HIGH = [[0.99, 0.87, 0.74], [0.9, 0.9, 0.88], [0.6, 0.79, 0.91], [0.3, 0.55, 0.77]];
const flat = (list: readonly (readonly number[])[]) => new Float32Array(list.flat());
const plus = (...v: V[]) => v.reduce(add);

/** Which place the film is in, and how far the cut to the next one has gone. */
function whereAt(t: number) {
  const next = CUTS.findIndex(([, to]) => t < to);
  return next < 0 ? { i: CUTS.length, k: 0 } : { i: next, k: span(t, CUTS[next][0], CUTS[next][1]) };
}

/**
 * The whole film, drawn at any moment: `draw(t, s, part)` with t from the scroll, s from the clock, and how much of the screen's height
 * the scenes take: under that stand the captions. It's ready as soon as the place at the moment `from` is; `has(t)` tells which others are.
 */
export async function mountStory(canvas: HTMLCanvasElement, files: StoryFiles, lamps: Lamps, text: StoryText, fonts: { head: string; body: string; comic: string }, from = 0) {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false, stencil: true, powerPreference: "high-performance" });
  if (!gl) throw new Error("story: no WebGL");
  const place = async (name: string): Promise<Set> => {
    const its = Object.keys(lamps).filter((n) => n.startsWith(`${name}-`)).sort();
    const [{ meshes: m }, ...light] = await Promise.all([meshes(gl, files[name]), ...its.map((n) => picture(gl, files[n], true))]);
    return { meshes: m, light, lamps: its };
  };
  // the first place, the cards and the programs get ready side by side: each of them waits for something else
  const student = meshes(gl, files.him);
  const { use, need } = programs(gl, student.then(({ bones }) => bones!.length));
  const start = whereAt(from).i;
  const first = Promise.all([need(...(start ? ["hall", "hallSmall"] as const : ["room", "roomSmall"] as const), "sky", "card", "pane", "him", "himShadow", "nearest"), start ? undefined : place("room")]);
  first.catch(() => {});
  const [him, cards] = await Promise.all([student, drawCards(text, fonts)]);
  const sheet = await picture(gl, cards.canvas);
  const rig = new Rig(him.bones!);

  /** A picture of distances, as his shadow is drawn from. */
  const distances = (size: number, look: number, compare: number) => {
    const it = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, it);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, look], [gl.TEXTURE_MAG_FILTER, look], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, compare], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const into = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, into);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, it, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { it, into };
  };
  const shade = distances(DARK, gl.LINEAR, gl.COMPARE_REF_TO_TEXTURE);
  const nearest = distances(NEAREST, gl.NEAREST, gl.NONE);
  gl.enable(gl.DEPTH_TEST);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const nothing = gl.createVertexArray();
  // the same shadow picture, read as plain distances
  const plain = gl.createSampler();
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.NONE]]) gl.samplerParameteri(plain, k, v);
  gl.bindSampler(6, plain);

  /** How far down each key of his laptop is. */
  let pressed: readonly number[] = [];
  const bind = (slot: number, it: WebGLTexture) => {
    gl.activeTexture(gl.TEXTURE0 + slot);
    gl.bindTexture(gl.TEXTURE_2D, it);
  };
  const mesh = (p: Program, m: Mesh) => {
    gl.uniform3fv(p.at("uLow"), m.low);
    gl.uniform3fv(p.at("uSize"), m.size);
    gl.bindVertexArray(m.vao);
    const [keys, each] = m.keys ?? [0, 0];
    const still = m.count - keys * each * 3;
    gl.drawElements(gl.TRIANGLES, still, gl.UNSIGNED_SHORT, 0);
    for (let i = 0; i < keys; i++) {
      gl.uniform3f(p.at("uLow"), m.low[0], m.low[1], m.low[2] - pressed[i]);
      gl.drawElements(gl.TRIANGLES, each * 3, gl.UNSIGNED_SHORT, (still + i * each * 3) * 2);
    }
  };
  const his = (p: Program, pose: Pose, model: Float32Array, view: Float32Array) => {
    gl.useProgram(p.it);
    gl.uniformMatrix4fv(p.at("uView"), false, view);
    gl.uniformMatrix4fv(p.at("uModel"), false, model);
    gl.uniform4fv(p.at("uBones"), rig.palette);
    gl.uniform3f(p.at("uFace"), pose.face.smile, pose.face.annoyed, pose.face.blink);
    return p;
  };
  const things = (p: Program, list: readonly Thing[]) => {
    for (const [m, model] of list) {
      gl.uniformMatrix4fv(p.at("uModel"), false, model);
      mesh(p, m);
    }
  };
  const shadowed = (p: Program, { from, soft }: Light) => {
    bind(7, shade.it);
    bind(6, shade.it);
    bind(8, nearest.it);
    gl.uniform1i(p.at("uShadow"), 7);
    gl.uniform1i(p.at("uDeep"), 6);
    gl.uniform1i(p.at("uNearest"), 8);
    gl.uniformMatrix4fv(p.at("uShadowView"), false, from);
    gl.uniform4fv(p.at("uSoft"), soft);
  };
  const lit = (p: Program, light: Light) => {
    shadowed(p, light);
    gl.uniform4fv(p.at("uAt"), flat(light.on.map((l) => l.at)));
    gl.uniform3fv(p.at("uGlow"), flat(light.on.map((l) => l.glow)));
    gl.uniform3fv(p.at("uUp"), light.up);
    gl.uniform3fv(p.at("uDown"), light.down);
    gl.uniform1i(p.at("uGate"), light.gate);
    gl.uniform1f(p.at("uFade"), 1);
  };
  /** Him and what he carries: first the picture that the first lamp has of him, from a lighter model (what isn't in it lies in his shadow), then himself. */
  const person = (pose: Pose, model: Float32Array, view: Float32Array, light: Light, carried: readonly Thing[]) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, shade.into);
    gl.disable(gl.SCISSOR_TEST);
    gl.viewport(0, 0, DARK, DARK);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(2, 4);
    mesh(his(use.himShadow, pose, model, light.from), him.meshes[1]);
    if (carried.length) {
      gl.useProgram(use.bodyShadow.it);
      gl.uniformMatrix4fv(use.bodyShadow.at("uView"), false, light.from);
      things(use.bodyShadow, carried);
    }
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindFramebuffer(gl.FRAMEBUFFER, nearest.into);
    gl.viewport(0, 0, NEAREST, NEAREST);
    gl.depthFunc(gl.ALWAYS);
    gl.useProgram(use.nearest.it);
    bind(6, shade.it);
    gl.uniform1i(use.nearest.at("uDeep"), 6);
    gl.bindVertexArray(nothing);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthFunc(gl.LESS);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.enable(gl.SCISSOR_TEST);
    gl.viewport(0, 0, wide, high);
    his(use.him, pose, model, view);
    lit(use.him, light);
    mesh(use.him, him.meshes[0]);
    if (carried.length) {
      gl.useProgram(use.body.it);
      gl.uniformMatrix4fv(use.body.at("uView"), false, view);
      lit(use.body, light);
      things(use.body, carried);
    }
  };
  /** A place: its large pieces with their light pictures, its small ones with light in their points. `key`: the lamp he can stand in the way of. */
  const around = (it: Set, [large, small]: readonly [Program, Program], how: readonly number[], view: Float32Array, light: Light, key: number) => {
    it.light.forEach((picture, i) => bind(i, picture));
    const glow = flat(it.lamps.map((n, i) => times(lamps[n].tint, lamps[n].most * how[i])));
    for (const m of it.meshes) {
      const p = m.name.endsWith("-small") ? small : large;
      gl.useProgram(p.it);
      gl.uniformMatrix4fv(p.at("uView"), false, view);
      shadowed(p, light);
      if (p === large) it.light.forEach((_, i) => gl.uniform1i(p.at(`uLamp${i}`), i));
      gl.uniform3fv(p.at("uGlow"), glow);
      gl.uniform1i(p.at("uKey"), key);
      gl.uniform1f(p.at("uFade"), 1);
      mesh(p, m);
    }
  };
  /** The sky, wherever nothing else is. */
  const sky = (view: Float32Array, colors: readonly (readonly number[])[], stars: number) => {
    gl.useProgram(use.sky.it);
    gl.depthFunc(gl.LEQUAL);
    gl.uniformMatrix4fv(use.sky.at("uBack"), false, undo(view));
    gl.uniform3fv(use.sky.at("uSky"), flat(colors));
    gl.uniform1f(use.sky.at("uStars"), stars);
    gl.bindVertexArray(nothing);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthFunc(gl.LESS);
  };
  const flats = (view: Float32Array, list: readonly Flat[]) => {
    const p = use.card;
    gl.useProgram(p.it);
    gl.uniformMatrix4fv(p.at("uView"), false, view);
    bind(0, sheet);
    gl.uniform1i(p.at("uPicture"), 0);
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    gl.bindVertexArray(nothing);
    for (const { cut, size, at, right, up, tint, over } of list) {
      gl.depthFunc(over ? gl.ALWAYS : gl.LESS);
      gl.uniform4f(p.at("uFrom"), cut[0], cut[1], cut[2], cut[3]);
      gl.uniform3fv(p.at("uAt"), at);
      gl.uniform3fv(p.at("uRight"), times(right, size[0]));
      gl.uniform3fv(p.at("uUp"), times(up, size[1]));
      gl.uniform4fv(p.at("uTint"), tint);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.depthFunc(gl.LESS);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  };
  /** What the cards will cover needn't be painted before: their middles go into the depth first, in front of everything. */
  const covered = (view: Float32Array, list: readonly Flat[]) => {
    gl.colorMask(false, false, false, false);
    gl.depthFunc(gl.ALWAYS);
    gl.useProgram(use.pane.it);
    gl.uniform1f(use.pane.at("uDeep"), -1);
    gl.bindVertexArray(nothing);
    for (const { size, at, right, up, solid } of list) {
      if (!solid) continue;
      const corner = (x: number, y: number) => {
        const p = add(at, add(times(right, size[0] * x), times(up, size[1] * y)));
        const [a, b, , w] = [0, 1, 2, 3].map((r) => view[r] * p[0] + view[4 + r] * p[1] + view[8 + r] * p[2] + view[12 + r]);
        return [a / w, b / w];
      };
      gl.uniform2fv(use.pane.at("uCorner"), [...corner(-0.47, -0.42), ...corner(0.445, -0.42), ...corner(-0.47, 0.455), ...corner(0.445, 0.455)]);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.depthFunc(gl.LESS);
    gl.colorMask(true, true, true, true);
  };
  const tint = (n: string, k: number) => times(lamps[n].tint, k);
  const seen = ({ eye, to, wide: angle }: Camera, near: number, far: number) => both4(lens(angle, shape, near, far, taken), look(eye, to));

  let wide = 0;
  let high = 0;
  let taken = 1;
  let shape = 0;
  let desk: ReturnType<typeof deskCards>;

  type Drawn = (t: number, s: number) => void;
  const makeRoom = async (): Promise<Drawn> => {
    const [, given] = await first;
    const room = given ?? (await Promise.all([place("room"), need("room", "roomSmall")]))[0];
    return (t, s) => {
      const pose = poseAt(t, s);
      pressed = keysAt(s, busyAt(t));
      rig.pose(pose);
      const view = seen(cameraAt(t, shape), 0.05, 60);
      const on = lampsAt(t, s);
      // his shadow: from the lamp, or from the sun once the lamp is off
      const sunny = on.lamp <= 0.001;
      const light: Light = {
        on: [
          sunny ? { at: [...ROOM_SUN, 0], glow: tint("room-sun", 1.5 * on.sun) } : { at: [...LAMP, 0.01], glow: tint("room-lamp", 0.85 * on.lamp) },
          { at: [0, -0.7, 0.89, 0.03], glow: tint("room-screen", 0.21 * on.screen) },
          { at: [-2.6, 0.1, 2.2, 0.55], glow: plus(tint("room-night", 4 * on.night), tint("room-morning", 5 * on.morning)) },
          { at: [2.6, -3.4, 3, 1], glow: plus(tint("room-night", 2.4 * on.night), tint("room-morning", 8.2 * on.morning)) },
        ],
        up: plus(tint("room-night", 0.003 * on.night), tint("room-morning", 0.025 * on.morning)),
        down: plus(tint("room-lamp", 0.093 * on.lamp), tint("room-night", 0.031 * on.night), tint("room-morning", 0.078 * on.morning)),
        gate: sunny ? 1 : 0,
        from: sunny ? both4(flatLens(1.3, 0.1, 8), look(add([0, 0, 1], times(ROOM_SUN, 4)), [0, 0, 1])) : both4(lens(112, 1, 0.1, 5), look(LAMP, [-0.02, -0.12, 0.98])),
        soft: sunny ? [0.02, 0.012, 0, 0] : [0.012, 0.007, 0.1, 5],
      };
      const list = desk(t, s);
      covered(view, list);
      person(pose, STILL, view, light, []);
      around(room, [use.room, use.roomSmall], [on.lamp, on.morning, on.night, on.screen, on.sun], view, light, sunny ? 4 : 0);
      const day = Math.min(1, on.morning);
      sky(view, NIGHT.map((c, i) => c.map((x, j) => x + (DAY[i][j] - x) * day)), on.night * 0.8);
      flats(view, [UNDER, ...list]);
    };
  };

  /** What the other places have in common: the plane, and what he takes along. */
  const travel = async () => {
    const [{ meshes: parts }, paint] = await Promise.all([meshes(gl, files.plane), picture(gl, files.paint), need("hall", "hallSmall", "body", "bodyShadow", "plane"), first]);
    const part = (n: string) => parts.find((m) => m.name === n)!;
    const sunlight = (sun: V, at: V, glow: V, rest: Pick<Light, "up" | "down" | "gate"> & { on: Lamp[] }): Light => ({ ...rest, on: ([{ at: [...sun, 0], glow }, ...rest.on, NOWHERE, NOWHERE] satisfies Lamp[]).slice(0, 4), from: both4(flatLens(1.4, 0.1, 8), look(add(at, times(sun, 4)), at)), soft: [0.02, 0.014, 0, 0] });
    const plane = (model: Float32Array, view: Float32Array, light: Light) => {
      gl.useProgram(use.plane.it);
      gl.uniformMatrix4fv(use.plane.at("uView"), false, view);
      lit(use.plane, light);
      bind(0, paint);
      gl.uniform1i(use.plane.at("uPicture"), 0);
      things(use.plane, [[part("plane"), model]]);
    };
    /** Backpack on his back, papers in his left hand; his right hand holds the suitcase, on its wheels or lifted. */
    const luggage = ({ pose, at, turn }: Actor, rolls: boolean) => {
      rig.pose(pose);
      const model = placed(at, turn);
      const back = rig.hold("chest");
      const grip = rig.carry("hand.R", rolls ? PULL.at : LIFT.at);
      const papers = framed(both(rig.hold("hand.L").r, PAPERS.turn), rig.carry("hand.L", PAPERS.at));
      const lean = (Math.acos(Math.min(1, grip[2])) * 180) / Math.PI;
      const list: Thing[] = [
        [part("backpack"), both4(model, framed(back.r, rig.carry("chest", [0, 0, 0])))],
        [part("papers"), both4(model, papers)],
        [part("suitcase"), both4(model, rolls ? framed(about([1, 0, 0], lean), grip) : framed(about([0, 0, 1], 90), add(grip, [0, 0, 0.448])))],
      ];
      if (rolls) list.push([part("handle"), list[2][1]]);
      return { model, list };
    };
    return { sunlight, plane, luggage };
  };
  let common: ReturnType<typeof travel> | undefined;
  const makeHall = async (): Promise<Drawn> => {
    const [{ sunlight, plane, luggage }, hall] = await Promise.all([(common ??= travel()), place("hall")]);
    return (t, s) => {
      const actor = hallAt(t, s);
      const { model, list } = luggage(actor, true);
      const view = seen(hallCamera(t, shape), 0.3, 700);
      const light = sunlight(HALL_SUN, add(actor.at, [0, 0, 0.95]), tint("hall-sun", 1.05), {
        on: [{ at: [0, 0.93, 0.36, 0], glow: tint("hall-sky", 0.2) }, { at: [0, -0.87, 0.49, 0], glow: tint("hall-sky", 0.46) }],
        up: tint("hall-sun", 0.027),
        down: plus(tint("hall-sun", 0.122), tint("hall-sky", 0.148)),
        gate: 2,
      });
      person(actor.pose, model, view, light, list);
      around(hall, [use.hall, use.hallSmall], [1, 1], view, light, 1);
      // the plane waits outside, in the full morning light
      plane(placed([1, 31, -4.4 + SILL + 0.72]), view, { ...light, gate: 0, on: [{ at: [-0.45, -0.75, 0.49, 0], glow: tint("hall-sun", 0.75) }, { at: [0, -0.5, 0.87, 0], glow: tint("hall-sky", 0.45) }, NOWHERE, NOWHERE], up: tint("hall-sky", 0.4), down: tint("hall-sky", 0.3) });
      sky(view, DAY, 0);
      flats(view, [
        { cut: cut(AT.board, 0, SIGN, CELL.w * 2, CELL.h - SIGN), size: [3.52, 1.17], at: [-0.3, 1.652, 3.2], right: [1, 0, 0], up: [0, 0, 1], tint: [1, 1, 1, 1] },
        { cut: cut(AT.gate, 0, SIGN, CELL.w, 128), size: [2.4, 0.6], at: [4.35, 1.272, 3.46], right: [1, 0, 0], up: [0, 0, 1], tint: [1, 1, 1, 1] },
      ]);
    };
  };
  const makeApron = async (): Promise<Drawn> => {
    const [{ sunlight, plane, luggage }, apron] = await Promise.all([(common ??= travel()), place("apron")]);
    const stands = placed([13.25, 1.9, SILL + 0.72], 180);
    return (t, s) => {
      const actor = apronAt(t, s);
      const { model, list } = luggage(actor, false);
      const view = seen(apronCamera(t, shape), 0.3, 700);
      const light = sunlight(APRON_SUN, add(actor.at, [0, 0, 0.95]), tint("apron-sun", 1.1), {
        on: [{ at: [0, -0.8, 0.6, 0], glow: tint("apron-sky", 0.2) }, { at: [0.35, 0.95, SILL + 1.72, 0.12], glow: [0.62, 0.5, 0.34] }],
        up: plus(tint("apron-sky", 0.41), tint("apron-sun", 0.13)),
        down: plus(tint("apron-sky", 0.144), tint("apron-sun", 0.18)),
        gate: 0,
      });
      person(actor.pose, model, view, light, list);
      plane(stands, view, light);
      around(apron, [use.hall, use.hallSmall], [1, 1], view, light, 1);
      sky(view, DAY, 0);
    };
  };
  const makeSky = async (): Promise<Drawn> => {
    const [{ sunlight, plane }, clouds] = await Promise.all([(common ??= travel()), place("clouds")]);
    return (t, s) => {
      const { at, yaw, pitch, roll } = flightAt(t, s, shape);
      const view = seen(skyCamera(t, shape), 1, 1200);
      const r = both(about([0, 0, 1], yaw), both(about([0, 1, 0], -pitch), about([1, 0, 0], roll)));
      const light = sunlight(SKY_SUN, [0, 0, -900], tint("clouds-sun", 1.05), { on: [{ at: [0, -0.7, 0.3, 0], glow: tint("clouds-sky", 0.22) }], up: tint("clouds-sky", 0.42), down: plus(tint("clouds-sky", 0.36), tint("clouds-sun", 0.24)), gate: 0 });
      plane(framed(r, at), view, light);
      around(clouds, [use.hall, use.hallSmall], [1, 1], view, light, 1);
      sky(view, HIGH, 0);
      // its trail
      const ahead: V = [r[0], r[1], r[2]];
      const long = 90;
      const list: Flat[] = [{ cut: cut(AT.tick, 216, 16, 24, 24), size: [long, 0.34], at: add(at, times(ahead, -18.5 - long / 2)), right: ahead, up: [r[6], r[7], r[8]], tint: [1, 1, 1, 0.55] }];
      const heard = Math.min(pop(span(t, 8.12, 8.24)), 1 - ease(span(t, 8.62, 8.74))) * (shape < 1 ? 17 : 26);
      if (heard > 0) list.push({ cut: cut(AT.off), size: [heard, (heard * CELL.h) / CELL.w], at: add(at, shape < 1 ? [-2, -6, 11] : [-14, -6, 11]), right: [1, 0, 0], up: [0, 0, 1], tint: [1, 1, 1, 1], over: true });
      flats(view, list);
    };
  };
  // each place as soon as it's there: the one he's in first, then the others by how near they are
  const scenes: (Drawn | undefined)[] = [];
  const make = [makeRoom, makeHall, makeApron, makeSky];
  const [now, ...later] = make.map((_, i) => i).sort((a, b) => Math.abs(a - start) - Math.abs(b - start) || b - a);
  scenes[now] = await make[now]();
  const all = later.reduce((before, i) => before.then(async () => void (scenes[i] = await make[i]())), Promise.resolve());
  const has = (t: number) => {
    const { i, k } = whereAt(t);
    return !!scenes[i] && (k <= 0 || !!scenes[i + 1]);
  };

  /** Four corners on the glass, in one colour, or into the mask that keeps two panels apart. */
  const pane = (corners: readonly number[], color?: readonly number[]) => {
    gl.useProgram(use.pane.it);
    gl.uniform2fv(use.pane.at("uCorner"), corners);
    gl.uniform1f(use.pane.at("uDeep"), 0);
    gl.uniform4fv(use.pane.at("uColor"), color ?? [0, 0, 0, 0]);
    gl.bindVertexArray(nothing);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };

  const draw = (t: number, s: number, part = 1) => {
    if (wide !== canvas.width || high !== canvas.height || taken !== part) {
      wide = canvas.width;
      high = canvas.height;
      taken = part;
      shape = wide / (high * part);
      desk = deskCards(shape, cards.typed);
    }
    gl.viewport(0, 0, wide, high);
    gl.scissor(0, 0, wide, high);
    gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    const { i, k } = whereAt(t);
    if (k <= 0) return scenes[i]!(t, s);
    // two panels, and the slanted gap between them on its way from right to left
    const lean = (0.2 * high) / wide;
    const at = (1.12 + lean) * (1 - 2 * ease(k));
    const side = (from: number, to: number) => [at - lean + from, -1, at - lean + to, -1, at + lean + from, 1, at + lean + to, 1];
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.STENCIL_TEST);
    gl.colorMask(false, false, false, false);
    gl.stencilFunc(gl.ALWAYS, 1, 255);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
    pane(side(0, 4));
    gl.colorMask(true, true, true, true);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
    gl.enable(gl.DEPTH_TEST);
    // each place is drawn only as far as its own panel goes
    const px = (x: number) => Math.min(wide, Math.max(0, Math.round(((x + 1) / 2) * wide)));
    gl.stencilFunc(gl.EQUAL, 0, 255);
    gl.scissor(0, 0, px(at + lean), high);
    scenes[i]!(t, s);
    gl.stencilFunc(gl.EQUAL, 1, 255);
    gl.scissor(px(at - lean), 0, wide - px(at - lean), high);
    scenes[i + 1]!(t, s);
    gl.scissor(0, 0, wide, high);
    gl.disable(gl.STENCIL_TEST);
    gl.disable(gl.DEPTH_TEST);
    const gap = (2 * Math.max(1, high / 640)) / wide;
    pane(side(-13 * gap, 13 * gap), [0.051, 0.082, 0.169, 1]);
    pane(side(-9 * gap, 9 * gap), [0.973, 0.957, 0.918, 1]);
    gl.enable(gl.DEPTH_TEST);
  };

  return {
    all,
    has,
    draw,
    /** How long this computer needs for one picture, in milliseconds. */
    took(t: number, part: number) {
      const from = performance.now();
      draw(t, 0, part);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      return performance.now() - from;
    },
    stop() {
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
