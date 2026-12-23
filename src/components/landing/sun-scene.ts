// Plain WebGL: for one ball, Three.js weighed 134 KB and held a phone's main thread for almost a second.
// A glass ball that behaves like jelly. The night sky, the horizon's light and the sea behind it are computed in
// the shader and bent twice, on the way in and on the way out, so the ball shows them upside down as real glass does.
const VERTEX = /* glsl */ `
precision highp float;
attribute vec3 position;
uniform float uTime, uWobble;
uniform vec2 uLean;
varying vec3 vNormal, vView;
float wave(vec3 p) {
  return sin(p.x * 2.6 + uTime * 5.2) * 0.45 + sin(p.y * 3.1 - uTime * 6.1) * 0.35 + sin(p.z * 2.2 + p.x * 1.4 + uTime * 4.3) * 0.3;
}
vec3 shape(vec3 p) {
  vec3 q = p * (1.0 + uWobble * 0.05 * wave(p));
  q.xy += uLean * (0.5 + 0.5 * p.y);
  q.y *= 1.0 - length(uLean) * 0.25;
  return q;
}
void main() {
  // on a ball of radius 1 the position is also the direction it faces
  vec3 t = normalize(cross(position, abs(position.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
  vec3 b = cross(position, t);
  vec3 p = shape(position);
  vec3 n = normalize(cross(shape(normalize(position + t * 0.03)) - p, shape(normalize(position + b * 0.03)) - p));
  vNormal = dot(n, position) < 0.0 ? -n : n;
  vView = p - vec3(0.0, 0.0, 5.6);
  // a 24 degree lens, 5.6 from the ball
  gl_Position = vec4(vView.xy * 4.7046, -vView.z * 1.01 - 0.201, -vView.z);
}`;

const FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vNormal, vView;
uniform vec2 uLight;
const float HORIZON = -0.16;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 night(vec3 d) {
  float y = d.y - HORIZON + d.x * d.x * 0.22;
  vec3 sky = mix(vec3(0.075, 0.2, 0.36), vec3(0.03, 0.05, 0.13), smoothstep(0.0, 0.75, y));
  vec3 sea = mix(vec3(0.03, 0.2, 0.3), vec3(0.015, 0.06, 0.11), smoothstep(0.0, 0.7, -y));
  vec3 c = y > 0.0 ? sky : sea;
  float near = exp(-d.x * d.x * 2.2);
  c += vec3(0.13, 0.42, 0.62) * exp(-abs(y) * 6.0) * (0.25 + near * 0.8);
  c += vec3(0.7, 0.88, 0.95) * exp(-abs(y) * 40.0) * (0.15 + near * 0.95);
  return c;
}
float stars(vec3 d) {
  vec2 at = d.xy * 15.0;
  return step(0.93, hash(floor(at))) * smoothstep(0.14, 0.0, length(fract(at) - 0.5)) * smoothstep(0.08, 0.2, d.y - HORIZON) * step(d.z, -0.72);
}
/** In through the front of the ball and out through the back. */
vec3 through(vec3 v, vec3 n, float ior) {
  vec3 inside = refract(v, n, 1.0 / ior);
  vec3 back = normalize(n - 2.0 * dot(n, inside) * inside);
  vec3 outside = refract(inside, -back, ior);
  return dot(outside, outside) < 0.01 ? reflect(inside, -back) : outside;
}
void main() {
  vec3 n = normalize(vNormal), v = normalize(vView);
  float facing = clamp(dot(n, -v), 0.0, 1.0);
  float edge = pow(1.0 - facing, 3.2);
  vec3 c = vec3(night(through(v, n, 1.24)).r, night(through(v, n, 1.27)).g, night(through(v, n, 1.31)).b);
  c = c * vec3(0.95, 0.98, 1.0) + vec3(0.02, 0.05, 0.08) + stars(through(v, n, 1.27)) * 0.7;
  c = mix(c, night(reflect(v, n)) * 1.3 + vec3(0.1, 0.3, 0.42), edge * 0.85);
  // the horizon's light, caught in the lower rim, and a soft window of light on the shoulder
  c += vec3(0.45, 0.8, 0.95) * pow(1.0 - facing, 2.0) * smoothstep(0.1, -0.9, n.y) * 0.9;
  vec3 l = normalize(vec3(-0.62 + uLight.x * 0.4, 0.78 + uLight.y * 0.25, 0.42));
  float shine = dot(reflect(v, n), l);
  c += vec3(0.82, 0.94, 1.0) * (smoothstep(0.962, 0.99, shine) * 0.5 + smoothstep(0.55, 1.0, shine) * 0.12);
  c += vec3(0.4, 0.72, 0.9) * smoothstep(0.75, 1.0, dot(reflect(v, n), normalize(vec3(0.7, -0.5, 0.45)))) * 0.16;
  gl_FragColor = vec4(pow(clamp(c, 0.0, 1.0), vec3(0.9)), 1.0);
}`;

const RINGS = 72;
/** The ball as a grid of triangles. */
function ball() {
  const points: number[] = [];
  const corners: number[] = [];
  for (let i = 0; i <= RINGS; i++)
    for (let j = 0; j <= RINGS; j++) {
      const [down, round] = [(i / RINGS) * Math.PI, (j / RINGS) * Math.PI * 2];
      points.push(Math.sin(down) * Math.cos(round), Math.cos(down), Math.sin(down) * Math.sin(round));
      if (i === RINGS || j === RINGS) continue;
      const at = i * (RINGS + 1) + j;
      corners.push(at, at + 1, at + RINGS + 1, at + 1, at + RINGS + 2, at + RINGS + 1);
    }
  return { points: new Float32Array(points), corners: new Uint16Array(corners) };
}

/** Starts the live sun on `canvas` and returns how to stop it. It throws when the browser has no WebGL. */
export async function mountSun(canvas: HTMLCanvasElement, onLive: (live: boolean) => void): Promise<() => void> {
  // the last frame has to stay on the screen while nothing is drawn
  const gl = canvas.getContext("webgl", { antialias: true, powerPreference: "low-power", preserveDrawingBuffer: true });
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
  while (parallel && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) await new Promise((r) => setTimeout(r, 50));
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error("the sun's shader didn't build");
  gl.useProgram(program);
  const { points, corners } = ball();
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, corners, gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "position");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 3, gl.FLOAT, false, 0, 0);
  gl.enable(gl.CULL_FACE);
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const [uTime, uWobble, uLean, uLight] = [uniform("uTime"), uniform("uWobble"), uniform("uLean"), uniform("uLight")];

  let time = 0;
  const lean = { x: 0, y: 0 };
  let light = { x: 0, y: 0 };
  let pull = { x: 0, y: 0 }; // where the pointer pulls the jelly
  const speed = { x: 0, y: 0 };
  let wobble = 0.8; // it arrives wobbling, and comes to rest
  let visible = true;
  let frame = 0;
  let last = 0;

  const paint = () => {
    gl.uniform1f(uTime, time);
    gl.uniform1f(uWobble, wobble);
    gl.uniform2f(uLean, lean.x, lean.y);
    gl.uniform2f(uLight, light.x, light.y);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawElements(gl.TRIANGLES, corners.length, gl.UNSIGNED_SHORT, 0);
  };
  const draw = (now: number) => {
    const dt = last ? Math.min(Math.max(now - last, 0) / 1000, 0.033) : 0.016;
    last = now;
    time += dt;
    wobble *= Math.exp(-dt * 1.15);
    // a soft spring: the lean overshoots a little, then settles
    speed.x += ((pull.x - lean.x) * 90 - speed.x * 7) * dt;
    speed.y += ((pull.y - lean.y) * 90 - speed.y * 7) * dt;
    lean.x += speed.x * dt;
    lean.y += speed.y * dt;
    paint();
    const fade = Math.exp(-dt * 3);
    pull = { x: pull.x * fade, y: pull.y * fade };
    // at rest nothing is drawn, so it costs no battery
    const resting = wobble < 0.004 && Math.hypot(speed.x, speed.y) < 0.002 && Math.hypot(pull.x, pull.y) < 0.001;
    frame = visible && !resting ? requestAnimationFrame(draw) : 0;
  };
  const wake = () => {
    if (!frame && visible) {
      last = 0; // a frame's own clock can be behind performance.now()
      frame = requestAnimationFrame(draw);
    }
  };

  const resize = () => {
    canvas.width = canvas.height = Math.round(canvas.clientWidth * Math.min(window.devicePixelRatio, 2));
    gl.viewport(0, 0, canvas.width, canvas.height);
    paint();
  };
  const sizes = new ResizeObserver(resize);
  sizes.observe(canvas);
  const seen = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible && wobble > 0.004) wake();
  });
  seen.observe(canvas);

  const onMove = (e: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    if (box.bottom < 0) return;
    const x = (e.clientX - box.left - box.width / 2) / box.width;
    const y = -(e.clientY - box.top - box.height / 2) / box.height;
    light = { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)) };
    const near = Math.max(0, 1 - Math.hypot(x, y) / 1.1);
    const [px, py] = [(e.movementX || 0) * 0.006 * near, -(e.movementY || 0) * 0.006 * near];
    const most = Math.min(1, 0.16 / (Math.hypot(px, py) || 1));
    pull = { x: px * most, y: py * most };
    wobble = Math.min(1, wobble + near * 0.035);
    wake();
  };
  const onDown = (e: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    if (Math.hypot(e.clientX - box.left - box.width / 2, e.clientY - box.top - box.height / 2) < box.width / 2) {
      wobble = 1.1;
      wake();
    }
  };
  // a phone may take the graphics memory back: then the still picture returns
  const onLost = () => onLive(false);
  canvas.addEventListener("webglcontextlost", onLost);
  window.addEventListener("pointermove", onMove, { passive: true });
  window.addEventListener("pointerdown", onDown, { passive: true });

  resize();
  onLive(true);
  wake();
  return () => {
    cancelAnimationFrame(frame);
    sizes.disconnect();
    seen.disconnect();
    canvas.removeEventListener("webglcontextlost", onLost);
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerdown", onDown);
    gl.deleteProgram(program);
  };
}
