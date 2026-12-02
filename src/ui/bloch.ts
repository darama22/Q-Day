import { svg } from './svg';

/**
 * Bloch sphere drawn with an orthographic projection (azimuth 30°, elevation 20°):
 * x points towards the viewer (lower left), y to the right, z up.
 */
const AZ = (30 * Math.PI) / 180;
const EL = (20 * Math.PI) / 180;
const RIGHT = [-Math.sin(AZ), Math.cos(AZ), 0];
const UP = [-Math.sin(EL) * Math.cos(AZ), -Math.sin(EL) * Math.sin(AZ), Math.cos(EL)];
const VIEW = [Math.cos(EL) * Math.cos(AZ), Math.cos(EL) * Math.sin(AZ), Math.sin(EL)];
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function blochSphere(vec: [number, number, number], label: string, size = 150): SVGSVGElement {
  const R = size * 0.36, c = size / 2;
  const P = (p: number[]): [number, number] => [c + R * dot(p, RIGHT), c - R * dot(p, UP)];
  const root = svg('svg', { viewBox: `0 0 ${size} ${size}`, class: 'bloch', role: 'img', 'aria-label': label });

  root.append(svg('circle', { cx: c, cy: c, r: R, class: 'sphere' }));
  // Equator, split into back (dashed) and front (solid) halves.
  let front = '', back = '';
  for (let k = 0; k <= 72; k++) {
    const a = (k / 72) * 2 * Math.PI;
    const p = [Math.cos(a), Math.sin(a), 0];
    const [u, v] = P(p);
    const seg = `${u.toFixed(1)},${v.toFixed(1)} `;
    if (dot(p, VIEW) >= 0) front += seg; else back += seg;
  }
  root.append(svg('polyline', { points: back, class: 'equator back' }));
  root.append(svg('polyline', { points: front, class: 'equator' }));

  const axes: [number[], string][] = [[[1, 0, 0], 'x'], [[0, 1, 0], 'y'], [[0, 0, 1], '|0⟩'], [[0, 0, -1], '|1⟩']];
  for (const [p, name] of axes) {
    const [u, v] = P(p);
    root.append(svg('line', { x1: c, y1: c, x2: u, y2: v, class: 'baxis' }));
    const [lu, lv] = P(p.map((x) => x * 1.28));
    root.append(svg('text', { x: lu, y: lv + 4, class: 'blabel', 'text-anchor': 'middle' }, name));
  }

  const [vx, vy] = P(vec);
  root.append(svg('line', { x1: c, y1: c, x2: vx, y2: vy, class: 'bvec' }));
  root.append(svg('circle', { cx: vx, cy: vy, r: 3.5, class: 'bvec-dot' }));
  return root;
}
