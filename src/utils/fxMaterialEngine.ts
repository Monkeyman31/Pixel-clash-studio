import {
  FxDeformerConfig,
  FxEditScopeMode,
  FxEnergyEffectKind,
  FxIrregularityProfile,
  FxMaterialBaseShape,
  FxMaterialComposerConfig,
  FxMaterialDirectionMode,
  FxMaterialPresetId,
  FxMaterialProfile,
  FxMaterialStructureMode,
  FxMaterialStructureParams,
  FxMorphologyConfig,
  FxPaletteMode,
  FxSurfaceAggregatorId,
  FxSurfaceAggregatorItem,
  FxSurfaceDistribution,
  FxSurfaceLayerConfig,
  FxSurfaceOverlayId,
} from '../types';
import { createBlankFxGrid, DEFAULT_FX_MATERIALS } from './fxLabSuiteEngine';
import { applyMorphologyAndDeformersToGrid, DEFAULT_FX_DEFORMERS, DEFAULT_FX_MORPHOLOGY } from './fxWorkshopEngine';
import {
  applyPaletteConservationToGrid,
  conserveColorHex,
  conserveModifierRoleColor,
  createDefaultPalettePolicy,
  findNearestPaletteColor,
  resolveEffectiveFxPalette,
  StudioPaletteContext,
} from './fxPaletteEngine';

