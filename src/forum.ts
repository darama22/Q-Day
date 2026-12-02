import './styles.css';
import './layout.css';
import './paper-theme.css';
import './nav';
import { initI18n, lang, onLangChange } from './i18n';
import { h } from './ui/svg';
import { CATEGORIES, LIMITS, createStore, validate, type Category, type NewPost, type Thread } from './forum/store';
import { renderText, safeRef } from './forum/text';

/** Forum page: list of threads (?) or one thread (?t=<id>). */
initI18n();
const L = (en: string, es: string) => (lang() === 'es' ? es : en);
const store = createStore();
const root = document.getElementById('forum')!;
const CAT: Record<Category, [string, string]> = {
  general: ['General', 'General'],
  algorithms: ['Algorithms', 'Algoritmos'],
  hardware: ['Hardware', 'Hardware'],
  'error-correction': ['Error correction', 'Corrección de errores'],
  cryptography: ['Cryptography & PQC', 'Criptografía y PQC'],
  'open-questions': ['Open questions', 'Preguntas abiertas'],
  site: ['About this site', 'Sobre esta web'],
};
const catLabel = (c: Category) => L(...CAT[c]);
const when = (iso: string) => new Date(iso).toLocaleDateString(lang() === 'es' ? 'es-ES' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const PROFILE = 'qday-forum-profile';

let state = { cat: 'all' as 'all' | Category, sort: 'latest' as 'latest' | 'top', q: '', composing: false };

function profile(): { author: string; orcid: string } {
  try {
    return { author: '', orcid: '', ...JSON.parse(localStorage.getItem(PROFILE) || '{}') };
  } catch {
    return { author: '', orcid: '' };
  }
}
function saveProfile(author: string, orcid: string): void {
  try {
    localStorage.setItem(PROFILE, JSON.stringify({ author, orcid }));
  } catch {
    /* ignore */
  }
}

function byline(author: string, orcid: string | undefined, created: string): HTMLElement {
  return h('p', { class: 'f-meta mono' },
    h('span', { class: 'f-author' }, author),
    ...(orcid ? [h('a', { class: 'f-orcid', href: `https://orcid.org/${orcid}`, target: '_blank', rel: 'noopener', title: 'ORCID' }, `ORCID ${orcid}`)] : []),
    h('span', {}, when(created)));
}

function voteBtn(count: number, onVote: () => Promise<void>): HTMLButtonElement {
  const b = h('button', { type: 'button', class: 'f-vote mono', 'aria-label': L('Upvote', 'Votar a favor') }, '▲ ', String(count));
  b.addEventListener('click', async () => {
    b.disabled = true;
    try {
      await onVote();
      b.textContent = `▲ ${count + 1}`;
      b.classList.add('on');
    } catch (e) {
      b.disabled = false;
      flash((e as Error).message);
    }
  });
  return b;
}

function flash(msg: string): void {
  const el = document.getElementById('f-flash')!;
  el.textContent = msg;
  el.hidden = false;
  setTimeout(() => (el.hidden = true), 4000);
}

/* ---------------- banner: demo vs live, sign-in ---------------- */
function banner(): HTMLElement {
  if (store.mode === 'demo') {
    return h('p', { class: 'notice' }, h('b', {}, 'DEMO'),
      L('Demonstration mode: threads and replies are saved only in this browser and nobody else sees them. The shared forum is enabled once the site is published with its database.',
        'Modo demostración: los hilos y respuestas se guardan solo en este navegador y nadie más los ve. El foro compartido se activa cuando la web se publique con su base de datos.'));
  }
  const user = store.user?.();
  if (user) {
    const out = h('button', { type: 'button', class: 'btn' }, L('Sign out', 'Cerrar sesión'));
    out.addEventListener('click', () => {
      store.signOut?.();
      render();
    });
    return h('p', { class: 'notice ok' }, h('b', {}, 'LIVE'), `${L('Signed in as', 'Has entrado como')} ${user} `, out);
  }
  const email = h('input', { type: 'email', placeholder: 'you@university.edu', 'aria-label': 'Email', maxlength: 200 });
  const go = h('button', { type: 'button', class: 'btn' }, L('Email me a sign-in link', 'Envíame un enlace de acceso'));
  go.addEventListener('click', async () => {
    if (!email.checkValidity() || !email.value) return flash(L('Enter a valid email.', 'Escribe un email válido.'));
    try {
      await store.signIn!(email.value);
      flash(L('Check your inbox for the sign-in link.', 'Revisa tu correo: te hemos enviado el enlace de acceso.'));
    } catch (e) {
      flash((e as Error).message);
    }
  });
  return h('div', { class: 'notice f-signin' }, h('b', {}, 'LIVE'),
    h('span', {}, L('Reading is open to everyone. To post, sign in with a one-time email link (no password).', 'Leer es libre. Para publicar, entra con un enlace de un solo uso por email (sin contraseña).')), email, go);
}

const canPost = () => store.mode === 'demo' || !!store.user?.();

/* ---------------- composer (new thread or reply) ---------------- */
function composer(kind: 'thread' | 'reply', onDone: (p: NewPost) => Promise<void>): HTMLElement {
  const prof = profile();
  const form = h('form', { class: 'f-form', novalidate: '' });
  const field = (label: string, el: HTMLElement, hint?: string) => h('div', { class: 'f-field' }, h('label', {}, label, el), ...(hint ? [h('p', { class: 'f-hint' }, hint)] : []));
  const title = h('input', { type: 'text', maxlength: LIMITS.title, required: '' });
  const cat = h('select', {}, ...CATEGORIES.map((c) => h('option', { value: c }, catLabel(c))));
  const body = h('textarea', { maxlength: LIMITS.body, required: '', rows: kind === 'thread' ? 8 : 5 });
  const ref = h('input', { type: 'text', maxlength: 300, placeholder: 'experiments.html#bb84' });
  const author = h('input', { type: 'text', maxlength: LIMITS.author, required: '', value: prof.author, autocomplete: 'name' });
  const orcid = h('input', { type: 'text', maxlength: 19, placeholder: '0000-0000-0000-0000', value: prof.orcid });
  const counter = h('span', { class: 'f-count mono' });
  body.addEventListener('input', () => (counter.textContent = `${body.value.length} / ${LIMITS.body}`));
  const submit = h('button', { type: 'submit', class: 'cta mono', style: 'margin:0' }, kind === 'thread' ? L('Publish thread', 'Publicar hilo') : L('Reply', 'Responder'));
  const err = h('p', { class: 'f-err mono', role: 'alert' });

  if (kind === 'thread') {
    form.append(field(L('Title', 'Título'), title), h('div', { class: 'f-row' }, field(L('Category', 'Categoría'), cat), field(L('About (optional link to this site)', 'Sobre (enlace opcional a esta web)'), ref)));
  }
  form.append(
    field(kind === 'thread' ? L('Your post', 'Tu mensaje') : L('Your reply', 'Tu respuesta'), body, L('Plain text. **bold**, `code` and https:// links are recognised. Cite your sources.', 'Texto plano. Se reconocen **negrita**, `código` y enlaces https://. Cita tus fuentes.')),
    h('div', { class: 'f-row' }, field(L('Name shown', 'Nombre visible'), author), field('ORCID ' + L('(optional)', '(opcional)'), orcid)),
    h('div', { class: 'f-actions' }, submit, counter, err),
  );
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const p: NewPost = { title: title.value, category: cat.value as Category, body: body.value, author: author.value, orcid: orcid.value.trim() || undefined, ref: ref.value.trim() || undefined };
    const bad = validate(p, kind === 'thread');
    if (bad) {
      err.textContent = {
        title: L('The title needs at least 6 characters.', 'El título necesita al menos 6 caracteres.'),
        body: L('Write at least 10 characters.', 'Escribe al menos 10 caracteres.'),
        author: L('Add the name to show.', 'Añade el nombre que se mostrará.'),
        orcid: L('ORCID format: 0000-0000-0000-0000', 'Formato ORCID: 0000-0000-0000-0000'),
      }[bad]!;
      return;
    }
    if (p.ref && !safeRef(p.ref)) {
      err.textContent = L('“About” must be a link to a page of this site, e.g. paper.html#s3.', '«Sobre» debe ser un enlace a una página de esta web, p. ej. paper.html#s3.');
      return;
    }
    submit.disabled = true;
    try {
      saveProfile(p.author, p.orcid ?? '');
      await onDone(p);
    } catch (ex) {
      const m = (ex as Error).message;
      err.textContent = m.includes('session expired')
        ? L('Your session has expired: sign in again with your email (your text is still here).', 'Tu sesión ha caducado: vuelve a entrar con tu correo (tu texto sigue aquí).')
        : m.includes('HTTP 401') || m.includes('HTTP 403')
          ? L('You need to sign in to post.', 'Tienes que entrar para publicar.')
          : L(`Could not post (${m}). Try again in a moment.`, `No se pudo publicar (${m}). Inténtalo de nuevo en un momento.`);
      submit.disabled = false;
    }
  });
  return form;
}

