/**
 * Home page, laid out like a journal analysis: a plain question, a standfirst, three numbers,
 * Figure 1 (what is needed against what exists) and the key points. Every number is computed live
 * from public/data with the same tested functions as the paper; the 3D descent lives in lab.html.
 */
// old links to the 3D chapters (index.html#ch-2, #top) now live in the lab
if (/^#(ch-\d|top)$/.test(location.hash)) location.replace(`lab.html${location.hash}`);

import './styles.css';
import './layout.css';
import './paper-theme.css';
import './nav';
import { initI18n, lang, onLangChange } from './i18n';
import { lineChart } from './ui/svg';
import { referenceMachine } from './physics/surface';
import { computeIndicators, formatGap, type HwRow, type Indicators, type PqcRow, type RsaRow } from './watch/indicators';
import { synthesize, times, type EstimateRow } from './watch/synthesis';

initI18n();

interface Circuit { target: string; year: number; logicalQubits: number; toffoliPerRun: number; runs: number }
type Doc<T> = { rows: T[]; updated?: string; circuits?: Circuit[] };
const get = async <T>(f: string) => (await (await fetch(`./data/${f}`, { cache: 'no-cache' })).json()) as Doc<T>;

const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
const pow10 = (e: number) => `10${String(e).split('').map((d) => SUP[d] ?? d).join('')}`;
const surname = (authors: string) => authors.split(',')[0].trim().split(' ').pop();

/** ratio between the cheapest RSA-2048 circuit of the first year and of the last year, on the reference machine */
function sameMachineFactor(circuits: Circuit[]): number | null {
  const rsa = circuits.filter((c) => c.target === 'RSA-2048')
    .map((c) => ({ y: c.year, v: referenceMachine({ nL: c.logicalQubits, toffoliPerRun: c.toffoliPerRun, runs: c.runs })?.megaqubitDays }))
    .filter((x): x is { y: number; v: number } => x.v !== undefined);
  if (rsa.length < 2) return null;
  const y0 = Math.min(...rsa.map((x) => x.y));
  const first = Math.min(...rsa.filter((x) => x.y === y0).map((x) => x.v));
  return first / Math.min(...rsa.map((x) => x.v));
}

function figure(ind: Indicators, hw: HwRow[]): void {
  const es = lang() === 'es';
  const t = (r: { date?: string | null; year: number }) => (r.date ? Number(r.date.slice(0, 4)) + (Number(r.date.slice(5, 7)) - 0.5) / 12 : r.year + 0.5);
  const need = ind.estimates.map((r) => [t(r as RsaRow & { date?: string }), Math.log10(r.physicalQubits)] as [number, number]);
  // largest verified gate-based processor so far, as a step line up to today
  const procs = hw.filter((r) => (r.kind ?? 'processor') === 'processor' && r.status === 'verified').sort((a, b) => a.year - b.year);
  const have: [number, number][] = [];
  let best = 0;
  for (const p of procs) if (p.qubits > best) {
    if (have.length) have.push([p.year + 0.5, Math.log10(best)]);
    best = p.qubits;
    have.push([p.year + 0.5, Math.log10(best)]);
  }
  const now = new Date().getFullYear() + new Date().getMonth() / 12;
  have.push([now, Math.log10(best)]);
  const chart = lineChart({
    width: 640, height: 320, x: [2012, 2027], y: [1, 10], xTicks: [2012, 2015, 2018, 2021, 2024, 2027], yTicks: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    xLabel: es ? 'Año' : 'Year', yLabel: es ? 'Qubits físicos' : 'Physical qubits',
    fmtX: String, fmtY: (v) => pow10(v), legend: 'right',
    series: [
      { label: es ? 'Necesarios (RSA-2048)' : 'Needed (RSA-2048)', points: need, cls: 's1', dots: true },
      { label: es ? 'Mayor procesador verificado' : 'Largest verified processor', points: have, cls: 's2' },
    ],
    ariaLabel: es ? 'Qubits físicos necesarios para romper RSA-2048 frente al mayor procesador verificado, por año'
      : 'Physical qubits needed to break RSA-2048 against the largest verified processor, by year',
  });
  document.getElementById('fig-home')!.replaceChildren(chart);
}

Promise.all([get<HwRow>('hardware.json'), get<RsaRow>('estimates.json'), get<PqcRow>('pqc.json')])
  .then(([hw, est, pqc]) => {
    const ind = computeIndicators(hw.rows, est.rows, pqc.rows);
    const s = synthesize(est.rows as unknown as EstimateRow[]);
    const same = sameMachineFactor(est.circuits ?? []);
    const draw = () => {
      const es = lang() === 'es', loc = es ? 'es-ES' : 'en-GB';
      const v: Record<string, string> = {
        updated: est.updated ? new Date(`${est.updated}T12:00:00Z`).toLocaleDateString(loc, { day: 'numeric', month: 'long', year: 'numeric' }) : '—',
        needed: ind.needed.approx,
        neededShort: `${surname(ind.needed.authors)} ${ind.needed.year}`,
        largest: ind.largest.qubits.toLocaleString(loc),
        largestShort: `${ind.largest.org}, ${ind.largest.year}`,
        gap: formatGap(ind.gap, loc),
        dsRows: String(s.rows), dsPapers: String(s.papers),
        dropFactor: times(s.drop.factor, loc), dropYears: String(s.drop.years),
        sameFactor: same ? times(same, loc) : '—',
        eccFactor: s.eccVsRsa ? times(s.eccVsRsa.factor, loc) : '—',
        errFactor: s.errorEffect ? times(s.errorEffect.factor, loc) : '—',
      };
      document.querySelectorAll<HTMLElement>('[data-f]').forEach((el) => {
        const x = v[el.dataset.f!];
        if (x !== undefined) el.textContent = x;
      });
      figure(ind, hw.rows);
    };
    onLangChange(draw);
    draw();
  })
  .catch((err) => console.warn('home: datasets unavailable', err));