// =========================================================
// INTERNAL PIXEL & MATH HELPERS
// =========================================================
const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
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

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16) || 0;
    const g = parseInt(clean[1] + clean[1], 16) || 0;
    const b = parseInt(clean[2] + clean[2], 16) || 0;
    return [r, g, b];
  }
  const num = parseInt(clean.slice(0, 6), 16);
  if (Number.isNaN(num)) return [148, 163, 184];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp255 = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp255(r), clamp255(g), clamp255(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

function mixHex(a: string, b: string, t: number): string {
  const tt = clamp01(t);
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  return rgbToHex(ar + (br - ar) * tt, ag + (bg - ag) * tt, ab + (bb - ab) * tt);
}

function colorLum(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

function plotSafe(grid: (string | null)[][], x: number, y: number, color: string) {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (iy >= 0 && iy < grid.length && ix >= 0 && ix < (grid[0]?.length || 0)) {
    grid[iy][ix] = color;
  }
}

// =========================================================
// 1. METADATA FOR ALL 18 MATERIAL FX TYPES
// =========================================================
export interface FxMaterialCatalogEntry {
  id: FxMaterialPresetId;
  label: string;
  category: 'Sólido' | 'Elemental' | 'Energía' | 'Atmosférico' | 'Orgánico';
  recommendedShape: FxMaterialBaseShape;
  organicRecommended: boolean;
  defaultStructure: FxMaterialStructureParams;
  energyKind?: FxEnergyEffectKind;
}

export const FX_MATERIAL_18_CATALOG: FxMaterialCatalogEntry[] = [
  {
    id: 'stone',
    label: 'Roca',
    category: 'Sólido',
    recommendedShape: 'pillar',
    organicRecommended: false,
    defaultStructure: { plateCount: 9, protrusion: 24, seamContrast: 32, seamWidth: 12, irregularity: 50, separationDepth: 44, structureMode: 'plates_bevel', irregularityProfile: 'rounded' },
  },
  {
    id: 'crystal',
    label: 'Cristal',
    category: 'Sólido',
    recommendedShape: 'crystal_cluster',
    organicRecommended: false,
    defaultStructure: { plateCount: 11, protrusion: 52, seamContrast: 46, seamWidth: 7, irregularity: 34, separationDepth: 55, structureMode: 'crystalline', irregularityProfile: 'jagged' },
  },
  {
    id: 'metal',
    label: 'Metal',
    category: 'Sólido',
    recommendedShape: 'pillar',
    organicRecommended: false,
    defaultStructure: { plateCount: 6, protrusion: 38, seamContrast: 40, seamWidth: 8, irregularity: 14, separationDepth: 36, structureMode: 'plates_bevel', irregularityProfile: 'jagged' },
  },
  {
    id: 'earth',
    label: 'Tierra',
    category: 'Sólido',
    recommendedShape: 'block',
    organicRecommended: false,
    defaultStructure: { plateCount: 12, protrusion: 28, seamContrast: 36, seamWidth: 14, irregularity: 68, separationDepth: 48, structureMode: 'cellular', irregularityProfile: 'fractured' },
  },
  {
    id: 'sand',
    label: 'Arena',
    category: 'Sólido',
    recommendedShape: 'cloud',
    organicRecommended: true,
    defaultStructure: { plateCount: 14, protrusion: 16, seamContrast: 14, seamWidth: 6, irregularity: 60, separationDepth: 22, structureMode: 'smooth_grad', irregularityProfile: 'organic' },
  },
  {
    id: 'ice',
    label: 'Hielo',
    category: 'Elemental',
    recommendedShape: 'crystal_cluster',
    organicRecommended: false,
    defaultStructure: { plateCount: 10, protrusion: 46, seamContrast: 44, seamWidth: 8, irregularity: 38, separationDepth: 52, structureMode: 'crystalline', irregularityProfile: 'fractured' },
  },
  {
    id: 'water',
    label: 'Agua',
    category: 'Elemental',
    recommendedShape: 'aura',
    organicRecommended: true,
    defaultStructure: { plateCount: 8, protrusion: 24, seamContrast: 22, seamWidth: 10, irregularity: 56, separationDepth: 28, structureMode: 'fluid_bands', irregularityProfile: 'organic' },
  },
  {
    id: 'lava',
    label: 'Lava',
    category: 'Elemental',
    recommendedShape: 'block',
    organicRecommended: true,
    defaultStructure: { plateCount: 9, protrusion: 32, seamContrast: 76, seamWidth: 15, irregularity: 64, separationDepth: 72, structureMode: 'plates_bevel', irregularityProfile: 'fractured' },
  },
  {
    id: 'fire',
    label: 'Fuego',
    category: 'Elemental',
    recommendedShape: 'flame',
    organicRecommended: true,
    defaultStructure: { plateCount: 7, protrusion: 34, seamContrast: 24, seamWidth: 8, irregularity: 72, separationDepth: 32, structureMode: 'fluid_bands', irregularityProfile: 'organic' },
  },
  {
    id: 'plasma',
    label: 'Plasma',
    category: 'Energía',
    recommendedShape: 'sphere',
    organicRecommended: true,
    energyKind: 'plasma',
    defaultStructure: { plateCount: 10, protrusion: 42, seamContrast: 38, seamWidth: 9, irregularity: 76, separationDepth: 45, structureMode: 'cellular', irregularityProfile: 'organic' },
  },
  {
    id: 'energy',
    label: 'Energía',
    category: 'Energía',
    recommendedShape: 'aura',
    organicRecommended: true,
    energyKind: 'aura',
    defaultStructure: { plateCount: 8, protrusion: 36, seamContrast: 28, seamWidth: 7, irregularity: 58, separationDepth: 36, structureMode: 'fluid_bands', irregularityProfile: 'organic' },
  },
  {
    id: 'electricity',
    label: 'Electricidad',
    category: 'Energía',
    recommendedShape: 'bolt',
    organicRecommended: false,
    energyKind: 'electricity',
    defaultStructure: { plateCount: 12, protrusion: 48, seamContrast: 64, seamWidth: 10, irregularity: 82, separationDepth: 58, structureMode: 'crystalline', irregularityProfile: 'jagged' },
  },
  {
    id: 'chakra',
    label: 'Chakra',
    category: 'Energía',
    recommendedShape: 'aura',
    organicRecommended: true,
    energyKind: 'chakra',
    defaultStructure: { plateCount: 9, protrusion: 38, seamContrast: 30, seamWidth: 8, irregularity: 64, separationDepth: 40, structureMode: 'fluid_bands', irregularityProfile: 'organic' },
  },
  {
    id: 'ki',
    label: 'Ki',
    category: 'Energía',
    recommendedShape: 'flame',
    organicRecommended: true,
    energyKind: 'ki',
    defaultStructure: { plateCount: 8, protrusion: 44, seamContrast: 26, seamWidth: 7, irregularity: 68, separationDepth: 36, structureMode: 'fluid_bands', irregularityProfile: 'organic' },
  },
  {
    id: 'smoke',
    label: 'Humo',
    category: 'Atmosférico',
    recommendedShape: 'cloud',
    organicRecommended: true,
    defaultStructure: { plateCount: 9, protrusion: 18, seamContrast: 16, seamWidth: 10, irregularity: 68, separationDepth: 26, structureMode: 'cellular', irregularityProfile: 'rounded' },
  },
  {
    id: 'fog',
    label: 'Niebla',
    category: 'Atmosférico',
    recommendedShape: 'cloud',
    organicRecommended: true,
    defaultStructure: { plateCount: 6, protrusion: 12, seamContrast: 10, seamWidth: 8, irregularity: 54, separationDepth: 18, structureMode: 'smooth_grad', irregularityProfile: 'organic' },
  },
  {
    id: 'vegetation',
    label: 'Vegetación',
    category: 'Orgánico',
    recommendedShape: 'pillar',
    organicRecommended: true,
    defaultStructure: { plateCount: 13, protrusion: 30, seamContrast: 34, seamWidth: 10, irregularity: 74, separationDepth: 42, structureMode: 'fibrous', irregularityProfile: 'organic' },
  },
  {
    id: 'custom',
    label: 'Material personalizado',
    category: 'Sólido',
    recommendedShape: 'pillar',
    organicRecommended: false,
    defaultStructure: { plateCount: 9, protrusion: 26, seamContrast: 30, seamWidth: 10, irregularity: 46, separationDepth: 40, structureMode: 'plates_bevel', irregularityProfile: 'rounded' },
  },
];

export const FX_MATERIAL_STRUCTURE_MODES: { id: FxMaterialStructureMode; label: string }[] = [
  { id: 'plates_bevel', label: 'Placas con salientes · luz fija' },
  { id: 'smooth_grad', label: 'Superficie suave continua' },
  { id: 'crystalline', label: 'Facetas cristalinas' },
  { id: 'fibrous', label: 'Vetas / fibras direccionales' },
  { id: 'cellular', label: 'Celdas orgánicas' },
  { id: 'fluid_bands', label: 'Corrientes fluidas / flamas' },
];

export const FX_IRREGULARITY_PROFILES: { id: FxIrregularityProfile; label: string }[] = [
  { id: 'rounded', label: 'Redondeado' },
  { id: 'jagged', label: 'Anguloso / Afilado' },
  { id: 'fractured', label: 'Fracturado' },
  { id: 'organic', label: 'Orgánico fluido' },
];

export const FX_DIRECTION_MODES: { id: FxMaterialDirectionMode; label: string }[] = [
  { id: 'vertical', label: 'Vertical' },
  { id: 'horizontal', label: 'Horizontal' },
  { id: 'radial', label: 'Radial' },
  { id: 'spiral', label: 'Espiral' },
  { id: 'free', label: 'Libre' },
];

export const FX_BASE_SHAPES: { id: FxMaterialBaseShape; label: string }[] = [
  { id: 'pillar', label: 'Pilar / Muro' },
  { id: 'block', label: 'Bloque / Roca' },
  { id: 'crystal_cluster', label: 'Clúster Cristal' },
  { id: 'flame', label: 'Flama / Pico' },
  { id: 'aura', label: 'Aura Envolvente' },
  { id: 'sphere', label: 'Orbe / Núcleo' },
  { id: 'bolt', label: 'Rayo / Arco' },
  { id: 'cloud', label: 'Nube / Masa' },
];

export const FX_ENERGY_PRESETS: {
  id: FxEnergyEffectKind;
  label: string;
  materialId: FxMaterialPresetId;
  defaults: { intensity: number; vibration: number; turbulence: number; speed: number; expansion: number; contraction: number };
}[] = [
  { id: 'ki', label: 'Ki', materialId: 'ki', defaults: { intensity: 115, vibration: 28, turbulence: 56, speed: 125, expansion: 18, contraction: 0 } },
  { id: 'chakra', label: 'Chakra', materialId: 'chakra', defaults: { intensity: 105, vibration: 20, turbulence: 68, speed: 115, expansion: 10, contraction: 0 } },
  { id: 'plasma', label: 'Plasma', materialId: 'plasma', defaults: { intensity: 120, vibration: 42, turbulence: 74, speed: 140, expansion: 24, contraction: 0 } },
  { id: 'mana', label: 'Mana', materialId: 'energy', defaults: { intensity: 95, vibration: 12, turbulence: 42, speed: 95, expansion: 15, contraction: 5 } },
  { id: 'aura', label: 'Aura', materialId: 'energy', defaults: { intensity: 110, vibration: 22, turbulence: 52, speed: 120, expansion: 20, contraction: 0 } },
  { id: 'electricity', label: 'Electricidad', materialId: 'electricity', defaults: { intensity: 125, vibration: 65, turbulence: 80, speed: 165, expansion: 12, contraction: 8 } },
];

// =========================================================
// 2. DEFAULT SURFACES (10 MAIN + 5 EXTRAS) & AGGREGATORS
// =========================================================
export const createDefaultSurfaceLayers = (): FxSurfaceLayerConfig[] => [
  { id: 'moss', label: 'Musgo', enabled: false, density: 45, scale: 90, intensity: 82, distribution: 'top', depth: 40, colorPrimary: '#84cc16', colorSecondary: '#365314', seed: 101 },
  { id: 'cracks', label: 'Grietas', enabled: false, density: 50, scale: 100, intensity: 88, distribution: 'crevices', depth: 65, colorPrimary: '#0c0a09', colorSecondary: '#292524', seed: 202 },
  { id: 'crystals', label: 'Cristales', enabled: false, density: 38, scale: 95, intensity: 90, distribution: 'edges', depth: 55, colorPrimary: '#e879f9', colorSecondary: '#7c3aed', seed: 303 },
  { id: 'lava', label: 'Lava', enabled: false, density: 42, scale: 100, intensity: 95, distribution: 'crevices', depth: 60, colorPrimary: '#fef08a', colorSecondary: '#f97316', seed: 404 },
  { id: 'water', label: 'Agua', enabled: false, density: 48, scale: 105, intensity: 76, distribution: 'bottom', depth: 35, colorPrimary: '#bae6fd', colorSecondary: '#0284c7', seed: 505 },
  { id: 'snow', label: 'Nieve', enabled: false, density: 55, scale: 100, intensity: 88, distribution: 'top', depth: 45, colorPrimary: '#ffffff', colorSecondary: '#cbd5e1', seed: 606 },
  { id: 'ice', label: 'Hielo', enabled: false, density: 46, scale: 95, intensity: 88, distribution: 'edges', depth: 52, colorPrimary: '#e0f2fe', colorSecondary: '#0284c7', seed: 656 },
  { id: 'plates', label: 'Placas', enabled: false, density: 52, scale: 110, intensity: 80, distribution: 'uniform', depth: 50, colorPrimary: '#cbd5e1', colorSecondary: '#475569', seed: 707 },
  { id: 'energy', label: 'Energía', enabled: false, density: 44, scale: 100, intensity: 92, distribution: 'edges', depth: 40, colorPrimary: '#ffffff', colorSecondary: '#38bdf8', seed: 808 },
  { id: 'electricity', label: 'Electricidad', enabled: false, density: 40, scale: 105, intensity: 96, distribution: 'edges', depth: 45, colorPrimary: '#ffffff', colorSecondary: '#0ea5e9', seed: 909 },
  { id: 'plasma', label: 'Plasma', enabled: false, density: 46, scale: 100, intensity: 94, distribution: 'clusters', depth: 48, colorPrimary: '#f5d0fe', colorSecondary: '#c026d3', seed: 959 },
  { id: 'custom', label: 'Personalizado', enabled: false, density: 45, scale: 100, intensity: 85, distribution: 'clusters', depth: 45, colorPrimary: '#f472b6', colorSecondary: '#7e22ce', seed: 1010 },
  // Extra surfaces
  { id: 'grass', label: 'Hierba', isExtra: true, enabled: false, density: 48, scale: 95, intensity: 84, distribution: 'top', depth: 38, colorPrimary: '#4ade80', colorSecondary: '#15803d', seed: 1111 },
  { id: 'mushrooms', label: 'Hongos', isExtra: true, enabled: false, density: 32, scale: 90, intensity: 86, distribution: 'clusters', depth: 42, colorPrimary: '#fb7185', colorSecondary: '#fef3c7', seed: 1212 },
  { id: 'surface_fire', label: 'Fuego superficial', isExtra: true, enabled: false, density: 42, scale: 100, intensity: 94, distribution: 'edges', depth: 35, colorPrimary: '#fde047', colorSecondary: '#ea580c', seed: 1313 },
  { id: 'frost', label: 'Escarcha', isExtra: true, enabled: false, density: 46, scale: 95, intensity: 80, distribution: 'edges', depth: 36, colorPrimary: '#f0f9ff', colorSecondary: '#38bdf8', seed: 1414 },
  { id: 'surface_smoke', label: 'Humo', isExtra: true, enabled: false, density: 40, scale: 115, intensity: 68, distribution: 'top', depth: 28, colorPrimary: '#cbd5e1', colorSecondary: '#475569', seed: 1515 },
];

export const SURFACE_DISTRIBUTION_OPTIONS: { id: FxSurfaceDistribution; label: string }[] = [
  { id: 'uniform', label: 'Uniforme' },
  { id: 'top', label: 'Parte superior' },
  { id: 'bottom', label: 'Zona inferior' },
  { id: 'edges', label: 'Bordes / Silueta' },
  { id: 'crevices', label: 'Grietas / Juntas' },
  { id: 'clusters', label: 'Cúmulos / Zonas' },
];

export const createDefaultAggregators = (): FxSurfaceAggregatorItem[] => [
  { id: 'rocks', label: 'Rocas', enabled: false, density: 45, scale: 100, speed: 75, color: '#78716c' },
  { id: 'dust', label: 'Polvo', enabled: false, density: 50, scale: 100, speed: 95, color: '#d6d3d1' },
  { id: 'sparks', label: 'Chispas', enabled: false, density: 52, scale: 100, speed: 125, color: '#fde047' },
  { id: 'ice', label: 'Hielo', enabled: false, density: 40, scale: 95, speed: 85, color: '#bae6fd' },
  { id: 'moss', label: 'Musgo', enabled: false, density: 42, scale: 90, speed: 50, color: '#65a30d' },
  { id: 'lava', label: 'Lava', enabled: false, density: 44, scale: 100, speed: 90, color: '#fb923c' },
  { id: 'fragments', label: 'Fragmentos', enabled: false, density: 48, scale: 105, speed: 110, color: '#a8a29e' },
];

export const createDefaultMaterialComposer = (): FxMaterialComposerConfig => ({
  enabled: false,
  constructorMode: false,
  activeStage: 'base',
  materialId: 'stone',
  baseShape: 'pillar',
  structure: { ...FX_MATERIAL_18_CATALOG[0].defaultStructure },
  silhouette: {
    topWidth: 100,
    midWidth: 100,
    bottomWidth: 100,
    height: 100,
    thickness: 100,
  },
  rotX: 0,
  rotY: 0,
  rotZ: 0,
  densityControls: {
    amount: 100,
    coverage: 100,
    distributionSpread: 100,
  },
  depthControls: {
    relief: 100,
    visualVolume: 100,
    thickness: 100,
  },
  rotations: {
    materialDeg: 0,
    surfaceDeg: 0,
    detailsDeg: 0,
    layersDeg: 0,
  },
  organicMode: false,
  directionMode: 'vertical',
  freeAngleDeg: 270,
  energy: {
    enabled: false,
    kind: 'ki',
    intensity: 105,
    vibration: 24,
    turbulence: 52,
    speed: 120,
    expansion: 12,
    contraction: 0,
  },
  surfaces: createDefaultSurfaceLayers(),
  aggregators: createDefaultAggregators(),
  particles: {
    enabled: false,
    count: 18,
    size: 2,
    speed: 110,
    color: '#fde047',
  },
  lighting: {
    keyLightDeg: 315,
    rimLight: 26,
    glowIntensity: 28,
    emission: 30,
    contrast: 105,
    ambientDistortion: 0,
    windLines: 0,
    tintColor: '#38bdf8',
    tintStrength: 0,
  },
  restyleBaseMaterial: false,
  palettePolicy: createDefaultPalettePolicy(),
  seed: 4096,
});

// =========================================================
// 3. VORONOI / PLATE CELL FIELD (SHARED FOR STRUCTURE & SURFACES)
// =========================================================
interface CellSample {
  nearestId: number;
  cellCenterX: number;
  cellCenterY: number;
  borderDist: number; // small near joints/seams
  gradX: number;
  gradY: number;
}

function sampleMaterialField(
  x: number,
  y: number,
  w: number,
  h: number,
  plateCount: number,
  irregularity: number,
  profile: FxIrregularityProfile,
  mode: FxMaterialStructureMode,
  directionMode: FxMaterialDirectionMode,
  freeAngleDeg: number,
  organicMode: boolean,
  phase: number,
  seed: number
): CellSample {
  const count = Math.max(2, Math.min(28, Math.round(plateCount)));
  const irr = clamp01(irregularity / 100);
  const nx = x / Math.max(1, w);
  const ny = y / Math.max(1, h);

  // Domain warp according to irregularity profile + organic mode
  const warpFreq = profile === 'jagged' ? 0.22 : profile === 'fractured' ? 0.17 : 0.11;
  const warpAmp = irr * (organicMode ? 5.2 : 3.6);
  const animDrift = organicMode ? phase * 2.4 : 0;
  const angRad = (freeAngleDeg * Math.PI) / 180;
  const driftX = directionMode === 'horizontal' ? animDrift : directionMode === 'free' ? Math.cos(angRad) * animDrift : 0;
  const driftY = directionMode === 'vertical' ? -animDrift : directionMode === 'free' ? Math.sin(angRad) * animDrift : 0;

  let wx = x + (smoothNoise(x * warpFreq + driftX, y * warpFreq + driftY, seed + 13) - 0.5) * warpAmp * 2;
  let wy = y + (smoothNoise(x * warpFreq - driftY, y * warpFreq + driftX, seed + 47) - 0.5) * warpAmp * 2;

  if (mode === 'fluid_bands') {
    const bandShift = Math.sin(ny * 8 + phase * Math.PI * 2 + nx * 3) * (2.5 + irr * 4);
    wx += bandShift;
  } else if (mode === 'fibrous') {
    if (directionMode === 'horizontal') wy += (smoothNoise(x * 0.05, y * 0.35, seed + 91) - 0.5) * 4;
    else wx += (smoothNoise(x * 0.35, y * 0.05, seed + 91) - 0.5) * 4;
  }

  let bestD = Infinity;
  let secondD = Infinity;
  let bestId = 0;
  let bestCx = x;
  let bestCy = y;

  for (let i = 0; i < count; i++) {
    const px = (0.14 + hash2d(i, 1, seed) * 0.72) * w;
    const py = (0.1 + hash2d(i, 2, seed) * 0.8) * h;
    let d: number;
    const dx = wx - px;
    const dy = wy - py;
    if (profile === 'jagged' || mode === 'crystalline') {
      // Manhattan / octagonal metric for crystal & angular rock facets
      d = Math.max(Math.abs(dx), Math.abs(dy)) * 0.8 + (Math.abs(dx) + Math.abs(dy)) * 0.35;
    } else if (mode === 'fibrous') {
      d = directionMode === 'horizontal' ? Math.hypot(dx * 0.45, dy * 1.45) : Math.hypot(dx * 1.45, dy * 0.45);
    } else {
      d = Math.hypot(dx, dy);
    }
    if (d < bestD) {
      secondD = bestD;
      bestD = d;
      bestId = i;
      bestCx = px;
      bestCy = py;
    } else if (d < secondD) {
      secondD = d;
    }
  }

  const borderDist = Math.max(0, secondD - bestD);
  const normScale = Math.max(1, Math.min(w, h) * 0.25);
  return {
    nearestId: bestId,
    cellCenterX: bestCx,
    cellCenterY: bestCy,
    borderDist,
    gradX: clamp01((wx - bestCx) / normScale + 0.5) * 2 - 1,
    gradY: clamp01((wy - bestCy) / normScale + 0.5) * 2 - 1,
  };
}

// =========================================================
// 4. PARAMETRIC BASE SILHOUETTE SYNTHESIS (CONSTRUCTOR MODE)
// =========================================================
export function synthesizeMaterialBaseGrid(
  composer: FxMaterialComposerConfig,
  palette: [string, string, string, string],
  width: number,
  height: number,
  phase: number
): (string | null)[][] {
  const w = Math.max(16, Math.min(256, Math.round(width)));
  const h = Math.max(16, Math.min(256, Math.round(height)));
  const grid = createBlankFxGrid(w, h);
  const cx = w * 0.5;
  const cy = h * 0.5;
  const minDim = Math.min(w, h);
  const irr = clamp01(composer.structure.irregularity / 100);
  const energyOn = composer.energy.enabled;
  const eSpeed = composer.energy.speed / 100;
  const eTurb = composer.energy.turbulence / 100;
  const eVib = composer.energy.vibration / 100;

  const hScale = clamp01(composer.silhouette.height / 100) * 1.15 + 0.2;
  const thickScale = (composer.silhouette.thickness / 100) * (1 + (energyOn ? (composer.energy.expansion - composer.energy.contraction) / 220 : 0));

  for (let y = 0; y < h; y++) {
    const ny = (y - cy) / Math.max(1, cy * 0.78 * hScale); // -1 top .. +1 bottom
    if (Math.abs(ny) > 1.12) continue;

    // Interpolate silhouette width profile topWidth / midWidth / bottomWidth
    const tTop = Math.max(0, -ny);
    const tBot = Math.max(0, ny);
    const silW =
      ny < 0
        ? (composer.silhouette.midWidth * (1 - tTop) + composer.silhouette.topWidth * tTop) / 100
        : (composer.silhouette.midWidth * (1 - tBot) + composer.silhouette.bottomWidth * tBot) / 100;

    for (let x = 0; x < w; x++) {
      const dx = (x - cx) / Math.max(2, minDim * 0.22 * silW * thickScale);
      const n1 = smoothNoise(x * 0.14, y * 0.14 + (composer.organicMode ? -phase * 3 * eSpeed : 0), composer.seed);
      const n2 = smoothNoise(x * 0.26 + phase * 2, y * 0.26, composer.seed + 59);
      const edgeNoise = (n1 - 0.5) * (0.28 + irr * 0.55 + (energyOn ? eTurb * 0.45 : 0));

      let inside = false;
      let lum = 0.55;

      switch (composer.baseShape) {
        case 'pillar': {
          // Architectural rock/crystal/metal pillar matching reference screenshot aesthetic
          const topCut = -0.92 + (n1 - 0.5) * (0.14 + irr * 0.18);
          const botCut = 0.94;
          const halfSpan = 0.88 + edgeNoise * 0.35;
          inside = ny >= topCut && ny <= botCut && Math.abs(dx) <= halfSpan;
          lum = 0.78 - ((dx + 1) * 0.24) - (ny + 1) * 0.12;
          break;
        }
        case 'block': {
          const bound = 0.96 + edgeNoise * 0.52;
          const rad = Math.max(Math.abs(dx), Math.abs(ny) * 0.95);
          inside = rad <= bound;
          lum = 0.82 - (dx * 0.25 + ny * 0.2) - rad * 0.18;
          break;
        }
        case 'crystal_cluster': {
          const cMain = Math.abs(dx) + Math.max(0, -ny) * 0.55 <= 0.72 + (ny > 0 ? 0.2 : 0) + edgeNoise * 0.25;
          const cLeft = Math.abs(dx + 0.68) * 1.3 + Math.max(0, -ny + 0.25) * 0.65 <= 0.58;
          const cRight = Math.abs(dx - 0.7) * 1.3 + Math.max(0, -ny + 0.32) * 0.65 <= 0.54;
          inside = (cMain || cLeft || cRight) && ny <= 0.96;
          lum = dx < 0 ? 0.86 - Math.abs(ny) * 0.18 : 0.46 - ny * 0.15;
          break;
        }
        case 'sphere': {
          const dist = Math.hypot(dx * 0.78, ny * 0.85) + edgeNoise * (composer.organicMode ? 0.32 : 0.12);
          inside = dist <= 0.95;
          lum = 0.92 - dist * 0.65;
          break;
        }
        case 'flame':
        case 'aura': {
          const up = clamp01((1 - ny) * 0.5);
          const flameTaper = composer.baseShape === 'flame' ? 1 - up * 0.72 : 1 - Math.abs(up - 0.35) * 0.55;
          const ripple = Math.sin(up * 9 - phase * Math.PI * 2 * eSpeed + n2 * 4) * (0.18 + eTurb * 0.28);
          const halfSpan = flameTaper * (0.95 + ripple + edgeNoise * 0.45);
          inside = ny >= -1.02 && ny <= 0.98 && Math.abs(dx) <= halfSpan;
          lum = 0.94 - Math.abs(dx) / Math.max(0.15, halfSpan) * 0.68 - up * 0.18;
          break;
        }
        case 'bolt': {
          const zig = Math.sin(ny * 7 + phase * 6 * eSpeed) * 0.55 + (n2 - 0.5) * 0.65;
          const distBolt = Math.abs(dx - zig);
          inside = Math.abs(ny) <= 1.0 && distBolt <= 0.26 + (1 - Math.abs(ny)) * 0.16;
          lum = 0.98 - distBolt * 1.9;
          break;
        }
        case 'cloud': {
          const puff1 = Math.hypot(dx * 0.72, ny * 0.85);
          const puff2 = Math.hypot((dx - 0.52) * 0.8, (ny + 0.15) * 0.95);
          const puff3 = Math.hypot((dx + 0.52) * 0.8, (ny + 0.18) * 0.95);
          const dMin = Math.min(puff1, puff2, puff3) + edgeNoise * 0.4;
          inside = dMin <= 0.82;
          lum = 0.86 - dMin * 0.58 - ny * 0.12;
          break;
        }
      }

      // Apply energy vibration cutout shimmer if energy is active
      if (inside && energyOn && eVib > 0.15) {
        const vibFlicker = hash2d(x, y, composer.seed + Math.round(phase * 24));
        if (Math.abs(dx) > 0.78 && vibFlicker < eVib * 0.22) inside = false;
      }

      if (!inside) continue;
      lum = clamp01(lum);
      grid[y][x] = lum > 0.72 ? palette[0] : lum > 0.46 ? palette[1] : lum > 0.22 ? palette[2] : palette[3];
    }
  }

  return grid;
}

function rotate2DCoord(x: number, y: number, cx: number, cy: number, deg: number): { rx: number; ry: number } {
  if (!deg) return { rx: x, ry: y };
  const rad = (deg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const dx = x - cx;
  const dy = y - cy;
  return { rx: cx + dx * c - dy * s, ry: cy + dx * s + dy * c };
}

function rotateGrid2D(grid: (string | null)[][], deg: number): (string | null)[][] {
  if (!deg || Math.abs(deg) < 0.5) return grid;
  const h = grid.length;
  const w = grid[0]?.length || 0;
  const out = createBlankFxGrid(w, h);
  const cx = w * 0.5;
  const cy = h * 0.5;
  const rad = (-deg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const sx = Math.round(cx + dx * c - dy * s);
      const sy = Math.round(cy + dx * s + dy * c);
      if (sy >= 0 && sy < h && sx >= 0 && sx < w && grid[sy]?.[sx]) {
        out[y][x] = grid[sy][sx];
      }
    }
  }
  return out;
}

// =========================================================
// 5. SURFACE STRUCTURE & MATERIAL SHADER (ALL 18 MATERIALS)
// =========================================================
export function applyMaterialStructureToGrid(
  grid: (string | null)[][],
  material: FxMaterialProfile,
  composer: FxMaterialComposerConfig,
  phase: number,
  paletteContext?: { mode: FxPaletteMode; palette: string[] },
  preserveSourceBase: boolean = false
): { grid: (string | null)[][]; seamMask: Float32Array } {
  const h = grid.length;
  const w = grid[0]?.length || 0;
  const out = preserveSourceBase ? grid.map((r) => [...r]) : createBlankFxGrid(w, h);
  const seamMask = new Float32Array(w * h);

  const palActive = Boolean(paletteContext && paletteContext.mode !== 'free' && paletteContext.palette.length > 0);
  const rampPalette: string[] = palActive
    ? paletteContext!.palette
    : material.palette;

  const st = composer.structure;
  const densAmt = (composer.densityControls?.amount ?? 100) / 100;
  const relMul = (composer.depthControls?.relief ?? 100) / 100;
  const volMul = (composer.depthControls?.visualVolume ?? 100) / 100;
  const matRotDeg = composer.rotations?.materialDeg ?? 0;

  const keyRad = (composer.lighting.keyLightDeg * Math.PI) / 180;
  const lx = Math.cos(keyRad);
  const ly = Math.sin(keyRad);
  const ditherAmt = (material.ditherStrength / 100) * 0.18;
  const roughAmt = (material.roughness / 100) * 0.14;
  const protAmt = (st.protrusion / 100) * 0.42 * relMul;
  const seamAmt = (st.seamContrast / 100) * 0.65 * Math.max(0.4, relMul);
  const sepAmt = (st.separationDepth / 100) * 0.35 * relMul;
  const seamW = Math.max(0.4, (st.seamWidth / 30) * 2.6);
  const contrastMult = ((composer.lighting.contrast || 100) / 100) * (0.7 + volMul * 0.3);
  const effectivePlates = Math.max(2, Math.min(28, Math.round(st.plateCount * Math.max(0.4, densAmt))));
  const cx = w * 0.5;
  const cy = h * 0.5;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = grid[y]?.[x];
      if (!px) continue;

      const { rx, ry } = rotate2DCoord(x, y, cx, cy, matRotDeg);
      const cell = sampleMaterialField(
        rx,
        ry,
        w,
        h,
        effectivePlates,
        st.irregularity,
        st.irregularityProfile,
        st.structureMode,
        composer.directionMode,
        composer.freeAngleDeg,
        composer.organicMode,
        phase,
        composer.seed
      );

      // Compute seam / crack normalized factor (1 = right on seam)
      const seamFactor = st.seamWidth <= 0 ? 0 : clamp01(1 - cell.borderDist / seamW);
      seamMask[y * w + x] = seamFactor;

      if (preserveSourceBase) {
        continue;
      }

      const baseLum = colorLum(px);
      const cellTone = (hash2d(cell.nearestId, 9, composer.seed) - 0.5) * (0.14 + protAmt * 0.3);
      const bevel = -(cell.gradX * lx + cell.gradY * ly) * protAmt;
      const volDepthBoost = palActive ? 0 : ((y / Math.max(1, h)) - 0.5) * -0.14 * (volMul - 1);
      const effectiveContrastMult = palActive ? 1 : contrastMult;
      const energyBoost = composer.energy.enabled ? ((composer.energy.intensity - 100) / 100) * 0.25 : 0;
      const bayer = (BAYER_4X4[y & 3][x & 3] / 16 - 0.5) * ditherAmt;
      const grain = (hash2d(x, y, composer.seed + 719) - 0.5) * roughAmt;

      const glowingSeamMaterial =
        material.baseType === 'lava' ||
        material.baseType === 'plasma' ||
        material.baseType === 'energy' ||
        material.baseType === 'electricity' ||
        material.baseType === 'chakra' ||
        material.baseType === 'ki';

      const seamDelta = glowingSeamMaterial
        ? seamFactor * seamAmt * 0.55 - seamFactor * sepAmt * 0.1
        : -seamFactor * (seamAmt + sepAmt * 0.65);

      let lum =
        0.5 +
        (baseLum - 0.5) * effectiveContrastMult +
        cellTone +
        bevel +
        volDepthBoost +
        seamDelta +
        energyBoost +
        bayer +
        grain;

      lum = clamp01(lum);
      if (palActive) {
        // When Mantener Paleta Actual / Paleta Estricta is active, geometric changes
        // (Número de placas, Irregularidad, Saliente, Profundidad, Volumen) NEVER invent
        // new colors — every pixel strictly maps inside rampPalette[].
        const pal = rampPalette;
        if (pal.length === 1) {
          out[y][x] = pal[0];
        } else {
          const idx = Math.max(0, Math.min(pal.length - 1, Math.round((1 - lum) * (pal.length - 1))));
          out[y][x] = pal[idx];
        }
      } else if (st.structureMode === 'smooth_grad' || composer.organicMode) {
        if (lum > 0.72) out[y][x] = mixHex(material.palette[1], material.palette[0], (lum - 0.72) / 0.28);
        else if (lum > 0.42) out[y][x] = mixHex(material.palette[2], material.palette[1], (lum - 0.42) / 0.3);
        else out[y][x] = mixHex(material.palette[3], material.palette[2], lum / 0.42);
      } else {
        if (lum > 0.74) out[y][x] = material.palette[0];
        else if (lum > 0.49) out[y][x] = material.palette[1];
        else if (lum > 0.24) out[y][x] = material.palette[2];
        else out[y][x] = material.palette[3];
      }
    }
  }

  return { grid: out, seamMask };
}

