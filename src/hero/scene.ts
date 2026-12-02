/**
 * Full-page WebGL scene: the cryostat stays fixed behind the page and the camera
 * descends through its stages as the reader scrolls (setProgress). The 5-qubit chip
 * at the bottom is driven by the simulator (setQubits / pulse).
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { createMaterials } from './materials';
import { buildFridge, qubitPosition, N_QUBITS, CHIP_TOP, STAGES } from './fridge';

export { STAGES };

export interface QubitVisual {
  p1: number;
  bloch: [number, number, number];
}

export type Hit = { kind: 'stage'; id: string } | { kind: 'qubit'; q: number } | { kind: 'part'; id: string } | null;

export interface SceneApi {
  /** Scroll position in "chapters": 0 = overview, 1…6 = stages, 7 = chip. Fractions interpolate. */
  setProgress(f: number): void;
  setQubits(v: QubitVisual[], correlations: number[][]): void;
  setNoise(level: number): void;
  /** 0 = normal, 1 = full alarm: red tint and a slow pulse (Mosca calculator says "too late"). */
  setAlert(level: number): void;
  setSelected(q: number | null): void;
  pulse(q: number): void;
  onHover(cb: (hit: Hit, x: number, y: number) => void): void;
  onPick(cb: (q: number) => void): void;
  /** Click on a component hotspot. */
  onPart(cb: (id: string) => void): void;
  /** Fly the camera to a component (null = back to the scroll path). */
  focusPart(id: string | null): void;
  /** component ids from the top of the instrument to the bottom (inspector tour order) */
  partOrder(): string[];
  setActive(active: boolean): void;
}

const COLD = new THREE.Color(0x6fd3ff), HOT = new THREE.Color(0xffb347);

/** Camera keyframes: what to look at, from how far, from which side and height. */
interface Key { ty: number; dist: number; az: number; h: number }
const KEYS: Key[] = [
  { ty: 0.7, dist: 0, az: 0.35, h: 0.55 }, //   0 overview (dist computed to fit)
  { ty: 3.25, dist: 4.4, az: 0.95, h: 1.55 }, // 1 300 K flange, from above
  { ty: 2.05, dist: 3.7, az: 1.65, h: 0.55 }, // 2 50 K
  { ty: 1.05, dist: 3.5, az: 2.35, h: 0.35 }, // 3 4 K (HEMTs)
  { ty: 0.12, dist: 3.3, az: 3.05, h: 0.3 }, //  4 still
  { ty: -0.7, dist: 3.0, az: 3.75, h: 0.22 }, // 5 cold plate / heat exchanger
  { ty: -1.45, dist: 2.7, az: 4.45, h: 0.05 }, // 6 mixing chamber, circulators
  { ty: CHIP_TOP, dist: 1.25, az: 5.25, h: 0.95 }, // 7 the chip
];

