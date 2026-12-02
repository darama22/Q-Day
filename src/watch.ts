import './styles.css';
import './layout.css';
import './paper-theme.css';
import './nav';
import { initI18n, lang, onLangChange } from './i18n';
import { h, svg } from './ui/svg';
import { formatGap, loadIndicators, type Indicators } from './watch/indicators';
import { runtimeIn } from './watch/synthesis';

/** Q-Day Watch page: indicators computed from the datasets + monthly bulletin. */
interface Item { tag: string; en: string; es: string; source: string | null }
interface Issue { id: string; number: number; date: string; title: { en: string; es: string }; lede: { en: string; es: string }; items: Item[] }

initI18n();
const L = (en: string, es: string) => (lang() === 'es' ? es : en);
const loc = () => (lang() === 'es' ? 'es-ES' : 'en-GB');
const sup = (n: number) => String(n).split('').map((d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)] ?? d).join('');

function srcLink(src: string | null): Node | null {
  if (!src) return null;
  const [kind, ...rest] = src.split(':');
  const id = rest.join(':');
  const href = kind === 'doi' ? `https://doi.org/${id}` : kind === 'arXiv' ? `https://arxiv.org/abs/${id}` : id;
  return h('a', { href, target: '_blank', rel: 'noopener' }, kind === 'url' ? new URL(id).hostname : src);
}

function indicators(ind: Indicators): void {
  const card = (k: string, big: string, sub: string, foot: Node[], cls = '') =>
    h('div', { class: `w-card ${cls}` }, h('p', { class: 'w-k mono' }, k), h('p', { class: 'w-big mono' }, big), h('p', { class: 'w-sub2' }, sub), h('p', { class: 'w-foot mono' }, ...foot));
  const prevRatio = ind.previous ? ind.previous.physicalQubits / ind.needed.physicalQubits : null;
  $('w-indicators').replaceChildren(
    card(L('Qubits needed for RSA-2048', 'Qubits para romper RSA-2048'), ind.needed.approx,
      L(`${ind.needed.authors} (${ind.needed.year}) · ${ind.needed.runtime ?? ''}${prevRatio ? ` · ${Math.round(prevRatio)}× fewer than the previous one (${ind.previous!.authors.split(',')[0]}, ${ind.previous!.year})` : ''}`,
        `${ind.needed.authors} (${ind.needed.year}) · ${runtimeIn(ind.needed.runtime ?? '', 'es')}${prevRatio ? ` · ${Math.round(prevRatio)}× menos que la anterior (${ind.previous!.authors.split(',')[0]}, ${ind.previous!.year})` : ''}`),
      [srcLink(ind.needed.source)!], 'amber'),
    card(L('Largest verified processor', 'Mayor procesador verificado'), ind.largest.qubits.toLocaleString(loc()),
      `${ind.largest.system} · ${ind.largest.org} (${ind.largest.year})`, [srcLink(ind.largest.source)!], 'cyan'),
    card(L('Gap', 'Distancia'), formatGap(ind.gap, loc()),
      L(`${ind.gapOrders.toFixed(1)} orders of magnitude still to go`, `${ind.gapOrders.toFixed(1).replace('.', ',')} órdenes de magnitud por recorrer`),
      [document.createTextNode(L('needed ÷ largest · indicative', 'necesarios ÷ mayor · orientativo'))], 'red'),
    card(L('Post-quantum standards in force', 'Estándares post-cuánticos en vigor'), String(ind.standards.length),
      ind.standards.map((s) => s.scheme).join(' · ') + L(' · + HQC selected (2025)', ' · + HQC seleccionado (2025)'),
      [h('a', { href: 'data.html#pqc' }, L('PQC tracker →', 'Seguimiento PQC →'))], 'green'),
  );
}

