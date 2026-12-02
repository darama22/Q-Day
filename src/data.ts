import './styles.css';
import './layout.css';
import './paper-theme.css';
import './nav';
import { initI18n, lang, onLangChange } from './i18n';
import { download, h, svg, toCsv } from './ui/svg';
import { runtimeIn } from './watch/synthesis';

/** Spanish labels for the category values of the datasets (filters and cells) */
const ES_TERMS: Record<string, string> = { superconducting: 'superconductores', 'trapped-ion': 'iones atrapados', 'neutral-atom': 'átomos neutros', signature: 'firma' };
const term = (v: string) => (lang() === 'es' ? ES_TERMS[v] ?? v : v);

/* ------------------------------------------------------------------ */
/* Types and helpers                                                    */
/* ------------------------------------------------------------------ */
type Cell = string | number | boolean | null;
type Row = Record<string, Cell | Record<string, Cell>>;
/** one field of a row's nested `assumptions` object (estimates dataset) */
const asm = (r: Row, k: string): Cell => ((r.assumptions ?? null) as Record<string, Cell> | null)?.[k] ?? null;
/** CSV / table flattening: nested objects become `parent.child` columns */
const flat = (r: Row): Record<string, Cell> => Object.fromEntries(Object.entries(r).flatMap(([k, v]) =>
  v !== null && typeof v === 'object' ? Object.entries(v).map(([k2, v2]) => [`${k}.${k2}`, v2]) : [[k, v]]));
interface Dataset { name: string; version: string; updated: string; notes: string; rows: Row[] }

const L = (en: string, es: string) => (lang() === 'es' ? es : en);

/** doi:… / arXiv:… → clickable link. */
function sourceLink(src: string | null): Node {
  if (!src) return h('span', { class: 'dim' }, L('source pending', 'fuente pendiente'));
  const m = /^(doi|arXiv|url):(.+)$/.exec(src);
  if (!m) return document.createTextNode(src);
  if (m[1] === 'url') {
    const u = new URL(m[2]);
    return h('a', { href: u.href, rel: 'noopener', target: '_blank' }, u.hostname.replace(/^www\./, ''));
  }
  const href = m[1] === 'doi' ? `https://doi.org/${m[2]}` : `https://arxiv.org/abs/${m[2]}`;
  return h('a', { href, rel: 'noopener', target: '_blank' }, src);
}
const statusTag = (r: Row) =>
  r.status === 'verified'
    ? h('span', { class: 'tag verified', title: String(r.checked ?? '') }, L('verified', 'verificado'))
    : h('span', { class: 'tag pending', title: String(r.checked ?? '') }, L('pending verification', 'pendiente de verificar'));
/** 0.00184 → 1.84 × 10⁻³ */
const sci = (x: number) => {
  const e = Math.floor(Math.log10(x)), m = x / 10 ** e;
  const sup = String(e).replace('-', '⁻').split('').map((d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)] ?? d).join('');
  return `${m.toFixed(2)} × 10${sup}`;
};
const report = (dataset: string, id: unknown) =>
  h('a', { class: 'report mono', href: `contribute.html?type=data&ref=${encodeURIComponent(`${dataset}:${id}`)}` }, L('report', 'avisar'));

