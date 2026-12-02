/**
 * Procedural model of a dilution-refrigerator "chandelier" with a 5-qubit sample box.
 * Proportions and parts follow the typical layout of superconducting-qubit setups
 * (stage plates, support rods and G10 standoffs, semi-rigid coax with attenuators at
 * each stage, circulators and a sample holder on the mixing chamber). It is an
 * illustration — not a model of any specific instrument.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { chipQubitUV, type Materials } from './materials';

export interface Stage {
  id: string;
  y: number;
  r: number;
  th: number;
}

export const STAGES: Stage[] = [
  { id: 'rt', y: 3.25, r: 1.78, th: 0.18 },
  { id: 'pt1', y: 2.2, r: 1.58, th: 0.1 },
  { id: 'pt2', y: 1.2, r: 1.42, th: 0.1 },
  { id: 'still', y: 0.3, r: 1.22, th: 0.09 },
  { id: 'cp', y: -0.52, r: 1.06, th: 0.08 },
  { id: 'mxc', y: -1.3, r: 0.94, th: 0.09 },
];

export const N_QUBITS = 5;
export const CHIP_SIZE = 0.42;
export const CHIP_TOP = -2.353;
export const SAMPLE_Y = -2.33;

export function qubitPosition(q: number): THREE.Vector3 {
  const [u, v] = chipQubitUV(q, N_QUBITS);
  return new THREE.Vector3((u - 0.5) * CHIP_SIZE, CHIP_TOP + 0.004, -(v - 0.5) * CHIP_SIZE);
}

export interface Fridge {
  group: THREE.Group;
  plates: THREE.Mesh[];
  chip: THREE.Mesh;
  /** Full path of each qubit's control line, from room temperature to the qubit. */
  controlPaths: THREE.CatmullRomCurve3[];
  /** Named components for the inspector (hover / click). */
  parts: Part[];
  /** a sample of ordinary coax lines, for ambient signal animation */
  signalPaths: THREE.CatmullRomCurve3[];
}

export interface Part {
  id: string;
  pos: THREE.Vector3;
}

type Batch = Map<THREE.Material, THREE.BufferGeometry[]>;

