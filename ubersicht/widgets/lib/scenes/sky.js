// 今夜の福井の空: 南を向いて見上げた、今この時刻の星空。昼間でも星を描く

import { LINES, STARS } from "../assets/sky-data";
import {
  RAD,
  TAU,
  astro,
  canvas2d,
  eclipticToEquatorial,
  loop,
  rng,
} from "./util";

const LAT = 36.0641 * RAD;
const LON = 136.2196 * RAD;
const VIEW_ALT = 37 * RAD; // 視線の高さ
const HALF_FOV = 64 * RAD; // 画面の左右の端までの角度

const NAMES = {
  And: "アンドロメダ",
  Aql: "わし",
  Aqr: "みずがめ",
  Ari: "おひつじ",
  Aur: "ぎょしゃ",
  Boo: "うしかい",
  CMa: "おおいぬ",
  CMi: "こいぬ",
  Cap: "やぎ",
  Cet: "くじら",
  Cnc: "かに",
  Col: "はと",
  CrB: "かんむり",
  Crv: "からす",
  Cyg: "はくちょう",
  Eri: "エリダヌス",
  Gem: "ふたご",
  Her: "ヘルクレス",
  Hya: "うみへび",
  Leo: "しし",
  Lep: "うさぎ",
  Lib: "てんびん",
  Lyr: "こと",
  Mon: "いっかくじゅう",
  Oph: "へびつかい",
  Ori: "オリオン",
  Peg: "ペガスス",
  Per: "ペルセウス",
  Psc: "うお",
  PsA: "みなみのうお",
  Pup: "とも",
  Sco: "さそり",
  Sgr: "いて",
  Tau: "おうし",
  Tri: "さんかく",
  Vir: "おとめ",
};

const starColor = (bv) =>
  bv < 0
    ? "#b9d0ff"
    : bv < 0.4
      ? "#e2ebff"
      : bv < 0.8
        ? "#fff8ec"
        : bv < 1.3
          ? "#ffe2b8"
          : "#ffc795";

