/**
 * Physically based materials and procedural textures for the cryostat.
 * Metal base colours are the measured linear reflectances (F0) of gold, copper and
 * stainless steel; the look comes from the studio environment built in scene.ts.
 */
import * as THREE from 'three';

const lin = (r: number, g: number, b: number) => new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace);

function canvasTexture(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void, srgb = false): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d')!, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Concentric "lathe-turned" brushing: horizontal streaks in UV space = rings on a lathe surface. */
function brushed(base = 150, spread = 70): THREE.CanvasTexture {
  return canvasTexture(512, (g, s) => {
    g.fillStyle = `rgb(${base},${base},${base})`;
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 2600; i++) {
      const v = base + (Math.random() - 0.5) * spread;
      g.strokeStyle = `rgba(${v},${v},${v},${0.25 + Math.random() * 0.5})`;
      g.lineWidth = Math.random() * 1.6;
      const y = Math.random() * s;
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(s, y + (Math.random() - 0.5) * 2);
      g.stroke();
    }
  });
}

/** Fine speckle for cast/oxidised surfaces. */
/** Lathe brushing plus faint smudges and fingerprints (roughness): real plates are handled. */
function brushedSmudged(): THREE.CanvasTexture {
  return canvasTexture(1024, (g, s) => {
    g.fillStyle = 'rgb(120,120,120)';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 5200; i++) {
      const v = 120 + (Math.random() - 0.5) * 60;
      g.strokeStyle = `rgba(${v},${v},${v},${0.2 + Math.random() * 0.45})`;
      g.lineWidth = Math.random() * 1.4;
      const y = Math.random() * s;
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(s, y + (Math.random() - 0.5) * 2);
      g.stroke();
    }
    for (let i = 0; i < 70; i++) {
      const x = Math.random() * s, y = Math.random() * s, r = 12 + Math.random() * 70;
      const grd = g.createRadialGradient(x, y, 0, x, y, r);
      const v = Math.random() < 0.5 ? 175 : 95;
      grd.addColorStop(0, `rgba(${v},${v},${v},${0.18 + Math.random() * 0.2})`);
      grd.addColorStop(1, `rgba(${v},${v},${v},0)`);
      g.fillStyle = grd;
      g.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
  });
}

function speckle(base = 140, spread = 90): THREE.CanvasTexture {
  return canvasTexture(256, (g, s) => {
    const img = g.createImageData(s, s);
    for (let i = 0; i < s * s; i++) {
      const v = base + (Math.random() - 0.5) * spread;
      img.data.set([v, v, v, 255], i * 4);
    }
    g.putImageData(img, 0, 0);
  });
}

/**
 * Superconducting chip layout (illustrative): 5 cross-shaped transmons on a pentagon,
 * meandered readout resonators, a common feedline and bond pads. Returned as colour +
 * emissive maps; qubit positions match `chipQubitUV`.
 */
export const CHIP_QUBIT_RADIUS_UV = 0.21;
export const chipQubitUV = (q: number, n = 5) => {
  const a = (q / n) * Math.PI * 2 - Math.PI / 2;
  return [0.5 + Math.cos(a) * CHIP_QUBIT_RADIUS_UV, 0.5 + Math.sin(a) * CHIP_QUBIT_RADIUS_UV] as const;
};