/** Grain, vignette and a touch of chromatic aberration. */
const FinishShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uAmount: { value: 0.0003 }, uAlert: { value: 0 } },
  vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime; uniform float uAmount; uniform float uAlert; varying vec2 vUv;
    float rand(vec2 co){ return fract(sin(dot(co, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){
      vec2 d = vUv - 0.5; float r2 = dot(d,d);
      vec2 off = d * uAmount * (1.0 + 8.0*r2);
      vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
      col *= mix(0.28, 1.0, smoothstep(0.9, 0.15, r2 * 1.5));
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      float pulse = 0.75 + 0.25 * sin(uTime * 3.0);
      col = mix(col, vec3(lum * 1.35, lum * 0.32, lum * 0.26) + vec3(0.06, 0.0, 0.0) * r2 * pulse, uAlert * 0.75);
      col += (rand(vUv * 917.0 + uTime) - 0.5) * 0.012;
      gl_FragColor = vec4(col, 1.0);
    }`,
};

function glowTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.18, 'rgba(255,255,255,0.55)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Dark photo studio with softboxes: what the gold actually reflects. */
function studioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const env = new THREE.Scene();
  env.background = new THREE.Color(0x050505);
  const box = (w: number, h: number, color: number, intensity: number, pos: [number, number, number], look: [number, number, number] = [0, 0, 0]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide }));
    m.position.set(...pos);
    m.lookAt(...look);
    env.add(m);
  };
  box(14, 3, 0xfff1dc, 1.8, [0, 9, 0]); //        overhead softbox
  box(2, 12, 0xffe2b8, 2.2, [8, 1, 3]); //        warm strip, right
  box(2, 12, 0xb9dcff, 1.6, [-8, 0, -2]); //      cool strip, left
  box(10, 1.2, 0xffffff, 1.2, [0, -1, -9]); //    back horizon line
  box(4, 4, 0xffd9a0, 0.8, [2, -7, 4]); //        bounce from below
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(env, 0.035).texture;
  pm.dispose();
  return tex;
}

export interface SceneOptions {
  /** Render inside an element (paper header) instead of the full window: fixed on the chip, slow orbit. */
  embedded?: boolean;
}

export function createScene(canvas: HTMLCanvasElement, reducedMotion: boolean, opts: SceneOptions = {}): SceneApi {
  const embedded = !!opts.embedded;
  const mobile = embedded || matchMedia('(max-width: 860px)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(mobile ? Math.min(window.devicePixelRatio, 1.5) : Math.min(Math.max(window.devicePixelRatio * 1.5, 1.5), 2));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.setClearColor(0x040506, 1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.environment = studioEnvironment(renderer);
  scene.environmentIntensity = 1.1;
  scene.fog = new THREE.FogExp2(0x040506, 0.035);
  {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const g = c.getContext('2d')!;
    const grd = g.createRadialGradient(300, 230, 10, 256, 256, 360);
    grd.addColorStop(0, '#15181d');
    grd.addColorStop(0.55, '#090a0d');
    grd.addColorStop(1, '#030405');
    g.fillStyle = grd;
    g.fillRect(0, 0, 512, 512);
    const bg = new THREE.CanvasTexture(c);
    bg.colorSpace = THREE.SRGBColorSpace;
    scene.background = bg;
  }

  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 80);

  /* ---- lights ---- */
  scene.add(new THREE.HemisphereLight(0x8fb0ff, 0x120a04, 0.25));
  const key = new THREE.DirectionalLight(0xfff0d8, 2.2);
  key.position.set(3.5, 9, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(mobile ? 1024 : 4096, mobile ? 1024 : 4096);
  key.shadow.radius = 3;
  Object.assign(key.shadow.camera, { left: -2.6, right: 2.6, top: 5, bottom: -3.4, near: 1, far: 20 });
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x7cc8ff, 1.3);
  rim.position.set(-5, -1, -5);
  scene.add(rim);
  if (!mobile && !new URLSearchParams(location.search).has('noarea')) {
    RectAreaLightUniformsLib.init();
    const strip = (color: number, intensity: number, w: number, h: number, pos: [number, number, number]) => {
      const l = new THREE.RectAreaLight(color, intensity, w, h);
      l.position.set(...pos);
      l.lookAt(0, 0.3, 0);
      scene.add(l);
    };
    strip(0xffe7c8, 6, 0.6, 7, [3.6, 1.2, 2.6]); //   warm vertical softbox, right
    strip(0xbcdcff, 5, 0.5, 7, [-3.4, 0.6, -2.2]); //  cool strip, back left
    strip(0xffffff, 2, 5, 1.2, [0, 6.5, 0.5]); //      overhead panel
  }
  const chipLight = new THREE.PointLight(0x6fd3ff, 0.25, 1.2, 2);
  chipLight.position.set(0, CHIP_TOP + 0.25, 0);
  scene.add(chipLight);

  /* ---- the instrument ---- */
  const M = createMaterials();
  const fridge = buildFridge(M);
  scene.add(fridge.group);

  /* ---- light shaft from above (fake volumetric) ---- */
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.4, 3.4, 11, 64, 1, true),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uColor: { value: new THREE.Color(0xffe6c0) }, uFade: { value: 1 } },
      vertexShader: /* glsl */ `varying float vH; varying vec3 vN; varying vec3 vV;
        void main(){ vH = uv.y; vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: /* glsl */ `uniform vec3 uColor; uniform float uFade; varying float vH; varying vec3 vN; varying vec3 vV;
        void main(){ float edge = pow(1.0 - abs(dot(vN, vV)), 2.0); float a = (1.0-edge) * smoothstep(0.0, 1.0, vH) * 0.05 * uFade; gl_FragColor = vec4(uColor, a); }`,
    }),
  );
  beam.position.y = 1.6;
  scene.add(beam);
  {
    // light pool on the floor below the instrument
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d')!;
    const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    grd.addColorStop(0, 'rgba(255,226,184,0.55)');
    grd.addColorStop(0.4, 'rgba(255,226,184,0.12)');
    grd.addColorStop(1, 'rgba(255,226,184,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 256, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 }));
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = -4.3;
    scene.add(pool);
  }

  /* ---- outer vacuum can: a ghost shell, only visible from far away (x-ray view) ---- */
  const ovc = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uFade: { value: 1 }, uColor: { value: new THREE.Color(0x9fc9ff) } },
    vertexShader: /* glsl */ `varying vec3 vN; varying vec3 vV; varying float vY;
      void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); vY = position.y; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `uniform float uFade; uniform vec3 uColor; varying vec3 vN; varying vec3 vV; varying float vY;
      void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 3.0); gl_FragColor = vec4(uColor, f * 0.16 * uFade); }`,
  });
  const can = new THREE.Mesh(new THREE.CylinderGeometry(2.12, 2.12, 6.0, 96, 1, true), ovc);
  can.position.y = 0.2;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(2.12, 96, 32, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), ovc);
  dome.position.y = -2.8;
  dome.scale.y = 0.45;
  scene.add(can, dome);
  const rimMat = new THREE.MeshBasicMaterial({ color: 0x9fc9ff, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false });
  const rimTop = new THREE.Mesh(new THREE.TorusGeometry(2.12, 0.006, 6, 160), rimMat);
  rimTop.rotation.x = Math.PI / 2;
  rimTop.position.y = 3.2;
  const rimBot = rimTop.clone();
  rimBot.position.y = -2.8;
  scene.add(rimTop, rimBot);

  /* ---- dust in the light ---- */
  const N_P = mobile ? 120 : 260;
  const pGeom = new THREE.BufferGeometry();
  const pPos = new Float32Array(N_P * 3), pSeed = new Float32Array(N_P);
  // the shaft widens from r≈0.4 at the top (y≈7) to r≈3.4 at the bottom (y≈-3.9): stay well inside it
  const shaftR = (y: number) => 0.4 + ((7.1 - y) / 11) * 3.0;
  for (let i = 0; i < N_P; i++) {
    const y = 2.2 + Math.random() * 3.6, r = Math.sqrt(Math.random()) * shaftR(y) * 0.55, a = Math.random() * Math.PI * 2;
    pPos.set([Math.cos(a) * r, y, Math.sin(a) * r], i * 3);
    pSeed[i] = Math.random() * 1000;
  }
  pGeom.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const glow = glowTexture();
  const particles = new THREE.Points(pGeom, new THREE.PointsMaterial({ size: 0.012, map: glow, color: 0xffe2b8, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, fog: true }));
  scene.add(particles);

  /* ---- qubits: glow, Bloch needle, selection ring, hit target, couplings ---- */
  const qubits = Array.from({ length: N_QUBITS }, (_, q) => {
    const pos = qubitPosition(q);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: COLD.clone(), transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.position.copy(pos).setY(pos.y + 0.012);
    halo.scale.setScalar(0.085);
    const needle = new THREE.Line(new THREE.BufferGeometry().setFromPoints([pos, pos]), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }));
    const sel = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.0025, 8, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 }));
    sel.position.copy(pos).setY(pos.y + 0.004);
    sel.rotation.x = Math.PI / 2;
    const hit = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }));
    hit.position.copy(pos);
    hit.userData = { kind: 'qubit', q };
    scene.add(halo, needle, sel, hit);
    return { halo, needle, sel, hit, pos };
  });
  const links: THREE.Line[][] = [];
  for (let a = 0; a < N_QUBITS; a++) {
    links[a] = [];
    for (let b = a + 1; b < N_QUBITS; b++) {
      const pa = qubits[a].pos, pb = qubits[b].pos;
      const mid = pa.clone().add(pb).multiplyScalar(0.5).setY(CHIP_TOP + 0.07);
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(new THREE.QuadraticBezierCurve3(pa, mid, pb).getPoints(32)),
        new THREE.LineBasicMaterial({ color: 0xffd28a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      scene.add(line);
      links[a][b] = line;
    }
  }

  /* ---- control pulses (microwave drive travelling down the coax) ---- */
  const pulses: { sprite: THREE.Sprite; curve: THREE.CatmullRomCurve3; t0: number; dur: number; size: number }[] = [];
  const SIGNAL = new THREE.Color(0x8fdcff);
  let nextSignal = 0;
  /** ambient traffic: faint signals travelling down ordinary coax lines while the fridge 'runs' */
  function ambientSignal(now: number): void {
    if (reducedMotion || now < nextSignal || !fridge.signalPaths.length) return;
    nextSignal = now + 450 + Math.random() * 500;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: SIGNAL, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
    scene.add(sprite);
    pulses.push({ sprite, curve: fridge.signalPaths[Math.floor(Math.random() * fridge.signalPaths.length)], t0: now, dur: 2600 + Math.random() * 1200, size: 0.045 });
  }
  function pulse(q: number): void {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: HOT, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    sprite.scale.setScalar(0.22);
    scene.add(sprite);
    pulses.push({ sprite, curve: fridge.controlPaths[q], t0: performance.now(), dur: 1400, size: 0.22 });
  }

  /* ---- post-processing ---- */
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: mobile ? 2 : 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  let aoPass: GTAOPass | null = null;
  const qs = new URLSearchParams(location.search);
  if (!mobile && !qs.has('noao')) {
    const ao = new GTAOPass(scene, camera, 1, 1);
    ao.updateGtaoMaterial({ radius: 0.12, distanceExponent: 1.4, thickness: 0.6, scale: 1.0, samples: 16 });
    ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
    ao.blendIntensity = 0.85;
    aoPass = ao;
    composer.addPass(ao);
  }
  // no depth of field: the instrument should read sharp at every stage
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.22, 0.3, 0.97);
  composer.addPass(bloom);
  const finish = new ShaderPass(FinishShader);
  composer.addPass(finish);
  if (!mobile) composer.addPass(new SMAAPass());
  composer.addPass(new OutputPass());

  /* ---- camera rig ---- */
  let progress = 0, overviewDist = 14;
  let focus: { id: string; pos: THREE.Vector3 } | null = null;
  const target = new THREE.Vector3(0, KEYS[0].ty, 0);
  const desiredT = target.clone();
  const cam = { dist: 14, az: KEYS[0].az, h: KEYS[0].h };
  const desired = { ...cam };
  const mouse = new THREE.Vector2();
  const smooth = (x: number) => x * x * (3 - 2 * x);

  function keyAt(f: number): Key {
    const i = Math.max(0, Math.min(KEYS.length - 1, Math.floor(f)));
    const j = Math.min(KEYS.length - 1, i + 1);
    const t = smooth(Math.max(0, Math.min(1, f - i)));
    const a = { ...KEYS[i], dist: KEYS[i].dist || overviewDist }, b = { ...KEYS[j], dist: KEYS[j].dist || overviewDist };
    return { ty: THREE.MathUtils.lerp(a.ty, b.ty, t), dist: THREE.MathUtils.lerp(a.dist, b.dist, t), az: THREE.MathUtils.lerp(a.az, b.az, t), h: THREE.MathUtils.lerp(a.h, b.h, t) };
  }
  function applyProgress(): void {
    if (focus) {
      const p = focus.pos;
      desiredT.copy(p);
      const r = Math.hypot(p.x, p.z);
      // look at the part from outside the instrument, along its radius, so rods and cables
      // in front of it do not fill the view
      desired.dist = Math.max(1.5, 2.4 - r);
      if (r > 0.15) desired.az = nearestAngle(Math.atan2(p.x, p.z), cam.az);
      desired.h = 0.55;
      return;
    }
    const k = keyAt(progress);
    desiredT.set(0, k.ty, 0);
    desired.dist = k.dist;
    desired.az = k.az;
    desired.h = k.h;
  }
  /** Equivalent angle closest to `ref`, so the camera never spins the long way round. */
  function nearestAngle(a: number, ref: number): number {
    const TAU = Math.PI * 2;
    return a + Math.round((ref - a) / TAU) * TAU;
  }

  function resize(): void {
    const w = embedded ? canvas.clientWidth : window.innerWidth, h = embedded ? canvas.clientHeight : window.innerHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    camera.aspect = w / h;
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    overviewDist = Math.max(5.8 / tanHalf, 2.6 / (tanHalf * camera.aspect));
    // on wide screens the text column is on the left: push the instrument to the right
    if (w > 860) camera.setViewOffset(w, h, -w * (embedded ? 0.22 : 0.2), 0, w, h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    applyProgress();
  }
  if (embedded) {
    progress = KEYS.length - 1;
    new ResizeObserver(resize).observe(canvas);
  } else window.addEventListener('resize', resize);
  resize();
  Object.assign(cam, desired);
  target.copy(desiredT);

  /* ---- picking (the canvas sits behind the page; only bare areas reach it) ---- */
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  // component hotspots: an invisible hit sphere plus a faint marker that appears up close
  const hotGeom = new THREE.SphereGeometry(0.1, 10, 8);
  const hotMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });
  const markers = fridge.parts.map((pt) => {
    const hit = new THREE.Mesh(hotGeom, hotMat);
    hit.position.copy(pt.pos);
    hit.userData = { kind: 'part', id: pt.id };
    const mark = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xffd9a0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
    mark.position.copy(pt.pos);
    mark.scale.setScalar(0.06);
    scene.add(hit, mark);
    return { id: pt.id, hit, mark };
  });
  let hoverPart: string | null = null;
  const pickables: THREE.Object3D[] = [...fridge.plates, ...qubits.map((q) => q.hit), ...markers.map((m) => m.hit)];
  let hoverCb: (hit: Hit, x: number, y: number) => void = () => {};
  let pickCb: (q: number) => void = () => {};
  let partCb: (id: string) => void = () => {};
  const PART_RANGE = 4.2;
  const hitAt = (ev: PointerEvent | MouseEvent): Hit => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(pickables, false);
    // nearest hit wins, except that qubits (tiny) beat the plate they sit on
    const pref = hits.find((h) => h.object.userData.kind === 'qubit');
    // a component is only clickable when its marker is visible, i.e. when the camera is close
    const visible = hits.filter((h) => h.object.userData.kind !== 'part' || h.distance < PART_RANGE);
    return ((pref ?? visible[0])?.object.userData as Hit) ?? null;
  };
  window.addEventListener('pointermove', (ev) => {
    mouse.set((ev.clientX / window.innerWidth) * 2 - 1, (ev.clientY / window.innerHeight) * 2 - 1);
    if (ev.target !== canvas) return hoverCb(null, 0, 0);
    if (drag) {
      const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y, now = performance.now();
      const dt = Math.max(8, now - drag.t);
      userAz -= dx * 0.006;
      userH = Math.max(-0.35, Math.min(0.5, userH + dy * 0.003));
      // keep a smoothed angular velocity (rad/ms) for the release fling
      velAz = velAz * 0.6 + (-dx * 0.006 / dt) * 0.4;
      drag.travel += Math.abs(dx) + Math.abs(dy);
      drag.x = ev.clientX;
      drag.y = ev.clientY;
      drag.t = now;
      if (drag.travel > 6) drag.moved = true;
      lastInteraction = now;
      return hoverCb(null, 0, 0);
    }
    const hit = hitAt(ev);
    hoverPart = hit?.kind === 'part' ? hit.id : null;
    canvas.style.cursor = hit?.kind === 'qubit' || hit?.kind === 'part' ? 'pointer' : '';
    hoverCb(hit, ev.clientX, ev.clientY);
  });
  // drag to orbit around the instrument
  let drag: { x: number; y: number; t: number; travel: number; moved: boolean } | null = null;
  let userAz = 0, userH = 0, velAz = 0, lastInteraction = -1e9;
  canvas.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0) return;
    drag = { x: ev.clientX, y: ev.clientY, t: performance.now(), travel: 0, moved: false };
    velAz = 0;
    canvas.setPointerCapture(ev.pointerId);
    canvas.classList.add('dragging');
  });
  const endDrag = (ev: PointerEvent) => {
    drag = null;
    canvas.classList.remove('dragging');
    if (canvas.hasPointerCapture(ev.pointerId)) canvas.releasePointerCapture(ev.pointerId);
    lastInteraction = performance.now();
  };
  // touch: when the gesture turns into a page scroll the browser cancels the pointer
  canvas.addEventListener('pointercancel', (ev) => {
    velAz = 0;
    endDrag(ev);
  });
  // keyboard: arrows orbit when the instrument has focus
  canvas.tabIndex = 0;
  canvas.addEventListener('keydown', (ev) => {
    const step = { ArrowLeft: 0.18, ArrowRight: -0.18 }[ev.key as 'ArrowLeft' | 'ArrowRight'];
    if (step === undefined) return;
    ev.preventDefault();
    userAz += step;
    lastInteraction = performance.now();
  });
  canvas.addEventListener('pointerup', (ev) => {
    const wasDrag = drag?.moved;
    endDrag(ev);
    if (wasDrag) return;
    const hit = hitAt(ev);
    if (hit?.kind === 'qubit') pickCb(hit.q);
    else if (hit?.kind === 'part') partCb(hit.id);
  });

  /* ---- loop ---- */
  let noise = 0, active = true, selected: number | null = null;
  let alert = 0, alertTarget = 0;
  const t0 = performance.now();
  let lastT = 0;
  const tmp = new THREE.Vector3();
  function frame(): void {
    if (!active) return;
    requestAnimationFrame(frame);
    const t = (performance.now() - t0) / 1000;
    const dtF = Math.min(0.5, t - lastT);
    lastT = t;
    const ease = reducedMotion ? 1 : 1 - Math.exp(-dtF * 3.7); // ≈ 0.06 per frame at 60 fps, same speed at any frame rate

    target.lerp(desiredT, ease);
    cam.dist += (desired.dist - cam.dist) * ease;
    cam.az += (desired.az - cam.az) * ease;
    cam.h += (desired.h - cam.h) * ease;
    const drift = reducedMotion || drag ? 0 : Math.sin(t * 0.15) * 0.05 + mouse.x * 0.04;
    const az = cam.az + drift + userAz;
    const hOff = (cam.h + userH) * cam.dist * 0.35 - (reducedMotion ? 0 : mouse.y * 0.15 * cam.dist * 0.1);
    camera.position.set(target.x + Math.sin(az) * cam.dist, target.y + hOff, target.z + Math.cos(az) * cam.dist);
    if (embedded && !drag && !reducedMotion) userAz += 0.0012; // slow turntable
    else if (!drag) {
      // fling: keep turning after release and slow down (time-based, frame-rate independent)
      if (Math.abs(velAz) > 1e-5) {
        userAz += velAz * dtF * 1000;
        velAz *= Math.exp(-dtF * 4);
      }
      // after 2.5 s without interaction, glide back to the scripted camera path
      if (performance.now() - lastInteraction > 2500) {
        const k = 1 - Math.exp(-dtF * 0.9);
        userAz -= userAz * k;
        userH -= userH * k;
      }
    }
    // hotspot markers: only near the camera, brighter on hover / focus
    for (const m of markers) {
      const d = camera.position.distanceTo(m.mark.position);
      const on = m.id === hoverPart || m.id === focus?.id;
      const want = on ? 0.7 : THREE.MathUtils.smoothstep(4.2 - d, 0, 1.6) * (0.35 + 0.15 * Math.sin(t * 2 + m.mark.position.y * 3));
      m.mark.material.opacity += (want - m.mark.material.opacity) * 0.12;
      m.mark.scale.setScalar(on ? 0.075 : 0.05);
    }
    ovc.uniforms.uFade.value = THREE.MathUtils.smoothstep(cam.dist, 7, 13);
    rimMat.opacity = 0.12 * ovc.uniforms.uFade.value;
    if (aoPass) aoPass.enabled = cam.dist < 6;
    if (noise > 0 && !reducedMotion) camera.position.x += Math.sin(t * 47) * noise * 0.006 * cam.dist;
    camera.lookAt(target);
    // the light shaft is only seen from outside; inside it would wash the image out
    (beam.material as THREE.ShaderMaterial).uniforms.uFade.value = THREE.MathUtils.smoothstep(cam.dist, 4.2, 8);
    bloom.strength = THREE.MathUtils.lerp(0.1, 0.22, THREE.MathUtils.smoothstep(cam.dist, 1.5, 6));
    renderer.toneMappingExposure = THREE.MathUtils.lerp(0.82, 1.1, THREE.MathUtils.smoothstep(cam.dist, 1.2, 5));
    // dust only reads well from afar; up close the sprites would balloon into a haze
    (particles.material as THREE.PointsMaterial).opacity = 0.22 * THREE.MathUtils.smoothstep(cam.dist, 3.2, 6);
    finish.uniforms.uTime.value = t % 100;
    alert += (alertTarget - alert) * 0.05;
    finish.uniforms.uAlert.value = alert;
    finish.uniforms.uAmount.value = 0.0003 + noise * 0.02 + alert * 0.004;

    if (!reducedMotion) {
      const arr = pGeom.attributes.position.array as Float32Array;
      const speed = 0.0018 + noise * 0.02;
      for (let i = 0; i < N_P; i++) {
        arr[i * 3 + 1] -= speed;
        arr[i * 3] += Math.sin(t * 0.7 + pSeed[i]) * (0.0006 + noise * 0.01);
        if (arr[i * 3 + 1] < 2.2) arr[i * 3 + 1] = 5.8;
      }
      pGeom.attributes.position.needsUpdate = true;
    }
    ambientSignal(performance.now());
    for (let i = pulses.length - 1; i >= 0; i--) {
      const p = pulses[i];
      const u = (performance.now() - p.t0) / p.dur;
      if (u >= 1) {
        scene.remove(p.sprite);
        p.sprite.material.dispose();
        pulses.splice(i, 1);
        continue;
      }
      p.curve.getPointAt(u * u * (3 - 2 * u), tmp);
      p.sprite.position.copy(tmp);
      p.sprite.scale.setScalar(p.size === 0.22 ? 0.08 + 0.14 * (1 - u) : p.size);
    }
    qubits.forEach((qb, q) => {
      const m = qb.sel.material as THREE.MeshBasicMaterial;
      m.opacity += ((selected === q ? 0.9 : 0) - m.opacity) * 0.15;
      qb.sel.rotation.z = t * 0.8;
    });
    composer.render();
  }
  frame();

  return {
    setProgress(f) {
      progress = Math.max(0, Math.min(KEYS.length - 1, f));
      applyProgress();
    },
    setQubits(v, corr) {
      v.forEach((s, q) => {
        const qb = qubits[q];
        const col = COLD.clone().lerp(HOT, s.p1);
        qb.halo.material.color.copy(col);
        qb.halo.scale.setScalar(0.05 + 0.035 * Math.hypot(...s.bloch));
        const [bx, by, bz] = s.bloch;
        qb.needle.geometry.setFromPoints([qb.pos, qb.pos.clone().add(new THREE.Vector3(bx, bz, -by).multiplyScalar(0.07))]);
      });
      for (let a = 0; a < N_QUBITS; a++)
        for (let b = a + 1; b < N_QUBITS; b++) (links[a][b].material as THREE.LineBasicMaterial).opacity = Math.min(1, (corr[a]?.[b] ?? 0) * 0.95);
      const mean = v.reduce((s, x) => s + x.p1, 0) / v.length;
      chipLight.color.copy(COLD.clone().lerp(HOT, mean));
    },
    setNoise(level) {
      noise = level;
    },
    setAlert(level) {
      alertTarget = Math.max(0, Math.min(1, level));
    },
    setSelected(q) {
      selected = q;
    },
    pulse,
    onHover(cb) {
      hoverCb = cb;
    },
    onPick(cb) {
      pickCb = cb;
    },
    onPart(cb) {
      partCb = cb;
    },
    partOrder() {
      const seen = new Set<string>();
      return [...fridge.parts].sort((a, b) => b.pos.y - a.pos.y).map((x) => x.id).filter((id) => !seen.has(id) && !!seen.add(id));
    },
    focusPart(id) {
      const p = id ? fridge.parts.find((x) => x.id === id) : undefined;
      focus = p ? { id: p.id, pos: p.pos } : null;
      applyProgress();
    },
    setActive(a) {
      const wasActive = active;
      active = a;
      if (a && !wasActive) frame();
    },
  };
}
