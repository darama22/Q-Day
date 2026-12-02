import { describe, expect, it } from 'vitest';
import { pairIndex } from '../src/sim/gpu';
import { cpuRun, layer, maxAbsDiff } from '../src/sim/bench';
import { StateVector } from '../src/sim/statevector';

describe('Experiment C: benchmark building blocks', () => {
  it('the GPU pair indexing visits every (i0, i0|tbit) pair exactly once', () => {
    for (const n of [1, 3, 6]) {
      const dim = 1 << n;
      for (let t = 0; t < n; t++) {
        const tbit = 1 << (n - 1 - t);
        const seen = new Set<number>();
        for (let k = 0; k < dim / 2; k++) {
          const i0 = pairIndex(k, tbit);
          expect(i0 & tbit).toBe(0);
          seen.add(i0).add(i0 | tbit);
        }
        expect(seen.size).toBe(dim);
      }
    }
  });

  it('a layer is n Hadamards plus n − 1 CNOTs, and keeps the state normalised', () => {
    const ops = layer(8);
    expect(ops.length).toBe(15);
    const sv = new StateVector(8);
    cpuRun(sv, ops, 5);
    expect(sv.norm2()).toBeCloseTo(1, 12);
  });

  it('maxAbsDiff compares against an interleaved float32 vector', () => {
    const sv = new StateVector(2);
    const g = new Float32Array([1, 0, 0, 0, 0, 0, 0, 0.001]);
    expect(maxAbsDiff(sv, g)).toBeCloseTo(0.001, 6);
  });
});
