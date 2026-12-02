import './styles.css';
import './layout.css';
import './nav';
import { initI18n } from './i18n';
import { mountHero } from './hero/hero';
import { encodeCircuit } from './sim/qasm';
import { EXAMPLES } from './sim/examples';
import { mountMosca } from './moscaUi';

initI18n();
const moscaCalc = mountMosca();
void mountHero().then((scene) => moscaCalc.attach(scene));

// the "noise" chapter links straight to Figure 5 with the 3-qubit Grover circuit loaded
const grover = EXAMPLES.find((e) => e.id === 'grover3');
const link = document.getElementById('link-grover') as HTMLAnchorElement | null;
if (grover && link) link.href = `paper.html?fig=5#${encodeCircuit(grover.circuit)}`;

// Q-Day Watch strip: the live figure on the cover, computed from the open datasets
import('./watch/indicators')
  .then(async ({ loadIndicators, formatGap }) => {
    const ind = await loadIndicators();
    const el = document.getElementById('watch-strip');
    if (!el) return;
    const { lang, onLangChange } = await import('./i18n');
    const draw = () => {
      const es = lang() === 'es', loc = es ? 'es-ES' : 'en-GB';
      el.innerHTML = '';
      const span = (cls: string, label: string, value: string) => {
        const s = document.createElement('span');
        s.className = cls;
        s.append(`${label} `);
        const b = document.createElement('b');
        b.textContent = value;
        s.append(b);
        return s;
      };
      const k = document.createElement('span');
      k.className = 'ws-k';
      k.textContent = 'Q-DAY WATCH';
      el.append(
        k,
        span('', es ? 'qubits necesarios' : 'qubits needed', ind.needed.approx),
        span('', es ? 'mayor procesador' : 'largest processor', ind.largest.qubits.toLocaleString(loc)),
        span('ws-gap', es ? 'distancia' : 'gap', formatGap(ind.gap, loc)),
        document.createTextNode('→'),
      );
      el.setAttribute('aria-label', es ? 'Q-Day Watch: indicadores de cuánto falta para el Q-Day' : 'Q-Day Watch: indicators of how close Q-Day is');
      el.hidden = false;
    };
    onLangChange(draw);
    draw();
  })
  .catch((err) => console.warn('Q-Day Watch strip unavailable', err));
