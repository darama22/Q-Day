/**
 * Physics page: the surface-code model (src/physics/surface.ts) applied to the dataset.
 * Every number in the text is computed here from public/data/estimates.json or the model.
 */
import 'katex/dist/katex.min.css';
import './styles.css';
import './layout.css';
import './paper-theme.css';
import './nav';
import katex from 'katex';
import { initI18n, lang, onLangChange } from './i18n';
import { h, lineChart } from './ui/svg';
import { distance, logicalError, megaqubitDays, model, patchQubits, referenceMachine, type Hardware, type Recost } from './physics/surface';
import { runtimeIn, times } from './watch/synthesis';

interface Circuit {
  id: string; row: string; label: string; target: string; year: number; logicalQubits: number; toffoliPerRun: number;
  runs: number; derived: boolean; where: string; note: string | null;
}

interface Row {
  id: string; target: string; targetDetail?: string; level: string; authors: string; year: number; date: string;
  logicalQubits: number | null; physicalQubits: number | null; approx?: string | null; toffoli: number | null;
  runtime?: string | null; runtimeHours: number | null; status: string;
  assumptions: { physicalError: number | string | null; code: string | null; cycle: string | null } | null;
}

const L = (en: string, es: string) => (lang() === 'es' ? es : en);
const loc = () => (lang() === 'es' ? 'es-ES' : 'en-GB');
const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
const pow10 = (e: number) => `10${String(e).split('').map((d) => SUP[d] ?? d).join('')}`;
/** 2.19e6 → "2.2 × 10⁶"; small numbers in plain digits */
function sci(x: number): string {
  if (x < 1e5) return Math.round(x).toLocaleString(loc());
  const e = Math.floor(Math.log10(x)), m = x / 10 ** e;
  return `${m.toLocaleString(loc(), { maximumFractionDigits: 1 })} × ${pow10(e)}`;
}
function duration(s: number): string {
  if (s < 3600) return `${(s / 60).toLocaleString(loc(), { maximumFractionDigits: 1 })} min`;
  if (s < 86400 * 2) return `${(s / 3600).toLocaleString(loc(), { maximumFractionDigits: 1 })} h`;
  if (s < 86400 * 730) { const d = s / 86400; return `${d.toLocaleString(loc(), { maximumFractionDigits: d < 10 ? 1 : 0 })} ${L('days', 'días')}`; }
  return `${(s / 86400 / 365).toLocaleString(loc(), { maximumFractionDigits: 1 })} ${L('years', 'años')}`;
}
const who = (r: Row) => {
  const a = r.authors.split(',').map((x) => x.trim());
  return `${a[0]}${a.length > 2 ? ' et al.' : a.length === 2 ? ` ${L('&', 'y')} ${a[1]}` : ''} (${r.year})`;
};

function renderMath(): void {
  document.querySelectorAll<HTMLElement>('.tex[data-tex]').forEach((el) => {
    katex.render(el.dataset.tex!, el, { displayMode: el.classList.contains('display'), throwOnError: false, output: 'htmlAndMathml' });
  });
}

function fill(v: Record<string, string>): void {
  document.querySelectorAll<HTMLElement>('[data-p]').forEach((el) => {
    const x = v[el.dataset.p!];
    if (x !== undefined) el.textContent = x;
  });
}