export default (host) => {
  const { g, w, h } = canvas2d(host);
  const scale = w / 2 / (2 * Math.tan(HALF_FOV / 2));
  const cy = h * 0.37;

  // 高度・方位（南が 0、西が正）→ 画面（ステレオ投影）
  const toScreen = (alt, az) => {
    const c =
      1 +
      Math.sin(VIEW_ALT) * Math.sin(alt) +
      Math.cos(VIEW_ALT) * Math.cos(alt) * Math.cos(az);
    if (c < 0.35) return null;
    const k = (2 * scale) / c;
    return {
      x: w / 2 + k * Math.cos(alt) * Math.sin(az),
      y:
        cy -
        k *
          (Math.cos(VIEW_ALT) * Math.sin(alt) -
            Math.sin(VIEW_ALT) * Math.cos(alt) * Math.cos(az)),
      alt,
    };
  };
  const hills = (() => {
    const r = rng(5);
    const f = [0, 1, 2, 3, 4].map(() => [3 + r() * 26, r() * TAU]);
    return (az) =>
      (2.4 +
        f.reduce(
          (s, [q, o], i) => s + (Math.sin(az * q + o) * 1.5) / (i + 1.4),
          0,
        )) *
      RAD;
  })();

  const frame = () => {
    const { d, sunLon, gmst } = astro(Date.now());
    const lst = gmst + LON;
    const project = (ra, dec) => {
      const H = lst - ra;
      const alt = Math.asin(
        Math.sin(LAT) * Math.sin(dec) +
          Math.cos(LAT) * Math.cos(dec) * Math.cos(H),
      );
      const az = Math.atan2(
        Math.sin(H),
        Math.cos(H) * Math.sin(LAT) - Math.tan(dec) * Math.cos(LAT),
      );
      return toScreen(alt, az);
    };

    const bg = g.createLinearGradient(0, 0, 0, h * 0.85);
    bg.addColorStop(0, "#04060d");
    bg.addColorStop(0.65, "#091224");
    bg.addColorStop(1, "#16243a");
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);

    // 天の川: 銀河面に沿って淡い光を置く
    const r = rng(31);
    g.globalCompositeOperation = "lighter";
    for (let i = 0; i < 420; i++) {
      const l = r() * TAU;
      const b = (r() + r() + r() - 1.5) * 13 * RAD;
      const sinD =
        Math.sin(b) * Math.sin(27.13 * RAD) +
        Math.cos(b) * Math.cos(27.13 * RAD) * Math.cos(122.93 * RAD - l);
      const dec = Math.asin(sinD);
      const ra =
        192.86 * RAD +
        Math.atan2(
          Math.cos(b) * Math.sin(122.93 * RAD - l),
          Math.sin(b) * Math.cos(27.13 * RAD) -
            Math.cos(b) * Math.sin(27.13 * RAD) * Math.cos(122.93 * RAD - l),
        );
      const s = project(ra, dec);
      const size = (60 + r() * 110) * (w / 1920);
      const a = 0.016 + 0.02 * Math.pow(Math.cos(l / 2), 2);
      if (!s) continue;
      const m = g.createRadialGradient(s.x, s.y, 0, s.x, s.y, size);
      m.addColorStop(0, `rgba(150,170,215,${a})`);
      m.addColorStop(1, "rgba(150,170,215,0)");
      g.fillStyle = m;
      g.fillRect(s.x - size, s.y - size, size * 2, size * 2);
    }
    g.globalCompositeOperation = "source-over";

    g.font = '11px "Hiragino Sans", sans-serif';
    g.textAlign = "center";
    LINES.forEach(([id, segs]) => {
      let sx = 0,
        sy = 0,
        n = 0;
      g.strokeStyle = "rgba(150,185,235,0.20)";
      g.lineWidth = 1;
      segs.forEach((seg) => {
        g.beginPath();
        let prev = null;
        seg.forEach(([ra, dec]) => {
          const s = project(ra * RAD, dec * RAD);
          if (s && prev) g.lineTo(s.x, s.y);
          else if (s) g.moveTo(s.x, s.y);
          prev = s;
          if (s && s.alt > 0) {
            sx += s.x;
            sy += s.y;
            n++;
          }
        });
        g.stroke();
      });
      if (NAMES[id] && n > 2) {
        g.fillStyle = "rgba(170,198,236,0.42)";
        g.fillText(NAMES[id], sx / n, sy / n + 16);
      }
    });

    STARS.forEach(([ra, dec, mag, bv]) => {
      const s = project(ra * RAD, dec * RAD);
      if (!s || s.alt < 0 || s.x < -9 || s.x > w + 9 || s.y < -9) return;
      const b = Math.max(0, 5.8 - mag);
      const size = (0.55 + Math.pow(b, 1.35) * 0.26) * (w / 1920);
      g.fillStyle = starColor(bv);
      if (mag < 1.6) {
        g.globalAlpha = 0.13;
        g.beginPath();
        g.arc(s.x, s.y, size * 3.2, 0, TAU);
        g.fill();
      }
      g.globalAlpha =
        Math.min(1, 0.42 + b * 0.2) * Math.min(1, 0.35 + s.alt * 4);
      g.beginPath();
      g.arc(s.x, s.y, size, 0, TAU);
      g.fill();
    });
    g.globalAlpha = 1;

    // 月: 位置と満ち欠け（低精度の近似式）
    const M = (134.963 + 13.064993 * d) * RAD;
    const F = (93.272 + 13.22935 * d) * RAD;
    const mLon = (218.316 + 13.176396 * d + 6.289 * Math.sin(M)) * RAD;
    const mLat = 5.128 * Math.sin(F) * RAD;
    const moon = eclipticToEquatorial(mLon, mLat);
    const m = project(moon.ra, moon.dec);
    if (m && m.alt > 0) {
      const phase = mLon - sunLon; // 0 = 新月, π = 満月
      const toward = eclipticToEquatorial(mLon - Math.sin(phase) * 0.02, mLat);
      const t = project(toward.ra, toward.dec) || m;
      const R = 15 * (w / 1920);
      const halo = g.createRadialGradient(m.x, m.y, R, m.x, m.y, R * 9);
      const lit = (1 - Math.cos(phase)) / 2;
      halo.addColorStop(0, `rgba(225,232,250,${0.22 * lit})`);
      halo.addColorStop(1, "rgba(225,232,250,0)");
      g.fillStyle = halo;
      g.fillRect(m.x - R * 9, m.y - R * 9, R * 18, R * 18);
      g.save();
      g.translate(m.x, m.y);
      g.rotate(Math.atan2(t.y - m.y, t.x - m.x));
      g.fillStyle = "#1b2130";
      g.beginPath();
      g.arc(0, 0, R, 0, TAU);
      g.fill();
      g.fillStyle = "#f3f0e4";
      g.beginPath();
      g.arc(0, 0, R, -Math.PI / 2, Math.PI / 2);
      g.ellipse(
        0,
        0,
        R * Math.abs(Math.cos(phase)),
        R,
        0,
        Math.PI / 2,
        -Math.PI / 2,
        Math.cos(phase) > 0,
      );
      g.fill();
      g.restore();
    }

    // 地平線の山なみと方角
    g.fillStyle = "#03050a";
    g.beginPath();
    g.moveTo(-10, h);
    for (let a = -100; a <= 100; a += 0.5) {
      const s = toScreen(hills(a * RAD), a * RAD);
      if (s) g.lineTo(s.x, s.y);
    }
    g.lineTo(w + 10, h);
    g.fill();
    g.fillStyle = "rgba(170,198,236,0.55)";
    [
      ["南東", -45],
      ["南", 0],
      ["南西", 45],
    ].forEach(([name, a]) => {
      const s = toScreen(-1.5 * RAD, a * RAD);
      g.fillText(name, s.x, s.y);
    });
  };
  return loop(0.5, frame);
};
