// Plain WebGL, like the hero's book: Three.js would weigh more than this whole story.
import type { Bone, V } from "./rig";
import { cross, dot, sub, unit } from "./rig";

/** What Blender's look (AgX, medium high contrast) makes of light, as a short formula: within about 1 step of 255. */
const TONE = /* glsl */ `
const mat3 IN = mat3(129.0062, 14.3507, 9.3481, 37.3258, 145.3136, 20.5269, 9.6854, 20.3542, 147.8162);
const mat3 OUT = mat3(1.4364, -0.1005, -0.0944, -0.2821, 1.1979, -0.1604, -0.0866, -0.0356, 1.3205);
vec3 tone(vec3 light) {
  vec3 x = log2(max(IN * light, 1e-5)) - 9.9658;
  return clamp(OUT * (1.0 / (1.0 + exp(-0.2498 * (x - 4.5038) - 4.4068 * tanh((x + 9.3746) * 0.117)))), 0.0, 1.0);
}
/** Too fine to see; it keeps dark walls from showing steps. */
float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))) - 0.5; }
`;
/** Where a point lies in the shadow picture, a little off its own surface. The points work it out, not the pixels. */
const FROM = /* glsl */ `
uniform mat4 uShadowView;
/** The lamp's size, how far a point steps off its own surface, and the nearest and furthest that the shadow picture sees (0: a sun). */
uniform vec4 uSoft;
out vec4 vFrom;
`;
/** How far round a place a shadow's edge can reach, as a part of the shadow picture. */
const WIDEST = 0.02;
/**
 * How much of the first lamp reaches a point past him. As with a real lamp the shadow is sharp where something touches and gets softer with
 * its distance: first a few looks for how far off that something is, then as wide a blur as that needs, turned a little at each pixel.
 */
const SHADOW = /* glsl */ `
uniform highp sampler2DShadow uShadow;
uniform highp sampler2D uDeep;
uniform vec4 uSoft;
in vec4 vFrom;
float metres(float z) { return uSoft.w > 0.0 ? uSoft.z * uSoft.w / (uSoft.w - z * (uSoft.w - uSoft.z)) : z; }
float past() {
  vec3 s = vFrom.xyz / vFrom.w * 0.5 + 0.5;
  if (vFrom.w <= 0.0 || abs(s.x - 0.5) > 0.49 || abs(s.y - 0.5) > 0.49 || s.z > 1.0) return 1.0;
  float a = 6.2832 * (grain(gl_FragCoord.xy) + 0.5), here = metres(s.z), off = 0.0, met = 0.0;
  for (int i = 0; i < 4; i++) {
    float t = a + float(i) * 2.39996, z = texture(uDeep, s.xy + ${WIDEST} * sqrt((float(i) + 0.3) / 4.0) * vec2(cos(t), sin(t))).r;
    if (z < s.z) { off += metres(z); met += 1.0; }
  }
  // all lit or all in the shadow: only its edge needs the many looks
  if (met < 0.5) return 1.0;
  if (met > 3.5) return 0.0;
  off /= met;
  float wide = clamp(uSoft.x * (here - off) / (uSoft.w > 0.0 ? off * here : 1.0), 0.0014, ${WIDEST}), sum = 0.0;
  for (int i = 0; i < 10; i++) {
    float r = sqrt((float(i) + 0.5) / 10.0), t = a + float(i) * 2.39996;
    sum += texture(uShadow, vec3(s.xy + wide * r * vec2(cos(t), sin(t)), s.z));
  }
  return smoothstep(0.0, 1.0, sum / 10.0);
}
`;
const HEAD = `#version 300 es
precision highp float;
precision highp int;
`;
const COLOR = /* glsl */ `vec3 paint(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }`;

/**
 * The places. Their light was baked in Blender, lamp by lamp, so every lamp can be turned up and down: in grey pictures for the
 * large pieces, in the points themselves for the small ones. One of the lamps he can stand in the way of (`uKey`), up to four more stay as they are.
 */
