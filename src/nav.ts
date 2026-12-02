// A forum sign-in link that lands on another page (e.g. the Site URL fallback) carries the
// session in the hash: hand it to the forum, which is the page that reads it.
if (/[#&]access_token=/.test(location.hash) && !location.pathname.endsWith('forum.html')) {
  location.replace(`forum.html${location.hash}`);
}

/**
 * "Research" dropdown in the shared top bar: opens on click or hover (pointer devices),
 * closes on Escape, outside click or focus leaving it; arrow keys move between items.
 */
function mountNav(): void {
  document.querySelectorAll<HTMLElement>('.navdrop').forEach((drop) => {
    const btn = drop.querySelector<HTMLButtonElement>('.navdrop-btn')!;
    const menu = drop.querySelector<HTMLElement>('.navdrop-menu')!;
    const items = () => [...menu.querySelectorAll<HTMLAnchorElement>('a')];
    let closeTimer = 0;

    const open = (focusFirst = false) => {
      clearTimeout(closeTimer);
      menu.hidden = false;
      btn.setAttribute('aria-expanded', 'true');
      drop.classList.add('open');
      if (focusFirst) items()[0]?.focus();
    };
    const close = () => {
      menu.hidden = true;
      btn.setAttribute('aria-expanded', 'false');
      drop.classList.remove('open');
    };

    btn.addEventListener('click', () => (menu.hidden ? open() : close()));
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        open(true);
      }
    });
    menu.addEventListener('keydown', (e) => {
      const list = items(), i = list.indexOf(document.activeElement as HTMLAnchorElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); list[(i + 1) % list.length].focus(); }
      if (e.key === 'ArrowUp') { e.preventDefault(); list[(i - 1 + list.length) % list.length].focus(); }
    });
    if (matchMedia('(hover: hover)').matches) {
      drop.addEventListener('pointerenter', () => open());
      drop.addEventListener('pointerleave', () => (closeTimer = window.setTimeout(close, 180)));
    }
    drop.addEventListener('focusout', (e) => !drop.contains(e.relatedTarget as Node) && close());
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !menu.hidden) {
        close();
        btn.focus();
      }
    });
    document.addEventListener('pointerdown', (e) => !drop.contains(e.target as Node) && close());
  });
}

/**
 * "On this page": a short contents list under the page head, built from the page's own section
 * headings (h2 inside main > section[id]), on pages with at least three of them.
 */
function mountOnPage(): void {
  const head = document.querySelector('main > header.page-head');
  if (!head || document.querySelector('.on-page')) return;
  const secs = [...document.querySelectorAll<HTMLElement>('main > section[id]')].filter((s) => s.querySelector(':scope > h2'));
  if (secs.length < 3) return;
  const nav = document.createElement('nav');
  nav.className = 'on-page';
  nav.setAttribute('aria-label', 'On this page / En esta página');
  const t = document.createElement('p');
  t.className = 'on-page-h';
  t.innerHTML = '<span lang="en">On this page</span><span lang="es">En esta página</span>';
  const ol = document.createElement('ol');
  for (const s of secs) {
    const a = document.createElement('a');
    a.href = `#${s.id}`;
    a.innerHTML = s.querySelector(':scope > h2')!.innerHTML.replace(/<span lang="(en|es)">\s*\d+\.\s*/g, '<span lang="$1">');
    const li = document.createElement('li');
    li.append(a);
    ol.append(li);
  }
  nav.append(t, ol);
  head.after(nav);
}

/**
 * Links to a section (page.html#id) land on it even when figures and tables drawn after loading
 * push it down: once they are in place, scroll to the target again unless the reader has moved.
 */
function keepAnchor(): void {
  const id = decodeURIComponent(location.hash.slice(1));
  if (!id || id.includes('=')) return;
  let y = -1;
  const fix = () => {
    const el = document.getElementById(id);
    if (!el) return;
    if (y >= 0 && Math.abs(window.scrollY - y) > 4) return; // the reader scrolled: leave it
    el.scrollIntoView();
    y = window.scrollY;
  };
  window.addEventListener('load', () => { fix(); setTimeout(fix, 600); setTimeout(fix, 1500); }, { once: true });
}

mountNav();
mountOnPage();
keepAnchor();
// styles are applied by now (this module is imported after the CSS): reveal the page
document.body.classList.add('ready');
