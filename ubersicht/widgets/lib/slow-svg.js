// SVG の <animate> は放っておくと毎秒 60 回描き直されて重いので、止めた上で時刻だけを少しずつ進める
const FPS = 5;

export const slowSvg = () => {
  clearInterval(window.__slowSvg); // ウィジェットの再読み込みで二重に動かさない
  window.__slowSvg = setInterval(() => {
    if (document.hidden) return;
    const now = performance.now() / 1000;
    document.querySelectorAll("svg").forEach((svg) => {
      if (!svg.querySelector("animate, animateTransform")) return;
      if (!svg.animationsPaused()) svg.pauseAnimations();
      svg.setCurrentTime(now);
    });
  }, 1000 / FPS);
};
