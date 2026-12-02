/**
 * "How it works" — a particle cloud that morphs between four shapes as the
 * pinned section is scrolled:
 *   0 sphere   → Discovery & assessment
 *   1 pages    → Documentation & registration
 *   2 orbit    → Ongoing monitoring
 *   3 badge ✓  → Audit-ready, always
 */
import { THREE, dotTexture, createRenderer, runLoop, pointer, prefersReducedMotion } from "./shared.js";

const rand = (a, b) => a + Math.random() * (b - a);
const smooth = (x) => x * x * (3 - 2 * x);
const clamp01 = (x) => Math.min(1, Math.max(0, x));

function sphere(N) {
  const out = new Float32Array(N * 3);
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const th = i * golden;
    const R = 13 * rand(0.94, 1.06);
    out.set([Math.cos(th) * r * R, y * R, Math.sin(th) * r * R], i * 3);
  }
  return out;
}

function pages(N) {
  const out = new Float32Array(N * 3);
  const W = 15, H = 19;
  for (let i = 0; i < N; i++) {
    const k = i % 3; // page index
    let u = Math.random(), v = Math.random();
    const mode = Math.random();
    if (mode < 0.18) {
      // page border
      if (Math.random() < 0.5) u = Math.round(u);
      else v = Math.round(v);
    } else if (mode < 0.62 && k === 2) {
      // text rows on the front page
      v = 0.15 + Math.round(v * 8) / 8 * 0.7;
      u = rand(0.15, Math.random() < 0.25 ? 0.55 : 0.85);
    }
    let x = (u - 0.5) * W, y = (v - 0.5) * H;
    const z = (k - 1) * 3.4;
    x += (k - 1) * 2.4;
    y -= (k - 1) * 1.6;
    // slight turn so the stack reads as 3D
    const a = -0.45;
    out.set([x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)], i * 3);
  }
  return out;
}

function orbit(N) {
  const out = new Float32Array(N * 3);
  const tilt = 1.15;
  for (let i = 0; i < N; i++) {
    let x, y, z;
    if (i < N * 0.72) {
      const th = Math.random() * Math.PI * 2;
      const ph = Math.random() * Math.PI * 2;
      const R = 12, r = 2.6;
      x = (R + r * Math.cos(ph)) * Math.cos(th);
      y = (R + r * Math.cos(ph)) * Math.sin(th);
      z = r * Math.sin(ph);
    } else {
      // core
      const v = new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(rand(2, 4.5));
      ({ x, y, z } = v);
    }
    out.set([x, y * Math.cos(tilt) - z * Math.sin(tilt), y * Math.sin(tilt) + z * Math.cos(tilt)], i * 3);
  }
  return out;
}

function badge(N) {
  const out = new Float32Array(N * 3);
  const pts = [[-7, 0.5], [-2, -5], [8, 6.5]];
  const seg = [Math.hypot(5, 5.5), Math.hypot(10, 11.5)];
  const total = seg[0] + seg[1];
  for (let i = 0; i < N; i++) {
    let x, y, z;
    if (i < N * 0.46) {
      const th = Math.random() * Math.PI * 2;
      const R = 15 + rand(-0.9, 0.9);
      x = Math.cos(th) * R;
      y = Math.sin(th) * R;
      z = rand(-1.2, 1.2);
    } else {
      let d = Math.random() * total;
      const s = d < seg[0] ? 0 : 1;
      if (s === 1) d -= seg[0];
      const t = d / seg[s];
      const a = pts[s], b = pts[s + 1];
      const ang = Math.random() * Math.PI * 2, rad = Math.sqrt(Math.random()) * 1.7;
      x = a[0] + (b[0] - a[0]) * t + Math.cos(ang) * rad;
      y = a[1] + (b[1] - a[1]) * t + Math.sin(ang) * rad;
      z = rand(-1.6, 1.6);
    }
    out.set([x, y, z], i * 3);
  }
  return out;
}

const PALETTE = ["#4356d6", "#5b6cf2", "#3b3dba", "#1cb098"].map((c) => new THREE.Color(c));

