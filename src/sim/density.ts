import { I2, X, Y, Z, dagger, scale, type Mat2 } from './gates';
import type { StateVector } from './statevector';

/**
 * Mixed-state simulator: ρ ∈ C^(2^n × 2^n), row-major, split re/im.
 * Memory: 16·4^n bytes. Needed because noise channels turn pure states
 * into mixed states, which a state vector cannot represent.
 */
export class DensityMatrix {
  readonly n: number;
  readonly dim: number;
  re: Float64Array;
  im: Float64Array;

  constructor(n: number) {
    if (!Number.isInteger(n) || n < 1 || n > 10) throw new RangeError(`n must be an integer in [1, 10], got ${n}`);
    this.n = n;
    this.dim = 1 << n;
    this.re = new Float64Array(this.dim * this.dim);
    this.im = new Float64Array(this.dim * this.dim);
    this.re[0] = 1; // |0…0⟩⟨0…0|
  }

  static fromStateVector(sv: StateVector): DensityMatrix {
    const rho = new DensityMatrix(sv.n);
    const d = sv.dim;
    for (let r = 0; r < d; r++)
      for (let c = 0; c < d; c++) {
        // ψ_r · conj(ψ_c)
        rho.re[r * d + c] = sv.re[r] * sv.re[c] + sv.im[r] * sv.im[c];
        rho.im[r * d + c] = sv.im[r] * sv.re[c] - sv.re[r] * sv.im[c];
      }
    return rho;
  }

  bit(q: number): number {
    if (q < 0 || q >= this.n) throw new RangeError(`qubit ${q} out of range`);
    return 1 << (this.n - 1 - q);
  }

  /** ρ ← M ρ  (M acts on qubit t; rows restricted to control=1 if c given). */
  private leftMul(M: Mat2, t: number, c?: number): void {
    const d = this.dim, tb = this.bit(t), cb = c === undefined ? 0 : this.bit(c);
    const { re, im } = this;
    const [ar, ai, br, bi, cr, ci, dr, di] = M;
    for (let i0 = 0; i0 < d; i0++) {
      if (i0 & tb || (cb && !(i0 & cb))) continue;
      const r0 = i0 * d, r1 = (i0 | tb) * d;
      for (let k = 0; k < d; k++) {
        const xr = re[r0 + k], xi = im[r0 + k], yr = re[r1 + k], yi = im[r1 + k];
        re[r0 + k] = ar * xr - ai * xi + br * yr - bi * yi;
        im[r0 + k] = ar * xi + ai * xr + br * yi + bi * yr;
        re[r1 + k] = cr * xr - ci * xi + dr * yr - di * yi;
        im[r1 + k] = cr * xi + ci * xr + dr * yi + di * yr;
      }
    }
  }

  /** ρ ← ρ M†  (column version of leftMul). */
  private rightMulDagger(M: Mat2, t: number, c?: number): void {
    const d = this.dim, tb = this.bit(t), cb = c === undefined ? 0 : this.bit(c);
    const { re, im } = this;
    // (ρM†)[r,j] = Σ_k ρ[r,k] · conj(M[j,k])
    const [ar, ai, br, bi, cr, ci, dr, di] = M;
    for (let j0 = 0; j0 < d; j0++) {
      if (j0 & tb || (cb && !(j0 & cb))) continue;
      const j1 = j0 | tb;
      for (let r = 0; r < d; r++) {
        const p = r * d;
        const xr = re[p + j0], xi = im[p + j0], yr = re[p + j1], yi = im[p + j1];
        // new[j0] = x·conj(a) + y·conj(b);  new[j1] = x·conj(c) + y·conj(d)
        re[p + j0] = xr * ar + xi * ai + yr * br + yi * bi;
        im[p + j0] = xi * ar - xr * ai + yi * br - yr * bi;
        re[p + j1] = xr * cr + xi * ci + yr * dr + yi * di;
        im[p + j1] = xi * cr - xr * ci + yi * dr - yr * di;
      }
    }
  }

  /** Unitary evolution ρ ← U ρ U†, U on qubit t (controlled on c if given). */
  apply(U: Mat2, t: number, c?: number): void {
    if (c === t) throw new RangeError('control and target must differ');
    this.leftMul(U, t, c);
    this.rightMulDagger(U, t, c);
  }

  /** Single-qubit channel in Kraus form: ρ ← Σ_k K_k ρ K_k†. */
  applyKraus(kraus: readonly Mat2[], t: number): void {
    const accRe = new Float64Array(this.re.length);
    const accIm = new Float64Array(this.im.length);
    const origRe = this.re, origIm = this.im;
    for (const K of kraus) {
      this.re = origRe.slice();
      this.im = origIm.slice();
      this.leftMul(K, t);
      this.rightMulDagger(K, t);
      for (let i = 0; i < accRe.length; i++) {
        accRe[i] += this.re[i];
        accIm[i] += this.im[i];
      }
    }
    this.re = accRe;
    this.im = accIm;
  }

