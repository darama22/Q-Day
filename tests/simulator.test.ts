import { describe, expect, it } from 'vitest';
import { GATE_NAMES, H, S, X, dagger, isControlled, mul, targetMatrix, type GateName } from '../src/sim/gates';
import { StateVector } from '../src/sim/statevector';
import { DensityMatrix, amplitudeDampingKraus, depolarizingKraus, krausCompleteness } from '../src/sim/density';
import { MAX_QUBITS, mulberry32, runIdeal, runNoisy, sample, validateOp, type Circuit, type Op } from '../src/sim/circuit';
import { EXAMPLES, cczSteps } from '../src/sim/examples';
import { decodeCircuit, encodeCircuit, toQasm3 } from '../src/sim/qasm';

const EPS = 1e-12;
const ex = (id: string) => EXAMPLES.find((e) => e.id === id)!;
const close = (a: ArrayLike<number>, b: ArrayLike<number>, eps = EPS) => {
  expect(a.length).toBe(b.length);
  for (let i = 0; i < a.length; i++) expect(Math.abs(a[i] - b[i])).toBeLessThan(eps);
};

/** Random valid circuit (seeded) for property tests. */
function randomCircuit(rng: () => number, n: number, depth: number): Circuit {
  const c: Circuit = { n, ops: [] };
  for (let col = 0; col < depth; col++) {
    const g = GATE_NAMES[Math.floor(rng() * GATE_NAMES.length)];
    const t = Math.floor(rng() * n);
    const op: Op = { g, t, col };
    if (isControlled(g)) {
      if (n < 2) continue;
      op.c = (t + 1 + Math.floor(rng() * (n - 1))) % n;
    }
    if (validateOp(c, op) === null) c.ops.push(op);
  }
  return c;
}

describe('gates', () => {
  it('every gate matrix is unitary (U†U = I)', () => {
    for (const g of GATE_NAMES) {
      const U = targetMatrix(g);
      close(mul(dagger(U), U), [1, 0, 0, 0, 0, 0, 1, 0]);
    }
  });
  it('S² = Z and H² = I', () => {
    close(mul(S, S), targetMatrix('Z'));
    close(mul(H, H), [1, 0, 0, 0, 0, 0, 1, 0]);
  });
});

