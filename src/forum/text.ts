/**
 * Safe rendering of user text. Nothing a user writes is ever inserted as HTML: text is
 * split into paragraphs and inline pieces, and only these are turned into elements:
 *   **bold**, `code`, and bare http(s):// links (rel="nofollow noopener", new tab).
 */
const INLINE = /(\*\*[^*\n]{1,200}\*\*|`[^`\n]{1,200}`|https?:\/\/[^\s<>"')\]]{3,300})/g;

export function renderText(src: string): DocumentFragment {
  const frag = document.createDocumentFragment();
  for (const para of src.split(/\n{2,}/)) {
    if (!para.trim()) continue;
    const p = document.createElement('p');
    para.split('\n').forEach((line, i) => {
      if (i) p.append(document.createElement('br'));
      let last = 0;
      for (const m of line.matchAll(INLINE)) {
        const tok = m[0], at = m.index ?? 0;
        if (at > last) p.append(document.createTextNode(line.slice(last, at)));
        if (tok.startsWith('**')) {
          const b = document.createElement('strong');
          b.textContent = tok.slice(2, -2);
          p.append(b);
        } else if (tok.startsWith('`')) {
          const c = document.createElement('code');
          c.textContent = tok.slice(1, -1);
          p.append(c);
        } else {
          let url: URL | null = null;
          try {
            url = new URL(tok);
          } catch {
            url = null;
          }
          if (url && (url.protocol === 'https:' || url.protocol === 'http:')) {
            const a = document.createElement('a');
            a.href = url.href;
            a.rel = 'nofollow noopener';
            a.target = '_blank';
            a.textContent = tok.length > 60 ? `${tok.slice(0, 57)}…` : tok;
            p.append(a);
          } else p.append(document.createTextNode(tok));
        }
        last = at + tok.length;
      }
      if (last < line.length) p.append(document.createTextNode(line.slice(last)));
    });
    frag.append(p);
  }
  return frag;
}

/** Only internal links (to this site) are allowed in the "about" reference of a thread. */
export function safeRef(ref: string | undefined): string | null {
  if (!ref) return null;
  return /^(\.\/|index\.html|paper\.html|experiments\.html|data\.html|timeline\.html|literature\.html)[\w#?=&.\-:/%]*$/.test(ref) ? ref : null;
}
