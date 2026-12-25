// シーン共通の道具。各シーンは (host, shared) => stop の関数を default export する

export const TAU = Math.PI * 2;
export const RAD = Math.PI / 180;

// 毎回同じ並びになる疑似乱数
export const rng = (seed) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};

const addCanvas = (host, scale) => {
  const canvas = document.createElement("canvas");
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  host.appendChild(canvas);
  return { canvas, w, h, scale };
};

export const canvas2d = (host) => {
  const v = addCanvas(host, window.devicePixelRatio || 1);
  const g = v.canvas.getContext("2d");
  g.setTransform(v.scale, 0, 0, v.scale, 0, 0);
  return { ...v, g };
};

export const canvasGL = (host, scale = window.devicePixelRatio || 1) => {
  const v = addCanvas(host, scale);
  const gl = v.canvas.getContext("webgl", { alpha: false, antialias: false });
  if (!gl) throw new Error("WebGL is not available");
  gl.viewport(0, 0, v.canvas.width, v.canvas.height);
  return {
    ...v,
    gl,
    dispose: () => {
      const ext = gl.getExtension("WEBGL_lose_context");
      if (ext) ext.loseContext();
    },
  };
};

export const program = (gl, vert, frag) => {
  const p = gl.createProgram();
  [
    [gl.VERTEX_SHADER, vert],
    [gl.FRAGMENT_SHADER, frag],
  ].forEach(([type, src]) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
      throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  });
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS))
    throw new Error(gl.getProgramInfoLog(p));
  gl.useProgram(p);
  return { p, u: (name) => gl.getUniformLocation(p, name) };
};

// 画面全体を覆う三角形にフラグメントシェーダを貼る
export const fullscreen = (gl, frag) => {
  const prog = program(
    gl,
    "attribute vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }",
    frag,
  );
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW,
  );
  const loc = gl.getAttribLocation(prog.p, "a");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  return { ...prog, draw: () => gl.drawArrays(gl.TRIANGLES, 0, 3) };
};

export const loop = (fps, frame) => {
  frame();
  const id = setInterval(() => {
    if (!document.hidden && !window.__covered) frame();
  }, 1000 / fps);
  return () => clearInterval(id);
};

// 太陽の黄経と、観測に使う時刻（低精度の近似式。誤差は 0.1 度未満）
export const astro = (ms) => {
  const d = ms / 86400000 + 2440587.5 - 2451545;
  const g = (357.529 + 0.98560028 * d) * RAD;
  const sunLon =
    (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) *
    RAD;
  const gmst = ((280.46062 + 360.98564737 * d) % 360) * RAD;
  return { d, sunLon, gmst };
};

const OBLIQUITY = 23.437 * RAD;
export const eclipticToEquatorial = (lon, lat) => ({
  ra: Math.atan2(
    Math.sin(lon) * Math.cos(OBLIQUITY) - Math.tan(lat) * Math.sin(OBLIQUITY),
    Math.cos(lon),
  ),
  dec: Math.asin(
    Math.sin(lat) * Math.cos(OBLIQUITY) +
      Math.cos(lat) * Math.sin(OBLIQUITY) * Math.sin(lon),
  ),
});