const SET_VERTEX = (small: boolean) => HEAD + COLOR + FROM + /* glsl */ `
layout(location = 0) in vec3 aPlace;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec3 aColor;
uniform vec3 uLow, uSize;
uniform mat4 uView;
out vec3 vColor;
${small ? /* glsl */ `
layout(location = 3) in vec4 aLit;
layout(location = 4) in float aLast;
uniform float uIsKey[5];
out vec4 vRest;
out float vKey;` : /* glsl */ `
layout(location = 3) in vec2 aLight;
out vec2 vLight;
out vec3 vPlace;`}
void main() {
  vec4 p = vec4(uLow + aPlace * uSize, 1.0);
  vColor = paint(aColor);
  vFrom = uShadowView * vec4(p.xyz + normalize(aNormal) * uSoft.y, 1.0);
  ${small ? /* glsl */ `
  vRest = aLit;
  vKey = dot(aLit, vec4(uIsKey[0], uIsKey[1], uIsKey[2], uIsKey[3])) + aLast * uIsKey[4];` : "vLight = aLight;\n  vPlace = p.xyz;"}
  gl_Position = uView * p;
}`;
const SET_FRAGMENT = (small: boolean) => HEAD + TONE + SHADOW + /* glsl */ `
in vec3 vColor;
${small ? "in vec4 vRest;\nin float vKey;" : "in vec2 vLight;\nin vec3 vPlace;\nuniform sampler2D uKeyLight, uRest;\nuniform bool uTiles;"}
uniform vec3 uGlow[4], uKey;
out vec4 color;
void main() {
  vec4 rest = ${small ? "vRest" : "texture(uRest, vLight)"};
  float lit = ${small ? "vKey" : "texture(uKeyLight, vLight).r"};
  rest *= rest;
  vec3 light = uGlow[0] * rest.x + uGlow[1] * rest.y + uGlow[2] * rest.z + uGlow[3] * rest.w, key = uKey * (lit * lit);
  // his shadow is looked for only where the lamp's light would show
  if (key.r > 0.02 * light.b + 0.003) key *= past();
  light += key;${small ? "" : /* glsl */ `
  // the joints between the airport's tiles, 12 mm wide each 1.2 m: how much of this point they take, also where they're thinner than it
  if (uTiles && abs(vPlace.z) < 0.001) {
    vec2 q = vPlace.xy + vec2(0.0, 0.6), wide = fwidth(q), joint = clamp((0.006 + 0.5 * wide - abs(q - round(q / 1.2) * 1.2)) / wide, 0.0, 1.0);
    joint = min(joint, 0.012 / wide);
    light *= 1.0 - 0.96 * max(joint.x, joint.y);
  }`}
  color = vec4(tone(vColor * light) + grain(gl_FragCoord.xy) / 255.0, 1.0);
}`;

