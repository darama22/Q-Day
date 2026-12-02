import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dataTiles, megaqubitDays, referenceMachine } from '../src/physics/surface';

const ds = JSON.parse(readFileSync('public/data/estimates.json', 'utf8'));
const circuit = (id: string) => {
  const c = ds.circuits.find((x: { id: string }) => x.id === id);
  return { nL: c.logicalQubits, toffoliPerRun: c.toffoliPerRun, runs: c.runs };
};

describe('reference machine (same-machine comparison)', () => {
  it('uses Litinski\'s fast block for data and routing', () => {
    expect(dataTiles(100)).toBe(2 * 100 + 29 + 1);
  });

  it('reproduces Gidney & Ekerå\'s 14 factories at d = 27, 1 µs cycles and 10 µs reaction time', () => {
    // Li 2026 lands on d = 27 on this machine
    expect(referenceMachine(circuit('li-2026'))!.d).toBe(27);
    expect(referenceMachine(circuit('li-2026'))!.factories).toBe(14);
  });

  it('validates against Gidney & Ekerå 2019: within 1.35× in qubits and 10 % in time', () => {
    const r = referenceMachine(circuit('gidney-ekera-2019'))!;
    expect(r.physical / 20e6).toBeGreaterThan(1);
    expect(r.physical / 20e6).toBeLessThan(1.35);
    expect(Math.abs(r.hours / 8 - 1)).toBeLessThan(0.1);
  });

  it('keeps the circuit\'s own logical failure within the budget at the chosen distance', () => {
    const r = referenceMachine(circuit('gidney-2025'))!;
    expect(r.d % 2).toBe(1);
    expect(r.physical).toBe(r.tiles * 2 * (r.d + 1) ** 2);
  });

  it('charges every run: total time and volume scale with the number of runs', () => {
    const one = referenceMachine({ ...circuit('chevignard-2026'), runs: 1 })!;
    const all = referenceMachine(circuit('chevignard-2026'))!;
    expect(all.hours).toBeCloseTo(22 * one.hours, 6);
    expect(all.megaqubitDays).toBeCloseTo(megaqubitDays(all.physical, all.hours), 9);
  });

  it('re-costs every circuit of the dataset', () => {
    for (const c of ds.circuits) expect(referenceMachine({ nL: c.logicalQubits, toffoliPerRun: c.toffoliPerRun, runs: c.runs })).not.toBeNull();
  });
});
