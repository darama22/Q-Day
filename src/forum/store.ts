/**
 * Forum storage. Two interchangeable back ends:
 *  - LocalStore: demo mode, everything lives in this browser's localStorage (nothing is sent);
 *  - SupabaseStore: real shared forum on a Supabase project (Postgres + Row Level Security),
 *    enabled by filling in src/forum/config.ts. Posting requires signing in with an email link.
 */
import { FORUM_CONFIG } from './config';

export const CATEGORIES = ['general', 'algorithms', 'hardware', 'error-correction', 'cryptography', 'open-questions', 'site'] as const;
export type Category = (typeof CATEGORIES)[number];

export interface Reply { id: string; body: string; author: string; orcid?: string; created: string; votes: number }
export interface Thread {
  id: string; title: string; category: Category; body: string; author: string; orcid?: string;
  created: string; votes: number; replies: Reply[]; ref?: string; pinned?: boolean;
}
export interface NewPost { title?: string; category?: Category; body: string; author: string; orcid?: string; ref?: string }

export interface ForumStore {
  readonly mode: 'demo' | 'live';
  list(): Promise<Thread[]>;
  get(id: string): Promise<Thread | null>;
  create(p: NewPost): Promise<Thread>;
  reply(threadId: string, p: NewPost): Promise<Reply>;
  vote(threadId: string, replyId?: string): Promise<void>;
  report(threadId: string, replyId: string | undefined, reason: string): Promise<void>;
  /** live mode only: who is signed in, and how to sign in */
  user?(): string | null;
  signIn?(email: string): Promise<void>;
  signOut?(): void;
}

