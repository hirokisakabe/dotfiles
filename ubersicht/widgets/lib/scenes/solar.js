// 太陽系
// 惑星は現在の平均黄経から始まり、地球が 1 周 EARTH_YEAR_MIN 分の速さでゆっくり公転する。
// 公転周期の比は実際どおり。軌道半径と惑星の大きさは見栄え優先で圧縮している。
// 負荷を抑えるため、星空と軌道は最初に 1 回だけ描き、動くものだけ FPS で描き直す。

import { TAU, canvas2d, loop, rng } from "./util";

const EARTH_YEAR_MIN = 20;
const FPS = 15;
const TILT = 0.3; // 軌道面を見下ろす角度（0 = 真横、1 = 真上）
const ROLL = (-7 * Math.PI) / 180;

// a: 軌道半径（幅 1920 基準の px）, r: 半径, L: J2000 の平均黄経, T: 公転周期（日）
const PLANETS = [
  {
    name: "mercury",
    a: 105,
    r: 4,
    L: 252.25,
    T: 87.97,
    c: ["#b9aea3", "#7d746c"],
  },
  {
    name: "venus",
    a: 160,
    r: 7,
    L: 181.98,
    T: 224.7,
    c: ["#f0dcae", "#c9a766"],
  },
  {
    name: "earth",
    a: 228,
    r: 8,
    L: 100.46,
    T: 365.26,
    c: ["#7fb4e6", "#2c5f9e"],
  },
  {
    name: "mars",
    a: 296,
    r: 6,
    L: 355.45,
    T: 686.98,
    c: ["#e08a5c", "#a4502e"],
  },
  {
    name: "jupiter",
    a: 436,
    r: 26,
    L: 34.4,
    T: 4332.6,
    c: ["#e6cfae", "#b98e66"],
  },
  {
    name: "saturn",
    a: 596,
    r: 20,
    L: 49.94,
    T: 10759,
    c: ["#ecd9a8", "#bfa36c"],
  },
  {
    name: "uranus",
    a: 742,
    r: 13,
    L: 313.23,
    T: 30687,
    c: ["#bfe6ea", "#7fb9c4"],
  },
  {
    name: "neptune",
    a: 880,
    r: 12,
    L: 304.88,
    T: 60190,
    c: ["#7ea2f0", "#3c5fc0"],
  },
];

const DAY_MS = 86400000;
const J2000 = Date.UTC(2000, 0, 1, 12);

const place = ({ k, cx, cy }, a, th) => {
  const x = Math.cos(th) * a * k;
  const y = -Math.sin(th) * a * k * TILT;
  return {
    x: cx + x * Math.cos(ROLL) - y * Math.sin(ROLL),
    y: cy + x * Math.sin(ROLL) + y * Math.cos(ROLL),
    depth: -Math.sin(th), // 手前が正
  };
};