// =========================================================
// 6. SUPERFICIES OVERLAY ENGINE (INCLUDING HIELO & PLASMA + ROTATION/DENSITY)
// =========================================================
export function applySurfaceOverlaysToGrid(
  grid: (string | null)[][],
  seamMask: Float32Array,
  surfaces: FxSurfaceLayerConfig[],
  phase: number,
  options?: {
    surfaceRotDeg?: number;
    detailsRotDeg?: number;
    coverageBoost?: number;
    spreadBoost?: number;
    depthMul?: number;
    paletteContext?: { mode: FxPaletteMode; palette: string[] };
  }
): (string | null)[][] {
  const active = surfaces.filter((s) => s.enabled && s.intensity > 0 && s.density > 0);
  if (active.length === 0) return grid;

  const h = grid.length;
  const w = grid[0]?.length || 0;
  const out = grid.map((r) => [...r]);
  const cx = w * 0.5;
  const cy = h * 0.5;
  const surfRot = options?.surfaceRotDeg ?? 0;
  const detRot = options?.detailsRotDeg ?? 0;
  const covMul = options?.coverageBoost ?? 1;
  const spreadMul = options?.spreadBoost ?? 1;
  const depthMul = options?.depthMul ?? 1;
  const palCtx = options?.paletteContext;
  const palActive = Boolean(palCtx && palCtx.mode !== 'free' && palCtx.palette.length > 0);
  const mapSurfRole = (rawHex: string, role: 'highlight' | 'mid' | 'shadow' | 'deep') =>
    palActive ? conserveModifierRoleColor(rawHex, role, palCtx!.palette, palCtx!.mode) : rawHex;

  // Precompute top exposure, bottom exposure, and perimeter distance quickly
  const topDist = new Uint16Array(w * h);
  const botDist = new Uint16Array(w * h);
  const isEdgeMask = new Uint8Array(w * h);

  for (let x = 0; x < w; x++) {
    let seenTop = 99;
    for (let y = 0; y < h; y++) {
      if (grid[y][x]) seenTop = Math.min(99, seenTop + 1);
      else seenTop = 0;
      topDist[y * w + x] = seenTop;
    }
    let seenBot = 99;
    for (let y = h - 1; y >= 0; y--) {
      if (grid[y][x]) seenBot = Math.min(99, seenBot + 1);
      else seenBot = 0;
      botDist[y * w + x] = seenBot;
    }
  }

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!grid[y][x]) continue;
      if (
        x === 0 ||
        x === w - 1 ||
        y === 0 ||
        y === h - 1 ||
        !grid[y - 1][x] ||
        !grid[y + 1][x] ||
        !grid[y][x - 1] ||
        !grid[y][x + 1]
      ) {
        isEdgeMask[y * w + x] = 1;
      }
    }
  }

  for (const layer of active) {
    const dens = clamp01((layer.density / 100) * covMul);
    const scaleFreq = 0.22 / Math.max(0.25, (layer.scale / 100) * spreadMul);
    const intens = clamp01(layer.intensity / 100);
    const depthBias = clamp01((layer.depth / 100) * depthMul);
    const effRot = layer.isExtra ? detRot : surfRot;
    const isCrackOrSmoke = layer.id === 'cracks' || layer.id === 'surface_smoke';
    const effPrimary = mapSurfRole(layer.colorPrimary, isCrackOrSmoke ? 'shadow' : 'highlight');
    const effSecondary = mapSurfRole(layer.colorSecondary, isCrackOrSmoke ? 'deep' : 'shadow');

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const baseColor = out[y][x];
        const idx = y * w + x;

        const canProtrude =
          layer.id === 'crystals' ||
          layer.id === 'ice' ||
          layer.id === 'grass' ||
          layer.id === 'mushrooms' ||
          layer.id === 'electricity' ||
          layer.id === 'plasma' ||
          layer.id === 'surface_fire' ||
          layer.id === 'energy';

        const belowSolid = y + 1 < h && Boolean(grid[y + 1][x]);
        const adjSolid =
          (x > 0 && Boolean(grid[y][x - 1])) ||
          (x < w - 1 && Boolean(grid[y][x + 1])) ||
          belowSolid ||
          (y > 0 && Boolean(grid[y - 1][x]));

        if (!baseColor && !(canProtrude && adjSolid)) continue;

        let distWeight = 1;
        const tD = topDist[idx];
        const bD = botDist[idx];
        const sMask = seamMask[idx] || 0;
        const { rx, ry } = rotate2DCoord(x, y, cx, cy, effRot);

        switch (layer.distribution) {
          case 'top': {
            const reach = 1 + Math.round(depthBias * 5 * spreadMul);
            distWeight = baseColor ? (tD >= 1 && tD <= reach ? 1 - (tD - 1) / Math.max(1, reach) : 0) : belowSolid ? 0.85 : 0;
            break;
          }
          case 'bottom': {
            const reach = 1 + Math.round(depthBias * 5 * spreadMul);
            distWeight = baseColor && bD >= 1 && bD <= reach ? 1 - (bD - 1) / Math.max(1, reach) : 0;
            break;
          }
          case 'edges': {
            distWeight = isEdgeMask[idx] ? 1 : canProtrude && adjSolid && !baseColor ? 0.72 : depthBias * 0.25;
            break;
          }
          case 'crevices': {
            distWeight = baseColor ? clamp01(sMask * (1 + depthBias * 0.8)) : 0;
            break;
          }
          case 'clusters': {
            const cNoise = smoothNoise(rx * scaleFreq * 0.7, ry * scaleFreq * 0.7, layer.seed + 55);
            distWeight = cNoise > 0.56 - dens * 0.22 ? 1 : 0;
            break;
          }
          case 'uniform':
          default:
            distWeight = baseColor ? 0.88 : 0;
            break;
        }

        if (distWeight <= 0.08) continue;

        const n = smoothNoise(rx * scaleFreq + (layer.id === 'water' || layer.id === 'surface_fire' || layer.id === 'plasma' ? phase * 2 : 0), ry * scaleFreq, layer.seed);
        const detailHash = hash2d(Math.round(rx), Math.round(ry), layer.seed + (layer.id === 'electricity' || layer.id === 'plasma' ? Math.round(phase * 16) : 0));

        let hit = false;
        let surfColor = effPrimary;

        if (layer.id === 'cracks') {
          const ridge = 1 - Math.abs(smoothNoise(rx * scaleFreq * 1.4, ry * scaleFreq * 1.4, layer.seed) - 0.5) * 2;
          hit = (sMask > 0.58 - dens * 0.25 || ridge > 0.9 - dens * 0.14) && distWeight > 0.2;
          surfColor = depthBias > 0.55 && sMask > 0.7 ? effPrimary : effSecondary;
        } else if (layer.id === 'electricity' || layer.id === 'energy') {
          const boltWave = Math.abs(Math.sin(rx * scaleFreq * 2.4 + ry * scaleFreq * 1.9 + phase * Math.PI * 2 + n * 5));
          hit = boltWave > 0.91 - dens * 0.18 && distWeight > 0.3 && detailHash > 0.22;
          surfColor = boltWave > 0.95 ? effPrimary : effSecondary;
        } else if (layer.id === 'plasma') {
          const cellOrb = Math.sin(rx * scaleFreq * 2.1 + n * 4 - phase * Math.PI * 2) * Math.cos(ry * scaleFreq * 2.1 + phase * Math.PI * 2);
          hit = Math.abs(cellOrb) > 0.62 - dens * 0.28 && distWeight > 0.25;
          surfColor = Math.abs(cellOrb) > 0.78 ? effPrimary : effSecondary;
        } else if (layer.id === 'crystals' || layer.id === 'frost' || layer.id === 'ice') {
          const spike = smoothNoise(rx * scaleFreq * 1.8, ry * scaleFreq * 1.8, layer.seed);
          hit = spike > 0.68 - dens * 0.3 && distWeight > 0.35;
          surfColor = spike > 0.8 ? effPrimary : effSecondary;
        } else if (layer.id === 'mushrooms') {
          hit = detailHash > 0.94 - dens * 0.16 && distWeight > 0.4;
          surfColor = effPrimary;
          if (hit && y + 1 < h) plotSafe(out, x, y + 1, effSecondary);
        } else if (layer.id === 'plates') {
          const band = ((Math.round(rx) + Math.round(ry) * 2) % Math.max(3, Math.round(8 * (layer.scale / 100)))) === 0;
          hit = band && n > 0.45 - dens * 0.2 && distWeight > 0.2;
          surfColor = n > 0.6 ? effPrimary : effSecondary;
        } else {
          const threshold = 0.72 - dens * 0.45 - distWeight * 0.18;
          hit = n > threshold && distWeight > 0.22;
          surfColor = n > threshold + 0.18 ? effPrimary : effSecondary;
        }

        if (!hit) continue;
        if (baseColor) {
          if (palActive) {
            if (palCtx!.mode === 'strict' || palCtx!.mode === 'custom') {
              out[y][x] = intens >= 0.42 ? surfColor : baseColor;
            } else {
              // 'adapt': dither cleanly between conserved baseColor and surfColor instead of generating mushy mixHex shades
              const bayerThr = BAYER_4X4[y & 3][x & 3] / 16;
              out[y][x] = intens >= 0.82 || intens > bayerThr * 0.9 ? surfColor : baseColor;
            }
          } else {
            out[y][x] = intens > 0.85 ? surfColor : mixHex(baseColor, surfColor, intens);
          }
        } else {
          out[y][x] = surfColor;
        }
      }
    }
  }

  return out;
}

