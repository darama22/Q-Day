import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { synthesize, times, type EstimateRow } from '../src/watch/synthesis';

const rows = JSON.parse(readFileSync(new URL('../public/data/estimates.json', import.meta.url), 'utf8')).rows as EstimateRow[];
const s = synthesize(rows);

describe('what the estimates show (paper §3)', () => {
  it('counts the dataset', () => {
    expect(s.rows).toBe(58);
    expect(s.rsa + s.ecc).toBe(58);
    expect(s.papers).toBe(31);
  });

  it('measures the drop along the comparable Watch series', () => {
    expect(s.drop.first.id).toBe('fowler-2012');
    expect(s.drop.last.id).toBe('gidney-2025');
    expect(s.drop.factor).toBe(1000);
    expect(s.drop.years).toBe(13);
  });

  it('compares RSA-2048 with P-256 only inside one paper with identical assumptions', () => {
    expect(s.eccVsRsa?.rsa.id).toBe('gheorghiu-mosca-2019-rsa-e3');
    expect(s.eccVsRsa?.ecc.id).toBe('gheorghiu-mosca-2019-p256-e3');
    expect(s.eccVsRsa!.factor).toBeCloseTo(172 / 67.7, 9);
  });

  it('isolates the effect of the physical error rate', () => {
    expect(s.errorEffect?.lo.id).toBe('gheorghiu-mosca-2019-rsa-e5');
    expect(s.errorEffect!.factor).toBeCloseTo(172 / 9.78, 9);
  });

  it('derives the error-correction overhead and the logical range', () => {
    expect(s.overhead!.perLogical).toBeCloseTo(1_000_000 / 1399, 9);
    expect(s.logicalRange!.min.logicalQubits).toBe(1399);
    expect(s.logicalRange!.max.logicalQubits).toBe(4099);
  });

  it('formats factors with two significant figures', () => {
    expect(times(17.587, 'en-GB')).toBe('≈ 18×');
    expect(times(1000, 'en-GB')).toBe('≈ 1,000×');
    expect(times(2.54, 'en-GB')).toBe('≈ 2.5×');
    expect(times(2.54, 'es-ES')).toBe('≈ 2,5×');
  });
});

describe('run times in Spanish', () => {
  it('translates the units used in the dataset', async () => {
    const { runtimeIn } = await import('../src/watch/synthesis');
    expect(runtimeIn('< 1 week', 'es')).toBe('< 1 semana');
    expect(runtimeIn('12 h per run', 'es')).toBe('12 h por ejecución');
    expect(runtimeIn('3.14 days', 'es')).toBe('3,14 días');
    expect(runtimeIn('≈ 1 month', 'es')).toBe('≈ 1 mes');
    expect(runtimeIn('< 1 week', 'en')).toBe('< 1 week');
  });
});
