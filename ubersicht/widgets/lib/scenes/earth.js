// 地球と ISS: 昼夜の境目は現在時刻から計算し、ISS は API の実際の位置を使う

import {
  RAD,
  TAU,
  astro,
  canvas2d,
  canvasGL,
  eclipticToEquatorial,
  fullscreen,
  loop,
} from "./util";

const TURN_MIN = 40; // 視点が地球を 1 周する分数
const FPS = 15;
const CAM_LAT = 24 * RAD;
const CAM_LON = 137 * RAD; // 最初は日本が正面
const ISS_ALT = 1.066;
const ISS_PERIOD_MS = 92.9 * 60000;

const FRAG = `
precision highp float;
uniform vec2 center; uniform float R; uniform vec3 E, N, C, sun;
uniform sampler2D day, night;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 stars(vec2 f) {
  vec2 id = floor(f / 26.0), q = fract(f / 26.0);
  float h = hash(id);
  if (h < 0.86) return vec3(0.0);
  vec2 c = 0.2 + 0.6 * vec2(hash(id + 7.0), hash(id + 13.0));
  float m = pow(hash(id + 3.0), 5.0);
  return mix(vec3(0.8, 0.88, 1.0), vec3(1.0, 0.9, 0.78), hash(id + 21.0)) * (0.22 + m) * smoothstep(1.3 + m * 1.6, 0.0, length(q - c) * 26.0);
}
void main() {
  vec2 p = (gl_FragCoord.xy - center) / R;
  float d = length(p);
  vec3 col = vec3(0.014, 0.018, 0.032);
  vec3 rimN = normalize(p.x * E + p.y * N + 0.001 * C);
  float rimDay = smoothstep(-0.25, 0.5, dot(rimN, sun));
  float aa = 1.5 / R;
  if (d > 1.0 - aa) {
    col += stars(gl_FragCoord.xy);
    col += vec3(0.22, 0.5, 1.0) * exp(-(d - 1.0) * 26.0) * (0.06 + 0.62 * rimDay);
    col += vec3(0.1, 0.25, 0.6) * exp(-(d - 1.0) * 7.0) * 0.10 * (0.3 + rimDay);
  }
  if (d < 1.0) {
    float z = sqrt(1.0 - d * d);
    vec3 n = p.x * E + p.y * N + z * C;
    vec2 uv = vec2(atan(n.y, n.x) / 6.2831853 + 0.5, asin(clamp(n.z, -1.0, 1.0)) / 3.14159265 + 0.5);
    vec3 t = texture2D(day, uv).rgb;
    float s = dot(n, sun);
    float lit = smoothstep(-0.1, 0.22, s);
    vec3 dayC = pow(t, vec3(1.05)) * (0.18 + 1.05 * max(s, 0.0)) * 1.12;
    float ocean = smoothstep(0.02, 0.14, t.b - t.r) * (1.0 - smoothstep(0.35, 0.6, t.r));
    vec3 hv = normalize(sun + C);
    dayC += vec3(1.0, 0.86, 0.66) * pow(max(dot(n, hv), 0.0), 60.0) * 0.34 * ocean;
    vec3 l = texture2D(night, uv).rgb;
    float lum = max(0.0, l.r - 0.12);
    vec3 nightC = t * vec3(0.13, 0.17, 0.27) + vec3(0.004, 0.008, 0.018) + vec3(1.0, 0.74, 0.42) * pow(lum, 0.85) * 2.4;
    vec3 g = mix(nightC, dayC, lit);
    g += vec3(0.75, 0.3, 0.12) * 0.12 * exp(-pow((s - 0.02) / 0.07, 2.0));
    float fres = pow(1.0 - z, 2.6);
    g += vec3(0.25, 0.52, 1.0) * fres * (0.05 + 0.75 * smoothstep(-0.15, 0.4, s));
    col = mix(g, col, smoothstep(1.0 - aa, 1.0, d));
  }
  col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}`;

const dir = (lat, lon) => [
  Math.cos(lat) * Math.cos(lon),
  Math.cos(lat) * Math.sin(lon),
  Math.sin(lat),
];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const norm = (a) => {
  const l = Math.sqrt(dot(a, a)) || 1;
  return a.map((x) => x / l);
};
// p を軸 n（p と直交）のまわりに回す
const turn = (p, n, a) => {
  const q = cross(n, p);
  return p.map((x, i) => x * Math.cos(a) + q[i] * Math.sin(a));
};

