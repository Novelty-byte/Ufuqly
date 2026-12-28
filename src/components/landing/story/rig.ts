/**
 * The student's skeleton. A pose is a handful of plain numbers: how the body leans, where the wrists and ankles are.
 * Arms and legs are then solved to reach them, so hands and feet land exactly, at any speed of scrolling.
 * Metres and degrees, z is up, he looks towards -y, x is his left.
 */
export type V = [number, number, number];
/** A turn (three columns) and a place. */
type Frame = { r: number[]; t: V };
export type Bone = { name: string; up: number; rest: number[]; long: number };
/**
 * How far each finger bends, in degrees: first to little finger, at each of their three joints from the palm on, and how far each stands to
 * the side of the thumb. Then the thumb: over the palm, up from it, turned about itself, and its last joint.
 */
export type Fingers = readonly number[];
/**
 * `hand` is where the fingers point; all zeros: straight on from the forearm. `palm` is where the palm looks and `exact` how much that counts:
 * at 1 the hand stands just so, wherever the forearm comes from. `grip` 1: all of this is given from the head, and goes with it.
 */
export type Arm = { wrist: V; elbow: V; hand: V; palm: V; exact: number; twist: number; fingers: Fingers; shrug: number; grip: number };
export type Leg = { ankle: V; knee: V; foot: V };
export type Pose = {
  hips: V;
  lean: V;
  spine: V;
  chest: V;
  neck: V;
  head: V;
  L: Arm;
  R: Arm;
  legL: Leg;
  legR: Leg;
  /** The first three, 0 to 1. Brows: down in millimetres, and how far their inner ends turn down. Eyes: to his left, and down. */
  face: { smile: number; annoyed: number; blink: number; down: number; turn: number; look: V };
};

const RAD = Math.PI / 180;
export const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const times = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const long = (a: V) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a: V): V => times(a, 1 / (long(a) || 1));
const column = (m: number[], k: number): V => [m[k * 3], m[k * 3 + 1], m[k * 3 + 2]];
export const turned = (m: number[], a: V): V => [m[0] * a[0] + m[3] * a[1] + m[6] * a[2], m[1] * a[0] + m[4] * a[1] + m[7] * a[2], m[2] * a[0] + m[5] * a[1] + m[8] * a[2]];
export const both = (a: number[], b: number[]) => [...turned(a, column(b, 0)), ...turned(a, column(b, 1)), ...turned(a, column(b, 2))];
const back = (m: number[]) => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
/** A turn about any axis. */
export function about(axis: V, degrees: number) {
  const [x, y, z] = unit(axis);
  const c = Math.cos(degrees * RAD);
  const s = Math.sin(degrees * RAD);
  const k = 1 - c;
  return [x * x * k + c, y * x * k + z * s, z * x * k - y * s, x * y * k - z * s, y * y * k + c, z * y * k + x * s, x * z * k + y * s, y * z * k - x * s, z * z * k + c];
}
/** x leans forwards, y sideways to his right, z turns to his left. */
export const turn = ([x, y, z]: V) => both(about([0, 0, 1], z), both(about([0, 1, 0], y), about([1, 0, 0], x)));
/** The shortest turn from one direction to another. */
function between(a: V, b: V) {
  const axis = cross(a, b);
  const s = long(axis);
  return s < 1e-6 ? [1, 0, 0, 0, 1, 0, 0, 0, 1] : about(axis, Math.atan2(s, dot(a, b)) / RAD);
}

/** Every number of two poses, mixed. */
export function mix<T>(a: T, b: T, k: number): T {
  if (typeof a === "number") return (a + ((b as number) - a) * k) as T;
  if (Array.isArray(a)) return a.map((x, i) => mix(x, (b as unknown[])[i], k)) as T;
  const out = {} as Record<string, unknown>;
  for (const key in a) out[key] = mix(a[key], b[key], k);
  return out as T;
}

const SIDES = [["L", 1], ["R", -1]] as const;
/** The turn that takes one pair of directions (the second is squared up to the first) to another. */
const squared = (a: V, b: V) => {
  const y = unit(a);
  const z = unit(sub(b, times(y, dot(b, y))));
  return [...y, ...z, ...cross(y, z)];
};
/** Part of a turn. */
function some(m: number[], k: number) {
  const axis: V = [m[5] - m[7], m[6] - m[2], m[1] - m[3]];
  return long(axis) < 1e-6 ? about([1, 0, 0], 0) : about(axis, (Math.atan2(long(axis), m[0] + m[4] + m[8] - 1) / RAD) * k);
}

export class Rig {
  private at: Frame[] = [];
  private local: Frame[];
  private rest: Frame[];
  private id: Record<string, number> = {};
  /** For the shader: each bone's movement from its rest, three rows of four numbers. */
  readonly palette: Float32Array;

  constructor(private bones: Bone[]) {
    this.rest = bones.map(({ rest: m }) => ({ r: [m[0], m[4], m[8], m[1], m[5], m[9], m[2], m[6], m[10]], t: [m[3], m[7], m[11]] }));
    this.local = bones.map(({ up }, i) => {
      const { r, t } = this.rest[i];
      if (up < 0) return { r, t };
      const p = this.rest[up];
      return { r: both(back(p.r), r), t: turned(back(p.r), sub(t, p.t)) };
    });
    bones.forEach((b, i) => (this.id[b.name] = i));
    this.palette = new Float32Array(bones.length * 12);
  }

