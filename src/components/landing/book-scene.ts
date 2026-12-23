// Plain WebGL, as Three.js weighs 134 KB and this is one object. The book was modelled in Blender, with its soft
// shading baked in: book.bin.gz holds, for each corner, its place, shading, material, direction and surface position.
const VERTEX = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPlace;
layout(location = 1) in float aShade;
layout(location = 2) in float aMaterial;
layout(location = 3) in vec3 aNormal;
layout(location = 4) in vec2 aSurface;
uniform mat3 uTurn;
out vec3 vPlace, vNormal;
out vec2 vSurface;
out float vShade;
flat out float vMaterial;
void main() {
  vPlace = uTurn * (aPlace / 16000.0);
  vNormal = uTurn * aNormal;
  vSurface = aSurface / 8000.0;
  vShade = aShade;
  vMaterial = aMaterial;
  // the camera stands 6.7 away and sees 1.42 to each side of the middle
  gl_Position = vec4(vPlace.xy * 4.7183, 6.7 * 1.6 - vPlace.z * 1.6 - 7.5, 6.7 - vPlace.z);
}`;

const FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
in vec3 vPlace, vNormal;
in vec2 vSurface;
in float vShade;
flat in float vMaterial;
out vec4 color;
const vec3 KEY = normalize(vec3(-0.5, 0.62, 0.72));
const vec3 RIM = normalize(vec3(0.86, 0.3, -0.1));
float hash(float n) { return fract(sin(n * 91.345) * 47453.545); }
float noise(float x) { float i = floor(x), f = fract(x); return mix(hash(i), hash(i + 1.0), f * f * (3.0 - 2.0 * f)); }
float noise(vec2 p) { float i = floor(p.y), f = fract(p.y); return mix(noise(p.x + i * 57.0), noise(p.x + i * 57.0 + 57.0), f * f * (3.0 - 2.0 * f)); }
/** The normal, pushed about by a height on the surface. */
vec3 bump(vec3 n, float height) {
  vec3 dx = dFdx(vPlace), dy = dFdy(vPlace), a = cross(dy, n), b = cross(n, dx);
  float det = dot(dx, a);
  return normalize(abs(det) * n - sign(det) * (dFdx(height) * a + dFdy(height) * b));
}
/** What a surface sees around it: dusk above, sea below, a wide soft window up left, the last light on the right. */
vec3 around(vec3 d, float rough) {
  vec3 c = mix(vec3(0.03, 0.06, 0.11), vec3(0.2, 0.3, 0.46), smoothstep(-0.5 - rough, 0.7 + rough, d.y));
  c += vec3(1.0, 0.93, 0.82) * smoothstep(0.55 - rough * 0.6, 0.98, dot(d, KEY)) * 1.9;
  return c + vec3(0.95, 0.78, 0.6) * smoothstep(0.5 - rough * 0.6, 1.0, dot(d, RIM)) * 0.9;
}
void main() {
  vec3 n = normalize(vNormal), v = normalize(vec3(0.0, 0.0, 6.7) - vPlace), base;
  float rough = 0.8, metal = 0.0, shade = vShade, shine = 0.04;
  if (vMaterial < 0.5) { // book cloth: threads over and under each other, none of them quite alike
    vec2 c = vSurface * 84.0, f = fract(c), i = floor(c);
    vec2 fade = 1.0 - smoothstep(0.35, 0.95, fwidth(c));
    float over = mod(i.x + i.y, 2.0), see = fade.x * fade.y;
    vec2 round = sin(3.1416 * f);
    float height = mix(round.x * (0.55 + 0.45 * round.y), round.y * (0.55 + 0.45 * round.x), over);
    float thread = mix(noise(vec2(i.x, c.y * 0.12)), noise(vec2(i.y + 300.0, c.x * 0.12)), over);
    n = bump(n, height * 0.0022 * see);
    base = COVER * (0.86 + 0.28 * noise(vSurface * 2.3)) * mix(1.0, 0.82 + 0.26 * height + 0.34 * (thread - 0.5), see);
    rough = 0.72;
  } else if (vMaterial < 1.5) { // the edges of the pages
    float at = vSurface.x + 0.004 * sin(vSurface.y * 7.0) + 0.002 * sin(vSurface.y * 23.0 + 1.0);
    float wide = fwidth(vSurface.x);
    float sheets = (noise(at * 28.0) - 0.5) * 0.16 + (noise(at * 120.0 + 9.0) - 0.5) * 0.9 * (1.0 - smoothstep(0.35, 1.2, wide * 120.0))
      + (noise(at * 260.0 + 40.0) - 0.5) * 0.9 * (1.0 - smoothstep(0.35, 1.2, wide * 260.0));
    n = bump(n, sheets * 0.005);
    base = vec3(0.79, 0.68, 0.5) * (1.0 + sheets * 0.55) * (0.93 + 0.14 * noise(vSurface * vec2(3.0, 5.0)));
    rough = 0.9;
  } else if (vMaterial < 2.5) { // satin gilding, pressed into the cloth
    base = GILT;
    rough = 0.42;
    metal = 0.62; // not all metal, or the name goes dark when the cover looks down at the sea
  } else { // the ribbon and the head bands
    base = vec3(0.4, 0.66, 0.78);
    rough = 0.55;
  }
  float open = shade * (0.6 + 0.4 * shade), facing = max(dot(n, v), 0.0);
  vec3 h = normalize(KEY + v);
  vec3 light = mix(vec3(0.1, 0.15, 0.22), vec3(0.42, 0.54, 0.72), n.y * 0.5 + 0.5) * open;
  light += vec3(2.5, 2.28, 1.98) * max(dot(n, KEY), 0.0) * mix(open, 1.0, 0.25);
  light += vec3(0.75, 0.6, 0.46) * max(dot(n, RIM), 0.0) * open + vec3(0.13, 0.16, 0.2) * facing * open;
  vec3 c = base * light * (1.0 - metal);
  // the shine: GGX for the window, and what lies around it, weaker on cloth and paper
  float a = rough * rough, d = dot(n, h) * dot(n, h) * (a * a - 1.0) + 1.0;
  vec3 tint = mix(vec3(shine), base, metal), fresnel = tint + (1.0 - tint) * pow(1.0 - facing, 5.0) * (1.0 - rough);
  c += fresnel * a * a / (3.1416 * d * d) * max(dot(n, KEY), 0.0) * 1.4 * (1.0 - metal * 0.6) * open;
  c += fresnel * around(reflect(-v, n), rough) * open * mix(0.7, 1.75, metal);
  c *= 0.62;
  c = c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14);
  color = vec4(pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
}`
  .replace("COVER", "vec3(0.011, 0.036, 0.112)")
  .replace("GILT", "vec3(1.0, 0.74, 0.36)");

