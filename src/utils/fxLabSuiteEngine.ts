import {
  EditableFxRecipe,
  FxEffectType,
  FxFluidConfig,
  FxFluidType,
  FxLabModule,
  FxLabModuleType,
  FxLibraryPreset,
  FxLibraryPrimaryCategory,
  FxMaterialPresetId,
  FxMaterialProfile,
  FxOriginTag,
  FxParticleEmitterConfig,
  FxParticleTemplateId,
  FxRockCluster,
  FxRockPiece,
  FxRockPieceKind,
  FxSmearConfig,
  LayerBlendMode,
} from '../types';
import {
  DEFAULT_FX_GENERATOR_CONFIG,
  FX_EFFECT_TYPES,
  loadFxLibraryPresets,
  SynthesizedLabFrame,
} from './fxGeneratorEngine';

// =========================================================
// INTERNAL PIXEL & MATH HELPERS (100% DETERMINISTIC, ZERO AI)
// =========================================================
const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2d(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function smoothNoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2d(ix, iy, seed);
  const b = hash2d(ix + 1, iy, seed);
  const c = hash2d(ix, iy + 1, seed);
  const d = hash2d(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

export function createBlankFxGrid(w: number, h: number): (string | null)[][] {
  return Array.from({ length: h }, () => Array<string | null>(w).fill(null));
}

export function cloneFxGrid(grid: (string | null)[][]): (string | null)[][] {
  return grid.map((row) => [...row]);
}

function plotPx(grid: (string | null)[][], x: number, y: number, color: string | null) {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (iy >= 0 && iy < grid.length && ix >= 0 && ix < (grid[0]?.length || 0)) {
    grid[iy][ix] = color;
  }
}

function drawDisk(grid: (string | null)[][], cx: number, cy: number, r: number, color: string) {
  const rad = Math.max(0.5, r);
  const ce = Math.ceil(rad);
  for (let dy = -ce; dy <= ce; dy++) {
    for (let dx = -ce; dx <= ce; dx++) {
      if (dx * dx + dy * dy <= rad * rad) {
        plotPx(grid, cx + dx, cy + dy, color);
      }
    }
  }
}

function drawLinePx(
  grid: (string | null)[][],
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
  thickness: number = 1
) {
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
  const r = Math.max(0.5, thickness * 0.5);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = x0 + (x1 - x0) * t;
    const y = y0 + (y1 - y0) * t;
    if (thickness <= 1.2) {
      plotPx(grid, x, y, color);
    } else {
      drawDisk(grid, x, y, r, color);
    }
  }
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) || 0,
      parseInt(clean[1] + clean[1], 16) || 0,
      parseInt(clean[2] + clean[2], 16) || 0,
    ];
  }
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 0,
    parseInt(clean.slice(4, 6), 16) || 0,
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${clamp(r).toString(16).padStart(2, '0')}${clamp(g).toString(16).padStart(2, '0')}${clamp(b).toString(16).padStart(2, '0')}`;
}

function colorLuminance(color: string): number {
  const [r, g, b] = hexToRgb(color);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

function colorSaturation(color: string): number {
  const [r, g, b] = hexToRgb(color);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max === 0 ? 0 : (max - min) / max;
}

function addCrispOutline(grid: (string | null)[][], outlineColor: string) {
  const h = grid.length;
  const w = grid[0]?.length || 0;
  const pts: [number, number][] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (grid[y][x] !== null) continue;
      if (
        (x > 0 && grid[y][x - 1] !== null) ||
        (x < w - 1 && grid[y][x + 1] !== null) ||
        (y > 0 && grid[y - 1][x] !== null) ||
        (y < h - 1 && grid[y + 1][x] !== null)
      ) {
        pts.push([x, y]);
      }
    }
  }
  for (const [x, y] of pts) {
    grid[y][x] = outlineColor;
  }
}

export function resizeFxGridNearest(
  src: (string | null)[][],
  targetW: number,
  targetH: number
): (string | null)[][] {
  const srcH = src.length;
  const srcW = src[0]?.length || 0;
  if (srcW === targetW && srcH === targetH) return cloneFxGrid(src);
  const dst = createBlankFxGrid(targetW, targetH);
  if (srcW === 0 || srcH === 0) return dst;
  for (let y = 0; y < targetH; y++) {
    const sy = Math.min(srcH - 1, Math.floor((y / targetH) * srcH));
    for (let x = 0; x < targetW; x++) {
      const sx = Math.min(srcW - 1, Math.floor((x / targetW) * srcW));
      dst[y][x] = src[sy]?.[sx] || null;
    }
  }
  return dst;
}

// =========================================================
// 1. MODULAR BUILDER & EFFECT COMBINER (10 MODULE TYPES)
// =========================================================
export interface ExtendedModuleMeta {
  type: FxLabModuleType;
  label: string;
  desc: string;
  defaultBlend: LayerBlendMode;
  defaultColors: [string, string, string];
}

export const FX_LAB_MODULE_META_EXTENDED: ExtendedModuleMeta[] = [
  { type: 'fire_core', label: 'Núcleo / Fuego', desc: 'Núcleo de detonación o llamas vivas', defaultBlend: 'normal', defaultColors: ['#ffffff', '#fde047', '#ea580c'] },
  { type: 'aura_shell', label: 'Aura / Envolvente', desc: 'Cuerpo flameante de Ki, Chakra o Mana', defaultBlend: 'screen', defaultColors: ['#ffffff', '#fde047', '#f59e0b'] },
  { type: 'glow', label: 'Brillo / Resplandor', desc: 'Halo luminoso y energía central', defaultBlend: 'screen', defaultColors: ['#ffffff', '#7dd3fc', '#2563eb'] },
  { type: 'wind_streams', label: 'Corrientes de Aire', desc: 'Ráfagas curvas de viento y presión', defaultBlend: 'screen', defaultColors: ['#f8fafc', '#cbd5e1', '#64748b'] },
  { type: 'smoke', label: 'Humo / Niebla', desc: 'Volutas densas y nubes expansivas', defaultBlend: 'normal', defaultColors: ['#cbd5e1', '#64748b', '#1e293b'] },
  { type: 'dust_cloud', label: 'Polvo / Suelo', desc: 'Nube granular ascendente o aterrizaje', defaultBlend: 'normal', defaultColors: ['#f5f5f4', '#d6d3d1', '#78716c'] },
  { type: 'sparks', label: 'Chispas', desc: 'Destellos direccionales de impacto', defaultBlend: 'screen', defaultColors: ['#ffffff', '#fef08a', '#ef4444'] },
  { type: 'particles', label: 'Partículas', desc: 'Enjambre balístico de brasas y motas', defaultBlend: 'screen', defaultColors: ['#ffffff', '#fde047', '#f97316'] },
  { type: 'fragments', label: 'Fragmentos / Rocas', desc: 'Escombros sólidos proyectados con rotación', defaultBlend: 'normal', defaultColors: ['#e7e5e4', '#a8a29e', '#44403c'] },
  { type: 'ground_spikes', label: 'Púas / Pilares Tierra', desc: 'Picos y pilares de roca emergiendo del suelo', defaultBlend: 'normal', defaultColors: ['#e7e5e4', '#78716c', '#292524'] },
  { type: 'waves', label: 'Onda Expansiva', desc: 'Anillos de choque y ondas de impacto', defaultBlend: 'screen', defaultColors: ['#ffffff', '#67e8f9', '#6366f1'] },
  { type: 'lightning', label: 'Rayos / Electricidad', desc: 'Arcos voltaicos ramificados', defaultBlend: 'screen', defaultColors: ['#ffffff', '#bae6fd', '#0284c7'] },
  { type: 'smear', label: 'Smear / Barrido', desc: 'Trazos curvos o lineales de velocidad', defaultBlend: 'screen', defaultColors: ['#ffffff', '#fde047', '#f43f5e'] },
  { type: 'fluid', label: 'Fluido / Lava / Agua', desc: 'Chorros líquidos, lava o salpicaduras', defaultBlend: 'normal', defaultColors: ['#ecfeff', '#38bdf8', '#0369a1'] },
  { type: 'distortion', label: 'Distorsión / Calor', desc: 'Ondas de refracción, presión y energía invisible', defaultBlend: 'screen', defaultColors: ['#e0f2fe', '#93c5fd', '#3b82f6'] },
];

export interface FxModularPreset {
  id: string;
  name: string;
  tagline: string;
  modules: FxLabModule[];
}

export const FX_MODULAR_PRESETS: FxModularPreset[] = [
  {
    id: 'explosion_complete',
    name: 'Explosión Completa (6 módulos)',
    tagline: 'Núcleo + Humo + Chispas + Fragmentos + Brillo + Onda expansiva',
    modules: [
      { id: 'exp-smoke', name: 'Humo Denso', type: 'smoke', enabled: true, blendMode: 'normal', colorCore: '#94a3b8', colorMid: '#475569', colorEdge: '#1e293b', scale: 120, density: 68, intensity: 72, speed: 80, opacity: 90, chaos: 55, angleDeg: 270, offsetX: 0, offsetY: 4, seed: 111 },
      { id: 'exp-core', name: 'Núcleo Detonación', type: 'fire_core', enabled: true, blendMode: 'normal', colorCore: '#ffffff', colorMid: '#fde047', colorEdge: '#ea580c', scale: 95, density: 82, intensity: 92, speed: 105, opacity: 100, chaos: 40, angleDeg: 270, offsetX: 0, offsetY: 0, seed: 222 },
      { id: 'exp-frags', name: 'Fragmentos Proyectados', type: 'fragments', enabled: true, blendMode: 'normal', colorCore: '#fde68a', colorMid: '#78716c', colorEdge: '#292524', scale: 110, density: 60, intensity: 85, speed: 120, opacity: 100, chaos: 65, angleDeg: 270, offsetX: 0, offsetY: 0, seed: 333 },
      { id: 'exp-wave', name: 'Onda Expansiva', type: 'waves', enabled: true, blendMode: 'screen', colorCore: '#ffffff', colorMid: '#fdba74', colorEdge: '#ea580c', scale: 125, density: 50, intensity: 85, speed: 115, opacity: 85, chaos: 18, angleDeg: 0, offsetX: 0, offsetY: 0, seed: 444 },
      { id: 'exp-glow', name: 'Brillo Central', type: 'glow', enabled: true, blendMode: 'screen', colorCore: '#ffffff', colorMid: '#fef08a', colorEdge: '#f97316', scale: 80, density: 70, intensity: 90, speed: 95, opacity: 85, chaos: 15, angleDeg: 0, offsetX: 0, offsetY: 0, seed: 555 },
      { id: 'exp-sparks', name: 'Chispas Balísticas', type: 'sparks', enabled: true, blendMode: 'screen', colorCore: '#ffffff', colorMid: '#fef08a', colorEdge: '#ef4444', scale: 125, density: 78, intensity: 95, speed: 135, opacity: 100, chaos: 60, angleDeg: 270, offsetX: 0, offsetY: 0, seed: 666 },
    ],
  },
  {
    id: 'fire_elec_smoke',
    name: 'Fuego + Electricidad + Humo',
    tagline: 'Efecto combinado elemental con descargas voltaicas',
    modules: [
      { id: 'fes-smoke', name: 'Humo Oscuro', type: 'smoke', enabled: true, blendMode: 'normal', colorCore: '#cbd5e1', colorMid: '#64748b', colorEdge: '#1e293b', scale: 112, density: 58, intensity: 65, speed: 85, opacity: 85, chaos: 48, angleDeg: 270, offsetX: 0, offsetY: -6, seed: 701 },
      { id: 'fes-fire', name: 'Llamas Base', type: 'fire_core', enabled: true, blendMode: 'normal', colorCore: '#fffbeb', colorMid: '#facc15', colorEdge: '#ea580c', scale: 100, density: 78, intensity: 88, speed: 110, opacity: 100, chaos: 45, angleDeg: 270, offsetX: 0, offsetY: 4, seed: 702 },
      { id: 'fes-elec', name: 'Arcos Eléctricos', type: 'lightning', enabled: true, blendMode: 'screen', colorCore: '#ffffff', colorMid: '#7dd3fc', colorEdge: '#2563eb', scale: 115, density: 68, intensity: 92, speed: 130, opacity: 100, chaos: 62, angleDeg: 315, offsetX: 0, offsetY: 0, seed: 703 },
      { id: 'fes-sparks', name: 'Chispas Plasma', type: 'sparks', enabled: true, blendMode: 'screen', colorCore: '#ffffff', colorMid: '#bae6fd', colorEdge: '#f97316', scale: 110, density: 65, intensity: 88, speed: 125, opacity: 95, chaos: 55, angleDeg: 270, offsetX: 0, offsetY: 0, seed: 704 },
    ],
  },
  {
    id: 'rock_smash_smear',
    name: 'Impacto Roca + Smear + Polvo',
    tagline: 'Golpe pesado con barrido cinético y escombros',
    modules: [
      { id: 'rss-dust', name: 'Polvo de Suelo', type: 'smoke', enabled: true, blendMode: 'normal', colorCore: '#e7e5e4', colorMid: '#a8a29e', colorEdge: '#57534e', scale: 115, density: 65, intensity: 70, speed: 90, opacity: 85, chaos: 50, angleDeg: 270, offsetX: 0, offsetY: 14, seed: 801 },
      { id: 'rss-smear', name: 'Smear de Impacto', type: 'smear', enabled: true, blendMode: 'screen', colorCore: '#ffffff', colorMid: '#fde047', colorEdge: '#f97316', scale: 105, density: 75, intensity: 92, speed: 115, opacity: 95, chaos: 22, angleDeg: 335, offsetX: 0, offsetY: 0, seed: 802 },
      { id: 'rss-frags', name: 'Rocas y Escombros', type: 'fragments', enabled: true, blendMode: 'normal', colorCore: '#d6d3d1', colorMid: '#78716c', colorEdge: '#292524', scale: 115, density: 74, intensity: 90, speed: 115, opacity: 100, chaos: 70, angleDeg: 270, offsetX: 0, offsetY: 4, seed: 803 },
      { id: 'rss-wave', name: 'Anillo Choque', type: 'waves', enabled: true, blendMode: 'screen', colorCore: '#ffffff', colorMid: '#fef08a', colorEdge: '#d97706', scale: 100, density: 45, intensity: 80, speed: 110, opacity: 85, chaos: 15, angleDeg: 0, offsetX: 0, offsetY: 6, seed: 804 },
    ],
  },
  {
    id: 'lava_splash_embers',
    name: 'Salpicadura de Lava + Brasas',
    tagline: 'Fluido magmático incandescente con humo y chispas',
    modules: [
      { id: 'lse-smoke', name: 'Vapor Volcánico', type: 'smoke', enabled: true, blendMode: 'normal', colorCore: '#94a3b8', colorMid: '#475569', colorEdge: '#1e293b', scale: 108, density: 55, intensity: 65, speed: 75, opacity: 80, chaos: 48, angleDeg: 270, offsetX: 0, offsetY: -8, seed: 901 },
      { id: 'lse-fluid', name: 'Magma Fluido', type: 'fluid', enabled: true, blendMode: 'normal', colorCore: '#fef08a', colorMid: '#f97316', colorEdge: '#991b1b', scale: 110, density: 80, intensity: 92, speed: 95, opacity: 100, chaos: 45, angleDeg: 270, offsetX: 0, offsetY: 6, seed: 902 },
      { id: 'lse-embers', name: 'Brasas Ascendentes', type: 'particles', enabled: true, blendMode: 'screen', colorCore: '#ffffff', colorMid: '#facc15', colorEdge: '#dc2626', scale: 115, density: 72, intensity: 88, speed: 105, opacity: 95, chaos: 50, angleDeg: 270, offsetX: 0, offsetY: 0, seed: 903 },
    ],
  },
];

function effectTypeToModuleType(effectType: FxEffectType): FxLabModuleType {
  switch (effectType) {
    case 'fire':
    case 'explosion':
      return 'fire_core';
    case 'electricity':
    case 'plasma':
      return 'lightning';
    case 'smoke':
    case 'darkness':
      return 'smoke';
    case 'dust':
    case 'sand':
      return 'dust_cloud';
    case 'sparks':
      return 'sparks';
    case 'earth':
    case 'rocks_fx':
      return 'ground_spikes';
    case 'fragments_fx':
    case 'debris_fx':
      return 'fragments';
    case 'water':
    case 'blood_stylized':
      return 'fluid';
    case 'wind':
      return 'wind_streams';
    case 'impact':
    case 'smear_fx':
      return 'smear';
    case 'aura':
    case 'ki':
    case 'chakra':
    case 'mana':
      return 'aura_shell';
    case 'shockwave':
    case 'light':
      return 'waves';
    case 'ice':
    case 'magic':
      return 'particles';
    default:
      return 'glow';
  }
}

export function combineFxTypesIntoModules(
  typeA: FxEffectType,
  typeB: FxEffectType,
  includeSmoke: boolean = true
): FxLabModule[] {
  const metaA = FX_EFFECT_TYPES.find((e) => e.id === typeA) || FX_EFFECT_TYPES[0];
  const metaB = FX_EFFECT_TYPES.find((e) => e.id === typeB) || FX_EFFECT_TYPES[1];
  const stamp = Date.now();
  const list: FxLabModule[] = [];

  if (includeSmoke) {
    list.push({
      id: `comb-smoke-${stamp}`,
      name: 'Humo Ambiental',
      type: 'smoke',
      enabled: true,
      blendMode: 'normal',
      colorCore: '#cbd5e1',
      colorMid: '#64748b',
      colorEdge: '#1e293b',
      scale: 112,
      density: 54,
      intensity: 64,
      speed: 82,
      opacity: 82,
      chaos: 45,
      angleDeg: 270,
      offsetX: 0,
      offsetY: -4,
      seed: 1001 + (stamp % 997),
    });
  }

  const modTypeA = effectTypeToModuleType(typeA);
  const modTypeB = effectTypeToModuleType(typeB);
  const isOpaqueA = modTypeA === 'fire_core' || modTypeA === 'smoke' || modTypeA === 'fragments' || modTypeA === 'fluid';
  const isOpaqueB = modTypeB === 'fire_core' || modTypeB === 'smoke' || modTypeB === 'fragments' || modTypeB === 'fluid';

  list.push({
    id: `comb-a-${stamp}`,
    name: `${metaA.label} (Base)`,
    type: modTypeA,
    enabled: true,
    blendMode: isOpaqueA ? 'normal' : 'screen',
    colorCore: metaA.colors[0],
    colorMid: metaA.colors[1],
    colorEdge: metaA.colors[2],
    scale: 100,
    density: 76,
    intensity: 88,
    speed: 100,
    opacity: 100,
    chaos: 42,
    angleDeg: metaA.defaultDirection === 'up' ? 270 : 0,
    offsetX: 0,
    offsetY: 0,
    seed: 2002 + (stamp % 991),
  });

  list.push({
    id: `comb-b-${stamp}`,
    name: `${metaB.label} (Acento)`,
    type: modTypeB,
    enabled: true,
    blendMode: isOpaqueB ? 'normal' : 'screen',
    colorCore: metaB.colors[0],
    colorMid: metaB.colors[1],
    colorEdge: metaB.colors[2],
    scale: 112,
    density: 70,
    intensity: 90,
    speed: 120,
    opacity: 96,
    chaos: 52,
    angleDeg: metaB.defaultDirection === 'up' ? 270 : 315,
    offsetX: 0,
    offsetY: 0,
    seed: 3003 + (stamp % 983),
  });

  return list;
}

export function synthesizeEnhancedLabFrames(
  modules: FxLabModule[],
  frameCount: number,
  width: number,
  height: number
): SynthesizedLabFrame[] {
  const w = Math.max(12, Math.min(256, Math.round(width)));
  const h = Math.max(12, Math.min(256, Math.round(height)));
  const count = Math.max(1, Math.min(32, Math.round(frameCount)));
  const activeModules = modules.filter((m) => m.enabled);
  const minDim = Math.min(w, h);
  const results: SynthesizedLabFrame[] = [];

  for (let f = 0; f < count; f++) {
    const phase = count === 1 ? 0.35 : f / count;
    const merged = createBlankFxGrid(w, h);
    const byModule: SynthesizedLabFrame['byModule'] = [];

    for (const mod of activeModules) {
      const grid = createBlankFxGrid(w, h);
      const cx = w * (0.5 + mod.offsetX / 100);
      const cy = h * (0.5 + mod.offsetY / 100);
      const radius = Math.max(3, minDim * 0.34 * (mod.scale / 100));
      const ampMul = (mod.amplitude ?? 100) / 100;
      const widthMul = (mod.widthPct ?? 100) / 100;
      const dispFactor = (mod.dispersion ?? mod.chaos) / 100;
      const shapeMode = mod.shapeVariant || 'auto';
      const speed = mod.speed / 100;
      const density = mod.density / 100;
      const intensity = mod.intensity / 100;
      const chaos = Math.max(mod.chaos / 100, dispFactor * 0.85);
      const angleRad = (mod.angleDeg * Math.PI) / 180;
      const rng = mulberry32(mod.seed + f * 3571);

      if (mod.type === 'glow') {
        const pulse = (0.84 + 0.22 * Math.sin(phase * Math.PI * 2 * speed)) * (0.8 + ampMul * 0.2);
        const rxGlow = Math.max(2, radius * pulse * widthMul);
        const ryGlow = Math.max(2, radius * pulse * (shapeMode === 'ring' ? 0.85 : ampMul));
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const d = Math.hypot((x - cx) / Math.max(1, rxGlow), (y - cy) / Math.max(1, ryGlow));
            const n = (smoothNoise(x * 0.16, y * 0.16 + phase * 3 * speed, mod.seed) - 0.5) * chaos * 0.65;
            const ringShell = shapeMode === 'ring' ? 1 - Math.abs(d - 0.72) * 3.1 : 1 - d;
            const v = (ringShell + n) * (0.65 + intensity * 0.5);
            if (v > 0.72) grid[y][x] = mod.colorCore;
            else if (v > 0.45) grid[y][x] = mod.colorMid;
            else if (v > 0.24 && ((x + y) & 1) === 0) grid[y][x] = mod.colorEdge;
          }
        }
      } else if (mod.type === 'fire_core') {
        const burstEnv = (0.65 + 0.48 * Math.sin(phase * Math.PI)) * ampMul;
        const rxCore = Math.max(2, radius * burstEnv * widthMul);
        const ryCore = Math.max(2, radius * burstEnv);
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const dx = (x - cx) / Math.max(1, rxCore);
            const dy = (y - cy) / Math.max(1, ryCore);
            const along = (x - cx) * Math.cos(angleRad) + (y - cy) * Math.sin(angleRad);
            const dist = Math.hypot(dx, dy);
            const n = smoothNoise(x * 0.18 - Math.cos(angleRad) * phase * 4 * speed, y * 0.18 - Math.sin(angleRad) * phase * 4 * speed, mod.seed);
            const tongue = along > 0 ? (along / Math.max(2, radius * burstEnv)) * (0.35 * ampMul) : 0;
            const spikeBoost = shapeMode === 'sharp' ? Math.abs(Math.sin(Math.atan2(dy, dx) * 5)) * 0.25 : 0;
            const v = (1 - dist / Math.max(0.4, 1 + tongue + spikeBoost) + (n - 0.45) * (0.45 + chaos * 0.85)) * (0.68 + intensity * 0.45);
            if (v > 0.76) grid[y][x] = mod.colorCore;
            else if (v > 0.5) grid[y][x] = mod.colorMid;
            else if (v > 0.26) grid[y][x] = mod.colorEdge;
          }
        }
      } else if (mod.type === 'smoke') {
        const puffs = Math.max(4, Math.round(5 + density * 10));
        for (let i = 0; i < puffs; i++) {
          const life = ((i / puffs) + phase * speed) % 1;
          const spread = angleRad + (hash2d(i, 11, mod.seed) - 0.5) * (1.1 + dispFactor * 1.8) * widthMul;
          const dist = life * radius * 1.15 * ampMul;
          const px = cx + Math.cos(spread) * dist;
          const py = cy + Math.sin(spread) * dist;
          const pr = Math.max(1.5, radius * (0.2 + (1 - life * 0.6) * 0.3) * Math.max(0.6, widthMul * 0.9));
          for (let dy = -Math.ceil(pr); dy <= Math.ceil(pr); dy++) {
            for (let dx = -Math.ceil(pr); dx <= Math.ceil(pr); dx++) {
              const nd = Math.hypot(dx, dy) / pr;
              if (nd <= 1) {
                const col = nd < 0.38 ? mod.colorCore : nd < 0.74 ? mod.colorMid : mod.colorEdge;
                if (nd < 0.74 || ((Math.round(px + dx) + Math.round(py + dy)) & 1) === 0) {
                  plotPx(grid, px + dx, py + dy, col);
                }
              }
            }
          }
        }
      } else if (mod.type === 'particles') {
        const total = Math.max(6, Math.round(12 + density * 36));
        for (let i = 0; i < total; i++) {
          const life = ((i / total) + phase * speed) % 1;
          const a = hash2d(i, 3, mod.seed) * Math.PI * 2;
          const r = (0.15 + life * (0.9 + dispFactor * 0.65)) * radius * ampMul;
          const drift = Math.sin(life * 6 + i) * chaos * radius * 0.24;
          const px = cx + Math.cos(a) * r * widthMul + Math.cos(angleRad) * drift;
          const py = cy + Math.sin(a) * r + Math.sin(angleRad) * drift;
          const col = life < 0.35 ? mod.colorCore : life < 0.7 ? mod.colorMid : mod.colorEdge;
          plotPx(grid, px, py, col);
          if (intensity > 0.68 && i % 3 === 0) {
            plotPx(grid, px + 1, py, mod.colorMid);
          }
        }
      } else if (mod.type === 'fragments') {
        const chunkCount = Math.max(4, Math.round(5 + density * 11));
        for (let i = 0; i < chunkCount; i++) {
          const life = ((i / chunkCount) * 0.35 + phase * speed) % 1;
          const a = angleRad + (hash2d(i, 19, mod.seed) - 0.5) * (1.8 + dispFactor * 2.2);
          const v0 = radius * (0.85 + hash2d(i, 23, mod.seed) * 0.85) * ampMul;
          const fx = cx + Math.cos(a) * v0 * life * widthMul;
          const fy = cy + Math.sin(a) * v0 * life + life * life * radius * 0.85;
          const sz = Math.max(1.2, (1.2 + hash2d(i, 29, mod.seed) * 2.4) * (mod.scale / 100));
          drawDisk(grid, fx, fy, sz, mod.colorMid);
          plotPx(grid, fx - sz * 0.4, fy - sz * 0.4, mod.colorCore);
          plotPx(grid, fx + sz * 0.4, fy + sz * 0.4, mod.colorEdge);
        }
        addCrispOutline(grid, '#141218');
      } else if (mod.type === 'sparks') {
        const total = Math.max(4, Math.round(6 + density * 22));
        for (let i = 0; i < total; i++) {
          const life = ((i / total) + phase * speed * 1.2) % 1;
          const a = angleRad + (hash2d(i, 7, mod.seed) - 0.5) * (1.3 + dispFactor * 2.4);
          const dist = (0.15 + life * 1.25) * radius * ampMul;
          const sx = cx + Math.cos(a) * dist * widthMul;
          const sy = cy + Math.sin(a) * dist;
          const tail = (1.5 + intensity * 3.5) * Math.max(0.7, ampMul);
          drawLinePx(grid, sx, sy, sx - Math.cos(a) * tail, sy - Math.sin(a) * tail, life < 0.45 ? mod.colorCore : mod.colorMid, 1);
          plotPx(grid, sx - Math.cos(a) * (tail + 1), sy - Math.sin(a) * (tail + 1), mod.colorEdge);
        }
      } else if (mod.type === 'lightning') {
        const bolts = Math.max(1, Math.round(1 + density * 5));
        for (let b = 0; b < bolts; b++) {
          let bx = cx;
          let by = cy;
          const baseA = angleRad + (b - (bolts - 1) / 2) * (0.45 + dispFactor * 0.5);
          const segs = shapeMode === 'sharp' ? 8 : 6;
          const step = (radius * 1.35 * ampMul) / segs;
          for (let s = 0; s < segs; s++) {
            const nx = bx + Math.cos(baseA + (rng() - 0.5) * (0.9 + chaos)) * step * widthMul;
            const ny = by + Math.sin(baseA + (rng() - 0.5) * (0.9 + chaos)) * step;
            drawLinePx(grid, bx, by, nx, ny, mod.colorEdge, 2);
            drawLinePx(grid, bx, by, nx, ny, s < 3 ? mod.colorCore : mod.colorMid, 1);
            bx = nx;
            by = ny;
          }
        }
      } else if (mod.type === 'waves') {
        const rings = Math.max(1, Math.round(1 + density * 2.5));
        for (let rIdx = 0; rIdx < rings; rIdx++) {
          const prog = ((rIdx / rings) + phase * speed) % 1;
          const ringRx = Math.max(2, prog * radius * 1.25 * widthMul);
          const ringRy = Math.max(2, prog * radius * 1.25 * ampMul * (shapeMode === 'ring' ? 1 : 0.42));
          const thickness = Math.max(1, (1 - prog * 0.6) * (1.2 + intensity * 1.8));
          const steps = Math.max(24, Math.ceil(Math.max(ringRx, ringRy) * 7));
          for (let s = 0; s < steps; s++) {
            const a = (s / steps) * Math.PI * 2;
            const wobble = Math.sin(a * 4 + phase * 6) * chaos * 2.2;
            const px = cx + Math.cos(a) * (ringRx + wobble);
            const py = cy + Math.sin(a) * (ringRy + wobble * 0.45);
            plotPx(grid, px, py, prog < 0.35 ? mod.colorCore : prog < 0.72 ? mod.colorMid : mod.colorEdge);
            if (thickness > 1.6) {
              plotPx(grid, cx + Math.cos(a) * (ringRx + wobble - 1), cy + Math.sin(a) * (ringRy + wobble * 0.45 - 1), mod.colorMid);
            }
          }
        }
      } else if (mod.type === 'smear') {
        const smearFrames = synthesizeSmearFrames(
          {
            enabled: true,
            mode: shapeMode === 'ring' ? 'radial' : 'curved',
            thickness: Math.max(2, Math.round((3 + intensity * 5) * widthMul)),
            length: Math.min(100, Math.round(mod.scale * 0.75 * ampMul)),
            directionDeg: mod.angleDeg,
            curvature: Math.round(35 + chaos * 45),
            intensity: mod.intensity,
            strokeCount: Math.max(2, Math.round(2 + density * 4)),
            taper: true,
            colors: [mod.colorCore, mod.colorMid, mod.colorEdge],
            seed: mod.seed,
          },
          count,
          w,
          h
        );
        const sf = smearFrames[f];
        if (sf) {
          for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
              if (sf[y][x]) grid[y][x] = sf[y][x];
            }
          }
        }
      } else if (mod.type === 'fluid') {
        const blobCount = Math.max(8, Math.round(10 + density * 18));
        for (let i = 0; i < blobCount; i++) {
          const life = ((i / blobCount) + phase * speed) % 1;
          const a = angleRad + (hash2d(i, 41, mod.seed) - 0.5) * (1.2 + dispFactor * 1.6);
          const dist = (0.1 + life * 0.95) * radius * ampMul;
          const fx = cx + Math.cos(a) * dist * widthMul;
          const fy = cy + Math.sin(a) * dist + life * life * radius * 0.65;
          const br = Math.max(1.5, radius * (0.12 + (1 - life) * 0.16));
          drawDisk(grid, fx, fy, br, mod.colorEdge);
          drawDisk(grid, fx - 0.4, fy - 0.4, br * 0.65, mod.colorMid);
          if (i % 2 === 0) plotPx(grid, fx - br * 0.35, fy - br * 0.45, mod.colorCore);
        }
      } else if (mod.type === 'aura_shell') {
        const halfH = Math.max(5, h * 0.4 * (mod.scale / 100) * ampMul);
        const baseW = Math.max(4, w * 0.3 * (mod.scale / 100) * widthMul);
        for (let y = 0; y < h; y++) {
          const ny = (y - (cy + halfH * 0.65)) / Math.max(4, halfH * 1.65); // -1 (top) .. 0 (bottom)
          if (ny < -1.05 || ny > 0.15) continue;
          const upProg = Math.max(0, Math.min(1, -ny));
          // Tapered anime aura silhouette
          const wFactor =
            shapeMode === 'spiral'
              ? 0.8 + 0.25 * Math.sin(upProg * 8 - phase * 6 * speed)
              : upProg < 0.25
              ? 0.75 + upProg
              : 1.0 - (upProg - 0.25) * 0.65;
          const localHalfW = Math.max(2, baseW * wFactor);
          for (let x = 0; x < w; x++) {
            const dx = (x - cx) / localHalfW;
            const n = smoothNoise(x * 0.2, y * 0.16 + phase * 5.2 * speed, mod.seed);
            const flameFlicker = (n - 0.45) * (0.45 + chaos * 0.85);
            const shellDist = Math.abs(Math.abs(dx) - (0.68 + flameFlicker * 0.32));
            const inside = Math.abs(dx) < 0.95 + flameFlicker * 0.4;
            if (!inside) continue;
            const edgeVal = (1 - shellDist * 2.2) * (0.65 + intensity * 0.5) * (1 - upProg * 0.35);
            if (edgeVal > 0.72) grid[y][x] = mod.colorCore;
            else if (edgeVal > 0.44) grid[y][x] = mod.colorMid;
            else if (edgeVal > 0.2 && ((x + y) & 1) === 0) grid[y][x] = mod.colorEdge;
          }
        }
      } else if (mod.type === 'wind_streams') {
        const streams = Math.max(3, Math.round(4 + density * 9));
        for (let i = 0; i < streams; i++) {
          const life = ((i / streams) + phase * speed * 1.1) % 1;
          const baseOffset = (hash2d(i, 61, mod.seed) - 0.5) * radius * 1.9 * widthMul;
          const perpX = -Math.sin(angleRad);
          const perpY = Math.cos(angleRad);
          const len = radius * (0.7 + hash2d(i, 62, mod.seed) * 0.8) * ampMul;
          const startShift = (life - 0.5) * radius * 1.4;
          const steps = Math.max(10, Math.ceil(len));
          for (let s = 0; s <= steps; s++) {
            const u = s / steps;
            const sway = Math.sin(u * Math.PI * 2 + phase * 6 + i) * (1.8 + chaos * 4.5);
            const px = cx + Math.cos(angleRad) * (startShift + (u - 0.5) * len) + perpX * (baseOffset + sway);
            const py = cy + Math.sin(angleRad) * (startShift + (u - 0.5) * len) + perpY * (baseOffset + sway);
            const col = u > 0.35 && u < 0.7 ? mod.colorCore : u > 0.15 && u < 0.85 ? mod.colorMid : mod.colorEdge;
            plotPx(grid, px, py, col);
            if (intensity > 0.65 && u > 0.3 && u < 0.7) {
              plotPx(grid, px + perpX, py + perpY, mod.colorMid);
            }
          }
        }
      } else if (mod.type === 'distortion') {
        const bands = Math.max(2, Math.round(3 + density * 5));
        for (let b = 0; b < bands; b++) {
          const prog = ((b / bands) + phase * speed * 0.9) % 1;
          const rX = Math.max(3, radius * (0.35 + prog * 1.05) * widthMul);
          const rY = rX * (0.72 + (b % 2) * 0.35) * ampMul;
          const steps = Math.max(20, Math.ceil(Math.max(rX, rY) * 6));
          for (let s = 0; s < steps; s++) {
            const a = (s / steps) * Math.PI * 2;
            const shimmer = Math.sin(a * 6 + phase * 8 + b) * (1 + chaos * 2.4);
            const px = cx + Math.cos(a) * (rX + shimmer);
            const py = cy + Math.sin(a) * (rY + shimmer * 0.8);
            if (((Math.round(px) + Math.round(py) + f) & 1) === 0) {
              plotPx(grid, px, py, prog < 0.4 ? mod.colorCore : prog < 0.75 ? mod.colorMid : mod.colorEdge);
            }
          }
        }
      } else if (mod.type === 'ground_spikes') {
        const spikeCount = Math.max(3, Math.round(3 + density * 5));
        const groundY = Math.min(h - 2, Math.round(cy + radius * 0.65));
        // Ground crack strip
        for (let x = Math.max(1, Math.round(cx - radius * 1.1 * widthMul)); x < Math.min(w - 1, Math.round(cx + radius * 1.1 * widthMul)); x++) {
          const j = Math.round((hash2d(x, 71, mod.seed) - 0.5) * 2);
          plotPx(grid, x, groundY + j, mod.colorEdge);
          plotPx(grid, x, groundY + j - 1, mod.colorMid);
        }
        for (let i = 0; i < spikeCount; i++) {
          const stagger = i / Math.max(1, spikeCount);
          const emerge = count === 1 ? 1 : Math.max(0.15, Math.min(1, (phase * 1.65 - stagger * 0.45) * speed));
          const sx = cx + (i - (spikeCount - 1) / 2) * ((radius * 1.6 * widthMul) / Math.max(1, spikeCount - 1));
          const maxH = radius * (0.85 + hash2d(i, 73, mod.seed) * 0.75) * emerge * ampMul;
          const baseHalfW = Math.max(1.5, (radius * 0.24) * (0.7 + hash2d(i, 75, mod.seed) * 0.5) * widthMul);
          const lean = (hash2d(i, 77, mod.seed) - 0.5) * (0.4 + chaos * 0.7) * maxH;
          const steps = Math.max(4, Math.ceil(maxH));
          for (let s = 0; s <= steps; s++) {
            const u = s / steps;
            const py = groundY - u * maxH;
            const pxCenter = sx + lean * u * u;
            const halfW = Math.max(0.5, baseHalfW * (1 - u * 0.92));
            for (let dx = -Math.ceil(halfW); dx <= Math.ceil(halfW); dx++) {
              const col = dx < -halfW * 0.25 ? mod.colorCore : dx > halfW * 0.3 ? mod.colorEdge : mod.colorMid;
              plotPx(grid, pxCenter + dx, py, col);
            }
          }
        }
        addCrispOutline(grid, '#141218');
      } else if (mod.type === 'dust_cloud') {
        const puffs = Math.max(5, Math.round(6 + density * 14));
        for (let i = 0; i < puffs; i++) {
          const life = ((i / puffs) + phase * speed) % 1;
          const spread = (hash2d(i, 83, mod.seed) - 0.5) * radius * 2.1 * widthMul;
          const px = cx + spread * (0.35 + life * 0.85);
          const py = cy + radius * 0.4 - life * radius * (0.85 + chaos * 0.4) * ampMul;
          const pr = Math.max(1.2, radius * (0.12 + life * 0.22));
          for (let dy = -Math.ceil(pr); dy <= Math.ceil(pr); dy++) {
            for (let dx = -Math.ceil(pr); dx <= Math.ceil(pr); dx++) {
              const nd = Math.hypot(dx, dy) / pr;
              if (nd <= 1 && (nd < 0.65 || ((Math.round(px + dx) + Math.round(py + dy)) & 1) === 0)) {
                const col = nd < 0.35 ? mod.colorCore : nd < 0.7 ? mod.colorMid : mod.colorEdge;
                plotPx(grid, px + dx, py + dy, col);
              }
            }
          }
        }
      }

      byModule.push({
        moduleId: mod.id,
        name: mod.name,
        blendMode: mod.blendMode,
        pixels: grid,
      });

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (grid[y][x]) merged[y][x] = grid[y][x];
        }
      }
    }

    results.push({ merged, byModule });
  }

  return results;
}

// =========================================================
// 2. PARTICLE SYSTEM (10 PIXEL-ART TEMPLATES)
// =========================================================
export interface ParticleTemplateMeta {
  id: FxParticleTemplateId;
  label: string;
  desc: string;
  defaults: Partial<FxParticleEmitterConfig>;
}

export const PARTICLE_TEMPLATES: ParticleTemplateMeta[] = [
  { id: 'sparks', label: 'Chispas', desc: 'Estelas brillantes balísticas', defaults: { count: 36, size: 2, speed: 125, directionDeg: 270, spreadDeg: 140, gravity: 45, lifetime: 80, colors: ['#ffffff', '#fde047', '#f97316'] } },
  { id: 'ash', label: 'Cenizas', desc: 'Flotación lenta con deriva térmica', defaults: { count: 40, size: 1, speed: 45, directionDeg: 260, spreadDeg: 95, gravity: -20, lifetime: 95, colors: ['#e2e8f0', '#94a3b8', '#475569'] } },
  { id: 'rocks', label: 'Rocas', desc: 'Piedras pesadas con gravedad fuerte', defaults: { count: 18, size: 4, speed: 105, directionDeg: 270, spreadDeg: 120, gravity: 88, lifetime: 85, colors: ['#d6d3d1', '#78716c', '#292524'] } },
  { id: 'fragments', label: 'Fragmentos', desc: 'Esquirlas angulares de explosión', defaults: { count: 28, size: 3, speed: 135, directionDeg: 270, spreadDeg: 220, gravity: 62, lifetime: 78, colors: ['#fef3c7', '#d97706', '#57534e'] } },
  { id: 'metal_shards', label: 'Trozos Metálicos', desc: 'Chatarra brillante con destellos', defaults: { count: 24, size: 3, speed: 130, directionDeg: 315, spreadDeg: 110, gravity: 75, lifetime: 82, colors: ['#f8fafc', '#94a3b8', '#334155'] } },
  { id: 'leaves', label: 'Hojas', desc: 'Planeo orgánico oscilante al viento', defaults: { count: 22, size: 3, speed: 55, directionDeg: 15, spreadDeg: 80, gravity: 18, lifetime: 98, colors: ['#bbf7d0', '#22c55e', '#15803d'] } },
  { id: 'sand', label: 'Arena', desc: 'Nube fina y ráfagas de granos', defaults: { count: 65, size: 1, speed: 95, directionDeg: 0, spreadDeg: 55, gravity: 28, lifetime: 75, colors: ['#fef3c7', '#eab308', '#a16207'] } },
  { id: 'crystals', label: 'Cristales', desc: 'Prismas geométricos luminosos', defaults: { count: 22, size: 3, speed: 90, directionDeg: 270, spreadDeg: 180, gravity: 35, lifetime: 88, colors: ['#f0f9ff', '#38bdf8', '#4f46e5'] } },
  { id: 'energy', label: 'Energía', desc: 'Orbes y motas Ki ascendentes', defaults: { count: 42, size: 2, speed: 85, directionDeg: 270, spreadDeg: 360, gravity: -32, lifetime: 90, colors: ['#ffffff', '#22d3ee', '#7c3aed'] } },
  { id: 'smoke', label: 'Humo', desc: 'Bocanadas suaves que se expanden', defaults: { count: 24, size: 5, speed: 55, directionDeg: 270, spreadDeg: 70, gravity: -28, lifetime: 95, colors: ['#e2e8f0', '#94a3b8', '#334155'] } },
];

export const DEFAULT_PARTICLE_CONFIG: FxParticleEmitterConfig = {
  enabled: true,
  template: 'sparks',
  count: 36,
  size: 2,
  sizeVariance: 45,
  speed: 120,
  directionDeg: 270,
  spreadDeg: 140,
  gravity: 48,
  lifetime: 85,
  originX: 50,
  originY: 62,
  colors: ['#ffffff', '#fde047', '#f97316'],
  seed: 6102,
};

export function synthesizeParticleFrames(
  cfg: FxParticleEmitterConfig,
  frameCount: number,
  width: number,
  height: number
): (string | null)[][][] {
  const w = Math.max(12, Math.min(256, Math.round(width)));
  const h = Math.max(12, Math.min(256, Math.round(height)));
  const count = Math.max(1, Math.min(32, Math.round(frameCount)));
  const minDim = Math.min(w, h);
  const ox = (cfg.originX / 100) * w;
  const oy = (cfg.originY / 100) * h;
  const dirRad = (cfg.directionDeg * Math.PI) / 180;
  const spreadRad = (cfg.spreadDeg * Math.PI) / 180;
  const lifeLimit = Math.max(0.2, cfg.lifetime / 100);
  const speedScale = (cfg.speed / 100) * minDim * 0.55;
  const gravScale = (cfg.gravity / 100) * minDim * 0.65;

  const frames: (string | null)[][][] = [];

  for (let f = 0; f < count; f++) {
    const grid = createBlankFxGrid(w, h);
    const phase = count === 1 ? 0.35 : f / count;

    for (let i = 0; i < cfg.count; i++) {
      const r1 = hash2d(i, 1, cfg.seed);
      const r2 = hash2d(i, 2, cfg.seed);
      const r3 = hash2d(i, 3, cfg.seed);
      const r4 = hash2d(i, 4, cfg.seed);

      const tRaw = (phase + r1 * 0.9) % 1;
      if (tRaw > lifeLimit) continue;
      const t = tRaw / lifeLimit;

      const angle = dirRad + (r2 - 0.5) * spreadRad;
      const v = speedScale * (0.45 + r3 * 0.8);
      const sway =
        cfg.template === 'leaves' || cfg.template === 'ash'
          ? Math.sin(t * Math.PI * 4 + i * 1.7) * minDim * 0.08
          : 0;

      const px = ox + Math.cos(angle) * v * t + sway;
      const py = oy + Math.sin(angle) * v * t + 0.5 * gravScale * t * t;

      const sizeJitter = 1 + (r4 - 0.5) * (cfg.sizeVariance / 100);
      const sz = Math.max(1, Math.round(cfg.size * sizeJitter * (cfg.template === 'smoke' ? 0.7 + t * 0.9 : 1 - t * 0.35)));
      const col = t < 0.3 ? cfg.colors[0] : t < 0.7 ? cfg.colors[1] : cfg.colors[2];

      if (cfg.template === 'sparks') {
        const vx = Math.cos(angle) * v;
        const vy = Math.sin(angle) * v + gravScale * t;
        const vLen = Math.max(1, Math.hypot(vx, vy));
        const tail = Math.max(1, sz * 1.6);
        drawLinePx(grid, px, py, px - (vx / vLen) * tail, py - (vy / vLen) * tail, col, 1);
        plotPx(grid, px, py, cfg.colors[0]);
      } else if (cfg.template === 'crystals' || cfg.template === 'metal_shards') {
        // Diamond / shard shape
        const r = Math.max(1, Math.floor(sz / 2));
        for (let dy = -r; dy <= r; dy++) {
          for (let dx = -r; dx <= r; dx++) {
            if (Math.abs(dx) + Math.abs(dy) <= r) {
              plotPx(grid, px + dx, py + dy, dy < 0 ? cfg.colors[0] : col);
            }
          }
        }
      } else if (cfg.template === 'leaves') {
        plotPx(grid, px, py, col);
        plotPx(grid, px + 1, py, cfg.colors[1]);
        if (sz >= 2) plotPx(grid, px, py + 1, cfg.colors[2]);
      } else if (cfg.template === 'smoke') {
        drawDisk(grid, px, py, sz * 0.65, col);
      } else if (cfg.template === 'rocks' || cfg.template === 'fragments') {
        drawDisk(grid, px, py, Math.max(0.8, sz * 0.55), col);
        if (sz >= 2) {
          plotPx(grid, px - 1, py - 1, cfg.colors[0]);
          plotPx(grid, px + 1, py + 1, cfg.colors[2]);
        }
      } else {
        drawDisk(grid, px, py, Math.max(0.6, sz * 0.45), col);
      }
    }

    if (cfg.template === 'rocks' || cfg.template === 'fragments' || cfg.template === 'metal_shards') {
      addCrispOutline(grid, '#141218');
    }
    frames.push(grid);
  }

  return frames;
}

// =========================================================
// 3. ROCKS, DEBRIS, DESTRUCTIBLE BLOCKS & CLUSTERS
// =========================================================
export const ROCK_KIND_META: { id: FxRockPieceKind; label: string; colors: [string, string, string] }[] = [
  { id: 'rock', label: 'Roca', colors: ['#78716c', '#d6d3d1', '#292524'] },
  { id: 'spike', label: 'Púa Emergente', colors: ['#78716c', '#e7e5e4', '#1c1917'] },
  { id: 'pillar', label: 'Pilar de Roca', colors: ['#64748b', '#cbd5e1', '#1e293b'] },
  { id: 'fragment', label: 'Fragmento / Esquirla', colors: ['#a8a29e', '#fef3c7', '#44403c'] },
  { id: 'ground_crack', label: 'Suelo / Grieta', colors: ['#78350f', '#d97706', '#291508'] },
  { id: 'debris', label: 'Escombro', colors: ['#64748b', '#cbd5e1', '#1e293b'] },
  { id: 'ground_chunk', label: 'Trozo de Suelo', colors: ['#92400e', '#f59e0b', '#451a03'] },
  { id: 'brick', label: 'Ladrillo', colors: ['#b91c1c', '#f87171', '#450a0a'] },
  { id: 'block', label: 'Bloque Destructible', colors: ['#475569', '#94a3b8', '#0f172a'] },
  { id: 'crystal_chunk', label: 'Bloque Cristal', colors: ['#0284c7', '#bae6fd', '#1e1b4b'] },
];

export const DEFAULT_ROCK_CLUSTERS: FxRockCluster[] = [
  {
    id: 'cluster-main',
    name: 'Cúmulo Principal',
    offsetX: 0,
    offsetY: 0,
    scale: 100,
    rotationDeg: 0,
    burstSpeed: 38,
    gravity: 45,
  },
];

export const DEFAULT_ROCK_PIECES: FxRockPiece[] = [
  { id: 'rp-1', name: 'Roca Central', kind: 'rock', x: 50, y: 54, size: 11, aspect: 1.15, rotationDeg: 14, deform: 38, colorPrimary: '#78716c', colorHighlight: '#d6d3d1', colorShadow: '#292524', outline: true, clusterId: 'cluster-main', seed: 101 },
  { id: 'rp-2', name: 'Escombro Izq', kind: 'debris', x: 34, y: 46, size: 7, aspect: 0.85, rotationDeg: 320, deform: 55, colorPrimary: '#64748b', colorHighlight: '#cbd5e1', colorShadow: '#1e293b', outline: true, clusterId: 'cluster-main', seed: 202 },
  { id: 'rp-3', name: 'Trozo Suelo Der', kind: 'ground_chunk', x: 67, y: 58, size: 8, aspect: 1.35, rotationDeg: 28, deform: 45, colorPrimary: '#92400e', colorHighlight: '#f59e0b', colorShadow: '#451a03', outline: true, clusterId: 'cluster-main', seed: 303 },
  { id: 'rp-4', name: 'Ladrillo Alto', kind: 'brick', x: 48, y: 34, size: 6, aspect: 1.5, rotationDeg: 210, deform: 18, colorPrimary: '#b91c1c', colorHighlight: '#f87171', colorShadow: '#450a0a', outline: true, clusterId: 'cluster-main', seed: 404 },
];

export function createRandomRockPiece(
  kind: FxRockPieceKind,
  clusterId: string | null,
  seed: number
): FxRockPiece {
  const rng = mulberry32(seed);
  const meta = ROCK_KIND_META.find((k) => k.id === kind) || ROCK_KIND_META[0];
  return {
    id: `rp-${Date.now()}-${Math.floor(rng() * 9999)}`,
    name: `${meta.label} #${Math.floor(1 + rng() * 99)}`,
    kind,
    x: Math.round(24 + rng() * 52),
    y: Math.round(26 + rng() * 48),
    size: Math.round(5 + rng() * 9),
    aspect: Math.round((kind === 'brick' ? 1.45 : 0.75 + rng() * 0.75) * 100) / 100,
    rotationDeg: Math.round(rng() * 360),
    deform: Math.round(kind === 'block' || kind === 'brick' ? 8 + rng() * 18 : 28 + rng() * 52),
    colorPrimary: meta.colors[0],
    colorHighlight: meta.colors[1],
    colorShadow: meta.colors[2],
    outline: true,
    clusterId,
    seed: Math.floor(rng() * 100000),
  };
}

