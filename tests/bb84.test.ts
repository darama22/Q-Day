import { describe, expect, it } from 'vitest';
import { eveForQber, h2, keyRate, qberLimit, qberTheory, runBB84, type BB84Params } from '../src/sim/bb84';

const base: BB84Params = { n: 200_000, noise: 0, eve: 0, sample: 0.1, threshold: 0.11, seed: 7 };

describe('BB84', () => {
  it('perfect channel, no Eve: QBER 0, about half the photons survive sifting, key accepted', () => {
    const r = runBB84(base);
    expect(r.qberTrue).toBe(0);
    expect(r.qberEst).toBe(0);
    expect(Math.abs(r.sifted / r.sent - 0.5)).toBeLessThan(0.01);
    expect(r.aborted).toBe(false);
    expect(r.secretKey).toBe(r.rawKey); // 1 − 2h(0) = 1
    expect(r.eveKnows).toBe(0);
  });

  it('full intercept-resend gives QBER ≈ 25 % and is detected', () => {
    const r = runBB84({ ...base, eve: 1 });
    expect(Math.abs(r.qberTrue - 0.25)).toBeLessThan(0.006);
    expect(r.aborted).toBe(true);
    expect(r.secretKey).toBe(0);
    expect(Math.abs(r.eveKnows - 0.5)).toBeLessThan(0.01); // right basis half of the time
  });

  it('channel noise alone gives QBER ≈ noise', () => {
    const r = runBB84({ ...base, noise: 0.05 });
    expect(Math.abs(r.qberTrue - 0.05)).toBeLessThan(0.004);
  });

  it('simulation matches the closed form Q = a(1−e) + e(1−a), a = f/4', () => {
    for (const [noise, eve] of [[0.02, 0.3], [0.05, 0.6], [0.1, 0.2]]) {
      const r = runBB84({ ...base, noise, eve });
      expect(Math.abs(r.qberTrue - qberTheory(noise, eve))).toBeLessThan(0.006);
    }
  });

  it('is reproducible with a seed', () => {
    const a = runBB84({ ...base, n: 5000, eve: 0.4, noise: 0.03 });
    const b = runBB84({ ...base, n: 5000, eve: 0.4, noise: 0.03 });
    expect(a).toEqual(b);
  });

  it('key-rate bound: 1 − 2h(Q) hits zero near 11 %', () => {
    expect(h2(0.5)).toBeCloseTo(1, 12);
    expect(keyRate(0)).toBe(1);
    const lim = qberLimit();
    expect(lim).toBeGreaterThan(0.11);
    expect(lim).toBeLessThan(0.111);
    expect(keyRate(0.12)).toBe(0);
  });

  it('eveForQber inverts qberTheory', () => {
    const f = eveForQber(0.02, 0.11)!;
    expect(qberTheory(0.02, f)).toBeCloseTo(0.11, 12);
    expect(eveForQber(0.2, 0.11)).toBe(0); // noise alone already exceeds the threshold
  });

  it('rejects invalid parameters', () => {
    expect(() => runBB84({ ...base, n: 0 })).toThrow(RangeError);
    expect(() => runBB84({ ...base, eve: 1.5 })).toThrow(RangeError);
  });
});
