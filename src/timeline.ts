import './styles.css';
import './layout.css';
import './paper-theme.css';
import './nav';
import { initI18n, lang, onLangChange } from './i18n';
import { h, svg } from './ui/svg';

/** Timeline of key researchers and milestones, read from public/data/researchers.json. */
interface Milestone {
  id: string; year: number; people: string[]; search: string[]; topics: string[];
  title: { en: string; es: string }; why: { en: string; es: string };
  ref: string; source: string | null; status: 'verified' | 'pending-verification';
}
interface Dataset { notes: string; updated: string; milestones: Milestone[] }

const L = (en: string, es: string) => (lang() === 'es' ? es : en);
const TOPICS: Record<string, [string, string, string]> = {
  algorithms: ['Algorithms', 'Algoritmos', 'var(--cyan)'],
  hardware: ['Hardware', 'Hardware', 'var(--amber)'],
  'error-correction': ['Error correction', 'Corrección de errores', '#7ee0a1'],
  cryptography: ['Cryptography & communication', 'Criptografía y comunicación', '#c9a7ff'],
};

function sourceLink(src: string | null): Node | null {
  if (!src) return null;
  const m = /^(doi|arXiv|url):(.+)$/.exec(src);
  if (!m) return null;
  const href = m[1] === 'doi' ? `https://doi.org/${m[2]}` : m[1] === 'arXiv' ? `https://arxiv.org/abs/${m[2]}` : m[2];
  const label = m[1] === 'url' ? new URL(m[2]).hostname.replace(/^www\./, '') : src;
  return h('a', { href, target: '_blank', rel: 'noopener' }, label);
}
const arxivAuthor = (q: string) => `https://arxiv.org/search/?query=${encodeURIComponent(q)}&searchtype=author`;

async function main(): Promise<void> {
  initI18n();
  const res = await fetch('./data/researchers.json', { cache: 'no-cache' });
  const data = (await res.json()) as Dataset;
  const items = [...data.milestones].sort((a, b) => a.year - b.year);
  let filter = 'all';

  const list = document.getElementById('tl-list')!;
  const filters = document.getElementById('tl-filters')!;
  const overview = document.getElementById('tl-overview')!;

  function drawOverview(): void {
    const W = 1000, H = 86, x0 = 1980, x1 = 2027, pad = 24;
    const sx = (y: number) => pad + ((y - x0) / (x1 - x0)) * (W - 2 * pad);
    const g = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'tl-strip', role: 'img', 'aria-label': L('Milestones from 1980 to 2026', 'Hitos de 1980 a 2026') });
    g.append(svg('line', { x1: pad, x2: W - pad, y1: 44, y2: 44, class: 'tl-axis' }));
    for (let y = 1980; y <= 2025; y += 5) {
      g.append(svg('line', { x1: sx(y), x2: sx(y), y1: 40, y2: 48, class: 'tl-axis' }));
      g.append(svg('text', { x: sx(y), y: 72, class: 'tl-tick', 'text-anchor': 'middle' }, String(y)));
    }
    const stack: Record<number, number> = {};
    for (const m of items) {
      const k = (stack[m.year] = (stack[m.year] ?? 0) + 1);
      const col = TOPICS[m.topics[0]]?.[2] ?? 'var(--fg)';
      const dim = filter !== 'all' && !m.topics.includes(filter);
      const a = svg('a', { href: `#tl-${m.id}`, class: 'tl-dot' + (dim ? ' dim' : '') });
      const dot = svg('circle', { cx: sx(m.year), cy: 44 - (k - 1) * 11 - 0, r: 5, fill: col });
      dot.append(svg('title', {}, `${m.year} · ${m.title[lang()]}`));
      a.append(dot);
      g.append(a);
    }
    overview.replaceChildren(g);
  }

  function draw(): void {
    filters.replaceChildren(...['all', ...Object.keys(TOPICS)].map((t) => {
      const b = h('button', { type: 'button', class: 'pill mono', 'aria-pressed': String(t === filter) },
        ...(t === 'all' ? [] : [h('span', { class: 'tl-sw', style: `background:${TOPICS[t][2]}` })]),
        t === 'all' ? L('All', 'Todos') : L(TOPICS[t][0], TOPICS[t][1]));
      b.addEventListener('click', () => {
        filter = t;
        draw();
      });
      return b;
    }));
    const shown = items.filter((m) => filter === 'all' || m.topics.includes(filter));
    let lastDecade = 0;
    list.replaceChildren(...shown.flatMap((m) => {
      const decade = Math.floor(m.year / 10) * 10;
      const head = decade !== lastDecade ? [h('li', { class: 'tl-decade mono' }, `${decade}s`)] : [];
      lastDecade = decade;
      const link = sourceLink(m.source);
      const card = h('li', { class: 'tl-item', id: `tl-${m.id}` },
        h('div', { class: 'tl-year mono' }, String(m.year)),
        h('div', { class: 'tl-body' },
          h('p', { class: 'tl-tags mono' }, ...m.topics.map((t) => h('span', { style: `color:${TOPICS[t]?.[2]}` }, L(TOPICS[t][0], TOPICS[t][1])))),
          h('h3', {}, m.title[lang()]),
          h('p', { class: 'tl-people' }, m.people.join(', ')),
          h('p', { class: 'tl-why' }, m.why[lang()]),
          h('p', { class: 'tl-ref mono' },
            m.ref, ...(link ? [' · ', link] : []), ' · ',
            h('span', { class: `tag ${m.status === 'verified' ? 'verified' : 'pending'}` }, m.status === 'verified' ? L('verified', 'verificado') : L('pending verification', 'pendiente de verificar'))),
          ...(m.search.length ? [h('p', { class: 'tl-arxiv mono' }, L('On arXiv: ', 'En arXiv: '), ...m.search.flatMap((s, i) => [...(i ? [' · '] : []), h('a', { href: arxivAuthor(s), target: '_blank', rel: 'noopener' }, s)]))] : []),
        ));
      return [...head, card];
    }));
    document.getElementById('tl-note')!.textContent = L(
      `“Verified” means the citation was checked on ${data.updated}; pending items are given from the literature but could not be confirmed that day. No biographical data is included.`,
      `«Verificado» significa que la cita se comprobó el ${data.updated}; los elementos pendientes se dan según la literatura pero no se pudieron confirmar ese día. No se incluyen datos biográficos.`,
    );
    drawOverview();
    // reveal cards as they enter the viewport
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && (e.target.classList.add('in'), io.unobserve(e.target))), { rootMargin: '0px 0px -6% 0px' });
    list.querySelectorAll('.tl-item').forEach((el) => io.observe(el));
  }

  onLangChange(draw);
  draw();
}
void main();