export function synthesizeRocksFrames(
  pieces: FxRockPiece[],
  clusters: FxRockCluster[],
  frameCount: number,
  width: number,
  height: number
): (string | null)[][][] {
  const w = Math.max(12, Math.min(256, Math.round(width)));
  const h = Math.max(12, Math.min(256, Math.round(height)));
  const count = Math.max(1, Math.min(32, Math.round(frameCount)));
  const clusterMap = new Map(clusters.map((c) => [c.id, c]));
  const frames: (string | null)[][][] = [];

  for (let f = 0; f < count; f++) {
    const grid = createBlankFxGrid(w, h);
    const phase = count === 1 ? 0 : f / Math.max(1, count - 1);

    for (const piece of pieces) {
      const cluster = piece.clusterId ? clusterMap.get(piece.clusterId) : null;
      const cScale = cluster ? cluster.scale / 100 : 1;
      const cRotRad = cluster ? (cluster.rotationDeg * Math.PI) / 180 : 0;

      // Base position relative to center (50,50) when inside a cluster
      let relX = piece.x - 50;
      let relY = piece.y - 50;
      if (cluster) {
        const rx = relX * Math.cos(cRotRad) - relY * Math.sin(cRotRad);
        const ry = relX * Math.sin(cRotRad) + relY * Math.cos(cRotRad);
        relX = rx * cScale + cluster.offsetX;
        relY = ry * cScale + cluster.offsetY;

        // Dynamic burst / emerge + gravity animation across frames
        if (count > 1 && cluster.emergeMode) {
          const stagger = piece.emergeOrder ?? 0;
          const speedFactor = 0.65 + (cluster.burstSpeed / 100) * 1.4;
          const prog = Math.max(0, Math.min(1, (phase * 1.45 - stagger * 0.45) * speedFactor));
          if (piece.kind === 'spike' || piece.kind === 'pillar') {
            // Slide upward from beneath ground
            relY += (1 - prog) * 32;
          } else if (piece.kind === 'fragment' || piece.kind === 'rock' || piece.kind === 'debris') {
            const burstAngle = -Math.PI * 0.5 + (hash2d(piece.seed, 1, 7) - 0.5) * 1.5;
            const dist = prog * (14 + cluster.burstSpeed * 0.35);
            relX += Math.cos(burstAngle) * dist;
            relY += Math.sin(burstAngle) * dist + (cluster.gravity / 100) * 28 * prog * prog;
          }
        } else if (count > 1 && (cluster.burstSpeed > 0 || cluster.gravity !== 0)) {
          const burstAngle = Math.atan2(relY - 4, relX + (hash2d(piece.seed, 1, 7) - 0.5) * 6);
          const burstDist = (cluster.burstSpeed / 100) * 32 * phase;
          relX += Math.cos(burstAngle) * burstDist;
          relY += Math.sin(burstAngle) * burstDist + (cluster.gravity / 100) * 38 * phase * phase;
        }
      }

      const cx = ((50 + relX) / 100) * w;
      const cy = ((50 + relY) / 100) * h;
      const rx = Math.max(1.5, piece.size * 0.5 * piece.aspect * cScale);
      const ry = Math.max(1.5, piece.size * 0.5 * cScale);
      const spinMult = cluster?.emergeMode && (piece.kind === 'spike' || piece.kind === 'pillar' || piece.kind === 'ground_crack') ? 0 : 2.2;
      const rot = ((piece.rotationDeg + (cluster ? cluster.rotationDeg : 0) + phase * (cluster?.burstSpeed || 0) * spinMult) * Math.PI) / 180;
      const cosR = Math.cos(rot);
      const sinR = Math.sin(rot);
      const maxR = Math.ceil(Math.max(rx, ry) * 1.65);
      const isBoxy = piece.kind === 'brick' || piece.kind === 'block';
      const isCrystal = piece.kind === 'crystal_chunk';
      const isSpike = piece.kind === 'spike';
      const isPillar = piece.kind === 'pillar';
      const isFragment = piece.kind === 'fragment';
      const isGroundCrack = piece.kind === 'ground_crack';
      const deformNorm = piece.deform / 100;
      const curveBend = ((piece.curvature || 0) / 100) * 0.85;

      const pieceGrid = createBlankFxGrid(w, h);

      for (let dy = -maxR; dy <= maxR; dy++) {
        for (let dx = -maxR; dx <= maxR; dx++) {
          const lx = dx * cosR + dy * sinR;
          const ly = -dx * sinR + dy * cosR;
          const nx = lx / rx;
          const ny = ly / ry;
          const ang = Math.atan2(ny, nx);
          const edgeNoise =
            (Math.sin(ang * 3 + piece.seed) * 0.16 +
              Math.cos(ang * 5 - piece.seed * 0.7) * 0.12 +
              (hash2d(Math.round(ang * 4), piece.seed, 13) - 0.5) * 0.14) *
            deformNorm;

          let distMetric: number;
          if (isSpike) {
            // Tapered triangular spike pointing upward (-ny) with optional curvature
            const upT = Math.max(0, Math.min(1, (1 - ny) * 0.5));
            const bendX = nx - curveBend * upT * upT;
            const allowedHalfW = Math.max(0.06, (1 - upT) * 1.05);
            distMetric =
              ny > 1 || ny < -1
                ? 2
                : Math.abs(bendX) / allowedHalfW + edgeNoise * 0.4;
          } else if (isPillar) {
            // Tall faceted stone pillar with beveled top
            const upT = Math.max(0, Math.min(1, (1 - ny) * 0.5));
            const bendX = nx - curveBend * upT * upT * 0.7;
            const topBevel = ny < -0.75 ? (-0.75 - ny) * 1.8 : 0;
            distMetric = Math.max(Math.abs(bendX) + topBevel, Math.abs(ny)) + edgeNoise * 0.35;
          } else if (isFragment) {
            // Sharp triangular shard
            distMetric = Math.abs(nx) * 1.35 + (ny + 0.35) * 0.75 + Math.abs(ny - 0.1) * 0.45 + edgeNoise * 0.5;
          } else if (isGroundCrack) {
            // Wide fissured ground slab
            const slab = Math.max(Math.abs(nx), Math.abs(ny) * 2.2) + edgeNoise * 0.45;
            const crackLine = Math.abs(Math.sin(lx * 0.45 + piece.seed) * 0.35 - ny) < 0.12;
            distMetric = crackLine && Math.abs(nx) < 0.75 ? 1.5 : slab;
          } else if (isBoxy) {
            distMetric = Math.max(Math.abs(nx), Math.abs(ny)) + edgeNoise * 0.45;
          } else if (isCrystal) {
            distMetric = Math.abs(nx) * 1.15 + Math.abs(ny) * 0.85 + edgeNoise * 0.35;
          } else {
            distMetric = Math.hypot(nx, ny) + edgeNoise;
          }

          if (distMetric <= 1) {
            // Top-left directional lighting + subtle crack lines
            const lightVal = -(dx + dy) / Math.max(2, maxR * 1.1);
            const crackNoise = smoothNoise((lx + 12) * 0.45, (ly + 12) * 0.45, piece.seed + 55);
            let col = piece.colorPrimary;
            if (lightVal > 0.22) col = piece.colorHighlight;
            else if (lightVal < -0.2 || (crackNoise < 0.22 && deformNorm > 0.25)) col = piece.colorShadow;
            plotPx(pieceGrid, cx + dx, cy + dy, col);
          }
        }
      }

      if (piece.outline) {
        addCrispOutline(pieceGrid, '#11131a');
      }

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (pieceGrid[y][x]) grid[y][x] = pieceGrid[y][x];
        }
      }
    }

    frames.push(grid);
  }

  return frames;
}

