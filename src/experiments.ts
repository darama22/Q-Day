import './styles.css';
import './layout.css';
import './paper-theme.css';
import './nav';
import { fmt, initI18n, lang, onLangChange } from './i18n';
import { download, h, lineChart, toCsv } from './ui/svg';
import { eveForQber, keyRate, qberLimit, qberTheory, runBB84, type BB84Params, type Photon } from './sim/bb84';
import { mountGroverExperiment } from './expGrover';
import { mountBenchExperiment } from './expBench';

/** Experiments page. A: Grover under noise (expGrover.ts). B: BB84 with an eavesdropper (Figures B1 and B2). */
initI18n();
mountGroverExperiment();
mountBenchExperiment();
const L = (en: string, es: string) => (lang() === 'es' ? es : en);
const $ = (id: string) => document.getElementById(id)!;
const pct = (x: number, d = 1) => `${fmt(100 * x, d)} %`;
const LIMIT = qberLimit();

const st: BB84Params = { n: 20_000, noise: 0.02, eve: 0.3, sample: 0.1, threshold: 0.11, seed: 1 };

/* ---------------- controls ---------------- */
const slider = (id: string, min: number, max: number, step: number, value: number) => h('input', { type: 'range', id, min, max, step, value });
const eIn = slider('bb-e', 0, 0.15, 0.005, st.noise);
const fIn = slider('bb-f', 0, 1, 0.01, st.eve);
const nSel = h('select', { id: 'bb-n' }, ...[1_000, 5_000, 20_000, 100_000].map((n) => h('option', { value: n }, n.toLocaleString())));
nSel.value = String(st.n);
const eOut = h('output', { class: 'mono' }), fOut = h('output', { class: 'mono' });
const runBtn = h('button', { type: 'button', class: 'btn' });
const seedOut = h('span', { class: 'mono dim' });
const lab = (forId: string) => h('label', { for: forId });
const eLab = lab('bb-e'), fLab = lab('bb-f'), nLab = lab('bb-n');
$('bb-controls').append(
  h('div', { class: 'row' }, h('div', { class: 'field slider' }, eLab, eIn, eOut), h('div', { class: 'field slider' }, fLab, fIn, fOut)),
  h('div', { class: 'row' }, h('div', { class: 'field' }, nLab, nSel), runBtn, seedOut),
);
eIn.addEventListener('input', () => { st.noise = Number(eIn.value); update(); });
fIn.addEventListener('input', () => { st.eve = Number(fIn.value); update(); });
nSel.addEventListener('change', () => { st.n = Number(nSel.value); update(); });
runBtn.addEventListener('click', () => { st.seed++; update(); });

/* ---------------- photon strip ---------------- */
const POL: Record<string, string> = { Z0: '—', Z1: '|', X0: '╱', X1: '╲' };
function strip(ph: Photon[]): void {
  const row = (label: string, cells: (Node | string)[], cls = '') => h('tr', { class: cls }, h('th', { scope: 'row' }, label), ...cells.map((c) => h('td', {}, c)));
  const mark = (on: boolean, txt: string, cls: string) => (on ? h('span', { class: cls }, txt) : h('span', { class: 'dim' }, '·'));
  $('bb-stream').replaceChildren(h('tbody', {},
    row(L('Alice bit', 'Bit de Alice'), ph.map((p) => String(p.aBit))),
    row(L('Alice basis', 'Base de Alice'), ph.map((p) => p.aBasis)),
    row(L('Photon', 'Fotón'), ph.map((p) => h('span', { class: 'pol' }, POL[p.aBasis + p.aBit])), 'pol-row'),
    row('Eve', ph.map((p) => mark(p.eve, p.eBasis ?? '', 'eve'))),
    row(L('Bob basis', 'Base de Bob'), ph.map((p) => p.bBasis)),
    row(L('Bob bit', 'Bit de Bob'), ph.map((p) => String(p.bBit))),
    row(L('Kept', 'Se queda'), ph.map((p) => (p.sifted ? (p.error ? h('span', { class: 'err' }, '✕') : h('span', { class: 'ok' }, '✓')) : h('span', { class: 'dim' }, '–')))),
  ));
}

/* ---------------- sweep (fixed seeds, cached per noise value) ---------------- */
let sweepKey = '', sweep: [number, number][] = [];
function sweepFor(noise: number): [number, number][] {
  const key = noise.toFixed(4);
  if (key === sweepKey) return sweep;
  sweep = Array.from({ length: 11 }, (_, i) => {
    const f = i / 10;
    return [f, runBB84({ n: 20_000, noise, eve: f, sample: 0, threshold: 0.5, seed: 1000 + i }).qberTrue] as [number, number];
  });
  sweepKey = key;
  return sweep;
}

