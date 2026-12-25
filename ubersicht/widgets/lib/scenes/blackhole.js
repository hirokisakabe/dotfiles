// ブラックホール: 光の曲がり方を光線ごとに計算し、降着円盤と背後の星空を描く

import { canvasGL, fullscreen, loop } from "./util";

const FPS = 12;

const FRAG = `
precision highp float;
uniform vec2 res; uniform float time;
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { return 0.55 * noise(p) + 0.28 * noise(p * 2.1) + 0.17 * noise(p * 4.3); }
vec3 sky(vec3 d) {
  vec3 q = d * 85.0, id = floor(q), f = fract(q) - 0.5;
  float h = hash(id + 11.0);
  float m = pow(hash(id + 5.0), 6.0);
  float s = step(0.95, h) * smoothstep(0.17 + m * 0.18, 0.0, length(f)) * (0.35 + m);
  float band = exp(-pow(dot(d, normalize(vec3(0.3, 0.85, 0.25))) * 3.2, 2.0));
  return vec3(0.014, 0.018, 0.032) + s * vec3(0.88, 0.93, 1.0) + band * fbm(d * 5.0) * vec3(0.045, 0.05, 0.085);
}
vec4 disk(vec3 p, vec3 v) {
  float r = length(p.xz);
  float a = -time * 0.02;
  vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.xz;
  float n = fbm(vec3(q / r * 2.6, r * 2.3)) * 0.65 + fbm(vec3(q * 0.9, time * 0.008)) * 0.55;
  float edge = smoothstep(2.6, 3.3, r) * smoothstep(9.5, 5.0, r);
  float heat = pow(3.0 / r, 1.5);
  vec3 dir = normalize(vec3(p.z, 0.0, -p.x));
  float dop = pow(1.0 / (1.0 + dot(dir, normalize(v)) * 0.48 / sqrt(r * 0.35)), 2.6);
  vec3 c = mix(vec3(0.95, 0.32, 0.08), vec3(1.0, 0.84, 0.62), clamp(heat * 1.25, 0.0, 1.0));
  float dens = edge * smoothstep(0.22, 0.95, n);
  return vec4(c * heat * dop * 2.1, clamp(dens * 1.05, 0.0, 0.95));
}
void main() {
  vec2 uv = (gl_FragCoord.xy - vec2(0.5, 0.61) * res) / res.y;
  float rl = -0.16;
  uv = mat2(cos(rl), sin(rl), -sin(rl), cos(rl)) * uv;
  float az = time * 0.0012;
  vec3 ro = 21.0 * vec3(sin(az) * cos(0.15), sin(0.15), cos(az) * cos(0.15));
  vec3 f = normalize(-ro), s = normalize(cross(f, vec3(0, 1, 0))), t = cross(s, f);
  vec3 p = ro, v = normalize(f * 1.12 + s * uv.x + t * uv.y);
  vec3 hh = cross(p, v);
  float h2 = dot(hh, hh);
  vec3 col = vec3(0.0);
  float trans = 1.0;
  bool dead = false;
  for (int i = 0; i < 130; i++) {
    float r = length(p);
    float dt = clamp((r - 0.9) * 0.13, 0.035, 1.6);
    v += -1.5 * h2 * p / pow(r, 5.0) * dt;
    vec3 np = p + v * dt;
    if (p.y * np.y < 0.0) {
      vec3 hit = mix(p, np, p.y / (p.y - np.y));
      float rr = length(hit.xz);
      if (rr > 2.6 && rr < 9.5) {
        vec4 dk = disk(hit, v);
        col += trans * dk.rgb * dk.a;
        trans *= 1.0 - dk.a;
      }
    }
    p = np;
    if (dot(p, p) < 1.0) { dead = true; break; }
    if (trans < 0.03 || (dot(p, p) > 480.0 && dot(p, v) > 0.0)) break;
  }
  if (!dead) col += trans * sky(normalize(v));
  col = 1.0 - exp(-col * 1.25);
  col += (hash(vec3(gl_FragCoord.xy, 1.0)) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}`;

export default (host) => {
  // 計算が重いので等倍で描いて拡大する
  const v = canvasGL(host, 1);
  const { u, draw } = fullscreen(v.gl, FRAG);
  v.gl.uniform2f(u("res"), v.canvas.width, v.canvas.height);
  const t0 = Date.now();
  const stop = loop(FPS, () => {
    v.gl.uniform1f(u("time"), 40 + (Date.now() - t0) / 1000);
    draw();
  });
  return () => {
    stop();
    v.dispose();
  };
};
