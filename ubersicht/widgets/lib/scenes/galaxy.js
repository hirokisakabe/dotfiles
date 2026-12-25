// 銀河系: 4 本の渦状腕と中心の棒を持つ円盤を斜めから見る。太陽系の位置に印を付ける

import { TAU, canvas2d, canvasGL, loop, program, rng } from "./util";

const TURN_MIN = 45; // 1 回転にかかる分数
const FPS = 15;
const TILT = 0.42;
const ROLL = -0.2;
const SUN_R = 0.55; // 銀河の半径に対する太陽系の位置

const VERT = `
attribute vec4 pos;   // x, y, z, 点の大きさ
attribute vec4 color;
uniform float rot; uniform float px; uniform vec2 center; uniform vec2 scale;
varying vec4 c;
void main() {
  float s = sin(rot), k = cos(rot);
  vec2 p = mat2(k, s, -s, k) * pos.xy;
  float persp = 1.0 / (1.0 + p.y * 0.16);
  vec2 q = vec2(p.x, p.y * ${TILT} + pos.z * 0.9) * persp;
  float rs = sin(${ROLL}), rk = cos(${ROLL});
  q = mat2(rk, -rs, rs, rk) * q;
  gl_Position = vec4(center + q * scale, 0.0, 1.0);
  gl_PointSize = max(1.0, pos.w * px * persp);
  c = color;
}`;
const FRAG = `
precision mediump float;
uniform float gain;
varying vec4 c;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = exp(-d * d * 3.5) - 0.03;
  if (a <= 0.0) discard;
  gl_FragColor = vec4(c.rgb * c.a * a * gain, 1.0);
}`;

const build = () => {
  const r = rng(7);
  const gauss = () => (r() + r() + r() + r() - 2) * 1.0;
  const pos = [];
  const col = [];
  const add = (x, y, z, size, rgb, a) => {
    pos.push(x, y, z, size);
    col.push(rgb[0], rgb[1], rgb[2], a);
  };
  const arm = (spread) => {
    const rad = 0.16 + Math.pow(r(), 0.85) * 0.86;
    const n = Math.floor(r() * 4);
    const wind = Math.log(rad / 0.16) / Math.tan(0.235);
    const th = n * (TAU / 4) - wind + (gauss() * spread) / (0.35 + rad);
    return [rad + gauss() * 0.025, th, n];
  };
  const polar = (rad, th) => [Math.cos(th) * rad, Math.sin(th) * rad];

  // 腕に沿った淡いガス
  for (let i = 0; i < 2600; i++) {
    const [rad, th] = arm(0.13);
    const [x, y] = polar(rad, th);
    const f = 1 - rad * 0.75;
    add(
      x,
      y,
      gauss() * 0.01,
      34 + r() * 60,
      [0.42, 0.56, 0.95],
      0.013 * f + 0.003,
    );
  }
  // 腕の星
  for (let i = 0; i < 46000; i++) {
    const [rad, th] = arm(0.2);
    const [x, y] = polar(rad, th);
    const warm = r() < 0.3;
    add(
      x,
      y,
      gauss() * 0.014,
      1 + r() * 1.1,
      warm ? [1, 0.83, 0.66] : [0.68, 0.81, 1],
      (0.12 + r() * 0.34) * (1.15 - rad * 0.8),
    );
  }
  // 腕の間を埋める古い星
  for (let i = 0; i < 16000; i++) {
    const rad = Math.min(1.1, -Math.log(1 - r()) * 0.3);
    const [x, y] = polar(rad, r() * TAU);
    add(x, y, gauss() * 0.02, 1 + r() * 0.6, [1, 0.86, 0.7], 0.12 + r() * 0.16);
  }
  // 星が生まれる赤い領域
  for (let i = 0; i < 260; i++) {
    const [rad, th] = arm(0.07);
    const [x, y] = polar(rad, th);
    add(x, y, 0, 4 + r() * 7, [1, 0.36, 0.5], 0.12 + r() * 0.12);
  }
  // 中心の膨らみと棒
  for (let i = 0; i < 15000; i++) {
    const bar = r() < 0.5;
    const s = bar ? 0.075 : 0.06;
    add(
      gauss() * s * (bar ? 2.1 : 1.2),
      gauss() * s,
      gauss() * s * 0.55,
      1 + r(),
      [1, 0.85, 0.62],
      0.12 + r() * 0.2,
    );
  }
  [
    [260, 0.16],
    [130, 0.28],
    [60, 0.4],
  ].forEach(([size, a]) => add(0, 0, 0, size, [1, 0.8, 0.52], a));
  return { pos, col, n: pos.length / 4 };
};