function chipTextures(): { map: THREE.CanvasTexture; emissive: THREE.CanvasTexture } {
  const S = 1024;
  const drawLayout = (g: CanvasRenderingContext2D, glowOnly: boolean) => {
    g.fillStyle = glowOnly ? '#000' : '#141a26';
    g.fillRect(0, 0, S, S);
    if (!glowOnly) {
      // sapphire/silicon sheen variations
      const grd = g.createLinearGradient(0, 0, S, S);
      grd.addColorStop(0, 'rgba(80,110,160,0.25)');
      grd.addColorStop(0.5, 'rgba(20,30,50,0)');
      grd.addColorStop(1, 'rgba(120,90,160,0.2)');
      g.fillStyle = grd;
      g.fillRect(0, 0, S, S);
    }
    const metal = glowOnly ? 'rgba(0,0,0,0)' : '#b9c2cf';
    g.strokeStyle = metal;
    g.fillStyle = metal;
    // ground-plane border and bond pads
    if (!glowOnly) {
      g.lineWidth = 14;
      g.strokeRect(30, 30, S - 60, S - 60);
      for (let k = 0; k < 12; k++) {
        const p = 120 + k * ((S - 240) / 11);
        for (const [x, y] of [[p, 52], [p, S - 52], [52, p], [S - 52, p]]) g.fillRect(x - 16, y - 12, 32, 24);
      }
      // feedline ring
      g.lineWidth = 6;
      g.beginPath();
      g.arc(S / 2, S / 2, S * 0.4, 0, Math.PI * 2);
      g.stroke();
    }
    for (let q = 0; q < 5; q++) {
      const [u, v] = chipQubitUV(q);
      const x = u * S, y = v * S;
      const ang = Math.atan2(y - S / 2, x - S / 2);
      if (!glowOnly) {
        // meandered readout resonator from qubit towards the feedline
        g.lineWidth = 3;
        g.beginPath();
        let px = x + Math.cos(ang) * 40, py = y + Math.sin(ang) * 40;
        g.moveTo(px, py);
        const nx = -Math.sin(ang), ny = Math.cos(ang);
        for (let k = 0; k < 9; k++) {
          px += Math.cos(ang) * 9;
          py += Math.sin(ang) * 9;
          const side = k % 2 ? 1 : -1;
          g.lineTo(px + nx * 22 * side, py + ny * 22 * side);
        }
        g.stroke();
        // coupler bus to the neighbour qubit
        const [u2, v2] = chipQubitUV((q + 1) % 5);
        g.lineWidth = 4;
        g.globalAlpha = 0.7;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(u2 * S, v2 * S);
        g.stroke();
        g.globalAlpha = 1;
      }
      // cross-shaped transmon (Xmon) — this part glows in the emissive map
      g.save();
      g.translate(x, y);
      g.rotate(ang);
      g.fillStyle = glowOnly ? '#fff' : '#d8e0ea';
      g.fillRect(-46, -7, 92, 14);
      g.fillRect(-7, -46, 14, 92);
      g.restore();
    }
  };
  return {
    map: canvasTexture(S, (g) => drawLayout(g, false), true),
    emissive: canvasTexture(S, (g) => drawLayout(g, true), true),
  };
}

/** PCB around the chip: dark laminate, gold traces fanning out to the connectors. */
function pcbTexture(): THREE.CanvasTexture {
  return canvasTexture(1024, (g, S) => {
    g.fillStyle = '#16181c';
    g.fillRect(0, 0, S, S);
    g.strokeStyle = '#c9a24a';
    g.lineWidth = 7;
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      g.beginPath();
      g.moveTo(S / 2 + Math.cos(a) * S * 0.24, S / 2 + Math.sin(a) * S * 0.24);
      g.lineTo(S / 2 + Math.cos(a) * S * 0.47, S / 2 + Math.sin(a) * S * 0.47);
      g.stroke();
    }
    g.fillStyle = '#0c0d10';
    g.fillRect(S * 0.27, S * 0.27, S * 0.46, S * 0.46); // chip pocket
    // via stitching
    g.fillStyle = '#7d6a3e';
    for (let i = 0; i < 400; i++) {
      const x = Math.random() * S, y = Math.random() * S;
      if (Math.abs(x - S / 2) < S * 0.25 && Math.abs(y - S / 2) < S * 0.25) continue;
      g.beginPath();
      g.arc(x, y, 3, 0, Math.PI * 2);
      g.fill();
    }
  }, true);
}