type Turn = [number, number, number, number]; // a quaternion, x y z w
const times = ([ax, ay, az, aw]: Turn, [bx, by, bz, bw]: Turn): Turn => [
  aw * bx + ax * bw + ay * bz - az * by,
  aw * by - ax * bz + ay * bw + az * bx,
  aw * bz + ax * by - ay * bx + az * bw,
  aw * bw - ax * bx - ay * by - az * bz,
];
/** A turn about the axis (x, y, z), as far as that axis is long. */
const turned = (x: number, y: number, z: number): Turn => {
  const angle = Math.hypot(x, y, z);
  const s = angle ? Math.sin(angle / 2) / angle : 0;
  return [x * s, y * s, z * s, Math.cos(angle / 2)];
};
const matrix = ([x, y, z, w]: Turn) => [
  1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w),
  2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w),
  2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y),
]; // prettier-ignore

/** How it stands when nobody holds it: leaning, the pages and the top towards the reader. */
const REST = times(turned(0, 0, -0.2), times(turned(0.3, 0, 0), turned(0, -0.7, 0)));
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] };

/** Draws the book on `canvas`; dragging `handle` turns it, and let go it swings back. Returns how to stop it. */
export async function mountBook(canvas: HTMLCanvasElement, handle: HTMLElement, onLive: (live: boolean) => void): Promise<() => void> {
  const file = await fetch(new URL("./book.bin.gz", import.meta.url));
  if (!file.ok || !file.body) throw new Error("the book didn't arrive");
  const data = await new Response(file.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  const [corners, points] = new Uint32Array(data, 0, 2);
  // the last frame has to stay on the screen while nothing is drawn
  const gl = canvas.getContext("webgl2", { antialias: true, powerPreference: "low-power", preserveDrawingBuffer: true });
  const program = gl?.createProgram();
  if (!gl || !program) throw new Error("no WebGL");
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type) as WebGLShader;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  // asking for the result before it is ready would hold up the page, so ask only whether it is ready
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  while (parallel && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) await new Promise((r) => setTimeout(r, 30));
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error("the book's shader didn't build");
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(data, 8, corners * 16), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(data, 8 + corners * 16, points), gl.STATIC_DRAW);
  for (const [at, size, type, share, from] of [
    [0, 3, gl.SHORT, false, 0],
    [1, 1, gl.UNSIGNED_BYTE, true, 6],
    [2, 1, gl.UNSIGNED_BYTE, false, 7],
    [3, 3, gl.BYTE, true, 8],
    [4, 2, gl.SHORT, false, 12],
  ] as const) {
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, size, type, share, 16, from);
  }
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.CULL_FACE);
  const uTurn = gl.getUniformLocation(program, "uTurn");

  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let turn = REST;
  let speed = calm ? [0, 0, 0] : [0.5, 2.6, 0]; // it arrives with a small swing, so people see that it turns
  let held: { x: number; y: number } | null = null; // where the pointer was last
  let moved = false;
  const keys = new Set<string>();
  let frame = 0;
  let last = 0;

  const paint = () => {
    gl.uniformMatrix3fv(uTurn, false, matrix(turn));
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.drawElements(gl.TRIANGLES, points, gl.UNSIGNED_SHORT, 0);
  };
  const spin = (x: number, y: number, z: number) => {
    const next = times(turned(x, y, z), turn);
    const size = Math.hypot(...next);
    turn = next.map((n) => n / size) as Turn;
  };
  const draw = (now: number) => {
    const dt = last ? Math.min(Math.max(now - last, 1) / 1000, 0.033) : 0.016;
    last = now;
    let far = 1;
    if (keys.size) {
      speed = [0, 1].map((i) => [...keys].reduce((sum, key) => sum + ARROWS[key][i], 0) * 2.4).concat(0);
      spin(speed[0] * dt, speed[1] * dt, 0);
    } else if (held) {
      speed = speed.map((s) => s * Math.exp(-dt * 12)); // a hand that stops before letting go doesn't throw it
    } else {
      // the shortest way home, on a soft spring
      const [x, y, z, w] = times(REST, [-turn[0], -turn[1], -turn[2], turn[3]]);
      const sine = Math.hypot(x, y, z);
      far = 2 * Math.atan2(sine, Math.abs(w));
      const pull = sine > 1e-6 ? ((far * Math.sign(w || 1)) / sine) * 42 : 0;
      speed = [x, y, z].map((e, i) => speed[i] + (e * pull - speed[i] * (calm ? 13 : 7.5)) * dt);
      spin(speed[0] * dt, speed[1] * dt, speed[2] * dt);
    }
    const resting = !held && !keys.size && far < 0.002 && Math.hypot(...speed) < 0.01;
    if (resting) turn = REST;
    handle.toggleAttribute("data-turned", far > 0.05);
    paint();
    // at rest nothing is drawn, so it costs no battery
    frame = resting ? 0 : requestAnimationFrame(draw);
  };
  const wake = () => {
    if (frame) return;
    last = 0; // a frame's own clock can be behind performance.now()
    frame = requestAnimationFrame(draw);
  };

  // the hold may have begun before this file arrived, so it is a move that takes the book, not the press
  const onMove = (e: PointerEvent) => {
    if (!(e.buttons & 1) || !handle.hasPointerCapture(e.pointerId)) return;
    if (held) {
      const reach = canvas.clientWidth * 0.27;
      const [x, y] = [(e.clientY - held.y) / reach, (e.clientX - held.x) / reach];
      spin(x, y, 0);
      speed = [speed[0] * 0.6 + x * 20, speed[1] * 0.6 + y * 20, 0];
      moved = true;
    }
    held = { x: e.clientX, y: e.clientY };
    wake();
  };
  const onRelease = () => {
    held = null;
    wake();
  };
  const onDown = () => {
    moved = false;
  };
  // a tap or Enter sends it round once
  const onClick = () => {
    if (!moved && !calm) speed = [0, 15, 0];
    moved = false;
    wake();
  };
  const onKey = (e: KeyboardEvent) => {
    if (!(e.key in ARROWS)) return;
    e.preventDefault();
    if (e.type === "keydown") keys.add(e.key);
    else keys.delete(e.key);
    wake();
  };
  const onBlur = () => keys.clear();
  // a phone may take the graphics memory back: then the still picture returns
  const onLost = () => onLive(false);
  const sizes = new ResizeObserver(() => {
    canvas.width = canvas.height = canvas.clientWidth * 2; // on every screen, or the thin gold lines break up
    gl.viewport(0, 0, canvas.width, canvas.height);
    paint();
  });

  const off = new AbortController();
  const { signal } = off;
  handle.addEventListener("pointerdown", onDown, { signal });
  handle.addEventListener("pointermove", onMove, { signal });
  handle.addEventListener("lostpointercapture", onRelease, { signal });
  handle.addEventListener("click", onClick, { signal });
  handle.addEventListener("keydown", onKey, { signal });
  handle.addEventListener("keyup", onKey, { signal });
  handle.addEventListener("blur", onBlur, { signal });
  canvas.addEventListener("webglcontextlost", onLost, { signal });
  sizes.observe(canvas);
  paint();
  onLive(true);
  wake();
  return () => {
    off.abort();
    cancelAnimationFrame(frame);
    sizes.disconnect();
    gl.deleteProgram(program);
    onLive(false);
  };
}