// =========================================================
// 7. SURFACE AGGREGATORS + PARTICLES OVERLAY
// =========================================================
export function applyAggregatorsAndParticlesToGrid(
  grid: (string | null)[][],
  aggregators: FxSurfaceAggregatorItem[],
  particlesCfg: FxMaterialComposerConfig['particles'],
  phase: number,
  seed: number,
  paletteContext?: { mode: FxPaletteMode; palette: string[] }
): (string | null)[][] {
  const activeAggs = aggregators.filter((a) => a.enabled && a.density > 0);
  if (activeAggs.length === 0 && (!particlesCfg.enabled || particlesCfg.count <= 0)) {
    return grid;
  }

  const h = grid.length;
  const w = grid[0]?.length || 0;
  const out = grid.map((r) => [...r]);
  const palActive = Boolean(paletteContext && paletteContext.mode !== 'free' && paletteContext.palette.length > 0);
  const brightTone = palActive
    ? conserveModifierRoleColor('#ffffff', 'highlight', paletteContext!.palette, paletteContext!.mode)
    : '#ffffff';

  // Collect surface anchor pixels (primarily perimeter / silhouette points)
  const anchors: [number, number][] = [];
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      if (!grid[y][x]) continue;
      if (!grid[y - 1][x] || !grid[y + 1][x] || !grid[y][x - 1] || !grid[y][x + 1]) {
        anchors.push([x, y]);
      }
    }
  }
  const fallbackCx = w * 0.5;
  const fallbackCy = h * 0.5;

  for (let aIdx = 0; aIdx < activeAggs.length; aIdx++) {
    const agg = activeAggs[aIdx];
    const effAggColor = palActive
      ? conserveModifierRoleColor(agg.color, 'mid', paletteContext!.palette, paletteContext!.mode)
      : agg.color;
    const effDark = palActive
      ? conserveModifierRoleColor(agg.color, 'deep', paletteContext!.palette, paletteContext!.mode)
      : mixHex(effAggColor, '#1e293b', 0.35);
    const effLight = palActive
      ? conserveModifierRoleColor(agg.color, 'highlight', paletteContext!.palette, paletteContext!.mode)
      : mixHex(effAggColor, '#ffffff', 0.35);
    const count = Math.max(2, Math.round((agg.density / 100) * 20));
    const speed = agg.speed / 100;
    const radScale = Math.max(0.5, agg.scale / 100);

    for (let i = 0; i < count; i++) {
      const life = ((i / count) + phase * speed * 0.85) % 1;
      const anchor =
        anchors.length > 0
          ? anchors[Math.floor(hash2d(i, aIdx * 17, seed) * anchors.length)]
          : [fallbackCx + (hash2d(i, 1, seed) - 0.5) * w * 0.5, fallbackCy + (hash2d(i, 2, seed) - 0.5) * h * 0.5];
      const outDirX = anchor[0] - fallbackCx;
      const pushX = (outDirX >= 0 ? 1 : -1) * (1 + life * 4);
      const liftY = agg.id === 'lava' ? Math.sin(life * Math.PI) * -4 : -life * 6;
      const px = anchor[0] + pushX + Math.sin(life * 6 + i) * 1.4;
      const py = anchor[1] + liftY;

      if (agg.id === 'rocks' || agg.id === 'fragments' || agg.id === 'ice') {
        const sz = Math.max(1, Math.round(1.6 * radScale));
        for (let dy = 0; dy < sz; dy++) {
          for (let dx = 0; dx < sz; dx++) {
            plotSafe(out, px + dx, py + dy, dx === 0 && dy === 0 ? effLight : effAggColor);
          }
        }
      } else if (agg.id === 'sparks' || agg.id === 'lava') {
        plotSafe(out, px, py, brightTone);
        plotSafe(out, px, py + 1, effAggColor);
      } else {
        // dust / moss
        plotSafe(out, px, py, effAggColor);
        if (radScale > 1.05) plotSafe(out, px + 1, py, effDark);
      }
    }
  }

  // Composer integrated particles
  if (particlesCfg.enabled && particlesCfg.count > 0) {
    const effPartColor = palActive
      ? conserveModifierRoleColor(particlesCfg.color, 'mid', paletteContext!.palette, paletteContext!.mode)
      : particlesCfg.color;
    const pCount = Math.min(80, Math.round(particlesCfg.count));
    const pSpeed = particlesCfg.speed / 100;
    const pRad = Math.max(0.5, particlesCfg.size * 0.5);
    for (let i = 0; i < pCount; i++) {
      const life = ((i / pCount) + phase * pSpeed) % 1;
      const px = (0.15 + hash2d(i, 71, seed) * 0.7) * w + Math.sin(life * 7 + i) * 2.5;
      const py = h * 0.88 - life * h * 0.78;
      if (pRad <= 0.7) {
        plotSafe(out, px, py, life < 0.3 ? brightTone : effPartColor);
      } else {
        const ce = Math.ceil(pRad);
        for (let dy = -ce; dy <= ce; dy++) {
          for (let dx = -ce; dx <= ce; dx++) {
            if (dx * dx + dy * dy <= pRad * pRad) {
              plotSafe(out, px + dx, py + dy, life < 0.25 ? brightTone : effPartColor);
            }
          }
        }
      }
    }
  }

  return out;
}

