/**
 * Paper page extras that connect it to the 3D lab:
 *  - Fig. 0: a live render of the chip in the header (lazy-loaded, paused off-screen);
 *  - the "reading depth" rail: each section maps to a stage of the cryostat.
 */
const N = 5;

export async function mountPaperHero(): Promise<void> {
  const canvas = document.getElementById('paper-qpu') as HTMLCanvasElement | null;
  if (!canvas) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  try {
    const { createScene } = await import('./hero/scene');
    const scene = createScene(canvas, reduced, { embedded: true });
    // GHZ state: every qubit is maximally mixed on its own, and every pair is perfectly Z–Z correlated.
    const vis = Array.from({ length: N }, () => ({ p1: 0.5, bloch: [0, 0, 0] as [number, number, number] }));
    const corr = Array.from({ length: N }, () => new Array(N).fill(1));
    scene.setQubits(vis, corr);
    let q = 0;
    const timer = window.setInterval(() => scene.pulse((q = (q + 1) % N)), 2200);
    new IntersectionObserver(([e]) => scene.setActive(e.isIntersecting), { threshold: 0.01 }).observe(canvas);
    document.addEventListener('visibilitychange', () => scene.setActive(!document.hidden));
    window.addEventListener('pagehide', () => clearInterval(timer));
    canvas.classList.add('ready');
  } catch (err) {
    console.warn('WebGL unavailable for the paper header', err);
    document.body.classList.add('no-webgl');
  }
}

export function mountDepthRail(): void {
  const rail = document.querySelector<HTMLElement>('.depth');
  if (!rail) return;
  const items = [...rail.querySelectorAll<HTMLLIElement>('li[data-sec]')];
  const sections = items.map((li) => document.getElementById(li.dataset.sec!)).filter(Boolean) as HTMLElement[];
  let ticking = false;
  const update = () => {
    ticking = false;
    const vh = window.innerHeight;
    let current = -1;
    sections.forEach((s, i) => {
      if (s.getBoundingClientRect().top < vh * 0.45) current = i;
    });
    items.forEach((li, i) => {
      li.classList.toggle('on', i <= current);
      li.classList.toggle('here', i === current);
    });
    rail.classList.toggle('show', window.scrollY > window.innerHeight * 0.5);
  };
  window.addEventListener('scroll', () => {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(update);
    }
  }, { passive: true });
  update();
}
