/** Experiment A: Grover under noise (Figures A1 and A2). */
import { fmt, lang, onLangChange } from './i18n';
import { download, h, lineChart, toCsv } from './ui/svg';
import { advantage, classicalSuccess, groverCurve, groverOptimalK, noiseThreshold } from './sim/groverNoise';

const L = (en: string, es: string) => (lang() === 'es' ? es : en);
const $ = (id: string) => document.getElementById(id)!;
const pct = (x: number, d = 1) => `${fmt(100 * x, d)} %`;

export function mountGroverExperiment(): void {
  if (!document.getElementById('grover')) return;
  const st = { n: 4, p: 0.02 };

  /* controls */
  const nSel = h('select', { id: 'gr-n' }, ...[2, 3, 4, 5].map((n) => h('option', { value: n }, `${n} (N = ${1 << n})`)));
  nSel.value = String(st.n);
  const pIn = h('input', { type: 'range', id: 'gr-p', min: 0, max: 0.1, step: 0.0025, value: st.p });
  const pOut = h('output', { class: 'mono' });
  const nLab = h('label', { for: 'gr-n' }), pLab = h('label', { for: 'gr-p' });
  $('gr-controls').append(h('div', { class: 'row' }, h('div', { class: 'field' }, nLab, nSel), h('div', { class: 'field slider' }, pLab, pIn, pOut)));
  nSel.addEventListener('change', () => { st.n = Number(nSel.value); drawA1(); });
  pIn.addEventListener('input', () => { st.p = Number(pIn.value); drawA1(); });

  function drawA1(): void {
    nLab.textContent = L('Qubits n', 'Qubits n');
    pLab.textContent = L('Depolarizing p per step', 'Despolarizante p por paso');
    pOut.textContent = fmt(st.p, 4);
    const N = 1 << st.n, kOpt = groverOptimalK(st.n), kMax = 2 * kOpt + 3;
    const ideal = groverCurve(st.n, 0, kMax), noisy = groverCurve(st.n, st.p, kMax);
    const pts = (c: number[]) => c.map((v, k) => [k, v] as [number, number]);
    const classical = Array.from({ length: kMax + 1 }, (_, k) => [k, classicalSuccess(st.n, k)] as [number, number]);
    const kBest = noisy.reduce((b, v, k) => (v > noisy[b] ? k : b), 0);
    $('gr-chart-k').replaceChildren(lineChart({
      width: 760, height: 300, x: [0, kMax], y: [0, 1],
      xTicks: Array.from({ length: kMax + 1 }, (_, k) => k).filter((k) => kMax <= 12 || k % 2 === 0), yTicks: [0, 0.25, 0.5, 0.75, 1],
      xLabel: L('Grover iterations k', 'iteraciones de Grover k'), yLabel: L('success probability', 'probabilidad de éxito'),
      fmtX: String, fmtY: (y) => fmt(y, 2),
      series: [
        { label: L('no noise', 'sin ruido'), points: pts(ideal), cls: 's1' },
        { label: `p = ${fmt(st.p, 4)}`, points: pts(noisy), cls: 's2', marker: [kBest, noisy[kBest]] },
        { label: L('classical, k queries', 'clásica, k consultas'), points: classical, cls: 's3' },
      ],
      hlines: [{ y: 1 / N, label: `1/N = ${fmt(1 / N, 3)}` }],
      legend: 'right',
      ariaLabel: L('Grover success probability versus iterations', 'Probabilidad de éxito de Grover frente a iteraciones'),
    }));
    $('gr-readout').textContent = L(
      `n = ${st.n}: ideal optimum k = ${kOpt} with P = ${pct(ideal[kOpt])}. With p = ${fmt(st.p, 4)} the best is k = ${kBest}, P = ${pct(noisy[kBest])}; classical search with ${kBest} queries: ${pct(classicalSuccess(st.n, kBest))}.`,
      `n = ${st.n}: óptimo ideal k = ${kOpt} con P = ${pct(ideal[kOpt])}. Con p = ${fmt(st.p, 4)} lo mejor es k = ${kBest}, P = ${pct(noisy[kBest])}; búsqueda clásica con ${kBest} consultas: ${pct(classicalSuccess(st.n, kBest))}.`,
    );
  }

  /* Figure A2: advantage vs p for every n (computed once, after first paint) */
  const ps = Array.from({ length: 26 }, (_, i) => (i / 25) * 0.25);
  let adv: Record<number, [number, number][]> | null = null;
  let thr: Record<number, number | null> = {};
  function computeA2(): void {
    adv = {};
    thr = {};
    for (const n of [2, 3, 4, 5]) {
      adv[n] = ps.map((p) => [p, advantage(n, p)] as [number, number]);
      thr[n] = noiseThreshold(n);
    }
  }
  function drawA2(): void {
    $('gr-csv').textContent = L('Download data (CSV)', 'Descargar datos (CSV)');
    if (!adv) return;
    const cls = ['s1', 's2', 's3', 's4'];
    $('gr-chart-adv').replaceChildren(lineChart({
      width: 760, height: 300, x: [0, 0.25], y: [-0.1, 1],
      xTicks: [0, 0.05, 0.1, 0.15, 0.2, 0.25], yTicks: [0, 0.25, 0.5, 0.75, 1],
      xLabel: L('depolarizing p per qubit per step', 'despolarizante p por qubit y paso'), yLabel: L('advantage Δ(p)', 'ventaja Δ(p)'),
      fmtX: (x) => fmt(x, 2), fmtY: (y) => fmt(y, 2),
      series: [2, 3, 4, 5].map((n, i) => ({ label: `n = ${n}`, points: adv![n], cls: cls[i], marker: thr[n] != null ? [thr[n]!, 0] as [number, number] : undefined })),
      hlines: [{ y: 0, label: L('no advantage', 'sin ventaja') }],
      legend: 'right',
      ariaLabel: L('Advantage over classical search versus noise, for 2 to 5 qubits', 'Ventaja sobre la búsqueda clásica frente al ruido, de 2 a 5 qubits'),
    }));
    const ns = [2, 3, 4, 5];
    const list = ns.map((n) => `n = ${n}: p* ≈ ${thr[n] != null ? fmt(thr[n]!, 3) : '> 0,25'}`).join(' · ');
    const vals = ns.map((n) => thr[n]).filter((v): v is number => v != null);
    const decreasing = vals.length === ns.length && vals.every((v, i) => i === 0 || v < vals[i - 1]);
    // describe only what the numbers show: claim a trend only if there is one
    const trend = decreasing
      ? L(' The threshold falls as the problem grows.', ' El umbral baja a medida que crece el problema.')
      : L(' There is no monotonic trend with n in this range.', ' En este rango no hay una tendencia monótona con n.');
    $('gr-result').textContent = L(
      `Result: ${list}.${trend} Here p is an error per qubit per algorithmic step; compiled into native gates each step needs many two-qubit gates, so the tolerable error per gate is much smaller.`,
      `Resultado: ${list}.${trend} Aquí p es un error por qubit y por paso del algoritmo; al compilarlo en puertas nativas, cada paso necesita muchas puertas de dos qubits, así que el error tolerable por puerta es mucho menor.`,
    );
  }
  $('gr-csv').addEventListener('click', () => {
    if (!adv) return;
    const rows = ps.map((p, i) => [p.toFixed(4), ...[2, 3, 4, 5].map((n) => adv![n][i][1].toFixed(8))]);
    download('q-day-grover-advantage.csv', toCsv(['p', 'advantage_n2', 'advantage_n3', 'advantage_n4', 'advantage_n5'], rows), 'text/csv');
  });

  drawA1();
  drawA2();
  // the sweep takes a moment (≈ 200 density-matrix runs): do it after the page has painted
  setTimeout(() => {
    computeA2();
    drawA2();
  }, 60);
  onLangChange(() => {
    drawA1();
    drawA2();
  });
}