// =========================================================
// 8. LIGHTING STAGE (RIM, GLOW HALO, WIND LINES, OUTLINE)
// =========================================================
export function applyMaterialLightingToGrid(
  grid: (string | null)[][],
  material: FxMaterialProfile,
  lighting: FxMaterialComposerConfig['lighting'],
  phase: number,
  paletteContext?: { mode: FxPaletteMode; palette: string[] }
): (string | null)[][] {
  const h = grid.length;
  const w = grid[0]?.length || 0;
  const out = grid.map((r) => [...r]);

  const palActive = Boolean(paletteContext && paletteContext.mode !== 'free' && paletteContext.palette.length > 0);
  const pal = palActive ? paletteContext!.palette : material.palette;
  const rimHighlight = pal[0] || material.palette[0];
  const haloColor = pal[Math.min(1, pal.length - 1)] || material.palette[1];
  const outerColor = pal[Math.min(2, pal.length - 1)] || material.palette[2];
  const windColor = palActive ? pal[0] : '#e2e8f0';
  const distortColor = palActive ? haloColor : '#bae6fd';
  const outlineHex = palActive
    ? findNearestPaletteColor(material.outlineColor || '#0b0d14', pal)
    : material.outlineColor || '#0b0d14';

  const keyRad = (lighting.keyLightDeg * Math.PI) / 180;
  const kx = Math.cos(keyRad);
  const ky = Math.sin(keyRad);
  const rimStr = clamp01(lighting.rimLight / 100);
  const glowStr = clamp01(lighting.glowIntensity / 100);

  // 1. Rim light on lit silhouette perimeter
  if (rimStr > 0.08) {
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const c = grid[y][x];
        if (!c) continue;
        const emptyPrevX = !grid[y][x - 1];
        const emptyNextX = !grid[y][x + 1];
        const emptyPrevY = !grid[y - 1][x];
        const emptyNextY = !grid[y + 1][x];
        if (!emptyPrevX && !emptyNextX && !emptyPrevY && !emptyNextY) continue;
        const nx = (emptyPrevX ? -1 : 0) + (emptyNextX ? 1 : 0);
        const ny = (emptyPrevY ? -1 : 0) + (emptyNextY ? 1 : 0);
        const dot = nx * kx + ny * ky;
        if (dot > 0.15) {
          if (palActive) {
            // Never mix/invent new rim colors when palette conservation is active
            out[y][x] = rimStr >= 0.22 ? rimHighlight : c;
          } else {
            out[y][x] = mixHex(c, rimHighlight, rimStr * 0.72);
          }
        }
      }
    }
  }

  // 2. Soft pixelated glow halo around bright pixels
  if (glowStr > 0.25) {
    const spread = glowStr > 0.65 ? 2 : 1;
    for (let y = spread; y < h - spread; y++) {
      for (let x = spread; x < w - spread; x++) {
        if (out[y][x]) continue;
        const hasNear = Boolean(grid[y - 1]?.[x] || grid[y + 1]?.[x] || grid[y]?.[x - 1] || grid[y]?.[x + 1]);
        if (hasNear && ((x + y) & 1) === 0) {
          out[y][x] = haloColor;
        } else if (
          spread === 2 &&
          !hasNear &&
          ((x + y) & 3) === 0 &&
          Boolean(grid[y - 2]?.[x] || grid[y + 2]?.[x] || grid[y]?.[x - 2] || grid[y]?.[x + 2])
        ) {
          out[y][x] = outerColor;
        }
      }
    }
  }

  // 3. Optional wind streams & ambient distortion waves
  if (lighting.windLines > 5) {
    const streams = Math.max(2, Math.round((lighting.windLines / 100) * 8));
    for (let s = 0; s < streams; s++) {
      const prog = ((s / streams) + phase * 1.1) % 1;
      const sx = w * (0.18 + (s / streams) * 0.64);
      const sy = h * (0.9 - prog * 0.72);
      for (let k = 0; k < 5; k++) {
        if (sy - k >= 0 && sy - k < h) {
          const ix = Math.round(sx + Math.sin(k * 0.7 + phase * 6) * 1.2);
          if (ix >= 0 && ix < w && !out[Math.round(sy - k)][ix]) {
            out[Math.round(sy - k)][ix] = windColor;
          }
        }
      }
    }
  }

  if (lighting.ambientDistortion > 10) {
    const bands = Math.max(2, Math.round((lighting.ambientDistortion / 100) * 5));
    for (let b = 0; b < bands; b++) {
      const prog = ((b / bands) + phase * 0.8) % 1;
      const ly = Math.round(h * (0.85 - prog * 0.65));
      if (ly < 0 || ly >= h) continue;
      for (let x = Math.round(w * 0.16); x < Math.round(w * 0.84); x += 3) {
        const wy = Math.round(ly + Math.sin(x * 0.4 + phase * 8) * 1.4);
        if (wy >= 0 && wy < h && !out[wy][x]) {
          out[wy][x] = distortColor;
        }
      }
    }
  }

  // 4. Emisión core highlight + Color adicional de iluminación (tint)
  const emissionStr = clamp01((lighting.emission ?? 0) / 100);
  const tintStr = clamp01((lighting.tintStrength ?? 0) / 100);
  const tintHex = lighting.tintColor || '#38bdf8';

  if (emissionStr > 0.08 || tintStr > 0.05) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const px = out[y][x];
        if (!px) continue;
        let nextPx = px;
        if (emissionStr > 0.08) {
          const lum = colorLum(nextPx);
          if (lum > 0.52 - emissionStr * 0.25) {
            nextPx = palActive
              ? pal[0]
              : mixHex(nextPx, rimHighlight, emissionStr * 0.58);
          }
        }
        if (tintStr > 0.05 && (!palActive || paletteContext?.mode !== 'strict')) {
          nextPx = mixHex(nextPx, tintHex, tintStr * 0.55);
        }
        out[y][x] = nextPx;
      }
    }
  }

  // 5. Crisp 1px outline when enabled
  if (material.useOutline) {
    const pts: [number, number][] = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (out[y][x] !== null) continue;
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
      out[y][x] = outlineHex;
    }
  }

  return out;
}

