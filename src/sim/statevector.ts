import type { Mat2 } from './gates';

/**
 * Pure-state simulator: |ψ⟩ ∈ C^(2^n), stored as two Float64Arrays.
 * Memory: 16·2^n bytes (complex128).
 */
export class StateVector {
  readonly n: number;
  readonly dim: number;
  readonly re: Float64Array;
  readonly im: Float64Array;

  constructor(n: number) {
    if (!Number.isInteger(n) || n < 1 || n > 26) throw new RangeError(`n must be an integer in [1, 26], got ${n}`);
    this.n = n;
    this.dim = 1 << n;
    this.re = new Float64Array(this.dim);
    this.im = new Float64Array(this.dim);
    this.re[0] = 1; // |0…0⟩
  }

  /** Bit mask of qubit q in the basis index (qubit 0 = most significant). */
  bit(q: number): number {
    if (q < 0 || q >= this.n) throw new RangeError(`qubit ${q} out of range`);
    return 1 << (this.n - 1 - q);
  }

  /** Apply U to qubit t, optionally controlled on qubit c being |1⟩. */
  apply(U: Mat2, t: number, c?: number): void {
    const tb = this.bit(t);
    const cb = c === undefined ? 0 : this.bit(c);
    if (c === t) throw new RangeError('control and target must differ');
    const { re, im } = this;
    const [ar, ai, br, bi, cr, ci, dr, di] = U;
    for (let i0 = 0; i0 < this.dim; i0++) {
      if (i0 & tb) continue;
      if (cb && !(i0 & cb)) continue;
      const i1 = i0 | tb;
      const xr = re[i0], xi = im[i0], yr = re[i1], yi = im[i1];
      re[i0] = ar * xr - ai * xi + br * yr - bi * yi;
      im[i0] = ar * xi + ai * xr + br * yi + bi * yr;
      re[i1] = cr * xr - ci * xi + dr * yr - di * yi;
      im[i1] = cr * xi + ci * xr + dr * yi + di * yr;
    }
  }

  probabilities(): Float64Array {
    const p = new Float64Array(this.dim);
    for (let i = 0; i < this.dim; i++) p[i] = this.re[i] ** 2 + this.im[i] ** 2;
    return p;
  }

  norm2(): number {
    let s = 0;
    for (let i = 0; i < this.dim; i++) s += this.re[i] ** 2 + this.im[i] ** 2;
    return s;
  }
}