/* ---------------- list view ---------------- */
async function renderList(): Promise<void> {
  const threads = await store.list();
  const chips = h('div', { class: 'dtools' }, ...(['all', ...CATEGORIES] as const).map((c) => {
    const b = h('button', { type: 'button', class: 'pill mono', 'aria-pressed': String(state.cat === c) }, c === 'all' ? L('All', 'Todos') : catLabel(c));
    b.addEventListener('click', () => {
      state.cat = c;
      render();
    });
    return b;
  }));
  const sort = h('select', { 'aria-label': L('Sort', 'Ordenar') }, h('option', { value: 'latest' }, L('Latest', 'Recientes')), h('option', { value: 'top' }, L('Most voted', 'Más votados')));
  sort.value = state.sort;
  sort.addEventListener('change', () => {
    state.sort = sort.value as typeof state.sort;
    render();
  });
  const search = h('input', { type: 'search', placeholder: L('Search threads', 'Buscar hilos'), value: state.q, maxlength: 80 });
  search.addEventListener('input', () => {
    state.q = search.value;
    drawRows();
  });
  const newBtn = h('button', { type: 'button', class: 'cta mono', style: 'margin:0' }, state.composing ? L('Cancel', 'Cancelar') : `+ ${L('New thread', 'Nuevo hilo')}`);
  newBtn.addEventListener('click', () => {
    if (!canPost()) return flash(L('Sign in first (see above).', 'Primero entra (mira arriba).'));
    state.composing = !state.composing;
    render();
  });

  const list = h('ol', { class: 'f-list' });
  function drawRows(): void {
    const q = state.q.trim().toLowerCase();
    let rows = threads.filter((t) => (state.cat === 'all' || t.category === state.cat) && (!q || `${t.title} ${t.body} ${t.author}`.toLowerCase().includes(q)));
    rows = rows.sort((a, b) => Number(b.pinned ?? 0) - Number(a.pinned ?? 0) || (state.sort === 'top' ? b.votes - a.votes : b.created.localeCompare(a.created)));
    list.replaceChildren(...(rows.length ? rows.map(row) : [h('li', { class: 'empty' }, L('No threads here yet — start one.', 'Todavía no hay hilos aquí: abre uno.'))]));
  }
  const row = (t: Thread) => h('li', { class: 'f-row-item' + (t.pinned ? ' pinned' : '') },
    h('span', { class: 'f-votes mono', title: L('votes', 'votos') }, `▲ ${t.votes}`),
    h('div', { class: 'f-main' },
      h('p', { class: 'f-tags mono' }, ...(t.pinned ? [h('span', { class: 'pin' }, L('Pinned · by the author', 'Fijado · del autor'))] : []), h('span', {}, catLabel(t.category))),
      h('h3', {}, h('a', { href: `?t=${encodeURIComponent(t.id)}` }, t.title)),
      byline(t.author, t.orcid, t.created)),
    h('span', { class: 'f-replies mono' }, `${t.replies.length} ${t.replies.length === 1 ? L('reply', 'respuesta') : L('replies', 'respuestas')}`));

  const composerBox = state.composing
    ? h('section', { class: 'f-compose' }, h('h2', {}, L('New thread', 'Nuevo hilo')), composer('thread', async (p) => {
        const t = await store.create(p);
        state.composing = false;
        location.search = `?t=${encodeURIComponent(t.id)}`;
      }))
    : '';
  root.replaceChildren(banner(), h('div', { class: 'f-toolbar' }, chips, h('div', { class: 'f-tools2' }, search, sort, newBtn)), composerBox, list);
  drawRows();
}

