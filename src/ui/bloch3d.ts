/**
 * Figure 4 in 3D: one WebGL canvas, one viewport per qubit (scissor test), all spheres
 * sharing one orientation that the reader can drag. Mapping to scene axes:
 *   Bloch x → three +z (towards the viewer), Bloch y → three +x, Bloch z (|0⟩) → three +y.
 */
import * as THREE from 'three';

export interface BlochGroup {
  setVectors(v: [number, number, number][]): void;
  dispose(): void;
}

function labelSprite(text: string, color: string): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.font = '500 34px "JetBrains Mono", Consolas, monospace';
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 64, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.set(0.5, 0.25, 1);
  return s;
}

function buildSphere(): { group: THREE.Group; arrow: THREE.Group; tip: THREE.Mesh; trail: THREE.Line } {
  const group = new THREE.Group();
  const lineMat = (o: number, color = 0xe4e1d9) => new THREE.LineBasicMaterial({ color, transparent: true, opacity: o, depthWrite: false });
  const circle = (r: number, y: number, o: number, rotX = 0, rotZ = 0) => {
    const pts = Array.from({ length: 97 }, (_, i) => {
      const a = (i / 96) * Math.PI * 2;
      return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    });
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat(o));
    l.rotation.set(rotX, 0, rotZ);
    return l;
  };
  // glass shell
  group.add(new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.MeshPhysicalMaterial({
    color: 0x6fd3ff, transparent: true, opacity: 0.06, roughness: 0.1, metalness: 0, depthWrite: false, side: THREE.DoubleSide,
  })));
  // equator + two meridians (bright), latitude rings (faint)
  group.add(circle(1, 0, 0.55));
  group.add(circle(1, 0, 0.25, Math.PI / 2));
  group.add(circle(1, 0, 0.25, Math.PI / 2, Math.PI / 2));
  for (const lat of [-0.6, -0.3, 0.3, 0.6]) group.add(circle(Math.cos(Math.asin(lat)), lat, 0.08));
  // axes
  const axis = (dir: THREE.Vector3) => new THREE.Line(new THREE.BufferGeometry().setFromPoints([dir.clone().multiplyScalar(-1.15), dir.clone().multiplyScalar(1.15)]), lineMat(0.25));
  group.add(axis(new THREE.Vector3(0, 1, 0)), axis(new THREE.Vector3(1, 0, 0)), axis(new THREE.Vector3(0, 0, 1)));
  const lab = (t: string, p: [number, number, number], col = '#9a978f') => {
    const s = labelSprite(t, col);
    s.position.set(...p);
    group.add(s);
  };
  lab('|0⟩', [0, 1.32, 0], '#6fd3ff');
  lab('|1⟩', [0, -1.32, 0], '#ffb347');
  lab('x', [0, 0, 1.34]);
  lab('y', [1.34, 0, 0]);
  // state vector: shaft + head + glowing tip
  const arrow = new THREE.Group();
  const amber = new THREE.MeshBasicMaterial({ color: 0xffb347 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1, 16), amber);
  shaft.position.y = 0.5;
  shaft.name = 'shaft';
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.18, 20), amber);
  head.name = 'head';
  arrow.add(shaft, head);
  group.add(arrow);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffd28a }));
  group.add(tip);
  // projection of the vector onto the equator (helps reading the phase)
  const trail = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineDashedMaterial({ color: 0xffb347, dashSize: 0.06, gapSize: 0.05, transparent: true, opacity: 0.6 }));
  group.add(trail);
  return { group, arrow, tip, trail };
}

export function createBlochGroup(canvas: HTMLCanvasElement, n: number): BlochGroup {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setScissorTest(true);
  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight(0xffffff, 0.8));
  const key = new THREE.DirectionalLight(0xffffff, 1.2);
  key.position.set(2, 3, 4);
  scene.add(key);
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 20);
  camera.position.set(0, 0.8, 5.4);
  camera.lookAt(0, 0, 0);
  const spheres = Array.from({ length: n }, () => {
    const s = buildSphere();
    scene.add(s.group);
    return s;
  });
  const target: THREE.Vector3[] = spheres.map(() => new THREE.Vector3(0, 1, 0));
  const current: THREE.Vector3[] = spheres.map(() => new THREE.Vector3(0, 1, 0));
  let yaw = -0.5, pitch = 0.18, drag: { x: number; y: number } | null = null, idle = true;

  canvas.addEventListener('pointerdown', (e) => {
    drag = { x: e.clientX, y: e.clientY };
    idle = false;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    yaw += (e.clientX - drag.x) * 0.01;
    pitch = Math.max(-1.2, Math.min(1.2, pitch + (e.clientY - drag.y) * 0.01));
    drag = { x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener('pointerup', () => (drag = null));

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let visible = true, raf = 0;
  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible && !raf) raf = requestAnimationFrame(frame);
  });
  io.observe(canvas);

  const up = new THREE.Vector3(0, 1, 0);
  let last = performance.now();
  function frame(): void {
    raf = 0;
    const now = performance.now(), dt = Math.min(0.5, (now - last) / 1000);
    last = now;
    if (!visible) return;
    raf = requestAnimationFrame(frame);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.floor(w * renderer.getPixelRatio())) renderer.setSize(w, h, false);
    if (idle && !reduced) yaw += 0.18 * dt;
    const k = 1 - Math.exp(-dt * 8); // frame-rate independent easing
    const cell = w / n;
    camera.aspect = cell / h;
    camera.updateProjectionMatrix();
    spheres.forEach((s, i) => {
      current[i].lerp(target[i], k);
      const v = current[i];
      const len = v.length();
      s.group.rotation.set(pitch, yaw, 0);
      s.arrow.visible = len > 0.04;
      if (s.arrow.visible) {
        const dir = v.clone().normalize();
        s.arrow.quaternion.setFromUnitVectors(up, dir);
        const shaft = s.arrow.getObjectByName('shaft')!, head = s.arrow.getObjectByName('head')!;
        const L = Math.max(0.001, len - 0.16);
        shaft.scale.y = L;
        shaft.position.y = L / 2;
        head.position.y = L + 0.08;
      }
      s.tip.position.copy(v);
      s.tip.scale.setScalar(len > 0.04 ? 1 : 0.7);
      (s.trail.geometry as THREE.BufferGeometry).setFromPoints([v, new THREE.Vector3(v.x, 0, v.z)]);
      s.trail.computeLineDistances();
      // render only this sphere in its own viewport
      spheres.forEach((o, j) => (o.group.visible = j === i));
      renderer.setViewport(i * cell, 0, cell, h);
      renderer.setScissor(i * cell, 0, cell, h);
      renderer.render(scene, camera);
    });
  }
  raf = requestAnimationFrame(frame);

  return {
    setVectors(v) {
      v.forEach(([bx, by, bz], i) => target[i]?.set(by, bz, bx));
    },
    dispose() {
      cancelAnimationFrame(raf);
      io.disconnect();
      renderer.dispose();
    },
  };
}