/* ------------------------------------------------------------------ */
/* §1 and §3: values in the text                                        */
/* ------------------------------------------------------------------ */
function textValues(rows: Row[]): Record<string, string> {
  const v: Record<string, string> = {};
  // Gidney & Ekerå 2019, §2.13–2.14: 226 × 63 patches, 75 % outside factories, 25 × 10⁹ cycles, 27 % failure
  const geD = distance(1e-3, 226 * 63 * 0.75 * 25e9, 0.27)!;
  v.geD = `d = ${geD}`; v.gePatch = patchQubits(geD).toLocaleString(loc());
  // Gheorghiu & Mosca 2019, Figs. 45–46: 4098 logical qubits, 4.69 × 10¹⁴ / 2.35 × 10¹⁴ cycles
  const hi = rows.find((r) => r.id === 'gheorghiu-mosca-2019-rsa-e3'), lo = rows.find((r) => r.id === 'gheorghiu-mosca-2019-rsa-e5');
  if (hi?.physicalQubits && lo?.physicalQubits) {
    const dHi = distance(1e-3, 4098 * 4.69e14, 0.1)!, dLo = distance(1e-5, 4098 * 2.35e14, 0.1)!;
    Object.assign(v, { gmFactor: times(hi.physicalQubits / lo.physicalQubits, loc()), distFactor: times(patchQubits(dHi) / patchQubits(dLo), loc()), dHi: String(dHi), dLo: String(dLo) });
  }
  // Gidney 2025: the baseline for its logical circuit on its hardware
  const g = rows.find((r) => r.id === 'gidney-2025');
  if (g?.logicalQubits && g.toffoli) {
    const m = model({ nL: g.logicalQubits, toffoli: g.toffoli }, { p: 1e-3, cycle: 1e-6, reaction: 1e-5 });
    Object.assign(v, { g25Base: sci(m.physical!), g25D: String(m.d), g25Patch: m.perLogical!.toLocaleString(loc()) });
  }
  return v;
}

/* ------------------------------------------------------------------ */
/* §2: calculator and Figure P1                                         */
/* ------------------------------------------------------------------ */
function mountCalculator(rows: Row[]): () => void {
  const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const preset = $<HTMLSelectElement>('c-preset'), nl = $<HTMLInputElement>('c-nl'), toff = $<HTMLInputElement>('c-toff');
  const pSel = $<HTMLSelectElement>('c-p'), tc = $<HTMLSelectElement>('c-tc'), tr = $<HTMLSelectElement>('c-tr'), eps = $<HTMLSelectElement>('c-eps');
  const presets = rows.filter((r) => r.logicalQubits && r.toffoli).sort((a, b) => a.target.localeCompare(b.target) || a.date.localeCompare(b.date));
  const fillPresets = () => {
    const keep = preset.value || 'gidney-2025';
    preset.replaceChildren(...presets.map((r) => h('option', { value: r.id }, `${r.target} · ${who(r)} · ${r.logicalQubits!.toLocaleString(loc())} ${L('qubits', 'qubits')}, ${sci(r.toffoli!)} Toffoli`)),
      h('option', { value: 'custom' }, L('Custom', 'Personalizado')));
    preset.value = keep;
  };
  preset.addEventListener('change', () => {
    const r = presets.find((x) => x.id === preset.value);
    if (r) { nl.value = String(r.logicalQubits); toff.value = r.toffoli!.toExponential(2).replace('e+', 'e'); }
    draw();
  });
  for (const el of [nl, toff]) el.addEventListener('input', () => { preset.value = 'custom'; draw(); });
  for (const el of [pSel, tc, tr, eps]) el.addEventListener('change', () => draw());

  function draw(): void {
    const w = { nL: Math.max(1, Number(nl.value) || 0), toffoli: Math.max(1, Number(toff.value) || 0) };
    const hw: Hardware = { p: Number(pSel.value), cycle: Number(tc.value), reaction: Number(tr.value) };
    const e = Number(eps.value);
    const m = model(w, hw, e);
    const r = presets.find((x) => x.id === preset.value);
    const line = (en: string, es: string, val: string, note = '') => h('tr', {}, h('th', { scope: 'row' }, L(en, es)), h('td', {}, val), h('td', {}, note));
    const out = [
      line('Run time (reaction-limited bound)', 'Tiempo (cota por tiempo de reacción)', duration(m.seconds), 'T = N_Toff · t_r'),
      line('Code cycles', 'Ciclos del código', sci(m.cycles), 'N = T / t_c'),
      line('Code distance', 'Distancia del código', m.d ? String(m.d) : '—', m.d ? `p_L = ${logicalError(hw.p, m.d).toExponential(1)} ${L('per cycle', 'por ciclo')}` : L('no distance reaches the budget', 'ninguna distancia cumple el margen')),
      line('Physical qubits per logical qubit', 'Qubits físicos por qubit lógico', m.perLogical ? m.perLogical.toLocaleString(loc()) : '—', '2(d + 1)²'),
      line('Baseline physical qubits', 'Qubits físicos de referencia', m.physical ? sci(m.physical) : '—', L('storage only (eq. 3)', 'solo almacenamiento (ec. 3)')),
      line('Space–time volume', 'Volumen espacio-tiempo', m.physical ? `${megaqubitDays(m.physical, m.seconds / 3600).toLocaleString(loc(), { maximumSignificantDigits: 2 })} ${L('megaqubit-days', 'megaqubits·día')}` : '—', ''),
    ];
    if (r?.physicalQubits && m.physical) {
      const sameHw = r.assumptions?.physicalError === hw.p;
      out.push(line('Published estimate (same paper)', 'Estimación publicada (mismo artículo)', r.approx ?? sci(r.physicalQubits),
        `${runtimeIn(r.runtime ?? '', lang())}${sameHw ? ` · ${L('model / published', 'modelo / publicado')} = ${(m.physical / r.physicalQubits).toLocaleString(loc(), { maximumSignificantDigits: 2 })}` : ` · ${L('assumes another error rate', 'supone otra tasa de error')}`}`));
    }
    $('calc-out').replaceChildren(h('tbody', {}, ...out));

    // Figure P1: baseline qubits against p
    const pts: [number, number][] = [];
    for (let x = -5; x <= Math.log10(9e-3) + 1e-9; x += 0.02) {
      const q = model(w, { ...hw, p: 10 ** x }, e).physical;
      if (q) pts.push([x, Math.log10(q)]);
    }
    const ys = pts.map((p) => p[1]);
    const y0 = Math.floor(Math.min(...ys)), y1 = Math.ceil(Math.max(...ys));
    const yTicks = Array.from({ length: y1 - y0 + 1 }, (_, i) => y0 + i);
    const chart = lineChart({
      width: 640, height: 280, x: [-5, -2], y: [y0, y1], xTicks: [-5, -4, -3, -2], yTicks,
      xLabel: L('Physical error rate p', 'Tasa de error física p'), yLabel: L('Baseline physical qubits', 'Qubits físicos de referencia'),
      fmtX: (v) => pow10(v), fmtY: (v) => pow10(v), legend: 'left', vline: -2,
      series: [{ label: L('Model, this circuit', 'Modelo, este circuito'), points: pts, cls: 's1', marker: m.physical ? [Math.log10(hw.p), Math.log10(m.physical)] : undefined }],
      ariaLabel: L('Baseline physical qubits against physical error rate', 'Qubits físicos de referencia frente a la tasa de error física'),
    });
    $('fig-p1').replaceChildren(chart);
  }
  fillPresets();
  preset.dispatchEvent(new Event('change'));
  return () => { fillPresets(); draw(); };
}

