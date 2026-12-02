import { describe, expect, it } from 'vitest';
import { mosca } from '../src/mosca';

describe("Mosca's inequality", () => {
  it('is safe with a margin when x + y < z', () => {
    const r = mosca({ x: 10, y: 5, z: 20 });
    expect(r.margin).toBe(5);
    expect(r.atRisk).toBe(false);
    expect(r.exposedYears).toBe(0);
  });

  it('x + y = z is the boundary: not at risk, nothing exposed', () => {
    const r = mosca({ x: 10, y: 5, z: 15 });
    expect(r.atRisk).toBe(false);
    expect(r.exposedYears).toBe(0);
  });

  it('when late, exposes the traffic produced between z − x and y', () => {
    const r = mosca({ x: 10, y: 5, z: 12 });
    expect(r.margin).toBe(-3);
    expect(r.atRisk).toBe(true);
    expect([r.exposedStart, r.exposedEnd, r.exposedYears]).toEqual([2, 5, 3]);
  });

  it('if the shelf life alone exceeds z, everything until migration is exposed', () => {
    const r = mosca({ x: 25, y: 5, z: 10 });
    expect([r.exposedStart, r.exposedYears]).toEqual([0, 5]);
  });

  it('rejects negative or non-finite inputs', () => {
    expect(() => mosca({ x: -1, y: 0, z: 1 })).toThrow(RangeError);
    expect(() => mosca({ x: 1, y: Number.NaN, z: 1 })).toThrow(RangeError);
  });
});
