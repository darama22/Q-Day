import './styles.css';
import './layout.css';
import './paper-theme.css';
import './nav';
import { initI18n, lang, onLangChange } from './i18n';
import { h } from './ui/svg';

/**
 * Literature page: reads public/data/papers.json (written daily by scripts/fetch_arxiv.py).
 * If the file cannot be loaded, the last successfully loaded copy is shown from localStorage.
 */
interface Paper {
  id: string; title: string; authors: string[]; published: string; primary: string;
  categories: string[]; summary: string; url: string; topics: string[];
}
interface PaperOfTheWeek {
  id: string; title: string; authors: string[]; year: number; url: string;
  notesStatus: 'ai-draft' | 'author'; notes: { en: string[]; es: string[] };
}
interface Feed { fetched: string; count: number; paperOfTheWeek: PaperOfTheWeek | null; papers: Paper[] }

const CACHE = 'qday-papers-v1';
const L = (en: string, es: string) => (lang() === 'es' ? es : en);
const TOPIC_LABEL: Record<string, [string, string]> = {
  all: ['All', 'Todos'],
  cryptography: ['Cryptography', 'Criptografía'],
  qkd: ['QKD', 'QKD'],
  'error-correction': ['Error correction', 'Corrección de errores'],
  hardware: ['Hardware', 'Hardware'],
  algorithms: ['Algorithms', 'Algoritmos'],
};

async function loadFeed(): Promise<{ feed: Feed; cached: boolean } | null> {
  try {
    const res = await fetch('./data/papers.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const feed = (await res.json()) as Feed;
    try {
      localStorage.setItem(CACHE, JSON.stringify(feed));
    } catch {
      /* storage full or disabled: fine */
    }
    return { feed, cached: false };
  } catch (err) {
    console.warn('papers.json unavailable, trying the saved copy', err);
    try {
      const saved = localStorage.getItem(CACHE);
      if (saved) return { feed: JSON.parse(saved) as Feed, cached: true };
    } catch {
      /* ignore */
    }
    return null;
  }
}

function authorsLine(a: string[]): string {
  return a.length > 4 ? `${a.slice(0, 4).join(', ')} ${L('et al.', 'et al.')}` : a.join(', ');
}

async function main(): Promise<void> {
  initI18n();
  const res = await loadFeed();
  const list = document.getElementById('lit-list')!;
  const notice = document.getElementById('lit-notice')!;
  if (!res) {
    notice.hidden = false;
    notice.textContent = L('The literature feed could not be loaded.', 'No se pudo cargar la lista de papers.');
    return;
  }
  const { feed, cached } = res;
  let topic = 'all', cat = 'all', query = '';

  const metaEl = document.getElementById('lit-meta')!;
  const potwWrap = document.getElementById('potw-wrap')!;
  const potwEl = document.getElementById('potw')!;
  const topicsEl = document.getElementById('lit-topics')!;
  const catsEl = document.getElementById('lit-cats')!;
  const search = document.getElementById('lit-q') as HTMLInputElement;

  const chipRow = (el: HTMLElement, values: string[], current: () => string, set: (v: string) => void, label: (v: string) => string) => {
    el.replaceChildren(...values.map((v) => {
      const b = h('button', { type: 'button', class: 'pill mono', 'aria-pressed': String(v === current()) }, label(v));
      b.addEventListener('click', () => {
        set(v);
        render();
      });
      return b;
    }));
  };

  function render(): void {
    metaEl.replaceChildren(
      h('span', {}, h('b', {}, String(feed.papers.length)), ` ${L('papers', 'papers')}`),
      h('span', {}, `${L('Fetched', 'Obtenido')} `, h('b', {}, feed.fetched.replace('T', ' ').replace('Z', ' UTC'))),
      h('span', {}, 'quant-ph · cs.CR'),
    );
    if (cached) {
      notice.hidden = false;
      notice.textContent = L('Showing the last saved copy: the latest list could not be loaded.', 'Mostrando la última copia guardada: no se pudo cargar la lista más reciente.');
    }

    // paper of the week
    const p = feed.paperOfTheWeek;
    potwWrap.hidden = !p;
    if (p) {
      const draft = p.notesStatus === 'ai-draft';
      potwEl.replaceChildren(
        h('p', { class: 'stage mono' }, h('span', { class: 'stage-n' }, '★'), L('Paper of the week', 'Paper de la semana')),
        h('h2', {}, h('a', { href: p.url, target: '_blank', rel: 'noopener' }, p.title)),
        h('p', { class: 'potw-by mono' }, `${authorsLine(p.authors)} · ${p.year} · arXiv:${p.id}`),
        ...(draft ? [h('p', { class: 'ai-badge mono' }, L('AI-generated draft notes · pending review by the author', 'Notas en borrador generadas con IA · pendientes de revisión del autor'))] : []),
        ...p.notes[lang()].map((n) => h('p', { class: 'potw-note' }, n)),
        h('a', { class: 'pill mono accent', href: p.url, target: '_blank', rel: 'noopener' }, `${L('Read on arXiv', 'Leer en arXiv')} →`),
      );
    }

    // filters
    const topics = ['all', ...Object.keys(TOPIC_LABEL).filter((k) => k !== 'all' && feed.papers.some((x) => x.topics.includes(k)))];
    chipRow(topicsEl, topics, () => topic, (v) => (topic = v), (v) => (TOPIC_LABEL[v] ? L(...TOPIC_LABEL[v]) : v));
    chipRow(catsEl, ['all', 'quant-ph', 'cs.CR'], () => cat, (v) => (cat = v), (v) => (v === 'all' ? L('All categories', 'Todas las categorías') : v));

    // list
    const q = query.trim().toLowerCase();
    const shown = feed.papers.filter((x) =>
      (topic === 'all' || x.topics.includes(topic)) &&
      (cat === 'all' || x.categories.includes(cat)) &&
      (!q || `${x.title} ${x.authors.join(' ')} ${x.summary}`.toLowerCase().includes(q)));
    list.replaceChildren(...shown.map((x) => h('li', { class: 'paper-item' },
      h('p', { class: 'paper-meta mono' },
        h('span', {}, x.published), h('span', { class: 'cat' }, x.primary),
        ...x.topics.map((tp) => h('span', { class: 'topic' }, TOPIC_LABEL[tp] ? L(...TOPIC_LABEL[tp]) : tp))),
      h('h3', {}, h('a', { href: x.url, target: '_blank', rel: 'noopener' }, x.title)),
      h('p', { class: 'paper-authors' }, authorsLine(x.authors)),
      h('details', {}, h('summary', { class: 'mono' }, L('Abstract', 'Resumen')), h('p', {}, x.summary)),
    )));
    if (!shown.length) list.replaceChildren(h('li', { class: 'empty' }, L('No papers match these filters.', 'Ningún paper coincide con estos filtros.')));
  }

  search.addEventListener('input', () => {
    query = search.value;
    render();
  });
  onLangChange(render);
  render();
}
void main();