function gapChart(ind: Indicators): void {
  const W = 760, H = 170, m = { l: 40, r: 40 }, lo = 1, hi = 10;
  const sx = (q: number) => m.l + ((Math.log10(q) - lo) / (hi - lo)) * (W - m.l - m.r);
  const g = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': L('Gap between qubits available and qubits needed', 'Distancia entre qubits disponibles y necesarios') });
  const y = 88;
  g.append(svg('line', { x1: m.l, x2: W - m.r, y1: y, y2: y, class: 'axis' }));
  for (let e = lo; e <= hi; e++) {
    g.append(svg('line', { x1: sx(10 ** e), x2: sx(10 ** e), y1: y - 5, y2: y + 5, class: 'axis' }));
    g.append(svg('text', { x: sx(10 ** e), y: y + 24, class: 'tick', 'text-anchor': 'middle' }, `10${sup(e)}`));
  }
  // gap bracket
  const x0 = sx(ind.largest.qubits), x1 = sx(ind.needed.physicalQubits);
  g.append(svg('rect', { x: x0, y: y - 16, width: x1 - x0, height: 32, class: 'w-gapbar' }));
  g.append(svg('text', { x: (x0 + x1) / 2, y: y - 26, class: 'legend', 'text-anchor': 'middle' }, `${L('gap', 'distancia')} ${formatGap(ind.gap, loc())}`));
  // estimates
  for (const e of ind.estimates) {
    const latest = e.id === ind.needed.id;
    g.append(svg('circle', { cx: sx(e.physicalQubits), cy: y, r: latest ? 7 : 4.5, class: 'dot s2', opacity: latest ? 1 : 0.5 }));
    g.append(svg('text', { x: sx(e.physicalQubits), y: y + 46, class: 'tick', 'text-anchor': 'middle' }, `${e.authors.split(',')[0]} ${e.year}`));
  }
  g.append(svg('circle', { cx: x0, cy: y, r: 7, class: 'dot s1' }));
  g.append(svg('text', { x: x0, y: y + 46, class: 'tick', 'text-anchor': 'middle' }, `${ind.largest.system.split(' ')[0]} ${ind.largest.year}`));
  $('w-gap-chart').replaceChildren(g);
}

function bulletin(issues: Issue[]): void {
  const TAG: Record<string, [string, string]> = {
    estimate: ['Estimate', 'Estimación'], hardware: ['Hardware', 'Hardware'], 'error-correction': ['Error correction', 'Corrección de errores'],
    standards: ['Standards', 'Estándares'], reading: ['What it means', 'Qué significa'],
  };
  $('w-issues').replaceChildren(...[...issues].sort((a, b) => b.date.localeCompare(a.date)).map((is) => h('article', { class: 'w-issue', id: `issue-${is.id}` },
    h('p', { class: 'stage mono' }, h('span', { class: 'stage-n' }, `#${is.number}`), new Date(is.date).toLocaleDateString(loc(), { month: 'long', year: 'numeric' })),
    h('h3', {}, is.title[lang()]),
    h('p', { class: 'w-lede' }, is.lede[lang()]),
    h('ol', { class: 'w-items' }, ...is.items.map((it) => {
      const s = srcLink(it.source);
      return h('li', { class: it.tag === 'reading' ? 'reading' : '' },
        h('span', { class: 'w-tag mono' }, TAG[it.tag] ? L(...TAG[it.tag]) : it.tag),
        h('span', {}, it[lang()], ...(s ? [' ', h('span', { class: 'w-src mono' }, '[', s, ']')] : [])));
    })),
  )));
}

const $ = (id: string) => document.getElementById(id)!;

async function main(): Promise<void> {
  try {
    const [ind, watch] = await Promise.all([loadIndicators(), fetch('./data/watch.json', { cache: 'no-cache' }).then((r) => r.json() as Promise<{ issues: Issue[] }>)]);
    const draw = () => {
      $('w-meta').replaceChildren(
        h('span', {}, L('Computed from', 'Calculado a partir de'), ' ', h('a', { href: 'data.html' }, L('the open datasets', 'los datasets abiertos'))),
        h('span', {}, `${L('Latest issue', 'Último número')} #${watch.issues.length}`),
      );
      indicators(ind);
      gapChart(ind);
      bulletin(watch.issues);
    };
    onLangChange(draw);
    draw();
  } catch (err) {
    console.error(err);
    $('w-indicators').textContent = L('The indicators could not be loaded.', 'No se pudieron cargar los indicadores.');
  }
}
void main();