// =========================================================
// 4. SMEARS ENGINE (LINEAR, CURVED, RADIAL, MULTIPLE)
// =========================================================
export const DEFAULT_SMEAR_CONFIG: FxSmearConfig = {
  enabled: true,
  mode: 'curved',
  thickness: 6,
  length: 76,
  directionDeg: 330,
  curvature: 58,
  intensity: 88,
  strokeCount: 4,
  taper: true,
  colors: ['#ffffff', '#38bdf8', '#4f46e5'],
  seed: 8042,
};

export function synthesizeSmearFrames(
  cfg: FxSmearConfig,
  frameCount: number,
  width: number,
  height: number
): (string | null)[][][] {
  const w = Math.max(12, Math.min(256, Math.round(width)));
  const h = Math.max(12, Math.min(256, Math.round(height)));
  const count = Math.max(1, Math.min(32, Math.round(frameCount)));
  const minDim = Math.min(w, h);
  const cx = w * 0.5;
  const cy = h * 0.5;
  const dirRad = (cfg.directionDeg * Math.PI) / 180;
  const lenPx = (cfg.length / 100) * minDim * 0.82;
  const curveNorm = cfg.curvature / 100;
  const frames: (string | null)[][][] = [];

  for (let f = 0; f < count; f++) {
    const grid = createBlankFxGrid(w, h);
    const phase = count === 1 ? 0.5 : f / Math.max(1, count - 1);
    const headT = count === 1 ? 1 : Math.min(1, phase * 1.45 + 0.15);
    const tailT = count === 1 ? 0 : Math.max(0, phase * 1.35 - 0.35);

    if (cfg.mode === 'radial') {
      const rays = Math.max(3, cfg.strokeCount * 2);
      for (let i = 0; i < rays; i++) {
        const a = dirRad + (i / rays) * Math.PI * 2 + (hash2d(i, 2, cfg.seed) - 0.5) * 0.25;
        const r0 = minDim * (0.08 + tailT * 0.28);
        const r1 = r0 + lenPx * 0.58 * (0.65 + hash2d(i, 5, cfg.seed) * 0.45) * headT;
        const steps = Math.max(8, Math.ceil(r1 - r0));
        for (let s = 0; s <= steps; s++) {
          const u = s / steps;
          const rr = r0 + (r1 - r0) * u;
          const thick = cfg.taper ? Math.max(1, cfg.thickness * 0.5 * Math.sin(u * Math.PI)) : Math.max(1, cfg.thickness * 0.4);
          const col = u > 0.65 ? cfg.colors[0] : u > 0.3 ? cfg.colors[1] : cfg.colors[2];
          drawDisk(grid, cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, thick * 0.5, col);
        }
      }
    } else {
      const strokes = cfg.mode === 'multiple' ? Math.max(2, cfg.strokeCount) : cfg.mode === 'curved' ? Math.max(1, Math.min(6, cfg.strokeCount)) : 1;
      for (let k = 0; k < strokes; k++) {
        const spreadOffset = strokes === 1 ? 0 : (k - (strokes - 1) / 2) * Math.max(2.2, cfg.thickness * 0.65);
        const perpX = -Math.sin(dirRad);
        const perpY = Math.cos(dirRad);
        const halfL = lenPx * 0.5;
        const p0x = cx - Math.cos(dirRad) * halfL + perpX * spreadOffset;
        const p0y = cy - Math.sin(dirRad) * halfL + perpY * spreadOffset;
        const p2x = cx + Math.cos(dirRad) * halfL + perpX * spreadOffset;
        const p2y = cy + Math.sin(dirRad) * halfL + perpY * spreadOffset;
        const bend = cfg.mode === 'linear' ? 0 : curveNorm * lenPx * 0.55;
        const p1x = cx + perpX * (bend + spreadOffset * 1.15);
        const p1y = cy + perpY * (bend + spreadOffset * 1.15);

        const steps = Math.max(16, Math.ceil(lenPx * 1.6));
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          if (t < tailT || t > headT) continue;
          const localU = (t - tailT) / Math.max(0.05, headT - tailT);
          const inv = 1 - t;
          const bx = inv * inv * p0x + 2 * inv * t * p1x + t * t * p2x;
          const by = inv * inv * p0y + 2 * inv * t * p1y + t * t * p2y;

          const baseThick = cfg.thickness * (k === Math.floor(strokes / 2) ? 1 : 0.62);
          const env = cfg.taper ? Math.pow(Math.sin(localU * Math.PI), 0.72) : 1;
          const rad = Math.max(0.5, baseThick * 0.5 * env * (0.65 + (cfg.intensity / 100) * 0.45));

          drawDisk(grid, bx, by, rad, cfg.colors[2]);
          if (rad >= 1.1) drawDisk(grid, bx, by, rad * 0.68, cfg.colors[1]);
          if (localU > 0.35 && localU < 0.92) {
            drawDisk(grid, bx, by, Math.max(0.5, rad * 0.35), cfg.colors[0]);
          }
        }
      }
    }

    frames.push(grid);
  }

  return frames;
}