/** Fine helical thread: horizontal stripes repeated along a rod (used as bump map). */
function threads(): THREE.CanvasTexture {
  const t = canvasTexture(64, (g, s) => {
    const grd = g.createLinearGradient(0, 0, 0, s);
    grd.addColorStop(0, '#222'); grd.addColorStop(0.5, '#eee'); grd.addColorStop(1, '#222');
    g.fillStyle = grd;
    g.fillRect(0, 0, s, s);
  });
  t.repeat.set(1, 60);
  return t;
}

/** Polyimide flex cable: amber film with parallel copper traces. */
function flexTexture(): THREE.CanvasTexture {
  const t = canvasTexture(256, (g, s) => {
    g.fillStyle = '#b8741a';
    g.fillRect(0, 0, s, s);
    for (let k = 0; k < 16; k++) {
      const x = 10 + k * ((s - 20) / 15);
      g.fillStyle = '#e0a05a';
      g.fillRect(x - 3, 0, 6, s);
    }
    g.fillStyle = 'rgba(255,255,255,0.08)';
    g.fillRect(0, 0, 8, s);
    g.fillRect(s - 8, 0, 8, s);
  }, true);
  t.repeat.set(1, 8);
  return t;
}

/** Label tape with printed line codes (as on real wiring looms). */
function labelTexture(): THREE.CanvasTexture {
  return canvasTexture(256, (g, s) => {
    g.fillStyle = '#e9e3cf';
    g.fillRect(0, 0, s, s);
    g.fillStyle = '#222';
    g.font = 'bold 44px monospace';
    for (let r = 0; r < 4; r++) g.fillText(['XY-0' + r, 'RO-IN', 'Z-0' + r, 'RO-OUT'][r], 12, 56 + r * 62);
  }, true);
}

/** Twisted-pair loom: diagonal coloured strands. */
function loomTexture(): THREE.CanvasTexture {
  const t = canvasTexture(128, (g, s) => {
    const cols = ['#6b3a17', '#2f4f7a', '#8a2a22', '#c9a24a', '#3d3d3d'];
    for (let k = -s; k < s * 2; k += 8) {
      g.strokeStyle = cols[((k / 8) % cols.length + cols.length) % cols.length];
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(k, 0);
      g.lineTo(k + s, s);
      g.stroke();
    }
  }, true);
  t.repeat.set(2, 60);
  return t;
}

export interface Materials {
  gold: THREE.MeshPhysicalMaterial;
  goldPlate: THREE.MeshPhysicalMaterial;
  copper: THREE.MeshPhysicalMaterial;
  copperDull: THREE.MeshStandardMaterial;
  steel: THREE.MeshStandardMaterial;
  steelFlange: THREE.MeshStandardMaterial;
  coax: THREE.MeshStandardMaterial;
  coaxBlue: THREE.MeshStandardMaterial;
  g10: THREE.MeshPhysicalMaterial;
  black: THREE.MeshStandardMaterial;
  chip: THREE.MeshPhysicalMaterial;
  pcb: THREE.MeshStandardMaterial;
  bond: THREE.MeshStandardMaterial;
  goldThread: THREE.MeshPhysicalMaterial;
  kapton: THREE.MeshPhysicalMaterial;
  flex: THREE.MeshPhysicalMaterial;
  cryoperm: THREE.MeshStandardMaterial;
  label: THREE.MeshStandardMaterial;
  wire: THREE.MeshStandardMaterial;
  brass: THREE.MeshStandardMaterial;
  hole: THREE.MeshStandardMaterial;
  loom: THREE.MeshStandardMaterial;
  shield: THREE.MeshStandardMaterial;
}