/* ---------------- thread view ---------------- */
async function renderThread(id: string): Promise<void> {
  const t = await store.get(id);
  if (!t) {
    root.replaceChildren(h('p', { class: 'empty' }, L('This thread does not exist (or was removed).', 'Este hilo no existe (o se ha retirado).')), h('a', { href: 'forum.html', class: 'btn' }, `← ${L('All threads', 'Todos los hilos')}`));
    return;
  }
  document.title = `${t.title} — Q-Day`;
  const report = (replyId?: string) => {
    const b = h('button', { type: 'button', class: 'f-report mono' }, L('Report', 'Denunciar'));
    b.addEventListener('click', async () => {
      const reason = prompt(L('Why should this be reviewed? (spam, abuse, misinformation…)', '¿Por qué debería revisarse? (spam, abuso, desinformación…)'));
      if (!reason) return;
      try {
        await store.report(t.id, replyId, reason);
        flash(L('Thank you — the author will review it.', 'Gracias: el autor lo revisará.'));
      } catch (e) {
        flash((e as Error).message);
      }
    });
    return b;
  };
  const ref = safeRef(t.ref);
  const post = h('article', { class: 'f-post' },
    h('p', { class: 'f-tags mono' }, h('span', {}, catLabel(t.category)), ...(ref ? [h('a', { href: ref }, `${L('About', 'Sobre')}: ${ref}`)] : [])),
    h('h2', {}, t.title),
    byline(t.author, t.orcid, t.created),
    h('div', { class: 'f-body' }, renderText(t.body)),
    h('div', { class: 'f-actions' }, voteBtn(t.votes, () => store.vote(t.id)), report()));
  const replies = h('ol', { class: 'f-replies-list' }, ...t.replies.map((r) => h('li', { class: 'f-reply' },
    byline(r.author, r.orcid, r.created),
    h('div', { class: 'f-body' }, renderText(r.body)),
    h('div', { class: 'f-actions' }, voteBtn(r.votes, () => store.vote(t.id, r.id)), report(r.id)))));
  const replyBox = canPost()
    ? composer('reply', async (p) => {
        await store.reply(t.id, p);
        render();
      })
    : h('p', { class: 'notice' }, L('Sign in to reply.', 'Entra para responder.'));
  root.replaceChildren(banner(), h('a', { href: 'forum.html', class: 'f-back mono' }, `← ${L('All threads', 'Todos los hilos')}`), post,
    h('h3', { class: 'f-rh mono' }, `${t.replies.length} ${t.replies.length === 1 ? L('reply', 'respuesta') : L('replies', 'respuestas')}`), replies,
    h('section', { class: 'f-compose' }, h('h3', {}, L('Add to the discussion', 'Participa en el debate')), replyBox));
}

function render(): void {
  const id = new URLSearchParams(location.search).get('t');
  void (id ? renderThread(id) : renderList()).catch((e) => {
    console.error(e);
    root.replaceChildren(h('p', { class: 'notice' }, L('The forum could not be loaded.', 'No se pudo cargar el foro.')));
  });
}
onLangChange(render);
render();
