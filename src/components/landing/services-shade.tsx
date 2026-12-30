"use client";

import { useEffect, useRef } from "react";

const VERTEX = "attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }";

/** Soft grey folds, like the shadow of clouds on paper: noise bent by noise. Matte, with no highlights. */
const FRAGMENT = `
precision highp float;
uniform vec2 size;
uniform float time;
vec2 slope(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1030));
  p += dot(p, p.yx + 33.33);
  float turn = fract((p.x + p.y) * p.x) * 6.2832;
  return vec2(cos(turn), sin(turn));
}
float noise(vec2 p) {
  vec2 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float low = mix(dot(slope(i), f), dot(slope(i + vec2(1, 0)), f - vec2(1, 0)), u.x);
  float high = mix(dot(slope(i + vec2(0, 1)), f - vec2(0, 1)), dot(slope(i + vec2(1, 1)), f - vec2(1, 1)), u.x);
  return 0.5 + 0.7 * mix(low, high, u.y);
}
const mat2 TURN = mat2(0.8, 0.6, -0.6, 0.8); // each layer lies at its own angle, so no edge runs straight
float folds(vec2 p) { return noise(p) * 0.7 + noise(TURN * p * 1.9 + 7.1) * 0.3; }
void main() {
  vec2 at = gl_FragCoord.xy / size;
  vec2 p = TURN * vec2(at.x * size.x / size.y, at.y) * 1.7;
  vec2 bend = vec2(folds(p + time * 0.05), folds(p + vec2(5.2, 1.3) - time * 0.04));
  float shade = smoothstep(0.22, 0.8, folds(p * 0.9 + bend * 1.9 + vec2(time * 0.03, 0.0)));
  vec3 grey = mix(vec3(0.902, 0.914, 0.933), vec3(0.722, 0.745, 0.788), shade);
  // the section above is almost white, so the grey begins where it ends
  gl_FragColor = vec4(mix(grey, vec3(0.957, 0.965, 0.98), smoothstep(0.8, 1.0, at.y)), 1.0);
}`;

/** One soft pixel for this many of the screen's: the folds have no detail to lose. */
const COARSE = 5;

/**
 * The grey shader behind the service cards. It moves only while it's on the screen; with reduced motion it's a still
 * picture. Without WebGL the section keeps the grey of landing.css.
 */
export function ServicesShade() {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = canvas.current;
    const gl = el?.getContext("webgl", { alpha: false, antialias: false, depth: false, powerPreference: "low-power" });
    if (!el || !gl) return;
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const shader = gl.createShader(type);
      if (!shader) return;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);
    // one triangle over the whole canvas
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, "p");
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    const [size, time] = [gl.getUniformLocation(program, "size"), gl.getUniformLocation(program, "time")];

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let last = 0;
    const draw = (now: number) => {
      gl.uniform2f(size, el.width, el.height);
      gl.uniform1f(time, still ? 0 : now / 1000);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      el.dataset.live = "true";
    };
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      if (now - last < 32) return; // slow folds need no more than 30 pictures a second
      last = now;
      draw(now);
    };
    const fit = new ResizeObserver(() => {
      el.width = Math.max(1, Math.round(el.clientWidth / COARSE));
      el.height = Math.max(1, Math.round(el.clientHeight / COARSE));
      gl.viewport(0, 0, el.width, el.height);
      draw(performance.now());
    });
    fit.observe(el);
    const near = new IntersectionObserver((seen) => {
      cancelAnimationFrame(frame);
      if (seen.at(-1)!.isIntersecting && !still) frame = requestAnimationFrame(loop); // the last message is how it is now
    });
    near.observe(el);
    return () => {
      fit.disconnect();
      near.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);

  return <canvas ref={canvas} aria-hidden className="services-shade" />;
}