  /** Where a bone is now: its turn from rest and its joint. For what he carries. */
  hold(name: string): Frame {
    const i = this.id[name];
    const { r, t } = this.at[i];
    return { r: both(r, back(this.rest[i].r)), t };
  }
  /** A point given in the resting pose, moved along with a bone. */
  carry(name: string, p: V): V {
    const { r, t } = this.hold(name);
    return add(turned(r, sub(p, this.rest[this.id[name]].t)), t);
  }

  private base(i: number): Frame {
    const { r, t } = this.local[i];
    const up = this.bones[i].up;
    if (up < 0) return { r, t };
    const p = this.at[up];
    return { r: both(p.r, r), t: add(turned(p.r, t), p.t) };
  }
  private put(name: string, how?: number[] | null, aim?: V, twist = 0, move?: V) {
    const i = this.id[name];
    const m = this.base(i);
    let { r } = m;
    if (how) r = both(how, r);
    if (aim) {
      const d = unit(aim);
      r = both(both(about(d, twist), between(column(r, 1), d)), r);
    }
    this.at[i] = { r, t: move ? add(m.t, move) : m.t };
    return this.at[i];
  }
  /** Upper and lower limb, so that the lower one ends at `to`, with the joint pushed towards `bend`. */
  private reach(a: string, b: string, to: V, bend: V) {
    const from = this.base(this.id[a]).t;
    const la = this.bones[this.id[a]].long;
    const lb = this.bones[this.id[b]].long;
    let d = sub(to, from);
    const far = Math.min(Math.max(long(d), Math.abs(la - lb) + 1e-3), (la + lb) * 0.999);
    d = unit(d);
    const x = (la * la - lb * lb + far * far) / (2 * far);
    const side = unit(sub(bend, times(d, dot(bend, d))));
    const joint = add(add(from, times(d, x)), times(side, Math.sqrt(Math.max(0, la * la - x * x))));
    this.put(a, null, sub(joint, from));
    this.put(b, null, sub(add(from, times(d, far)), joint));
  }

  pose(p: Pose) {
    this.put("hips", turn(p.lean), undefined, 0, p.hips);
    for (const name of ["spine", "chest", "neck", "head"] as const) this.put(name, turn(p[name]));
    for (const [s, side] of SIDES) {
      const { wrist, elbow, hand, palm, exact, twist, fingers, shrug, grip } = p[s];
      const leg = p[`leg${s}`];
      this.put(`collar.${s}`, turn([0, -shrug * side, 0]));
      // a hand in his hair goes with the head
      const to = grip ? mix(wrist, this.carry("head", wrist), grip) : wrist;
      const with_ = (d: V) => (grip ? mix(d, turned(this.hold("head").r, d), grip) : d);
      const way = with_(hand);
      this.reach(`arm.${s}`, `fore.${s}`, to, elbow);
      this.put(`hand.${s}`, null, long(way) > 0.01 ? way : undefined, twist);
      if (exact > 0) {
        const h = this.id[`hand.${s}`];
        const { r, t } = this.at[h];
        const rest = this.rest[h].r;
        const to = both(both(squared(way, with_(palm)), back(squared(column(rest, 1), [-side, 0, 0]))), rest);
        this.at[h] = { r: both(some(both(to, back(r)), exact), r), t };
      }
      // the sleeve's end turns with the wrist, and leans a third of the way with the hand
      const cuff = this.id[`roll.${s}`];
      const straight = this.base(cuff);
      const bent = both(this.at[this.id[`hand.${s}`]].r, back(this.base(this.id[`hand.${s}`]).r));
      const along = column(straight.r, 1);
      const rolled = about(along, (2 * Math.atan2(dot([bent[5] - bent[7], bent[6] - bent[2], bent[1] - bent[3]], along), 1 + bent[0] + bent[4] + bent[8])) / RAD);
      this.at[cuff] = { r: both(some(both(bent, back(rolled)), 0.35), both(rolled, straight.r)), t: straight.t };
      const bend = (name: string, how: number[]) => {
        const i = this.id[`${name}.${s}`];
        const m = this.base(i);
        this.at[i] = { r: both(m.r, how), t: m.t };
      };
      ["i", "m", "r", "p"].forEach((f, n) => {
        const [a, b, c, aside] = fingers.slice(n * 4, n * 4 + 4);
        bend(`${f}1`, both(about([0, 0, 1], side * aside), about([1, 0, 0], a)));
        bend(`${f}2`, about([1, 0, 0], b));
        bend(`${f}3`, about([1, 0, 0], c));
      });
      const [over, off, roll, tip] = fingers.slice(16);
      bend("t1", both(about([0, 0, 1], side * off), both(about([1, 0, 0], over), about([0, 1, 0], side * roll))));
      bend("t2", about([1, 0, 0], tip));
      this.reach(`thigh.${s}`, `shin.${s}`, leg.ankle, leg.knee);
      this.put(`foot.${s}`, null, long(leg.foot) > 0.01 ? leg.foot : undefined);
      // the brows slide on the forehead, the eyes turn in the head
      const { down, turn: tilt, look } = p.face;
      const head = this.hold("head").r;
      const brow = this.id[`brow.${s}`];
      const m = this.base(brow);
      this.at[brow] = { r: both(m.r, about([0, 1, 0], side * tilt)), t: add(m.t, turned(head, [0, -0.001, -down / 1000])) };
      this.put(`eye.${s}`, both(both(head, turn([look[1], 0, look[0]])), back(head)));
    }
    this.bones.forEach((_, i) => {
      const { r, t } = this.at[i];
      const m = both(r, back(this.rest[i].r));
      const o = sub(t, turned(m, this.rest[i].t));
      this.palette.set([m[0], m[3], m[6], o[0], m[1], m[4], m[7], o[1], m[2], m[5], m[8], o[2]], i * 12);
    });
  }
}
