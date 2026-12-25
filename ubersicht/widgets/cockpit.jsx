// 横長コックピット版ダッシュボード
// 日産ノートの一体型ディスプレイ風: 横長 1 枚 / 円弧メーター / レーダー / 細い数字
// 配色: 宇宙の映像に重ねる濃い半透明ガラス。白〜青灰＋琥珀。赤は警報（震度 5 弱以上・津波・高負荷）だけに使う
// データ収集は lib/dashboard-data.mjs（ネットワーク系はキャッシュ付き）
import { run } from "uebersicht";

const SCRIPT =
  "$HOME/Library/Application Support/Übersicht/widgets/lib/dashboard-data.mjs";

export const refreshFrequency = 60 * 1000;

export const command = `PATH=/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin "$HOME/.local/share/mise/shims/node" "${SCRIPT}"`;

const C = {
  ink: "#e9eef3",
  muted: "rgba(214, 224, 234, 0.62)",
  faint: "rgba(214, 224, 234, 0.16)",
  green: "#c3d0dc",
  greenMid: "rgba(214, 224, 234, 0.45)",
  greenSoft: "rgba(214, 224, 234, 0.12)",
  gold: "#e3b565",
  sky: "#9cc3e6",
  red: "#e0644c",
  dark: "#10151b",
};

export const className = `
  z-index: 1;

  /* SVG の <animate> は毎秒 60 回描き直されて重いので、合成だけで動く CSS アニメーションにする */
  .beat, .sweep, .ripple { will-change: transform, opacity; animation-play-state: var(--ck-play, running) !important; }
  .beat { animation: beat 2.4s ease-in-out infinite; }
  .sweep { position: absolute; left: 0; top: 0; animation: sweep 8s linear infinite; }
  .ripple { position: absolute; width: 20px; height: 20px; box-sizing: border-box; border-radius: 50%; border: 1.5px solid ${C.gold}; animation: ripple 3s linear infinite; }
  @keyframes beat { 50% { opacity: 0.25; } }
  @keyframes sweep { to { transform: rotate(360deg); } }
  @keyframes ripple { from { transform: scale(0.3); opacity: 0.8; } to { transform: scale(1); opacity: 0; } }

  left: 50%;
  bottom: 36px;
  transform: translateX(-50%);
  width: 1380px;
  height: 248px;
  box-sizing: border-box;
  padding: 18px 26px;
  border-radius: 24px;
  background: linear-gradient(180deg, rgba(18,24,32,0.62), rgba(8,11,16,0.74));
  -webkit-backdrop-filter: blur(28px) saturate(1.4);
  box-shadow: 0 18px 50px rgba(0,0,0,0.45), 0 0 0 1px rgba(214,224,234,0.10), inset 0 1px 0 rgba(255,255,255,0.14);
  color: ${C.ink};
  font-family: -apple-system, "SF Pro Display", "Hiragino Sans", sans-serif;
  font-size: 12px;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
  font-variant-numeric: tabular-nums;

  .cockpit { display: flex; height: 100%; align-items: stretch; }
  .zone { display: flex; flex-direction: column; }
  .sep {
    width: 1px; margin: 4px 22px;
    background: linear-gradient(180deg, transparent, ${C.faint} 20%, ${C.faint} 80%, transparent);
  }

  .label {
    font-size: 10.5px; letter-spacing: 0.03em;
    color: ${C.muted}; font-weight: 500;
  }
  .label b { color: ${C.green}; font-weight: 600; }
  .muted { color: ${C.muted}; }
  .thin { font-weight: 200; }

  /* A: 時計 */
  .clock .time { font-size: 68px; font-weight: 100; line-height: 1; letter-spacing: -1px; margin-top: 6px; }
  .clock .date { color: ${C.muted}; margin-top: 4px; }
  .clock .wx { display: flex; align-items: baseline; gap: 8px; margin-top: 10px; }
  .clock .wx .t { font-size: 22px; font-weight: 200; color: ${C.sky}; }

  /* D: 情報 */
  .info { flex: 1; min-width: 0; display: grid; grid-template-columns: 1.25fr 1fr; gap: 0 26px; }
  .info > div { min-width: 0; }
  .block + .block { margin-top: 22px; }
  .row { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .quake { display: flex; gap: 8px; align-items: baseline; margin-top: 3px; }
  .shindo { min-width: 30px; text-align: center; border-radius: 4px; font-size: 10.5px; font-weight: 600; }
  .badge { font-size: 9.5px; border-radius: 3px; padding: 0 4px; margin-left: 4px; }
  .link { cursor: pointer; }
  .link:hover { color: ${C.green}; }
  .big { font-size: 30px; font-weight: 200; line-height: 1.1; }
  .mini { display: flex; gap: 18px; margin-top: 6px; }
`;

