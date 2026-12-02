/**
 * Interactive Mosca calculator for the 50 K chapter of the descent.
 * Draws a timeline of vulnerable traffic and its required secrecy against an
 * assumed Q-Day, and turns the whole scene red when x + y > z.
 */
import { mosca } from './mosca';
import { fmt, onLangChange, t } from './i18n';
import { svg } from './ui/svg';
import type { SceneApi } from './hero/scene';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export function mountMosca(): { attach(scene: SceneApi | null): void } {
  const root = document.getElementById('mosca');
  if (!root) return { attach() {} };
  const xs = $<HTMLInputElement>('mosca-x'), ys = $<HTMLInputElement>('mosca-y'), zs = $<HTMLInputElement>('mosca-z');
  const chart = $('mosca-chart'), badge = $('mosca-badge'), text = $('mosca-text'), op = $('mosca-op');
  const year0 = new Date().getFullYear();
  let scene: SceneApi | null = null;
  let inView = false;
  let lastRisk = 0;

  const yrs = (v: number) => `${v} ${t('moscaYr')}`;

  function draw(): void {
    const x = Number(xs.value), y = Number(ys.value), z = Number(zs.value);
    const r = mosca({ x, y, z });
    $('mosca-x-out').textContent = yrs(x);
    $('mosca-y-out').textContent = yrs(y);
    $('mosca-z-out').textContent = `${yrs(z)} · ${year0 + z}`;
    op.textContent = r.atRisk ? '>' : '≤';
    root!.classList.toggle('late', r.atRisk);

    // ---- timeline ----
    const W = 460, H = 128, L = 8, R = 8;
    const T = Math.max(10, x + y, z) + 2;
    const sx = (v: number) => L + (v / T) * (W - L - R);
    const g = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'mosca-svg', role: 'img', 'aria-label': `x=${x}, y=${y}, z=${z}` });
    const step = T > 40 ? 10 : 5;
    for (let v = 0; v <= T; v += step) {
      g.append(svg('line', { x1: sx(v), x2: sx(v), y1: 14, y2: H - 22, class: 'm-grid' }));
      g.append(svg('text', { x: sx(v), y: H - 8, class: 'm-tick', 'text-anchor': 'middle' }, v === 0 ? `${year0}` : `+${v}`));
    }
    // row 1: traffic still protected by RSA/ECC until migration ends
    g.append(svg('text', { x: L, y: 22, class: 'm-label' }, t('moscaTraffic')));
    g.append(svg('rect', { x: sx(0), y: 28, width: Math.max(1, sx(y) - sx(0)), height: 14, rx: 2, class: 'm-traffic' }));
    if (r.exposedYears > 0)
      g.append(svg('rect', { x: sx(r.exposedStart), y: 28, width: sx(r.exposedEnd) - sx(r.exposedStart), height: 14, rx: 2, class: 'm-exposed' }));
    // row 2: until when that traffic must stay secret (t + x for t in [0, y])
    g.append(svg('text', { x: L, y: 64, class: 'm-label' }, t('moscaShelf')));
    g.append(svg('rect', { x: sx(0), y: 70, width: Math.max(1, sx(x) - sx(0)), height: 14, rx: 2, class: 'm-shelf-solid' }));
    g.append(svg('rect', { x: sx(x), y: 70, width: Math.max(1, sx(x + y) - sx(x)), height: 14, rx: 2, class: 'm-shelf' }));
    if (x + y > z) g.append(svg('rect', { x: sx(Math.max(z, 0)), y: 70, width: sx(x + y) - sx(Math.max(z, 0)), height: 14, rx: 2, class: 'm-exposed' }));
    // Q-Day marker
    g.append(svg('line', { x1: sx(z), x2: sx(z), y1: 8, y2: H - 22, class: 'm-qday' }));
    const anchor = sx(z) > W - 90 ? 'end' : 'start';
    g.append(svg('text', { x: sx(z) + (anchor === 'end' ? -5 : 5), y: 12, class: 'm-qday-label', 'text-anchor': anchor }, `${t('moscaQday')} · ${year0 + z}`));
    chart.replaceChildren(g);

    // ---- verdict ----
    if (r.atRisk) {
      badge.textContent = `${t('moscaLate')} ${fmt(-r.margin, 0)} ${t('moscaYr')}`;
      text.textContent = t('moscaExposed').replace('{a}', String(year0 + r.exposedStart)).replace('{b}', String(year0 + r.exposedEnd));
    } else {
      badge.textContent = `${t('moscaMargin')} +${fmt(r.margin, 0)} ${t('moscaYr')}`;
      text.textContent = t('moscaSafe');
    }
    lastRisk = r.atRisk ? Math.min(1, 0.45 + -r.margin / 12) : 0;
    applyAlert();
  }

  function applyAlert(): void {
    const level = inView ? lastRisk : 0;
    scene?.setAlert(level);
    document.body.classList.toggle('alert', level > 0);
  }

  for (const s of [xs, ys, zs]) s.addEventListener('input', draw);
  onLangChange(draw);
  new IntersectionObserver(([e]) => {
    inView = e.isIntersecting;
    applyAlert();
  }, { threshold: 0.35 }).observe(root);
  draw();

  return {
    attach(s) {
      scene = s;
      applyAlert();
    },
  };
}