// =========================================================
// 9. COMPLETE PIPELINE EXECUTOR
//    Material Base -> Deformadores -> Superficies -> Partículas -> Iluminación -> Final
// =========================================================
export function runMaterialFxPipelineOnGrid(
  sourceGrid: (string | null)[][] | null,
  composer: FxMaterialComposerConfig,
  materialProfile: FxMaterialProfile,
  externalMorphology: FxMorphologyConfig,
  externalDeformers: FxDeformerConfig,
  width: number,
  height: number,
  phase: number,
  studioPalettes?: StudioPaletteContext,
  fallbackActivePalette?: string[],
  editScope: FxEditScopeMode = 'both'
): (string | null)[][] {
  // 0. Resolve Palette Conservation / Inheritance before overlays mutate source colors
  const skipPaletteMutation = editScope === 'morphology_only';
  const skipMorphologyMutation = editScope === 'palette_only';

  const resolvedPal = skipPaletteMutation
    ? { active: false, effectiveMode: 'free' as FxPaletteMode, palette: [] as string[], sourceLabel: '' }
    : resolveEffectiveFxPalette({
        policy: composer.palettePolicy,
        sourceGrid: composer.constructorMode ? null : sourceGrid,
        materialPalette: materialProfile.palette,
        studioPalettes,
        fallbackActivePalette,
      });
  const paletteContext = resolvedPal.active
    ? { mode: resolvedPal.effectiveMode, palette: resolvedPal.palette }
    : undefined;
  const baseSynthPalette: [string, string, string, string] =
    paletteContext && paletteContext.palette.length >= 2
      ? [
          paletteContext.palette[0],
          paletteContext.palette[Math.min(1, paletteContext.palette.length - 1)],
          paletteContext.palette[Math.min(2, paletteContext.palette.length - 1)],
          paletteContext.palette[Math.min(3, paletteContext.palette.length - 1)],
        ]
      : materialProfile.palette;

  // 1. Material Base (either built fresh in Constructor Mode OR shading incoming source FX)
  const depthThicknessMul = (composer.depthControls?.thickness ?? 100) / 100;
  const effectiveThickness = Math.max(30, Math.min(200, Math.round(composer.silhouette.thickness * depthThicknessMul)));

  let baseGrid: (string | null)[][];
  if (composer.constructorMode || !sourceGrid) {
    baseGrid = synthesizeMaterialBaseGrid(
      { ...composer, silhouette: { ...composer.silhouette, thickness: effectiveThickness } },
      baseSynthPalette,
      width,
      height,
      phase
    );
  } else {
    baseGrid = sourceGrid.map((r) => [...r]);
  }

  // 2. Apply Silhouette + 3D Rotation + Organic/Direction + Morphology & Deformers
  const mergedMorph: FxMorphologyConfig = composer.constructorMode
    ? {
        ...DEFAULT_FX_MORPHOLOGY,
        enabled:
          composer.silhouette.topWidth !== 100 ||
          composer.silhouette.midWidth !== 100 ||
          composer.silhouette.bottomWidth !== 100 ||
          composer.silhouette.height !== 100 ||
          effectiveThickness !== 100 ||
          (externalMorphology.symmetryMode !== undefined && externalMorphology.symmetryMode !== 'none'),
        topWidth: composer.silhouette.topWidth,
        midWidth: composer.silhouette.midWidth,
        bottomWidth: composer.silhouette.bottomWidth,
        overallHeight: composer.silhouette.height,
        thickness: effectiveThickness,
        symmetryMode: externalMorphology.symmetryMode || 'none',
      }
    : externalMorphology;

  const mergedDef: FxDeformerConfig = {
    ...(externalDeformers || DEFAULT_FX_DEFORMERS),
    enabled:
      externalDeformers.enabled ||
      composer.rotX !== 0 ||
      composer.rotY !== 0 ||
      composer.rotZ !== 0 ||
      composer.organicMode ||
      composer.energy.enabled,
    rotX: externalDeformers.rotX !== 0 ? externalDeformers.rotX : composer.rotX,
    rotY: externalDeformers.rotY !== 0 ? externalDeformers.rotY : composer.rotY,
    rotZ: externalDeformers.rotZ !== 0 ? externalDeformers.rotZ : composer.rotZ,
    organicMode: externalDeformers.organicMode || composer.organicMode,
    directionMode: externalDeformers.enabled ? externalDeformers.directionMode : composer.directionMode,
    directionDeg: externalDeformers.enabled ? externalDeformers.directionDeg : composer.freeAngleDeg,
    turbulence: composer.energy.enabled
      ? Math.max(externalDeformers.turbulence, composer.energy.turbulence)
      : externalDeformers.turbulence,
    vibration: composer.energy.enabled
      ? Math.max(externalDeformers.vibration, composer.energy.vibration)
      : externalDeformers.vibration,
    expansion: composer.energy.enabled
      ? Math.max(externalDeformers.expansion, composer.energy.expansion)
      : externalDeformers.expansion,
    contraction: composer.energy.enabled
      ? Math.max(externalDeformers.contraction, composer.energy.contraction)
      : externalDeformers.contraction,
    visualSpeed: composer.energy.enabled ? composer.energy.speed : externalDeformers.visualSpeed,
  };

  const deformed = skipMorphologyMutation
    ? baseGrid
    : applyMorphologyAndDeformersToGrid(baseGrid, mergedMorph, mergedDef, phase);

  // 3. Surface & Structure Shader (preserve original source pixels unless constructorMode or explicit restyleBaseMaterial)
  const preserveSourceBase =
    skipPaletteMutation ||
    (!composer.constructorMode && Boolean(sourceGrid) && !composer.restyleBaseMaterial);

  const { grid: structured, seamMask } = applyMaterialStructureToGrid(
    deformed,
    materialProfile,
    composer,
    phase,
    paletteContext,
    preserveSourceBase
  );

  // 4. Superficies Overlays (Musgo, Grietas, Cristales, Hielo, Plasma, Lava, Agua, Nieve, Placas, Energía, Electricidad...)
  const withSurfaces = applySurfaceOverlaysToGrid(structured, seamMask, composer.surfaces, phase, {
    surfaceRotDeg: composer.rotations?.surfaceDeg ?? 0,
    detailsRotDeg: composer.rotations?.detailsDeg ?? 0,
    coverageBoost: (composer.densityControls?.coverage ?? 100) / 100,
    spreadBoost: (composer.densityControls?.distributionSpread ?? 100) / 100,
    depthMul: (composer.depthControls?.relief ?? 100) / 100,
    paletteContext,
  });

  // 5. Surface Aggregators & Particles (scaled by amount/spread + details rotation)
  const amtMul = (composer.densityControls?.amount ?? 100) / 100;
  const scaledAggs = composer.aggregators.map((a) => ({
    ...a,
    density: Math.min(100, Math.round(a.density * amtMul)),
  }));
  const scaledParticles = {
    ...composer.particles,
    count: Math.min(80, Math.round(composer.particles.count * amtMul)),
  };

  const withAggs = applyAggregatorsAndParticlesToGrid(
    withSurfaces,
    scaledAggs,
    scaledParticles,
    phase,
    composer.seed + Math.round(composer.rotations?.detailsDeg ?? 0),
    paletteContext
  );

  // 6. Iluminación & Rotación independiente de Capas finales + Final strict palette guarantee
  const lit = applyMaterialLightingToGrid(withAggs, materialProfile, composer.lighting, phase, paletteContext);
  const rotated = rotateGrid2D(lit, composer.rotations?.layersDeg ?? 0);
  if (paletteContext) {
    return applyPaletteConservationToGrid(rotated, paletteContext.palette, paletteContext.mode);
  }
  return rotated;
}

