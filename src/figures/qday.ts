/**
 * Figures for the paper's thesis ("how far is Q-Day, and why noise is the bottleneck").
 *
 *  Figure 1 — the gap: physical qubits of verified gate-based processors vs published RSA-2048
 *             resource estimates, by year (log scale). Read from public/data, no hand-typed numbers.
 *             The same data fill the inline values of §2 (elements with data-q="…").
 *  Figure 6 — Grover under noise: best margin over classical search as a function of the
 *             depolarizing probability per qubit and per algorithmic step, n = 2…5, and the
 *             threshold p* where the margin vanishes. Computed live by src/sim/groverNoise.ts.
 */
import { lang, onLangChange } from '../i18n';
import { download, h, lineChart, toCsv, type Series } from '../ui/svg';
import { computeIndicators, formatGap, type HwRow, type Indicators, type RsaRow, type PqcRow } from '../watch/indicators';
import { advantage, noiseThreshold } from '../sim/groverNoise';
import { runtimeIn, synthesize, times, type EstimateRow } from '../watch/synthesis';

const L = (en: string, es: string) => (lang() === 'es' ? es : en);
const loc = () => (lang() === 'es' ? 'es-ES' : 'en-GB');
const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
const pow10 = (e: number) => `10${String(e).split('').map((d) => SUP[d] ?? d).join('')}`;

type ProcRow = HwRow & { err2q?: number | null; technology?: string };
type EstRow = EstimateRow & { approx?: string; runtime?: string | null; targetDetail?: string };
interface GapData { ind: Indicators; procs: ProcRow[]; est: EstRow[] }

/** error assumed by the two most recent RSA-2048 estimates (uniform gate error 0.1 %) */
const ASSUMED_ERR = 1e-3;
const pct = (e: number) => `${(e * 100).toLocaleString(loc(), { maximumFractionDigits: 3 })} %`;

/** Figure 1b — the gap in errors: two-qubit gate error stated in each source abstract. */
function drawErrors({ procs }: GapData): void {
  const host = document.getElementById('fig-err');
  if (!host) return;
  const withErr = procs.filter((p) => typeof p.err2q === 'number');
  const chart = lineChart({
    width: 640, height: 260, x: [2022.5, 2026], y: [Math.log10(4e-4), Math.log10(5e-3)],
    xTicks: [2023, 2024, 2025, 2026], yTicks: [5e-4, 1e-3, 2e-3, 4e-3].map(Math.log10),
    xLabel: L('Year of publication', 'Año de publicación'), yLabel: L('Two-qubit gate error', 'Error de puerta de dos qubits'),
    fmtX: String, fmtY: (e) => pct(Number((10 ** e).toPrecision(2))), legend: 'left',
    hlines: [{ y: Math.log10(ASSUMED_ERR), label: L('0.1 %: assumed by the RSA-2048 estimates', '0,1 %: lo que suponen las estimaciones para RSA-2048') }],
    series: [{ label: L('Verified processors (value in the abstract)', 'Procesadores verificados (valor del resumen)'), points: withErr.map((p) => [p.year, Math.log10(p.err2q!)] as [number, number]), cls: 's1', dots: true }],
    ariaLabel: L('Two-qubit gate error of verified processors against the 0.1 % assumed by RSA-2048 estimates', 'Error de puerta de dos qubits de los procesadores verificados frente al 0,1 % que suponen las estimaciones'),
  });
  host.replaceChildren(chart);
  const table = document.getElementById('fig-err-table');
  if (table) {
    const rows = [...procs].sort((a, b) => (a.err2q ?? 1) - (b.err2q ?? 1));
    table.replaceChildren(h('table', {},
      h('thead', {}, h('tr', {}, h('th', {}, L('system', 'sistema')), h('th', {}, L('year', 'año')), h('th', {}, 'qubits'), h('th', {}, L('2q error', 'error 2q')))),
      h('tbody', {}, ...rows.map((p) => h('tr', { class: p.err2q == null ? 'dim' : (p.err2q < ASSUMED_ERR ? 'ok' : '') },
        h('td', {}, `${p.system} · ${p.org}`), h('td', {}, String(p.year)), h('td', {}, p.qubits.toLocaleString(loc())),
        h('td', {}, p.err2q == null ? L('not in abstract', 'no figura en el resumen') : pct(p.err2q)))))));
  }
}

async function loadGap(): Promise<GapData> {
  const get = async <T>(f: string) => (await (await fetch(`./data/${f}`, { cache: 'no-cache' })).json()) as { rows: T[] };
  const [hw, rsa, pqc] = await Promise.all([get<HwRow>('hardware.json'), get<RsaRow>('estimates.json'), get<PqcRow>('pqc.json')]);
  const procs = hw.rows.filter((r) => (r.kind ?? 'processor') === 'processor' && r.status === 'verified').sort((a, b) => a.year - b.year);
  return { ind: computeIndicators(hw.rows, rsa.rows, pqc.rows), procs, est: rsa.rows as unknown as EstRow[] };
}