  trace(): number {
    let s = 0;
    for (let i = 0; i < this.dim; i++) s += this.re[i * this.dim + i];
    return s;
  }

  /** Tr(ρ²) — 1 for pure states, 1/2^n for the maximally mixed state. */
  purity(): number {
    let s = 0;
    for (let i = 0; i < this.re.length; i++) s += this.re[i] ** 2 + this.im[i] ** 2;
    return s;
  }

  probabilities(): Float64Array {
    const p = new Float64Array(this.dim);
    for (let i = 0; i < this.dim; i++) p[i] = Math.max(0, this.re[i * this.dim + i]);
    return p;
  }

  /** Fidelity with a pure state: F = ⟨ψ|ρ|ψ⟩. */
  fidelityWith(sv: StateVector): number {
    const d = this.dim;
    let f = 0;
    for (let r = 0; r < d; r++) {
      // conj(ψ_r) · Σ_c ρ[r,c] ψ_c  — keep only the real part (F is real).
      let sr = 0, si = 0;
      for (let c = 0; c < d; c++) {
        const pr = this.re[r * d + c], pi = this.im[r * d + c];
        sr += pr * sv.re[c] - pi * sv.im[c];
        si += pr * sv.im[c] + pi * sv.re[c];
      }
      f += sv.re[r] * sr + sv.im[r] * si;
    }
    return f;
  }

  /** Reduced state of one qubit (partial trace over the rest): [[a, b], [conj b, d]]. */
  reduced(q: number): Mat2 {
    const d = this.dim, b = this.bit(q);
    let r00 = 0, r11 = 0, r01re = 0, r01im = 0;
    for (let i = 0; i < d; i++) {
      if (i & b) continue;
      const j = i | b;
      r00 += this.re[i * d + i];
      r11 += this.re[j * d + j];
      r01re += this.re[i * d + j];
      r01im += this.im[i * d + j];
    }
    return [r00, 0, r01re, r01im, r01re, -r01im, r11, 0];
  }

  /** Bloch vector (x, y, z) of qubit q. |r| < 1 means mixed (noise or entanglement). */
  bloch(q: number): [number, number, number] {
    const m = this.reduced(q);
    return [2 * m[2], -2 * m[3], m[0] - m[6]];
  }
}

/* ------------------------------------------------------------------ */
/* Noise channels (Nielsen & Chuang, §8.3)                             */
/* ------------------------------------------------------------------ */

/**
 * Depolarizing channel  ρ → (1 − p) ρ + p · I/2.
 * Kraus: √(1−3p/4) I, √(p/4) X, √(p/4) Y, √(p/4) Z.  Restricted here to p ∈ [0, 1].
 */
export function depolarizingKraus(p: number): Mat2[] {
  if (p < 0 || p > 1) throw new RangeError(`p must be in [0, 1], got ${p}`);
  const a = Math.sqrt(1 - (3 * p) / 4), b = Math.sqrt(p / 4);
  return [scale(I2, a), scale(X, b), scale(Y, b), scale(Z, b)];
}

/** Amplitude damping (energy relaxation |1⟩ → |0⟩) with probability γ. */
export function amplitudeDampingKraus(gamma: number): Mat2[] {
  if (gamma < 0 || gamma > 1) throw new RangeError(`γ must be in [0, 1], got ${gamma}`);
  const K0: Mat2 = [1, 0, 0, 0, 0, 0, Math.sqrt(1 - gamma), 0];
  const K1: Mat2 = [0, 0, Math.sqrt(gamma), 0, 0, 0, 0, 0];
  return [K0, K1];
}

/** Σ K†K — must equal I for a trace-preserving channel (used in tests). */
export function krausCompleteness(kraus: readonly Mat2[]): Mat2 {
  const out = [0, 0, 0, 0, 0, 0, 0, 0];
  for (const K of kraus) {
    const Kd = dagger(K);
    for (let i = 0; i < 2; i++)
      for (let j = 0; j < 2; j++)
        for (let k = 0; k < 2; k++) {
          const a = (i * 2 + k) * 2, b = (k * 2 + j) * 2, o = (i * 2 + j) * 2;
          out[o] += Kd[a] * K[b] - Kd[a + 1] * K[b + 1];
          out[o + 1] += Kd[a] * K[b + 1] + Kd[a + 1] * K[b];
        }
  }
  return out as unknown as Mat2;
}
