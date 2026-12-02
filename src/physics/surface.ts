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

/* ------------------------------------------------------------------------------------------------
 * Reference machine: one fixed surface-code computer on which every published logical circuit is
 * re-costed, so that circuits can be compared on equal terms (physics.html#same).
 *
 * Hardware as in Gidney & Ekerå 2019: p = 10⁻³, 1 µs code cycle, 10 µs reaction time, planar
 * surface code with lattice surgery, one tile = 2 (d + 1)² physical qubits.
 *
 *   data + routing   2 n_L + ⌈√(8 n_L)⌉ + 1 tiles      Litinski's "fast block" (A Game of Surface Codes, §2)
 *   time per run     N_Toffoli · t_r                    reaction-limited, one Toffoli per reaction time
 *   distance         smallest odd d with  tiles · cycles · p_L(d) ≤ ε   (per run)
 *   factories        F = ⌈ τ_f / t_r ⌉,  τ_f = (140/27) · d cycles     Gidney & Ekerå's CCZ factory:
 *                    15 × 8 = 120 tiles each                            14 factories at d = 27, 10 µs
 *   physical qubits  (data tiles + 120 F) · 2 (d + 1)²
 *   total time       runs × time per run
 *
 * It leaves out what newer papers add on top of the circuit: dense (yoked) storage, magic-state
 * cultivation, other codes and other hardware. The gap between this machine and a published
 * figure is therefore the part of the saving that comes from those techniques and assumptions.
 * ---------------------------------------------------------------------------------------------- */
export const REFERENCE: Hardware = { p: 1e-3, cycle: 1e-6, reaction: 10e-6 };
export const FACTORY_TILES = 15 * 8;
export const FACTORY_CYCLES_PER_D = 140 / 27;

export interface Circuit {
  nL: number;
  toffoliPerRun: number;
  runs: number;
}
export interface Recost {
  d: number;
  dataTiles: number;
  factories: number;
  tiles: number;
  physical: number;
  hoursPerRun: number;
  hours: number;
  /** physical qubits × total time */
  megaqubitDays: number;
}

export const dataTiles = (nL: number) => 2 * nL + Math.ceil(Math.sqrt(8 * nL)) + 1;

export function referenceMachine(c: Circuit, hw: Hardware = REFERENCE, eps = 0.1): Recost | null {
  const tiles0 = dataTiles(c.nL);
  const secondsPerRun = c.toffoliPerRun * hw.reaction;
  const d = distance(hw.p, tiles0 * (secondsPerRun / hw.cycle), eps);
  if (d === null) return null;
  const factories = Math.ceil((FACTORY_CYCLES_PER_D * d * hw.cycle) / hw.reaction - 1e-9);
  const tiles = tiles0 + FACTORY_TILES * factories;
  const physical = tiles * patchQubits(d);
  const hoursPerRun = secondsPerRun / 3600;
  const hours = hoursPerRun * c.runs;
  return { d, dataTiles: tiles0, factories, tiles, physical, hoursPerRun, hours, megaqubitDays: megaqubitDays(physical, hours) };
}
