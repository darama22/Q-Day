/**
 * A transparent surface-code model: the physics that turns a logical circuit into a count of
 * physical qubits. Deliberately simple, so that every step can be checked by hand.
 *
 *   p_L(d)    = A · (p / p_th)^((d+1)/2)        logical error per patch and per code cycle
 *   d         = smallest odd d ≥ 3 with  n_L · cycles · p_L(d) ≤ ε
 *   patch     = 2 (d + 1)²                      physical qubits per logical qubit (lattice surgery)
 *   baseline  = n_L · 2 (d + 1)²                 storage only: no magic-state factories, no routing,
 *                                                 no dense storage (yoked codes)
 *
 * A = 0.1 and p_th = 1 % reproduce the rule used by Gidney & Ekerå (2019, §2.13): at p = 10⁻³ the
 * logical error per cycle is about 10^(−⌈d/2 + 1⌉). Tested in tests/physics.test.ts.
 */
export const A = 0.1;
export const P_TH = 1e-2;

/** logical error per patch and per code cycle at physical error p and code distance d */
export function logicalError(p: number, d: number, a = A, pth = P_TH): number {
  return a * (p / pth) ** ((d + 1) / 2);
}

/** smallest odd distance ≥ 3 whose total failure probability over the run stays below eps (null if p ≥ threshold) */
export function distance(p: number, patchCycles: number, eps: number, a = A, pth = P_TH): number | null {
  if (p >= pth || patchCycles <= 0) return null;
  for (let d = 3; d <= 301; d += 2) if (patchCycles * logicalError(p, d, a, pth) <= eps) return d;
  return null;
}

export const patchQubits = (d: number) => 2 * (d + 1) ** 2;

export interface Workload {
  /** logical qubits */
  nL: number;
  /** Toffoli gates (per run) */
  toffoli: number;
}
export interface Hardware {
  /** physical error rate per operation */
  p: number;
  /** surface-code cycle time, seconds */
  cycle: number;
  /** control-system reaction time, seconds */
  reaction: number;
}
export interface ModelResult {
  /** reaction-limited run time, seconds (one Toffoli per reaction time: a lower bound) */
  seconds: number;
  cycles: number;
  d: number | null;
  perLogical: number | null;
  /** storage-only baseline of physical qubits */
  physical: number | null;
  /** probability that the run fails from a logical error at that distance */
  failure: number | null;
}

/** run the model: time from the reaction-limited bound, distance from the error budget eps */
export function model(w: Workload, hw: Hardware, eps = 0.1): ModelResult {
  const seconds = w.toffoli * hw.reaction;
  const cycles = seconds / hw.cycle;
  const d = distance(hw.p, w.nL * cycles, eps);
  if (d === null) return { seconds, cycles, d, perLogical: null, physical: null, failure: null };
  return { seconds, cycles, d, perLogical: patchQubits(d), physical: w.nL * patchQubits(d), failure: w.nL * cycles * logicalError(hw.p, d) };
}

/**
 * Ratio of physical qubits per logical qubit between two error rates for the same work
 * (same logical qubits and cycles): the part of an error-rate effect explained by code distance alone.
 */
export function distanceEffect(pHi: number, pLo: number, patchCycles: number, eps = 0.1): number | null {
  const dHi = distance(pHi, patchCycles, eps), dLo = distance(pLo, patchCycles, eps);
  return dHi && dLo ? patchQubits(dHi) / patchQubits(dLo) : null;
}

/** space–time volume in megaqubit-days (physical qubits × run time), the common unit of Gidney & Ekerå */
export const megaqubitDays = (physical: number, hours: number) => (physical / 1e6) * (hours / 24);