/** run times in the dataset are written in English ("8 hours", "< 1 week") */
const tr = (r: string | null) => {
  if (!r) return '—';
  if (lang() !== 'es') return r;
  return runtimeIn(r, 'es').replace(/\bhours?\b/, (m) => (m === 'hour' ? 'hora' : 'horas')).replace(/\bweeks?\b/, (m) => (m === 'week' ? 'semana' : 'semanas')).replace(/\bdays?\b/, (m) => (m === 'day' ? 'día' : 'días'));
};

function errValues({ procs }: GapData): Record<string, string> {
  const w = procs.filter((p) => typeof p.err2q === 'number');
  if (!w.length) return {};
  const best = w.reduce((a, b) => (b.err2q! < a.err2q! ? b : a));
  const below = w.filter((p) => p.err2q! < ASSUMED_ERR);
  return {
    errN: String(w.length),
    errBest: `${pct(best.err2q!)} (${best.system.split(':')[0]}, ${best.qubits.toLocaleString(loc())} qubits)`,
    errBelow: String(below.length),
  };
}

const who = (r: EstimateRow) => {
  const a = r.authors.split(',').map((x) => x.trim());
  return `${a.length > 2 ? `${a[0]} ${L('et al.', 'et al.')}` : a.join(L(' & ', ' y '))} (${r.year})`;
};
const sci = (x: number) => {
  const e = Math.floor(Math.log10(x)), m = x / 10 ** e;
  return Math.abs(m - 1) < 1e-9 ? pow10(e) : `${m.toLocaleString(loc(), { maximumFractionDigits: 2 })} × ${pow10(e)}`;
};

/** §2–§3: counts and comparisons computed by src/watch/synthesis.ts (tested) */
function synthValues({ est }: GapData): Record<string, string> {
  const s = synthesize(est);
  const n = (x: number) => x.toLocaleString(loc());
  const v: Record<string, string> = {
    dsRows: n(s.rows), dsPapers: n(s.papers), dsRsa: n(s.rsa), dsEcc: n(s.ecc),
    dropFirst: n(s.drop.first.physicalQubits!), dropFirstWho: who(s.drop.first), dropFirstYear: String(s.drop.first.year),
    dropLast: n(s.drop.last.physicalQubits!), dropLastWho: who(s.drop.last),
    dropFactor: times(s.drop.factor, loc()), dropYears: String(s.drop.years),
  };
  // per-row values for prose that cites one estimate: data-q="phys:<id>", "rt:<id>"
  for (const r of est) {
    if (r.physicalQubits) v[`phys:${r.id}`] = n(r.physicalQubits);
    if (r.runtime) v[`rt:${r.id}`] = tr(r.runtime);
  }
  if (s.eccVsRsa) Object.assign(v, { eccRsa: n(s.eccVsRsa.rsa.physicalQubits!), eccEcc: n(s.eccVsRsa.ecc.physicalQubits!), eccFactor: times(s.eccVsRsa.factor, loc()), eccWho: who(s.eccVsRsa.rsa) });
  if (s.errorEffect) Object.assign(v, { errHi: n(s.errorEffect.hi.physicalQubits!), errLo: n(s.errorEffect.lo.physicalQubits!), errFactor: times(s.errorEffect.factor, loc()), errLoRate: sci(s.errorEffect.lo.assumptions!.physicalError as number) });
  if (s.overhead) Object.assign(v, { ovLogical: n(s.overhead.row.logicalQubits!), ovPhys: n(s.overhead.row.physicalQubits!), ovPer: n(Math.round(s.overhead.perLogical)) });
  if (s.logicalRange) Object.assign(v, { logMin: n(s.logicalRange.min.logicalQubits!), logMinWho: who(s.logicalRange.min), logMax: n(s.logicalRange.max.logicalQubits!), logMaxWho: who(s.logicalRange.max) });
  return v;
}

