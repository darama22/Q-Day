import 'katex/dist/katex.min.css';
import './styles.css';
import './layout.css';
import './nav';
import katex from 'katex';
import { initI18n } from './i18n';
import { mountSimulator } from './ui/simulator';
import { mountMemoryFigure } from './figures/memory';
import { mountGapFigure, mountGroverFigure } from './figures/qday';
import { mountPaperHero, mountDepthRail } from './paperHero';

function renderMath(): void {
  document.querySelectorAll<HTMLElement>('.tex[data-tex]').forEach((el) => {
    katex.render(el.dataset.tex!, el, { displayMode: el.classList.contains('display'), throwOnError: false, output: 'htmlAndMathml' });
  });
}

/** Fade/blur-in of paper blocks as they enter the viewport. */
function mountReveal(): void {
  const targets = document.querySelectorAll<HTMLElement>(
    'article > section > h2, article > section > h3, article > section > p, article > section > ul, article > section > blockquote, article > section > figure, article > section > .tex, article > section > .table-wrap, article > section > ol, .toc',
  );
  const io = new IntersectionObserver(
    (entries) => entries.forEach((e) => e.isIntersecting && (e.target.classList.add('in'), io.unobserve(e.target))),
    { rootMargin: '0px 0px -8% 0px' },
  );
  targets.forEach((el) => {
    el.classList.add('reveal');
    io.observe(el);
  });
}

/** Bottom dock + reading-progress hairline. */
function mountDock(): void {
  const dock = document.querySelector<HTMLElement>('.dock');
  const progress = document.createElement('div');
  progress.className = 'progress';
  progress.setAttribute('aria-hidden', 'true');
  document.body.append(progress);
  if (!dock) return;
  const links = [...dock.querySelectorAll<HTMLAnchorElement>('a[data-dock]')];
  const sections = links.map((a) => document.getElementById(a.dataset.dock!)).filter(Boolean) as HTMLElement[];
  let ticking = false;
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      const y = window.scrollY, vh = window.innerHeight;
      dock.classList.toggle('show', y > 300);
      const max = document.documentElement.scrollHeight - vh;
      progress.style.transform = `scaleX(${max > 0 ? Math.min(1, y / max) : 0})`;
      let current: HTMLElement | undefined;
      for (const s of sections) if (s.getBoundingClientRect().top < vh * 0.4) current = s;
      links.forEach((a) => a.classList.toggle('active', a.dataset.dock === current?.id));
    });
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}

initI18n();
renderMath();
mountSimulator();
mountMemoryFigure();
void mountGapFigure();
mountGroverFigure();
mountReveal();
mountDock();
mountDepthRail();
void mountPaperHero();

// deep links from the home page: paper.html?fig=5#<circuit>
const fig = new URLSearchParams(location.search).get('fig');
if (fig && /^[1-7]$/.test(fig)) {
  const el = document.getElementById(`fig${fig}`);
  el?.classList.add('in');
  requestAnimationFrame(() => el?.scrollIntoView({ block: 'start' }));
}
