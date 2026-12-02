import * as THREE from "../../assets/vendor/three.min.js";

export { THREE };

export const prefersReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Soft round sprite so points render as dots instead of squares. */
export function dotTexture() {
  const size = 64;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grd.addColorStop(0, "rgba(255,255,255,1)");
  grd.addColorStop(0.5, "rgba(255,255,255,0.85)");
  grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setClearColor(0x000000, 0);
  return renderer;
}

/**
 * Runs `frame(dt, t)` only while the canvas is on screen and the tab is visible.
 * Keeps the renderer sized to the canvas' parent element.
 */
export function runLoop({ canvas, renderer, camera, frame, onResize }) {
  // simple clock (THREE.Clock is deprecated)
  let last = 0;
  let elapsed = 0;
  let raf = 0;
  let onScreen = false;

  const resize = () => {
    const host = canvas.parentElement;
    const w = Math.max(1, host.clientWidth);
    const h = Math.max(1, host.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    onResize && onResize(w, h);
  };

  const tick = () => {
    raf = requestAnimationFrame(tick);
    const now = performance.now();
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    elapsed += dt;
    frame(dt, elapsed);
  };

  const start = () => {
    if (raf || !onScreen || document.hidden) return;
    last = performance.now();
    tick();
  };
  const stop = () => {
    cancelAnimationFrame(raf);
    raf = 0;
  };

  const ro = new ResizeObserver(resize);
  ro.observe(canvas.parentElement);
  resize();

  const io = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    onScreen ? start() : stop();
  });
  io.observe(canvas);

  const onVis = () => (document.hidden ? stop() : start());
  document.addEventListener("visibilitychange", onVis);

  return {
    renderOnce() {
      frame(0, 0);
    },
    destroy() {
      stop();
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      renderer.dispose();
      renderer.forceContextLoss(); // free the GL context right away (browsers cap live contexts)
    },
  };
}

/** Normalised pointer position (-1…1), shared by all scenes. */
export const pointer = { x: 0, y: 0 };
window.addEventListener(
  "pointermove",
  (e) => {
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
  },
  { passive: true }
);