const drawBackdrop = (v) => {
  const { g, w, h, k, cx, cy } = v;
  const rand = rng(42);
  g.fillStyle = "#05070c";
  g.fillRect(0, 0, w, h);

  // 天の川: 斜めの帯に淡い光を重ねる
  g.save();
  g.translate(w / 2, h / 2);
  g.rotate(-0.5);
  for (let i = 0; i < 90; i++) {
    const x = (rand() - 0.5) * w * 1.5;
    const y = (rand() + rand() + rand() - 1.5) * h * 0.28;
    const r = (90 + rand() * 210) * k;
    const s = g.createRadialGradient(x, y, 0, x, y, r);
    s.addColorStop(
      0,
      rand() < 0.35 ? "rgba(150,120,150,0.022)" : "rgba(120,145,190,0.024)",
    );
    s.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = s;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  g.restore();

  for (let i = 0; i < 1500; i++) {
    const m = Math.pow(rand(), 7);
    g.globalAlpha = 0.16 + rand() * 0.34 + m * 0.5;
    g.fillStyle = ["#ffffff", "#cfe0ff", "#ffe9cf"][Math.floor(rand() * 3)];
    g.beginPath();
    g.arc(rand() * w, rand() * h, (0.35 + m * 1.2) * k, 0, TAU);
    g.fill();
  }
  g.globalAlpha = 1;

  const glow = g.createRadialGradient(cx, cy, 0, cx, cy, 520 * k);
  glow.addColorStop(0, "rgba(255,196,110,0.20)");
  glow.addColorStop(0.35, "rgba(255,160,80,0.05)");
  glow.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = glow;
  g.fillRect(0, 0, w, h);

  g.strokeStyle = "rgba(190,210,235,0.13)";
  g.lineWidth = 1;
  PLANETS.forEach((p) => {
    g.beginPath();
    g.ellipse(cx, cy, p.a * k, p.a * k * TILT, ROLL, 0, TAU);
    g.stroke();
  });
};

const drawSun = ({ g, k, cx, cy }) => {
  const r = 34 * k;
  const halo = g.createRadialGradient(cx, cy, r * 0.8, cx, cy, r * 3.2);
  halo.addColorStop(0, "rgba(255,205,120,0.55)");
  halo.addColorStop(0.3, "rgba(255,165,80,0.16)");
  halo.addColorStop(1, "rgba(255,140,60,0)");
  g.fillStyle = halo;
  g.beginPath();
  g.arc(cx, cy, r * 3.2, 0, TAU);
  g.fill();
  const body = g.createRadialGradient(cx, cy, 0, cx, cy, r);
  body.addColorStop(0, "#fffdf2");
  body.addColorStop(0.65, "#ffe3a0");
  body.addColorStop(1, "#ffb655");
  g.fillStyle = body;
  g.beginPath();
  g.arc(cx, cy, r, 0, TAU);
  g.fill();
};

const ring = (g, r, front) => {
  g.save();
  g.rotate(-0.35);
  [
    [1.45, 0.16, 0.35],
    [1.75, 0.3, 0.6],
    [2.12, 0.18, 0.42],
  ].forEach(([m, lw, alpha]) => {
    g.strokeStyle = `rgba(226,205,160,${alpha})`;
    g.lineWidth = r * lw;
    g.beginPath();
    g.ellipse(
      0,
      0,
      r * m,
      r * m * 0.32,
      0,
      front ? 0 : Math.PI,
      front ? Math.PI : TAU,
    );
    g.stroke();
  });
  g.restore();
};

const drawPlanet = (v, p, pos, days) => {
  const { g, k, cx, cy } = v;
  const r = p.r * k * (1 + pos.depth * 0.22);
  const sun = Math.atan2((cy - pos.y) / TILT, cx - pos.x);
  g.save();
  g.translate(pos.x, pos.y);
  if (p.name === "saturn") ring(g, r, false);

  g.save();
  g.beginPath();
  g.arc(0, 0, r, 0, TAU);
  g.clip();
  g.fillStyle = p.c[0];
  g.fillRect(-r, -r, r * 2, r * 2);
  if (p.name === "jupiter" || p.name === "saturn") {
    g.rotate(p.name === "saturn" ? -0.35 : -0.05);
    g.globalAlpha = p.name === "jupiter" ? 0.55 : 0.28;
    g.fillStyle = p.c[1];
    [-0.72, -0.34, 0.12, 0.52].forEach((y, i) =>
      g.fillRect(-r, y * r, r * 2, r * (i % 2 ? 0.2 : 0.13)),
    );
    g.globalAlpha = 1;
  }
  // 太陽と反対側を夜にする
  const lx = Math.cos(sun) * r * 0.75;
  const ly = Math.sin(sun) * r * 0.75;
  const night = g.createRadialGradient(lx, ly, r * 0.2, lx, ly, r * 1.75);
  night.addColorStop(0, "rgba(0,0,0,0)");
  night.addColorStop(0.45, "rgba(2,4,10,0.22)");
  night.addColorStop(0.8, "rgba(2,4,10,0.86)");
  night.addColorStop(1, "rgba(2,4,10,0.94)");
  g.fillStyle = night;
  g.fillRect(-r * 2, -r * 2, r * 4, r * 4);
  g.restore();

  if (p.name === "saturn") ring(g, r, true);
  if (p.name === "earth") {
    const m = (days / 27.32) * TAU * 0.25; // 月は速すぎるので 1/4 に落とす
    g.fillStyle = "#c9ccd2";
    g.beginPath();
    g.arc(Math.cos(m) * 17 * k, -Math.sin(m) * 17 * k * TILT, 1.7 * k, 0, TAU);
    g.fill();
  }
  g.restore();
};

export default (host) => {
  const view = () => {
    const v = canvas2d(host);
    return { ...v, k: v.w / 1920, cx: v.w * 0.5, cy: v.h * 0.4 };
  };
  drawBackdrop(view());
  const v = view();
  const t0 = Date.now();
  const start = (t0 - J2000) / DAY_MS;
  const daysPerMs = 365.26 / (EARTH_YEAR_MIN * 60000);
  return loop(FPS, () => {
    const days = start + (Date.now() - t0) * daysPerMs;
    v.g.clearRect(0, 0, v.w, v.h);
    const items = PLANETS.map((p) => ({
      p,
      pos: place(v, p.a, ((p.L / 360 + days / p.T) % 1) * TAU),
    })).sort((a, b) => a.pos.depth - b.pos.depth);
    const draw = (i) => drawPlanet(v, i.p, i.pos, days);
    items.filter((i) => i.pos.depth < 0).forEach(draw);
    drawSun(v);
    items.filter((i) => i.pos.depth >= 0).forEach(draw);
  });
};
