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

mountNav();
// styles are applied by now (this module is imported after the CSS): reveal the page
document.body.classList.add('ready');
