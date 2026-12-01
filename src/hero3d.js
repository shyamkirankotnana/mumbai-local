import * as THREE from 'three';
import { gsap } from 'gsap';

const INK = 0x170b26;
const OUTLINE = 0.09;

function toonGradient() {
  const tex = new THREE.DataTexture(new Uint8Array([90, 170, 255]), 3, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export function initHero3D(host, { reducedMotion }) {
  const probe = document.createElement('canvas');
  if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) return null;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 200);
  const grad = toonGradient();
  const mats = new Map();
  const mat = (color) => {
    if (!mats.has(color)) mats.set(color, new THREE.MeshToonMaterial({ color, gradientMap: grad }));
    return mats.get(color);
  };
  const inkMat = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
  const geoms = [];

  function box(parent, w, h, d, color, x, y, z, outline = true) {
    const g = new THREE.BoxGeometry(w, h, d);
    geoms.push(g);
    const m = new THREE.Mesh(g, mat(color));
    m.position.set(x, y, z);
    parent.add(m);
    if (outline) {
      const og = new THREE.BoxGeometry(w + OUTLINE, h + OUTLINE, d + OUTLINE);
      geoms.push(og);
      const o = new THREE.Mesh(og, inkMat);
      o.position.copy(m.position);
      parent.add(o);
    }
    return m;
  }

  function wheel(parent, x, z) {
    const g = new THREE.CylinderGeometry(0.26, 0.26, 0.14, 10);
    geoms.push(g);
    const w = new THREE.Mesh(g, mat(0x2b0f4c));
    w.rotation.x = Math.PI / 2;
    w.position.set(x, 0.26, z);
    parent.add(w);
    const og = new THREE.CylinderGeometry(0.31, 0.31, 0.1, 10);
    geoms.push(og);
    const o = new THREE.Mesh(og, inkMat);
    o.rotation.x = Math.PI / 2;
    o.position.set(x, 0.26, z);
    parent.add(o);
  }

  function coach(lead) {
    const c = new THREE.Group();
    const L = 4.2;
    box(c, L, 1.25, 1.2, 0xfff3dc, 0, 1.15, 0);
    box(c, L + 0.02, 0.26, 1.22, 0xff3d81, 0, 0.82, 0, false);
    box(c, L - 0.2, 0.16, 1.05, 0x5b2a86, 0, 1.86, 0);
    [-1.45, -0.75, 0.75, 1.45].forEach((x) => {
      box(c, 0.46, 0.34, 0.04, 0x3fa9f5, x, 1.32, 0.61, false);
      box(c, 0.46, 0.34, 0.04, 0x3fa9f5, x, 1.32, -0.61, false);
    });
    [0].forEach((x) => {
      box(c, 0.5, 0.9, 0.04, 0xffc93c, x, 1.12, 0.62, false);
      box(c, 0.5, 0.9, 0.04, 0xffc93c, x, 1.12, -0.62, false);
    });
    [-1.5, -1.0, 1.0, 1.5].forEach((x) => {
      wheel(c, x, 0.52);
      wheel(c, x, -0.52);
    });
    if (lead) {
      box(c, 0.04, 0.42, 0.9, 0x3fa9f5, L / 2 + 0.01, 1.34, 0, false);
      box(c, 0.06, 0.14, 0.18, 0xffc93c, L / 2 + 0.02, 0.98, 0.38, false);
      box(c, 0.06, 0.14, 0.18, 0xffc93c, L / 2 + 0.02, 0.98, -0.38, false);
      const pan = new THREE.Group();
      box(pan, 0.06, 0.5, 0.06, INK, -0.18, 0.25, 0, false).rotation.z = 0.6;
      box(pan, 0.06, 0.5, 0.06, INK, 0.18, 0.25, 0, false).rotation.z = -0.6;
      box(pan, 0.7, 0.06, 0.5, INK, 0, 0.46, 0, false);
      pan.position.set(0.9, 1.94, 0);
      c.add(pan);
    }
    return c;
  }

  const train = new THREE.Group();
  [0, 1, 2].forEach((i) => {
    const c = coach(i === 0);
    c.position.x = -i * 4.35;
    train.add(c);
  });
  const trainBody = new THREE.Group();
  trainBody.add(train);
  train.position.x = 4.35;
  scene.add(trainBody);

  const rails = new THREE.Group();
  box(rails, 120, 0.08, 0.08, INK, 0, 0.02, 0.52, false);
  box(rails, 120, 0.08, 0.08, INK, 0, 0.02, -0.52, false);
  scene.add(rails);

  scene.add(new THREE.HemisphereLight(0xffc2d8, 0x2b0f4c, 1.4));
  const sun = new THREE.DirectionalLight(0xffd2b0, 2.2);
  sun.position.set(-6, 8, 10);
  scene.add(sun);

  function resize() {
    const w = host.clientWidth || 1;
    const h = host.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const halfFov = THREE.MathUtils.degToRad(camera.fov / 2);
    const want = w < 720 ? 9.5 : 15;
    const d = Math.min(46, Math.max(10, want / (2 * Math.tan(halfFov) * camera.aspect)));
    camera.position.set(d * 0.18, d * 0.16, d);
    camera.lookAt(0, 1.1, 0);
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);

  let visible = true;
  let running = true;
  const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
  io.observe(host);

  const render = () => renderer.render(scene, camera);
  let t0 = performance.now();
  gsap.ticker.add(() => {
    if (!running || !visible) return;
    const t = (performance.now() - t0) / 1000;
    if (!reducedMotion) trainBody.position.y = Math.sin(t * 9) * 0.015;
    render();
  });

  if (reducedMotion) {
    render();
    running = false;
  } else {
    trainBody.position.x = -40;
    const tl = gsap.timeline({ delay: 0.3 });
    tl.to(trainBody.position, { x: 0, duration: 1.7, ease: 'power3.out' })
      .to(trainBody.rotation, { z: -0.05, duration: 0.18, ease: 'power2.out' }, '-=0.35')
      .to(trainBody.rotation, { z: 0, duration: 1.1, ease: 'elastic.out(1.2, 0.25)' })
      .to(train.scale, { x: 0.97, duration: 0.12, yoyo: true, repeat: 1, ease: 'power1.inOut' }, '-=1.2');
  }

  host.classList.add('ready');
  return {
    replay() {
      if (reducedMotion) return;
      gsap.fromTo(trainBody.position, { x: -40 }, { x: 0, duration: 1.4, ease: 'power3.out' });
    },
  };
}