// =========================================================
// 5. REAL-TIME FLUID LAB ENGINE (CONTINUOUS 2D FLUID PHYSICS)
// =========================================================
export interface FluidTypeMeta {
  id: FxFluidType;
  label: string;
  desc: string;
  defaults: Partial<FxFluidConfig>;
}

export const FLUID_TYPE_PRESETS: FluidTypeMeta[] = [
  {
    id: 'water',
    label: 'Agua',
    desc: 'Fluido continuo ligero con espuma, tensión superficial y ondas',
    defaults: {
      density: 68,
      viscosity: 18,
      surfaceTension: 64,
      pressure: 66,
      turbulence: 36,
      speed: 112,
      inertia: 68,
      expansion: 58,
      contraction: 38,
      foam: 74,
      ripple: 68,
      colors: ['#f0f9ff', '#67e8f9', '#0284c7', '#0c4a6e'],
    },
  },
  {
    id: 'lava',
    label: 'Lava',
    desc: 'Magma espeso, alta tensión superficial e incandescente',
    defaults: {
      density: 88,
      viscosity: 82,
      surfaceTension: 86,
      pressure: 52,
      turbulence: 40,
      speed: 62,
      inertia: 84,
      expansion: 44,
      contraction: 68,
      foam: 58,
      ripple: 34,
      colors: ['#fef9c3', '#facc15', '#ea580c', '#7f1d1d'],
    },
  },
  {
    id: 'plasma',
    label: 'Plasma',
    desc: 'Fluido ionizado inestable con arcos, vórtices y alta presión',
    defaults: {
      density: 64,
      viscosity: 22,
      surfaceTension: 46,
      pressure: 80,
      turbulence: 74,
      speed: 126,
      inertia: 54,
      expansion: 72,
      contraction: 48,
      foam: 86,
      ripple: 84,
      colors: ['#ffffff', '#f5d0fe', '#d946ef', '#4a044e'],
    },
  },
  {
    id: 'liquid_energy',
    label: 'Energía líquida',
    desc: 'Energía fluida luminosa de baja gravedad y flujo elástico',
    defaults: {
      density: 62,
      viscosity: 26,
      surfaceTension: 54,
      pressure: 74,
      turbulence: 64,
      speed: 118,
      inertia: 64,
      expansion: 66,
      contraction: 52,
      foam: 84,
      ripple: 80,
      colors: ['#ffffff', '#22d3ee', '#818cf8', '#312e81'],
    },
  },
  {
    id: 'mud',
    label: 'Lodo',
    desc: 'Barro denso y pesado con fuerte cohesión y baja expansión',
    defaults: {
      density: 92,
      viscosity: 90,
      surfaceTension: 82,
      pressure: 34,
      turbulence: 18,
      speed: 52,
      inertia: 88,
      expansion: 32,
      contraction: 76,
      foam: 14,
      ripple: 20,
      colors: ['#d6d3d1', '#a16207', '#713f12', '#292524'],
    },
  },
  {
    id: 'blood',
    label: 'Sangre',
    desc: 'Fluido carmesí cohesivo con salpicaduras densas',
    defaults: {
      density: 78,
      viscosity: 42,
      surfaceTension: 72,
      gravity: 58,
      chaos: 28,
      pressure: 62,
      turbulence: 34,
      speed: 96,
      inertia: 72,
      expansion: 48,
      contraction: 56,
      foam: 24,
      ripple: 45,
      colors: ['#fecaca', '#ef4444', '#b91c1c', '#450a0a'],
    },
  },
  {
    id: 'acid',
    label: 'Ácido',
    desc: 'Líquido corrosivo efervescente con burbujas reactivas',
    defaults: {
      density: 70,
      viscosity: 32,
      surfaceTension: 58,
      gravity: 48,
      chaos: 46,
      pressure: 64,
      turbulence: 58,
      speed: 98,
      inertia: 60,
      expansion: 62,
      contraction: 44,
      foam: 82,
      ripple: 74,
      colors: ['#f7fee7', '#a3e635', '#16a34a', '#14532d'],
    },
  },
  {
    id: 'dense_smoke',
    label: 'Humo denso',
    desc: 'Nube volumétrica ascendente con expansión orgánica y turbulencia',
    defaults: {
      density: 76,
      viscosity: 48,
      surfaceTension: 22,
      gravity: -35,
      chaos: 52,
      pressure: 58,
      turbulence: 68,
      speed: 78,
      inertia: 72,
      expansion: 84,
      contraction: 26,
      foam: 45,
      ripple: 54,
      colors: ['#f8fafc', '#cbd5e1', '#64748b', '#1e293b'],
    },
  },
  {
    id: 'custom',
    label: 'Fluido personalizado',
    desc: 'Física y paleta completamente configurables manualmente',
    defaults: {
      density: 68,
      viscosity: 35,
      surfaceTension: 60,
      gravity: 50,
      chaos: 32,
      pressure: 60,
      turbulence: 44,
      speed: 100,
      inertia: 65,
      expansion: 56,
      contraction: 45,
      foam: 55,
      ripple: 55,
    },
  },
];

