/** Minimal SVG/DOM helpers — no charting library, everything drawn by hand. */
const NS = 'http://www.w3.org/2000/svg';

type Attrs = Record<string, string | number | undefined>;

export function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Attrs = {}, text?: string): SVGElementTagNameMap[K] {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined) el.setAttribute(k, String(v));
  if (text !== undefined) el.textContent = text;
  return el;
}

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined) el.setAttribute(k, String(v));
  el.append(...children);
  return el;
}

/** Linear scale. */
export const lin = (d0: number, d1: number, r0: number, r1: number) => (x: number) => r0 + ((x - d0) / (d1 - d0)) * (r1 - r0);

/** Trigger a client-side download of a text file. */
export function download(filename: string, text: string, mime = 'text/plain'): void {
  const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }));
  const a = h('a', { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function toCsv(header: string[], rows: (string | number)[][]): string {
  return [header, ...rows].map((r) => r.join(',')).join('\n') + '\n';
}

export interface Series {
  label: string;
  points: [number, number][];
  cls: string;
  marker?: [number, number];
  /** draw the points as dots instead of a line */
  dots?: boolean;
}

/** Line chart with axes, ticks and legend. */
export function lineChart(opts: {
  width: number;
  height: number;
  x: [number, number];
  y: [number, number];
  xTicks: number[];
  yTicks: number[];
  xLabel: string;
  yLabel: string;
  series: Series[];
  hlines?: { y: number; label: string }[];
  vline?: number;
  fmtX?: (v: number) => string;
  fmtY?: (v: number) => string;
  legend?: 'right' | 'left' | 'bottom-left';
  ariaLabel: string;
}): SVGSVGElement {
  const { width: W, height: Ht } = opts;
  const m = { l: 56, r: 16, t: 14, b: 44 };
  const sx = lin(opts.x[0], opts.x[1], m.l, W - m.r);
  const sy = lin(opts.y[0], opts.y[1], Ht - m.b, m.t);
  const fx = opts.fmtX ?? String, fy = opts.fmtY ?? String;
  const root = svg('svg', { viewBox: `0 0 ${W} ${Ht}`, class: 'chart', role: 'img', 'aria-label': opts.ariaLabel });

  for (const v of opts.yTicks) {
    root.append(svg('line', { x1: m.l, x2: W - m.r, y1: sy(v), y2: sy(v), class: 'grid' }));
    root.append(svg('text', { x: m.l - 6, y: sy(v) + 4, class: 'tick', 'text-anchor': 'end' }, fy(v)));
  }
  for (const v of opts.xTicks) {
    root.append(svg('line', { x1: sx(v), x2: sx(v), y1: Ht - m.b, y2: Ht - m.b + 4, class: 'axis' }));
    root.append(svg('text', { x: sx(v), y: Ht - m.b + 17, class: 'tick', 'text-anchor': 'middle' }, fx(v)));
  }
  root.append(svg('line', { x1: m.l, x2: W - m.r, y1: Ht - m.b, y2: Ht - m.b, class: 'axis' }));
  root.append(svg('line', { x1: m.l, x2: m.l, y1: m.t, y2: Ht - m.b, class: 'axis' }));
  root.append(svg('text', { x: (m.l + W - m.r) / 2, y: Ht - 6, class: 'label', 'text-anchor': 'middle' }, opts.xLabel));
  root.append(
    svg('text', { x: 14, y: (m.t + Ht - m.b) / 2, class: 'label', 'text-anchor': 'middle', transform: `rotate(-90 14 ${(m.t + Ht - m.b) / 2})` }, opts.yLabel),
  );

  for (const hl of opts.hlines ?? []) {
    root.append(svg('line', { x1: m.l, x2: W - m.r, y1: sy(hl.y), y2: sy(hl.y), class: 'ref' }));
    root.append(svg('text', { x: m.l + 6, y: sy(hl.y) - 5, class: 'reflabel', 'text-anchor': 'start' }, hl.label));
  }
  if (opts.vline !== undefined) root.append(svg('line', { x1: sx(opts.vline), x2: sx(opts.vline), y1: m.t, y2: Ht - m.b, class: 'ref' }));

  opts.series.forEach((s, i) => {
    if (s.dots) for (const [x, y] of s.points) root.append(svg('circle', { cx: sx(x), cy: sy(y), r: 3.2, class: `dot ${s.cls}` }));
    else {
      const d = s.points.map(([x, y], k) => `${k ? 'L' : 'M'}${sx(x).toFixed(1)},${sy(y).toFixed(1)}`).join('');
      root.append(svg('path', { d, class: `line ${s.cls}` }));
    }
    if (s.marker) root.append(svg('circle', { cx: sx(s.marker[0]), cy: sy(s.marker[1]), r: 4.5, class: `dot ${s.cls}` }));
    const ly = opts.legend === 'bottom-left' ? Ht - m.b - 12 - (opts.series.length - 1 - i) * 16 : m.t + 6 + i * 16;
    const lx = opts.legend === 'left' || opts.legend === 'bottom-left' ? m.l + 12 : W - m.r - 190;
    root.append(svg('line', { x1: lx, x2: lx + 20, y1: ly, y2: ly, class: `line ${s.cls}` }));
    root.append(svg('text', { x: lx + 26, y: ly + 4, class: 'legend' }, s.label));
  });
  return root;
}

const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
/** 2^L written with superscript digits, e.g. 2¹¹⁰. */
export const pow2 = (L: number) => '2' + String(L).split('').map((d) => SUP[d] ?? d).join('');
