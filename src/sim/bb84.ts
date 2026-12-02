/**
 * BB84 quantum key distribution (Bennett & Brassard, 1984) with a noisy channel and an
 * intercept-resend eavesdropper, simulated photon by photon.
 *
 * Exactness: BB84 only uses the four states |0⟩,|1⟩ (Z basis) and |+⟩,|−⟩ (X basis), measured
 * in Z or X. Measuring in the matching basis returns the encoded bit; in the other basis the
 * outcome is uniformly random and the state collapses to that basis. So a classical Monte Carlo
 * over bases and outcomes reproduces the quantum statistics exactly — no state vector needed.
 *
 * Channel noise is modelled as an independent bit flip with probability `noise` on what Bob
 * reads (after Eve, if she acted). Losses, multi-photon pulses and detector effects are ignored.
 */
import { mulberry32 } from './circuit';

export type Basis = 'Z' | 'X';

export interface BB84Params {
  /** photons sent by Alice */
  n: number;
  /** channel bit-flip probability, 0…0.5 */
  noise: number;
  /** fraction of photons Eve intercepts and resends, 0…1 */
  eve: number;
  /** fraction of the sifted key disclosed to estimate the QBER, 0…1 */
  sample: number;
  /** abort threshold on the estimated QBER */
  threshold: number;
  seed: number;
}

export interface Photon {
  aBit: 0 | 1;
  aBasis: Basis;
  eve: boolean;
  eBasis: Basis | null;
  bBasis: Basis;
  bBit: 0 | 1;
  sifted: boolean;
  error: boolean;
}

export interface BB84Result {
  sent: number;
  sifted: number;
  sampled: number;
  sampleErrors: number;
  /** QBER estimated on the disclosed sample */
  qberEst: number;
  /** standard error of that estimate (binomial) */
  qberSE: number;
  /** true QBER over the whole sifted key (unknown to Alice and Bob; shown for teaching) */
  qberTrue: number;
  aborted: boolean;
  /** raw key bits left after disclosing the sample */
  rawKey: number;
  /** asymptotic secret key length after error correction + privacy amplification */
  secretKey: number;
  /** fraction of the remaining key bits Eve knows with certainty (she measured in the right basis) */
  eveKnows: number;
  first: Photon[];
}

/** Binary entropy h(p) in bits. */
export function h2(p: number): number {
  if (p <= 0 || p >= 1) return 0;
  return -p * Math.log2(p) - (1 - p) * Math.log2(1 - p);
}

/** Asymptotic BB84 secret fraction 1 − 2h(Q) (Shor & Preskill 2000); 0 when negative. */
export function keyRate(q: number): number {
  return Math.max(0, 1 - 2 * h2(q));
}

/** Expected QBER: Eve's intercept-resend causes an error with probability 1/4 per attacked
 *  sifted photon; independent channel flips combine as an XOR. */
export function qberTheory(noise: number, eve: number): number {
  const a = eve / 4;
  return a * (1 - noise) + noise * (1 - a);
}

/** Smallest Eve fraction that pushes the expected QBER to `q` (null if never / always). */
export function eveForQber(noise: number, q: number): number | null {
  if (noise >= q) return 0;
  const f = (4 * (q - noise)) / (1 - 2 * noise);
  return f > 1 ? null : f;
}

/** QBER where 1 − 2h(Q) reaches zero (≈ 11.0 %), found by bisection. */
export function qberLimit(): number {
  let lo = 0, hi = 0.5;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (1 - 2 * h2(mid) > 0) lo = mid;
    else hi = mid;
  }
  return lo;
}

export function runBB84(p: BB84Params, keep = 24): BB84Result {
  if (!Number.isInteger(p.n) || p.n < 1 || p.n > 2_000_000) throw new RangeError('n must be an integer in [1, 2e6]');
  for (const [k, v, max] of [['noise', p.noise, 0.5], ['eve', p.eve, 1], ['sample', p.sample, 1], ['threshold', p.threshold, 0.5]] as const) {
    if (!(v >= 0 && v <= max)) throw new RangeError(`${k} must be in [0, ${max}]`);
  }
  const rnd = mulberry32(p.seed);
  const bit = () => (rnd() < 0.5 ? 0 : 1) as 0 | 1;
  const basis = (): Basis => (rnd() < 0.5 ? 'Z' : 'X');

  const first: Photon[] = [];
  let sifted = 0, siftErrors = 0, sampled = 0, sampleErrors = 0, eveRight = 0, kept = 0;

  for (let i = 0; i < p.n; i++) {
    const aBit = bit(), aBasis = basis();
    // state travelling to Bob: (value, basis it is prepared in)
    let val: 0 | 1 = aBit, prep: Basis = aBasis;
    let eBasis: Basis | null = null, eBit: 0 | 1 | null = null;
    const attacked = rnd() < p.eve;
    if (attacked) {
      eBasis = basis();
      eBit = eBasis === prep ? val : bit();
      val = eBit; // Eve resends what she measured, in her basis
      prep = eBasis;
    }
    const bBasis = basis();
    let bBit: 0 | 1 = bBasis === prep ? val : bit();
    if (rnd() < p.noise) bBit = (1 - bBit) as 0 | 1;

    const isSifted = aBasis === bBasis;
    const err = isSifted && bBit !== aBit;
    if (isSifted) {
      sifted++;
      if (err) siftErrors++;
      if (rnd() < p.sample) {
        sampled++;
        if (err) sampleErrors++;
      } else {
        kept++;
        // Eve knows a remaining key bit with certainty when she measured it in Alice's basis
        if (attacked && eBasis === aBasis) eveRight++;
      }
    }
    if (first.length < keep) first.push({ aBit, aBasis, eve: attacked, eBasis, bBasis, bBit, sifted: isSifted, error: err });
  }

  const qberEst = sampled ? sampleErrors / sampled : 0;
  const qberSE = sampled ? Math.sqrt((qberEst * (1 - qberEst)) / sampled) : 0;
  const aborted = sampled === 0 || qberEst > p.threshold;
  return {
    sent: p.n,
    sifted,
    sampled,
    sampleErrors,
    qberEst,
    qberSE,
    qberTrue: sifted ? siftErrors / sifted : 0,
    aborted,
    rawKey: kept,
    secretKey: aborted ? 0 : Math.floor(kept * keyRate(qberEst)),
    eveKnows: kept ? eveRight / kept : 0,
    first,
  };
}
