/**
 * Hero: an interactive (simulated) 5-qubit processor inside a stylised dilution refrigerator.
 * The HUD applies gates immediately; the register is simulated with the same density-matrix
 * engine as the paper's figures, and the circuit can be sent to Figure 2 ("open in the lab").
 */
import { GATE_SYMBOL, isControlled, type GateName } from '../sim/gates';
import { runNoisy, mulberry32, sample, type Circuit, type Op } from '../sim/circuit';
import { encodeCircuit } from '../sim/qasm';
import { fmt, lang, onLangChange, t } from '../i18n';
import type { QubitVisual, SceneApi } from './scene';
import { PARTS } from './parts';
import { mountTour } from './tour';

const N_QUBITS = 5; // must match scene.ts

const STAGE_TEXT: Record<string, { temp: string; en: string; es: string }> = {
  rt: { temp: '≈ 300 K', en: 'Top plate · room temperature', es: 'Placa superior · temperatura ambiente' },
  pt1: { temp: '≈ 50 K', en: 'First pulse-tube stage', es: 'Primera etapa del tubo de pulsos' },
  pt2: { temp: '≈ 4 K', en: 'Second pulse-tube stage', es: 'Segunda etapa del tubo de pulsos' },
  still: { temp: '≈ 1 K', en: 'Still', es: 'Destilador (still)' },
  cp: { temp: '≈ 100 mK', en: 'Cold plate', es: 'Placa fría (cold plate)' },
  mxc: { temp: '≈ 10 mK', en: 'Mixing chamber · qubits below', es: 'Cámara de mezcla · qubits debajo' },
};

const HERO_GATES: GateName[] = ['H', 'X', 'Y', 'Z', 'S', 'T', 'CX', 'CZ'];
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const GAUGE_TEMPS = ['300 K', '300 K', '50 K', '4 K', '1 K', '100 mK', '10 mK', '10 mK'];

/**
 * Scroll → camera. Each chapter's centre is a keyframe; between two centres the
 * progress is fractional, so the camera glides continuously through the stages.
 */
