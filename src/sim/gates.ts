/**
 * 2×2 complex matrices stored row-major and interleaved:
 * [a_re, a_im, b_re, b_im, c_re, c_im, d_re, d_im]  for  [[a, b], [c, d]].
 *
 * Qubit convention (textbook / big-endian): in a register of n qubits,
 * qubit 0 is the LEFTMOST symbol of a ket |q0 q1 … q_{n-1}⟩, i.e. the most
 * significant bit of the basis index. Qiskit uses the opposite order; see
 * qasm.ts for the note added to exported circuits.
 */
export type Mat2 = readonly [number, number, number, number, number, number, number, number];

const R = Math.SQRT1_2;

export const I2: Mat2 = [1, 0, 0, 0, 0, 0, 1, 0];
export const H: Mat2 = [R, 0, R, 0, R, 0, -R, 0];
export const X: Mat2 = [0, 0, 1, 0, 1, 0, 0, 0];
export const Y: Mat2 = [0, 0, 0, -1, 0, 1, 0, 0];
export const Z: Mat2 = [1, 0, 0, 0, 0, 0, -1, 0];
export const S: Mat2 = [1, 0, 0, 0, 0, 0, 0, 1];
export const T: Mat2 = [1, 0, 0, 0, 0, 0, R, R];
export const Sdg: Mat2 = [1, 0, 0, 0, 0, 0, 0, -1];
export const Tdg: Mat2 = [1, 0, 0, 0, 0, 0, R, -R];

export const SINGLE_QUBIT_GATES = { H, X, Y, Z, S, T, Sdg, Tdg } as const;
export type SingleGateName = keyof typeof SINGLE_QUBIT_GATES;
export type ControlledGateName = 'CX' | 'CZ';
export type GateName = SingleGateName | ControlledGateName;

export const GATE_NAMES: readonly GateName[] = ['H', 'X', 'Y', 'Z', 'S', 'T', 'Sdg', 'Tdg', 'CX', 'CZ'];

/** Display symbol for each gate. */
export const GATE_SYMBOL: Record<GateName, string> = {
  H: 'H', X: 'X', Y: 'Y', Z: 'Z', S: 'S', T: 'T', Sdg: 'S†', Tdg: 'T†', CX: 'CNOT', CZ: 'CZ',
};

/** Target matrix of a (possibly controlled) gate. */
export function targetMatrix(g: GateName): Mat2 {
  if (g === 'CX') return X;
  if (g === 'CZ') return Z;
  return SINGLE_QUBIT_GATES[g];
}

export function isControlled(g: GateName): g is ControlledGateName {
  return g === 'CX' || g === 'CZ';
}

/** Conjugate transpose. */
export function dagger(m: Mat2): Mat2 {
  return [m[0], -m[1], m[4], -m[5], m[2], -m[3], m[6], -m[7]];
}

/** Matrix product a·b. */
export function mul(a: Mat2, b: Mat2): Mat2 {
  const e = (i: number, j: number, M: Mat2) => [M[(i * 2 + j) * 2], M[(i * 2 + j) * 2 + 1]] as const;
  const out: number[] = [];
  for (let i = 0; i < 2; i++)
    for (let j = 0; j < 2; j++) {
      let re = 0;
      let im = 0;
      for (let k = 0; k < 2; k++) {
        const [ar, ai] = e(i, k, a);
        const [br, bi] = e(k, j, b);
        re += ar * br - ai * bi;
        im += ar * bi + ai * br;
      }
      out.push(re, im);
    }
  return out as unknown as Mat2;
}

export function scale(m: Mat2, s: number): Mat2 {
  return m.map((v) => v * s) as unknown as Mat2;
}
