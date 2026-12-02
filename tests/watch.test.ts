import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { computeIndicators, formatGap } from '../src/watch/indicators';

const read = (f: string) => JSON.parse(readFileSync(new URL(`../public/data/${f}`, import.meta.url), 'utf8')).rows;

describe('Q-Day Watch indicators', () => {
  const ind = computeIndicators(read('hardware.json'), read('estimates.json'), read('pqc.json'));

  it('takes the most recent RSA-2048 estimate of the Watch series', () => {
    expect(ind.needed.id).toBe('gidney-2025');
    expect(ind.previous?.id).toBe('jacinto-2025');
  });

  it('keeps non-comparable estimates (other targets, logical counts, other hardware) out of the series', () => {
    expect(ind.estimates.map((e) => e.id)).toEqual(['fowler-2012', 'gheorghiu-mosca-2019-rsa-e3', 'gidney-ekera-2019', 'jacinto-2025', 'gidney-2025']);
    expect(ind.estimates.every((e) => e.target === 'RSA-2048' && e.level === 'physical')).toBe(true);
  });

  it('uses the largest verified gate-based processor, not qubit arrays', () => {
    expect(ind.largest.kind).toBe('processor');
    expect(ind.largest.id).not.toBe('caltech-array-2025');
    expect(ind.largest.qubits).toBe(280);
  });

  it('gap = needed / largest', () => {
    expect(ind.gap).toBeCloseTo(1_000_000 / 280, 9);
    expect(formatGap(ind.gap, 'en-GB')).toBe('≈ 3,600×');
  });

  it('counts the published PQC standards', () => {
    expect(ind.standards.map((s) => s.id)).toEqual(['fips-203', 'fips-204', 'fips-205']);
  });
});