/** Him, what he carries, and the plane: lit by up to four plain lamps, set to match the baked ones. The first one is worked out for each pixel, the soft others for each point. */
const BODY_VERTEX = (skin: boolean, shown = true) => HEAD + COLOR + FROM + /* glsl */ `
layout(location = 0) in vec3 aPlace;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec3 aColor;
layout(location = 3) in vec2 aLight;
layout(location = 4) in float aShade;
uniform vec3 uLow, uSize;
uniform mat4 uView, uModel;
uniform vec4 uAt[4];
uniform vec3 uGlow[4];
uniform vec3 uUp, uDown;
out vec3 vPlace, vNormal, vColor, vSoft;
out vec2 vLight;
${skin ? /* glsl */ `
layout(location = 5) in uvec4 aBones;
layout(location = 6) in vec4 aHold;
layout(location = 7) in vec3 aSmile;
layout(location = 8) in vec3 aAnnoyed;
layout(location = 9) in vec3 aBlink;
uniform vec4 uBones[BONES * 3];
uniform vec3 uFace;
` : ""}
void main() {
  vec4 p = vec4(uLow + aPlace * uSize, 1.0);
  ${skin ? /* glsl */ `
  p.xyz += aSmile * uFace.x + aAnnoyed * uFace.y + aBlink * uFace.z;
  mat3x4 m = mat3x4(0.0);
  for (int i = 0; i < 4; i++) { int b = int(aBones[i]) * 3; m += aHold[i] * mat3x4(uBones[b], uBones[b + 1], uBones[b + 2]); }
  p = vec4(p * m, 1.0);` : ""}
  p = uModel * p;
  gl_Position = uView * p;
  ${shown ? /* glsl */ `
  vPlace = p.xyz;
  vNormal = normalize(mat3(uModel) * ${skin ? "(vec4(aNormal, 0.0) * m)" : "aNormal"});
  vColor = paint(aColor) * aShade;
  vLight = aLight;
  vFrom = uShadowView * vec4(vPlace + vNormal * uSoft.y, 1.0);
  vSoft = mix(uDown, uUp, 0.5 + 0.5 * vNormal.z);
  for (int i = 1; i < 4; i++) {
    vec3 way = uAt[i].w > 0.0 ? uAt[i].xyz - vPlace : uAt[i].xyz;
    vSoft += uGlow[i] * clamp((dot(vNormal, normalize(way)) + 0.25) / 1.25, 0.0, 1.0) / (uAt[i].w > 0.0 ? dot(way, way) + uAt[i].w : 1.0);
  }` : ""}
}`;
const BODY_FRAGMENT = (picture: boolean) => HEAD + TONE + SHADOW + COLOR + /* glsl */ `
in vec3 vPlace, vNormal, vColor, vSoft;
in vec2 vLight;
uniform vec4 uAt[4];
uniform vec3 uGlow[4];
uniform int uGate;
${picture ? "uniform sampler2D uPicture;" : ""}
out vec4 color;
/** What the first lamp's light has to pass: the room's window, or the fins of the glass wall. */
float gate(vec3 p, vec3 way) {
  if (uGate == 1) {
    vec3 q = p + way * ((-1.92 - p.x) / way.x);
    vec2 d = smoothstep(vec2(-0.015), vec2(0.015), min(q.yz - vec2(-0.60, 0.94), vec2(0.80, 2.27) - q.yz));
    float bars = smoothstep(0.012, 0.035, abs(q.y - 0.10)) * smoothstep(0.012, 0.035, abs(q.z - 1.75));
    return d.x * d.y * bars;
  }
  if (uGate == 2) {
    vec3 q = p + way * ((4.2 - p.y) / way.y);
    return smoothstep(0.09, 0.17, abs(fract(q.x / 1.8 + 0.5) - 0.5) * 1.8) * smoothstep(0.02, 0.06, abs(q.z - 3.05)) * smoothstep(0.18, 0.26, q.z) * smoothstep(5.30, 5.22, q.z);
  }
  return 1.0;
}
void main() {
  vec3 n = normalize(vNormal), light = vSoft, way = uAt[0].w > 0.0 ? uAt[0].xyz - vPlace : uAt[0].xyz;
  if (!gl_FrontFacing) n = -n;
  float far = uAt[0].w > 0.0 ? dot(way, way) + uAt[0].w : 1.0;
  way = normalize(way);
  float k = clamp((dot(n, way) + 0.08) / 1.08, 0.0, 1.0) / far;
  if (k > 0.0) k *= gate(vPlace, way);
  if (k > 0.0) k *= past();
  light += uGlow[0] * k;
  vec3 base = vColor;
  ${picture ? "base *= paint(texture(uPicture, vLight).rgb);" : ""}
  color = vec4(tone(base * light) + grain(gl_FragCoord.xy) / 255.0, 1.0);
}`;
const NOTHING = HEAD + "void main() {}";
/** One triangle over the whole picture. */
const ALL_VERTEX = HEAD + /* glsl */ `
out vec2 vAt;
void main() {
  vAt = vec2(gl_VertexID == 1 ? 2.0 : 0.0, gl_VertexID == 2 ? 2.0 : 0.0);
  gl_Position = vec4(vAt * 2.0 - 1.0, 0.0, 1.0);
}`;
/** Up to four lamps' grey pictures in one, so a point of the room looks once and not four times. */
const TOGETHER_FRAGMENT = HEAD + /* glsl */ `
in vec2 vAt;
uniform sampler2D uOne, uTwo, uThree, uFour;
out vec4 color;
void main() { color = vec4(texture(uOne, vAt).r, texture(uTwo, vAt).r, texture(uThree, vAt).r, texture(uFour, vAt).r); }`;
/**
 * The finished picture on its way to the screen, with its steps smoothed (Lottes' FXAA 3): where an edge runs along a point, how far it is
 * to both ends of that step tells how much of what lies beyond the edge the point takes. The cards' letters stay as they are: where one
 * is, the picture's fourth number is 0.
 */
