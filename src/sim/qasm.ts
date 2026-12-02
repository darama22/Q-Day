import { GATE_NAMES, isControlled, type GateName } from './gates';
import { sortedOps, validateOp, MAX_QUBITS, type Circuit, type Op } from './circuit';

const QASM_NAME: Record<GateName, string> = {
  H: 'h', X: 'x', Y: 'y', Z: 'z', S: 's', T: 't', Sdg: 'sdg', Tdg: 'tdg', CX: 'cx', CZ: 'cz',
};

/** Export to OpenQASM 3 (Cross et al., 2022). */
export function toQasm3(c: Circuit): string {
  const lines = [
    'OPENQASM 3.0;',
    'include "stdgates.inc";',
    '// Exported from Q-Day. Qubit q[0] is the LEFTMOST bit in Q-Day kets |q0 q1 …⟩.',
    '// Qiskit prints bit strings little-endian (q[0] rightmost): reverse them to compare.',
    `qubit[${c.n}] q;`,
    `bit[${c.n}] c;`,
  ];
  for (const op of sortedOps(c)) {
    const name = QASM_NAME[op.g];
    lines.push(op.c === undefined ? `${name} q[${op.t}];` : `${name} q[${op.c}], q[${op.t}];`);
  }
  lines.push('c = measure q;');
  return lines.join('\n') + '\n';
}

/* ------------------------------------------------------------------ */
/* Permalinks: the whole circuit lives in the URL hash, e.g.           */
/*   #n=2&c=H.0.0,CX.1.1.0   (gate.col.target[.control])               */
/* ------------------------------------------------------------------ */

export function encodeCircuit(c: Circuit): string {
  const ops = sortedOps(c)
    .map((o) => [o.g, o.col, o.t, ...(o.c === undefined ? [] : [o.c])].join('.'))
    .join(',');
  return `n=${c.n}&c=${ops}`;
}

/** Parse a permalink; returns null on any malformed or invalid input. */
export function decodeCircuit(hash: string): Circuit | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const n = Number(params.get('n'));
  if (!Number.isInteger(n) || n < 1 || n > MAX_QUBITS) return null;
  const circuit: Circuit = { n, ops: [] };
  const raw = params.get('c') ?? '';
  if (raw.length > 4000) return null;
  for (const tok of raw.split(',').filter(Boolean)) {
    const [g, ...nums] = tok.split('.');
    if (!(GATE_NAMES as readonly string[]).includes(g)) return null;
    const [col, t, ctrl] = nums.map(Number);
    const op: Op = { g: g as GateName, col, t };
    if (isControlled(op.g)) op.c = ctrl;
    if (validateOp(circuit, op) !== null) return null;
    circuit.ops.push(op);
  }
  return circuit;
}
