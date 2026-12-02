import { GATE_NAMES, GATE_SYMBOL, isControlled, type GateName } from '../sim/gates';
import {
  MAX_QUBITS, NO_NOISE, basisLabel, mulberry32, runIdeal, runNoisy, sample, span, validateOp,
  type Circuit, type NoiseModel, type Op,
} from '../sim/circuit';
import { EXAMPLES, type Example } from '../sim/examples';
import { decodeCircuit, encodeCircuit, toQasm3 } from '../sim/qasm';
import { fmt, lang, onLangChange, t } from '../i18n';
import { blochSphere } from './bloch';
import { download, h, lin, lineChart, svg, toCsv } from './svg';

type Mode = 'ideal' | 'noisy';

interface State {
  circuit: Circuit;
  example: Example | null;
  mode: Mode;
  noise: NoiseModel;
  tool: GateName;
  pending: { q: number; col: number } | null;
  shots: number;
  seed: number;
  counts: Uint32Array | null;
  metric: 'fidelity' | 'success';
}

const EXAMPLE_NAMES: Record<string, { en: string; es: string }> = {
  bell: { en: 'Bell state Φ⁺', es: 'Estado de Bell Φ⁺' },
  ghz3: { en: 'GHZ, 3 qubits', es: 'GHZ, 3 qubits' },
  ghz5: { en: 'GHZ, 5 qubits', es: 'GHZ, 5 qubits' },
  dj: { en: 'Deutsch–Jozsa (balanced oracle)', es: 'Deutsch–Jozsa (oráculo equilibrado)' },
  grover2: { en: 'Grover, 2 qubits (marked |11⟩)', es: 'Grover, 2 qubits (marcado |11⟩)' },
  grover3: { en: 'Grover, 3 qubits (marked |111⟩)', es: 'Grover, 3 qubits (marcado |111⟩)' },
};

const clone = (c: Circuit): Circuit => ({ n: c.n, ops: c.ops.map((o) => ({ ...o })) });
const $ = (id: string) => document.getElementById(id)!;

