import type { Circuit, Op } from './circuit';
import type { GateName } from './gates';

export interface Example {
  id: string;
  circuit: Circuit;
  /** Basis states (as bit strings, qubit 0 leftmost) that count as "success". */
  success?: string[];
  /** Reference in the bibliography (key of REFERENCES). */
  ref?: string;
}

/** Build ops column by column: each inner array is one time step. */
function cols(steps: [GateName, number, number?][][]): Op[] {
  const ops: Op[] = [];
  steps.forEach((step, col) => {
    for (const [g, t, c] of step) ops.push(c === undefined ? { g, t, col } : { g, t, c, col });
  });
  return ops;
}

export const EXAMPLES: Example[] = [
  {
    id: 'bell',
    circuit: { n: 2, ops: cols([[['H', 0]], [['CX', 1, 0]]]) },
    success: ['00', '11'],
    ref: 'nielsen2010',
  },
  {
    id: 'ghz3',
    circuit: { n: 3, ops: cols([[['H', 0]], [['CX', 1, 0]], [['CX', 2, 1]]]) },
    success: ['000', '111'],
    ref: 'ghz1989',
  },
  {
    id: 'ghz5',
    circuit: { n: 5, ops: cols([[['H', 0]], [['CX', 1, 0]], [['CX', 2, 1]], [['CX', 3, 2]], [['CX', 4, 3]]]) },
    success: ['00000', '11111'],
    ref: 'ghz1989',
  },
  {
    // Deutsch–Jozsa, 2 input qubits + 1 ancilla (q2).
    // Balanced oracle f(x0,x1) = x0 ⊕ x1, implemented as CX(q0→q2), CX(q1→q2).
    // Measuring the inputs gives 00 with probability 0 iff f is balanced.
    id: 'dj',
    circuit: {
      n: 3,
      ops: cols([
        [['X', 2]],
        [['H', 0], ['H', 1], ['H', 2]],
        [['CX', 2, 0]],
        [['CX', 2, 1]],
        [['H', 0], ['H', 1]],
      ]),
    },
    success: ['110', '111'],
    ref: 'deutsch1992',
  },
  {
    // Grover, 2 qubits, marked state |11⟩, one iteration (success probability 1).
    id: 'grover2',
    circuit: {
      n: 2,
      ops: cols([
        [['H', 0], ['H', 1]],
        [['CZ', 1, 0]], // oracle: phase flip on |11⟩
        [['H', 0], ['H', 1]],
        [['X', 0], ['X', 1]],
        [['CZ', 1, 0]],
        [['X', 0], ['X', 1]],
        [['H', 0], ['H', 1]], // diffusion
      ]),
    },
    success: ['11'],
    ref: 'grover1996',
  },
  {
    // Grover, 3 qubits, marked state |111⟩, two iterations
    // (success probability sin²(5θ) with sin θ = 1/√8, ≈ 0.945).
    id: 'grover3',
    circuit: { n: 3, ops: grover3Ops() },
    success: ['111'],
    ref: 'grover1996',
  },
];

/**
 * CCZ on qubits (0,1,2) with the standard 7-T phase-polynomial circuit, using
 *   4·x0·x1·x2 = x0 + x1 + x2 − (x0⊕x1) − (x0⊕x2) − (x1⊕x2) + (x0⊕x1⊕x2),
 * so that exp(iπ/4 · RHS) = (−1)^(x0·x1·x2). CNOTs compute the parities in place.
 */
export function cczSteps(): [GateName, number, number?][][] {
  return [
    [['T', 0], ['T', 1], ['T', 2]],
    [['CX', 1, 0]], [['Tdg', 1]], //            q1 = x0⊕x1
    [['CX', 2, 0]], [['Tdg', 2]], //            q2 = x0⊕x2
    [['CX', 2, 1]], [['Tdg', 2]], //            q2 = x1⊕x2
    [['CX', 2, 0]], [['T', 2]], //              q2 = x0⊕x1⊕x2
    [['CX', 2, 1]], //                          q2 = x2 (restored)
    [['CX', 1, 0]], //                          q1 = x1 (restored)
  ];
}

function grover3Ops(): Op[] {
  const H3: [GateName, number][] = [['H', 0], ['H', 1], ['H', 2]];
  const X3: [GateName, number][] = [['X', 0], ['X', 1], ['X', 2]];
  const iteration = [...cczSteps(), H3, X3, ...cczSteps(), X3, H3];
  return cols([H3, ...iteration, ...iteration]);
}
