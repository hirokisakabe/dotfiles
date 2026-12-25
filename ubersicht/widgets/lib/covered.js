// 全画面アプリなどでデスクトップが覆われている間は、描画とアニメーションを止める
//   Übersicht のウィンドウでは、覆われていても document.hidden が false のままになることがあるので、
//   ウィンドウの位置から判定する。結果は window.__covered と CSS 変数 --ck-play で伝える
import { run } from "uebersicht";

const EVERY_MS = 4000;
const RATIO = 0.9; // 画面の高さのうち、この割合が横いっぱいのウィンドウで埋まっていたら覆われたとみなす

// Übersicht のページの URL は /<ディスプレイの ID>/foreground の形
const DISPLAY = parseInt(window.location.pathname.split("/")[1], 10);

const SCRIPT = `
ObjC.import("CoreGraphics");
const d = $.CGDisplayBounds(${DISPLAY});
const [left, top, width, height] = [d.origin.x, d.origin.y, d.size.width, d.size.height];
const windows = ObjC.deepUnwrap(ObjC.castRefToObject($.CGWindowListCopyWindowInfo(17, 0)));
let filled = 0;
let edge = top;
windows
  .filter((w) => w.kCGWindowLayer === 0 && w.kCGWindowAlpha === 1)
  .map((w) => w.kCGWindowBounds)
  .filter((b) => Math.min(b.X + b.Width, left + width) - Math.max(b.X, left) >= width * ${RATIO})
  .sort((a, b) => a.Y - b.Y)
  .forEach((b) => {
    const end = Math.min(b.Y + b.Height, top + height);
    if (end > edge) {
      filled += end - Math.max(edge, b.Y);
      edge = end;
    }
  });
filled >= height * ${RATIO};
`;

export const watchCovered = () => {
  clearInterval(window.__coveredTimer); // ウィジェットの再読み込みで二重に動かさない
  if (!DISPLAY) return;
  const check = async () => {
    if (document.hidden) return;
    try {
      const out = await run(
        `/usr/bin/osascript -l JavaScript <<'EOS'\n${SCRIPT}\nEOS`,
      );
      window.__covered = out.trim() === "true";
    } catch (e) {
      window.__covered = false;
    }
    document.documentElement.style.setProperty(
      "--ck-play",
      window.__covered ? "paused" : "running",
    );
  };
  check();
  window.__coveredTimer = setInterval(check, EVERY_MS);
};