/** Table 1 — every verified estimate, grouped by target and ordered by date */
function drawTable({ est }: GapData): void {
  const host = document.getElementById('tab-estimates');
  if (!host) return;
  const rows = est.filter((r) => r.status === 'verified').sort((a, b) => a.target.localeCompare(b.target) || a.date.localeCompare(b.date));
  const n = (x: number | null) => (x == null ? '—' : x.toLocaleString(loc()));
  const tof = (x: number | null) => (x == null ? '—' : sci(Number(x.toPrecision(3))));
  const er = (r: EstimateRow) => (typeof r.assumptions?.physicalError === 'number' ? pct(r.assumptions.physicalError) : '—');
  host.replaceChildren(h('table', {},
    h('thead', {}, h('tr', {}, ...[L('Estimate', 'Estimación'), L('Target', 'Objetivo'), L('Level', 'Nivel'), L('Logical qubits', 'Qubits lógicos'), L('Physical qubits', 'Qubits físicos'), 'Toffoli', L('Run time', 'Tiempo'), L('Physical error', 'Error físico')].map((t) => h('th', {}, t)))),
    h('tbody', {}, ...rows.map((r) => h('tr', { class: r.watch ? 'ok' : '' },
      h('td', { title: r.title }, who(r)), h('td', { title: r.targetDetail ?? '' }, r.target), h('td', {}, r.level === 'physical' ? L('physical', 'físico') : L('logical', 'lógico')),
      h('td', {}, n(r.logicalQubits)), h('td', {}, r.physicalQubits ? (r.approx ?? n(r.physicalQubits)) : '—'), h('td', {}, tof(r.toffoli)),
      h('td', {}, tr(r.runtime ?? null)), h('td', {}, er(r)))))));
}

function fillValues(d: GapData): void {
  const { ind } = d;
  const first = ind.estimates[0];
  const n = (x: number) => x.toLocaleString(loc());
  const values: Record<string, string> = {
    needed: ind.needed.approx,
    neededWho: `${ind.needed.authors.split(',')[0]} (${ind.needed.year})`,
    neededTime: tr(ind.needed.runtime),
    prev: ind.previous ? ind.previous.approx : '—',
    prevTime: tr(ind.previous?.runtime ?? null),
    prevWho: ind.previous ? `${ind.previous.authors.replace(', ', ' & ')} (${ind.previous.year})` : '—',
    first: first.approx,
    firstWho: `${first.authors.split(',')[0]} et al. (${first.year})`,
    largest: n(ind.largest.qubits),
    ...errValues(d),
    ...synthValues(d),
    largestWho: `${ind.largest.system} · ${ind.largest.org} (${ind.largest.year})`,
    gap: formatGap(ind.gap, loc()),
    orders: ind.gapOrders.toLocaleString(loc(), { maximumFractionDigits: 1 }),
  };
  document.querySelectorAll<HTMLElement>('[data-q]').forEach((el) => {
    const v = values[el.dataset.q!];
    if (v !== undefined) el.textContent = v;
  });
}

function drawGap(d: GapData): void {
  const { ind, procs } = d;
  // running maximum: the largest verified processor known in each year
  const best: [number, number][] = [];
  let m = 0;
  for (const p of procs) {
    m = Math.max(m, p.qubits);
    if (best.length && best[best.length - 1][0] === p.year) best[best.length - 1][1] = Math.log10(m);
    else best.push([p.year, Math.log10(m)]);
  }
  const est = ind.estimates.map((e) => [e.year, Math.log10(e.physicalQubits)] as [number, number]);
  const pending = ind.estimates.filter((e) => e.status !== 'verified').map((e) => `${e.authors.split(',')[0]} ${e.year}`);
  const series: Series[] = [
    { label: L('RSA-2048 estimates', 'Estimaciones RSA-2048'), points: est, cls: 's2' },
    { label: '', points: est, cls: 's2', dots: true },
    { label: L('Largest verified processor', 'Mayor procesador verificado'), points: best, cls: 's1' },
    { label: '', points: procs.map((p) => [p.year, Math.log10(p.qubits)]), cls: 's1', dots: true },
  ];
  const chart = lineChart({
    width: 640, height: 320, x: [2011, 2027], y: [1, 10],
    xTicks: [2012, 2015, 2018, 2021, 2024, 2027], yTicks: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    xLabel: L('Year of publication', 'Año de publicación'), yLabel: L('Physical qubits', 'Qubits físicos'),
    fmtY: (e) => pow10(e), fmtX: String, legend: 'right',
    series,
    ariaLabel: L(
      `Qubits needed to factor RSA-2048 fell to ${ind.needed.approx}; the largest verified processor has ${ind.largest.qubits}. Gap ${formatGap(ind.gap, 'en-GB')}.`,
      `Los qubits necesarios para factorizar RSA-2048 bajaron a ${ind.needed.approx}; el mayor procesador verificado tiene ${ind.largest.qubits}. Distancia ${formatGap(ind.gap, 'es-ES')}.`,
    ),
  });
  // remove the empty legend entries of the dot-only series
  chart.querySelectorAll('text.legend').forEach((t) => {
    if (!t.textContent) {
      t.previousElementSibling?.remove();
      t.remove();
    }
  });
  document.getElementById('fig-gap')!.replaceChildren(chart);
  const note = document.getElementById('fig-gap-note');
  if (note) note.textContent = pending.length ? L(`Pending verification: ${pending.join(', ')}.`, `Pendiente de verificar: ${pending.join(', ')}.`) : '';
}