export const LIMITS = { title: 160, body: 8000, author: 80 };
const uid = () => (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`);
const clip = (s: string, n: number) => s.trim().slice(0, n);
export const ORCID_RE = /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/;

export function validate(p: NewPost, needsTitle: boolean): string | null {
  if (needsTitle && (!p.title || p.title.trim().length < 6)) return 'title';
  if (!p.body || p.body.trim().length < 10) return 'body';
  if (!p.author || p.author.trim().length < 2) return 'author';
  if (p.orcid && !ORCID_RE.test(p.orcid.trim())) return 'orcid';
  return null;
}

/* ------------------------------------------------------------------ */
/* Demo store                                                          */
/* ------------------------------------------------------------------ */
const KEY = 'qday-forum-demo-v1';
const VOTED = 'qday-forum-voted-v1';

/** Starter threads opened by the author of the site (clearly labelled as such). */
function seed(): Thread[] {
  const author = 'Daniel Ramirez Atienza';
  const t = (id: string, category: Category, title: string, body: string, ref?: string): Thread =>
    ({ id, category, title, body, author, created: '2026-12-02T10:00:00Z', votes: 0, replies: [], ref, pinned: true });
  return [
    t('welcome', 'site', 'Welcome — how this forum works / Bienvenida: cómo funciona este foro',
      'This is the place to debate the research on Q-Day: question a figure, propose an experiment, share a paper or a circuit.\n\nEste es el sitio para debatir la investigación de Q-Day: cuestionar una figura, proponer un experimento, compartir un paper o un circuito.\n\nRules / Normas: cite sources, be precise, be kind. Off-topic or abusive posts are removed.'),
    t('qday-z', 'cryptography', 'When will Q-Day come? What z do you use? / ¿Cuándo llegará el Q-Day? ¿Qué z usas?',
      'The Mosca calculator in the 3D lab asks for z, the years until a cryptographically relevant quantum computer. It is an assumption, not a forecast. What value do you use, and why? Sources welcome.', 'lab.html#ch-2'),
    t('grover-noise', 'algorithms', 'Experiment A: is noise per step a fair model? / Experimento A: ¿es justo el ruido por paso?',
      'Experiment A applies depolarizing noise after each algorithmic step, not after each native gate. What would be a better (and still simple) noise model for Grover on real hardware?', 'experiments.html#grover'),
    t('bb84-attacks', 'open-questions', 'BB84: which real attacks matter most? / BB84: ¿qué ataques reales importan más?',
      'Experiment B only models intercept-resend. Photon-number splitting, detector side channels, Trojan-horse attacks… Which ones should the next version simulate first?', 'experiments.html#bb84'),
  ];
}

export class LocalStore implements ForumStore {
  readonly mode = 'demo' as const;
  private load(): Thread[] {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) return JSON.parse(raw) as Thread[];
    } catch {
      /* ignore */
    }
    const s = seed();
    this.save(s);
    return s;
  }
  private save(t: Thread[]): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(t));
    } catch {
      /* storage full or disabled */
    }
  }
  private voted(): Set<string> {
    try {
      return new Set(JSON.parse(localStorage.getItem(VOTED) || '[]') as string[]);
    } catch {
      return new Set();
    }
  }
  async list() {
    return this.load();
  }
  async get(id: string) {
    return this.load().find((t) => t.id === id) ?? null;
  }
  async create(p: NewPost) {
    const all = this.load();
    const t: Thread = {
      id: uid(), title: clip(p.title ?? '', LIMITS.title), category: p.category ?? 'general', body: clip(p.body, LIMITS.body),
      author: clip(p.author, LIMITS.author), orcid: p.orcid?.trim() || undefined, created: new Date().toISOString(),
      votes: 0, replies: [], ref: p.ref?.trim() || undefined,
    };
    all.unshift(t);
    this.save(all);
    return t;
  }
  async reply(threadId: string, p: NewPost) {
    const all = this.load();
    const t = all.find((x) => x.id === threadId);
    if (!t) throw new Error('thread not found');
    const r: Reply = { id: uid(), body: clip(p.body, LIMITS.body), author: clip(p.author, LIMITS.author), orcid: p.orcid?.trim() || undefined, created: new Date().toISOString(), votes: 0 };
    t.replies.push(r);
    this.save(all);
    return r;
  }
  async vote(threadId: string, replyId?: string) {
    const key = `${threadId}/${replyId ?? ''}`;
    const v = this.voted();
    if (v.has(key)) return; // one vote per item per browser
    const all = this.load();
    const t = all.find((x) => x.id === threadId);
    if (!t) return;
    if (replyId) {
      const r = t.replies.find((x) => x.id === replyId);
      if (r) r.votes++;
    } else t.votes++;
    v.add(key);
    localStorage.setItem(VOTED, JSON.stringify([...v]));
    this.save(all);
  }
  async report() {
    /* demo: nothing to moderate remotely */
  }
}

/* ------------------------------------------------------------------ */
/* Live store (Supabase REST + email-link sign-in)                      */
/* ------------------------------------------------------------------ */
const SESSION = 'qday-forum-session-v1';

export class SupabaseStore implements ForumStore {
  readonly mode = 'live' as const;
  private token: string | null = null;
  private refresh: string | null = null;
  private email: string | null = null;
  constructor(private url: string, private anon: string) {
    // returning from the email link: #access_token=…&refresh_token=…&type=magiclink
    const h = new URLSearchParams(location.hash.slice(1));
    if (h.get('access_token')) {
      this.setSession(h.get('access_token')!, h.get('refresh_token'));
      history.replaceState(null, '', location.pathname + location.search);
    } else {
      try {
        const saved = JSON.parse(localStorage.getItem(SESSION) ?? 'null') as { a: string; r: string | null } | null;
        if (saved?.a) this.setSession(saved.a, saved.r);
      } catch {
        localStorage.removeItem(SESSION);
      }
    }
  }
  private setSession(access: string, refresh: string | null) {
    this.token = access;
    this.refresh = refresh;
    localStorage.setItem(SESSION, JSON.stringify({ a: access, r: refresh }));
    try {
      this.email = JSON.parse(atob(access.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).email ?? null;
    } catch {
      this.email = null;
    }
  }
  /** the access token lasts about an hour; trade the refresh token for a new pair */
  private async renew(): Promise<boolean> {
    if (!this.refresh) return false;
    const res = await fetch(`${this.url}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST', headers: { apikey: this.anon, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: this.refresh }),
    });
    if (!res.ok) return false;
    const j = (await res.json()) as { access_token?: string; refresh_token?: string };
    if (!j.access_token) return false;
    this.setSession(j.access_token, j.refresh_token ?? null);
    return true;
  }
  private headers(write = false, minimal = false): HeadersInit {
    const h: Record<string, string> = {
      apikey: this.anon,
      'Content-Type': 'application/json',
      Prefer: minimal ? 'return=minimal' : 'return=representation',
    };
    // a signed-in user's JWT for writes; a legacy anon key is itself a JWT, while the newer
    // "sb_publishable_…" keys must only travel in the apikey header
    if (write && this.token) h.Authorization = `Bearer ${this.token}`;
    else if (this.anon.startsWith('eyJ')) h.Authorization = `Bearer ${this.anon}`;
    return h;
  }
  private async rest<T>(path: string, init: RequestInit = {}, write = false, minimal = false): Promise<T> {
    let res = await fetch(`${this.url}/rest/v1/${path}`, { ...init, headers: this.headers(write, minimal) });
    if (res.status === 401 && write && (await this.renew())) res = await fetch(`${this.url}/rest/v1/${path}`, { ...init, headers: this.headers(write, minimal) });
    if (res.status === 401 && write) {
      this.signOut();
      throw new Error('forum: session expired');
    }
    if (res.status === 409 && path.startsWith('votes')) return undefined as T; // already voted
    if (!res.ok) throw new Error(`forum: HTTP ${res.status}`);
    return res.status === 204 || (res.status === 201 && minimal) ? (undefined as T) : res.json();
  }
  user() {
    return this.email;
  }
  async signIn(email: string) {
    // the raw Auth API takes the return address as a ?redirect_to= query parameter
    // (supabase-js's options.emailRedirectTo is only a wrapper for it); it must match a Redirect URL
    const back = encodeURIComponent(location.href.split('#')[0]);
    const res = await fetch(`${this.url}/auth/v1/otp?redirect_to=${back}`, {
      method: 'POST', headers: { apikey: this.anon, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, create_user: true }),
    });
    if (!res.ok) throw new Error(`sign-in: HTTP ${res.status}`);
  }
  signOut() {
    this.token = null;
    this.refresh = null;
    this.email = null;
    localStorage.removeItem(SESSION);
  }
  async list() {
    const rows = await this.rest<Record<string, unknown>[]>('threads?select=*,replies(count)&hidden=eq.false&order=pinned.desc,created_at.desc&limit=200');
    return rows.map((r) => this.toThread(r, []));
  }
  async get(id: string) {
    const rows = await this.rest<Record<string, unknown>[]>(`threads?select=*,replies(*)&id=eq.${encodeURIComponent(id)}&hidden=eq.false`);
    if (!rows[0]) return null;
    const reps = ((rows[0].replies as Record<string, unknown>[]) ?? []).filter((r) => !r.hidden).map((r) => this.toReply(r));
    reps.sort((a, b) => a.created.localeCompare(b.created));
    return this.toThread(rows[0], reps);
  }
  async create(p: NewPost) {
    const rows = await this.rest<Record<string, unknown>[]>('threads', {
      method: 'POST',
      body: JSON.stringify({ title: clip(p.title ?? '', LIMITS.title), category: p.category ?? 'general', body: clip(p.body, LIMITS.body), author: clip(p.author, LIMITS.author), orcid: p.orcid || null, ref: p.ref || null }),
    }, true);
    return this.toThread(rows[0], []);
  }
  async reply(threadId: string, p: NewPost) {
    const rows = await this.rest<Record<string, unknown>[]>('replies', {
      method: 'POST', body: JSON.stringify({ thread_id: threadId, body: clip(p.body, LIMITS.body), author: clip(p.author, LIMITS.author), orcid: p.orcid || null }),
    }, true);
    return this.toReply(rows[0]);
  }
  async vote(threadId: string, replyId?: string) {
    await this.rest('votes', { method: 'POST', body: JSON.stringify({ thread_id: threadId, reply_id: replyId ?? null }) }, true, true);
  }
  async report(threadId: string, replyId: string | undefined, reason: string) {
    await this.rest('reports', { method: 'POST', body: JSON.stringify({ thread_id: threadId, reply_id: replyId ?? null, reason: reason.slice(0, 500) }) }, true, true);
  }
  private toThread(r: Record<string, unknown>, replies: Reply[]): Thread {
    const count = Array.isArray(r.replies) && r.replies[0] && 'count' in (r.replies[0] as object) ? Number((r.replies[0] as { count: number }).count) : replies.length;
    return {
      id: String(r.id), title: String(r.title), category: (r.category as Category) ?? 'general', body: String(r.body), author: String(r.author),
      orcid: (r.orcid as string) || undefined, created: String(r.created_at), votes: Number(r.votes ?? 0), ref: (r.ref as string) || undefined,
      pinned: Boolean(r.pinned), replies: replies.length ? replies : (Array.from({ length: count }) as Reply[]),
    };
  }
  private toReply(r: Record<string, unknown>): Reply {
    return { id: String(r.id), body: String(r.body), author: String(r.author), orcid: (r.orcid as string) || undefined, created: String(r.created_at), votes: Number(r.votes ?? 0) };
  }
}

export function createStore(): ForumStore {
  const { supabaseUrl, supabaseAnonKey } = FORUM_CONFIG;
  return supabaseUrl && supabaseAnonKey ? new SupabaseStore(supabaseUrl.replace(/\/$/, ''), supabaseAnonKey) : new LocalStore();
}
