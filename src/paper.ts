import 'katex/dist/katex.min.css';
import './styles.css';
import './layout.css';
import './paper-theme.css';
import './nav';
import katex from 'katex';
import { initI18n } from './i18n';
import { mountSimulator } from './ui/simulator';
import { mountMemoryFigure } from './figures/memory';
import { mountGapFigure, mountGroverFigure } from './figures/qday';

function renderMath(): void {
  document.querySelectorAll<HTMLElement>('.tex[data-tex]').forEach((el) => {
    katex.render(el.dataset.tex!, el, { displayMode: el.classList.contains('display'), throwOnError: false, output: 'htmlAndMathml' });
  });
}

initI18n();
renderMath();
mountSimulator();
mountMemoryFigure();
void mountGapFigure();
mountGroverFigure();

// deep links from the home page: paper.html?fig=5#<circuit>
const fig = new URLSearchParams(location.search).get('fig');
if (fig && /^[1-7]$/.test(fig)) {
  const el = document.getElementById(`fig${fig}`);
  el?.classList.add('in');
  requestAnimationFrame(() => el?.scrollIntoView({ block: 'start' }));
}