async function load(name: string): Promise<Dataset> {
  const res = await fetch(`./data/${name}.json`, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  return res.json();
}

interface Column { key: string; en: string; es: string; num?: boolean; cell?: (r: Row) => Node | string }

/** Papers found automatically on arXiv that nobody has verified yet: titles and links only, never numbers. */
interface Candidate { id: string; title: string; authors: string; date: string; url: string; status: string; reason: string | null }
async function drawCandidates(): Promise<void> {
  const host = document.getElementById('cand-list');
  if (!host) return;
  try {
    const d = (await (await fetch('./data/candidates.json', { cache: 'no-cache' })).json()) as { updated: string; rows: Candidate[] };
    const todo = d.rows.filter((c) => c.status === 'to-verify');
    const out = d.rows.filter((c) => c.status === 'excluded');
    const item = (c: Candidate) => h('li', {},
      h('a', { href: c.url, rel: 'noopener', target: '_blank' }, c.title), ' ',
      h('span', { class: 'dim' }, `· ${c.authors.split(',')[0]}${c.authors.includes(',') ? ' et al.' : ''} · ${c.date}`),
      ...(c.reason ? [h('br'), h('span', { class: 'dim' }, `${L('Left out', 'Excluido')}: ${c.reason}`)] : []));
    host.replaceChildren(
      h('p', { class: 'meta mono' }, `${todo.length} ${L('to verify', 'por verificar')} · ${L('list updated', 'lista actualizada')} ${d.updated} · `,
        h('a', { href: 'data/candidates.json' }, 'JSON')),
      h('ul', { class: 'cand' }, ...todo.map(item)),
      ...(out.length ? [h('details', {}, h('summary', {}, L(`Reviewed and left out (${out.length})`, `Revisados y excluidos (${out.length})`)), h('ul', { class: 'cand' }, ...out.map(item)))] : []));
  } catch {
    host.textContent = L('The list of candidates could not be loaded.', 'No se pudo cargar la lista de candidatos.');
  }
}

/** Sortable table with JSON/CSV download buttons. */
function table(el: HTMLTableElement, tools: HTMLElement, file: string, ds: Dataset, cols: Column[], filterKey?: string): void {
  let sortKey = '', dir = 1, filter = 'all';
  const render = () => {
    const rows = ds.rows
      .filter((r) => !filterKey || filter === 'all' || r[filterKey] === filter)
      .sort((a, b) => {
        if (!sortKey) return 0;
        const x = a[sortKey], y = b[sortKey];
        if (x == null) return 1;
        if (y == null) return -1;
        return (x > y ? 1 : x < y ? -1 : 0) * dir;
      });
    const head = h('tr', {}, ...cols.map((c) => {
      const th = h('th', { scope: 'col', tabindex: 0, 'aria-sort': c.key === sortKey ? (dir > 0 ? 'ascending' : 'descending') : 'none' }, L(c.en, c.es));
      const sort = () => {
        dir = sortKey === c.key ? -dir : 1;
        sortKey = c.key;
        render();
      };
      th.addEventListener('click', sort);
      th.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), sort()));
      return th;
    }));
    const body = rows.map((r) => h('tr', {}, ...cols.map((c) => {
      const v = c.cell ? c.cell(r) : r[c.key] == null ? '—' : String(r[c.key]);
      return h('td', { class: c.num ? 'num' : c.key === cols[0].key ? 'name' : '' }, v);
    })));
    el.replaceChildren(h('thead', {}, head), h('tbody', {}, ...body));
    count.textContent = `${rows.length} / ${ds.rows.length} ${L('rows', 'filas')} · v${ds.version}`;
  };

  // toolbar: optional filter chips + downloads
  const count = h('span', { class: 'count' });
  const chips: HTMLButtonElement[] = [];
  if (filterKey) {
    const values = ['all', ...new Set(ds.rows.map((r) => String(r[filterKey])))];
    for (const v of values) {
      const b = h('button', { type: 'button', class: 'pill mono', 'aria-pressed': String(v === 'all'), 'data-v': v }, v === 'all' ? v : term(v));
      b.addEventListener('click', () => {
        filter = v;
        chips.forEach((c) => c.setAttribute('aria-pressed', String(c === b)));
        render();
      });
      chips.push(b);
    }
  }
  const jsonBtn = h('a', { class: 'pill mono', href: `./data/${file}.json`, download: `q-day-${file}.json` }, 'JSON');
  const csvBtn = h('button', { type: 'button', class: 'pill mono' }, 'CSV');
  csvBtn.addEventListener('click', () => {
    const flatRows = ds.rows.map(flat);
    const keys = [...new Set(flatRows.flatMap((r) => Object.keys(r)))];
    download(`q-day-${file}.csv`, toCsv(keys, flatRows.map((r) => keys.map((k) => (r[k] == null ? '' : `"${String(r[k]).replace(/"/g, '""')}"`)))), 'text/csv');
  });
  tools.replaceChildren(...chips, jsonBtn, csvBtn, count);
  const relabel = () => chips.forEach((c) => (c.textContent = c.dataset.v === 'all' ? L('all', 'todas') : term(c.dataset.v!)));
  relabel();
  onLangChange(() => {
    relabel();
    render();
  });
  render();
}