// =========================================================
// 10. CURATED COMPOSED EFFECT RECIPES (ONE-CLICK EXAMPLES)
// =========================================================
export interface FxMaterialComboPreset {
  id: string;
  name: string;
  desc: string;
  build: (base: FxMaterialComposerConfig) => {
    composer: FxMaterialComposerConfig;
    material: FxMaterialProfile;
  };
}

export const FX_MATERIAL_COMBO_PRESETS: FxMaterialComboPreset[] = [
  {
    id: 'pillar_moss_crystals_electric',
    name: 'Pilar de Roca + Musgo + Cristales + Rayos',
    desc: 'Pilar antiguo con placas grabadas, musgo superior, cristales laterales y descargas.',
    build: () => {
      const mat = DEFAULT_FX_MATERIALS.find((m) => m.id === 'stone') || DEFAULT_FX_MATERIALS[0];
      const surfaces = createDefaultSurfaceLayers().map((s) => {
        if (s.id === 'moss') return { ...s, enabled: true, density: 58, distribution: 'top' as const, intensity: 86 };
        if (s.id === 'crystals') return { ...s, enabled: true, density: 44, distribution: 'edges' as const, intensity: 92 };
        if (s.id === 'electricity') return { ...s, enabled: true, density: 42, distribution: 'edges' as const, intensity: 95 };
        return { ...s, enabled: false };
      });
      const aggs = createDefaultAggregators().map((a) =>
        a.id === 'sparks' ? { ...a, enabled: true, density: 35, color: '#38bdf8' } : { ...a, enabled: false }
      );
      return {
        material: { ...mat },
        composer: {
          ...createDefaultMaterialComposer(),
          enabled: true,
          constructorMode: true,
          restyleBaseMaterial: true,
          materialId: 'stone',
          baseShape: 'pillar',
          structure: { ...FX_MATERIAL_18_CATALOG[0].defaultStructure },
          surfaces,
          aggregators: aggs,
          lighting: { keyLightDeg: 315, rimLight: 34, glowIntensity: 48, contrast: 112, ambientDistortion: 0, windLines: 0 },
        },
      };
    },
  },
  {
    id: 'ki_aura_rocks_dust_wind',
    name: 'Aura de Ki + Rocas + Polvo + Viento + Distorsión',
    desc: 'Aura orgánica ascendente con fragmentos flotantes, polvo y líneas de viento.',
    build: () => {
      const mat = DEFAULT_FX_MATERIALS.find((m) => m.id === 'ki') || DEFAULT_FX_MATERIALS[0];
      const cat = FX_MATERIAL_18_CATALOG.find((c) => c.id === 'ki')!;
      const aggs = createDefaultAggregators().map((a) => {
        if (a.id === 'rocks' || a.id === 'fragments' || a.id === 'dust') return { ...a, enabled: true, density: 55 };
        return { ...a, enabled: false };
      });
      return {
        material: { ...mat },
        composer: {
          ...createDefaultMaterialComposer(),
          enabled: true,
          constructorMode: true,
          restyleBaseMaterial: true,
          materialId: 'ki',
          baseShape: 'aura',
          organicMode: true,
          directionMode: 'vertical',
          structure: { ...cat.defaultStructure },
          silhouette: { topWidth: 68, midWidth: 105, bottomWidth: 132, height: 118, thickness: 105 },
          energy: { enabled: true, kind: 'ki', intensity: 118, vibration: 28, turbulence: 58, speed: 135, expansion: 18, contraction: 0 },
          aggregators: aggs,
          particles: { enabled: true, count: 24, size: 2, speed: 120, color: '#fde047' },
          lighting: { keyLightDeg: 270, rimLight: 45, glowIntensity: 84, contrast: 115, ambientDistortion: 55, windLines: 62 },
        },
      };
    },
  },
  {
    id: 'magma_pillar_lava_cracks',
    name: 'Columna Magmática + Grietas + Lava + Chispas',
    desc: 'Placas fracturadas con venas incandescentes y brasas ascendentes.',
    build: () => {
      const mat = DEFAULT_FX_MATERIALS.find((m) => m.id === 'lava') || DEFAULT_FX_MATERIALS[0];
      const cat = FX_MATERIAL_18_CATALOG.find((c) => c.id === 'lava')!;
      const surfaces = createDefaultSurfaceLayers().map((s) => {
        if (s.id === 'cracks') return { ...s, enabled: true, density: 62, distribution: 'crevices' as const, intensity: 90 };
        if (s.id === 'lava') return { ...s, enabled: true, density: 55, distribution: 'crevices' as const, intensity: 95 };
        return { ...s, enabled: false };
      });
      const aggs = createDefaultAggregators().map((a) =>
        a.id === 'lava' || a.id === 'sparks' ? { ...a, enabled: true, density: 48 } : { ...a, enabled: false }
      );
      return {
        material: { ...mat },
        composer: {
          ...createDefaultMaterialComposer(),
          enabled: true,
          constructorMode: true,
          restyleBaseMaterial: true,
          materialId: 'lava',
          baseShape: 'block',
          organicMode: false,
          structure: { ...cat.defaultStructure },
          surfaces,
          aggregators: aggs,
          lighting: { keyLightDeg: 315, rimLight: 38, glowIntensity: 78, contrast: 120, ambientDistortion: 35, windLines: 0 },
        },
      };
    },
  },
  {
    id: 'ice_crystal_frost_energy',
    name: 'Cristal de Hielo + Escarcha + Energía',
    desc: 'Facetas cristalinas frías con brillo ártico y chispas congeladas.',
    build: () => {
      const mat = DEFAULT_FX_MATERIALS.find((m) => m.id === 'ice') || DEFAULT_FX_MATERIALS[0];
      const cat = FX_MATERIAL_18_CATALOG.find((c) => c.id === 'ice')!;
      const surfaces = createDefaultSurfaceLayers().map((s) => {
        if (s.id === 'frost') return { ...s, enabled: true, density: 60, distribution: 'edges' as const, intensity: 88 };
        if (s.id === 'energy') return { ...s, enabled: true, density: 42, distribution: 'edges' as const, intensity: 82 };
        return { ...s, enabled: false };
      });
      const aggs = createDefaultAggregators().map((a) =>
        a.id === 'ice' ? { ...a, enabled: true, density: 52 } : { ...a, enabled: false }
      );
      return {
        material: { ...mat },
        composer: {
          ...createDefaultMaterialComposer(),
          enabled: true,
          constructorMode: true,
          restyleBaseMaterial: true,
          materialId: 'ice',
          baseShape: 'crystal_cluster',
          structure: { ...cat.defaultStructure },
          surfaces,
          aggregators: aggs,
          lighting: { keyLightDeg: 300, rimLight: 54, glowIntensity: 68, contrast: 112, ambientDistortion: 0, windLines: 0 },
        },
      };
    },
  },
];