describe('state vector', () => {
  it('uses big-endian order: X on qubit 0 of 2 gives |10⟩ (index 2)', () => {
    const sv = new StateVector(2);
    sv.apply(X, 0);
    close(sv.probabilities(), [0, 0, 1, 0]);
  });

  it('CNOT(control 0 → target 1) maps |10⟩ to |11⟩', () => {
    const sv = new StateVector(2);
    sv.apply(X, 0);
    sv.apply(X, 1, 0);
    close(sv.probabilities(), [0, 0, 0, 1]);
  });

  it('Bell state: amplitudes 1/√2 on |00⟩ and |11⟩', () => {
    const sv = runIdeal(ex('bell').circuit);
    close(sv.re, [Math.SQRT1_2, 0, 0, Math.SQRT1_2]);
    close(sv.im, [0, 0, 0, 0]);
  });

  it('GHZ states (3 and 5 qubits): P = 1/2 on |0…0⟩ and |1…1⟩', () => {
    for (const id of ['ghz3', 'ghz5']) {
      const sv = runIdeal(ex(id).circuit);
      const p = sv.probabilities();
      expect(p[0]).toBeCloseTo(0.5, 12);
      expect(p[p.length - 1]).toBeCloseTo(0.5, 12);
      expect(p.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
    }
  });

  it('stays normalised over 500 random circuits (n = 1…5)', () => {
    const rng = mulberry32(42);
    for (let k = 0; k < 500; k++) {
      const n = 1 + (k % MAX_QUBITS);
      const sv = runIdeal(randomCircuit(rng, n, 30));
      expect(Math.abs(sv.norm2() - 1)).toBeLessThan(1e-12);
    }
  });
});

describe('algorithms', () => {
  it('Grover, 2 qubits: finds |11⟩ with probability 1', () => {
    expect(runIdeal(ex('grover2').circuit).probabilities()[3]).toBeCloseTo(1, 12);
  });

  it('Grover, 3 qubits, 2 iterations: P(|111⟩) = sin²(5θ), sin θ = 1/√8', () => {
    const theta = Math.asin(1 / Math.sqrt(8));
    const expected = Math.sin(5 * theta) ** 2; // ≈ 0.9453
    expect(runIdeal(ex('grover3').circuit).probabilities()[7]).toBeCloseTo(expected, 12);
    expect(expected).toBeCloseTo(0.9453, 4);
  });

  it('the 7-T CCZ decomposition equals diag(1,…,1,−1)', () => {
    const ops: Op[] = [];
    cczSteps().forEach((step, col) => step.forEach(([g, t, c]) => ops.push(c === undefined ? { g, t, col } : { g, t, c, col })));
    for (let basis = 0; basis < 8; basis++) {
      const sv = new StateVector(3);
      for (let q = 0; q < 3; q++) if (basis & (4 >> q)) sv.apply(X, q);
      for (const op of ops) sv.apply(targetMatrix(op.g), op.t, op.c);
      const sign = basis === 7 ? -1 : 1;
      for (let i = 0; i < 8; i++) {
        expect(sv.re[i]).toBeCloseTo(i === basis ? sign : 0, 12);
        expect(sv.im[i]).toBeCloseTo(0, 12);
      }
    }
  });

  it('Deutsch–Jozsa with a balanced oracle never measures inputs 00', () => {
    const p = runIdeal(ex('dj').circuit).probabilities();
    expect(p[0] + p[1]).toBeCloseTo(0, 12); // |00x⟩
  });
});

describe('density matrix and noise', () => {
  it('Kraus sets are trace preserving (Σ K†K = I)', () => {
    for (const p of [0, 0.1, 0.5, 1]) close(krausCompleteness(depolarizingKraus(p)), [1, 0, 0, 0, 0, 0, 1, 0]);
    for (const g of [0, 0.3, 1]) close(krausCompleteness(amplitudeDampingKraus(g)), [1, 0, 0, 0, 0, 0, 1, 0]);
  });

  it('noiseless density matrix reproduces the state vector (F = 1, purity = 1)', () => {
    const rng = mulberry32(7);
    for (let k = 0; k < 100; k++) {
      const c = randomCircuit(rng, 1 + (k % MAX_QUBITS), 20);
      const sv = runIdeal(c);
      const rho = runNoisy(c, { p: 0, gamma: 0 });
      expect(rho.fidelityWith(sv)).toBeCloseTo(1, 10);
      expect(rho.purity()).toBeCloseTo(1, 10);
      close(rho.probabilities(), sv.probabilities(), 1e-10);
    }
  });

  it('noisy evolution keeps Tr ρ = 1, ρ Hermitian, and lowers purity', () => {
    const rng = mulberry32(3);
    for (let k = 0; k < 50; k++) {
      const c = randomCircuit(rng, 1 + (k % MAX_QUBITS), 15);
      if (c.ops.length === 0) continue;
      const rho = runNoisy(c, { p: 0.05, gamma: 0.03 });
      expect(rho.trace()).toBeCloseTo(1, 12);
      const d = rho.dim;
      for (let r = 0; r < d; r++)
        for (let s = 0; s < d; s++) {
          expect(rho.re[r * d + s]).toBeCloseTo(rho.re[s * d + r], 12);
          expect(rho.im[r * d + s]).toBeCloseTo(-rho.im[s * d + r], 12);
        }
      expect(rho.purity()).toBeLessThan(1);
    }
  });

  it('full depolarization (p = 1) of one qubit gives I/2', () => {
    const rho = new DensityMatrix(1);
    rho.apply(H, 0);
    rho.applyKraus(depolarizingKraus(1), 0);
    close(rho.re, [0.5, 0, 0, 0.5]);
    close(rho.im, [0, 0, 0, 0]);
  });

  it('amplitude damping with γ = 1 sends |1⟩ to |0⟩', () => {
    const rho = new DensityMatrix(1);
    rho.apply(X, 0);
    rho.applyKraus(amplitudeDampingKraus(1), 0);
    close(rho.probabilities(), [1, 0]);
  });

  it('Bloch vectors: H|0⟩ → +x, S·H|0⟩ → +y, Bell qubits → centre', () => {
    const r = new DensityMatrix(1);
    r.apply(H, 0);
    close(r.bloch(0), [1, 0, 0]);
    r.apply(S, 0);
    close(r.bloch(0), [0, 1, 0]);
    const bell = runNoisy(ex('bell').circuit, { p: 0, gamma: 0 });
    close(bell.bloch(0), [0, 0, 0]);
    close(bell.bloch(1), [0, 0, 0]);
  });

  it('Bell fidelity decreases monotonically with depolarizing noise', () => {
    const c = ex('bell').circuit;
    const sv = runIdeal(c);
    let prev = 1 + EPS;
    for (const p of [0, 0.02, 0.05, 0.1, 0.2]) {
      const f = runNoisy(c, { p, gamma: 0 }).fidelityWith(sv);
      expect(f).toBeLessThan(prev);
      prev = f;
    }
  });
});

describe('permalinks, QASM and sampling', () => {
  it('encode → decode round-trips every example', () => {
    for (const e of EXAMPLES) {
      const back = decodeCircuit('#' + encodeCircuit(e.circuit));
      expect(back).not.toBeNull();
      expect(encodeCircuit(back!)).toBe(encodeCircuit(e.circuit));
    }
  });

  it('rejects malformed or invalid permalinks', () => {
    for (const bad of ['', '#n=9&c=', '#n=2&c=FOO.0.0', '#n=2&c=H.0.5', '#n=2&c=CX.0.1.1', '#n=2&c=H.0.0,H.0.0']) {
      expect(decodeCircuit(bad)).toBeNull();
    }
  });

  it('exports OpenQASM 3 with control before target', () => {
    const q = toQasm3(ex('bell').circuit);
    expect(q).toContain('OPENQASM 3.0;');
    expect(q).toContain('h q[0];');
    expect(q).toContain('cx q[0], q[1];');
    expect(q).toContain('c = measure q;');
  });

  it('sampling is reproducible with a seed and roughly follows Born probabilities', () => {
    const p = runIdeal(ex('bell').circuit).probabilities();
    const a = sample(p, 10000, mulberry32(1));
    const b = sample(p, 10000, mulberry32(1));
    expect(Array.from(a)).toEqual(Array.from(b));
    expect(a[1] + a[2]).toBe(0);
    expect(Math.abs(a[0] / 10000 - 0.5)).toBeLessThan(0.03);
  });

  it('gate list matches the controlled/single split', () => {
    const controlled: GateName[] = GATE_NAMES.filter(isControlled);
    expect(controlled).toEqual(['CX', 'CZ']);
  });
});
