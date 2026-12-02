// Cross-validation against Qiskit: validation/qiskit_reference.py simulates a seeded set of
// circuits (all gates, 1–5 qubits, with and without noise) with Qiskit + Qiskit Aer noise
// channels; here the same circuits run through our simulator and every density-matrix entry
// must agree. CI regenerates the reference with the current Qiskit (.github/workflows/qiskit.yml).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { runNoisy, type Circuit, type NoiseModel } from '../src/sim/circuit';

interface RefCase extends Circuit { id: string; noise: NoiseModel; re: number[]; im: number[] }
const ref = JSON.parse(readFileSync(new URL('../validation/qiskit-reference.json', import.meta.url), 'utf8')) as {
  qiskit: string; tolerance: number; cases: RefCase[];
};

describe(`cross-validation with Qiskit ${ref.qiskit}`, () => {
  it('covers every gate, 1–5 qubits, ideal and noisy', () => {
    const gates = new Set(ref.cases.flatMap((c) => c.ops.map((o) => o.g)));
    expect([...gates].sort()).toEqual(['CX', 'CZ', 'H', 'S', 'Sdg', 'T', 'Tdg', 'X', 'Y', 'Z']);
    expect(new Set(ref.cases.map((c) => c.n))).toEqual(new Set([1, 2, 3, 4, 5]));
    expect(ref.cases.some((c) => c.noise.p > 0 && c.noise.gamma > 0)).toBe(true);
  });

  it('density matrices agree with Qiskit to 1e-9 in every case', () => {
    let worst = 0, where = '';
    for (const c of ref.cases) {
      const rho = runNoisy(c, c.noise);
      for (let i = 0; i < c.re.length; i++) {
        const d = Math.max(Math.abs(rho.re[i] - c.re[i]), Math.abs(rho.im[i] - c.im[i]));
        if (d > worst) [worst, where] = [d, c.id];
      }
    }
    expect(worst, `worst case: ${where}`).toBeLessThan(ref.tolerance);
  });
});