/* ------------------------------------------------------------------ */
/* §4: Figure P2 and table — space–time volume                          */
/* ------------------------------------------------------------------ */
const isSurface = (r: Row) => /surface code/i.test(r.assumptions?.code ?? '');

function drawVolume(rows: Row[]): void {
  const vol = rows.filter((r) => r.level === 'physical' && r.physicalQubits && r.runtimeHours)
    .map((r) => ({ r, v: megaqubitDays(r.physicalQubits!, r.runtimeHours!), x: Number(r.date.slice(0, 4)) + (Number(r.date.slice(5, 7)) - 0.5) / 12 }))
    .sort((a, b) => a.r.date.localeCompare(b.r.date) || b.v - a.v);
  const ys = vol.map((p) => Math.log10(p.v));
  const y0 = Math.floor(Math.min(...ys)), y1 = Math.ceil(Math.max(...ys));
  const chart = lineChart({
    width: 640, height: 300, x: [2011.5, 2027], y: [y0, y1], xTicks: [2012, 2015, 2018, 2021, 2024, 2027],
    yTicks: Array.from({ length: y1 - y0 + 1 }, (_, i) => y0 + i),
    xLabel: L('First public version', 'Primera versión pública'), yLabel: L('Megaqubit-days', 'Megaqubits·día'),
    fmtX: String, fmtY: (v) => pow10(v), legend: 'right',
    series: [
      { label: L('Planar surface code', 'Código de superficie plano'), points: vol.filter((p) => isSurface(p.r)).map((p) => [p.x, Math.log10(p.v)] as [number, number]), cls: 's1', dots: true },
      { label: L('Other codes / hardware', 'Otros códigos / hardware'), points: vol.filter((p) => !isSurface(p.r)).map((p) => [p.x, Math.log10(p.v)] as [number, number]), cls: 's2', dots: true },
    ],
    ariaLabel: L('Space–time volume of physical estimates by year', 'Volumen espacio-tiempo de las estimaciones físicas por año'),
  });
  document.getElementById('fig-p2')!.replaceChildren(chart);
  const t = document.getElementById('vol-table')!;
  t.replaceChildren(
    h('thead', {}, h('tr', {}, h('th', {}, L('Estimate', 'Estimación')), h('th', {}, L('Megaqubit-days', 'Megaqubits·día')), h('th', {}, L('Qubits × time · code', 'Qubits × tiempo · código')))),
    h('tbody', {}, ...[...vol].sort((a, b) => a.v - b.v).map((p) => h('tr', {},
      h('th', { scope: 'row' }, `${who(p.r)} · ${p.r.target}`),
      h('td', {}, p.v.toLocaleString(loc(), { maximumSignificantDigits: 2 })),
      h('td', {}, `${p.r.approx ?? sci(p.r.physicalQubits!)} × ${p.r.runtime ? runtimeIn(p.r.runtime, lang()) : `${p.r.runtimeHours} h`} · ${p.r.assumptions?.code ?? '—'}`)))));
}

