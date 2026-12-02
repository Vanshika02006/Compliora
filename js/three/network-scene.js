/**
 * Hero background: drifting "compliance network" of nodes + links,
 * with a slowly turning wireframe globe. Reacts to pointer and scroll.
 */
import { THREE, dotTexture, createRenderer, runLoop, pointer, prefersReducedMotion } from "./shared.js";

export function createNetwork(canvas, options = {}) {
  const { density = 1, globe = true, globeX = 0.3 } = options;
  const reduce = prefersReducedMotion();
  const host = canvas.closest("section") || canvas.parentElement;

  const renderer = createRenderer(canvas);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 400);
  camera.position.set(0, 0, 70);

  const root = new THREE.Group();
  scene.add(root);

  const small = window.innerWidth < 768;
  const N = Math.round((small ? 55 : 120) * density);
  const B = { x: small ? 40 : 90, y: 42, z: 28 };
  const LINK = small ? 15 : 17;

  // ---- nodes
  const pos = new Float32Array(N * 3);
  const vel = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const cA = new THREE.Color("#4356d6");
  const cB = new THREE.Color("#b2c0fe");
  const bg = new THREE.Color("#fafbff");
  const tmp = new THREE.Color();

  for (let i = 0; i < N; i++) {
    pos[i * 3] = (Math.random() * 2 - 1) * B.x;
    pos[i * 3 + 1] = (Math.random() * 2 - 1) * B.y;
    pos[i * 3 + 2] = (Math.random() * 2 - 1) * B.z;
    vel[i * 3] = (Math.random() - 0.5) * 3;
    vel[i * 3 + 1] = (Math.random() - 0.5) * 3;
    vel[i * 3 + 2] = (Math.random() - 0.5) * 2;
    tmp.copy(cA).lerp(cB, Math.random() * 0.8);
    col.set([tmp.r, tmp.g, tmp.b], i * 3);
  }

  const nodeGeo = new THREE.BufferGeometry();
  nodeGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  nodeGeo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const nodes = new THREE.Points(
    nodeGeo,
    new THREE.PointsMaterial({
      size: small ? 2 : 2.2,
      map: dotTexture(),
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    })
  );
  root.add(nodes);

  // ---- links (pre-allocated)
  const MAX = N * 10;
  const lPos = new Float32Array(MAX * 6);
  const lCol = new Float32Array(MAX * 6);
  const linkGeo = new THREE.BufferGeometry();
  linkGeo.setAttribute("position", new THREE.BufferAttribute(lPos, 3).setUsage(35048));
  linkGeo.setAttribute("color", new THREE.BufferAttribute(lCol, 3).setUsage(35048));
  const links = new THREE.LineSegments(
    linkGeo,
    new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.7, depthWrite: false })
  );
  root.add(links);

  // ---- wireframe globe
  let sphere = null;
  if (globe) {
    sphere = new THREE.LineSegments(
      new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(small ? 16 : 24, 2)),
      new THREE.LineBasicMaterial({ color: "#b2c0fe", transparent: true, opacity: 0.28, depthWrite: false })
    );
    scene.add(sphere);
  }

  const onResize = (w) => {
    if (sphere) sphere.position.set(w < 1100 ? 0 : globeX * 100, w < 1100 ? -10 : 4, -20);
  };

  function updateLinks() {
    let s = 0;
    const L2 = LINK * LINK;
    for (let i = 0; i < N && s < MAX; i++) {
      const ix = pos[i * 3], iy = pos[i * 3 + 1], iz = pos[i * 3 + 2];
      for (let j = i + 1; j < N && s < MAX; j++) {
        const dx = ix - pos[j * 3], dy = iy - pos[j * 3 + 1], dz = iz - pos[j * 3 + 2];
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > L2) continue;
        const k = s * 6;
        lPos[k] = ix; lPos[k + 1] = iy; lPos[k + 2] = iz;
        lPos[k + 3] = pos[j * 3]; lPos[k + 4] = pos[j * 3 + 1]; lPos[k + 5] = pos[j * 3 + 2];
        tmp.copy(cB).lerp(bg, Math.sqrt(d2) / LINK);
        lCol[k] = lCol[k + 3] = tmp.r;
        lCol[k + 1] = lCol[k + 4] = tmp.g;
        lCol[k + 2] = lCol[k + 5] = tmp.b;
        s++;
      }
    }
    linkGeo.setDrawRange(0, s * 2);
    linkGeo.attributes.position.needsUpdate = true;
    linkGeo.attributes.color.needsUpdate = true;
  }

  const rot = { x: 0, y: 0 };

  function frame(dt, t) {
    for (let i = 0; i < N; i++) {
      for (let a = 0; a < 3; a++) {
        const k = i * 3 + a;
        const lim = a === 0 ? B.x : a === 1 ? B.y : B.z;
        pos[k] += vel[k] * dt;
        if (pos[k] > lim || pos[k] < -lim) vel[k] *= -1;
      }
    }
    nodeGeo.attributes.position.needsUpdate = true;
    updateLinks();

    // scroll: dolly back + tilt as the hero leaves the screen
    const p = Math.min(1, Math.max(0, window.scrollY / (host.offsetHeight || 1)));
    camera.position.z = 70 + p * 35;

    rot.y += (pointer.x * 0.18 - rot.y) * 0.04;
    rot.x += (pointer.y * 0.1 + p * 0.35 - rot.x) * 0.04;
    root.rotation.set(rot.x, rot.y, 0);

    if (sphere) {
      sphere.rotation.y = t * 0.08 + rot.y;
      sphere.rotation.x = t * 0.03 + rot.x;
    }
    renderer.render(scene, camera);
  }

  const loop = runLoop({ canvas, renderer, camera, frame: reduce ? (dt, t) => frame(0, t) : frame, onResize });
  if (reduce) loop.renderOnce();
  canvas.classList.add("is-ready");
  return loop;
}
