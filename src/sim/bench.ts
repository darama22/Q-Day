/**
 * Benchmark workload for Experiment C: one "layer" = H on every qubit, then a chain of
 * CNOTs (q → q+1). It touches every amplitude n + (n−1) times, so the cost per layer
 * grows like n · 2ⁿ for both engines.
 */
import { H, X, type Mat2 } from './gates';
import { StateVector } from './statevector';

export interface BenchOp { m: Mat2; t: number; c?: number }

export function layer(n: number): BenchOp[] {
  const ops: BenchOp[] = [];
  for (let q = 0; q < n; q++) ops.push({ m: H, t: q });
  for (let q = 0; q < n - 1; q++) ops.push({ m: X, t: q + 1, c: q });
  return ops;
}

/** Apply `reps` layers on the CPU (float64). */
export function cpuRun(sv: StateVector, ops: BenchOp[], reps: number): void {
  for (let r = 0; r < reps; r++) for (const op of ops) sv.apply(op.m, op.t, op.c);
}

/** Time per layer on the CPU in ms, repeating until at least `minMs` has elapsed. */
export function cpuTimeLayer(n: number, minMs = 60): number {
  const sv = new StateVector(n);
  const ops = layer(n);
  cpuRun(sv, ops, 1); // warm-up (JIT)
  let reps = 1, elapsed = 0;
  for (;;) {
    const t0 = performance.now();
    cpuRun(sv, ops, reps);
    elapsed = performance.now() - t0;
    if (elapsed >= minMs || reps >= 4096) break;
    reps *= elapsed > 1 ? Math.ceil(minMs / elapsed) : 8;
  }
  return elapsed / reps;
}

/** Largest |ψ_cpu − ψ_gpu| over all amplitudes. */
export function maxAbsDiff(sv: StateVector, gpu: Float32Array): number {
  let m = 0;
  for (let i = 0; i < sv.dim; i++) m = Math.max(m, Math.abs(sv.re[i] - gpu[2 * i]), Math.abs(sv.im[i] - gpu[2 * i + 1]));
  return m;
}