export const DEFAULT_FLUID_CONFIG: FxFluidConfig = {
  fluidType: 'water',
  emitterMode: 'splash',
  scalePreset: 'medium_stream',
  density: 68,
  viscosity: 18,
  surfaceTension: 64,
  gravity: 50,
  chaos: 32,
  pressure: 66,
  turbulence: 36,
  speed: 112,
  directionDeg: 270,
  inertia: 68,
  expansion: 58,
  contraction: 38,
  foam: 74,
  ripple: 68,
  colors: ['#f0f9ff', '#67e8f9', '#0284c7', '#0c4a6e'],
  seed: 5120,
};

export interface FluidSimParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  radius: number;
}

export interface FluidSimState {
  width: number;
  height: number;
  tick: number;
  particles: FluidSimParticle[];
  rngState: number;
}

function nextRand(state: FluidSimState): number {
  let a = (state.rngState + 0x6d2b79f5) | 0;
  state.rngState = a;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function getNormalizedFluidCfg(cfg: FxFluidConfig): FxFluidConfig {
  return {
    ...DEFAULT_FLUID_CONFIG,
    ...cfg,
    scalePreset: cfg.scalePreset || 'medium_stream',
    surfaceTension: typeof cfg.surfaceTension === 'number' ? cfg.surfaceTension : 60,
    gravity: typeof cfg.gravity === 'number' ? cfg.gravity : 50,
    chaos: typeof cfg.chaos === 'number' ? cfg.chaos : 32,
    inertia: typeof cfg.inertia === 'number' ? cfg.inertia : 65,
    expansion: typeof cfg.expansion === 'number' ? cfg.expansion : 55,
    contraction: typeof cfg.contraction === 'number' ? cfg.contraction : 42,
  };
}

export function createFluidSimState(cfg: FxFluidConfig, width: number, height: number): FluidSimState {
  const ncfg = getNormalizedFluidCfg(cfg);
  const w = Math.max(16, Math.min(384, Math.round(width)));
  const h = Math.max(16, Math.min(384, Math.round(height)));
  const state: FluidSimState = {
    width: w,
    height: h,
    tick: 0,
    particles: [],
    rngState: (ncfg.seed || 1337) >>> 0,
  };
  const initialCount = Math.max(28, Math.round(32 + (ncfg.density / 100) * 54));
  for (let i = 0; i < initialCount; i++) {
    spawnFluidParticle(state, ncfg, true);
  }
  return state;
}

/**
 * Non-destructively expands or resizes an active fluid simulation without wiping momentum or particles.
 */
export function resizeFluidSimState(
  state: FluidSimState,
  nextWidth: number,
  nextHeight: number
): FluidSimState {
  const nw = Math.max(16, Math.min(384, Math.round(nextWidth)));
  const nh = Math.max(16, Math.min(384, Math.round(nextHeight)));
  if (nw === state.width && nh === state.height) return state;

  const dx = (nw - state.width) * 0.5;
  const dy = (nh - state.height) * 0.5;
  for (const p of state.particles) {
    p.x += dx;
    p.y += dy;
  }
  state.width = nw;
  state.height = nh;
  return state;
}

function spawnFluidParticle(state: FluidSimState, cfg: FxFluidConfig, initial: boolean = false) {
  const { width: w, height: h } = state;
  const dirRad = (cfg.directionDeg * Math.PI) / 180;
  const minDim = Math.min(w, h);
  const expNorm = (cfg.expansion ?? 55) / 100;
  const conNorm = (cfg.contraction ?? 42) / 100;
  const speedMul = (cfg.speed / 100) * minDim * (0.042 + expNorm * 0.02);
  const r1 = nextRand(state);
  const r2 = nextRand(state);
  const r3 = nextRand(state);

  let x = w * 0.5;
  let y = cfg.fluidType === 'dense_smoke' ? h * 0.72 : h * 0.62;
  let vx = 0;
  let vy = 0;

  if (cfg.emitterMode === 'splash') {
    x = w * (0.44 + r1 * 0.12);
    y = h * (0.58 + r2 * 0.08);
    const a = dirRad + (r3 - 0.5) * (1.2 + expNorm * 1.15 - conNorm * 0.4);
    const sp = speedMul * (0.55 + r1 * 0.9);
    vx = Math.cos(a) * sp;
    vy = Math.sin(a) * sp;
  } else if (cfg.emitterMode === 'stream') {
    x = w * 0.2;
    y = h * (0.44 + (r1 - 0.5) * 0.09);
    const a = dirRad + (r2 - 0.5) * (0.18 + expNorm * 0.25);
    const sp = speedMul * (0.95 + r3 * 0.5);
    vx = Math.cos(a) * sp;
    vy = Math.sin(a) * sp;
  } else if (cfg.emitterMode === 'wave') {
    x = initial ? w * (0.14 + r1 * 0.72) : w * 0.12;
    y = h * (0.56 + Math.sin(x * 0.18) * 0.1 + (r2 - 0.5) * 0.09);
    vx = speedMul * (0.82 + r3 * 0.42);
    vy = -speedMul * 0.22 * Math.cos(r1 * Math.PI * 2);
  } else if (cfg.emitterMode === 'geyser') {
    x = w * (0.46 + (r1 - 0.5) * 0.08);
    y = h * 0.82;
    const a = -Math.PI * 0.5 + (r2 - 0.5) * (0.28 + expNorm * 0.32);
    const sp = speedMul * (1.08 + r3 * 0.65);
    vx = Math.cos(a) * sp;
    vy = Math.sin(a) * sp;
  } else {
    // pool
    x = w * (0.18 + r1 * 0.64);
    y = h * (0.62 + r2 * 0.18);
    vx = (r3 - 0.5) * speedMul * 0.5;
    vy = (r2 - 0.5) * speedMul * 0.22;
  }

  const scaleMul =
    cfg.scalePreset === 'small_drop' ? 0.72 : cfg.scalePreset === 'massive_torrent' ? 1.32 : 1;
  const chaosSpread = 1 + ((cfg.chaos ?? 32) / 100) * 0.9;
  const radius = Math.max(
    1.4,
    minDim * (0.048 + r3 * 0.032) * (0.68 + cfg.density / 185) * (0.85 + conNorm * 0.2) * scaleMul
  );
  vx *= 1 + (r2 - 0.5) * 0.35 * ((cfg.chaos ?? 32) / 100) * chaosSpread * 0.5;
  vy *= 1 + (r1 - 0.5) * 0.35 * ((cfg.chaos ?? 32) / 100) * chaosSpread * 0.5;

  state.particles.push({
    x,
    y,
    vx,
    vy,
    life: initial ? Math.floor(r1 * 18) : 0,
    maxLife: Math.round((34 + r2 * 30) * (cfg.scalePreset === 'small_drop' ? 0.8 : cfg.scalePreset === 'massive_torrent' ? 1.18 : 1)),
    radius,
  });
}

export function stepFluidSimulation(
  state: FluidSimState,
  rawCfg: FxFluidConfig,
  adaptiveExpand: boolean = false
): FluidSimState {
  const cfg = getNormalizedFluidCfg(rawCfg);
  const { width: w, height: h } = state;
  state.tick += 1;

  const inertiaNorm = Math.max(0.05, Math.min(1, cfg.inertia / 100));
  const expNorm = cfg.expansion / 100;
  const conNorm = cfg.contraction / 100;
  const tensionNorm = (cfg.surfaceTension ?? 60) / 100;
  const viscNorm = cfg.viscosity / 100;
  const chaosNorm = (cfg.chaos ?? 32) / 100;
  const gravityWeight = (cfg.gravity ?? 50) / 50; // 0 = weightless, 1 = normal weight, 2 = heavy, <0 = buoyant
  const scalePresetFactor =
    cfg.scalePreset === 'small_drop' ? 0.62 : cfg.scalePreset === 'massive_torrent' ? 1.48 : 1;
  const minDim = Math.min(w, h);

  // Higher inertia retains velocity longer; viscosity adds drag against sudden velocity deltas
  const velRetain = (0.76 + inertiaNorm * 0.21) * (1 - viscNorm * 0.16);
  const forceWeight = 1 - inertiaNorm * 0.58;

  let grav = minDim * (0.0085 + (cfg.density / 100) * 0.0075) * gravityWeight;
  if (cfg.fluidType === 'dense_smoke') {
    grav = minDim * (0.0055 + expNorm * 0.004) * (typeof rawCfg.gravity === 'number' ? gravityWeight : -1);
  } else if (cfg.fluidType === 'liquid_energy' || cfg.fluidType === 'plasma') {
    grav = minDim * 0.003 * gravityWeight;
  } else if (cfg.fluidType === 'lava' || cfg.fluidType === 'mud') {
    grav = minDim * (0.01 + (cfg.density / 100) * 0.006) * (1 - viscNorm * 0.35) * gravityWeight;
  }

  const turbAmt = ((cfg.turbulence / 100) + chaosNorm * 0.65) * minDim * 0.013;
  const pressurePush = (cfg.pressure / 100) * (0.22 + expNorm * 0.24) * (cfg.scalePreset === 'massive_torrent' ? 1.2 : 1);
  const cohesionPull = (0.02 + (conNorm * 0.45 + tensionNorm * 0.75) * 0.14) * (1 - expNorm * 0.3);
  const maxParticles = Math.max(20, Math.round((38 + (cfg.density / 100) * 78) * scalePresetFactor));

  const spawnPerTick = Math.max(1, Math.round((1 + (cfg.speed / 100) * 2.4) * scalePresetFactor));
  for (let s = 0; s < spawnPerTick; s++) {
    if (state.particles.length < maxParticles) {
      spawnFluidParticle(state, cfg, false);
    }
  }

  // Unified SPH-like short-range repulsion (pressure + expansion) + medium-range cohesion (surface tension + contraction)
  const pts = state.particles;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    for (let j = i + 1; j < n; j++) {
      const b = pts[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const minDist = (a.radius + b.radius) * (0.76 + expNorm * 0.22);
      const cohesionDist = (a.radius + b.radius) * (1.75 + conNorm * 0.55 + tensionNorm * 0.75);
      const d2 = dx * dx + dy * dy;
      if (d2 > 0.001 && d2 < cohesionDist * cohesionDist) {
        const d = Math.sqrt(d2);
        const nx = dx / d;
        const ny = dy / d;
        if (d < minDist) {
          const f = ((minDist - d) / minDist) * pressurePush;
          a.vx -= nx * f;
          a.vy -= ny * f;
          b.vx += nx * f;
          b.vy += ny * f;
        } else {
          // Cohesion & surface tension draws droplets into continuous connected streams / rounded beads
          const pull =
            ((d - minDist) / Math.max(0.5, cohesionDist - minDist)) *
            cohesionPull *
            (1 - d / cohesionDist);
          a.vx += nx * pull;
          a.vy += ny * pull;
          b.vx -= nx * pull;
          b.vy -= ny * pull;
        }
      }
    }
  }

  const floorY = adaptiveExpand ? h * 0.94 : h * 0.88;
  const dirRad = (cfg.directionDeg * Math.PI) / 180;
  const dirForce = ((cfg.speed - 60) / 140) * minDim * 0.0022;
  const alive: FluidSimParticle[] = [];

  for (const p of pts) {
    const rippleWave =
      Math.sin(p.x * 0.26 + state.tick * 0.22) * (cfg.ripple / 100) * 0.24;
    const swirlBias =
      cfg.fluidType === 'plasma' || cfg.fluidType === 'liquid_energy'
        ? Math.cos(state.tick * 0.14 + p.life * 0.18) * 0.18
        : 0;
    const tAngle =
      smoothNoise(p.x * 0.13, p.y * 0.13 + state.tick * 0.075, cfg.seed) * Math.PI * 2;

    const fx = Math.cos(tAngle) * turbAmt + Math.cos(dirRad) * dirForce + swirlBias;
    const fy = Math.sin(tAngle) * turbAmt + grav + rippleWave + Math.sin(dirRad) * dirForce;

    p.vx = p.vx * velRetain + fx * forceWeight;
    p.vy = p.vy * velRetain + fy * forceWeight;

    // Acid fizz upward micro-bursts
    if (cfg.fluidType === 'acid' && nextRand(state) < 0.05) {
      p.vy -= 0.45 * (cfg.foam / 100);
    }

    p.x += p.vx;
    p.y += p.vy;
    p.life += 1;

    if (!adaptiveExpand && cfg.fluidType !== 'dense_smoke' && p.y > floorY) {
      p.y = floorY;
      const bounce = (0.24 + (1 - viscNorm) * 0.28) * (1 - conNorm * 0.35);
      p.vy = -Math.abs(p.vy) * bounce;
      p.vx += (nextRand(state) - 0.5) * (cfg.pressure / 100) * (0.45 + expNorm * 0.8);
    } else if (adaptiveExpand && cfg.fluidType !== 'dense_smoke' && p.y > floorY) {
      // Gentle floor Cushion when canvas can expand horizontally/vertically
      p.vy *= -0.22;
      p.y = floorY;
      p.vx += (nextRand(state) - 0.5) * (cfg.pressure / 100) * (0.5 + expNorm * 0.85);
    }
    if (!adaptiveExpand) {
      if (p.x < 2) {
        p.x = 2;
        p.vx = Math.abs(p.vx) * 0.55;
      } else if (p.x > w - 3) {
        p.x = w - 3;
        p.vx = -Math.abs(p.vx) * 0.55;
      }
      if (cfg.fluidType === 'dense_smoke' && p.y < 2) {
        p.y = 2;
        p.vy = Math.abs(p.vy) * 0.2;
      }
    }

    if (p.life < p.maxLife && p.y > -h * 0.5 && p.y < h * 1.35) {
      alive.push(p);
    }
  }

  state.particles = alive;
  return state;
}

export function checkFluidNeedsExpansion(
  state: FluidSimState,
  cfg: FxFluidConfig
): { growX: boolean; growY: boolean } {
  const { width: w, height: h, particles } = state;
  const margin = Math.max(3, Math.round(Math.min(w, h) * 0.08));
  const expFactor = (cfg.expansion ?? 55) / 100;
  let nearSide = 0;
  let nearVert = 0;
  for (const p of particles) {
    const r = p.radius * 1.25;
    if (p.x - r <= margin || p.x + r >= w - margin) nearSide += 1;
    if (
      p.y - r <= margin ||
      (cfg.fluidType === 'dense_smoke' && p.y - r <= margin + 2) ||
      p.y + r >= h - margin
    ) {
      nearVert += 1;
    }
  }
  const threshold = expFactor > 0.6 ? 1 : 2;
  return {
    growX: nearSide >= threshold,
    growY: nearVert >= threshold + 1,
  };
}

export function renderFluidStateToGrid(
  state: FluidSimState,
  rawCfg: FxFluidConfig
): (string | null)[][] {
  const cfg = getNormalizedFluidCfg(rawCfg);
  const { width: w, height: h, particles } = state;
  const rawField = new Float32Array(w * h);
  const velField = new Float32Array(w * h);
  const expNorm = cfg.expansion / 100;
  const conNorm = cfg.contraction / 100;
  const tensionNorm = (cfg.surfaceTension ?? 60) / 100;
  const spreadMul = 1.65 + expNorm * 0.45 - conNorm * 0.18 + tensionNorm * 0.14;

  for (const p of particles) {
    const r = Math.max(1.8, p.radius * spreadMul);
    const r2 = r * r;
    const x0 = Math.max(0, Math.floor(p.x - r));
    const x1 = Math.min(w - 1, Math.ceil(p.x + r));
    const y0 = Math.max(0, Math.floor(p.y - r));
    const y1 = Math.min(h - 1, Math.ceil(p.y + r));
    const spd = Math.hypot(p.vx, p.vy);

    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x - p.x;
        const dy = y - p.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < r2) {
          const wgt = 1 - d2 / r2;
          const contrib = wgt * wgt;
          const idx = y * w + x;
          rawField[idx] += contrib;
          velField[idx] += contrib * spd;
        }
      }
    }
  }

  // Smooth meniscus & bridging pass modulated by surfaceTension so streams never fragment awkwardly
  const field = new Float32Array(w * h);
  const neighborW = 0.065 + tensionNorm * 0.045;
  const centerW = 1 - neighborW * 4;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      const center = rawField[idx];
      const left = x > 0 ? rawField[idx - 1] : 0;
      const right = x < w - 1 ? rawField[idx + 1] : 0;
      const up = y > 0 ? rawField[idx - w] : 0;
      const down = y < h - 1 ? rawField[idx + w] : 0;
      field[idx] = center * centerW + (left + right + up + down) * neighborW;
    }
  }

  const grid = createBlankFxGrid(w, h);
  const [cFoam, cLight, cBody, cDeep] = cfg.colors;
  const threshold = Math.max(
    0.2,
    0.46 - (cfg.density / 100) * 0.15 + conNorm * 0.07 - expNorm * 0.06 - tensionNorm * 0.03
  );
  const foamCutoff = 1.05 - (cfg.foam / 100) * 0.65;
  const rippleAmp = (cfg.ripple / 100) * 0.18;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      const val = field[idx];
      if (val < threshold) continue;

      const rippleBias = Math.sin(x * 0.52 + y * 0.24 + state.tick * 0.34) * rippleAmp;
      const aboveVal = y > 0 ? field[(y - 1) * w + x] : 0;
      const isTopEdge = aboveVal < threshold;
      const speedNorm = rawField[idx] > 0 ? velField[idx] / rawField[idx] : 0;

      if (
        (isTopEdge && cfg.foam > 15 && (speedNorm > foamCutoff || ((x + state.tick) & 3) === 0)) ||
        val + rippleBias > 2.15
      ) {
        grid[y][x] = cFoam;
      } else if (isTopEdge || val + rippleBias > 1.32) {
        grid[y][x] = cLight;
      } else if (val + rippleBias > 0.72) {
        grid[y][x] = cBody;
      } else {
        grid[y][x] = cDeep;
      }
    }
  }

  return grid;
}

