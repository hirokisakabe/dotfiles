// Übersicht の cockpit ウィジェット（../cockpit.jsx）用のデータ収集スクリプト。
// 結果を JSON で stdout に出す。ネットワーク系は ~/Library/Caches にキャッシュして叩きすぎを防ぐ。
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const HOME = os.homedir();
const GH = "/opt/homebrew/bin/gh";
const CACHE_DIR = path.join(HOME, "Library/Caches/uebersicht-dashboard");
fs.mkdirSync(CACHE_DIR, { recursive: true });

const sh = (cmd, args, timeout = 15000) =>
  execFileSync(cmd, args, {
    encoding: "utf8",
    timeout,
    stdio: ["ignore", "pipe", "ignore"],
  });

// ttl 秒以内ならキャッシュを返す。取得に失敗したら古いキャッシュを返す。
function cached(key, ttlSec, fn) {
  const file = path.join(CACHE_DIR, `${key}.json`);
  try {
    const st = fs.statSync(file);
    if ((Date.now() - st.mtimeMs) / 1000 < ttlSec)
      return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {}
  try {
    const value = fn();
    fs.writeFileSync(file, JSON.stringify(value));
    return value;
  } catch (e) {
    try {
      return JSON.parse(fs.readFileSync(file, "utf8"));
    } catch {
      return null;
    }
  }
}

// --- システム ---
function system() {
  const load = sh("/usr/sbin/sysctl", ["-n", "vm.loadavg"])
    .trim()
    .split(/\s+/)[1];
  const free = sh("/usr/bin/memory_pressure", []).match(
    /free percentage: (\d+)%/,
  );
  return {
    load,
    ncpu: os.cpus().length,
    mem: free ? 100 - Number(free[1]) : null,
  };
}

// --- GitHub ---
function readyIssues() {
  const res = JSON.parse(
    sh(GH, [
      "api",
      "-X",
      "GET",
      "search/issues",
      "-f",
      'q="Status: Ready" in:body is:issue is:open user:@me',
      "-f",
      "sort=updated",
      "-f",
      "per_page=100",
    ]),
  );
  const items = res.items
    .filter((i) => /^Status:\s*Ready\s*$/m.test(i.body || ""))
    .map((i) => ({
      repo: i.repository_url.split("/").pop(),
      number: i.number,
      title: i.title,
      url: i.html_url,
    }));
  const byRepo = {};
  for (const i of items) byRepo[i.repo] = (byRepo[i.repo] || 0) + 1;
  return { total: items.length, byRepo, top: items.slice(0, 5) };
}

// --- 天気 (wttr.in, 福井県福井市で固定。地名指定だと別の場所に解決されるので座標で指定) ---
function weather() {
  const j = JSON.parse(
    sh("/usr/bin/curl", [
      "-s",
      "-m",
      "10",
      "https://wttr.in/36.0641,136.2196?format=j1&lang=ja",
    ]),
  );
  const cur = j.current_condition[0];
  const today = j.weather[0];
  return {
    area: j.nearest_area?.[0]?.areaName?.[0]?.value ?? "",
    desc: cur.lang_ja?.[0]?.value ?? cur.weatherDesc?.[0]?.value ?? "",
    code: Number(cur.weatherCode),
    temp: cur.temp_C,
    max: today.maxtempC,
    min: today.mintempC,
    rain: Math.max(...today.hourly.map((h) => Number(h.chanceofrain))),
    sunrise: today.astronomy?.[0]?.sunrise, // "06:58 AM"
    sunset: today.astronomy?.[0]?.sunset,
  };
}

const curlJson = (url) =>
  JSON.parse(sh("/usr/bin/curl", ["-s", "-m", "15", "-f", url]));

// --- 最新の地震 (P2P地震情報 API, code 551 = 地震情報) ---
// maxScale: 10=1, 20=2, 30=3, 40=4, 45=5弱, 50=5強, 55=6弱, 60=6強, 70=7
const SCALE = {
  10: "1",
  20: "2",
  30: "3",
  40: "4",
  45: "5弱",
  46: "5弱以上",
  50: "5強",
  55: "6弱",
  60: "6強",
  70: "7",
};

function quakes() {
  return curlJson("https://api.p2pquake.net/v2/history?codes=551&limit=10")
    .filter((q) => q.earthquake?.hypocenter?.name) // 震度速報のみ（震源未確定）は除く
    .slice(0, 4)
    .map((q) => {
      const e = q.earthquake;
      const fukui = (q.points || []).find((p) => p.pref === "福井県");
      return {
        time: e.time, // "2026/12/12 21:24:00"
        place: e.hypocenter.name,
        mag: e.hypocenter.magnitude,
        depth: e.hypocenter.depth,
        scale: SCALE[e.maxScale] ?? "-",
        scaleRaw: e.maxScale,
        tsunami:
          e.domesticTsunami && !["None", "Unknown"].includes(e.domesticTsunami),
        fukuiScale: fukui ? (SCALE[fukui.scale] ?? null) : null,
      };
    });
}

// --- 福井上空の飛行機 (OpenSky Network, 匿名アクセス。福井市中心の半径 80km を囲む範囲) ---
const FUKUI = { lat: 36.0641, lon: 136.2196 };
const RANGE_KM = 80;
const FUKUI_BBOX = { lamin: 35.34, lomin: 135.32, lamax: 36.79, lomax: 137.12 };

// 福井市からの東西・南北の距離 (km, 東・北が正)
const offsetKm = (lat, lon) => ({
  x: (lon - FUKUI.lon) * 111.32 * Math.cos((FUKUI.lat * Math.PI) / 180),
  y: (lat - FUKUI.lat) * 110.57,
});

function flights() {
  const q = new URLSearchParams(FUKUI_BBOX).toString();
  const res = curlJson(`https://opensky-network.org/api/states/all?${q}`);
  const list = (res.states || [])
    .filter((s) => !s[8]) // 地上にいるものは除く
    .map((s) => ({
      callsign: (s[1] || "").trim() || s[0],
      country: s[2],
      altitude: s[13] ?? s[7], // geo_altitude → baro_altitude
      speed: s[9], // m/s
      heading: s[10],
      ...(s[6] != null && s[5] != null
        ? offsetKm(s[6], s[5])
        : { x: null, y: null }),
    }))
    .filter((p) => p.x != null && Math.hypot(p.x, p.y) <= RANGE_KM)
    .sort((a, b) => (b.altitude ?? 0) - (a.altitude ?? 0));
  return { count: list.length, rangeKm: RANGE_KM, all: list };
}

// --- Claude Code の使用量 (~/.claude/projects の transcript を集計) ---
const BLOCK_MS = 5 * 60 * 60 * 1000;

function claudeUsage() {
  const root = path.join(HOME, ".claude/projects");
  const since = Date.now() - 24 * 60 * 60 * 1000;
  const entries = [];
  const seen = new Set();

  for (const dir of fs.readdirSync(root)) {
    const d = path.join(root, dir);
    let files;
    try {
      files = fs.readdirSync(d).filter((f) => f.endsWith(".jsonl"));
    } catch {
      continue;
    }
    for (const f of files) {
      const p = path.join(d, f);
      if (fs.statSync(p).mtimeMs < since) continue;
      for (const line of fs.readFileSync(p, "utf8").split("\n")) {
        if (!line.includes('"usage"')) continue;
        let e;
        try {
          e = JSON.parse(line);
        } catch {
          continue;
        }
        const u = e.message?.usage;
        if (!u || !e.timestamp) continue;
        const key = `${e.message.id}:${e.requestId}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const ts = Date.parse(e.timestamp);
        if (ts < since) continue;
        entries.push({
          ts,
          session: e.sessionId,
          tokens:
            (u.input_tokens || 0) +
            (u.output_tokens || 0) +
            (u.cache_creation_input_tokens || 0),
          cacheRead: u.cache_read_input_tokens || 0,
          output: u.output_tokens || 0,
        });
      }
    }
  }
  entries.sort((a, b) => a.ts - b.ts);

  // 今日の集計
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const today = entries.filter((e) => e.ts >= startOfDay.getTime());
  const sum = (xs, k) => xs.reduce((s, e) => s + e[k], 0);

  // 5 時間ブロック (ccusage と同じ考え方: 最初のメッセージの時刻を時単位で切り捨てて開始)
  let block = null;
  for (const e of entries) {
    if (
      !block ||
      e.ts >= block.start + BLOCK_MS ||
      e.ts - block.last >= BLOCK_MS
    ) {
      const start = new Date(e.ts);
      start.setMinutes(0, 0, 0);
      block = { start: start.getTime(), last: e.ts, tokens: 0, output: 0 };
    }
    block.last = e.ts;
    block.tokens += e.tokens;
    block.output += e.output;
  }
  const now = Date.now();
  const activeBlock = block && now < block.start + BLOCK_MS ? block : null;

  return {
    today: {
      tokens: sum(today, "tokens"),
      cacheRead: sum(today, "cacheRead"),
      output: sum(today, "output"),
      sessions: new Set(today.map((e) => e.session)).size,
      messages: today.length,
    },
    block: activeBlock && {
      start: activeBlock.start,
      end: activeBlock.start + BLOCK_MS,
      tokens: activeBlock.tokens,
      output: activeBlock.output,
    },
  };
}

// --- 動いている Claude Code セッション ---
function agents() {
  const ps = sh("/bin/ps", ["-axo", "pid=,etime=,comm="]);
  const list = [];
  for (const line of ps.split("\n")) {
    const m = line.trim().match(/^(\d+)\s+(\S+)\s+(.+)$/);
    if (!m || path.basename(m[3]) !== "claude") continue;
    const [, pid, etime] = m;
    let cwd = "";
    try {
      cwd =
        sh("/usr/sbin/lsof", ["-a", "-p", pid, "-d", "cwd", "-Fn"])
          .split("\n")
          .find((l) => l.startsWith("n"))
          ?.slice(1) ?? "";
    } catch {}
    // 最後に transcript が更新された時刻 = 最後に動いた時刻とみなす
    let lastActive = null;
    try {
      const dir = path.join(
        HOME,
        ".claude/projects",
        cwd.replace(/[^a-zA-Z0-9]/g, "-"),
      );
      for (const f of fs.readdirSync(dir)) {
        if (!f.endsWith(".jsonl")) continue;
        const t = fs.statSync(path.join(dir, f)).mtimeMs;
        if (!lastActive || t > lastActive) lastActive = t;
      }
    } catch {}
    const wt = cwd.match(/\/\.claude\/worktrees\/([^/]+)/);
    list.push({
      pid: Number(pid),
      etime,
      name: wt
        ? `${cwd.split("/.claude/worktrees/")[0].split("/").pop()} (${wt[1]})`
        : path.basename(cwd) || "?",
      lastActive,
    });
  }
  return list;
}

const safe = (fn) => {
  try {
    return fn();
  } catch {
    return null;
  }
};

console.log(
  JSON.stringify({
    now: Date.now(),
    system: safe(system),
    ready: cached("ready", 300, readyIssues),
    weather: cached("weather", 1800, weather),
    quakes: cached("quakes", 120, quakes),
    flights: cached("flights", 300, flights), // 匿名は 1 日 400 クレジットまで。5 分ごとなら 288 回

    claude: safe(claudeUsage),
    agents: safe(agents),
  }),
);
