import { GATE_NAMES, isControlled, targetMatrix, type GateName } from './gates';
import { StateVector } from './statevector';
import { DensityMatrix, amplitudeDampingKraus, depolarizingKraus } from './density';

/** One gate placed at a time step (column). `c` is the control qubit for CX/CZ. */
export interface Op {
  g: GateName;
  t: number;
  c?: number;
  col: number;
}

export interface Circuit {
  n: number;
  ops: Op[];
}

/**
 * Noise model (deliberately simple and documented on the page):
 * after every gate, each qubit the gate touches suffers
 *   1. a depolarizing channel with probability p, then
 *   2. an amplitude-damping channel with probability γ.
 * Idle qubits are noiseless; readout is perfect.
 */
export interface NoiseModel {
  p: number;
  gamma: number;
}

export const NO_NOISE: NoiseModel = { p: 0, gamma: 0 };

export const MAX_QUBITS = 5;

/** Qubits whose wire an op occupies in its column (control..target inclusive). */
export function span(op: Op): [number, number] {
  if (op.c === undefined) return [op.t, op.t];
  return [Math.min(op.c, op.t), Math.max(op.c, op.t)];
}

export function sortedOps(c: Circuit): Op[] {
  return [...c.ops].sort((a, b) => a.col - b.col || a.t - b.t);
}

/** Returns a reason string if the op cannot be placed, else null. */
export function validateOp(c: Circuit, op: Op): string | null {
  if (!GATE_NAMES.includes(op.g)) return `unknown gate ${op.g}`;
  const inRange = (q: number) => Number.isInteger(q) && q >= 0 && q < c.n;
  if (!inRange(op.t)) return 'target out of range';
  if (isControlled(op.g)) {
    if (op.c === undefined || !inRange(op.c)) return 'control out of range';
    if (op.c === op.t) return 'control equals target';
  } else if (op.c !== undefined) return 'single-qubit gate with control';
  if (!Number.isInteger(op.col) || op.col < 0) return 'bad column';
  const [lo, hi] = span(op);
  for (const o of c.ops) {
    if (o.col !== op.col) continue;
    const [a, b] = span(o);
    if (a <= hi && lo <= b) return 'cell occupied';
  }
  return null;
}

export function runIdeal(c: Circuit): StateVector {
  const sv = new StateVector(c.n);
  for (const op of sortedOps(c)) sv.apply(targetMatrix(op.g), op.t, op.c);
  return sv;
}

export function runNoisy(c: Circuit, noise: NoiseModel): DensityMatrix {
  const rho = new DensityMatrix(c.n);
  const dep = noise.p > 0 ? depolarizingKraus(noise.p) : null;
  const ad = noise.gamma > 0 ? amplitudeDampingKraus(noise.gamma) : null;
  for (const op of sortedOps(c)) {
    rho.apply(targetMatrix(op.g), op.t, op.c);
    const touched = op.c === undefined ? [op.t] : [op.c, op.t];
    for (const q of touched) {
      if (dep) rho.applyKraus(dep, q);
      if (ad) rho.applyKraus(ad, q);
    }
  }
  return rho;
}

/** Basis label for index i, qubit 0 leftmost: |q0 q1 … q_{n-1}⟩. */
export function basisLabel(i: number, n: number): string {
  return i.toString(2).padStart(n, '0');
}

/** Draw `shots` samples from a probability vector (deterministic if rng is seeded). */
export function sample(probs: Float64Array, shots: number, rng: () => number = Math.random): Uint32Array {
  const counts = new Uint32Array(probs.length);
  const cdf = new Float64Array(probs.length);
  let acc = 0;
  for (let i = 0; i < probs.length; i++) cdf[i] = acc += probs[i];
  for (let s = 0; s < shots; s++) {
    const u = rng() * acc;
    let lo = 0, hi = probs.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cdf[mid] < u) lo = mid + 1; else hi = mid;
    }
    counts[lo]++;
  }
  return counts;
}

/** Small seeded PRNG (mulberry32) so that figures are reproducible. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
