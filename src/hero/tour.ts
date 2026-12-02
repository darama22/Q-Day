// Guided tour of the descent: the page scrolls itself from stage to stage, pausing on each card
// long enough to read it. Any user input (wheel, touch, keys, clicks outside the control) stops it.
import { lang, onLangChange } from '../i18n';

const STOPS = ['ch-1', 'ch-2', 'ch-3', 'ch-4', 'ch-5', 'ch-6', 'ch-7'];

const TXT = {
  en: { start: 'Guided tour', pause: 'Pause', resume: 'Resume', stop: 'Stop', stage: 'Stage' },
  es: { start: 'Visita guiada', pause: 'Pausa', resume: 'Seguir', stop: 'Salir', stage: 'Etapa' },
};

export function mountTour(): void {
  const intro = document.querySelector('#top .intro-copy');
  if (!intro) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = document.documentElement;

  const startBtn = document.createElement('button');
  startBtn.type = 'button';
  startBtn.className = 'pill mono tour-start';
  intro.appendChild(startBtn);

  const bar = document.createElement('div');
  bar.className = 'tour-bar mono';
  bar.hidden = true;
  bar.setAttribute('role', 'region');
  bar.innerHTML = `<span class="tour-label" aria-live="polite"></span>
    <span class="tour-track"><span class="tour-fill"></span></span>
    <button type="button" class="pill mono tour-pause"></button>
    <button type="button" class="pill mono tour-stop"></button>`;
  document.body.appendChild(bar);
  const q = <T extends HTMLElement>(s: string) => bar.querySelector<T>(s)!;

  let running = false, paused = false, idx = 0;
  let raf = 0, timer = 0, dwellLeft = 0, dwellStart = 0;

  const label = () => {
    const L = TXT[lang()];
    startBtn.textContent = `▶ ${L.start}`;
    q('.tour-pause').textContent = paused ? `▶ ${L.resume}` : `❚❚ ${L.pause}`;
    q('.tour-stop').textContent = `✕ ${L.stop}`;
    q('.tour-label').textContent = `${L.stage} ${idx + 1} / ${STOPS.length}`;
    bar.setAttribute('aria-label', L.start);
  };

  // reading time: ~ 6 s plus the card's word count at a calm pace, capped
  const dwellFor = (el: HTMLElement) => {
    const words = (el.querySelector('.card')?.textContent ?? '').split(/\s+/).length / 2; // both languages are in the DOM
    return Math.min(14000, 5000 + words * 120);
  };

  const targetY = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    return Math.max(0, window.scrollY + r.top + r.height / 2 - window.innerHeight / 2);
  };

  const glide = (to: number, done: () => void) => {
    const from = window.scrollY, dist = to - from;
    if (reduced || Math.abs(dist) < 2) {
      window.scrollTo(0, to);
      return done();
    }
    const dur = Math.min(4200, 1400 + Math.abs(dist) * 0.9);
    const t0 = performance.now();
    const step = (now: number) => {
      if (!running) return;
      const k = Math.min(1, (now - t0) / dur);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; // easeInOutCubic
      window.scrollTo(0, from + dist * e);
      if (k < 1) raf = requestAnimationFrame(step);
      else done();
    };
    raf = requestAnimationFrame(step);
  };

  const setFill = (f: number) => q('.tour-fill').style.setProperty('--f', String(f));

  const visit = () => {
    if (!running) return;
    if (idx >= STOPS.length) return stop(true);
    const el = document.getElementById(STOPS[idx]);
    if (!el) return stop(false);
    label();
    setFill(idx / STOPS.length);
    glide(targetY(el), () => {
      dwellLeft = dwellFor(el);
      wait();
    });
  };

  const wait = () => {
    dwellStart = performance.now();
    const total = dwellFor(document.getElementById(STOPS[idx])!);
    const tick = () => {
      if (!running || paused) return;
      const left = dwellLeft - (performance.now() - dwellStart);
      setFill((idx + 1 - Math.max(0, left) / total) / STOPS.length);
      if (left <= 0) {
        idx++;
        visit();
      } else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  };

  const start = () => {
    running = true;
    paused = false;
    // resume from the stage currently on screen
    const mid = window.innerHeight / 2;
    const cur = STOPS.findIndex((id) => (document.getElementById(id)?.getBoundingClientRect().bottom ?? 0) > mid);
    idx = cur < 0 ? 0 : cur;
    root.classList.add('touring');
    bar.hidden = false;
    label();
    visit();
  };

  function stop(finished: boolean) {
    running = false;
    paused = false;
    cancelAnimationFrame(raf);
    clearTimeout(timer);
    root.classList.remove('touring');
    bar.hidden = true;
    if (finished) document.getElementById('ch-8')?.scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' });
  }

  const togglePause = () => {
    if (!running) return;
    paused = !paused;
    if (paused) {
      cancelAnimationFrame(raf);
      dwellLeft -= performance.now() - dwellStart;
      // if we paused mid-glide, the dwell restarts at the stage we were heading to
      if (dwellLeft <= 0 || Number.isNaN(dwellLeft)) dwellLeft = dwellFor(document.getElementById(STOPS[idx])!);
    } else {
      const el = document.getElementById(STOPS[idx])!;
      // re-centre the card first if the user moved, then keep reading where we left off
      glide(targetY(el), wait);
    }
    label();
  };

  startBtn.addEventListener('click', start);
  q('.tour-pause').addEventListener('click', togglePause);
  q('.tour-stop').addEventListener('click', () => stop(false));

  // the reader takes over: any manual scroll or interaction stops the tour
  const interrupt = (e: Event) => {
    if (!running || (e.target instanceof Node && bar.contains(e.target))) return;
    stop(false);
  };
  window.addEventListener('wheel', interrupt, { passive: true });
  window.addEventListener('touchstart', interrupt, { passive: true });
  window.addEventListener('pointerdown', interrupt);
  window.addEventListener('keydown', (e) => {
    if (!running) return;
    if (e.key === ' ' && !(e.target as HTMLElement)?.closest?.('button, input, textarea')) {
      e.preventDefault();
      return togglePause();
    }
    if (e.target instanceof Node && bar.contains(e.target) && (e.key === 'Enter' || e.key === 'Tab')) return;
    stop(false);
  });

  onLangChange(label);
  label();
}