const open = (url) => run(`open "${url}"`);

// ---------- 幾何ヘルパー（角度は 12 時方向が 0°、時計回り） ----------
const polar = (cx, cy, r, deg) => {
  const rad = ((deg - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
};
const arc = (cx, cy, r, from, to) => {
  if (to - from < 0.01) return "";
  const [x1, y1] = polar(cx, cy, r, from);
  const [x2, y2] = polar(cx, cy, r, to);
  return `M ${x1} ${y1} A ${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${x2} ${y2}`;
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- 表示ヘルパー ----------
const fmtTokens = (n) =>
  n >= 1e6
    ? `${(n / 1e6).toFixed(2)}M`
    : n >= 1e3
      ? `${(n / 1e3).toFixed(1)}k`
      : String(n);
const hhmm = (ms) =>
  new Date(ms).toLocaleTimeString("ja-JP", {
    hour: "2-digit",
    minute: "2-digit",
  });
const ago = (ms, now) => {
  if (!ms) return "";
  const m = Math.floor((now - ms) / 60000);
  return m < 1 ? "now" : m < 60 ? `${m}m` : `${Math.floor(m / 60)}h`;
};
// "06:56 AM" → その日の Date
const parseAmPm = (s, base) => {
  const m = s && s.match(/(\d+):(\d+)\s*(AM|PM)/);
  if (!m) return null;
  const d = new Date(base);
  d.setHours(
    (Number(m[1]) % 12) + (m[3] === "PM" ? 12 : 0),
    Number(m[2]),
    0,
    0,
  );
  return d.getTime();
};
const weatherIcon = (code) => {
  if (code === 113) return "☀️";
  if (code === 116) return "⛅️";
  if ([119, 122, 143, 248, 260].includes(code)) return "☁️";
  if ([200, 386, 389, 392, 395].includes(code)) return "⛈️";
  if (
    [
      179, 182, 185, 227, 230, 317, 320, 323, 326, 329, 332, 335, 338, 350, 362,
      365, 368, 371, 374, 377,
    ].includes(code)
  )
    return "❄️";
  return "🌧️";
};
const shindoStyle = (raw) =>
  raw >= 45
    ? { background: C.red, color: "#fff" }
    : raw >= 30
      ? { background: C.gold, color: C.dark }
      : { background: C.greenSoft, color: C.green };

const Pulse = ({ on }) => (
  <svg
    width="8"
    height="8"
    className={on ? "beat" : ""}
    style={{ marginRight: 6, verticalAlign: 0 }}
  >
    <circle cx="4" cy="4" r="3" fill={on ? C.gold : C.greenMid} />
  </svg>
);

// ---------- A: 時計・天気・太陽の円弧 ----------
const SunArc = ({ w, now }) => {
  const rise = parseAmPm(w && w.sunrise, now);
  const set = parseAmPm(w && w.sunset, now);
  if (!rise || !set) return null;
  const W = 200,
    H = 58,
    cx = W / 2,
    cy = H - 6,
    r = 80;
  const f = (now - rise) / (set - rise);
  const day = f >= 0 && f <= 1;
  const deg = -90 + clamp(f, 0, 1) * 180;
  const [sx, sy] = polar(cx, cy, r, deg);
  const len = set - rise;
  return (
    <div style={{ marginTop: "auto" }}>
      <svg width={W} height={H} style={{ overflow: "visible" }}>
        <line x1="0" y1={cy} x2={W} y2={cy} stroke={C.faint} />
        <path
          d={arc(cx, cy, r, -90, 90)}
          fill="none"
          stroke={C.faint}
          strokeWidth="1.5"
          strokeDasharray="2 4"
        />
        {day && (
          <path
            d={arc(cx, cy, r, -90, deg)}
            fill="none"
            stroke={C.gold}
            strokeWidth="1.5"
          />
        )}
        {day && <circle cx={sx} cy={sy} r="4.5" fill={C.gold} />}
      </svg>
      <div
        className="label"
        style={{ display: "flex", justifyContent: "space-between", width: W }}
      >
        <span>{hhmm(rise)}</span>
        <span>
          <b>
            {Math.floor(len / 3600000)}h
            {String(Math.round((len % 3600000) / 60000)).padStart(2, "0")}
          </b>
        </span>
        <span>{hhmm(set)}</span>
      </div>
    </div>
  );
};

const Clock = ({ w, now }) => (
  <div className="zone clock" style={{ width: 210 }}>
    <div className="label">
      <b>Fukui</b> · Local time
    </div>
    <div className="time">
      {new Date(now).toLocaleTimeString("ja-JP", {
        hour: "2-digit",
        minute: "2-digit",
      })}
    </div>
    <div className="date">
      {new Date(now).toLocaleDateString("ja-JP", {
        month: "long",
        day: "numeric",
        weekday: "short",
      })}
    </div>
    {w && (
      <div className="wx">
        <span>{weatherIcon(w.code)}</span>
        <span className="t">{w.temp}°</span>
        <span className="muted">
          {w.max}°/{w.min}° ☂{w.rain}%
        </span>
      </div>
    )}
    <SunArc w={w} now={now} />
  </div>
);

// ---------- B: Claude Code メーター（7 日間の利用上限） ----------
// 値は Claude Code の statusLine に渡される公式の rate_limits.seven_day。
// 円弧が使用率、白抜きの丸い印が 7 日間のうち経過した時間の位置（印より弧が先なら使いすぎのペース）。
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const fmtLeft = (ms) => {
  const h = Math.max(0, Math.floor(ms / 3600000));
  return h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : `${h}h`;
};

const Gauge = ({ c, now }) => {
  const S = 210,
    cx = S / 2,
    cy = S / 2 + 4,
    r = 88;
  const FROM = -125,
    TO = 125;
  const lim = c && c.limits;
  const w = lim && lim.sevenDay;
  const f = w ? clamp(w.pct / 100, 0, 1) : 0;
  const pos = FROM + (TO - FROM) * f;
  const elapsed =
    w && w.resetsAt
      ? clamp((now - (w.resetsAt - WEEK_MS)) / WEEK_MS, 0, 1)
      : null;
  const ticks = [];
  for (let i = 0; i <= 10; i++) {
    const deg = FROM + ((TO - FROM) * i) / 10;
    const major = i % 2 === 0;
    const [x1, y1] = polar(cx, cy, r - 9, deg);
    const [x2, y2] = polar(cx, cy, r - (major ? 16 : 13), deg);
    ticks.push(
      <line
        key={i}
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke={major ? C.greenMid : C.faint}
        strokeWidth="1"
      />,
    );
  }
  const [ex, ey] =
    elapsed != null ? polar(cx, cy, r, FROM + (TO - FROM) * elapsed) : [0, 0];
  const color = f >= 0.8 ? C.red : C.green;
  const stale = lim && lim.updatedAt && now - lim.updatedAt > 60 * 60 * 1000;
  return (
    <div className="zone" style={{ width: 230, alignItems: "center" }}>
      <div className="label" style={{ alignSelf: "flex-start" }}>
        <b>Claude Code</b> · 7d limit
      </div>
      <div
        style={{ position: "relative", width: S, height: 190, marginTop: -4 }}
      >
        <svg width={S} height={S}>
          <path
            d={arc(cx, cy, r, FROM, TO)}
            fill="none"
            stroke={C.greenSoft}
            strokeWidth="6"
            strokeLinecap="round"
          />
          {w && (
            <path
              d={arc(cx, cy, r, FROM, pos)}
              fill="none"
              stroke={color}
              strokeWidth="6"
              strokeLinecap="round"
            />
          )}
          {ticks}
          {elapsed != null && (
            <circle
              cx={ex}
              cy={ey}
              r="5"
              fill={C.dark}
              stroke={C.gold}
              strokeWidth="2.5"
            />
          )}
        </svg>
        <div
          style={{
            position: "absolute",
            top: 62,
            left: 0,
            right: 0,
            textAlign: "center",
          }}
        >
          <div style={{ fontSize: 34, fontWeight: 100, lineHeight: 1 }}>
            {w ? `${Math.round(w.pct)}%` : "--"}
          </div>
          <div className="label" style={{ marginTop: 4 }}>
            Used this week
          </div>
          <div style={{ marginTop: 10, fontSize: 12 }}>
            {w && w.resetsAt ? (
              <span>
                <span className="muted">リセットまで</span>{" "}
                <b style={{ fontWeight: 500, color: C.green }}>
                  {fmtLeft(w.resetsAt - now)}
                </b>
              </span>
            ) : (
              <span className="muted">no data</span>
            )}
          </div>
        </div>
        <div
          className="label"
          style={{
            position: "absolute",
            bottom: 4,
            left: 0,
            right: 0,
            display: "flex",
            justifyContent: "space-between",
            padding: "0 6px",
            whiteSpace: "nowrap",
            letterSpacing: "0.02em",
          }}
        >
          <span>{c ? fmtTokens(c.today.tokens) : "-"} today</span>
          <span>
            {w && w.resetsAt
              ? new Date(w.resetsAt).toLocaleString("ja-JP", {
                  weekday: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : ""}
          </span>
          <span>
            {stale
              ? `upd ${ago(lim.updatedAt, now)}`
              : lim && lim.fiveHour
                ? `5h ${Math.round(lim.fiveHour.pct)}%`
                : ""}
          </span>
        </div>
      </div>
    </div>
  );
};

// ---------- C: 福井上空レーダー ----------
const Radar = ({ f }) => {
  const S = 172,
    cx = S / 2,
    cy = S / 2,
    R = 82;
  const range = (f && f.rangeKm) || 80;
  const planes = (f && f.all) || [];
  return (
    <div className="zone" style={{ width: 190 }}>
      <div
        className="label link"
        onClick={() => open("https://www.flightradar24.com/36.06,136.22/9")}
      >
        <b>Airspace</b> · {range}km · {f ? f.count : "-"} aircraft
      </div>
      <div
        style={{
          position: "relative",
          width: S,
          height: S,
          marginTop: 8,
          alignSelf: "center",
        }}
      >
        <svg width={S} height={S}>
          <circle
            cx={cx}
            cy={cy}
            r={R}
            fill="rgba(0,0,0,0.22)"
            stroke={C.faint}
          />
          {[0.25, 0.5, 0.75].map((k) => (
            <circle
              key={k}
              cx={cx}
              cy={cy}
              r={R * k}
              fill="none"
              stroke={C.faint}
              strokeDasharray={k === 0.5 ? "" : "2 3"}
            />
          ))}
          <line x1={cx - R} y1={cy} x2={cx + R} y2={cy} stroke={C.faint} />
          <line x1={cx} y1={cy - R} x2={cx} y2={cy + R} stroke={C.faint} />
          <text
            x={cx}
            y={cy - R + 11}
            textAnchor="middle"
            fontSize="8.5"
            fill={C.muted}
            letterSpacing="1"
          >
            N
          </text>
          {/* 福井市 */}
          <circle cx={cx} cy={cy} r="3" fill={C.gold} />
          {/* 飛行機 */}
          {planes.map((p) => {
            const x = cx + (p.x / range) * R;
            const y = cy - (p.y / range) * R;
            return (
              <g key={p.callsign}>
                <path
                  d={`M ${x} ${y - 5} L ${x + 3.5} ${y + 4} L ${x} ${y + 2} L ${x - 3.5} ${y + 4} Z`}
                  fill={C.sky}
                  transform={`rotate(${p.heading || 0} ${x} ${y})`}
                />
                <text x={x + 7} y={y - 3} fontSize="8.5" fill={C.ink}>
                  {p.callsign}
                </text>
                <text x={x + 7} y={y + 7} fontSize="8" fill={C.muted}>
                  {p.altitude != null
                    ? `${(p.altitude / 1000).toFixed(1)}km`
                    : ""}
                </text>
              </g>
            );
          })}
        </svg>
        <svg className="sweep" width={S} height={S}>
          <defs>
            <linearGradient id="sweep" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor={C.green} stopOpacity="0" />
              <stop offset="1" stopColor={C.green} stopOpacity="0.22" />
            </linearGradient>
          </defs>
          <path
            d={`M ${cx} ${cy} L ${cx} ${cy - R} A ${R} ${R} 0 0 1 ${polar(cx, cy, R, 40)[0]} ${polar(cx, cy, R, 40)[1]} Z`}
            fill="url(#sweep)"
          />
          <line
            x1={cx}
            y1={cy}
            x2={polar(cx, cy, R, 40)[0]}
            y2={polar(cx, cy, R, 40)[1]}
            stroke={C.green}
            strokeOpacity="0.5"
          />
        </svg>
        <div className="ripple" style={{ left: cx - 10, top: cy - 10 }} />
      </div>
    </div>
  );
};

// ---------- D: 情報エリア ----------
const MiniArc = ({ label, value, max, text }) => {
  const S = 54,
    cx = S / 2,
    cy = S / 2 + 2,
    r = 21;
  const f = clamp(value / max, 0, 1);
  const color = f > 0.85 ? C.red : f > 0.6 ? C.gold : C.green;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
      <svg width={S} height={S - 8}>
        <path
          d={arc(cx, cy, r, -120, 120)}
          fill="none"
          stroke={C.greenSoft}
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path
          d={arc(cx, cy, r, -120, -120 + 240 * f)}
          fill="none"
          stroke={color}
          strokeWidth="4"
          strokeLinecap="round"
        />
        <text x={cx} y={cy + 3} textAnchor="middle" fontSize="10" fill={C.ink}>
          {text}
        </text>
      </svg>
      <span className="label">{label}</span>
    </div>
  );
};

const Info = ({ d, now }) => {
  const r = d.ready;
  const repos = r
    ? Object.entries(r.byRepo)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
    : [];
  return (
    <div className="info">
      <div>
        <div className="block">
          <div className="label">
            <b>Seismic</b> · Latest
          </div>
          {(d.quakes || []).map((q) => (
            <div className="quake row" key={q.time + q.place}>
              <span className="shindo" style={shindoStyle(q.scaleRaw)}>
                {q.scale}
              </span>
              <span
                style={{
                  flex: 1,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {q.place}
                {q.fukuiScale && (
                  <span
                    className="badge"
                    style={{ background: C.greenSoft, color: C.green }}
                  >
                    福井 {q.fukuiScale}
                  </span>
                )}
                {q.tsunami && (
                  <span
                    className="badge"
                    style={{ background: C.red, color: "#fff" }}
                  >
                    津波
                  </span>
                )}
              </span>
              <span className="muted">
                M{q.mag} · {q.time.slice(11, 16)}
              </span>
            </div>
          ))}
        </div>
        <div className="block">
          <div className="label">
            <b>Sessions</b> · Claude Code {d.agents ? d.agents.length : 0}
          </div>
          {(d.agents || []).slice(0, 3).map((a) => (
            <div className="row" key={a.pid} style={{ marginTop: 2 }}>
              <Pulse on={a.lastActive && now - a.lastActive < 2 * 60 * 1000} />
              {a.name}{" "}
              <span className="muted">
                · {a.etime} · {ago(a.lastActive, now)}
              </span>
            </div>
          ))}
          {(!d.agents || d.agents.length === 0) && (
            <div className="muted">none</div>
          )}
        </div>
      </div>
      <div>
        <div className="block">
          <div className="label">
            <b>Ready</b> · Issues
          </div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
            <span className="big">{r ? r.total : "--"}</span>
            <span className="muted row">
              {repos.map(([n, k]) => `${n} ${k}`).join(" · ")}
            </span>
          </div>
          {r &&
            r.top.slice(0, 2).map((i) => (
              <div
                className="row link"
                key={i.url}
                onClick={() => open(i.url)}
                style={{ marginTop: 2 }}
              >
                <span className="muted">
                  {i.repo}#{i.number}{" "}
                </span>
                {i.title}
              </div>
            ))}
        </div>
        {d.system && (
          <div className="block">
            <div className="label">
              <b>System</b>
            </div>
            <div className="mini">
              <MiniArc
                label="CPU"
                value={Number(d.system.load)}
                max={d.system.ncpu || 8}
                text={d.system.load}
              />
              <MiniArc
                label="Mem"
                value={d.system.mem}
                max={100}
                text={`${d.system.mem}%`}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const render = ({ output, error }) => {
  const now = Date.now();
  let d = null;
  try {
    d = JSON.parse(output);
  } catch (e) {}

  return (
    <div className="cockpit">
      <Clock w={d && d.weather} now={now} />
      <div className="sep" />
      <Gauge c={d && d.claude} now={now} />
      <div className="sep" />
      <Radar f={d && d.flights} />
      <div className="sep" />
      {d ? (
        <Info d={d} now={now} />
      ) : (
        <div className="muted">{error ? `error: ${error}` : "loading…"}</div>
      )}
    </div>
  );
};