function padGridCenteredLocal(
  grid: (string | null)[][],
  targetW: number,
  targetH: number
): (string | null)[][] {
  const srcH = grid.length;
  const srcW = grid[0]?.length || 0;
  if (srcW === targetW && srcH === targetH) return grid;
  const out = createBlankFxGrid(targetW, targetH);
  const ox = Math.floor((targetW - srcW) / 2);
  const oy = Math.floor((targetH - srcH) / 2);
  for (let y = 0; y < srcH; y++) {
    const dy = y + oy;
    if (dy < 0 || dy >= targetH) continue;
    for (let x = 0; x < srcW; x++) {
      const dx = x + ox;
      if (dx < 0 || dx >= targetW) continue;
      out[dy][dx] = grid[y]?.[x] ?? null;
    }
  }
  return out;
}

export function bakeAdaptiveFluidFrames(
  cfg: FxFluidConfig,
  frameCount: number,
  width: number,
  height: number,
  adaptiveExpand: boolean = true,
  maxCap: number = 256
): { frames: (string | null)[][][]; width: number; height: number } {
  const ncfg = getNormalizedFluidCfg(cfg);
  const count = Math.max(1, Math.min(32, Math.round(frameCount)));
  const sim = createFluidSimState(ncfg, width, height);

  const maybeExpand = () => {
    if (!adaptiveExpand) return;
    const g = checkFluidNeedsExpansion(sim, ncfg);
    const nw = g.growX && sim.width < maxCap ? Math.min(maxCap, sim.width + 16) : sim.width;
    const nh = g.growY && sim.height < maxCap ? Math.min(maxCap, sim.height + 16) : sim.height;
    if (nw !== sim.width || nh !== sim.height) {
      resizeFluidSimState(sim, nw, nh);
    }
  };

  for (let w = 0; w < 8; w++) {
    stepFluidSimulation(sim, ncfg, adaptiveExpand);
    maybeExpand();
  }
  const rawFrames: (string | null)[][][] = [];
  for (let f = 0; f < count; f++) {
    stepFluidSimulation(sim, ncfg, adaptiveExpand);
    maybeExpand();
    stepFluidSimulation(sim, ncfg, adaptiveExpand);
    maybeExpand();
    rawFrames.push(renderFluidStateToGrid(sim, ncfg));
  }
  const finalW = sim.width;
  const finalH = sim.height;
  return {
    frames: rawFrames.map((fr) => padGridCenteredLocal(fr, finalW, finalH)),
    width: finalW,
    height: finalH,
  };
}

export function bakeFluidFrames(
  cfg: FxFluidConfig,
  frameCount: number,
  width: number,
  height: number,
  adaptiveExpand: boolean = true
): (string | null)[][][] {
  return bakeAdaptiveFluidFrames(cfg, frameCount, width, height, adaptiveExpand).frames;
}