export function createMorph(canvas) {
  const reduce = prefersReducedMotion();
  const renderer = createRenderer(canvas);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 300);
  camera.position.set(0, 0, 52);

  const small = window.innerWidth < 768;
  const N = small ? 1500 : 2600;
  const targets = [sphere(N), pages(N), orbit(N), badge(N)];
  const delay = new Float32Array(N).map(() => Math.random());
  const seed = new Float32Array(N).map(() => Math.random() * Math.PI * 2);

  const current = new Float32Array(targets[0]);
  const colors = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const b = rand(0.7, 1.15);
    colors.set([b, b, b], i * 3);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(current, 3).setUsage(35048));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.PointsMaterial({
    size: small ? 0.75 : 0.62,
    map: dotTexture(),
    vertexColors: true,
    color: PALETTE[0].clone(),
    transparent: true,
    depthWrite: false,
  });
  const cloud = new THREE.Points(geo, mat);

  const group = new THREE.Group();
  group.add(cloud);
  scene.add(group);

  // decorative orbit rings
  const ringMat = new THREE.LineBasicMaterial({ color: "#b2c0fe", transparent: true, opacity: 0.55 });
  const rings = [21, 25].map((R, idx) => {
    const seg = 160;
    const p = new Float32Array(seg * 6);
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      p.set([Math.cos(a0) * R, Math.sin(a0) * R, 0, Math.cos(a1) * R, Math.sin(a1) * R, 0], i * 6);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    const ring = new THREE.LineSegments(g, ringMat);
    ring.rotation.x = idx ? 1.3 : 1.75;
    ring.rotation.y = idx ? 0.4 : -0.3;
    scene.add(ring);
    return ring;
  });

  // ambient dust
  const D = small ? 120 : 220;
  const dust = new Float32Array(D * 3).map((_, i) => (i % 3 === 2 ? rand(-30, 10) : rand(-45, 45)));
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dust, 3));
  scene.add(
    new THREE.Points(
      dustGeo,
      new THREE.PointsMaterial({ size: 0.5, map: dotTexture(), color: "#b2c0fe", transparent: true, opacity: 0.8, depthWrite: false })
    )
  );

  let angle = 0;
  let target = 0; // 0…3 from scroll
  let shown = 0;
  const rot = { x: 0, y: 0 };

  function frame(dt, t) {
    shown += (target - shown) * (reduce ? 1 : Math.min(1, dt * 4));
    const idx = Math.min(2, Math.floor(shown));
    const local = shown - idx;
    const A = targets[idx], Bt = targets[idx + 1];
    const wob = reduce ? 0 : 0.12;

    for (let i = 0; i < N; i++) {
      const ti = smooth(clamp01((local - delay[i] * 0.35) / 0.65));
      const k = i * 3;
      const w = Math.sin(t * 1.4 + seed[i]) * wob;
      current[k] = A[k] + (Bt[k] - A[k]) * ti + w;
      current[k + 1] = A[k + 1] + (Bt[k + 1] - A[k + 1]) * ti + w;
      current[k + 2] = A[k + 2] + (Bt[k + 2] - A[k + 2]) * ti;
    }
    geo.attributes.position.needsUpdate = true;

    mat.color.copy(PALETTE[idx]).lerp(PALETTE[idx + 1], smooth(clamp01(local)));

    rot.y += (pointer.x * 0.35 - rot.y) * 0.05;
    rot.x += (pointer.y * 0.2 - rot.x) * 0.05;
    // Spin freely while the shape is the sphere or the orbit; settle face-on
    // (nearest full turn) for the pages and the ✓ badge so they stay readable.
    const s = smooth(clamp01(local));
    const freedom = idx === 0 ? 1 - s : idx === 1 ? s : 1 - s;
    if (!reduce) {
      angle += dt * 0.6 * freedom;
      const rest = Math.round(angle / (Math.PI * 2)) * Math.PI * 2;
      angle += (rest - angle) * Math.min(1, dt * 3) * (1 - freedom);
    }
    group.rotation.set(rot.x, rot.y + angle + Math.sin(t * 0.4) * 0.12 * freedom, 0);

    rings[0].rotation.z = t * 0.12;
    rings[1].rotation.z = -t * 0.09;
    renderer.render(scene, camera);
  }

  const loop = runLoop({ canvas, renderer, camera, frame });
  canvas.classList.add("is-ready");

  return {
    /** p: 0…1 scroll progress through the pinned section */
    setProgress(p) {
      target = clamp01(p) * 3;
      if (reduce) loop.renderOnce();
    },
    destroy: loop.destroy,
  };
}
