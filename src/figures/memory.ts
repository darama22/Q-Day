import { onLangChange, t } from '../i18n';
import { download, h, lineChart, pow2, toCsv } from '../ui/svg';

/**
 * Figure 7 — memory needed to store an n-qubit state exactly with complex128
 * amplitudes (16 bytes each). Pure arithmetic: no external data.
 *   state vector:   16 · 2^n  bytes  → log2 = n + 4
 *   density matrix: 16 · 4^n  bytes  → log2 = 2n + 4
 */
export const log2Bytes = {
  stateVector: (n: number) => n + 4,
  densityMatrix: (n: number) => 2 * n + 4,
};

const UNITS = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB', 'EiB', 'ZiB', 'YiB'];

/** Exact binary-unit formatting of 2^L bytes. */
export function formatPow2Bytes(L: number): string {
  const u = Math.min(Math.floor(L / 10), UNITS.length - 1);
  const rest = L - 10 * u;
  if (rest > 20) return `${pow2(L)} B`;
  return `${(2 ** rest).toLocaleString()} ${UNITS[u]}`;
}

export function mountMemoryFigure(): void {
  const N_MAX = 50;
  const slider = h('input', { type: 'range', min: 1, max: N_MAX, step: 1, value: 30, id: 'mem-n' });
  const label = h('label', { for: 'mem-n' });
  const out = h('output', { for: 'mem-n', class: 'mono' });
  const csv = h('button', { type: 'button', class: 'btn' });
  document.getElementById('fig-memory-controls')!.append(h('div', { class: 'field slider wide' }, label, slider, out));
  document.getElementById('fig-memory-actions')!.append(csv);

  const ns = Array.from({ length: N_MAX }, (_, i) => i + 1);
  csv.addEventListener('click', () =>
    download('q-day-memory.csv', toCsv(['n', 'log2_bytes_statevector', 'log2_bytes_density_matrix'], ns.map((n) => [n, log2Bytes.stateVector(n), log2Bytes.densityMatrix(n)])), 'text/csv'),
  );

  function draw(): void {
    const n = Number(slider.value);
    label.textContent = t('nQubits');
    csv.textContent = t('downloadCsv');
    const sv = log2Bytes.stateVector(n), dm = log2Bytes.densityMatrix(n);
    out.textContent = `n = ${n} → ${t('svShort')} ${formatPow2Bytes(sv)} · ${t('dmShort')} ${formatPow2Bytes(dm)}`;
    const chart = lineChart({
      width: 640, height: 300, x: [1, N_MAX], y: [0, 110],
      xTicks: [1, 10, 20, 30, 40, 50], yTicks: [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110],
      xLabel: t('nQubits'), yLabel: t('memory'),
      fmtY: (L) => (L <= 80 ? formatPow2Bytes(L) : `${pow2(L)} B`),
      legend: 'left',
      fmtX: (v) => String(v),
      series: [
        { label: t('stateVector'), points: ns.map((k) => [k, log2Bytes.stateVector(k)]), cls: 's1', marker: [n, sv] },
        { label: t('densityMatrix'), points: ns.filter((k) => log2Bytes.densityMatrix(k) <= 110).map((k) => [k, log2Bytes.densityMatrix(k)]), cls: 's2', marker: dm <= 110 ? [n, dm] : undefined },
      ],
      hlines: [{ y: 34, label: t('laptop') }, { y: 50, label: t('pib') }],
      vline: n,
      ariaLabel: `${t('memory')}: n = ${n}, ${formatPow2Bytes(sv)} / ${formatPow2Bytes(dm)}`,
    });
    document.getElementById('fig-memory')!.replaceChildren(chart);
  }
  slider.addEventListener('input', draw);
  onLangChange(draw);
  draw();
}