export async function mountGapFigure(): Promise<void> {
  const host = document.getElementById('fig-gap');
  if (!host) return;
  try {
    const d = await loadGap();
    const csv = h('button', { type: 'button', class: 'btn' });
    document.getElementById('fig-gap-actions')?.append(csv);
    csv.addEventListener('click', () =>
      download('q-day-gap.csv', toCsv(['series', 'year', 'physical_qubits', 'label', 'source', 'status'], [
        ...d.ind.estimates.map((e) => ['rsa2048_estimate', e.year, e.physicalQubits, e.authors, e.source, e.status]),
        ...d.procs.map((p) => ['processor', p.year, p.qubits, `${p.system} (${p.org})`, p.source, p.status]),
      ]), 'text/csv'));
    const render = () => {
      csv.textContent = L('Download data (CSV)', 'Descargar datos (CSV)');
      fillValues(d);
      drawTable(d);
      drawGap(d);
      drawErrors(d);
    };
    onLangChange(render);
    render();
  } catch {
    host.textContent = L('Could not load the datasets.', 'No se pudieron cargar los datasets.');
  }
}

export function mountGroverFigure(): void {
  const host = document.getElementById('fig-grover');
  if (!host) return;
  const NS = [2, 3, 4, 5], CLS = ['s1', 's2', 's3', 's4'];
  const ps = Array.from({ length: 31 }, (_, i) => i * 0.01);
  // computed once, after the page has painted (≈ a few hundred small density-matrix runs)
  let curves: number[][] | null = null, thr: (number | null)[] = [];
  const table = document.getElementById('fig-grover-table');
  const csv = h('button', { type: 'button', class: 'btn' });
  document.getElementById('fig-grover-actions')?.append(csv);
  csv.addEventListener('click', () => curves && download('q-day-grover-threshold.csv',
    toCsv(['p', ...NS.map((n) => `margin_n${n}`)], ps.map((p, i) => [p, ...curves!.map((c) => c[i])])), 'text/csv'));

  const render = () => {
    csv.textContent = L('Download data (CSV)', 'Descargar datos (CSV)');
    if (!curves) {
      host.textContent = L('Computing…', 'Calculando…');
      return;
    }
    const chart = lineChart({
      width: 640, height: 300, x: [0, 0.3], y: [-0.1, 0.9],
      xTicks: [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3], yTicks: [-0.1, 0, 0.2, 0.4, 0.6, 0.8],
      xLabel: L('Depolarizing probability p per qubit and step', 'Probabilidad despolarizante p por qubit y paso'),
      yLabel: L('Margin over classical search', 'Ventaja sobre la búsqueda clásica'),
      fmtX: (v) => v.toLocaleString(loc()), fmtY: (v) => v.toLocaleString(loc()), legend: 'right',
      hlines: [{ y: 0, label: L('no advantage', 'sin ventaja') }],
      series: NS.map((n, i) => ({
        label: `n = ${n} (N = ${1 << n})`, points: ps.map((p, j) => [p, curves![i][j]] as [number, number]), cls: CLS[i],
        marker: thr[i] !== null ? [thr[i]!, 0] as [number, number] : undefined,
      })),
      ariaLabel: L('Grover margin over classical search versus noise for 2 to 5 qubits', 'Ventaja de Grover sobre la búsqueda clásica frente al ruido, de 2 a 5 qubits'),
    });
    host.replaceChildren(chart);
    if (table) {
      const fmt = (x: number) => x.toLocaleString(loc(), { maximumFractionDigits: 3 });
      table.replaceChildren(h('table', {},
        h('thead', {}, h('tr', {}, h('th', {}, L('qubits n', 'qubits n')), h('th', {}, L('items N', 'elementos N')), h('th', {}, L('margin at p = 0', 'ventaja con p = 0')), h('th', {}, 'p*'))),
        h('tbody', {}, ...NS.map((n, i) => h('tr', {},
          h('td', {}, String(n)), h('td', {}, String(1 << n)), h('td', {}, fmt(curves![i][0])), h('td', {}, thr[i] === null ? L('> 0.5', '> 0,5') : fmt(thr[i]!)))))));
    }
  };
  onLangChange(render);
  render();
  const compute = () => {
    curves = NS.map((n) => ps.map((p) => advantage(n, p)));
    thr = NS.map((n) => noiseThreshold(n));
    render();
  };
  // ≈ 0.1–0.3 s of work: done right after the page has painted, without blocking the first render
  setTimeout(compute, 400);
}