const SMOOTH_FRAGMENT = HEAD + /* glsl */ `
in vec2 vAt;
uniform sampler2D uPicture;
uniform vec2 uStep;
out vec4 color;
float bright(vec2 at) { return dot(texture(uPicture, at).rgb, vec3(0.299, 0.587, 0.114)); }
void main() {
  vec4 here = texture(uPicture, vAt);
  color = vec4(here.rgb, 1.0);
  if (here.a < 0.5) return;
  vec2 x = vec2(uStep.x, 0.0), y = vec2(0.0, uStep.y);
  float m = dot(here.rgb, vec3(0.299, 0.587, 0.114)), n = bright(vAt + y), s = bright(vAt - y), e = bright(vAt + x), w = bright(vAt - x);
  float low = min(m, min(min(n, s), min(e, w))), high = max(m, max(max(n, s), max(e, w))), range = high - low;
  if (range < max(0.03, 0.125 * high)) return;
  float ne = bright(vAt + x + y), nw = bright(vAt - x + y), se = bright(vAt + x - y), sw = bright(vAt - x - y);
  bool level = 2.0 * abs(n + s - 2.0 * m) + abs(ne + se - 2.0 * e) + abs(nw + sw - 2.0 * w) >= 2.0 * abs(e + w - 2.0 * m) + abs(ne + nw - 2.0 * n) + abs(se + sw - 2.0 * s);
  float one = level ? s : w, two = level ? n : e;
  bool first = abs(one - m) >= abs(two - m);
  vec2 over = (level ? y : x) * (first ? -1.0 : 1.0), along = level ? x : y, at = vAt + 0.5 * over, a = at, b = at;
  float middle = 0.5 * (m + (first ? one : two)), enough = 0.25 * max(abs(one - m), abs(two - m)), da = 0.0, db = 0.0;
  bool endA = false, endB = false;
  for (int i = 0; i < 9 && !(endA && endB); i++) {
    vec2 far = along * (i < 5 ? 1.0 : i < 7 ? 2.0 : 4.0);
    if (!endA) { a -= far; da = bright(a) - middle; endA = abs(da) >= enough; }
    if (!endB) { b += far; db = bright(b) - middle; endB = abs(db) >= enough; }
  }
  float toA = level ? vAt.x - a.x : vAt.y - a.y, toB = level ? b.x - vAt.x : b.y - vAt.y;
  float off = ((toA < toB ? da : db) < 0.0) != (m < middle) ? 0.5 - min(toA, toB) / (toA + toB) : 0.0;
  // a single point that stands out is a detail or a spark: softened a little
  float alone = smoothstep(0.0, 1.0, abs((2.0 * (n + s + e + w) + ne + nw + se + sw) / 12.0 - m) / range);
  color.rgb = texture(uPicture, vAt + over * max(off, 0.3 * alone * alone)).rgb;
}`;

/** The sky behind everything, by how high one looks: a night with a few stars, or a clear morning. */
const SKY_VERTEX = HEAD + /* glsl */ `
uniform mat4 uBack;
out vec3 vWay;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  vec4 a = uBack * vec4(p, 0.0, 1.0), b = uBack * vec4(p, 1.0, 1.0);
  vWay = b.xyz / b.w - a.xyz / a.w;
  gl_Position = vec4(p, 1.0, 1.0);
}`;
const SKY_FRAGMENT = HEAD + TONE + /* glsl */ `
in vec3 vWay;
uniform vec3 uSky[4];
uniform float uStars;
out vec4 color;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec3 d = normalize(vWay);
  float h = d.z;
  vec3 c = mix(uSky[0], uSky[1], smoothstep(-0.02, 0.10, h));
  c = mix(c, uSky[2], smoothstep(0.06, 0.34, h));
  c = mix(c, uSky[3], smoothstep(0.28, 0.85, h));
  if (uStars > 0.0) {
    vec2 q = vec2(atan(d.y, d.x), asin(h)) * 26.0, i = floor(q);
    float s = hash(i);
    vec2 at = 0.2 + 0.6 * vec2(hash(i + 7.3), hash(i + 2.9));
    c += uStars * step(0.80, s) * smoothstep(0.055, 0.0, distance(q - i, at)) * (0.35 + 0.65 * hash(i + 5.1)) * vec3(0.80, 0.88, 1.0);
  }
  color = vec4(c + grain(gl_FragCoord.xy) / 255.0, 1.0);
}`;