/* ------------------------------------------------------------------ */
/* Figure D1: qubits needed vs qubits available (log scale)            */
/* ------------------------------------------------------------------ */
function roadChart(hw: Dataset, rsa: Dataset): void {
  const W = 760, H = 380, m = { l: 64, r: 24, t: 24, b: 44 };
  const x0 = 2010, x1 = 2027, y0 = 0, y1 = 10;
  const sx = (y: number) => m.l + ((y - x0) / (x1 - x0)) * (W - m.l - m.r);
  const sy = (q: number) => H - m.b - ((Math.log10(q) - y0) / (y1 - y0)) * (H - m.t - m.b);
  const g = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img' });
  for (let e = 0; e <= 10; e += 2) {
    g.append(svg('line', { x1: m.l, x2: W - m.r, y1: sy(10 ** e), y2: sy(10 ** e), class: 'grid' }));
    const sup = String(e).split('').map((d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]).join('');
    g.append(svg('text', { x: m.l - 8, y: sy(10 ** e) + 4, class: 'tick', 'text-anchor': 'end' }, `10${sup}`));
  }
  for (let y = 2010; y <= 2026; y += 4) g.append(svg('text', { x: sx(y), y: H - m.b + 18, class: 'tick', 'text-anchor': 'middle' }, String(y)));
  g.append(svg('line', { x1: m.l, x2: W - m.r, y1: H - m.b, y2: H - m.b, class: 'axis' }));
  g.append(svg('text', { x: 16, y: (m.t + H - m.b) / 2, class: 'label', 'text-anchor': 'middle', transform: `rotate(-90 16 ${(m.t + H - m.b) / 2})` }, L('physical qubits (log)', 'qubits físicos (log)')));

  // estimates: amber step-down line
  const est = [...rsa.rows].sort((a, b) => String(a.date ?? a.year).localeCompare(String(b.date ?? b.year)));
  const path = est.map((r, i) => `${i ? 'L' : 'M'}${sx(Number(r.year)).toFixed(1)},${sy(Number(r.physicalQubits)).toFixed(1)}`).join('');
  g.append(svg('path', { d: path, class: 'line s2' }));
  for (const r of est) {
    g.append(svg('circle', { cx: sx(Number(r.year)), cy: sy(Number(r.physicalQubits)), r: 5, class: 'dot s2' }));
    // labels near the right edge go to the left of their point so they are not clipped
    const edge = sx(Number(r.year)) > W - m.r - 110;
    g.append(svg('text', { x: sx(Number(r.year)) + (edge ? -9 : 9), y: sy(Number(r.physicalQubits)) - 8, class: 'legend', 'text-anchor': edge ? 'end' : 'start' }, `${String(r.authors).split(',')[0]} ${r.year}`));
  }
  // hardware: cyan markers by technology
  const shape: Record<string, (x: number, y: number) => SVGElement> = {
    superconducting: (x, y) => svg('circle', { cx: x, cy: y, r: 4.5, class: 'dot s1' }),
    'trapped-ion': (x, y) => svg('rect', { x: x - 4, y: y - 4, width: 8, height: 8, class: 'dot s1' }),
    'neutral-atom': (x, y) => svg('path', { d: `M${x},${y - 5.5}L${x + 5},${y + 4}L${x - 5},${y + 4}Z`, class: 'dot s1' }),
  };
  for (const r of hw.rows) g.append(shape[String(r.technology)]?.(sx(Number(r.year)), sy(Number(r.qubits))) ?? svg('g'));
  // legend
  const lg = [[L('RSA-2048 estimates', 'Estimaciones RSA-2048'), 's2'], [L('Processors (●SC ■ion ▲atom)', 'Procesadores (●SC ■ion ▲átomos)'), 's1']];
  lg.forEach(([t, c], i) => {
    g.append(svg('circle', { cx: W - m.r - 230, cy: m.t + 6 + i * 18, r: 4.5, class: `dot ${c}` }));
    g.append(svg('text', { x: W - m.r - 220, y: m.t + 10 + i * 18, class: 'legend' }, t));
  });
  g.setAttribute('aria-label', L('Qubits needed to factor RSA-2048 versus qubits in reported processors, 2010 to 2027', 'Qubits necesarios para factorizar RSA-2048 frente a qubits de procesadores publicados, 2010 a 2027'));
  document.getElementById('road-chart')!.replaceChildren(g);
}