export function mountSimulator(): void {
  const fromHash = decodeCircuit(location.hash);
  const bell = EXAMPLES[0];
  const st: State = {
    circuit: fromHash ?? clone(bell.circuit),
    example: fromHash ? EXAMPLES.find((e) => encodeCircuit(e.circuit) === encodeCircuit(fromHash)) ?? null : bell,
    mode: 'noisy',
    noise: { p: 0.02, gamma: 0.01 },
    tool: 'H',
    pending: null,
    shots: 1024,
    seed: 1,
    counts: null,
    metric: 'fidelity',
  };

  /* ---------------- controls (built once, relabelled on language change) ---------------- */
  const exampleSel = h('select', { id: 'sim-example' });
  const qubitSel = h('select', { id: 'sim-n' });
  for (let n = 1; n <= MAX_QUBITS; n++) qubitSel.append(h('option', { value: n }, String(n)));
  const clearBtn = h('button', { type: 'button', class: 'btn' });
  const palette = h('div', { class: 'palette', role: 'group' });
  const paletteBtns = GATE_NAMES.map((g) => {
    const b = h('button', { type: 'button', class: 'gate-btn', 'data-gate': g, 'aria-pressed': 'false' }, GATE_SYMBOL[g]);
    b.addEventListener('click', () => {
      st.tool = g;
      st.pending = null;
      update();
    });
    palette.append(b);
    return b;
  });
  const modeIdeal = h('input', { type: 'radio', name: 'sim-mode', value: 'ideal', id: 'mode-ideal' });
  const modeNoisy = h('input', { type: 'radio', name: 'sim-mode', value: 'noisy', id: 'mode-noisy' });
  const pSlider = h('input', { type: 'range', min: 0, max: 0.2, step: 0.001, id: 'sim-p' });
  const gSlider = h('input', { type: 'range', min: 0, max: 0.2, step: 0.001, id: 'sim-g' });
  const pOut = h('output', { for: 'sim-p', class: 'mono' });
  const gOut = h('output', { for: 'sim-g', class: 'mono' });
  const shotsIn = h('input', { type: 'number', min: 1, max: 100000, step: 1, id: 'sim-shots', class: 'mono' });
  const measureBtn = h('button', { type: 'button', class: 'btn' });
  const linkBtn = h('button', { type: 'button', class: 'btn' });
  const qasmBtn = h('button', { type: 'button', class: 'btn' });
  const csvBtn = h('button', { type: 'button', class: 'btn' });
  const hint = h('p', { class: 'hint', 'aria-live': 'polite' });
  const status = h('span', { class: 'status', role: 'status' });

  const lbl = (forId: string) => h('label', { for: forId });
  const exampleLbl = lbl('sim-example'), nLbl = lbl('sim-n'), pLbl = lbl('sim-p'), gLbl = lbl('sim-g'), shotsLbl = lbl('sim-shots');
  const modeLegend = h('legend'), idealLbl = lbl('mode-ideal'), noisyLbl = lbl('mode-noisy'), gatesLbl = h('span', { class: 'group-label' });

  $('sim-controls').append(
    h('div', { class: 'row' }, h('div', { class: 'field' }, exampleLbl, exampleSel), h('div', { class: 'field' }, nLbl, qubitSel), clearBtn),
    h('div', { class: 'row' }, gatesLbl, palette),
    hint,
  );
  $('sim-noise').append(
    h('fieldset', { class: 'row mode' }, modeLegend, modeIdeal, idealLbl, modeNoisy, noisyLbl),
    h('div', { class: 'row' }, h('div', { class: 'field slider' }, pLbl, pSlider, pOut), h('div', { class: 'field slider' }, gLbl, gSlider, gOut)),
  );
  $('sim-actions').append(
    h('div', { class: 'row' }, h('div', { class: 'field' }, shotsLbl, shotsIn), measureBtn, linkBtn, qasmBtn, csvBtn, status),
  );

  exampleSel.addEventListener('change', () => {
    const ex = EXAMPLES.find((e) => e.id === exampleSel.value);
    if (!ex) return;
    st.example = ex;
    st.circuit = clone(ex.circuit);
    edited();
  });
  qubitSel.addEventListener('change', () => {
    const n = Number(qubitSel.value);
    st.circuit = { n, ops: st.circuit.ops.filter((o) => o.t < n && (o.c === undefined || o.c < n)) };
    st.example = null;
    edited();
  });
  clearBtn.addEventListener('click', () => {
    st.circuit = { n: st.circuit.n, ops: [] };
    st.example = null;
    edited();
  });
  for (const r of [modeIdeal, modeNoisy])
    r.addEventListener('change', () => {
      st.mode = r.value as Mode;
      st.counts = null;
      update();
    });
  pSlider.addEventListener('input', () => {
    st.noise = { ...st.noise, p: Number(pSlider.value) };
    st.counts = null;
    update();
  });
  gSlider.addEventListener('input', () => {
    st.noise = { ...st.noise, gamma: Number(gSlider.value) };
    st.counts = null;
    update();
  });
  shotsIn.addEventListener('change', () => {
    st.shots = Math.min(100000, Math.max(1, Math.round(Number(shotsIn.value) || 1)));
    shotsIn.value = String(st.shots);
  });
  measureBtn.addEventListener('click', () => {
    const probs = results().probs;
    st.counts = sample(probs, st.shots, mulberry32(st.seed));
    st.seed++;
    update();
  });
  linkBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      status.textContent = t('copied');
    } catch {
      status.textContent = location.href;
    }
    setTimeout(() => (status.textContent = ''), 2500);
  });
  qasmBtn.addEventListener('click', () => download('q-day-circuit.qasm', toQasm3(st.circuit)));
  csvBtn.addEventListener('click', () => {
    const r = results();
    const rows = Array.from(r.ideal, (p, i) => [basisLabel(i, st.circuit.n), p.toFixed(12), r.noisy[i].toFixed(12), st.counts ? st.counts[i] : '']);
    download('q-day-probabilities.csv', toCsv(['basis_q0_leftmost', 'p_ideal', 'p_noisy', `counts_${st.shots}_shots`], rows), 'text/csv');
  });

  /* ---------------- simulation ---------------- */
  function noise(): NoiseModel {
    return st.mode === 'noisy' ? st.noise : NO_NOISE;
  }
  function results() {
    const sv = runIdeal(st.circuit);
    const rho = runNoisy(st.circuit, noise());
    const ideal = sv.probabilities();
    const noisy = rho.probabilities();
    return { sv, rho, ideal, noisy, probs: st.mode === 'noisy' ? noisy : ideal };
  }
  function successProb(probs: Float64Array): number | null {
    if (!st.example?.success) return null;
    return st.example.success.reduce((s, b) => s + probs[parseInt(b, 2)], 0);
  }

  function edited(): void {
    const code = encodeCircuit(st.circuit);
    st.example = EXAMPLES.find((e) => encodeCircuit(e.circuit) === code) ?? null;
    st.pending = null;
    st.counts = null;
    history.replaceState(null, '', '#' + encodeCircuit(st.circuit));
    curveCache = null;
    update();
  }

  /* ---------------- circuit editor ---------------- */
  function cellClick(q: number, col: number): void {
    const c = st.circuit;
    const hit = c.ops.find((o) => {
      const [lo, hi] = span(o);
      return o.col === col && q >= lo && q <= hi;
    });
    if (hit) {
      c.ops = c.ops.filter((o) => o !== hit);
      st.example = null;
      return edited();
    }
    if (!isControlled(st.tool)) {
      const op: Op = { g: st.tool, t: q, col };
      if (validateOp(c, op) === null) {
        c.ops.push(op);
        st.example = null;
        return edited();
      }
      return;
    }
    if (st.pending && st.pending.col === col && st.pending.q !== q) {
      const op: Op = { g: st.tool, t: q, c: st.pending.q, col };
      st.pending = null;
      if (validateOp(c, op) === null) {
        c.ops.push(op);
        st.example = null;
        return edited();
      }
      return update();
    }
    st.pending = { q, col };
    update();
  }

  function drawCircuit(): void {
    const c = st.circuit;
    const maxCol = c.ops.reduce((m, o) => Math.max(m, o.col), -1);
    const ncols = Math.max(maxCol + 2, 8);
    const CW = 44, RH = 48, L = 64, Rm = 44, T = 16;
    const W = L + ncols * CW + Rm, Ht = T * 2 + c.n * RH;
    const x = (col: number) => L + col * CW + CW / 2;
    const y = (q: number) => T + q * RH + RH / 2;
    const root = svg('svg', { viewBox: `0 0 ${W} ${Ht}`, width: W, height: Ht, class: 'circuit', role: 'grid', 'aria-label': 'Circuit' });

    for (let q = 0; q < c.n; q++) {
      root.append(svg('text', { x: 8, y: y(q) + 5, class: 'wire-label' }, `q${q} |0⟩`));
      root.append(svg('line', { x1: L, x2: W - Rm + 6, y1: y(q), y2: y(q), class: 'wire' }));
      // measurement box at the end of every wire
      const mx = W - Rm + 6;
      root.append(svg('rect', { x: mx, y: y(q) - 13, width: 30, height: 26, rx: 3, class: 'meter' }));
      root.append(svg('path', { d: `M${mx + 6},${y(q) + 6} A9,9 0 0 1 ${mx + 24},${y(q) + 6} M${mx + 15},${y(q) + 7} L${mx + 22},${y(q) - 7}`, class: 'meter-arc' }));
    }

    for (const op of c.ops) {
      const g = svg('g', { class: 'op', 'aria-hidden': 'true' });
      if (op.c === undefined) {
        g.append(svg('rect', { x: x(op.col) - 16, y: y(op.t) - 16, width: 32, height: 32, rx: 3, class: 'gate' }));
        g.append(svg('text', { x: x(op.col), y: y(op.t) + 6, class: 'gate-text', 'text-anchor': 'middle' }, GATE_SYMBOL[op.g]));
      } else {
        g.append(svg('line', { x1: x(op.col), x2: x(op.col), y1: y(op.c), y2: y(op.t), class: 'ctrl-line' }));
        g.append(svg('circle', { cx: x(op.col), cy: y(op.c), r: 5, class: 'ctrl-dot' }));
        if (op.g === 'CX') {
          g.append(svg('circle', { cx: x(op.col), cy: y(op.t), r: 12, class: 'xor' }));
          g.append(svg('path', { d: `M${x(op.col) - 12},${y(op.t)}h24M${x(op.col)},${y(op.t) - 12}v24`, class: 'xor' }));
        } else g.append(svg('circle', { cx: x(op.col), cy: y(op.t), r: 5, class: 'ctrl-dot' }));
      }
      root.append(g);
    }

    // Interactive cells on top (transparent, focusable).
    for (let q = 0; q < c.n; q++)
      for (let col = 0; col < ncols; col++) {
        const occupant = c.ops.find((o) => o.col === col && q >= span(o)[0] && q <= span(o)[1]);
        let desc = t('empty');
        if (occupant) {
          const role = occupant.c === undefined ? '' : q === occupant.c ? ` (${t('control')})` : q === occupant.t ? ` (${t('target')})` : '';
          desc = `${GATE_SYMBOL[occupant.g]}${role}, ${t('remove')}`;
        }
        const pending = st.pending && st.pending.q === q && st.pending.col === col;
        const cell = svg('rect', {
          x: L + col * CW, y: T + q * RH, width: CW, height: RH,
          class: `cell${pending ? ' pending' : ''}`,
          tabindex: 0, role: 'button', 'data-q': q, 'data-col': col,
          'aria-label': `${t('wire')} ${q}, ${t('step')} ${col + 1}: ${desc}`,
        });
        cell.addEventListener('click', () => cellClick(q, col));
        cell.addEventListener('keydown', (e) => {
          const k = (e as KeyboardEvent).key;
          if (k === 'Enter' || k === ' ') {
            e.preventDefault();
            cellClick(q, col);
          }
          const moves: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
          if (moves[k]) {
            e.preventDefault();
            const [dq, dc] = moves[k];
            root.querySelector<SVGRectElement>(`[data-q="${q + dq}"][data-col="${col + dc}"]`)?.focus();
          }
        });
        root.append(cell);
      }

    const focused = document.activeElement as SVGElement | null;
    const fq = focused?.getAttribute?.('data-q'), fc = focused?.getAttribute?.('data-col');
    $('sim-circuit').replaceChildren(root);
    if (fq != null && fc != null) root.querySelector<SVGRectElement>(`[data-q="${fq}"][data-col="${fc}"]`)?.focus();
  }

  /* ---------------- outputs ---------------- */
  function drawOutputs(): void {
    const r = results();
    const n = st.circuit.n, N = 1 << n;

    // Metrics
    const F = r.rho.fidelityWith(r.sv);
    const succ = successProb(r.probs);
    const metric = (k: string, v: string) => h('div', { class: 'metric' }, h('dt', {}, k), h('dd', { class: 'mono' }, v));
    const dl = h('dl', { class: 'metrics' }, metric(t('fidelity'), fmt(F, 4)), metric(t('purity'), fmt(r.rho.purity(), 4)));
    if (succ !== null) dl.append(metric(t('success'), fmt(succ, 4)));
    $('sim-metrics').replaceChildren(dl);

    // Probability bars
    const W = 640, Ht = 230, m = { l: 44, r: 10, t: 24, b: n >= 4 ? 58 : 36 };
    const sy = lin(0, 1, Ht - m.b, m.t);
    const bw = (W - m.l - m.r) / N;
    const chart = svg('svg', { viewBox: `0 0 ${W} ${Ht}`, class: 'chart', role: 'img', 'aria-label': `${t('probability')}` });
    for (const v of [0, 0.25, 0.5, 0.75, 1]) {
      chart.append(svg('line', { x1: m.l, x2: W - m.r, y1: sy(v), y2: sy(v), class: 'grid' }));
      chart.append(svg('text', { x: m.l - 6, y: sy(v) + 4, class: 'tick', 'text-anchor': 'end' }, fmt(v, 2)));
    }
    for (let i = 0; i < N; i++) {
      const x0 = m.l + i * bw;
      const pad = Math.min(6, bw * 0.15);
      if (st.mode === 'noisy') {
        chart.append(svg('rect', { x: x0 + pad, y: sy(r.noisy[i]), width: bw - 2 * pad, height: sy(0) - sy(r.noisy[i]), class: 'bar noisy' }));
      }
      chart.append(svg('rect', { x: x0 + pad, y: sy(r.ideal[i]), width: bw - 2 * pad, height: sy(0) - sy(r.ideal[i]), class: `bar ideal${st.mode === 'noisy' ? ' outline' : ''}` }));
      if (st.counts) {
        const f = st.counts[i] / st.shots;
        chart.append(svg('line', { x1: x0 + pad / 2, x2: x0 + bw - pad / 2, y1: sy(f), y2: sy(f), class: 'measured' }));
      }
      const lx = x0 + bw / 2, ly = Ht - m.b + 16;
      chart.append(
        svg('text', { x: lx, y: ly, class: 'tick ket', 'text-anchor': n >= 4 ? 'end' : 'middle', transform: n >= 4 ? `rotate(-60 ${lx} ${ly - 4})` : undefined }, `|${basisLabel(i, n)}⟩`),
      );
    }
    chart.append(svg('line', { x1: m.l, x2: W - m.r, y1: sy(0), y2: sy(0), class: 'axis' }));
    // legend
    const leg: [string, string][] = [[t('probIdeal'), st.mode === 'noisy' ? 'bar ideal outline' : 'bar ideal']];
    if (st.mode === 'noisy') leg.push([t('probNoisy'), 'bar noisy']);
    if (st.counts) leg.push([`${t('measured')} (${st.shots} ${t('shots').toLowerCase()}, ${t('seed')} ${st.seed - 1})`, 'measured']);
    leg.forEach(([label, cls], k) => {
      const lx = m.l + 8 + k * 150;
      if (cls === 'measured') chart.append(svg('line', { x1: lx, x2: lx + 14, y1: 10, y2: 10, class: cls }));
      else chart.append(svg('rect', { x: lx, y: 4, width: 14, height: 12, class: cls }));
      chart.append(svg('text', { x: lx + 19, y: 14, class: 'legend' }, label));
    });
    $('sim-probs').replaceChildren(chart);

    // Amplitude table
    const rows = Array.from({ length: N }, (_, i) => {
      const re = r.sv.re[i], im = r.sv.im[i];
      const amp = `${re >= 0 ? ' ' : '−'}${fmt(Math.abs(re), 4)} ${im >= 0 ? '+' : '−'} ${fmt(Math.abs(im), 4)}i`;
      const ph = r.ideal[i] > 1e-12 ? `${fmt((Math.atan2(im, re) * 180) / Math.PI, 1)}°` : '—';
      return h('tr', {}, h('td', { class: 'mono' }, `|${basisLabel(i, n)}⟩`), h('td', { class: 'mono' }, amp), h('td', { class: 'mono' }, ph),
        h('td', { class: 'mono' }, fmt(r.ideal[i], 4)), ...(st.mode === 'noisy' ? [h('td', { class: 'mono' }, fmt(r.noisy[i], 4))] : []));
    });
    const head = h('tr', {}, h('th', { scope: 'col' }, t('basis')), h('th', { scope: 'col' }, t('amplitude')), h('th', { scope: 'col' }, t('phase')),
      h('th', { scope: 'col' }, `${t('probability')} (${t('probIdeal').toLowerCase()})`),
      ...(st.mode === 'noisy' ? [h('th', { scope: 'col' }, `${t('probability')} (${t('probNoisy').toLowerCase()})`)] : []));
    const details = $('sim-table') as HTMLDetailsElement;
    const open = details.querySelector('details')?.open ?? false;
    const d = h('details', {}, h('summary', {}, t('stateTable')), h('div', { class: 'table-wrap' }, h('table', {}, h('thead', {}, head), h('tbody', {}, ...rows))));
    d.open = open;
    details.replaceChildren(d);

    // Bloch spheres: WebGL (draggable) when available, SVG otherwise
    const vecs = Array.from({ length: n }, (_, q) => r.rho.bloch(q));
    const info = vecs.map((v, q) => {
      const len = Math.hypot(...v);
      const lp = (1 + Math.min(1, len)) / 2, lm = 1 - lp;
      const S = -[lp, lm].reduce((s, l) => (l > 1e-12 ? s + l * Math.log2(l) : s), 0);
      const label = `q${q}: ${t('bloch')} (${v.map((c) => fmt(c, 2)).join('; ')}), ${t('length')} ${fmt(len, 3)}`;
      return { v, len, S, label, q };
    });
    const cap = (i: (typeof info)[number]) => h('div', { class: 'bloch-cap mono' }, `q${i.q}  |r| = ${fmt(i.len, 3)}`, h('br'), `S = ${fmt(i.S, 3)} bit`);
    if (bloch3d) {
      if (!blochGL || blochN !== n) {
        blochGL?.dispose();
        const c = h('canvas', { class: 'bloch-gl', role: 'img' });
        $('sim-bloch').replaceChildren(c, h('div', { class: 'bloch-caps' }, ...info.map(cap)));
        blochGL = bloch3d.createBlochGroup(c, n);
        blochN = n;
      } else $('sim-bloch').querySelector('.bloch-caps')!.replaceChildren(...info.map(cap));
      $('sim-bloch').querySelector('canvas')!.setAttribute('aria-label', info.map((i) => i.label).join('. '));
      blochGL.setVectors(vecs);
    } else {
      $('sim-bloch').replaceChildren(...info.map((i) => h('figure', { class: 'bloch-item' }, blochSphere(i.v, i.label), h('figcaption', { class: 'mono' }, `q${i.q}  |r| = ${fmt(i.len, 3)}`, h('br'), `S = ${fmt(i.S, 3)} bit`))));
    }
  }
  let bloch3d: typeof import('./bloch3d') | null = null;
  let blochGL: import('./bloch3d').BlochGroup | null = null;
  let blochN = 0;
  import('./bloch3d')
    .then((m) => {
      bloch3d = m;
      update();
    })
    .catch((err) => console.warn('3D Bloch spheres unavailable', err));

  /* ---------------- Figure: fidelity / success vs noise ---------------- */
  let curveCache: { key: string; dep: [number, number][]; ad: [number, number][] } | null = null;
  const metricSel = h('select', { id: 'fid-metric' });
  const metricLbl = lbl('fid-metric');
  metricSel.addEventListener('change', () => {
    st.metric = metricSel.value as State['metric'];
    curveCache = null;
    drawFidelity();
  });
  $('fig-fidelity-controls').append(h('div', { class: 'field' }, metricLbl, metricSel));
  const fidCsv = h('button', { type: 'button', class: 'btn' });
  $('fig-fidelity-actions').append(fidCsv);
  fidCsv.addEventListener('click', () => {
    const c = curves();
    download('q-day-noise-sweep.csv', toCsv(['noise', `${st.metric}_depolarizing_only`, `${st.metric}_damping_only`], c.dep.map(([x, y], i) => [x, y.toFixed(10), c.ad[i][1].toFixed(10)])), 'text/csv');
  });

  function metricValue(noiseModel: NoiseModel, sv = runIdeal(st.circuit)): number {
    const rho = runNoisy(st.circuit, noiseModel);
    if (st.metric === 'success' && st.example?.success) return successProb(rho.probabilities())!;
    return rho.fidelityWith(sv);
  }
  function curves() {
    const key = encodeCircuit(st.circuit) + st.metric;
    if (curveCache?.key === key) return curveCache;
    const sv = runIdeal(st.circuit);
    const xs = Array.from({ length: 41 }, (_, i) => i * 0.005);
    curveCache = {
      key,
      dep: xs.map((x) => [x, metricValue({ p: x, gamma: 0 }, sv)]),
      ad: xs.map((x) => [x, metricValue({ p: 0, gamma: x }, sv)]),
    };
    return curveCache;
  }
  function drawFidelity(): void {
    const hasSuccess = !!st.example?.success;
    if (!hasSuccess && st.metric === 'success') st.metric = 'fidelity';
    metricSel.replaceChildren(
      h('option', { value: 'fidelity' }, t('fidelity')),
      ...(hasSuccess ? [h('option', { value: 'success' }, t('success'))] : []),
    );
    metricSel.value = st.metric;
    const c = curves();
    const yLabel = st.metric === 'fidelity' ? t('fidelity') : t('success');
    const both = metricValue(st.noise);
    const chart = lineChart({
      width: 640, height: 280, x: [0, 0.2], y: [0, 1],
      xTicks: [0, 0.05, 0.1, 0.15, 0.2], yTicks: [0, 0.25, 0.5, 0.75, 1],
      xLabel: t('noiseStrength'), yLabel,
      fmtX: (v) => fmt(v, 2), fmtY: (v) => fmt(v, 2),
      series: [
        { label: t('fidelityCurveDep'), points: c.dep, cls: 's1', marker: [st.noise.p, metricValue({ p: st.noise.p, gamma: 0 })] },
        { label: t('fidelityCurveAd'), points: c.ad, cls: 's2', marker: [st.noise.gamma, metricValue({ p: 0, gamma: st.noise.gamma })] },
      ],
      legend: 'bottom-left',
      ariaLabel: `${yLabel} vs ${t('noiseStrength')}`,
    });
    $('fig-fidelity').replaceChildren(chart);
    $('fig-fidelity-readout').textContent = `${t('combined')} (p = ${fmt(st.noise.p, 3)}, γ = ${fmt(st.noise.gamma, 3)}): ${yLabel} = ${fmt(both, 4)}`;
  }

  /* ---------------- render ---------------- */
  function relabel(): void {
    exampleLbl.textContent = t('example');
    nLbl.textContent = t('qubits');
    clearBtn.textContent = t('clear');
    gatesLbl.textContent = t('gates');
    palette.setAttribute('aria-label', t('gates'));
    modeLegend.textContent = t('mode');
    idealLbl.textContent = t('ideal');
    noisyLbl.textContent = t('noisy');
    pLbl.textContent = t('depol');
    gLbl.textContent = t('damping');
    shotsLbl.textContent = t('shots');
    measureBtn.textContent = t('measure');
    linkBtn.textContent = t('copyLink');
    qasmBtn.textContent = t('exportQasm');
    csvBtn.textContent = t('downloadCsv');
    fidCsv.textContent = t('downloadCsv');
    metricLbl.textContent = t('metric');
    exampleSel.replaceChildren(
      h('option', { value: '' }, `— ${t('custom')} —`),
      ...EXAMPLES.map((e) => h('option', { value: e.id }, EXAMPLE_NAMES[e.id][lang()])),
    );
  }

  function update(): void {
    exampleSel.value = st.example?.id ?? '';
    qubitSel.value = String(st.circuit.n);
    paletteBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.gate === st.tool)));
    modeIdeal.checked = st.mode === 'ideal';
    modeNoisy.checked = st.mode === 'noisy';
    pSlider.value = String(st.noise.p);
    gSlider.value = String(st.noise.gamma);
    pSlider.disabled = gSlider.disabled = st.mode === 'ideal';
    pOut.textContent = fmt(st.noise.p, 3);
    gOut.textContent = fmt(st.noise.gamma, 3);
    shotsIn.value = String(st.shots);
    hint.textContent = st.pending ? t('pickTarget') : t('hint');
    const qasm = document.getElementById('sim-qasm');
    if (qasm) qasm.textContent = toQasm3(st.circuit);
    drawCircuit();
    drawOutputs();
    drawFidelity();
  }

  relabel();
  history.replaceState(null, '', '#' + encodeCircuit(st.circuit));
  update();
  onLangChange(() => {
    relabel();
    curveCache = null;
    update();
  });
  window.addEventListener('hashchange', () => {
    const c = decodeCircuit(location.hash);
    if (c && encodeCircuit(c) !== encodeCircuit(st.circuit)) {
      st.circuit = c;
      st.example = EXAMPLES.find((e) => encodeCircuit(e.circuit) === encodeCircuit(c)) ?? null;
      st.counts = null;
      curveCache = null;
      update();
    }
  });
}
