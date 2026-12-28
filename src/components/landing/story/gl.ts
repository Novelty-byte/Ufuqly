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
/**
 * How much of the first lamp reaches a point past him. As with a real lamp the shadow is sharp where something touches and gets softer with
 * its distance: first a few looks for how far off that something is, then as wide a blur as that needs, turned a little at each pixel.
 */
const SHADOW = /* glsl */ `
uniform highp sampler2DShadow uShadow;
uniform highp sampler2D uDeep;
uniform mat4 uShadowView;
/** The lamp's size, how far a point steps off its own surface, and the nearest and furthest that the shadow picture sees (0: a sun). */
uniform vec4 uSoft;
/** The shadow picture made small: the nearest thing round each place. Where that is further off than the point, no shadow can be. */
uniform highp sampler2D uNearest;
float metres(float z) { return uSoft.w > 0.0 ? uSoft.z * uSoft.w / (uSoft.w - z * (uSoft.w - uSoft.z)) : z; }
float past(vec3 p, vec3 n) {
  vec4 q = uShadowView * vec4(p + n * uSoft.y, 1.0);
  vec3 s = q.xyz / q.w * 0.5 + 0.5;
  if (q.w <= 0.0 || abs(s.x - 0.5) > 0.48 || abs(s.y - 0.5) > 0.48 || s.z > 1.0 || texture(uNearest, s.xy).r >= s.z) return 1.0;
  float a = 6.2832 * (grain(gl_FragCoord.xy) + 0.5), here = metres(s.z), off = 0.0, met = 0.0;
  for (int i = 0; i < 6; i++) {
    float t = a + float(i) * 2.39996, z = texture(uDeep, s.xy + 0.016 * sqrt((float(i) + 0.3) / 6.0) * vec2(cos(t), sin(t))).r;
    if (z < s.z) { off += metres(z); met += 1.0; }
  }
  // all lit or all in the shadow: only its edge needs the many looks
  if (met < 0.5) return 1.0;
  if (met > 5.5) return 0.0;
  off /= met;
  float wide = clamp(uSoft.x * (here - off) / (uSoft.w > 0.0 ? off * here : 1.0), 0.0011, 0.016), sum = 0.0;
  for (int i = 0; i < 14; i++) {
    float r = sqrt((float(i) + 0.5) / 14.0), t = a + float(i) * 2.39996;
    sum += texture(uShadow, vec3(s.xy + wide * r * vec2(cos(t), sin(t)), s.z));
  }
  return smoothstep(0.0, 1.0, sum / 14.0);
}
`;
/** How many points across the small one of the two shadow pictures is. */
export const NEAREST = 96;
const HEAD = `#version 300 es
precision highp float;
precision highp int;
`;
const COLOR = /* glsl */ `vec3 paint(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }`;

/**
 * The places. Their light was baked in Blender, lamp by lamp, so every lamp can be turned up and down: in grey pictures for the
 * large pieces, in the points themselves for the small ones. `lamps`: how many of them the place has.
 */
const SET_VERTEX = (lamps: number, small: boolean) => HEAD + COLOR + /* glsl */ `
layout(location = 0) in vec3 aPlace;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec3 aColor;
uniform vec3 uLow, uSize;
uniform mat4 uView;
out vec3 vPlace, vNormal, vColor;
${small ? /* glsl */ `
layout(location = 3) in vec4 aLit;
${lamps > 4 ? "layout(location = 4) in float aLast;" : ""}
out float vLit[${lamps}];` : /* glsl */ `
layout(location = 3) in vec2 aLight;
out vec2 vLight;`}
void main() {
  vPlace = uLow + aPlace * uSize;
  vNormal = aNormal;
  vColor = paint(aColor);
  ${small ? Array.from({ length: lamps }, (_, i) => `vLit[${i}] = ${i < 4 ? `aLit[${i}]` : "aLast"};`).join(" ") : "vLight = aLight;"}
  gl_Position = uView * vec4(vPlace, 1.0);
}`;
const SET_FRAGMENT = (lamps: number, small: boolean) => HEAD + TONE + SHADOW + /* glsl */ `
in vec3 vPlace, vNormal, vColor;
${small ? `in float vLit[${lamps}];` : `in vec2 vLight;\nuniform sampler2D ${Array.from({ length: lamps }, (_, i) => `uLamp${i}`).join(", ")};`}
uniform vec3 uGlow[${lamps}];
/** The lamp that he can stand in the way of. */
uniform int uKey;
uniform float uFade;
out vec4 color;
void main() {
  float lit[${lamps}];
  ${Array.from({ length: lamps }, (_, i) => `lit[${i}] = ${small ? `vLit[${i}]` : `texture(uLamp${i}, vLight).r`};`).join(" ")}
  vec3 light = vec3(0.0), key = vec3(0.0);
  for (int i = 0; i < ${lamps}; i++) {
    vec3 its = uGlow[i] * (lit[i] * lit[i]);
    if (i == uKey) key = its; else light += its;
  }
  // his shadow is looked for only where the lamp's light would show
  if (key.r > 0.02 * light.b + 0.003) key *= past(vPlace, normalize(vNormal));
  light += key;
  color = vec4(tone(vColor * light) * uFade + grain(gl_FragCoord.xy) / 255.0, 1.0);
}`;