/** Flat things: the windows from his laptop, the plan, the pass, signs, the line. Colours as they are drawn. */
const CARD_VERTEX = HEAD + /* glsl */ `
uniform mat4 uView;
uniform vec3 uAt, uRight, uUp;
uniform vec4 uFrom;
out vec2 vAt;
void main() {
  vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vAt = uFrom.xy + vec2(p.x, 1.0 - p.y) * uFrom.zw;
  gl_Position = uView * vec4(uAt + uRight * (p.x - 0.5) + uUp * (p.y - 0.5), 1.0);
}`;
const CARD_FRAGMENT = HEAD + /* glsl */ `
in vec2 vAt;
uniform sampler2D uPicture;
uniform vec4 uTint;
out vec4 color;
void main() { color = texture(uPicture, vAt) * vec4(uTint.rgb, 1.0) * uTint.a; }`;
/** Four points on the glass of the screen: the slanted gap between two panels, and what lies on its other side. */
const PANE_VERTEX = HEAD + "uniform vec2 uCorner[4];\nuniform float uDeep;\nvoid main() { gl_Position = vec4(uCorner[gl_VertexID], uDeep, 1.0); }";
const PANE_FRAGMENT = HEAD + "uniform vec4 uColor;\nout vec4 color;\nvoid main() { color = uColor; }";

/** `keys`: how many of its last pieces can move, and how many triangles each of them has. */
export type Mesh = { name: string; vao: WebGLVertexArrayObject; count: number; low: V; size: V; keys?: [number, number] };
export type Program = { it: WebGLProgram; at: (name: string) => WebGLUniformLocation | null };
type Meta = { name: string; points: number; tris: number; lo: V; size: V; light?: 1; lit?: string[]; picture?: 1; shade?: 1; bones?: 1; face?: number; faces?: number; keys?: [number, number] };

/** Makes a program and waits until it's ready, without holding up the page. */
async function program(gl: WebGL2RenderingContext, vertex: string, fragment: string): Promise<Program> {
  const it = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(it, shader);
  }
  gl.linkProgram(it);
  // a fence is the one thing that can be asked without waiting for the graphics card's answer
  const aside = gl.getExtension("KHR_parallel_shader_compile");
  do {
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    do await new Promise((done) => setTimeout(done, 16));
    while (fence && gl.getSyncParameter(fence, gl.SYNC_STATUS) === gl.UNSIGNALED);
    gl.deleteSync(fence);
  } while (aside && !gl.isContextLost() && !gl.getProgramParameter(it, aside.COMPLETION_STATUS_KHR));
  if (!gl.getProgramParameter(it, gl.LINK_STATUS))
    throw new Error(["story", gl.getProgramInfoLog(it), ...(gl.getAttachedShaders(it) ?? []).map((s) => gl.getShaderInfoLog(s))].join("\n"));
  const found = new Map<string, WebGLUniformLocation | null>();
  return {
    it,
    at(name) {
      if (!found.has(name)) found.set(name, gl.getUniformLocation(it, name));
      return found.get(name)!;
    },
  };
}

const SOURCES = {
  large: () => [SET_VERTEX(false), SET_FRAGMENT(false)],
  small: () => [SET_VERTEX(true), SET_FRAGMENT(true)],
  sky: () => [SKY_VERTEX, SKY_FRAGMENT],
  card: () => [CARD_VERTEX, CARD_FRAGMENT],
  pane: () => [PANE_VERTEX, PANE_FRAGMENT],
  him: () => [BODY_VERTEX(true), BODY_FRAGMENT(false)],
  himShadow: () => [BODY_VERTEX(true, false), NOTHING],
  smooth: () => [ALL_VERTEX, SMOOTH_FRAGMENT],
  together: () => [ALL_VERTEX, TOGETHER_FRAGMENT],
  body: () => [BODY_VERTEX(false), BODY_FRAGMENT(false)],
  bodyShadow: () => [BODY_VERTEX(false, false), NOTHING],
  plane: () => [BODY_VERTEX(false), BODY_FRAGMENT(true)],
} satisfies Record<string, () => [string, string]>;
type Name = keyof typeof SOURCES;
/**
 * The programs, each made when it's first asked for (`need`) and then found in `use`. One after the other: all at once they fill the
 * browser's queue, and the page's own drawing waits behind them.
 */
