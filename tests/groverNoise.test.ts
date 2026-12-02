import { describe, expect, it } from 'vitest';
import { advantage, classicalSuccess, groverCurve, groverIdeal, groverOptimalK, noiseThreshold } from '../src/sim/groverNoise';
import { EXAMPLES } from '../src/sim/examples';
import { runIdeal } from '../src/sim/circuit';

describe('Experiment A: Grover under noise', () => {
  it('noiseless curve equals sin²((2k+1)θ) for n = 2…5', () => {
    for (let n = 2; n <= 5; n++) {
      const c = groverCurve(n, 0, 8);
      c.forEach((v, k) => expect(v).toBeCloseTo(groverIdeal(n, k), 10));
    }
  });

  it('agrees with the gate-level 3-qubit Grover example (2 iterations)', () => {
    const gateLevel = runIdeal(EXAMPLES.find((e) => e.id === 'grover3')!.circuit).probabilities()[7];
    expect(groverCurve(3, 0, 2)[2]).toBeCloseTo(gateLevel, 10);
  });

  it('full depolarization leaves only a random guess (1/N)', () => {
    const c = groverCurve(4, 1, 3);
    c.forEach((v) => expect(v).toBeCloseTo(1 / 16, 10));
  });

  it('more noise never helps: the best success probability decreases with p', () => {
    let prev = Infinity;
    for (const p of [0, 0.01, 0.03, 0.06, 0.1]) {
      const best = Math.max(...groverCurve(4, p, 6));
      expect(best).toBeLessThan(prev + 1e-12);
      prev = best;
    }
  });

  it('optimal iteration counts and classical baseline', () => {
    expect([2, 3, 4, 5].map(groverOptimalK)).toEqual([1, 2, 3, 4]);
    expect(classicalSuccess(4, 0)).toBeCloseTo(1 / 16, 12);
    expect(classicalSuccess(2, 5)).toBe(1);
  });

  it('a noise threshold exists and lies between 0 and the point where noise wins', () => {
    expect(advantage(3, 0)).toBeGreaterThan(0.5);
    const pStar = noiseThreshold(3)!;
    expect(pStar).toBeGreaterThan(0);
    expect(advantage(3, pStar * 0.9)).toBeGreaterThan(0);
    expect(advantage(3, pStar * 1.1)).toBeLessThanOrEqual(0);
  });
});
