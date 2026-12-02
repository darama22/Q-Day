import { describe, expect, it } from 'vitest';
import { distance, distanceEffect, logicalError, megaqubitDays, model, patchQubits } from '../src/physics/surface';

describe('surface-code model', () => {
  it('reproduces the scaling rule of Gidney & Ekerå (p = 10⁻³: 10^(−⌈d/2 + 1⌉) per cycle)', () => {
    for (const d of [3, 9, 15, 25, 27, 31]) expect(Math.log10(logicalError(1e-3, d))).toBeCloseTo(-Math.ceil(d / 2 + 1), 9);
  });

  it('reproduces their RSA-2048 distance and patch size (226 × 63 × 0.75 patches, 25 × 10⁹ cycles, 27 % failure)', () => {
    const patchCycles = 226 * 63 * 0.75 * 25e9;
    expect(distance(1e-3, patchCycles, 0.27)).toBe(27);
    expect(patchQubits(27)).toBe(1568);
  });

  it('needs a larger distance for longer or wider computations, and none above threshold', () => {
    expect(distance(1e-3, 1e18, 0.1)!).toBeGreaterThan(distance(1e-3, 1e12, 0.1)!);
    expect(distance(1e-2, 1e12, 0.1)).toBeNull();
    expect(distance(2e-2, 1e12, 0.1)).toBeNull();
  });

  it('keeps the failure probability within the budget', () => {
    const r = model({ nL: 1399, toffoli: 6.5e9 }, { p: 1e-3, cycle: 1e-6, reaction: 10e-6 });
    expect(r.failure!).toBeLessThanOrEqual(0.1);
    expect(r.seconds).toBeCloseTo(65_000, 6);
    expect(r.physical).toBe(1399 * patchQubits(r.d!));
  });

  it('explains part of the 10⁻³ → 10⁻⁵ effect through code distance alone', () => {
    const k = distanceEffect(1e-3, 1e-5, 1e15)!;
    expect(k).toBeGreaterThan(5);
    expect(k).toBeLessThan(172 / 9.78); // less than the whole effect reported by Gheorghiu & Mosca
  });

  it('measures space–time volume in megaqubit-days', () => {
    expect(megaqubitDays(20e6, 8)).toBeCloseTo(20 / 3, 9);
  });
});
