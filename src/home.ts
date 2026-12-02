/**
 * Home page: the research first. Q-Day Watch indicators and the dataset's key findings are
 * computed live from public/data (same tested functions as the paper); the 3D descent lives in lab.html.
 */
// old links to the 3D chapters (index.html#ch-2, #top) now live in the lab
if (/^#(ch-\d|top)$/.test(location.hash)) location.replace(`lab.html${location.hash}`);

import './styles.css';
import './layout.css';
import './paper-theme.css';
import './nav';
import { initI18n, lang, onLangChange } from './i18n';
import { computeIndicators, formatGap, type HwRow, type PqcRow, type RsaRow } from './watch/indicators';
import { synthesize, times, type EstimateRow } from './watch/synthesis';

initI18n();

const get = async <T>(f: string) => (await (await fetch(`./data/${f}`, { cache: 'no-cache' })).json()) as { rows: T[] };

Promise.all([get<HwRow>('hardware.json'), get<RsaRow>('estimates.json'), get<PqcRow>('pqc.json')])
  .then(([hw, est, pqc]) => {
    const ind = computeIndicators(hw.rows, est.rows, pqc.rows);
    const s = synthesize(est.rows as unknown as EstimateRow[]);
    const draw = () => {
      const es = lang() === 'es', loc = es ? 'es-ES' : 'en-GB';
      const v: Record<string, string> = {
        needed: ind.needed.approx,
        neededWho: `${ind.needed.authors.split(',')[0]} (${ind.needed.year}) · ${es ? 'error físico 0,1 %, código de superficie' : '0.1 % physical error, surface code'}`,
        largest: ind.largest.qubits.toLocaleString(loc),
        largestWho: `${ind.largest.system} · ${ind.largest.org} (${ind.largest.year})`,
        gap: formatGap(ind.gap, loc),
        dsRows: String(s.rows), dsPapers: String(s.papers),
        dropFactor: times(s.drop.factor, loc), dropYears: String(s.drop.years),
        eccFactor: s.eccVsRsa ? times(s.eccVsRsa.factor, loc) : '—',
        errFactor: s.errorEffect ? times(s.errorEffect.factor, loc) : '—',
      };
      document.querySelectorAll<HTMLElement>('[data-f]').forEach((el) => {
        const x = v[el.dataset.f!];
        if (x !== undefined) el.textContent = x;
      });
    };
    onLangChange(draw);
    draw();
  })
  .catch((err) => console.warn('home: datasets unavailable', err));