/* ---------------- render ---------------- */
function update(): void {
  eLab.textContent = L('Channel noise e', 'Ruido del canal e');
  fLab.textContent = L('Eve intercepts f', 'Eve intercepta f');
  nLab.textContent = L('Photons', 'Fotones');
  runBtn.textContent = L('Run again', 'Ejecutar de nuevo');
  $('bb-csv').textContent = L('Download data (CSV)', 'Descargar datos (CSV)');
  eOut.textContent = pct(st.noise);
  fOut.textContent = pct(st.eve, 0);
  seedOut.textContent = `${L('seed', 'semilla')} ${st.seed}`;

  const r = runBB84(st);
  const m = (k: string, v: string) => h('div', { class: 'metric' }, h('dt', {}, k), h('dd', { class: 'mono' }, v));
  $('bb-metrics').replaceChildren(h('dl', { class: 'metrics' },
    m(L('Sifted', 'Cribados'), `${r.sifted.toLocaleString()} / ${r.sent.toLocaleString()}`),
    m(L('QBER (sample)', 'QBER (muestra)'), `${pct(r.qberEst, 2)} ± ${pct(r.qberSE, 2)}`),
    m(L('Secret key', 'Clave secreta'), `${r.secretKey.toLocaleString()} bit`),
    m(L('Eve knows', 'Eve conoce'), pct(r.eveKnows, 1)),
  ));
  const v = $('bb-verdict');
  v.className = `bb-verdict mono ${r.aborted ? 'abort' : 'ok'}`;
  v.textContent = r.aborted
    ? L(`ABORT — estimated QBER ${pct(r.qberEst, 2)} is above ${pct(st.threshold, 0)}: eavesdropping or too much noise. No key is kept.`,
        `ABORTAR — el QBER estimado ${pct(r.qberEst, 2)} supera el ${pct(st.threshold, 0)}: hay espionaje o demasiado ruido. No se conserva ninguna clave.`)
    : L(`KEY ACCEPTED — QBER ${pct(r.qberEst, 2)} ≤ ${pct(st.threshold, 0)}. After error correction and privacy amplification: ${r.secretKey.toLocaleString()} secret bits.`,
        `CLAVE ACEPTADA — QBER ${pct(r.qberEst, 2)} ≤ ${pct(st.threshold, 0)}. Tras corregir errores y amplificar la privacidad: ${r.secretKey.toLocaleString()} bits secretos.`);
  strip(r.first);

  // Figure E2 — left: QBER vs f
  const pts = sweepFor(st.noise);
  const theory: [number, number][] = Array.from({ length: 51 }, (_, i) => [i / 50, qberTheory(st.noise, i / 50)]);
  $('bb-chart-qber').replaceChildren(lineChart({
    width: 460, height: 280, x: [0, 1], y: [0, 0.3],
    xTicks: [0, 0.25, 0.5, 0.75, 1], yTicks: [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3],
    xLabel: L('fraction intercepted by Eve, f', 'fracción interceptada por Eve, f'), yLabel: 'QBER',
    fmtX: (x) => pct(x, 0), fmtY: (y) => pct(y, 0),
    series: [
      { label: L('theory', 'teoría'), points: theory, cls: 's1', marker: [st.eve, qberTheory(st.noise, st.eve)] },
      { label: L('simulation', 'simulación'), points: pts, cls: 's2', dots: true },
    ],
    hlines: [{ y: st.threshold, label: L('abort threshold', 'umbral de aborto') }],
    vline: st.eve, legend: 'left',
    ariaLabel: L('QBER versus intercepted fraction', 'QBER frente a fracción interceptada'),
  }));
  // right: key rate vs QBER
  const rate: [number, number][] = Array.from({ length: 61 }, (_, i) => [(i / 60) * 0.3, keyRate((i / 60) * 0.3)]);
  const q = qberTheory(st.noise, st.eve);
  $('bb-chart-rate').replaceChildren(lineChart({
    width: 460, height: 280, x: [0, 0.3], y: [0, 1],
    xTicks: [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3], yTicks: [0, 0.25, 0.5, 0.75, 1],
    xLabel: 'QBER', yLabel: L('secret-key fraction', 'fracción de clave secreta'),
    fmtX: (x) => pct(x, 0), fmtY: (y) => fmt(y, 2),
    series: [{ label: '1 − 2h(Q)', points: rate, cls: 's1', marker: [q, keyRate(q)] }],
    vline: st.threshold, legend: 'right',
    ariaLabel: L('Secret-key fraction versus QBER', 'Fracción de clave secreta frente a QBER'),
  }));

  // result sentence
  const fStar = eveForQber(st.noise, st.threshold);
  $('bb-result').textContent = fStar === 0
    ? L(`With e = ${pct(st.noise)}, the noise alone already exceeds the ${pct(st.threshold, 0)} threshold: no key is possible, with or without Eve.`,
        `Con e = ${pct(st.noise)}, el ruido por sí solo ya supera el umbral del ${pct(st.threshold, 0)}: no hay clave posible, con o sin Eve.`)
    : fStar === null
      ? L(`With e = ${pct(st.noise)}, even intercepting every photon keeps the expected QBER below the threshold.`, `Con e = ${pct(st.noise)}, ni interceptando todos los fotones el QBER esperado supera el umbral.`)
      : L(`Result: with e = ${pct(st.noise)}, Eve can intercept at most f* ≈ ${pct(fStar, 0)} of the photons before the expected QBER crosses ${pct(st.threshold, 0)}. Intercepting everything gives ≈ ${pct(qberTheory(st.noise, 1), 0)}. The key-rate bound vanishes at Q ≈ ${pct(LIMIT, 1)}.`,
          `Resultado: con e = ${pct(st.noise)}, Eve puede interceptar como mucho f* ≈ ${pct(fStar, 0)} de los fotones antes de que el QBER esperado supere el ${pct(st.threshold, 0)}. Interceptándolo todo se llega a ≈ ${pct(qberTheory(st.noise, 1), 0)}. La cota de clave se anula en Q ≈ ${pct(LIMIT, 1)}.`);
}

$('bb-csv').addEventListener('click', () => {
  const pts = sweepFor(st.noise);
  download(`q-day-bb84-sweep-e${st.noise.toFixed(3)}.csv`,
    toCsv(['eve_fraction', 'qber_simulated', 'qber_theory', 'photons', 'seed'], pts.map(([f, qq], i) => [f, qq.toFixed(6), qberTheory(st.noise, f).toFixed(6), 20000, 1000 + i])), 'text/csv');
});
onLangChange(update);
update();
