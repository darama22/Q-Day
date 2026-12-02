/**
 * Q-Day Watch indicators, computed from the open datasets (no hand-typed numbers):
 *  - qubits needed: the most recent estimate in the Watch series (RSA-2048, planar surface code, 10⁻³ error);
 *  - largest processor: the most qubits in a verified, gate-based processor;
 *  - gap: needed / largest (orders of magnitude still to go);
 *  - standards: post-quantum standards published by NIST.
 */
export interface HwRow { id: string; system: string; org: string; year: number; qubits: number; kind?: string; status: string; source: string }
export interface RsaRow {
  id: string; authors: string; year: number; date?: string; target?: string; level?: string; watch?: boolean;
  physicalQubits: number; approx: string; runtime: string | null; source: string; status: string;
}
export interface PqcRow { id: string; scheme: string; state: string; year: number | null; status: string }

export interface Indicators {
  needed: RsaRow;
  previous: RsaRow | null;
  largest: HwRow;
  gap: number;
  /** log10 of the gap, for "orders of magnitude" */
  gapOrders: number;
  standards: PqcRow[];
  estimates: RsaRow[];
}

export function computeIndicators(hw: HwRow[], rsa: RsaRow[], pqc: PqcRow[]): Indicators {
  // only the comparable series feeds the headline: RSA-2048, physical level, planar surface code at 10⁻³ (rows flagged `watch`)
  const key = (r: RsaRow) => r.date ?? String(r.year);
  const est = rsa.filter((r) => r.watch && r.target === 'RSA-2048' && r.level === 'physical').sort((a, b) => key(a).localeCompare(key(b)));
  const needed = est[est.length - 1];
  const previous = est.length > 1 ? est[est.length - 2] : null;
  const procs = hw.filter((r) => (r.kind ?? 'processor') === 'processor' && r.status === 'verified');
  if (!needed || !procs.length) throw new Error('watch: datasets are empty');
  const largest = procs.reduce((a, b) => (b.qubits > a.qubits || (b.qubits === a.qubits && b.year > a.year) ? b : a));
  const gap = needed.physicalQubits / largest.qubits;
  return {
    needed, previous, largest, gap, gapOrders: Math.log10(gap),
    standards: pqc.filter((r) => r.state === 'standard'),
    estimates: est,
  };
}

/** 3571 → "≈ 3,600×" (two significant figures). */
export function formatGap(g: number, locale: string): string {
  const p = 10 ** Math.max(0, Math.floor(Math.log10(g)) - 1);
  return `≈ ${(Math.round(g / p) * p).toLocaleString(locale)}×`;
}

export async function loadIndicators(base = './data/'): Promise<Indicators> {
  const get = async <T>(f: string) => (await (await fetch(`${base}${f}`, { cache: 'no-cache' })).json()) as { rows: T[] };
  const [hw, rsa, pqc] = await Promise.all([get<HwRow>('hardware.json'), get<RsaRow>('estimates.json'), get<PqcRow>('pqc.json')]);
  return computeIndicators(hw.rows, rsa.rows, pqc.rows);
}
