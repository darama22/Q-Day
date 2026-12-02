/**
 * What the estimates dataset shows (paper §3), computed from public/data/estimates.json so that
 * no number in the text is typed by hand. Pure functions; tested in tests/synthesis.test.ts.
 */
export interface Assumptions { physicalError: number | string | null; code: string | null; cycle: string | null }
export interface EstimateRow {
  id: string; target: string; level: 'logical' | 'physical'; authors: string; title: string;
  year: number; date: string; source: string; watch: boolean;
  logicalQubits: number | null; physicalQubits: number | null; toffoli: number | null;
  assumptions: Assumptions | null; status: string;
}

export interface Synthesis {
  rows: number;
  papers: number;
  rsa: number;
  ecc: number;
  /** Watch series: first and latest physical-qubit estimate for RSA-2048 and the factor between them */
  drop: { first: EstimateRow; last: EstimateRow; factor: number; years: number };
  /** same paper, same assumptions (10⁻³ error, one-day target): RSA-2048 vs P-256 */
  eccVsRsa: { rsa: EstimateRow; ecc: EstimateRow; factor: number } | null;
  /** same paper and target, only the physical error changes (10⁻³ → 10⁻⁵) */
  errorEffect: { hi: EstimateRow; lo: EstimateRow; factor: number } | null;
  /** physical qubits per logical qubit in the latest Watch estimate (an upper bound when the count is one) */
  overhead: { row: EstimateRow; perLogical: number } | null;
  /** fewest and most logical qubits stated for RSA-2048 */
  logicalRange: { min: EstimateRow; max: EstimateRow } | null;
}

const byDate = (a: EstimateRow, b: EstimateRow) => a.date.localeCompare(b.date);
const err = (r: EstimateRow) => (typeof r.assumptions?.physicalError === 'number' ? r.assumptions.physicalError : null);

export function synthesize(all: EstimateRow[]): Synthesis {
  const rows = all.filter((r) => r.status === 'verified');
  const series = rows.filter((r) => r.watch && r.target === 'RSA-2048' && r.level === 'physical' && r.physicalQubits).sort(byDate);
  if (series.length < 2) throw new Error('synthesis: the Watch series needs at least two estimates');
  const first = series[0], last = series[series.length - 1];

  // pairs from one paper that differ in exactly one thing
  const phys = rows.filter((r) => r.level === 'physical' && r.physicalQubits);
  let eccVsRsa: Synthesis['eccVsRsa'] = null, errorEffect: Synthesis['errorEffect'] = null;
  for (const a of phys)
    for (const b of phys) {
      if (a === b || a.source !== b.source) continue;
      if (a.target === 'RSA-2048' && b.target === 'ECC-256' && err(a) !== null && err(a) === err(b) && err(a) === 1e-3)
        eccVsRsa = { rsa: a, ecc: b, factor: a.physicalQubits! / b.physicalQubits! };
      if (a.target === b.target && a.target === 'RSA-2048' && err(a) === 1e-3 && err(b) !== null && err(b)! < 1e-3)
        errorEffect = { hi: a, lo: b, factor: a.physicalQubits! / b.physicalQubits! };
    }

  const overhead = last.logicalQubits ? { row: last, perLogical: last.physicalQubits! / last.logicalQubits } : null;
  const logical = rows.filter((r) => r.target === 'RSA-2048' && r.logicalQubits);
  const logicalRange = logical.length
    ? { min: logical.reduce((a, b) => (b.logicalQubits! < a.logicalQubits! ? b : a)), max: logical.reduce((a, b) => (b.logicalQubits! > a.logicalQubits! ? b : a)) }
    : null;

  return {
    rows: rows.length,
    papers: new Set(rows.map((r) => r.source)).size,
    rsa: rows.filter((r) => r.target.startsWith('RSA-')).length,
    ecc: rows.filter((r) => r.target.startsWith('ECC-')).length,
    drop: { first, last, factor: first.physicalQubits! / last.physicalQubits!, years: Number(last.date.slice(0, 4)) - Number(first.date.slice(0, 4)) },
    eccVsRsa, errorEffect, overhead, logicalRange,
  };
}

/** 2.54 → "≈ 2.5×", 17.59 → "≈ 18×", 1000 → "≈ 1,000×" (two significant figures) */
export function times(x: number, locale: string): string {
  if (x < 10) return `≈ ${x.toLocaleString(locale, { maximumFractionDigits: 1 })}×`;
  const p = 10 ** Math.max(0, Math.floor(Math.log10(x)) - 1);
  return `≈ ${(Math.round(x / p) * p).toLocaleString(locale)}×`;
}

/** run-time strings of the dataset ("< 1 week", "12 h per run") in Spanish; other languages unchanged */
export function runtimeIn(s: string, lang: string): string {
  if (lang !== 'es') return s;
  return s.replace(/(\d)\.(\d)/g, '$1,$2').replace(/\bweeks?\b/g, (w) => (w === 'week' ? 'semana' : 'semanas'))
    .replace(/\bmonths?\b/g, (w) => (w === 'month' ? 'mes' : 'meses')).replace(/\bdays?\b/g, (w) => (w === 'day' ? 'día' : 'días'))
    .replace(/\bper run\b/g, 'por ejecución').replace(/\(fixed target\)/g, '(objetivo fijado)');
}