export function createMaterials(): Materials {
  const brush = brushed();
  const brushSoft = brushed(120, 40);
  const spk = speckle();
  const smudge = brushedSmudged();
  const chipTex = chipTextures();
  const GOLD = lin(1.0, 0.766, 0.336), COPPER = lin(0.955, 0.638, 0.538), STEEL = lin(0.56, 0.57, 0.58);

  return {
    gold: new THREE.MeshPhysicalMaterial({ color: GOLD, metalness: 1, roughness: 0.2, roughnessMap: brushSoft }),
    goldPlate: new THREE.MeshPhysicalMaterial({
      color: GOLD, metalness: 1, roughness: 0.34, roughnessMap: smudge, bumpMap: brush, bumpScale: 0.5,
      clearcoat: 0.2, clearcoatRoughness: 0.18,
    }),
    copper: new THREE.MeshPhysicalMaterial({ color: COPPER, metalness: 1, roughness: 0.28, roughnessMap: brushSoft }),
    copperDull: new THREE.MeshStandardMaterial({ color: COPPER.clone().multiplyScalar(0.8), metalness: 1, roughness: 0.55, roughnessMap: spk }),
    steel: new THREE.MeshStandardMaterial({ color: STEEL, metalness: 1, roughness: 0.52, roughnessMap: brush }),
    steelFlange: new THREE.MeshStandardMaterial({ color: STEEL.clone().multiplyScalar(0.8), metalness: 1, roughness: 0.3, roughnessMap: brush, bumpMap: brush, bumpScale: 0.4 }),
    coax: new THREE.MeshStandardMaterial({ color: lin(0.62, 0.62, 0.64), metalness: 1, roughness: 0.38 }), // satin, not mirror: bundles of these glared
    coaxBlue: new THREE.MeshStandardMaterial({ color: new THREE.Color('#2f5f9e'), metalness: 0.1, roughness: 0.45 }),
    g10: new THREE.MeshPhysicalMaterial({ color: new THREE.Color('#b6b07a'), metalness: 0, roughness: 0.55, transmission: 0.15, thickness: 0.05, roughnessMap: spk }),
    black: new THREE.MeshStandardMaterial({ color: new THREE.Color('#101114'), metalness: 0.6, roughness: 0.42 }),
    chip: new THREE.MeshPhysicalMaterial({
      map: chipTex.map, emissiveMap: chipTex.emissive, emissive: new THREE.Color('#6fd3ff'), emissiveIntensity: 0.6,
      metalness: 0.35, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.05, iridescence: 0.35, iridescenceIOR: 1.6,
    }),
    pcb: new THREE.MeshStandardMaterial({ map: pcbTexture(), metalness: 0.3, roughness: 0.5 }),
    bond: new THREE.MeshStandardMaterial({ color: lin(0.9, 0.9, 0.92), metalness: 1, roughness: 0.2 }),
    goldThread: new THREE.MeshPhysicalMaterial({ color: GOLD, metalness: 1, roughness: 0.3, bumpMap: threads(), bumpScale: 1.2 }),
    kapton: new THREE.MeshPhysicalMaterial({ color: new THREE.Color('#c27a12'), metalness: 0, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1, transparent: true, opacity: 0.88 }),
    flex: new THREE.MeshPhysicalMaterial({ map: flexTexture(), metalness: 0.2, roughness: 0.3, clearcoat: 0.8, side: THREE.DoubleSide }),
    cryoperm: new THREE.MeshStandardMaterial({ color: new THREE.Color('#6d7076'), metalness: 0.7, roughness: 0.6, roughnessMap: spk }),
    label: new THREE.MeshStandardMaterial({ map: labelTexture(), metalness: 0, roughness: 0.7 }),
    wire: new THREE.MeshStandardMaterial({ color: new THREE.Color('#5a2d0c'), metalness: 0.5, roughness: 0.4 }),
    brass: new THREE.MeshStandardMaterial({ color: lin(0.91, 0.78, 0.42), metalness: 1, roughness: 0.35 }),
    hole: new THREE.MeshStandardMaterial({ color: new THREE.Color('#140d05'), metalness: 0.4, roughness: 0.8 }),
    loom: new THREE.MeshStandardMaterial({ map: loomTexture(), metalness: 0.3, roughness: 0.5 }),
    shield: new THREE.MeshStandardMaterial({ color: new THREE.Color('#3b3e44'), metalness: 0.45, roughness: 0.85, roughnessMap: spk, side: THREE.DoubleSide, envMapIntensity: 0.4 }),
  };
}