const buildSky = () => {
  const r = rng(99);
  const pos = [];
  const col = [];
  for (let i = 0; i < 1300; i++) {
    const m = Math.pow(r(), 8);
    pos.push(r() * 2 - 1, r() * 2 - 1, 0, 1 + m * 2.4);
    const t = r();
    col.push(1, 0.88 + t * 0.1, 0.8 + t * 0.2, 0.14 + r() * 0.3 + m * 0.5);
  }
  return { pos, col, n: 1300 };
};

export default (host) => {
  const v = canvasGL(host);
  const { gl, w, h } = v;
  const { p, u } = program(gl, VERT, FRAG);
  const upload = (m) => {
    const buf = (data) => {
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      return b;
    };
    return { n: m.n, pos: buf(m.pos), col: buf(m.col) };
  };
  const draw = (m) => {
    [
      ["pos", m.pos],
      ["color", m.col],
    ].forEach(([name, b]) => {
      const loc = gl.getAttribLocation(p, name);
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 0, 0);
    });
    gl.drawArrays(gl.POINTS, 0, m.n);
  };
  const galaxy = upload(build());
  const sky = upload(buildSky());
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  gl.clearColor(0.014, 0.018, 0.032, 1);
  gl.uniform1f(u("px"), v.scale * (w / 1920));

  const o = canvas2d(host);
  const R = w * 0.42;
  const cy = h * 0.39;
  const t0 = Date.now();
  const stop = loop(FPS, () => {
    const rot = 0.6 + ((Date.now() - t0) / (TURN_MIN * 60000)) * TAU;
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(u("rot"), 0);
    gl.uniform2f(u("center"), 0, 0);
    gl.uniform2f(u("scale"), 1.2, 2.6);
    gl.uniform1f(u("gain"), 1.7);
    draw(sky);
    gl.uniform1f(u("gain"), 2.6);
    gl.uniform1f(u("rot"), rot);
    gl.uniform2f(u("center"), 0, 1 - (cy / h) * 2);
    gl.uniform2f(u("scale"), (R / w) * 2, (R / h) * 2);
    draw(galaxy);

    // 太陽系の印（頂点シェーダと同じ変換）
    const a = rot + 2.05;
    const X = Math.cos(a) * SUN_R;
    const Y = Math.sin(a) * SUN_R;
    const persp = 1 / (1 + Y * 0.16);
    const qx = X * persp;
    const qy = Y * TILT * persp;
    const x = w / 2 + (qx * Math.cos(ROLL) + qy * Math.sin(ROLL)) * R;
    const y = cy - (-qx * Math.sin(ROLL) + qy * Math.cos(ROLL)) * R;
    const g = o.g;
    g.clearRect(0, 0, w, h);
    g.strokeStyle = "rgba(255,214,140,0.85)";
    g.lineWidth = 1;
    g.beginPath();
    g.arc(x, y, 5, 0, TAU);
    g.moveTo(x + 5, y - 5);
    g.lineTo(x + 20, y - 20);
    g.lineTo(x + 28, y - 20);
    g.stroke();
    g.fillStyle = "#ffe0a3";
    g.beginPath();
    g.arc(x, y, 1.6, 0, TAU);
    g.fill();
    g.font = '11px -apple-system, "Hiragino Sans", sans-serif';
    g.fillText("太陽系", x + 33, y - 16);
  });
  return () => {
    stop();
    v.dispose();
  };
};