/* ------------------------------------------------------------------ */
/* §5: Figure P3 and table — every circuit on the same machine          */
/* ------------------------------------------------------------------ */
function drawSame(circuits: Circuit[], rows: Row[]): void {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const all = circuits.map((c) => ({ c, m: referenceMachine({ nL: c.logicalQubits, toffoliPerRun: c.toffoliPerRun, runs: c.runs }) }))
    .filter((x): x is { c: Circuit; m: Recost } => x.m !== null);
  const mq = (v: number) => v.toLocaleString(loc(), { maximumSignificantDigits: 2 });
  const v: Record<string, string> = {};
  const get = (id: string) => all.find((x) => x.c.id === id);
  const ge = get('gidney-ekera-2019');
  if (ge) Object.assign(v, { geQ: sci(ge.m.physical), geT: duration(ge.m.hours * 3600), geRatio: times(ge.m.physical / 20e6, loc()) });
  for (const [t, k] of [['RSA-2048', 'rsa'], ['ECC-256', 'ecc']] as const) {
    const xs = all.filter((x) => x.c.target === t);
    if (!xs.length) continue;
    const first = [...xs].sort((a, b) => a.c.year - b.c.year || a.m.megaqubitDays - b.m.megaqubitDays)[0];
    const best = [...xs].sort((a, b) => a.m.megaqubitDays - b.m.megaqubitDays)[0];
    Object.assign(v, { [`${k}From`]: mq(first.m.megaqubitDays), [`${k}FromWho`]: first.c.label, [`${k}To`]: mq(best.m.megaqubitDays),
      [`${k}ToWho`]: best.c.label, [`${k}Factor`]: times(first.m.megaqubitDays / best.m.megaqubitDays, loc()) });
  }
  const g = get('gidney-2025');
  if (g) Object.assign(v, { g25Q: sci(g.m.physical), g25Ratio: times(g.m.physical / 1e6, loc()), g25V: mq(g.m.megaqubitDays) });
  const ch = all.filter((x) => x.c.id.startsWith('chevignard')).map((x) => duration(x.m.hours * 3600));
  if (ch.length) v.chevT = ch.join(L(' and ', ' y '));
  document.querySelectorAll<HTMLElement>('[data-s]').forEach((el) => { const x = v[el.dataset.s!]; if (x !== undefined) el.textContent = x; });

  const pts = (t: string) => all.filter((x) => x.c.target === t).map((x) => [x.c.year + 0.5, Math.log10(x.m.megaqubitDays)] as [number, number]);
  const ys = all.map((x) => Math.log10(x.m.megaqubitDays));
  const y0 = Math.floor(Math.min(...ys)), y1 = Math.ceil(Math.max(...ys));
  document.getElementById('fig-p3')!.replaceChildren(lineChart({
    width: 640, height: 300, x: [2016, 2027], y: [y0, y1], xTicks: [2016, 2018, 2020, 2022, 2024, 2026],
    yTicks: Array.from({ length: y1 - y0 + 1 }, (_, i) => y0 + i),
    xLabel: L('Year of the circuit', 'Año del circuito'), yLabel: L('Megaqubit-days, reference machine', 'Megaqubits·día, máquina de referencia'),
    fmtX: String, fmtY: (y) => pow10(y), legend: 'right',
    series: [
      { label: 'RSA-2048', points: pts('RSA-2048'), cls: 's1', dots: true },
      { label: L('256-bit elliptic curve', 'Curva elíptica de 256 bits'), points: pts('ECC-256'), cls: 's2', dots: true },
    ],
    ariaLabel: L('Space–time volume of each logical circuit on the reference machine, by year', 'Volumen espacio-tiempo de cada circuito lógico en la máquina de referencia, por año'),
  }));

  const pub = (c: Circuit) => {
    const r = byId.get(c.row);
    if (!r || r.level !== 'physical' || !r.physicalQubits) return '—';
    return `${r.approx ?? sci(r.physicalQubits)}${r.runtime ? ` · ${runtimeIn(r.runtime, lang())}` : ''} · ${r.assumptions?.code ?? ''}`;
  };
  document.getElementById('same-table')!.replaceChildren(
    h('caption', {}, L('† Derived from the paper’s own formula at n = 2048. Hover a circuit for where each input was read.',
      '† Calculado con la fórmula del propio artículo para n = 2048. Pasa el ratón por un circuito para ver de dónde sale cada dato.')),
    h('thead', {}, h('tr', {},
      h('th', {}, L('Circuit', 'Circuito')), h('th', {}, L('Logical qubits', 'Qubits lógicos')), h('th', {}, L('Toffoli × runs', 'Toffoli × ejecuciones')),
      h('th', {}, L('d · factories', 'd · fábricas')), h('th', {}, L('Physical qubits', 'Qubits físicos')), h('th', {}, L('Time', 'Tiempo')),
      h('th', {}, L('Megaqubit-days', 'Megaqubits·día')), h('th', {}, L('Published (own machine)', 'Publicado (su máquina)')))),
    h('tbody', {}, ...[...all].sort((a, b) => a.c.target.localeCompare(b.c.target) || a.m.megaqubitDays - b.m.megaqubitDays).map((x) => h('tr', {},
      h('th', { scope: 'row', title: x.c.where }, `${x.c.label} · ${x.c.target}${x.c.derived ? ' †' : ''}`),
      h('td', {}, x.c.logicalQubits.toLocaleString(loc())),
      h('td', {}, `${sci(x.c.toffoliPerRun)}${x.c.runs > 1 ? ` × ${x.c.runs}` : ''}`),
      h('td', {}, `${x.m.d} · ${x.m.factories}`),
      h('td', {}, sci(x.m.physical)),
      h('td', {}, duration(x.m.hours * 3600)),
      h('td', {}, mq(x.m.megaqubitDays)),
      h('td', {}, pub(x.c))))));
}

/* ------------------------------------------------------------------ */
initI18n();
renderMath();
fetch('./data/estimates.json', { cache: 'no-cache' })
  .then((r) => r.json() as Promise<{ rows: Row[]; circuits?: Circuit[] }>)
  .then(({ rows: all, circuits = [] }) => {
    const rows = all.filter((r) => r.status === 'verified');
    const redraw = mountCalculator(rows);
    const draw = () => { fill(textValues(rows)); drawVolume(rows); drawSame(circuits, rows); };
    draw();
    onLangChange(() => { draw(); redraw(); });
  })
  .catch((err) => console.warn('physics: dataset unavailable', err));
