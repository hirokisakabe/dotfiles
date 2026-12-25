// cockpit の「窓の外」。シーンは lib/scenes/ にある
// 画面下の名前をクリックすると切り替わる。AUTO は時間帯に合わせて変わる
import { run } from "uebersicht";
import { watchCovered } from "./lib/covered";
import blackhole from "./lib/scenes/blackhole";
import earth from "./lib/scenes/earth";
import galaxy from "./lib/scenes/galaxy";
import sky from "./lib/scenes/sky";
import solar from "./lib/scenes/solar";

const SCENES = { solar, earth, galaxy, sky, blackhole };
const LABELS = {
  auto: "AUTO",
  solar: "太陽系",
  earth: "地球",
  galaxy: "銀河系",
  sky: "今夜の空",
  blackhole: "ブラックホール",
};

// [この時刻から, シーン]
const SCHEDULE = [
  [0, "blackhole"],
  [5, "earth"],
  [11, "solar"],
  [16, "galaxy"],
  [19, "sky"],
];
const byTime = () => {
  const hour = new Date().getHours();
  return SCHEDULE.filter(([from]) => from <= hour).pop()[1];
};

// 選んだシーンはファイルに置き、複数モニターで共有する
const FILE = '"$HOME/Library/Caches/uebersicht-dashboard/scene"';
const ISS_URL = "https://api.wheretheiss.at/v1/satellites/25544";
const shared = { iss: null };

watchCovered();

export const refreshFrequency = 10 * 1000;

export const initialState = { choice: null };

export const command = async (dispatch) => {
  const saved = (await run(`cat ${FILE} 2>/dev/null || true`)).trim();
  const choice = SCENES[saved] ? saved : "auto";
  const scene = SCENES[choice] ? choice : byTime();
  dispatch({ type: "SCENE", choice, scene });
  if (scene !== "earth") return;
  try {
    const p = JSON.parse(await run(`curl -fsS -m 8 ${ISS_URL}`));
    shared.iss = { lat: p.latitude, lon: p.longitude, time: p.timestamp };
  } catch (e) {
    // 取れないときは直前の位置から計算を続ける
  }
};

export const updateState = (event, prev) =>
  event.type === "SCENE" ? { choice: event.choice, scene: event.scene } : prev;

const select = (dispatch, choice) => {
  dispatch({
    type: "SCENE",
    choice,
    scene: SCENES[choice] ? choice : byTime(),
  });
  run(`mkdir -p "$(dirname ${FILE})" && printf %s ${choice} > ${FILE}`);
};

// ref は要素が付くときに要素、外れるときに null で呼ばれる
const mounts = {};
Object.keys(SCENES).forEach((name) => {
  let stop = null;
  mounts[name] = (host) => {
    if (stop) stop();
    stop = null;
    if (!host) return;
    try {
      stop = SCENES[name](host, shared);
    } catch (e) {
      host.textContent = `${name}: ${e.message}`;
    }
  };
});

export const className = `
  left: 0;
  top: 0;
  width: 100vw;
  height: 100vh;
  z-index: 0;
  pointer-events: none;
  background: #04050a;
  color: #e9eef3;

  .scene { position: absolute; left: 0; top: 0; right: 0; bottom: 0; animation: appear 2.5s ease-out; }
  .scene canvas { position: absolute; left: 0; top: 0; width: 100%; height: 100%; }
  @keyframes appear { from { opacity: 0; } to { opacity: 1; } }

  .pick {
    position: absolute; left: 0; right: 0; bottom: 9px;
    display: flex; justify-content: center; gap: 20px;
    font: 10.5px -apple-system, "Hiragino Sans", sans-serif;
    letter-spacing: 0.06em;
  }
  .pick span { pointer-events: auto; cursor: pointer; color: rgba(214,224,234,0.42); transition: color 0.2s; }
  .pick span:hover { color: #e9eef3; }
  .pick .on { color: #e3b565; }
`;

export const render = ({ choice, scene }, dispatch) =>
  scene ? (
    <div>
      <div className="scene" key={scene} ref={mounts[scene]} />
      <div className="pick">
        {Object.keys(LABELS).map((name) => (
          <span
            key={name}
            className={name === choice ? "on" : ""}
            onClick={() => select(dispatch, name)}
          >
            {LABELS[name]}
          </span>
        ))}
      </div>
    </div>
  ) : (
    <div />
  );