const texture = (gl, unit, src, onload) => {
  const tex = gl.createTexture();
  const img = new Image();
  img.onload = () => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    onload();
  };
  img.src = src;
};

export default (host, shared) => {
  const v = canvasGL(host);
  const { gl, w, h, scale } = v;
  const { u, draw } = fullscreen(gl, FRAG);
  const o = canvas2d(host);
  const R = h * 0.335;
  const cx = w / 2;
  const cy = h * 0.385;
  gl.uniform1i(u("day"), 0);
  gl.uniform1i(u("night"), 1);
  gl.uniform2f(u("center"), cx * scale, (h - cy) * scale);
  gl.uniform1f(u("R"), R * scale);
  let ready = 0;
  texture(gl, 0, "/lib/assets/earth-day.jpg", () => ready++);
  texture(gl, 1, "/lib/assets/earth-night.jpg", () => ready++);

  const t0 = Date.now();
  let last = null;
  let axis = null; // ISS の軌道面の法線（2 回分の位置から求める）
  const stop = loop(FPS, () => {
    const now = Date.now();
    const lon = CAM_LON - ((now - t0) / (TURN_MIN * 60000)) * TAU;
    const C = dir(CAM_LAT, lon);
    const E = [-Math.sin(lon), Math.cos(lon), 0];
    const N = cross(C, E);
    if (ready === 2) {
      const { sunLon, gmst } = astro(now);
      const { ra, dec } = eclipticToEquatorial(sunLon, 0);
      [
        ["E", E],
        ["N", N],
        ["C", C],
        ["sun", dir(dec, ra - gmst)],
      ].forEach(([k, a]) => gl.uniform3f(u(k), a[0], a[1], a[2]));
      draw();
    }

    const g = o.g;
    g.clearRect(0, 0, w, h);
    const iss = shared.iss;
    if (!iss) return;
    const at = dir(iss.lat * RAD, iss.lon * RAD);
    if (last && iss.time - last.time > 5) axis = norm(cross(last.at, at));
    if (!last || iss.time !== last.time) last = { at, time: iss.time };

    const project = (p) => ({
      x: cx + dot(p, E) * R * ISS_ALT,
      y: cy - dot(p, N) * R * ISS_ALT,
      hidden: dot(p, C) < 0 && Math.hypot(dot(p, E), dot(p, N)) * ISS_ALT < 1,
    });
    const phase = ((now - iss.time * 1000) / ISS_PERIOD_MS) * TAU;
    const here = axis ? turn(at, axis, phase) : at;
    if (axis) {
      const n = 180;
      for (let i = 0; i < n; i++) {
        const a = project(turn(here, axis, (-i / n) * TAU));
        const b = project(turn(here, axis, (-(i + 1) / n) * TAU));
        if (a.hidden || b.hidden) continue;
        g.strokeStyle = `rgba(255,214,140,${0.08 + 0.6 * Math.pow(1 - i / n, 3)})`;
        g.lineWidth = 1.2;
        g.beginPath();
        g.moveTo(a.x, a.y);
        g.lineTo(b.x, b.y);
        g.stroke();
      }
    }
    const s = project(here);
    if (!s.hidden) {
      const glow = g.createRadialGradient(s.x, s.y, 0, s.x, s.y, 14);
      glow.addColorStop(0, "rgba(255,236,190,0.9)");
      glow.addColorStop(0.2, "rgba(255,214,140,0.45)");
      glow.addColorStop(1, "rgba(255,214,140,0)");
      g.fillStyle = glow;
      g.fillRect(s.x - 14, s.y - 14, 28, 28);
    }
    g.font = '11px -apple-system, "Hiragino Sans", sans-serif';
    g.fillStyle = s.hidden ? "rgba(255,224,163,0.5)" : "#ffe0a3";
    if (s.hidden) g.fillText("ISS は地球の裏側", cx + R + 24, cy);
    else g.fillText("ISS", s.x + 12, s.y - 8);
  });
  return () => {
    stop();
    v.dispose();
  };
};