export function buildFridge(M: Materials): Fridge {
  const group = new THREE.Group();
  const batch: Batch = new Map();
  const m4 = new THREE.Matrix4();
  const q4 = new THREE.Quaternion();
  const UP = new THREE.Vector3(0, 1, 0);

  const add = (geom: THREE.BufferGeometry, mat: THREE.Material, matrix?: THREE.Matrix4) => {
    if (matrix) geom.applyMatrix4(matrix);
    if (!batch.has(mat)) batch.set(mat, []);
    batch.get(mat)!.push(geom);
  };
  const at = (x: number, y: number, z: number, rotX = 0, rotY = 0, rotZ = 0, s = 1) =>
    m4.compose(new THREE.Vector3(x, y, z), q4.setFromEuler(new THREE.Euler(rotX, rotY, rotZ)), new THREE.Vector3(s, s, s)).clone();
  /** Cylinder between two points. */
  const strut = (a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material, seg = 12) => {
    const dir = b.clone().sub(a);
    const g = new THREE.CylinderGeometry(r, r, dir.length(), seg, 1);
    const m = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize()), new THREE.Vector3(1, 1, 1));
    add(g, mat, m);
  };
  const hex = (x: number, y: number, z: number, r: number, h: number, mat: THREE.Material) =>
    add(new THREE.CylinderGeometry(r, r, h, 6), mat, at(x, y, z, 0, Math.PI / 6));

  /* ------------------------------------------------------------------ */
  /* Stage plates: lathe-turned discs with chamfered edges               */
  /* ------------------------------------------------------------------ */
  const plates: THREE.Mesh[] = [];
  STAGES.forEach((s, i) => {
    const c = Math.min(0.025, s.th * 0.3), h = s.th / 2, ri = 0.13;
    const profile = [
      new THREE.Vector2(ri, -h), new THREE.Vector2(s.r - c, -h), new THREE.Vector2(s.r, -h + c),
      new THREE.Vector2(s.r, h - c), new THREE.Vector2(s.r - c, h), new THREE.Vector2(ri + 0.02, h),
      new THREE.Vector2(ri, h - 0.02), new THREE.Vector2(ri, -h),
    ];
    const plate = new THREE.Mesh(new THREE.LatheGeometry(profile, 128), i === 0 ? M.steelFlange : M.goldPlate);
    plate.position.y = s.y;
    plate.castShadow = plate.receiveShadow = true;
    plate.userData = { kind: 'stage', id: s.id };
    group.add(plate);
    plates.push(plate);

    // engraved ring + bolt circle on the top face
    add(new THREE.TorusGeometry(s.r - 0.12, 0.006, 6, 128), i === 0 ? M.steel : M.gold, at(0, s.y + h + 0.001, 0, Math.PI / 2));
    const nb = Math.round(s.r * 26);
    for (let k = 0; k < nb; k++) {
      const a = (k / nb) * Math.PI * 2;
      hex(Math.cos(a) * (s.r - 0.06), s.y + h + 0.012, Math.sin(a) * (s.r - 0.06), 0.017, 0.024, i === 0 ? M.steel : M.steel);
    }
    // a second, inner bolt circle that holds the centre insert
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2 + 0.1;
      hex(Math.cos(a) * 0.3, s.y + h + 0.01, Math.sin(a) * 0.3, 0.013, 0.02, M.steel);
    }

    const next = STAGES[i + 1];
    if (!next) return;
    const yTop = s.y - h, yBot = next.y + next.th / 2;
    const rr = Math.min(s.r, next.r);
    // gold-plated threaded rods with nuts at both ends
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
      const x = Math.cos(a) * rr * 0.9, z = Math.sin(a) * rr * 0.9;
      strut(new THREE.Vector3(x, yTop, z), new THREE.Vector3(x, yBot, z), 0.026, i === 0 ? M.steel : M.goldThread, 14);
      hex(x, yTop - 0.02, z, 0.045, 0.04, M.steel);
      hex(x, yBot + 0.02, z, 0.045, 0.04, M.steel);
      for (let t = 1; t < 6; t++) add(new THREE.TorusGeometry(0.027, 0.004, 4, 16), M.gold, at(x, yTop + ((yBot - yTop) * t) / 6, z, Math.PI / 2));
    }
    // G10 fibreglass standoffs (thermal isolation)
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + 0.55;
      const x = Math.cos(a) * rr * 0.72, z = Math.sin(a) * rr * 0.72;
      strut(new THREE.Vector3(x, yTop, z), new THREE.Vector3(x, yBot, z), 0.06, M.g10, 20);
      add(new THREE.CylinderGeometry(0.085, 0.085, 0.035, 20), M.steel, at(x, yTop - 0.018, z));
      add(new THREE.CylinderGeometry(0.085, 0.085, 0.035, 20), M.steel, at(x, yBot + 0.018, z));
    }
    // braided copper thermal strap
    if (i >= 2) {
      const a = 3.75;
      const pA = new THREE.Vector3(Math.cos(a) * rr * 0.45, yTop - 0.04, Math.sin(a) * rr * 0.45);
      const pB = new THREE.Vector3(Math.cos(a + 0.2) * rr * 0.45, yBot + 0.04, Math.sin(a + 0.2) * rr * 0.45);
      const mid = pA.clone().lerp(pB, 0.5).add(new THREE.Vector3(Math.cos(a) * 0.18, 0, Math.sin(a) * 0.18));
      const strap = new THREE.CatmullRomCurve3([pA, mid, pB]);
      add(new THREE.TubeGeometry(strap, 40, 0.028, 8, false), M.copperDull);
      for (let t = 0; t < 30; t++) {
        const p = strap.getPointAt(t / 30);
        add(new THREE.TorusGeometry(0.03, 0.006, 4, 10), M.copper, at(p.x, p.y, p.z, Math.PI / 2, 0, t * 0.6));
      }
    }
  });

  /* ------------------------------------------------------------------ */
  /* Room-temperature flange: vacuum ports, feedthroughs                 */
  /* ------------------------------------------------------------------ */
  const top = STAGES[0];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + 0.3;
    const x = Math.cos(a) * 1.25, z = Math.sin(a) * 1.25;
    const y0 = top.y + top.th / 2;
    add(new THREE.CylinderGeometry(0.11, 0.11, 0.38, 28), M.steel, at(x, y0 + 0.19, z));
    add(new THREE.CylinderGeometry(0.17, 0.17, 0.045, 28), M.steelFlange, at(x, y0 + 0.4, z));
    add(new THREE.TorusGeometry(0.15, 0.012, 8, 28), M.steel, at(x, y0 + 0.43, z, Math.PI / 2));
  }
  // central pumping line
  add(new THREE.CylinderGeometry(0.2, 0.2, 0.7, 36), M.steel, at(0, top.y + 0.42, 0));
  add(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 36), M.steelFlange, at(0, top.y + 0.8, 0));

  /* ------------------------------------------------------------------ */
  /* Dilution unit: still pot, heat-exchanger coil, mixing chamber       */
  /* ------------------------------------------------------------------ */
  const still = STAGES[3], cp = STAGES[4], mxc = STAGES[5];
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + 1.1;
    strut(new THREE.Vector3(Math.cos(a) * 0.2, top.y, Math.sin(a) * 0.2), new THREE.Vector3(Math.cos(a) * 0.2, mxc.y, Math.sin(a) * 0.2), 0.014, M.steel, 8);
  }
  add(new THREE.CylinderGeometry(0.26, 0.26, 0.34, 40), M.steel, at(0.42, still.y - still.th / 2 - 0.17, 0.25));
  add(new THREE.CylinderGeometry(0.27, 0.27, 0.03, 40), M.steelFlange, at(0.42, still.y - still.th / 2 - 0.34, 0.25));
  const coil: THREE.Vector3[] = [];
  for (let t = 0; t <= 1; t += 1 / 400) {
    const a = t * Math.PI * 2 * 11;
    coil.push(new THREE.Vector3(Math.cos(a) * 0.32, THREE.MathUtils.lerp(cp.y - 0.08, mxc.y + 0.1, t), Math.sin(a) * 0.32));
  }
  add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coil), 1200, 0.012, 6, false), M.copper);
  add(new THREE.CylinderGeometry(0.19, 0.19, 0.26, 40), M.copper, at(-0.38, mxc.y + mxc.th / 2 + 0.13, -0.3));
  add(new THREE.CylinderGeometry(0.205, 0.205, 0.03, 40), M.gold, at(-0.38, mxc.y + mxc.th / 2 + 0.27, -0.3));

  /* ------------------------------------------------------------------ */
  /* Microwave components                                                */
  /* ------------------------------------------------------------------ */
  // HEMT amplifiers on the 4 K plate
  const pt2 = STAGES[2];
  for (let k = 0; k < 2; k++) {
    const a = 2.2 + k * 0.55;
    const x = Math.cos(a) * 0.85, z = Math.sin(a) * 0.85, y = pt2.y + pt2.th / 2 + 0.05;
    add(new THREE.BoxGeometry(0.26, 0.09, 0.14), M.gold, at(x, y, z, 0, -a));
    for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.018, 0.018, 0.08, 12), M.steel, at(x + Math.cos(a) * 0.16 * s, y, z + Math.sin(a) * 0.16 * s, 0, 0, Math.PI / 2));
  }
  // circulators / isolators hanging under the mixing-chamber plate
  for (let k = 0; k < 6; k++) {
    const a = 0.9 + k * 0.42;
    const x = Math.cos(a) * 0.62, z = Math.sin(a) * 0.62, y = mxc.y - mxc.th / 2 - 0.07;
    add(new THREE.BoxGeometry(0.15, 0.11, 0.15), M.steel, at(x, y, z, 0, -a));
    add(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 20), M.black, at(x, y - 0.07, z));
    for (let p = 0; p < 3; p++) {
      const b = -a + (p / 3) * Math.PI * 2;
      add(new THREE.CylinderGeometry(0.012, 0.012, 0.06, 10), M.gold, at(x + Math.cos(b) * 0.09, y, z + Math.sin(b) * 0.09, 0, -b, Math.PI / 2));
    }
  }

  /* ------------------------------------------------------------------ */
  /* Sample holder: cold finger, bracket, open copper box, PCB, chip      */
  /* ------------------------------------------------------------------ */
  const fingerTop = mxc.y - mxc.th / 2, bracketY = -1.98;
  add(new THREE.CylinderGeometry(0.09, 0.12, fingerTop - bracketY, 32), M.copper, at(0, (fingerTop + bracketY) / 2, 0));
  add(new THREE.BoxGeometry(1.16, 0.05, 0.26), M.copper, at(0, bracketY, 0));
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.05, 0.26, 0.26), M.copper, at(s * 0.555, bracketY - 0.13, 0));
  const boxBot = -2.44, boxTop = -2.22, W = 1.04, wt = 0.06;
  add(new THREE.BoxGeometry(W, 0.06, W), M.copper, at(0, boxBot + 0.03, 0));
  for (const s of [-1, 1]) {
    add(new THREE.BoxGeometry(wt, boxTop - boxBot, W), M.copper, at(s * (W / 2 - wt / 2), (boxTop + boxBot) / 2, 0));
    add(new THREE.BoxGeometry(W - 2 * wt, boxTop - boxBot - 0.08, wt), M.copper, at(0, (boxTop + boxBot) / 2 - 0.04, s * (W / 2 - wt / 2)));
  }
  for (let k = 0; k < 16; k++) {
    const t = (k / 15) * 2 - 1;
    for (const [x, z] of [[t * 0.48, -0.49], [t * 0.48, 0.49]]) add(new THREE.CylinderGeometry(0.012, 0.012, 0.02, 10), M.steel, at(x, boxTop + 0.01, z));
  }
  const pcb = new THREE.Mesh(new THREE.BoxGeometry(W - 2 * wt - 0.01, 0.015, W - 2 * wt - 0.01), M.pcb);
  pcb.position.y = boxBot + 0.06 + 0.0075;
  pcb.receiveShadow = true;
  group.add(pcb);
  const chip = new THREE.Mesh(new THREE.BoxGeometry(CHIP_SIZE, 0.012, CHIP_SIZE), [M.bond, M.bond, M.chip, M.bond, M.bond, M.bond]);
  chip.position.y = CHIP_TOP - 0.006;
  chip.receiveShadow = true;
  group.add(chip);
  // wire bonds from the chip edge to the PCB
  const bonds: THREE.BufferGeometry[] = [];
  for (let side = 0; side < 4; side++)
    for (let k = 0; k < 14; k++) {
      const t = ((k + 0.5) / 14 - 0.5) * CHIP_SIZE * 0.9;
      const rot = (side * Math.PI) / 2;
      const p = (u: number, y: number) => new THREE.Vector3(Math.cos(rot) * u - Math.sin(rot) * t, y, Math.sin(rot) * u + Math.cos(rot) * t);
      const curve = new THREE.QuadraticBezierCurve3(p(CHIP_SIZE / 2 - 0.012, CHIP_TOP), p(CHIP_SIZE / 2 + 0.02, CHIP_TOP + 0.035), p(CHIP_SIZE / 2 + 0.06, pcb.position.y + 0.008));
      bonds.push(new THREE.TubeGeometry(curve, 10, 0.0018, 4, false));
    }
  add(mergeGeometries(bonds), M.bond);

  /* ------------------------------------------------------------------ */
  /* Semi-rigid coax: 3 bundles with S-bends, connectors and attenuators */
  /* ------------------------------------------------------------------ */
  const BUNDLES = [0.35, 0.98, 1.72, 2.45, 3.12, 3.86, 4.55, 5.25];
  const controlPaths: THREE.CatmullRomCurve3[] = [];
  const signalPaths: THREE.CatmullRomCurve3[] = [];
  const cableGeoms: THREE.BufferGeometry[] = [];
  const controlGeoms: THREE.BufferGeometry[] = [];
  const connPos: THREE.Vector3[] = [];
  const attenPos: { p: THREE.Vector3; gold: boolean }[] = [];

  // SMA connectors on the box rim where the control lines land
  const boxConn = (q: number) => {
    const a = (q / N_QUBITS) * Math.PI * 2 + 0.25;
    return new THREE.Vector3(Math.cos(a) * 0.5, boxTop + 0.03, Math.sin(a) * 0.5);
  };

  BUNDLES.forEach((base, bi) => {
    for (let j = 0; j < 12; j++) {
      const row = j % 2, col = Math.floor(j / 2);
      const ang = base + (col - 2.5) * 0.034;
      const f = 0.58 + row * 0.045;
      const isControl = bi === 0 && j < N_QUBITS;
      const pts: THREE.Vector3[] = [];
      const P = (r: number, y: number, a = ang) => new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
      pts.push(P(top.r * f * 0.95, 4.6));
      STAGES.forEach((s, i) => {
        const r = s.r * f;
        const yT = s.y + s.th / 2, yB = s.y - s.th / 2;
        connPos.push(P(r, yT + 0.016));
        attenPos.push({ p: P(r, yB - 0.075), gold: i % 2 === 1 });
        pts.push(P(r, yT + 0.05), P(r, yB - 0.15));
        const next = STAGES[i + 1];
        if (next) {
          const r2 = next.r * f;
          const yN = next.y + next.th / 2 + 0.05;
          const bend = 0.09 * (j % 3 === 0 ? 1 : -1);
          pts.push(P((r + r2) / 2, (yB + yN) / 2 + 0.05, ang + bend), P(r2, yN + 0.04));
        }
      });
      if (isControl) {
        // continue below the mixing chamber to the sample-box connector
        const c = boxConn(j);
        const r = mxc.r * f;
        pts.push(P(r * 0.9, mxc.y - 0.4), c.clone().add(new THREE.Vector3(0, 0.45, 0)), c.clone().add(new THREE.Vector3(0, 0.05, 0)));
      }
      const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
      const tube = new THREE.TubeGeometry(curve, isControl ? 360 : 240, isControl ? 0.0125 : 0.0095, 6, false);
      (isControl ? controlGeoms : cableGeoms).push(tube);
      if (!isControl && (bi * 12 + j) % 4 === 0) signalPaths.push(curve);
      if (isControl) {
        const c = boxConn(j);
        add(new THREE.CylinderGeometry(0.022, 0.022, 0.06, 12), M.gold, at(c.x, c.y + 0.02, c.z));
        hex(c.x, c.y + 0.065, c.z, 0.028, 0.025, M.steel);
        // pulse path continues on the PCB trace to the qubit
        const qp = qubitPosition(j);
        const full = [...pts, c.clone(), c.clone().lerp(qp, 0.5).setY(pcb.position.y + 0.02), qp.clone().setY(CHIP_TOP + 0.01)];
        controlPaths.push(new THREE.CatmullRomCurve3(full, false, 'centripetal'));
      }
    }
  });
  add(mergeGeometries(cableGeoms), M.coax);
  add(mergeGeometries(controlGeoms), M.copper);

  // instanced connectors and attenuators (hundreds of small parts)
  const hexGeom = new THREE.CylinderGeometry(0.024, 0.024, 0.03, 6);
  const conn = new THREE.InstancedMesh(hexGeom, M.gold, connPos.length);
  connPos.forEach((p, i) => conn.setMatrixAt(i, at(p.x, p.y, p.z, 0, i * 0.3)));
  conn.castShadow = true;
  group.add(conn);
  const attGeom = new THREE.CylinderGeometry(0.02, 0.02, 0.11, 14);
  const goldAtt = attenPos.filter((a) => a.gold), steelAtt = attenPos.filter((a) => !a.gold);
  for (const [list, mat] of [[goldAtt, M.gold], [steelAtt, M.steel]] as const) {
    const im = new THREE.InstancedMesh(attGeom, mat, list.length);
    list.forEach((a, i) => im.setMatrixAt(i, at(a.p.x, a.p.y, a.p.z)));
    im.castShadow = true;
    group.add(im);
  }

  /* ------------------------------------------------------------------ */
  /* Realism pass: parts every real dilution refrigerator has            */
  /* ------------------------------------------------------------------ */
  const parts: Part[] = [];
  const part = (id: string, p: THREE.Vector3) => parts.push({ id, pos: p.clone() });
  const polar = (a: number, r: number, y: number) => new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);

  // Pulse-tube cryocooler: cold head on the top flange, regenerator tubes down to 50 K and 4 K
  {
    const a = 3.4, r = 0.95, y0 = top.y + top.th / 2;
    const c = polar(a, r, 0);
    add(new THREE.CylinderGeometry(0.24, 0.24, 0.62, 40), M.steel, at(c.x, y0 + 0.31, c.z));
    for (let k = 0; k < 9; k++) add(new THREE.TorusGeometry(0.245, 0.012, 8, 40), M.steelFlange, at(c.x, y0 + 0.06 + k * 0.065, c.z, Math.PI / 2));
    add(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 40), M.steelFlange, at(c.x, y0 + 0.64, c.z));
    add(new THREE.BoxGeometry(0.34, 0.24, 0.28), M.black, at(c.x, y0 + 0.79, c.z, 0, -a));
    add(new THREE.CylinderGeometry(0.06, 0.06, 0.5, 20), M.black, at(c.x + 0.12, y0 + 0.95, c.z, Math.PI / 2, 0, 0.6));
    const pt1 = STAGES[1], pt2s = STAGES[2];
    strut(polar(a, r, top.y - top.th / 2), polar(a, r, pt1.y + pt1.th / 2), 0.085, M.steel, 28);
    add(new THREE.CylinderGeometry(0.13, 0.13, 0.1, 28), M.copper, at(c.x, pt1.y + pt1.th / 2 + 0.05, c.z));
    strut(polar(a + 0.12, r, pt1.y - pt1.th / 2), polar(a + 0.12, r, pt2s.y + pt2s.th / 2), 0.06, M.steel, 24);
    const c2 = polar(a + 0.12, r, 0);
    add(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 28), M.copper, at(c2.x, pt2s.y + pt2s.th / 2 + 0.04, c2.z));
    part('pulseTube', polar(a, r, y0 + 0.4));
  }

  // Still pumping line: corrugated bellows rising from the flange
  {
    const prof: THREE.Vector2[] = [];
    for (let k = 0; k <= 120; k++) {
      const v = k / 120;
      prof.push(new THREE.Vector2(0.2 + 0.022 * Math.sin(v * Math.PI * 2 * 22), v * 1.05));
    }
    add(new THREE.LatheGeometry(prof, 48), M.steel, at(0, top.y + 0.84, 0));
    add(new THREE.CylinderGeometry(0.29, 0.29, 0.05, 40), M.steelFlange, at(0, top.y + 1.9, 0));
    const elbow = new THREE.CatmullRomCurve3([new THREE.Vector3(0, top.y + 1.9, 0), new THREE.Vector3(0, top.y + 2.25, 0), new THREE.Vector3(0.45, top.y + 2.4, 0.2), new THREE.Vector3(1.6, top.y + 2.45, 0.8)]);
    add(new THREE.TubeGeometry(elbow, 40, 0.19, 24, false), M.steel);
    part('pumpLine', new THREE.Vector3(0, top.y + 1.3, 0));
  }

  // Flexible polyimide ribbon cables (high-density wiring) in long S-loops
  const ribbon = (curve: THREE.Curve<THREE.Vector3>, width: number, side: THREE.Vector3, segs = 160) => {
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
    const len = curve.getLength();
    for (let i = 0; i <= segs; i++) {
      const t = i / segs, p = curve.getPointAt(t), tan = curve.getTangentAt(t);
      const n = side.clone().cross(tan).normalize();
      for (const s of [-0.5, 0.5]) {
        const q = p.clone().addScaledVector(side, s * width);
        pos.push(q.x, q.y, q.z);
        nor.push(n.x, n.y, n.z);
        uv.push(s + 0.5, (t * len) / 0.5);
      }
      if (i < segs) idx.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  };
  for (const a of [1.45, 5.6]) {
    const pts: THREE.Vector3[] = [];
    STAGES.forEach((s, i) => {
      const r = s.r * 0.74;
      pts.push(polar(a, r, s.y + 0.06), polar(a, r, s.y - 0.08));
      const next = STAGES[i + 1];
      if (next) pts.push(polar(a + 0.12, (r + next.r * 0.74) / 2 + 0.12, (s.y + next.y) / 2));
      add(new THREE.BoxGeometry(0.16, 0.05, 0.05), M.copper, at(Math.cos(a) * r, s.y + s.th / 2 + 0.025, Math.sin(a) * r, 0, -a + Math.PI / 2));
    });
    const side = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
    add(ribbon(new THREE.CatmullRomCurve3([polar(a, top.r * 0.74, 4.6), ...pts], false, 'centripetal'), 0.11, side), M.flex);
    if (a < 3) part('flex', polar(a + 0.12, STAGES[3].r * 0.74 + 0.1, (STAGES[3].y + STAGES[4].y) / 2));
  }

  // Kapton tape bands and printed line labels around the coax bundles
  BUNDLES.forEach((base, bi) => {
    STAGES.forEach((s, i) => {
      const next = STAGES[i + 1];
      if (!next) return;
      const y = (s.y + next.y) / 2 + 0.05;
      const r = ((s.r + next.r) / 2) * 0.605;
      const c = polar(base, r, y);
      add(new THREE.CylinderGeometry(0.13, 0.13, 0.035, 28, 1, true), M.kapton, at(c.x, y + 0.12, c.z));
      add(new THREE.CylinderGeometry(0.13, 0.13, 0.035, 28, 1, true), M.kapton, at(c.x, y - 0.18, c.z));
      if ((i + bi) % 2 === 0) add(new THREE.BoxGeometry(0.06, 0.08, 0.004), M.label, at(c.x + Math.cos(base) * 0.12, y + 0.02, c.z + Math.sin(base) * 0.12, 0, -base + Math.PI / 2));
    });
  });
  part('coax', polar(BUNDLES[0], 1.5 * 0.605, 1.65));
  part('attenuator', polar(BUNDLES[2], STAGES[3].r * 0.6, STAGES[3].y - 0.12));

  // Resistive thermometers with twisted-pair leads on each cold stage
  STAGES.slice(1).forEach((s, i) => {
    const a = 5.05 + i * 0.05, r = s.r * 0.86;
    const p = polar(a, r, s.y + s.th / 2 + 0.022);
    add(new THREE.BoxGeometry(0.07, 0.03, 0.05), M.copper, at(p.x, p.y, p.z, 0, -a));
    add(new THREE.CylinderGeometry(0.012, 0.012, 0.05, 12), M.black, at(p.x, p.y + 0.02, p.z, 0, 0, Math.PI / 2));
    const lead = new THREE.CatmullRomCurve3([p.clone().setY(p.y + 0.02), polar(a - 0.08, r * 0.92, p.y + 0.12), polar(a - 0.2, r * 0.8, p.y + 0.35)]);
    add(new THREE.TubeGeometry(lead, 30, 0.006, 5, false), M.wire);
    if (s.id === 'cp') part('thermometer', p);
  });

  // Parametric amplifiers in magnetic-shield cans on the mixing chamber
  [1.25, 1.72].forEach((a, k) => {
    const p = polar(a, 0.7, mxc.y + mxc.th / 2);
    add(new THREE.BoxGeometry(0.22, 0.07, 0.13), M.gold, at(p.x, p.y + 0.035, p.z, 0, -a + Math.PI / 2));
    add(new THREE.CylinderGeometry(0.085, 0.085, 0.2, 32), M.cryoperm, at(p.x, p.y + 0.17, p.z));
    add(new THREE.CylinderGeometry(0.09, 0.09, 0.02, 32), M.cryoperm, at(p.x, p.y + 0.28, p.z));
    if (k === 0) part('twpa', p.clone().setY(p.y + 0.15));
  });

  // Infrared (Eccosorb-type) filters on the control lines below the mixing chamber
  controlPaths.forEach((curve) => {
    let best = 0, bestD = Infinity;
    for (let t = 0.6; t < 1; t += 0.002) {
      const d = Math.abs(curve.getPointAt(t).y - (mxc.y - 0.55));
      if (d < bestD) {
        bestD = d;
        best = t;
      }
    }
    const p = curve.getPointAt(best), tan = curve.getTangentAt(best);
    const q = new THREE.Quaternion().setFromUnitVectors(UP, tan);
    add(new THREE.CylinderGeometry(0.026, 0.026, 0.1, 16), M.black, new THREE.Matrix4().compose(p, q, new THREE.Vector3(1, 1, 1)));
    for (const dy of [-0.055, 0.055])
      add(new THREE.CylinderGeometry(0.03, 0.03, 0.014, 6), M.brass, new THREE.Matrix4().compose(p.clone().addScaledVector(tan, dy), q, new THREE.Vector3(1, 1, 1)));
    if (curve === controlPaths[2]) part('irFilter', p);
  });

  // Cold-finger collar
  add(new THREE.CylinderGeometry(0.16, 0.16, 0.06, 32), M.gold, at(0, mxc.y - mxc.th / 2 - 0.03, 0));
  for (let k = 0; k < 8; k++) hex(Math.cos((k / 8) * Math.PI * 2) * 0.13, mxc.y - mxc.th / 2 - 0.065, Math.sin((k / 8) * Math.PI * 2) * 0.13, 0.012, 0.015, M.steel);


  /* ------------------------------------------------------------------ */
  /* Detail pass 2                                                       */
  /* ------------------------------------------------------------------ */
  // Tapped-hole mounting grid on every cold plate (as on commercial plates)
  {
    const holes: THREE.Matrix4[] = [];
    STAGES.slice(1).forEach((st) => {
      const step = 0.078, yTop = st.y + st.th / 2 + 0.0015;
      for (let x = -st.r; x <= st.r; x += step)
        for (let z = -st.r; z <= st.r; z += step) {
          const r = Math.hypot(x, z);
          if (r < 0.36 || r > st.r - 0.17) continue;
          holes.push(new THREE.Matrix4().compose(new THREE.Vector3(x, yTop, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)), new THREE.Vector3(1, 1, 1)));
        }
    });
    const holeMesh = new THREE.InstancedMesh(new THREE.CircleGeometry(0.011, 10), M.hole, holes.length);
    holes.forEach((m, i) => holeMesh.setMatrixAt(i, m));
    holeMesh.receiveShadow = true;
    group.add(holeMesh);
  }

  // DC wiring looms (twisted pairs) with cable ties, down to the cold plate
  for (const a of [2.02, 6.05]) {
    const pts: THREE.Vector3[] = [polar(a, top.r * 0.46, 4.6)];
    STAGES.slice(0, 5).forEach((st, i) => {
      pts.push(polar(a, st.r * 0.47, st.y + 0.05), polar(a, st.r * 0.47, st.y - 0.1));
      const next = STAGES[i + 1];
      if (next && i < 4) pts.push(polar(a - 0.1, ((st.r + next.r) / 2) * 0.47 + 0.07, (st.y + next.y) / 2));
    });
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    add(new THREE.TubeGeometry(curve, 300, 0.024, 8, false), M.loom);
    for (let k = 1; k < 26; k++) {
      const p = curve.getPointAt(k / 26), tan = curve.getTangentAt(k / 26);
      add(new THREE.TorusGeometry(0.027, 0.005, 5, 14), M.black, new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), tan), new THREE.Vector3(1, 1, 1)));
    }
    if (a < 3) part('loom', curve.getPointAt(0.55));
  }

  // Directional couplers and bias tees on the cold plate
  {
    const cpS = STAGES[4];
    for (let k = 0; k < 5; k++) {
      const a = 2.75 + k * 0.17, p = polar(a, cpS.r * 0.52, cpS.y + cpS.th / 2 + 0.03);
      add(new THREE.BoxGeometry(0.1, 0.05, 0.065), k % 2 ? M.steel : M.gold, at(p.x, p.y, p.z, 0, -a));
      for (const s2 of [-1, 0, 1]) add(new THREE.CylinderGeometry(0.009, 0.009, 0.045, 8), M.brass, at(p.x + Math.cos(a + Math.PI / 2) * 0.032 * s2, p.y + 0.045, p.z + Math.sin(a + Math.PI / 2) * 0.032 * s2));
    }
    part('coupler', polar(3.1, cpS.r * 0.52, cpS.y + 0.1));
  }

  // Magnetic shield (cryoperm can) around the sample, cut away towards the viewer
  {
    const yTop = -1.9, yBot = -2.64, R = 0.84;
    const open = 0.72 * Math.PI, centre = 5.25; // opening faces the chip close-up camera
    const start = centre + open / 2, len = Math.PI * 2 - open;
    add(new THREE.CylinderGeometry(R, R, yTop - yBot, 96, 1, true, start, len), M.shield, at(0, (yTop + yBot) / 2, 0));
    add(new THREE.CylinderGeometry(R - 0.03, R - 0.03, yTop - yBot, 96, 1, true, start, len), M.shield, at(0, (yTop + yBot) / 2, 0));
    // floor and top lip
    const floor = new THREE.RingGeometry(0, R, 96, 1, start - Math.PI / 2, len);
    add(floor, M.shield, at(0, yBot, 0, Math.PI / 2, 0, 0));
    add(new THREE.TorusGeometry(R - 0.015, 0.02, 8, 96, len), M.cryoperm, at(0, yTop, 0, Math.PI / 2, 0, -(start - Math.PI / 2)));
    for (const th of [start, start + len]) {
      const x = Math.sin(th) * (R - 0.015), z = Math.cos(th) * (R - 0.015);
      add(new THREE.BoxGeometry(0.035, yTop - yBot, 0.035), M.cryoperm, at(x, (yTop + yBot) / 2, z, 0, th));
    }
    part('shield', new THREE.Vector3(Math.sin(centre + Math.PI) * R, -2.05, Math.cos(centre + Math.PI) * R));
  }


  /* ------------------------------------------------------------------ */
  /* Detail pass 3: feedthrough panels, shield flanges, more microwave   */
  /* hardware, extra sample stages, thermal bobbins, heaters             */
  /* ------------------------------------------------------------------ */
  // Feedthrough panels: each coax bundle crosses every plate through a bolted copper panel
  BUNDLES.forEach((base) => {
    STAGES.forEach((st, i) => {
      if (i === 0) return;
      const r = st.r * 0.6025, yT = st.y + st.th / 2;
      const c = polar(base, r, yT + 0.006);
      add(new THREE.BoxGeometry(0.11, 0.012, 0.27), M.copper, at(c.x, c.y, c.z, 0, -base));
      for (const sgn of [-1, 1]) {
        const t = base + sgn * 0.2;
        hex(Math.cos(t) * r, yT + 0.016, Math.sin(t) * r, 0.009, 0.01, M.steel);
      }
    });
  });

  // Radiation-shield mounting flanges below every cold plate (the shields themselves are not drawn)
  STAGES.slice(1).forEach((st) => {
    add(new THREE.CylinderGeometry(st.r - 0.015, st.r - 0.015, 0.06, 128, 1, true), M.gold, at(0, st.y - st.th / 2 - 0.03, 0));
    add(new THREE.TorusGeometry(st.r - 0.015, 0.008, 6, 128), M.copper, at(0, st.y - st.th / 2 - 0.06, 0, Math.PI / 2));
  });

  // Second row of circulators/isolators under the mixing chamber
  for (let k = 0; k < 6; k++) {
    const a = 3.55 + k * 0.38;
    const x = Math.cos(a) * 0.66, z = Math.sin(a) * 0.66, y = mxc.y - mxc.th / 2 - 0.07;
    add(new THREE.BoxGeometry(0.13, 0.1, 0.13), M.steel, at(x, y, z, 0, -a));
    add(new THREE.CylinderGeometry(0.045, 0.045, 0.025, 20), M.black, at(x, y - 0.062, z));
    add(new THREE.CylinderGeometry(0.012, 0.012, 0.07, 10), M.gold, at(x, y + 0.02, z, 0, -a, Math.PI / 2));
  }
  part('circulator2', polar(4.5, 0.66, mxc.y - 0.12));

  // Low-pass and HEMT readout chain on the 4 K plate (more amplifier channels)
  {
    const pt2s = STAGES[2];
    for (let k = 0; k < 4; k++) {
      const a = 4.05 + k * 0.2;
      const p = polar(a, 0.98, pt2s.y + pt2s.th / 2 + 0.045);
      add(new THREE.BoxGeometry(0.19, 0.08, 0.11), M.gold, at(p.x, p.y, p.z, 0, -a + Math.PI / 2));
      add(new THREE.BoxGeometry(0.05, 0.03, 0.04), M.black, at(p.x, p.y + 0.055, p.z, 0, -a + Math.PI / 2));
    }
  }

  // Extra sample stages hanging from the mixing chamber (other chips cooled in the same run)
  for (const a of [2.55, 4.3]) {
    const c = polar(a, 0.55, 0);
    const yTop = mxc.y - mxc.th / 2;
    add(new THREE.CylinderGeometry(0.035, 0.045, 0.45, 18), M.copper, at(c.x, yTop - 0.225, c.z));
    add(new THREE.BoxGeometry(0.24, 0.12, 0.24), M.copper, at(c.x, yTop - 0.51, c.z, 0, -a));
    add(new THREE.BoxGeometry(0.25, 0.015, 0.25), M.gold, at(c.x, yTop - 0.443, c.z, 0, -a));
    for (let k = 0; k < 4; k++) hex(c.x + Math.cos(-a + k * Math.PI / 2 + Math.PI / 4) * 0.1, yTop - 0.433, c.z + Math.sin(-a + k * Math.PI / 2 + Math.PI / 4) * 0.1, 0.012, 0.012, M.steel);
    for (const sgn of [-1, 1]) add(new THREE.CylinderGeometry(0.016, 0.016, 0.06, 10), M.gold, at(c.x + Math.cos(a + sgn * 1.2) * 0.13, yTop - 0.51, c.z + Math.sin(a + sgn * 1.2) * 0.13, 0, -a, Math.PI / 2));
  }
  part('sampleStage', polar(2.55, 0.55, mxc.y - 0.55));

  // Thermal-anchoring bobbins for the DC wiring and small heaters on the still and mixing chamber
  [STAGES[2], STAGES[3], STAGES[4]].forEach((st, i) => {
    const a = 2.1 + i * 0.05, p = polar(a, st.r * 0.36, st.y + st.th / 2 + 0.045);
    add(new THREE.CylinderGeometry(0.045, 0.045, 0.08, 24), M.copper, at(p.x, p.y, p.z));
    for (let w = 0; w < 6; w++) add(new THREE.TorusGeometry(0.048, 0.004, 4, 24), M.wire, at(p.x, p.y - 0.03 + w * 0.012, p.z, Math.PI / 2));
  });
  for (const st of [STAGES[3], mxc]) {
    const p = polar(5.45, st.r * 0.5, st.y + st.th / 2 + 0.012);
    add(new THREE.BoxGeometry(0.06, 0.02, 0.03), M.black, at(p.x, p.y, p.z, 0, -5.45));
  }

  // Hotspots on components built earlier
  part('hemt', polar(2.2, 0.85, STAGES[2].y + 0.1));
  part('g10', polar(0.55 + (2 * Math.PI) / 3, STAGES[2].r * 0.72, (STAGES[1].y + STAGES[2].y) / 2));
  part('strap', polar(3.75, STAGES[3].r * 0.5, (STAGES[3].y + STAGES[4].y) / 2));
  part('still', new THREE.Vector3(0.42, STAGES[3].y - 0.25, 0.25));
  part('heatEx', polar(0.3, 0.33, (STAGES[4].y + mxc.y) / 2));
  part('mixing', new THREE.Vector3(-0.38, mxc.y + 0.2, -0.3));
  part('circulator', polar(1.95, 0.62, mxc.y - 0.12));
  part('sampleBox', new THREE.Vector3(0.52, -2.32, 0));

  /* ---- merge everything static, one draw call per material ---- */
  for (const [mat, geoms] of batch) {
    const mesh = new THREE.Mesh(mergeGeometries(geoms), mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  return { group, plates, chip, controlPaths, signalPaths, parts };
}