function mountDescent(scene: SceneApi | null): void {
  const chapters = [...document.querySelectorAll<HTMLElement>('.chapter')];
  const items = [...document.querySelectorAll<HTMLLIElement>('#gauge-list li')];
  const fill = $('gauge-fill'), temp = $('gauge-temp');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // the depth gauge doubles as stage navigation
  document.querySelectorAll<HTMLButtonElement>('#gauge-list [data-go]').forEach((b) =>
    b.addEventListener('click', () => document.getElementById(b.dataset.go!)?.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' })));
  let ticking = false;
  const update = () => {
    ticking = false;
    const mid = window.scrollY + window.innerHeight / 2;
    const centres = chapters.map((c) => c.offsetTop + c.offsetHeight / 2);
    const keys = chapters.map((c) => Number(c.dataset.k));
    let f = keys[0];
    if (mid >= centres[centres.length - 1]) f = keys[keys.length - 1];
    else
      for (let i = 0; i < centres.length - 1; i++)
        if (mid >= centres[i] && mid < centres[i + 1]) {
          f = keys[i] + ((mid - centres[i]) / (centres[i + 1] - centres[i])) * (keys[i + 1] - keys[i]);
          break;
        }
    scene?.setProgress(f);
    const k = Math.round(f);
    temp.textContent = k >= 7 ? 'QPU' : GAUGE_TEMPS[k];
    fill.style.transform = `scaleY(${Math.min(1, Math.max(0, (f - 1) / 6))})`;
    items.forEach((li) => li.classList.toggle('on', Number(li.dataset.k) <= k));
    // each card fades and slides with its distance to the centre of the screen (no timed animation,
    // so fast scrolling never leaves a card half-blurred)
    const vh = window.innerHeight;
    // reading band: the part of the screen not covered by the top bar and the bottom edge
    const b0 = Math.min(90, vh * 0.12), b1 = vh * 0.94;
    chapters.forEach((c) => {
      const card = c.querySelector<HTMLElement>('.card');
      if (!card) return;
      // measure the card without its own slide offset, so the fade never feeds back into itself
      const r = card.getBoundingClientRect();
      const shiftNow = parseFloat(card.style.getPropertyValue('--shift')) || 0;
      const top = r.top - shiftNow, bot = r.bottom - shiftNow;
      // visibility = how much of the card is inside the reading band, relative to what could fit.
      // A card taller than the screen stays fully visible while it fills the band.
      const overlap = Math.max(0, Math.min(bot, b1) - Math.max(top, b0));
      const frac = overlap / Math.max(1, Math.min(bot - top, b1 - b0));
      const s = Math.max(0, Math.min(1, (frac - 0.15) / 0.6));
      const vis = reduced ? 1 : s * s * (3 - 2 * s); // smoothstep
      const dir = Math.sign((top + bot) / 2 - vh / 2);
      card.style.setProperty('--vis', vis.toFixed(3));
      card.style.setProperty('--shift', `${((1 - vis) * 28 * dir).toFixed(1)}px`);
      c.classList.toggle('in', vis > 0.6);
      // a faded card must not swallow clicks meant for the instrument behind it
      card.style.pointerEvents = vis < 0.25 ? 'none' : '';
    });
    document.body.classList.toggle('scrolled', window.scrollY > 40);
  };
  window.addEventListener('scroll', () => {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(update);
    }
  }, { passive: true });
  // centre-snapping only makes sense for cards that fit on screen; tall ones (Mosca, chip HUD) scroll freely
  const snapFit = () => chapters.forEach((c) => {
    const card = c.querySelector<HTMLElement>('.card');
    c.style.scrollSnapAlign = card && card.offsetHeight > window.innerHeight * 0.82 ? 'none' : '';
  });
  snapFit();
  window.addEventListener('resize', () => {
    snapFit();
    update();
  });
  update();
  // deep link from the paper's reading-depth rail: lab.html#ch-3 lands on that stage
  const m = /^#ch-(\d)$/.exec(location.hash);
  if (m) requestAnimationFrame(() => document.getElementById(`ch-${m[1]}`)?.scrollIntoView({ block: 'center', behavior: 'instant' }));
}

/**
 * Component inspector: click a glowing hotspot on the instrument, the camera flies to
 * it and a card explains what the part does. Scrolling, Esc or "back" returns to the descent.
 */
function mountInspector(scene: SceneApi): void {
  const panel = document.createElement('aside');
  panel.className = 'inspector';
  panel.hidden = true;
  panel.setAttribute('aria-live', 'polite');
  panel.innerHTML = `<p class="stage mono"><span class="stage-n">i</span><span class="insp-kicker"></span></p>
    <h3 class="insp-name"></h3><p class="insp-text"></p>
    <p class="insp-note mono"></p>
    <div class="insp-nav">
      <button type="button" class="pill mono insp-prev" aria-label="Previous component">←</button>
      <span class="insp-count mono" aria-live="polite"></span>
      <button type="button" class="pill mono insp-next" aria-label="Next component">→</button>
      <button type="button" class="pill mono insp-close"></button>
    </div>`;
  document.body.append(panel);
  const q = <T extends HTMLElement>(sel: string) => panel.querySelector(sel) as T;
  let current: string | null = null;
  let scrollAt = 0;
  // only components that have an explanation, from the top of the instrument to the bottom
  const order = scene.partOrder().filter((id) => PARTS[id]);

  const fill = () => {
    if (!current) return;
    const info = PARTS[current][lang()];
    q('.insp-kicker').textContent = t('inspectKicker');
    q('.insp-name').textContent = info.name;
    q('.insp-text').textContent = info.text;
    q('.insp-note').textContent = t('inspectNote');
    q('.insp-close').textContent = t('inspectBack');
    const i = order.indexOf(current);
    q('.insp-count').textContent = `${i + 1} / ${order.length}`;
    q('.insp-prev').setAttribute('aria-label', lang() === 'es' ? 'Componente anterior' : 'Previous component');
    q('.insp-next').setAttribute('aria-label', lang() === 'es' ? 'Componente siguiente' : 'Next component');
  };
  const open = (id: string) => {
    if (!PARTS[id]) return;
    current = id;
    scrollAt = window.scrollY;
    // reveal the instrument if the camera is far away (open() can now be called from the tour buttons)
    fill();
    panel.hidden = false;
    requestAnimationFrame(() => panel.classList.add('show'));
    scene.focusPart(id);
  };
  const close = () => {
    if (!current) return;
    current = null;
    panel.classList.remove('show');
    setTimeout(() => !current && (panel.hidden = true), 400);
    scene.focusPart(null);
  };
  scene.onPart(open);
  if (import.meta.env.DEV) Object.assign(window, { __qdayInspect: open }); // dev-only hook for testing
  q('.insp-close').addEventListener('click', close);
  const step = (d: number) => {
    if (!current) return;
    const i = order.indexOf(current);
    open(order[(i + d + order.length) % order.length]);
  };
  q('.insp-prev').addEventListener('click', () => step(-1));
  q('.insp-next').addEventListener('click', () => step(1));
  window.addEventListener('keydown', (e) => {
    if (!current || (e.target as HTMLElement)?.closest?.('input, textarea, select, canvas')) return;
    if (e.key === 'ArrowRight') step(1);
    if (e.key === 'ArrowLeft') step(-1);
  });
  window.addEventListener('keydown', (e) => e.key === 'Escape' && close());
  window.addEventListener('scroll', () => current && Math.abs(window.scrollY - scrollAt) > 120 && close(), { passive: true });
  onLangChange(fill);
}

export async function mountHero(): Promise<SceneApi | null> {
  const canvas = $<HTMLCanvasElement>('qpu');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  let scene: SceneApi | null = null;
  try {
    const { createScene } = await import('./scene');
    scene = createScene(canvas, reduced);
  } catch (err) {
    console.warn('WebGL unavailable, showing static hero', err);
    document.body.classList.add('no-webgl');
  }

  const circuit: Circuit = { n: N_QUBITS, ops: [] };
  let selected = 0;
  let p = 0;
  let lastMeasure: string | null = null;
  let seed = 1;

  /* ---------- HUD widgets ---------- */
  const rows = $('hud-qubits');
  const gateBar = $('hud-gates');
  const noiseIn = $<HTMLInputElement>('hud-noise');
  const noiseOut = $('hud-noise-out');
  const msg = $('hud-msg');
  const tip = $('hud-tip');

  const gateBtns = HERO_GATES.map((g) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pill mono';
    b.textContent = GATE_SYMBOL[g];
    b.addEventListener('click', () => applyGate(g));
    gateBar.append(b);
    return b;
  });

  function rowFor(q: number): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'qrow';
    b.dataset.q = String(q);
    b.addEventListener('click', () => select(q));
    return b;
  }
  const qRows = Array.from({ length: N_QUBITS }, (_, q) => rowFor(q));
  rows.append(...qRows);

  function select(q: number): void {
    selected = q;
    scene?.setSelected(q);
    render();
  }

  function applyGate(g: GateName): void {
    lastMeasure = null;
    if (isControlled(g)) {
      // control = selected qubit, target = next qubit clockwise
      const c = selected, tq = (selected + 1) % N_QUBITS;
      push({ g, t: tq, c, col: circuit.ops.length });
      scene?.pulse(c);
      scene?.pulse(tq);
    } else {
      push({ g, t: selected, col: circuit.ops.length });
      scene?.pulse(selected);
    }
  }
  function push(op: Op): void {
    if (circuit.ops.length >= 60) circuit.ops.shift(); // keep it light
    circuit.ops.forEach((o, i) => (o.col = i));
    op.col = circuit.ops.length;
    circuit.ops.push(op);
    render();
  }

  $('hud-reset').addEventListener('click', () => {
    circuit.ops = [];
    lastMeasure = null;
    render();
  });
  $('hud-measure').addEventListener('click', () => {
    const rho = runNoisy(circuit, { p, gamma: 0 });
    const counts = sample(rho.probabilities(), 1, mulberry32(seed++));
    const x = counts.findIndex((c) => c > 0);
    lastMeasure = x.toString(2).padStart(N_QUBITS, '0');
    // projective measurement: the register collapses to |x⟩
    circuit.ops = [];
    [...lastMeasure].forEach((bit, q) => bit === '1' && circuit.ops.push({ g: 'X', t: q, col: 0 }));
    for (let q = 0; q < N_QUBITS; q++) scene?.pulse(q);
    render();
  });
  $('hud-open').addEventListener('click', () => {
    location.href = `paper.html?fig=2#${encodeCircuit(circuit)}`;
  });
  noiseIn.addEventListener('input', () => {
    p = Number(noiseIn.value);
    scene?.setNoise(Math.min(1, p * 6));
    render();
  });

  /* ---------- tooltips from the 3D scene ---------- */
  let lastVis: QubitVisual[] = [];
  scene?.onHover((hit, x, y) => {
    if (!hit) {
      tip.hidden = true;
      return;
    }
    if (hit.kind === 'stage') {
      const s = STAGE_TEXT[hit.id];
      tip.innerHTML = `<span class="mono tip-k">${s.temp}<sup>*</sup></span><span>${s[lang()]}</span>`;
    } else if (hit.kind === 'part') {
      const info = PARTS[hit.id]?.[lang()];
      if (!info) return;
      tip.innerHTML = `<span class="mono tip-k">${t('inspectHint')}</span><span>${info.name}</span>`;
    } else {
      const v = lastVis[hit.q];
      tip.innerHTML = `<span class="mono tip-k">q${hit.q}</span><span class="mono">P(|1⟩) = ${fmt(v?.p1 ?? 0, 2)} · |r| = ${fmt(Math.hypot(...(v?.bloch ?? [0, 0, 1])), 2)}</span>`;
    }
    tip.hidden = false;
    // keep the tooltip inside the window (flip to the other side of the pointer near the edges)
    const w = tip.offsetWidth, hgt = tip.offsetHeight;
    const tx = x + 16 + w > window.innerWidth - 8 ? x - 16 - w : x + 16;
    const ty = y + 16 + hgt > window.innerHeight - 8 ? y - 16 - hgt : y + 16;
    tip.style.transform = `translate(${Math.max(8, tx)}px, ${Math.max(8, ty)}px)`;
  });
  scene?.onPick((q) => select(q));
  if (scene) mountInspector(scene);

  /* ---------- state → HUD + scene ---------- */
  function render(): void {
    const rho = runNoisy(circuit, { p, gamma: 0 });
    const probs = rho.probabilities();
    const vis: QubitVisual[] = Array.from({ length: N_QUBITS }, (_, q) => {
      const b = rho.bloch(q);
      return { p1: Math.min(1, Math.max(0, (1 - b[2]) / 2 + 0)), bloch: b.map((c) => (Math.abs(c) < 1e-12 ? 0 : c)) as [number, number, number] };
    });
    // Z–Z connected correlation  ⟨Z_a Z_b⟩ − ⟨Z_a⟩⟨Z_b⟩  from the diagonal of ρ
    const N = 1 << N_QUBITS;
    const z = (i: number, q: number) => ((i >> (N_QUBITS - 1 - q)) & 1 ? -1 : 1);
    const corr: number[][] = Array.from({ length: N_QUBITS }, () => new Array(N_QUBITS).fill(0));
    for (let a = 0; a < N_QUBITS; a++)
      for (let b = a + 1; b < N_QUBITS; b++) {
        let zz = 0;
        for (let i = 0; i < N; i++) zz += probs[i] * z(i, a) * z(i, b);
        corr[a][b] = Math.abs(zz - vis[a].bloch[2] * vis[b].bloch[2]);
      }
    lastVis = vis;
    scene?.setQubits(vis, corr);

    qRows.forEach((row, q) => {
      const v = vis[q];
      const len = Math.hypot(...v.bloch);
      row.setAttribute('aria-pressed', String(q === selected));
      row.setAttribute('aria-label', `q${q}: P(1) ${fmt(v.p1, 2)}, |r| ${fmt(len, 2)}`);
      row.innerHTML = `<span class="mono qk">q${q}</span><span class="qbar"><span style="width:${(v.p1 * 100).toFixed(1)}%"></span></span><span class="mono qv">${fmt(v.p1, 2)}</span><span class="mono qr" title="|r|">${fmt(len, 2)}</span>`;
    });
    gateBtns.forEach((b, i) => {
      const g = HERO_GATES[i];
      b.setAttribute('aria-label', isControlled(g) ? `${GATE_SYMBOL[g]} q${selected} → q${(selected + 1) % N_QUBITS}` : `${GATE_SYMBOL[g]} q${selected}`);
      b.title = b.getAttribute('aria-label')!;
    });
    noiseOut.textContent = fmt(p, 3);
    const depth = circuit.ops.length;
    msg.textContent = lastMeasure
      ? `${t('heroMeasured')} |${lastMeasure}⟩`
      : `${t('heroSelected')} q${selected} · ${depth} ${t('heroGates')} · ${t('heroPurity')} ${fmt(rho.purity(), 3)}`;
  }

  onLangChange(render);
  render();

  if (scene) {
    document.addEventListener('visibilitychange', () => scene!.setActive(!document.hidden));
    mountDescent(scene);
  } else mountDescent(null);
  mountTour();
  return scene;
}