/* ------------------------------------------------------------------ */
async function main(): Promise<void> {
  initI18n();
  try {
    const [hw, est, pqc] = await Promise.all([load('hardware'), load('estimates'), load('pqc')]);
    // Figure D1 draws only the comparable Watch series (RSA-2048, planar surface code, 10⁻³ error)
    const rsa: Dataset = { ...est, rows: est.rows.filter((r) => r.watch === true && r.target === 'RSA-2048' && r.level === 'physical') };
    const $ = (id: string) => document.getElementById(id)!;
    table($('hw-table') as HTMLTableElement, $('hw-tools'), 'hardware', hw, [
      { key: 'system', en: 'System', es: 'Sistema', cell: (r) => `${r.system} · ${r.org}` },
      { key: 'technology', en: 'Technology', es: 'Tecnología', cell: (r) => term(String(r.technology)) },
      { key: 'year', en: 'Year', es: 'Año', num: true },
      { key: 'qubits', en: 'Qubits', es: 'Qubits', num: true, cell: (r) => Number(r.qubits).toLocaleString(lang() === 'es' ? 'es-ES' : 'en-GB') },
      { key: 'err2q', en: '2q error', es: 'Error 2q', num: true, cell: (r) => (typeof r.err2q === 'number' ? sci(r.err2q) : '—') },
      { key: 'source', en: 'Source', es: 'Fuente', cell: (r) => sourceLink(r.source as string | null) },
      { key: 'status', en: 'Status', es: 'Estado', cell: (r) => statusTag(r) },
      { key: 'id', en: '', es: '', cell: (r) => report('hardware', r.id) },
    ], 'technology');
    const nf = (x: Cell) => (typeof x === 'number' ? x.toLocaleString(lang() === 'es' ? 'es-ES' : 'en-GB') : '—');
    table($('rsa-table') as HTMLTableElement, $('rsa-tools'), 'estimates', est, [
      { key: 'authors', en: 'Estimate', es: 'Estimación', cell: (r) => h('span', { title: String(r.title ?? '') }, `${r.authors}`) },
      { key: 'year', en: 'Year', es: 'Año', num: true },
      { key: 'targetDetail', en: 'Target', es: 'Objetivo' },
      { key: 'level', en: 'Level', es: 'Nivel', cell: (r) => (r.level === 'logical' ? L('logical', 'lógico') : L('physical', 'físico')) },
      { key: 'logicalQubits', en: 'Logical qubits', es: 'Qubits lógicos', num: true, cell: (r) => nf(r.logicalQubits as Cell) },
      { key: 'physicalQubits', en: 'Physical qubits', es: 'Qubits físicos', num: true, cell: (r) => (r.approx ? String(r.approx) : '—') },
      { key: 'toffoli', en: 'Toffoli', es: 'Toffoli', num: true, cell: (r) => (typeof r.toffoli === 'number' ? sci(r.toffoli) : '—') },
      { key: 'runtimeHours', en: 'Run time', es: 'Tiempo', cell: (r) => (r.runtime ? runtimeIn(String(r.runtime), lang()) : '—') },
      { key: 'error', en: 'Physical error', es: 'Error físico', cell: (r) => { const e = asm(r, 'physicalError'); return typeof e === 'number' ? sci(e) : e == null ? '—' : lang() === 'es' ? String(e).replace('10 % of the surface-code threshold', '10 % del umbral del código de superficie') : String(e); } },
      { key: 'code', en: 'Code · cycle', es: 'Código · ciclo', cell: (r) => [asm(r, 'code'), asm(r, 'cycle')].filter((x) => x != null).join(' · ') || '—' },
      { key: 'source', en: 'Source', es: 'Fuente', cell: (r) => sourceLink(r.source as string | null) },
      { key: 'status', en: 'Status', es: 'Estado', cell: (r) => statusTag(r) },
      { key: 'id', en: '', es: '', cell: (r) => report('estimates', r.id) },
    ], 'target');
    table($('pqc-table') as HTMLTableElement, $('pqc-tools'), 'pqc', pqc, [
      { key: 'scheme', en: 'Scheme', es: 'Esquema', cell: (r) => `${r.scheme} (${r.basedOn})` },
      { key: 'use', en: 'Use', es: 'Uso', cell: (r) => (r.use === 'kem' ? L('key exchange', 'intercambio de claves') : L('signature', 'firma')) },
      { key: 'family', en: 'Family', es: 'Familia' },
      { key: 'document', en: 'Document', es: 'Documento' },
      { key: 'year', en: 'Year', es: 'Año', num: true },
      { key: 'source', en: 'Source', es: 'Fuente', cell: (r) => sourceLink(r.source as string | null) },
      { key: 'status', en: 'Status', es: 'Estado', cell: (r) => statusTag(r) },
      { key: 'id', en: '', es: '', cell: (r) => report('pqc', r.id) },
    ], 'use');
    roadChart(hw, rsa);
    onLangChange(() => roadChart(hw, rsa));
    void drawCandidates();
    onLangChange(() => void drawCandidates());
  } catch (err) {
    console.error(err);
    document.getElementById('road-chart')!.textContent = L('Could not load the datasets.', 'No se pudieron cargar los datasets.');
  }
}
void main();
