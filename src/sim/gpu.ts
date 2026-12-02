/**
 * State-vector simulation on the GPU with WebGPU (Experiment C).
 *
 * Amplitudes are stored as vec2<f32> (single precision, 8 bytes each). One compute
 * invocation updates one amplitude pair (i0, i1) that differs only in the target bit —
 * the same kernel as the CPU StateVector.apply, written in WGSL. Gates are recorded into a
 * single command buffer with one uniform slot per gate (dynamic offsets), so a whole
 * circuit layer is one submit.
 */
import type { Mat2 } from './gates';

const WG = 256;

const SHADER = /* wgsl */ `
struct Gate {
  m0 : vec4<f32>,   // a.re a.im b.re b.im
  m1 : vec4<f32>,   // c.re c.im d.re d.im
  tbit : u32,       // 1 << (n-1-target)
  cbit : u32,       // 1 << (n-1-control), or 0
  half : u32,       // dim / 2
  pad : u32,
};
@group(0) @binding(0) var<storage, read_write> psi : array<vec2<f32>>;
@group(0) @binding(1) var<uniform> g : Gate;

fn cmul(a : vec2<f32>, b : vec2<f32>) -> vec2<f32> {
  return vec2<f32>(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x);
}

@compute @workgroup_size(${WG})
fn main(@builtin(global_invocation_id) gid : vec3<u32>, @builtin(num_workgroups) nwg : vec3<u32>) {
  let k = gid.x + gid.y * nwg.x * ${WG}u;
  if (k >= g.half) { return; }
  // insert a 0 at the target bit position: i0 has the bit clear, i1 = i0 | tbit
  let low = k & (g.tbit - 1u);
  let i0 = ((k - low) << 1u) | low;
  if (g.cbit != 0u && (i0 & g.cbit) == 0u) { return; }
  let i1 = i0 | g.tbit;
  let x = psi[i0];
  let y = psi[i1];
  psi[i0] = cmul(g.m0.xy, x) + cmul(g.m0.zw, y);
  psi[i1] = cmul(g.m1.xy, x) + cmul(g.m1.zw, y);
}
`;

/** JS mirror of the shader's index arithmetic (unit-tested): k-th pair → i0. */
export function pairIndex(k: number, tbit: number): number {
  const low = k & (tbit - 1);
  return ((k - low) << 1) | low;
}

export interface GpuOp {
  m: Mat2;
  t: number;
  c?: number;
}

export interface GpuInfo {
  vendor: string;
  architecture: string;
  maxQubits: number;
}

export class GpuStateVector {
  private constructor(
    private device: GPUDevice,
    private pipeline: GPUComputePipeline,
    private layout: GPUBindGroupLayout,
    readonly info: GpuInfo,
  ) {}

  /** null when WebGPU is unavailable (browser, flags or hardware). */
  static async create(): Promise<GpuStateVector | null> {
    if (!('gpu' in navigator) || !navigator.gpu) return null;
    const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!adapter) return null;
    const maxBuf = Math.min(adapter.limits.maxStorageBufferBindingSize, adapter.limits.maxBufferSize);
    const device = await adapter.requestDevice({
      requiredLimits: { maxStorageBufferBindingSize: maxBuf, maxBufferSize: maxBuf },
    });
    const module = device.createShaderModule({ code: SHADER });
    // explicit layout: the gate uniforms use dynamic offsets, which 'auto' layouts do not allow
    const layout = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
        { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform', hasDynamicOffset: true } },
      ],
    });
    const pipeline = await device.createComputePipelineAsync({
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
      compute: { module, entryPoint: 'main' },
    });
    const ai = (adapter as GPUAdapter & { info?: GPUAdapterInfo }).info;
    return new GpuStateVector(device, pipeline, layout, {
      vendor: ai?.vendor || 'unknown',
      architecture: ai?.architecture || 'unknown',
      maxQubits: Math.floor(Math.log2(maxBuf / 8)),
    });
  }

  /**
   * Prepare |0…0⟩ on n qubits and a reusable command for `ops` (one layer). Returns
   * run(reps) → milliseconds for reps layers (including submit and completion), and read().
   */
  prepare(n: number, ops: GpuOp[]): { run(reps: number): Promise<number>; read(): Promise<Float32Array>; destroy(): void } {
    const dim = 2 ** n, half = dim / 2;
    const dev = this.device;
    const psi = dev.createBuffer({ size: dim * 8, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST });
    const init = new Float32Array(2);
    init[0] = 1;
    dev.queue.writeBuffer(psi, 0, init);

    const stride = 256; // minUniformBufferOffsetAlignment
    const uni = dev.createBuffer({ size: stride * ops.length, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const data = new ArrayBuffer(stride * ops.length);
    ops.forEach((op, i) => {
      const f = new Float32Array(data, i * stride, 8);
      f.set(op.m);
      const u = new Uint32Array(data, i * stride + 32, 4);
      u[0] = 2 ** (n - 1 - op.t);
      u[1] = op.c === undefined ? 0 : 2 ** (n - 1 - op.c);
      u[2] = half;
    });
    dev.queue.writeBuffer(uni, 0, data);

    const bind = dev.createBindGroup({
      layout: this.layout,
      entries: [
        { binding: 0, resource: { buffer: psi } },
        { binding: 1, resource: { buffer: uni, size: 48 } },
      ],
    });
    // 2D dispatch so very large vectors stay under maxComputeWorkgroupsPerDimension
    const groups = Math.ceil(half / WG);
    const gx = Math.min(groups, 65535), gy = Math.ceil(groups / gx);

    const encodeLayer = (enc: GPUCommandEncoder) => {
      for (let i = 0; i < ops.length; i++) {
        const pass = enc.beginComputePass();
        pass.setPipeline(this.pipeline);
        pass.setBindGroup(0, bind, [i * stride]);
        pass.dispatchWorkgroups(gx, gy);
        pass.end();
      }
    };

    return {
      run: async (reps: number) => {
        const t0 = performance.now();
        const enc = dev.createCommandEncoder();
        for (let r = 0; r < reps; r++) encodeLayer(enc);
        dev.queue.submit([enc.finish()]);
        await dev.queue.onSubmittedWorkDone();
        return performance.now() - t0;
      },
      read: async () => {
        const staging = dev.createBuffer({ size: dim * 8, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
        const enc = dev.createCommandEncoder();
        enc.copyBufferToBuffer(psi, 0, staging, 0, dim * 8);
        dev.queue.submit([enc.finish()]);
        await staging.mapAsync(GPUMapMode.READ);
        const out = new Float32Array(staging.getMappedRange().slice(0));
        staging.unmap();
        staging.destroy();
        return out;
      },
      destroy: () => {
        psi.destroy();
        uni.destroy();
      },
    };
  }
}