export function programs(gl: WebGL2RenderingContext, bones: Promise<number>) {
  const use = {} as Record<Name, Program>;
  const asked = new Map<Name, Promise<void>>();
  let turn = Promise.resolve();
  const need = (...names: Name[]) => {
    for (const name of names) {
      if (asked.has(name)) continue;
      turn = turn.then(async () => {
        const [vertex, fragment] = SOURCES[name]();
        use[name] = await program(gl, vertex.replace("BONES", name.startsWith("him") ? String(await bones) : ""), fragment);
      });
      asked.set(name, turn);
    }
    return Promise.all(names.map((name) => asked.get(name)));
  };
  return { use, need };
}

/** A file of pack.py: a header, then each piece's numbers, column by column, as steps from one to the next. */
export async function meshes(gl: WebGL2RenderingContext, url: string): Promise<{ meshes: Mesh[]; bones?: Bone[] }> {
  const file = await fetch(url);
  if (!file.ok || !file.body) throw new Error(`story: ${file.status}`);
  const bytes = new Uint8Array(await new Response(file.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
  const length = new DataView(bytes.buffer).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + length))) as { meshes: Meta[]; bones?: Bone[] };
  let from = 4 + length;
  const take = (n: number) => bytes.subarray(from, (from += n));
  const words = (n: number, wide: number) => {
    const low = take(n * wide);
    const high = take(n * wide);
    const out = new Uint16Array(n * wide);
    for (let k = 0; k < wide; k++) {
      let last = 0;
      for (let i = 0; i < n; i++) {
        const z = low[k * n + i] | (high[k * n + i] << 8);
        out[i * wide + k] = last = (last + ((z >>> 1) ^ -(z & 1))) & 65535;
      }
    }
    return out;
  };
  const small = (n: number, wide: number) => {
    const all = take(n * wide);
    const out = new Uint8Array(n * wide);
    for (let k = 0; k < wide; k++) for (let i = 0; i < n; i++) out[i * wide + k] = all[k * n + i];
    return out;
  };
  const made = head.meshes.map((m): Mesh => {
    const n = m.points;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const lay = (at: number, data: ArrayBufferView<ArrayBuffer>, wide: number, type: number, whole = false) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(at);
      if (whole) gl.vertexAttribIPointer(at, wide, type, 0, 0);
      else gl.vertexAttribPointer(at, wide, type, true, 0, 0);
    };
    /** Four bytes or a multiple of them for each point: graphics cards want it so. */
    const wider = <T extends Uint8Array | Uint16Array>(data: T, wide: number): T => {
      const out = new (data.constructor as new (n: number) => T)(n * 4);
      for (let i = 0; i < n; i++) for (let k = 0; k < wide; k++) out[i * 4 + k] = data[i * wide + k];
      return out;
    };
    const place = words(n, 3);
    const triangles = words(m.tris, 3);
    lay(0, wider(place, 3) as Uint16Array<ArrayBuffer>, 4, gl.UNSIGNED_SHORT);
    lay(1, wider(small(n, 3), 3) as Uint8Array<ArrayBuffer>, 4, gl.BYTE);
    lay(2, wider(small(n, 3), 3) as Uint8Array<ArrayBuffer>, 4, gl.UNSIGNED_BYTE);
    if (m.light || m.picture) lay(3, words(n, 2), 2, gl.UNSIGNED_SHORT);
    if (m.lit) {
      const lit = small(n, m.lit.length);
      const part = (from: number) => {
        const out = new Uint8Array(n * 4);
        for (let i = 0; i < n; i++) for (let k = 0; k < 4 && from + k < m.lit!.length; k++) out[i * 4 + k] = lit[i * m.lit!.length + from + k];
        return out;
      };
      lay(3, part(0), 4, gl.UNSIGNED_BYTE);
      if (m.lit.length > 4) lay(4, part(4), 4, gl.UNSIGNED_BYTE);
    } else if (m.shade) lay(4, wider(small(n, 1), 1) as Uint8Array<ArrayBuffer>, 4, gl.UNSIGNED_BYTE);
    else gl.vertexAttrib1f(4, 1);
    if (m.bones) {
      lay(5, small(n, 4), 4, gl.UNSIGNED_BYTE, true);
      lay(6, small(n, 4), 4, gl.UNSIGNED_BYTE);
    }
    if (m.face && m.faces) {
      const on = words(m.faces, 1);
      const moves = words(m.faces, 9);
      for (let f = 0; f < 3; f++) {
        const out = new Float32Array(n * 3);
        for (let i = 0; i < m.faces; i++) for (let k = 0; k < 3; k++) out[on[i] * 3 + k] = (((moves[i * 9 + f * 3 + k] << 16) >> 16) / 32767) * m.face;
        lay(7 + f, out, 3, gl.FLOAT);
      }
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, triangles, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { name: m.name, vao, count: m.tris * 3, low: m.lo, size: m.size, keys: m.keys };
  });
  return { meshes: made, bones: head.bones };
}