// =========================================================
// 6. FX MATERIALS SYSTEM (18 BASE MATERIALS + PIXEL REMAPPING)
// =========================================================
export const DEFAULT_FX_MATERIALS: FxMaterialProfile[] = [
  { id: 'stone', name: 'Roca', baseType: 'stone', palette: ['#e7e5e4', '#a8a29e', '#57534e', '#1c1917'], ditherStrength: 35, useOutline: true, outlineColor: '#0c0a09', glowIntensity: 0, roughness: 72, blendMode: 'normal' },
  { id: 'crystal', name: 'Cristal', baseType: 'crystal', palette: ['#ffffff', '#c4b5fd', '#7c3aed', '#2e1065'], ditherStrength: 20, useOutline: true, outlineColor: '#1e1b4b', glowIntensity: 85, roughness: 14, blendMode: 'screen' },
  { id: 'metal', name: 'Metal', baseType: 'metal', palette: ['#f8fafc', '#cbd5e1', '#64748b', '#1e293b'], ditherStrength: 18, useOutline: true, outlineColor: '#090d16', glowIntensity: 55, roughness: 25, blendMode: 'normal' },
  { id: 'earth', name: 'Tierra', baseType: 'earth', palette: ['#d6b89c', '#9a6b44', '#5c3a21', '#27170b'], ditherStrength: 44, useOutline: true, outlineColor: '#170d06', glowIntensity: 0, roughness: 82, blendMode: 'normal' },
  { id: 'sand', name: 'Arena', baseType: 'sand', palette: ['#fef3c7', '#fcd34d', '#d97706', '#78350f'], ditherStrength: 62, useOutline: false, outlineColor: '#451a03', glowIntensity: 10, roughness: 68, blendMode: 'normal' },
  { id: 'ice', name: 'Hielo', baseType: 'ice', palette: ['#ffffff', '#bae6fd', '#38bdf8', '#075985'], ditherStrength: 24, useOutline: true, outlineColor: '#082f49', glowIntensity: 68, roughness: 18, blendMode: 'screen' },
  { id: 'water', name: 'Agua', baseType: 'water', palette: ['#ecfeff', '#67e8f9', '#0284c7', '#0c4a6e'], ditherStrength: 32, useOutline: false, outlineColor: '#082f49', glowIntensity: 48, roughness: 12, blendMode: 'normal' },
  { id: 'lava', name: 'Lava', baseType: 'lava', palette: ['#fef08a', '#f97316', '#991b1b', '#27120f'], ditherStrength: 30, useOutline: true, outlineColor: '#1a0a07', glowIntensity: 92, roughness: 45, blendMode: 'normal' },
  { id: 'fire', name: 'Fuego', baseType: 'fire', palette: ['#ffffff', '#fde047', '#f97316', '#991b1b'], ditherStrength: 25, useOutline: false, outlineColor: '#450a0a', glowIntensity: 95, roughness: 22, blendMode: 'screen' },
  { id: 'plasma', name: 'Plasma', baseType: 'plasma', palette: ['#ffffff', '#f0abfc', '#c026d3', '#4a044e'], ditherStrength: 20, useOutline: false, outlineColor: '#2e1065', glowIntensity: 98, roughness: 20, blendMode: 'screen' },
  { id: 'energy', name: 'Energía', baseType: 'energy', palette: ['#ffffff', '#67e8f9', '#0ea5e9', '#1e3a8a'], ditherStrength: 16, useOutline: false, outlineColor: '#0f172a', glowIntensity: 92, roughness: 16, blendMode: 'screen' },
  { id: 'electricity', name: 'Electricidad', baseType: 'electricity', palette: ['#ffffff', '#bae6fd', '#38bdf8', '#1d4ed8'], ditherStrength: 10, useOutline: false, outlineColor: '#1e1b4b', glowIntensity: 100, roughness: 15, blendMode: 'screen' },
  { id: 'chakra', name: 'Chakra', baseType: 'chakra', palette: ['#ecfeff', '#38bdf8', '#2563eb', '#1e1b4b'], ditherStrength: 18, useOutline: false, outlineColor: '#0f172a', glowIntensity: 94, roughness: 24, blendMode: 'screen' },
  { id: 'ki', name: 'Ki', baseType: 'ki', palette: ['#ffffff', '#fde047', '#f59e0b', '#b45309'], ditherStrength: 15, useOutline: false, outlineColor: '#451a03', glowIntensity: 96, roughness: 20, blendMode: 'screen' },
  { id: 'smoke', name: 'Humo', baseType: 'smoke', palette: ['#f1f5f9', '#94a3b8', '#475569', '#1e293b'], ditherStrength: 55, useOutline: false, outlineColor: '#0f172a', glowIntensity: 10, roughness: 38, blendMode: 'normal' },
  { id: 'fog', name: 'Niebla', baseType: 'fog', palette: ['#f8fafc', '#cbd5e1', '#94a3b8', '#475569'], ditherStrength: 68, useOutline: false, outlineColor: '#334155', glowIntensity: 24, roughness: 28, blendMode: 'screen' },
  { id: 'vegetation', name: 'Vegetación', baseType: 'vegetation', palette: ['#bef264', '#4ade80', '#15803d', '#14532d'], ditherStrength: 42, useOutline: true, outlineColor: '#052e16', glowIntensity: 12, roughness: 66, blendMode: 'normal' },
  { id: 'custom', name: 'Material personalizado', baseType: 'custom', palette: ['#ffffff', '#a5b4fc', '#6366f1', '#1e1b4b'], ditherStrength: 30, useOutline: true, outlineColor: '#0f172a', glowIntensity: 55, roughness: 35, blendMode: 'normal' },
];

export function applyMaterialToGrid(
  grid: (string | null)[][],
  material: FxMaterialProfile
): (string | null)[][] {
  const h = grid.length;
  const w = grid[0]?.length || 0;
  const out = createBlankFxGrid(w, h);
  const ditherAmt = (material.ditherStrength / 100) * 0.24;
  const roughAmt = (material.roughness / 100) * 0.16;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = grid[y]?.[x];
      if (!px) continue;
      let lum = colorLuminance(px);
      const bayer = BAYER_4X4[y & 3][x & 3] / 16 - 0.5;
      const grain = hash2d(x, y, 719) - 0.5;
      lum = Math.max(0, Math.min(1, lum + bayer * ditherAmt + grain * roughAmt));
      if (lum > 0.74) out[y][x] = material.palette[0];
      else if (lum > 0.48) out[y][x] = material.palette[1];
      else if (lum > 0.24) out[y][x] = material.palette[2];
      else out[y][x] = material.palette[3];
    }
  }

  if (material.useOutline) {
    addCrispOutline(out, material.outlineColor || '#0b0d14');
  }
  return out;
}

// =========================================================
// 7. IMPORT EXTERNAL FX (PNG, WEBP, GIF, SPRITESHEET) + TOOLS
// =========================================================
export interface ExternalFxImportOptions {
  cols: number;
  rows: number;
  cropTop: number;
  cropRight: number;
  cropBottom: number;
  cropLeft: number;
  targetW: number;
  targetH: number;
  alphaThreshold?: number;
}

export async function importImageFileToFxFrames(
  file: File,
  opts: ExternalFxImportOptions
): Promise<(string | null)[][][]> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('No se pudo leer el archivo de imagen'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Formato de imagen no válido'));
    el.src = dataUrl;
  });

  const srcW = Math.max(1, img.naturalWidth || img.width);
  const srcH = Math.max(1, img.naturalHeight || img.height);
  const cols = Math.max(1, Math.min(32, Math.round(opts.cols)));
  const rows = Math.max(1, Math.min(32, Math.round(opts.rows)));
  const cropL = Math.max(0, Math.min(srcW - 1, Math.round(opts.cropLeft)));
  const cropR = Math.max(0, Math.min(srcW - 1 - cropL, Math.round(opts.cropRight)));
  const cropT = Math.max(0, Math.min(srcH - 1, Math.round(opts.cropTop)));
  const cropB = Math.max(0, Math.min(srcH - 1 - cropT, Math.round(opts.cropBottom)));

  const usableW = Math.max(1, srcW - cropL - cropR);
  const usableH = Math.max(1, srcH - cropT - cropB);
  const cellW = usableW / cols;
  const cellH = usableH / rows;
  const alphaCut = opts.alphaThreshold ?? 32;

  const off = document.createElement('canvas');
  off.width = opts.targetW;
  off.height = opts.targetH;
  const ctx = off.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [createBlankFxGrid(opts.targetW, opts.targetH)];
  ctx.imageSmoothingEnabled = false;

  const frames: (string | null)[][][] = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.clearRect(0, 0, opts.targetW, opts.targetH);
      const sx = cropL + c * cellW;
      const sy = cropT + r * cellH;
      ctx.drawImage(img, sx, sy, cellW, cellH, 0, 0, opts.targetW, opts.targetH);
      const imgData = ctx.getImageData(0, 0, opts.targetW, opts.targetH).data;
      const grid = createBlankFxGrid(opts.targetW, opts.targetH);
      let nonEmpty = 0;
      for (let y = 0; y < opts.targetH; y++) {
        for (let x = 0; x < opts.targetW; x++) {
          const i = (y * opts.targetW + x) * 4;
          const a = imgData[i + 3];
          if (a >= alphaCut) {
            grid[y][x] = rgbToHex(imgData[i], imgData[i + 1], imgData[i + 2]);
            nonEmpty++;
          }
        }
      }
      if (nonEmpty > 0 || (cols === 1 && rows === 1)) {
        frames.push(grid);
      }
    }
  }

  return frames.length > 0 ? frames : [createBlankFxGrid(opts.targetW, opts.targetH)];
}

export function recolorFxFrames(
  frames: (string | null)[][][],
  palette4: [string, string, string, string]
): (string | null)[][][] {
  return frames.map((grid) =>
    grid.map((row) =>
      row.map((px) => {
        if (!px) return null;
        const lum = colorLuminance(px);
        if (lum > 0.74) return palette4[0];
        if (lum > 0.48) return palette4[1];
        if (lum > 0.24) return palette4[2];
        return palette4[3];
      })
    )
  );
}

export function splitGridIntoFxComponents(grid: (string | null)[][]): {
  name: string;
  blendMode: LayerBlendMode;
  colorTag: string;
  pixels: (string | null)[][];
}[] {
  const h = grid.length;
  const w = grid[0]?.length || 0;
  const base = createBlankFxGrid(w, h);
  const glow = createBlankFxGrid(w, h);
  const sparks = createBlankFxGrid(w, h);
  const smoke = createBlankFxGrid(w, h);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = grid[y]?.[x];
      if (!px) continue;
      const lum = colorLuminance(px);
      const sat = colorSaturation(px);

      // Count 4-neighbors to isolate tiny floating spark pixels
      let neighbors = 0;
      if (x > 0 && grid[y][x - 1]) neighbors++;
      if (x < w - 1 && grid[y][x + 1]) neighbors++;
      if (y > 0 && grid[y - 1][x]) neighbors++;
      if (y < h - 1 && grid[y + 1][x]) neighbors++;

      if (neighbors <= 1 && lum > 0.45) {
        sparks[y][x] = px;
      } else if (lum >= 0.78) {
        glow[y][x] = px;
      } else if (sat < 0.22 && lum < 0.55) {
        smoke[y][x] = px;
      } else {
        base[y][x] = px;
      }
    }
  }

  return [
    { name: 'Humo / Sombra', blendMode: 'normal', colorTag: '#64748b', pixels: smoke },
    { name: 'Base FX', blendMode: 'normal', colorTag: '#f97316', pixels: base },
    { name: 'Brillo / Núcleo', blendMode: 'screen', colorTag: '#38bdf8', pixels: glow },
    { name: 'Chispas / Detalles', blendMode: 'screen', colorTag: '#fde047', pixels: sparks },
  ];
}

export type StaticFxAnimMode = 'pulse' | 'expand' | 'scroll_up' | 'jitter' | 'dissolve';

export function animateStaticFxFrame(
  grid: (string | null)[][],
  frameCount: number,
  mode: StaticFxAnimMode
): (string | null)[][][] {
  const h = grid.length;
  const w = grid[0]?.length || 0;
  const count = Math.max(2, Math.min(24, Math.round(frameCount)));
  const cx = w * 0.5;
  const cy = h * 0.5;
  const out: (string | null)[][][] = [];

  for (let f = 0; f < count; f++) {
    const phase = f / count;
    const dst = createBlankFxGrid(w, h);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let sx = x;
        let sy = y;

        if (mode === 'pulse') {
          const sc = 0.82 + 0.32 * Math.sin(phase * Math.PI * 2);
          sx = Math.round(cx + (x - cx) / sc);
          sy = Math.round(cy + (y - cy) / sc);
        } else if (mode === 'expand') {
          const sc = 0.45 + phase * 0.9;
          sx = Math.round(cx + (x - cx) / sc);
          sy = Math.round(cy + (y - cy) / sc);
        } else if (mode === 'scroll_up') {
          sy = (y + Math.round(phase * h)) % h;
        } else if (mode === 'jitter') {
          const jx = Math.round((hash2d(f, 1, 91) - 0.5) * 4);
          const jy = Math.round((hash2d(f, 2, 91) - 0.5) * 4);
          sx = x - jx;
          sy = y - jy;
        } else if (mode === 'dissolve') {
          const cutoff = 1 - phase * 0.85;
          if (hash2d(x, y, 409) > cutoff) continue;
        }

        if (sx >= 0 && sx < w && sy >= 0 && sy < h) {
          dst[y][x] = grid[sy]?.[sx] || null;
        }
      }
    }
    out.push(dst);
  }

  return out;
}

export function interpolateFxFrames(
  frameA: (string | null)[][],
  frameB: (string | null)[][]
): (string | null)[][] {
  const h = frameA.length;
  const w = frameA[0]?.length || 0;
  const mid = createBlankFxGrid(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const a = frameA[y]?.[x] || null;
      const b = frameB[y]?.[x] || null;
      if (a && b) {
        const [r1, g1, b1] = hexToRgb(a);
        const [r2, g2, b2] = hexToRgb(b);
        mid[y][x] = rgbToHex((r1 + r2) * 0.5, (g1 + g2) * 0.5, (b1 + b2) * 0.5);
      } else if ((a || b) && ((x + y) & 1) === 0) {
        mid[y][x] = a || b;
      }
    }
  }
  return mid;
}

export function paintPixelBrushOnGrid(
  grid: (string | null)[][],
  cx: number,
  cy: number,
  size: number,
  color: string | null
): (string | null)[][] {
  const next = cloneFxGrid(grid);
  const h = next.length;
  const w = next[0]?.length || 0;
  const half = Math.floor(Math.max(1, size) / 2);
  for (let dy = -half; dy <= half; dy++) {
    for (let dx = -half; dx <= half; dx++) {
      const px = cx + dx;
      const py = cy + dy;
      if (px >= 0 && px < w && py >= 0 && py < h) {
        next[py][px] = color;
      }
    }
  }
  return next;
}

// =========================================================
// 8. PERSISTENT FX LIBRARY V2 (ORIGIN TAGGING + RICH PRESETS)
// =========================================================
const FX_LIBRARY_V2_KEY = 'pixelclash_fx_library_v2';

export const FX_ORIGIN_LABELS: Record<FxOriginTag, { label: string; color: string }> = {
  preset: { label: 'Preset', color: '#94a3b8' },
  manual: { label: 'Manual', color: '#38bdf8' },
  imported: { label: 'Importado', color: '#10b981' },
  ai: { label: 'IA', color: '#a855f7' },
  modified: { label: 'Modificado', color: '#f59e0b' },
};

export const FX_LIBRARY_CATEGORIES: {
  id: FxLibraryPrimaryCategory;
  label: string;
  subcategories: string[];
}[] = [
  { id: 'impactos', label: 'Impactos', subcategories: ['Smear', 'Chispas', 'Rocas'] },
  { id: 'explosiones', label: 'Explosiones', subcategories: ['Modular', 'Núcleo', 'Choque'] },
  { id: 'energia', label: 'Energía', subcategories: ['Ki', 'Plasma', 'Híbrido'] },
  { id: 'auras', label: 'Auras', subcategories: ['Ki', 'Combate', 'Atmosférica'] },
  { id: 'proyectiles', label: 'Proyectiles', subcategories: ['Energía', 'Fuego', 'Hielo'] },
  { id: 'humo', label: 'Humo', subcategories: ['Denso', 'Polvo', 'Ráfaga'] },
  { id: 'fluidos', label: 'Fluidos', subcategories: ['Agua', 'Lava', 'Ácido', 'Energía Líquida'] },
  { id: 'electricidad', label: 'Electricidad', subcategories: ['Arco', 'Descarga', 'Estático'] },
  { id: 'fuego', label: 'Fuego', subcategories: ['Arcade', 'Llama', 'Brasas'] },
  { id: 'hielo', label: 'Hielo', subcategories: ['Cristal', 'Escarcha', 'Estallido'] },
  { id: 'personalizados', label: 'Personalizados', subcategories: ['Manual', 'Importado', 'IA'] },
];

