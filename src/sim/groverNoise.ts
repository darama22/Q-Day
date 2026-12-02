/**
 * Experiment A — robustness of Grover's search to noise.
 *
 * Model (stated on the page): n qubits, one marked item. The oracle and the diffusion step are
 * applied as exact unitaries (phase flips on the marked item and on |0…0⟩ between Hadamard
 * layers), and after every layer each qubit goes through a depolarizing channel with
 * probability p. A "layer" is: the initial Hadamards, each oracle, each diffusion step.
 * This is a coarse model (it does not compile the multi-controlled gates into native gates),
 * so p is an error per qubit per algorithmic step, not a hardware gate error.
 */
import { H } from './gates';
import { DensityMatrix, depolarizingKraus } from './density';

/** ρ ← DρD for a diagonal ±1 unitary that flips the sign of basis state `idx`. */
function phaseFlip(rho: DensityMatrix, idx: number): void {
  const d = rho.dim;
  for (let j = 0; j < d; j++) {
    if (j === idx) continue;
    // row idx and column idx change sign; the diagonal element (idx, idx) keeps it
    rho.re[idx * d + j] = -rho.re[idx * d + j];
    rho.im[idx * d + j] = -rho.im[idx * d + j];
    rho.re[j * d + idx] = -rho.re[j * d + idx];
    rho.im[j * d + idx] = -rho.im[j * d + idx];
  }
}

function hadamards(rho: DensityMatrix): void {
  for (let q = 0; q < rho.n; q++) rho.apply(H, q);
}

function noiseLayer(rho: DensityMatrix, kraus: ReturnType<typeof depolarizingKraus> | null): void {
  if (!kraus) return;
  for (let q = 0; q < rho.n; q++) rho.applyKraus(kraus, q);
}

/**
 * Success probability P(k) of measuring the marked item after k = 0…kMax Grover iterations.
 * k = 0 means: just the uniform superposition (P = 1/N without noise).
 */
export function groverCurve(n: number, p: number, kMax: number, marked = (1 << n) - 1): number[] {
  if (!Number.isInteger(n) || n < 2 || n > 6) throw new RangeError('n must be an integer in [2, 6]');
  const kraus = p > 0 ? depolarizingKraus(p) : null;
  const rho = new DensityMatrix(n);
  hadamards(rho);
  noiseLayer(rho, kraus);
  const out = [rho.probabilities()[marked]];
  for (let k = 1; k <= kMax; k++) {
    phaseFlip(rho, marked); //                      oracle
    noiseLayer(rho, kraus);
    hadamards(rho);
    phaseFlip(rho, 0); //                           2|s⟩⟨s| − I up to a global phase
    hadamards(rho);
    noiseLayer(rho, kraus);
    out.push(rho.probabilities()[marked]);
  }
  return out;
}

/** Ideal success probability sin²((2k+1)θ), sin θ = 1/√N. */
export function groverIdeal(n: number, k: number): number {
  const th = Math.asin(1 / Math.sqrt(1 << n));
  return Math.sin((2 * k + 1) * th) ** 2;
}

/** Optimal number of iterations without noise: ⌊π/(4θ)⌋. */
export function groverOptimalK(n: number): number {
  return Math.floor(Math.PI / (4 * Math.asin(1 / Math.sqrt(1 << n))));
}

/** Classical search with k oracle queries, then one guess among the rest: (k + 1)/N. */
export function classicalSuccess(n: number, k: number): number {
  return Math.min(1, (k + 1) / (1 << n));
}

/** Best margin over classical search with the same number of queries, max over k ≥ 1 of
 *  [P_quantum(k) − P_classical(k)] (k = 0 is a blind guess for both, so it is excluded). */
export function advantage(n: number, p: number, kMax = 2 * groverOptimalK(n) + 2): number {
  const curve = groverCurve(n, p, kMax);
  return Math.max(...curve.slice(1).map((v, i) => v - classicalSuccess(n, i + 1)));
}

/** Noise level p* at which the advantage over classical search disappears (bisection), or null. */
export function noiseThreshold(n: number, pMax = 0.5, iters = 22): number | null {
  if (advantage(n, pMax) > 1e-12) return null;
  let lo = 0, hi = pMax;
  for (let i = 0; i < iters; i++) {
    const mid = (lo + hi) / 2;
    if (advantage(n, mid) > 1e-12) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}