/** A picture as a texture. `grey`: a lamp's light, one byte for each point. */
export async function picture(gl: WebGL2RenderingContext, from: string | HTMLCanvasElement, grey = false) {
  const source = typeof from === "string" ? await createImageBitmap(await (await fetch(from)).blob(), { premultiplyAlpha: "none", colorSpaceConversion: "none" }) : from;
  const it = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, it);
  if (typeof from !== "string") gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  if (grey) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, source);
  else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  if (!grey) gl.generateMipmap(gl.TEXTURE_2D);
  const wide = gl.getExtension("EXT_texture_filter_anisotropic");
  if (wide && !grey) gl.texParameterf(gl.TEXTURE_2D, wide.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, grey ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR);
  for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
  if ("close" in source) source.close();
  return it;
}

// ---------- 4 by 4 tables, column after column ----------
export const both4 = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return out;
};
/** The three directions of someone at `eye` who looks at `to`: right, up, and backwards. */
export function stand(eye: V, to: V, tilt: V = [0, 0, 1]) {
  const back = unit(sub(eye, to));
  const right = unit(cross(tilt, back));
  return { right, up: cross(back, right), back };
}
export function look(eye: V, to: V, tilt?: V) {
  const { right: x, up: y, back: z } = stand(eye, to, tilt);
  return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]);
}
/** `part`: how much of the screen's height the picture takes, and `above`: how much is over it. Over and under it the view goes on. */
export function lens(degrees: number, shape: number, near: number, far: number, part = 1, above = 0) {
  const f = 1 / Math.tan((degrees * Math.PI) / 360);
  return new Float32Array([f / shape, 0, 0, 0, 0, f * part, 0, 0, 0, part + 2 * above - 1, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0]);
}
export const flatLens = (half: number, near: number, far: number) => new Float32Array([1 / half, 0, 0, 0, 0, 1 / half, 0, 0, 0, 0, 2 / (near - far), 0, 0, 0, (far + near) / (near - far), 1]);
/** Only a part of what a lens sees, filling the picture: its middle (-1 to 1, across and up) and how much of the half it reaches to each side. */
export const cropped = ([x, y, half]: V, m: Float32Array) => both4([1 / half, 0, 0, 0, 0, 1 / half, 0, 0, 0, 0, 1, 0, -x / half, -y / half, 0, 1], m);
/** The way back of any 4 by 4 table. */
export function undo(m: ArrayLike<number>) {
  const a = Array.from({ length: 4 }, (_, r) => Array.from({ length: 8 }, (_, c) => (c < 4 ? m[c * 4 + r] : c - 4 === r ? 1 : 0)));
  for (let i = 0; i < 4; i++) {
    const p = a.slice(i).reduce((best, row, k) => (Math.abs(row[i]) > Math.abs(a[best][i]) ? i + k : best), i);
    [a[i], a[p]] = [a[p], a[i]];
    const d = a[i][i];
    a[i] = a[i].map((x) => x / d);
    for (let r = 0; r < 4; r++) if (r !== i) { const k = a[r][i]; a[r] = a[r].map((x, c) => x - k * a[i][c]); }
  }
  return new Float32Array(Array.from({ length: 16 }, (_, i) => a[i % 4][4 + (i >> 2)]));
}