export function resolveFxLibraryPrimaryCategory(
  preset: FxLibraryPreset
): FxLibraryPrimaryCategory {
  if (preset.primaryCategory) return preset.primaryCategory;
  const orig = preset.origin || preset.recipe?.origin;
  if (orig === 'manual' || orig === 'modified' || orig === 'imported' || orig === 'ai') {
    if (
      preset.category === 'manual' ||
      preset.category === 'imported' ||
      preset.recipe?.source === 'manual' ||
      preset.recipe?.source === 'imported'
    ) {
      return 'personalizados';
    }
  }
  const cat = String(preset.category).toLowerCase();
  if (cat === 'smears' || cat === 'impact' || cat === 'hit_spark' || cat === 'slash' || cat === 'rocks') return 'impactos';
  if (cat === 'explosion' || cat === 'shockwave' || cat === 'lab') return 'explosiones';
  if (cat === 'energy' || cat === 'ki' || cat === 'chakra' || cat === 'plasma' || cat === 'mana' || cat === 'beam') return 'energia';
  if (cat === 'aura') return 'auras';
  if (cat === 'projectile' || cat === 'particles') return 'proyectiles';
  if (cat === 'smoke' || cat === 'dust_fx' || cat === 'fog') return 'humo';
  if (cat === 'fluids' || cat === 'water_splash' || cat === 'acid') return 'fluidos';
  if (cat === 'electricity' || cat === 'lightning') return 'electricidad';
  if (cat === 'fire' || cat === 'lava') return 'fuego';
  if (cat === 'ice') return 'hielo';
  return 'personalizados';
}

const BUILTIN_SUITE_PRESETS: FxLibraryPreset[] = [
  {
    id: 'suite-explosion-full',
    name: 'Explosión Modular Completa',
    category: 'lab',
    primaryCategory: 'explosiones',
    subcategory: 'Modular',
    origin: 'preset',
    createdAt: '2026-01-01T00:00:00.000Z',
    recipe: {
      id: 'suite-explosion-full',
      name: 'Explosión Modular Completa',
      source: 'lab',
      origin: 'preset',
      createdAt: '2026-01-01T00:00:00.000Z',
      labModules: FX_MODULAR_PRESETS[0].modules,
      labAnimated: true,
      labFrameCount: 8,
      labLayerMode: 'per_component',
    },
  },
  {
    id: 'suite-fire-lightning',
    name: 'Fuego + Electricidad + Humo',
    category: 'lab',
    primaryCategory: 'energia',
    subcategory: 'Híbrido',
    origin: 'preset',
    createdAt: '2026-01-01T00:00:00.000Z',
    recipe: {
      id: 'suite-fire-lightning',
      name: 'Fuego + Electricidad + Humo',
      source: 'lab',
      origin: 'preset',
      createdAt: '2026-01-01T00:00:00.000Z',
      labModules: FX_MODULAR_PRESETS[1].modules,
      labAnimated: true,
      labFrameCount: 8,
      labLayerMode: 'per_component',
    },
  },
  {
    id: 'suite-smear-slash',
    name: 'Smear Curvo de Espada',
    category: 'smears',
    primaryCategory: 'impactos',
    subcategory: 'Smear',
    origin: 'preset',
    createdAt: '2026-01-01T00:00:00.000Z',
    recipe: {
      id: 'suite-smear-slash',
      name: 'Smear Curvo de Espada',
      source: 'smears',
      origin: 'preset',
      createdAt: '2026-01-01T00:00:00.000Z',
      smearConfig: DEFAULT_SMEAR_CONFIG,
      labAnimated: true,
      labFrameCount: 6,
    },
  },
  {
    id: 'suite-fluid-water',
    name: 'Salpicadura de Agua 2D',
    category: 'fluids',
    primaryCategory: 'fluidos',
    subcategory: 'Agua',
    origin: 'preset',
    createdAt: '2026-01-01T00:00:00.000Z',
    recipe: {
      id: 'suite-fluid-water',
      name: 'Salpicadura de Agua 2D',
      source: 'fluids',
      origin: 'preset',
      createdAt: '2026-01-01T00:00:00.000Z',
      fluidConfig: DEFAULT_FLUID_CONFIG,
      labAnimated: true,
      labFrameCount: 8,
    },
  },
  {
    id: 'suite-fluid-lava',
    name: 'Géiser de Lava Volcánica',
    category: 'fluids',
    primaryCategory: 'fluidos',
    subcategory: 'Lava',
    origin: 'preset',
    createdAt: '2026-01-01T00:00:00.000Z',
    recipe: {
      id: 'suite-fluid-lava',
      name: 'Géiser de Lava Volcánica',
      source: 'fluids',
      origin: 'preset',
      createdAt: '2026-01-01T00:00:00.000Z',
      fluidConfig: {
        ...DEFAULT_FLUID_CONFIG,
        fluidType: 'lava',
        emitterMode: 'geyser',
        ...(FLUID_TYPE_PRESETS.find((p) => p.id === 'lava')?.defaults || {}),
      },
      labAnimated: true,
      labFrameCount: 8,
    },
  },
  {
    id: 'suite-rocks-cluster',
    name: 'Cúmulo de Rocas y Escombros',
    category: 'rocks',
    primaryCategory: 'impactos',
    subcategory: 'Rocas',
    origin: 'preset',
    createdAt: '2026-01-01T00:00:00.000Z',
    recipe: {
      id: 'suite-rocks-cluster',
      name: 'Cúmulo de Rocas y Escombros',
      source: 'rocks',
      origin: 'preset',
      createdAt: '2026-01-01T00:00:00.000Z',
      rockPieces: DEFAULT_ROCK_PIECES,
      rockClusters: DEFAULT_ROCK_CLUSTERS,
      labAnimated: true,
      labFrameCount: 6,
    },
  },
  {
    id: 'suite-particles-sparks',
    name: 'Chispas Metálicas de Impacto',
    category: 'particles',
    primaryCategory: 'impactos',
    subcategory: 'Chispas',
    origin: 'preset',
    createdAt: '2026-01-01T00:00:00.000Z',
    recipe: {
      id: 'suite-particles-sparks',
      name: 'Chispas Metálicas de Impacto',
      source: 'particles',
      origin: 'preset',
      createdAt: '2026-01-01T00:00:00.000Z',
      particleConfig: DEFAULT_PARTICLE_CONFIG,
      labAnimated: true,
      labFrameCount: 8,
    },
  },
  {
    id: 'suite-fire-cps2',
    name: 'Llamarada Arcade CPS2',
    category: 'fire',
    primaryCategory: 'fuego',
    subcategory: 'Arcade',
    origin: 'preset',
    createdAt: '2026-01-01T00:00:00.000Z',
    recipe: {
      id: 'suite-fire-cps2',
      name: 'Llamarada Arcade CPS2',
      source: 'generator',
      origin: 'preset',
      createdAt: '2026-01-01T00:00:00.000Z',
      generatorConfig: {
        ...DEFAULT_FX_GENERATOR_CONFIG,
        effectType: 'fire',
        visualStyle: 'cps2',
        frameCount: 8,
        seed: 7711,
      },
    },
  },
  {
    id: 'suite-aura-ki',
    name: 'Aura Ki Super Saiya',
    category: 'aura',
    primaryCategory: 'auras',
    subcategory: 'Ki',
    origin: 'preset',
    createdAt: '2026-01-01T00:00:00.000Z',
    recipe: {
      id: 'suite-aura-ki',
      name: 'Aura Ki Super Saiya',
      source: 'aura',
      origin: 'preset',
      createdAt: '2026-01-01T00:00:00.000Z',
      auraConfig: {
        auraType: 'ki',
        showCoreEnergy: true,
        coreStyle: 'flames',
        colorCore: '#ffffff',
        colorMid: '#fde047',
        colorEdge: '#f59e0b',
        topWidth: 74,
        midWidth: 102,
        bottomWidth: 132,
        height: 112,
        turbulence: 52,
        speed: 120,
        components: {
          wind: { enabled: true, intensity: 48, color: '#e2e8f0' },
          rocks: { enabled: true, intensity: 24, color: '#78716c' },
          sparks: { enabled: true, intensity: 65, color: '#fef08a' },
          smoke: { enabled: true, intensity: 36, color: '#94a3b8' },
          particles: { enabled: true, intensity: 88, color: '#fde047' },
          fragments: { enabled: false, intensity: 45, color: '#a8a29e' },
          waves: { enabled: true, intensity: 78, color: '#fbbf24' },
          ambientDistortion: { enabled: true, intensity: 56, color: '#fef9c3' },
        },
        seed: 4410,
      },
      labAnimated: true,
      labFrameCount: 8,
      labLayerMode: 'per_component',
    },
  },
  {
    id: 'suite-electric-arc',
    name: 'Descarga Eléctrica Alta Tensión',
    category: 'electricity',
    primaryCategory: 'electricidad',
    subcategory: 'Arco',
    origin: 'preset',
    createdAt: '2026-01-01T00:00:00.000Z',
    recipe: {
      id: 'suite-electric-arc',
      name: 'Descarga Eléctrica Alta Tensión',
      source: 'generator',
      origin: 'preset',
      createdAt: '2026-01-01T00:00:00.000Z',
      generatorConfig: {
        ...DEFAULT_FX_GENERATOR_CONFIG,
        effectType: 'electricity',
        visualStyle: 'cps2',
        frameCount: 6,
        seed: 9123,
      },
    },
  },
  {
    id: 'suite-ice-burst',
    name: 'Estallido Glacial de Hielo',
    category: 'ice',
    primaryCategory: 'hielo',
    subcategory: 'Estallido',
    origin: 'preset',
    createdAt: '2026-01-01T00:00:00.000Z',
    recipe: {
      id: 'suite-ice-burst',
      name: 'Estallido Glacial de Hielo',
      source: 'generator',
      origin: 'preset',
      createdAt: '2026-01-01T00:00:00.000Z',
      generatorConfig: {
        ...DEFAULT_FX_GENERATOR_CONFIG,
        effectType: 'ice',
        visualStyle: 'snes',
        frameCount: 8,
        seed: 5521,
      },
    },
  },
  {
    id: 'suite-smoke-cloud',
    name: 'Columna de Humo Denso',
    category: 'smoke',
    primaryCategory: 'humo',
    subcategory: 'Denso',
    origin: 'preset',
    createdAt: '2026-01-01T00:00:00.000Z',
    recipe: {
      id: 'suite-smoke-cloud',
      name: 'Columna de Humo Denso',
      source: 'generator',
      origin: 'preset',
      createdAt: '2026-01-01T00:00:00.000Z',
      generatorConfig: {
        ...DEFAULT_FX_GENERATOR_CONFIG,
        effectType: 'smoke',
        visualStyle: 'neo_geo',
        frameCount: 8,
        seed: 3340,
      },
    },
  },
  {
    id: 'suite-projectile-plasma',
    name: 'Proyectil de Plasma Veloz',
    category: 'plasma',
    primaryCategory: 'proyectiles',
    subcategory: 'Energía',
    origin: 'preset',
    createdAt: '2026-01-01T00:00:00.000Z',
    recipe: {
      id: 'suite-projectile-plasma',
      name: 'Proyectil de Plasma Veloz',
      source: 'generator',
      origin: 'preset',
      createdAt: '2026-01-01T00:00:00.000Z',
      generatorConfig: {
        ...DEFAULT_FX_GENERATOR_CONFIG,
        effectType: 'plasma',
        visualStyle: 'cps2',
        direction: 'right',
        frameCount: 6,
        seed: 6412,
      },
    },
  },
];

export function loadFxLibraryV2(): FxLibraryPreset[] {
  try {
    const rawV2 = localStorage.getItem(FX_LIBRARY_V2_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2);
      if (Array.isArray(parsed)) {
        const existingIds = new Set(parsed.map((p: FxLibraryPreset) => p.id));
        return [
          ...parsed.map((p: FxLibraryPreset) => ({
            ...p,
            origin: p.origin || p.recipe?.origin || 'preset',
            primaryCategory: p.primaryCategory || resolveFxLibraryPrimaryCategory(p),
          })),
          ...BUILTIN_SUITE_PRESETS.filter((b) => !existingIds.has(b.id)),
        ];
      }
    }
    // Migrate v1 user presets seamlessly
    const v1 = loadFxLibraryPresets();
    const userV1 = v1
      .filter((p) => !p.id.startsWith('builtin-'))
      .map((p) => ({
        ...p,
        origin: (p.origin || 'manual') as FxOriginTag,
        primaryCategory: resolveFxLibraryPrimaryCategory(p),
      }));
    return [...userV1, ...BUILTIN_SUITE_PRESETS];
  } catch {
    return BUILTIN_SUITE_PRESETS;
  }
}

export function saveFxLibraryV2(preset: FxLibraryPreset): FxLibraryPreset[] {
  const tagged: FxLibraryPreset = {
    ...preset,
    origin: preset.origin || preset.recipe.origin || 'manual',
    primaryCategory: preset.primaryCategory || resolveFxLibraryPrimaryCategory(preset),
    recipe: {
      ...preset.recipe,
      origin: preset.recipe.origin || preset.origin || 'manual',
    },
  };
  const current = loadFxLibraryV2().filter((p) => p.id !== tagged.id);
  const next = [tagged, ...current];
  try {
    localStorage.setItem(FX_LIBRARY_V2_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function deleteFxLibraryV2(presetId: string): FxLibraryPreset[] {
  const next = loadFxLibraryV2().filter((p) => p.id !== presetId);
  try {
    localStorage.setItem(FX_LIBRARY_V2_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

// =========================================================
// 8. FAVORITES & RECENTLY USED FX (localStorage PERSISTENCE)
// =========================================================
const FX_FAVORITES_STORAGE_KEY = 'pixelclash_fx_favorites_v1';
const FX_RECENTS_STORAGE_KEY = 'pixelclash_fx_recents_v1';

export interface FxRecentEntry {
  id: string;
  name: string;
  source: 'pixelfx' | 'local' | 'free' | 'example' | 'quick';
  category: string;
  openedAt: number;
  effectId?: string;
  recipeId?: string;
}

export function loadFxFavorites(): string[] {
  try {
    const raw = localStorage.getItem(FX_FAVORITES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function toggleFxFavorite(id: string): string[] {
  const cur = loadFxFavorites();
  const exists = cur.includes(id);
  const next = exists ? cur.filter((x) => x !== id) : [id, ...cur].slice(0, 120);
  try {
    localStorage.setItem(FX_FAVORITES_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export function loadFxRecents(): FxRecentEntry[] {
  try {
    const raw = localStorage.getItem(FX_RECENTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x) => x && typeof x.id === 'string' && typeof x.name === 'string');
  } catch {
    return [];
  }
}

export function recordFxRecent(entry: Omit<FxRecentEntry, 'openedAt'>): FxRecentEntry[] {
  const item: FxRecentEntry = { ...entry, openedAt: Date.now() };
  const current = loadFxRecents().filter((r) => r.id !== item.id);
  const next = [item, ...current].slice(0, 24);
  try {
    localStorage.setItem(FX_RECENTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}
