/** Experiment C: state-vector simulation, CPU (float64, TypeScript) vs GPU (float32, WebGPU). */
import { fmt, lang, onLangChange } from './i18n';
import { download, h, lineChart, toCsv } from './ui/svg';
import { cpuRun, cpuTimeLayer, layer, maxAbsDiff } from './sim/bench';
import { StateVector } from './sim/statevector';
import { GpuStateVector } from './sim/gpu';

const L = (en: string, es: string) => (lang() === 'es' ? es : en);
const $ = (id: string) => document.getElementById(id)!;
const tick = () => new Promise((r) => setTimeout(r, 0));

interface Row { n: number; cpu: number; gpu: number | null }

export function mountBenchExperiment(): void {
  if (!document.getElementById('bench')) return;
  let gpu: GpuStateVector | null = null;
  let gpuChecked = false;
  let rows: Row[] = [];
  let check: number | null = null;
  let running = false;

  const maxSel = h('select', { id: 'bn-max' }, ...[16, 18, 20, 22].map((n) => h('option', { value: n }, `n ≤ ${n}`)));
  maxSel.value = '20';
  const maxLab = h('label', { for: 'bn-max' });
  const runBtn = h('button', { type: 'button', class: 'cta mono', style: 'margin:0' });
  const csvBtn = h('button', { type: 'button', class: 'btn' });
  const status = h('span', { class: 'mono bn-status', role: 'status' });
  $('bn-controls').append(h('div', { class: 'row' }, h('div', { class: 'field' }, maxLab, maxSel), runBtn, csvBtn, status));

  async function detect(): Promise<void> {
    try {
      gpu = await GpuStateVector.create();
    } catch (err) {
      console.warn('WebGPU initialisation failed', err);
      gpu = null;
    }
    gpuChecked = true;
    draw();
  }

  function env(): string {
    const cores = navigator.hardwareConcurrency ?? '?';
    const g = gpu ? `${gpu.info.vendor} · ${gpu.info.architecture} · ≤ ${gpu.info.maxQubits} qubits` : gpuChecked ? L('not available', 'no disponible') : '…';
    return `CPU: ${cores} ${L('logical cores (benchmark uses 1)', 'núcleos lógicos (el benchmark usa 1)')} · GPU (WebGPU): ${g}`;
  }

  async function run(): Promise<void> {
    if (running) return;
    running = true;
    rows = [];
    check = null;
    const max = Number(maxSel.value);
    try {
      // 1) correctness: same circuit on both engines must give the same state
      if (gpu) {
        status.textContent = L('Checking GPU against CPU…', 'Comprobando la GPU contra la CPU…');
        await tick();
        const n = 12, ops = layer(n);
        const sv = new StateVector(n);
        cpuRun(sv, ops, 3);
        const g = gpu.prepare(n, ops);
        await g.run(3);
        check = maxAbsDiff(sv, await g.read());
        g.destroy();
      }
      // 2) timing
      for (let n = 8; n <= max; n += 2) {
        status.textContent = L(`Running n = ${n}…`, `Ejecutando n = ${n}…`);
        draw();
        await tick();
        const cpu = cpuTimeLayer(n);
        let gt: number | null = null;
        if (gpu && n <= gpu.info.maxQubits) {
          const g = gpu.prepare(n, layer(n));
          await g.run(1); // warm-up
          let reps = 1, el = 0;
          for (;;) {
            el = await g.run(reps);
            if (el >= 60 || reps >= 512) break;
            reps *= el > 1 ? Math.ceil(60 / el) : 8;
          }
          gt = el / reps;
          g.destroy();
        }
        rows.push({ n, cpu, gpu: gt });
        draw();
      }
      status.textContent = L('Done.', 'Terminado.');
    } catch (err) {
      console.error(err);
      status.textContent = L(`Stopped: ${(err as Error).message}`, `Detenido: ${(err as Error).message}`);
    } finally {
      running = false;
      draw();
    }
  }

  function draw(): void {
    maxLab.textContent = L('Largest size', 'Tamaño máximo');
    runBtn.textContent = running ? L('Running…', 'Ejecutando…') : L('Run on this device', 'Ejecutar en este equipo');
    (runBtn as HTMLButtonElement).disabled = running;
    csvBtn.textContent = L('Download data (CSV)', 'Descargar datos (CSV)');
    $('bn-env').textContent = env();
    $('bn-check').textContent = check == null
      ? (gpuChecked && !gpu ? L('WebGPU is not available in this browser: only the CPU engine will run.', 'WebGPU no está disponible en este navegador: solo se ejecutará el motor de CPU.') : '')
      : L(`Correctness: after 3 layers on 12 qubits, max |ψ_GPU − ψ_CPU| = ${check.toExponential(1)} (single vs double precision).`,
          `Corrección: tras 3 capas con 12 qubits, máx |ψ_GPU − ψ_CPU| = ${check.toExponential(1)} (precisión simple frente a doble).`);

    // table
    const head = h('tr', {}, ...[L('Qubits', 'Qubits'), L('Amplitudes', 'Amplitudes'), L('CPU ms/layer', 'CPU ms/capa'), L('GPU ms/layer', 'GPU ms/capa'), L('Speed-up', 'Aceleración')].map((t) => h('th', { scope: 'col' }, t)));
    const body = rows.map((r) => h('tr', {},
      h('td', { class: 'num' }, String(r.n)),
      h('td', { class: 'num' }, (2 ** r.n).toLocaleString()),
      h('td', { class: 'num' }, fmt(r.cpu, 3)),
      h('td', { class: 'num' }, r.gpu == null ? '—' : fmt(r.gpu, 3)),
      h('td', { class: 'num' }, r.gpu == null ? '—' : `${fmt(r.cpu / r.gpu, 1)}×`)));
    $('bn-table').replaceChildren(h('thead', {}, head), h('tbody', {}, ...body));

    // charts
    if (!rows.length) {
      $('bn-chart-time').replaceChildren(h('p', { class: 'readout mono' }, L('No measurements yet: press “Run on this device”.', 'Todavía no hay medidas: pulsa «Ejecutar en este equipo».')));
      $('bn-chart-speed').replaceChildren();
      $('bn-result').textContent = '';
      return;
    }
    const maxN = Number(maxSel.value);
    const lg = (ms: number) => Math.log10(ms);
    const yMin = Math.floor(Math.min(...rows.flatMap((r) => [lg(r.cpu), ...(r.gpu ? [lg(r.gpu)] : [])])));
    const yMax = Math.ceil(Math.max(...rows.flatMap((r) => [lg(r.cpu), ...(r.gpu ? [lg(r.gpu)] : [])])));
    const yTicks = Array.from({ length: yMax - yMin + 1 }, (_, i) => yMin + i);
    $('bn-chart-time').replaceChildren(lineChart({
      width: 460, height: 280, x: [8, maxN], y: [yMin, Math.max(yMax, yMin + 1)],
      xTicks: Array.from({ length: (maxN - 8) / 2 + 1 }, (_, i) => 8 + 2 * i), yTicks,
      xLabel: L('qubits n', 'qubits n'), yLabel: L('ms per layer (log)', 'ms por capa (log)'),
      fmtX: String, fmtY: (y) => `10${String(y).replace('-', '⁻').split('').map((d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)] ?? d).join('')}`,
      series: [
        { label: 'CPU · float64', points: rows.map((r) => [r.n, lg(r.cpu)] as [number, number]), cls: 's2' },
        ...(rows.some((r) => r.gpu) ? [{ label: 'GPU · float32', points: rows.filter((r) => r.gpu).map((r) => [r.n, lg(r.gpu!)] as [number, number]), cls: 's1' }] : []),
      ],
      legend: 'left',
      ariaLabel: L('Time per layer versus qubits', 'Tiempo por capa frente a qubits'),
    }));
    const sp = rows.filter((r) => r.gpu).map((r) => [r.n, r.cpu / r.gpu!] as [number, number]);
    if (sp.length) {
      const top = Math.max(2, Math.ceil(Math.max(...sp.map((p) => p[1]))));
      $('bn-chart-speed').replaceChildren(lineChart({
        width: 460, height: 280, x: [8, maxN], y: [0, top],
        xTicks: Array.from({ length: (maxN - 8) / 2 + 1 }, (_, i) => 8 + 2 * i), yTicks: [0, top / 4, top / 2, (3 * top) / 4, top],
        xLabel: L('qubits n', 'qubits n'), yLabel: L('speed-up CPU/GPU', 'aceleración CPU/GPU'),
        fmtX: String, fmtY: (y) => `${fmt(y, 1)}×`,
        series: [{ label: L('speed-up', 'aceleración'), points: sp, cls: 's4' }],
        hlines: [{ y: 1, label: L('break-even', 'empate') }],
        legend: 'left',
        ariaLabel: L('GPU speed-up versus qubits', 'Aceleración de la GPU frente a qubits'),
      }));
      const cross = sp.find((p) => p[1] > 1);
      const best = sp.reduce((a, b) => (b[1] > a[1] ? b : a));
      $('bn-result').textContent = L(
        `On this device: ${cross ? `the GPU overtakes the CPU from n = ${cross[0]}` : 'the GPU never overtakes the CPU in this range'}; best speed-up ${fmt(best[1], 1)}× at n = ${best[0]}. Below the crossover, launching work on the GPU costs more than the arithmetic itself.`,
        `En este equipo: ${cross ? `la GPU supera a la CPU a partir de n = ${cross[0]}` : 'la GPU no supera a la CPU en este rango'}; mejor aceleración ${fmt(best[1], 1)}× con n = ${best[0]}. Por debajo del cruce, lanzar trabajo a la GPU cuesta más que el propio cálculo.`,
      );
    } else {
      $('bn-chart-speed').replaceChildren();
      $('bn-result').textContent = L('Only CPU measurements on this device.', 'Solo hay medidas de CPU en este equipo.');
    }
  }

  runBtn.addEventListener('click', () => void run());
  csvBtn.addEventListener('click', () => {
    if (!rows.length) return;
    const meta = [`# ${env()}`, `# workload: H on every qubit + CNOT chain per layer; CPU float64 single thread, GPU float32 WebGPU`, `# correctness max|dpsi| = ${check ?? 'n/a'}`].join('\n');
    download('q-day-cpu-vs-gpu.csv', `${meta}\n${toCsv(['n', 'cpu_ms_per_layer', 'gpu_ms_per_layer', 'speedup'], rows.map((r) => [r.n, r.cpu.toFixed(5), r.gpu?.toFixed(5) ?? '', r.gpu ? (r.cpu / r.gpu).toFixed(3) : '']))}`, 'text/csv');
  });
  onLangChange(draw);
  draw();
  void detect();
}
