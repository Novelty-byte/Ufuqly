import { Mesh, PerspectiveCamera, Scene, ShaderMaterial, SphereGeometry, Vector2, WebGLRenderer } from "three";

// A glass ball that behaves like jelly. The night sky, the horizon's light and the sea behind it are computed in
// the shader and bent twice, on the way in and on the way out, so the ball shows them upside down as real glass does.
const VERTEX = /* glsl */ `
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
  vec3 t = normalize(cross(normal, abs(normal.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
  vec3 b = cross(normal, t);
  vec3 p = shape(position);
  vec3 n = normalize(cross(shape(normalize(position + t * 0.03)) - p, shape(normalize(position + b * 0.03)) - p));
  vec4 view = modelViewMatrix * vec4(p, 1.0);
  vNormal = normalize(normalMatrix * (dot(n, normal) < 0.0 ? -n : n));
  vView = view.xyz;
  gl_Position = projectionMatrix * view;
}`;

const FRAGMENT = /* glsl */ `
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

/** Starts the live sun on `canvas` and returns how to stop it. It throws when the browser has no WebGL. */
export function mountSun(canvas: HTMLCanvasElement, onLive: (live: boolean) => void): () => void {
  // the last frame has to stay on the screen while nothing is drawn
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power", preserveDrawingBuffer: true });
  const material = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { uTime: { value: 0 }, uWobble: { value: 0 }, uLean: { value: new Vector2() }, uLight: { value: new Vector2() } },
  });
  const geometry = new SphereGeometry(1, 72, 72);
  const scene = new Scene();
  scene.add(new Mesh(geometry, material));
  const camera = new PerspectiveCamera(24, 1, 0.1, 20);
  camera.position.z = 5.6;

  const u = material.uniforms;
  const lean = u.uLean.value as Vector2;
  const light = u.uLight.value as Vector2;
  const pull = new Vector2(); // where the pointer pulls the jelly
  const speed = new Vector2();
  let wobble = 0.8; // it arrives wobbling, and comes to rest
  let visible = true;
  let frame = 0;
  let last = 0;

  const draw = (now: number) => {
    const dt = last ? Math.min(Math.max(now - last, 0) / 1000, 0.033) : 0.016;
    last = now;
    u.uTime.value += dt;
    wobble *= Math.exp(-dt * 1.15);
    u.uWobble.value = wobble;
    // a soft spring: the lean overshoots a little, then settles
    speed.x += ((pull.x - lean.x) * 90 - speed.x * 7) * dt;
    speed.y += ((pull.y - lean.y) * 90 - speed.y * 7) * dt;
    lean.x += speed.x * dt;
    lean.y += speed.y * dt;
    renderer.render(scene, camera);
    pull.multiplyScalar(Math.exp(-dt * 3));
    // at rest nothing is drawn, so it costs no battery
    const resting = wobble < 0.004 && speed.length() < 0.002 && pull.length() < 0.001;
    frame = visible && !resting ? requestAnimationFrame(draw) : 0;
  };
  const wake = () => {
    if (!frame && visible) {
      last = 0; // a frame's own clock can be behind performance.now()
      frame = requestAnimationFrame(draw);
    }
  };

  const resize = () => {
    const size = canvas.clientWidth;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(size, size, false);
    renderer.render(scene, camera);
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
    light.set(Math.max(-1, Math.min(1, x)), Math.max(-1, Math.min(1, y)));
    const near = Math.max(0, 1 - Math.hypot(x, y) / 1.1);
    pull.set((e.movementX || 0) * 0.006 * near, -(e.movementY || 0) * 0.006 * near).clampLength(0, 0.16);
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
    geometry.dispose();
    material.dispose();
    renderer.dispose();
  };
}