/** Him, what he carries, and the plane: lit by up to four plain lamps, set to match the baked ones. */
const BODY_VERTEX = (skin: boolean) => HEAD + COLOR + /* glsl */ `
layout(location = 0) in vec3 aPlace;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec3 aColor;
layout(location = 3) in vec2 aLight;
layout(location = 4) in float aShade;
uniform vec3 uLow, uSize;
uniform mat4 uView, uModel;
out vec3 vPlace, vNormal, vColor;
out vec2 vLight;
out float vShade;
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
  vec3 n = aNormal;
  ${skin ? /* glsl */ `
  p.xyz += aSmile * uFace.x + aAnnoyed * uFace.y + aBlink * uFace.z;
  mat3x4 m = mat3x4(0.0);
  for (int i = 0; i < 4; i++) { int b = int(aBones[i]) * 3; m += aHold[i] * mat3x4(uBones[b], uBones[b + 1], uBones[b + 2]); }
  p = vec4(p * m, 1.0);
  n = vec4(n, 0.0) * m;` : ""}
  vPlace = (uModel * p).xyz;
  vNormal = mat3(uModel) * n;
  vColor = paint(aColor);
  vLight = aLight;
  vShade = aShade;
  gl_Position = uView * vec4(vPlace, 1.0);
}`;
const BODY_FRAGMENT = (picture: boolean) => HEAD + TONE + SHADOW + COLOR + /* glsl */ `
in vec3 vPlace, vNormal, vColor;
in vec2 vLight;
in float vShade;
uniform vec4 uAt[4];
uniform vec3 uGlow[4];
uniform vec3 uUp, uDown;
uniform int uGate;
uniform float uFade;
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
  vec3 n = normalize(vNormal), light = mix(uDown, uUp, 0.5 + 0.5 * n.z);
  if (!gl_FrontFacing) n = -n;
  for (int i = 0; i < 4; i++) {
    vec3 way = uAt[i].w > 0.0 ? uAt[i].xyz - vPlace : uAt[i].xyz;
    float far = uAt[i].w > 0.0 ? dot(way, way) + uAt[i].w : 1.0;
    way = normalize(way);
    float soft = i == 0 ? 0.08 : 0.25, k = clamp((dot(n, way) + soft) / (1.0 + soft), 0.0, 1.0) / far;
    if (i == 0 && k > 0.0 && uGlow[0].r + uGlow[0].b > 0.0) {
      k *= gate(vPlace, way);
      if (k > 0.0) k *= past(vPlace, n);
    }
    light += uGlow[i] * k;
  }
  vec3 base = vColor;
  ${picture ? "base *= paint(texture(uPicture, vLight).rgb);" : ""}
  vec3 c = tone(base * light * vShade);
  color = vec4(c + grain(gl_FragCoord.xy) / 255.0, 1.0) * uFade;
}`;
const NOTHING = HEAD + "void main() {}";
/** The nearest distance in the shadow picture, as far round each place as SHADOW looks for it. */
const NEAREST_VERTEX = HEAD + /* glsl */ `
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0); }`;
const NEAREST_FRAGMENT = HEAD + /* glsl */ `
uniform highp sampler2D uDeep;
void main() {
  int size = textureSize(uDeep, 0).x;
  ivec2 middle = ivec2(gl_FragCoord.xy * float(size) / ${NEAREST}.0);
  float near = 1.0;
  // each fourth point, 0.021 to each side: half a point of this picture and the widest look
  for (int y = -8; y <= 8; y++) for (int x = -8; x <= 8; x++) near = min(near, texelFetch(uDeep, clamp(middle + 4 * ivec2(x, y), ivec2(0), ivec2(size - 1)), 0).r);
  gl_FragDepth = near;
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
  room: () => [SET_VERTEX(5, false), SET_FRAGMENT(5, false)],
  roomSmall: () => [SET_VERTEX(5, true), SET_FRAGMENT(5, true)],
  hall: () => [SET_VERTEX(2, false), SET_FRAGMENT(2, false)],
  hallSmall: () => [SET_VERTEX(2, true), SET_FRAGMENT(2, true)],
  sky: () => [SKY_VERTEX, SKY_FRAGMENT],
  card: () => [CARD_VERTEX, CARD_FRAGMENT],
  pane: () => [PANE_VERTEX, PANE_FRAGMENT],
  him: () => [BODY_VERTEX(true), BODY_FRAGMENT(false)],
  himShadow: () => [BODY_VERTEX(true), NOTHING],
  nearest: () => [NEAREST_VERTEX, NEAREST_FRAGMENT],
  body: () => [BODY_VERTEX(false), BODY_FRAGMENT(false)],
  bodyShadow: () => [BODY_VERTEX(false), NOTHING],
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
/** `part`: how much of the screen's height the picture takes, from the top. Under it the view goes on. */
export function lens(degrees: number, shape: number, near: number, far: number, part = 1) {
  const f = 1 / Math.tan((degrees * Math.PI) / 360);
  return new Float32Array([f / shape, 0, 0, 0, 0, f * part, 0, 0, 0, part - 1, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0]);
}
export const flatLens = (half: number, near: number, far: number) => new Float32Array([1 / half, 0, 0, 0, 0, 1 / half, 0, 0, 0, 0, 2 / (near - far), 0, 0, 0, (far + near) / (near - far), 1]);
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
