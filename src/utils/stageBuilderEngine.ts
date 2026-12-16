import {
  ModularBlockKind,
  ModularPlacedBlock,
  Prop25DRenderOptions,
  PropCameraPresetId,
  PropEditTool,
  PropMultiViewBundle,
  PropOrthoViewId,
  PropShadingMode,
  PropViewCubeTargetId,
  PropVolumeProfileId,
  PropVoxelModel,
  Stage25DBoxPart,
  Stage25DModel,
  StageGeneratedViewSnapshot,
  StageLibraryCategory,
  StageLibraryItem,
  StageObjectPresetId,
  StagePropPresetId,
} from '../types';
import { createEmptyGrid } from './pixelMath';
import { gridToPreviewDataUrl, hexToRgbTuple, rgbToHex } from './styleHudEngine';

export const STAGE_LIBRARY_STORAGE_KEY = 'pixelclash_stage_library_v1';

// =========================================================
// PARALLAX 5-PLANE ARCHITECTURE
// =========================================================

export interface ParallaxPlanePreset {
  id: 'muy_lejano' | 'lejano' | 'medio' | 'cercano' | 'primer_plano';
  label: string;
  speed: number;
  distanceLabel: string;
  recommendedWidth: number;
  recommendedHeight: number;
  recommendedLabel: string;
  accent: string;
  description: string;
}

export const PARALLAX_DEPTH_PLANES: ParallaxPlanePreset[] = [
  {
    id: 'muy_lejano',
    label: 'Plano Lejano (Parallax x0.25)',
    speed: 0.25,
    distanceLabel: '400m · Escala 0.65x',
    recommendedWidth: 3000,
    recommendedHeight: 720,
    recommendedLabel: '3000 × 720',
    accent: '#38bdf8',
    description: 'Horizonte, cielo, nubes y montañas lejanas al 25% de velocidad de cámara.',
  },
  {
    id: 'lejano',
    label: 'Plano Medio (Parallax x0.5)',
    speed: 0.5,
    distanceLabel: '180m · Escala 0.80x',
    recommendedWidth: 2500,
    recommendedHeight: 720,
    recommendedLabel: '2500 × 720',
    accent: '#818cf8',
    description: 'Edificios, templos o colinas secundarias al 50% de velocidad.',
  },
  {
    id: 'medio',
    label: 'Plano Intermedio (Parallax x0.75)',
    speed: 0.75,
    distanceLabel: '45m · Escala 0.92x',
    recommendedWidth: 2200,
    recommendedHeight: 720,
    recommendedLabel: '2200 × 720',
    accent: '#10b981',
    description: 'Árboles, vallas o público detrás de la zona de combate al 75%.',
  },
  {
    id: 'cercano',
    label: 'Plano Principal (Parallax x1)',
    speed: 1.0,
    distanceLabel: '0m · Escala 1.00x',
    recommendedWidth: 1920,
    recommendedHeight: 720,
    recommendedLabel: '1920 × 720',
    accent: '#f59e0b',
    description: 'Plano jugable 1:1 donde pisan los luchadores y ocurren los impactos.',
  },
  {
    id: 'primer_plano',
    label: 'Primer Plano (Parallax x2)',
    speed: 2.0,
    distanceLabel: '-15m · Escala 1.18x',
    recommendedWidth: 2200,
    recommendedHeight: 720,
    recommendedLabel: '2200 × 720',
    accent: '#f43f5e',
    description: 'Vigas, farolas o siluetas frente a la cámara moviéndose al 200%.',
  },
];

// =========================================================
// OBJECT & PROP PRESET METADATA
// =========================================================

export const STAGE_OBJECT_PRESETS: {
  id: StageObjectPresetId;
  label: string;
  summary: string;
}[] = [
  { id: 'barrel', label: 'Barril', summary: 'Cuerpo cilíndrico facetado con aros metálicos.' },
  { id: 'tree', label: 'Árbol', summary: 'Tronco central + copa escalonada en volumen.' },
  { id: 'crate', label: 'Caja', summary: 'Cajón cúbico reforzado con travesaños.' },
  { id: 'bench', label: 'Banco', summary: 'Asiento de madera con patas laterales y respaldo.' },
  { id: 'column', label: 'Columna', summary: 'Basa, fuste estriado y capitel volumétrico.' },
  { id: 'door', label: 'Puerta', summary: 'Marco profundo con hoja panelada y picaporte.' },
  { id: 'window', label: 'Ventana', summary: 'Marco rebajado, alféizar saliente y cristales.' },
  { id: 'canvas_sprite', label: 'Desde Lienzo', summary: 'Convierte tu dibujo plano del lienzo en volumen 2.5D.' },
];

export const STAGE_PROP_PRESETS: {
  id: StagePropPresetId;
  label: string;
  summary: string;
}[] = [
  { id: 'crate', label: 'Caja', summary: 'Cubo sólido editable desde las 6 caras.' },
  { id: 'barrel', label: 'Barril', summary: 'Cuerpo cilíndrico facetado con aros metálicos.' },
  { id: 'tree', label: 'Árbol', summary: 'Tronco central + copa escalonada en volumen.' },
  { id: 'rock', label: 'Roca', summary: 'Bloque poligonal irregular con facetas.' },
  { id: 'vehicle', label: 'Vehículo', summary: 'Chasis urbano, cabina acristalada y ruedas.' },
  { id: 'lamp', label: 'Farola', summary: 'Poste vertical, brazo y linterna superior.' },
  { id: 'table', label: 'Mesa', summary: 'Tablero amplio y cuatro patas con profundidad.' },
  { id: 'door', label: 'Puerta', summary: 'Puerta sólida lista para escenarios modulares.' },
  { id: 'bench', label: 'Banco', summary: 'Asiento urbano con respaldo.' },
  { id: 'column', label: 'Columna', summary: 'Columna arquitectónica con basa y capitel.' },
  { id: 'empty', label: 'Lienzo 3D Vacío', summary: 'Espacio 16×16×16 limpio para esculpir desde cero.' },
];

// =========================================================
// SPRITE BOUNDING CROP & COLOR SAMPLER FOR CANVAS CAPTURE
// =========================================================

export function extractTightBoundingGrid(
  source: (string | null)[][],
  targetMaxSize: number = 48
): (string | null)[][] | null {
  const srcH = source.length;
  const srcW = source[0]?.length || 0;
  if (srcW === 0 || srcH === 0) return null;

  let minX = srcW;
  let minY = srcH;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < srcH; y++) {
    const row = source[y];
    if (!row) continue;
    for (let x = 0; x < srcW; x++) {
      if (row[x]) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return null;

  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;
  const scale = Math.min(1, targetMaxSize / Math.max(cropW, cropH));
  const outW = Math.max(4, Math.round(cropW * scale));
  const outH = Math.max(4, Math.round(cropH * scale));
  const out = createEmptyGrid(outW, outH);

  for (let oy = 0; oy < outH; oy++) {
    const sy = minY + Math.min(cropH - 1, Math.floor((oy / outH) * cropH));
    for (let ox = 0; ox < outW; ox++) {
      const sx = minX + Math.min(cropW - 1, Math.floor((ox / outW) * cropW));
      out[oy][ox] = source[sy]?.[sx] || null;
    }
  }
  return out;
}

function sampleDominantHexFromGrid(grid?: (string | null)[][]): {
  main: string;
  dark: string;
  light: string;
} {
  if (!grid || grid.length === 0) {
    return { main: '#64748b', dark: '#334155', light: '#94a3b8' };
  }
  let sr = 0;
  let sg = 0;
  let sb = 0;
  let count = 0;
  for (let y = 0; y < grid.length; y++) {
    for (let x = 0; x < (grid[y]?.length || 0); x++) {
      const c = grid[y][x];
      if (!c) continue;
      const [r, g, b] = hexToRgbTuple(c);
      sr += r;
      sg += g;
      sb += b;
      count++;
    }
  }
  if (count === 0) return { main: '#64748b', dark: '#334155', light: '#94a3b8' };
  const mr = sr / count;
  const mg = sg / count;
  const mb = sb / count;
  return {
    main: rgbToHex(mr, mg, mb),
    dark: rgbToHex(mr * 0.62, mg * 0.62, mb * 0.62),
    light: rgbToHex(Math.min(255, mr * 1.18), Math.min(255, mg * 1.18), Math.min(255, mb * 1.18)),
  };
}

// =========================================================
// 2.5D VOLUMETRIC MODEL BUILDERS
// =========================================================

export function buildStageObject25DModel(
  presetId: StageObjectPresetId,
  frontTextureGrid?: (string | null)[][] | null
): Stage25DModel {
  if (presetId === 'canvas_sprite' && frontTextureGrid) {
    const tones = sampleDominantHexFromGrid(frontTextureGrid);
    const texH = frontTextureGrid.length;
    const texW = frontTextureGrid[0]?.length || 1;
    const aspect = Math.max(0.45, Math.min(1.6, texW / Math.max(1, texH)));
    return {
      id: `obj-canvas-${Date.now()}`,
      name: 'Objeto desde Lienzo',
      kind: 'object',
      presetId,
      outlineColor: '#09090b',
      frontTextureGrid,
      parts: [
        {
          id: 'slab',
          label: 'Volumen proyectado',
          cx: 0,
          cy: 0,
          cz: 0,
          w: 0.78 * aspect,
          h: 0.85,
          d: 0.36,
          color: tones.main,
          shadeColor: tones.dark,
          topColor: tones.light,
          useFrontTexture: true,
        },
      ],
    };
  }

  switch (presetId) {
    case 'barrel':
      return { ...buildStageProp25DModel('barrel', frontTextureGrid), id: 'obj-barrel', kind: 'object', presetId };
    case 'tree':
      return { ...buildStageProp25DModel('tree', frontTextureGrid), id: 'obj-tree', kind: 'object', presetId };
    case 'door':
      return {
        id: 'obj-door',
        name: 'Puerta',
        kind: 'object',
        presetId,
        outlineColor: '#0f172a',
        frontTextureGrid: frontTextureGrid || undefined,
        parts: [
          { id: 'frame-l', label: 'Jamba Izq', cx: -0.32, cy: 0, cz: 0, w: 0.1, h: 1.0, d: 0.24, color: '#64748b', shadeColor: '#334155', topColor: '#94a3b8' },
          { id: 'frame-r', label: 'Jamba Der', cx: 0.32, cy: 0, cz: 0, w: 0.1, h: 1.0, d: 0.24, color: '#64748b', shadeColor: '#334155', topColor: '#94a3b8' },
          { id: 'lintel', label: 'Dintel', cx: 0, cy: -0.46, cz: 0, w: 0.74, h: 0.12, d: 0.26, color: '#64748b', shadeColor: '#475569', topColor: '#cbd5e1' },
          { id: 'leaf', label: 'Hoja', cx: 0, cy: 0.04, cz: 0.02, w: 0.54, h: 0.88, d: 0.14, color: '#92400e', shadeColor: '#5c2606', topColor: '#b45309', useFrontTexture: Boolean(frontTextureGrid) },
          { id: 'knob', label: 'Picaporte', cx: 0.18, cy: 0.08, cz: 0.12, w: 0.07, h: 0.07, d: 0.08, color: '#facc15', shadeColor: '#ca8a04', topColor: '#fef08a' },
        ],
      };
    case 'bench':
      return {
        id: 'obj-bench',
        name: 'Banco',
        kind: 'object',
        presetId,
        outlineColor: '#0f172a',
        parts: [
          { id: 'leg-l', label: 'Pata Izq', cx: -0.36, cy: 0.24, cz: 0, w: 0.1, h: 0.36, d: 0.42, color: '#334155', shadeColor: '#1e293b', topColor: '#475569' },
          { id: 'leg-r', label: 'Pata Der', cx: 0.36, cy: 0.24, cz: 0, w: 0.1, h: 0.36, d: 0.42, color: '#334155', shadeColor: '#1e293b', topColor: '#475569' },
          { id: 'seat', label: 'Asiento', cx: 0, cy: 0.06, cz: 0.02, w: 0.92, h: 0.1, d: 0.46, color: '#b45309', shadeColor: '#78350f', topColor: '#d97706' },
          { id: 'back', label: 'Respaldo', cx: 0, cy: -0.22, cz: -0.18, w: 0.9, h: 0.28, d: 0.1, color: '#92400e', shadeColor: '#5c2606', topColor: '#b45309' },
        ],
      };
    case 'window':
      return {
        id: 'obj-window',
        name: 'Ventana',
        kind: 'object',
        presetId,
        outlineColor: '#0f172a',
        parts: [
          { id: 'frame', label: 'Marco', cx: 0, cy: 0, cz: 0, w: 0.72, h: 0.78, d: 0.2, color: '#475569', shadeColor: '#1e293b', topColor: '#64748b' },
          { id: 'glass', label: 'Cristal', cx: 0, cy: 0, cz: 0.04, w: 0.54, h: 0.58, d: 0.14, color: '#38bdf8', shadeColor: '#0284c7', topColor: '#bae6fd' },
          { id: 'sill', label: 'Alféizar', cx: 0, cy: 0.4, cz: 0.08, w: 0.84, h: 0.1, d: 0.32, color: '#94a3b8', shadeColor: '#475569', topColor: '#e2e8f0' },
        ],
      };
    case 'column':
      return {
        id: 'obj-column',
        name: 'Columna',
        kind: 'object',
        presetId,
        outlineColor: '#0f172a',
        parts: [
          { id: 'base', label: 'Basa', cx: 0, cy: 0.44, cz: 0, w: 0.44, h: 0.14, d: 0.44, color: '#94a3b8', shadeColor: '#475569', topColor: '#cbd5e1' },
          { id: 'shaft', label: 'Fuste', cx: 0, cy: 0, cz: 0, w: 0.28, h: 0.76, d: 0.28, color: '#cbd5e1', shadeColor: '#64748b', topColor: '#f1f5f9' },
          { id: 'capital', label: 'Capitel', cx: 0, cy: -0.44, cz: 0, w: 0.46, h: 0.14, d: 0.46, color: '#94a3b8', shadeColor: '#475569', topColor: '#e2e8f0' },
        ],
      };
    case 'crate':
    default:
      return {
        id: 'obj-crate',
        name: 'Caja',
        kind: 'object',
        presetId,
        outlineColor: '#0f172a',
        frontTextureGrid: frontTextureGrid || undefined,
        parts: [
          { id: 'body', label: 'Cuerpo', cx: 0, cy: 0.02, cz: 0, w: 0.68, h: 0.68, d: 0.68, color: '#b45309', shadeColor: '#78350f', topColor: '#d97706', useFrontTexture: Boolean(frontTextureGrid) },
          { id: 'band-t', label: 'Refuerzo Sup', cx: 0, cy: -0.26, cz: 0, w: 0.72, h: 0.1, d: 0.72, color: '#92400e', shadeColor: '#5c2606', topColor: '#b45309' },
          { id: 'band-b', label: 'Refuerzo Inf', cx: 0, cy: 0.3, cz: 0, w: 0.72, h: 0.1, d: 0.72, color: '#92400e', shadeColor: '#5c2606', topColor: '#b45309' },
        ],
      };
  }
}

export function buildStageProp25DModel(
  presetId: StagePropPresetId,
  frontTextureGrid?: (string | null)[][] | null
): Stage25DModel {
  if (frontTextureGrid && presetId !== 'door') {
    const tones = sampleDominantHexFromGrid(frontTextureGrid);
    return {
      id: `prop-tex-${presetId}`,
      name: `Prop (${presetId}) desde Lienzo`,
      kind: 'prop',
      presetId,
      outlineColor: '#09090b',
      frontTextureGrid,
      parts: [
        {
          id: 'captured',
          label: 'Volumen capturado',
          cx: 0,
          cy: 0,
          cz: 0,
          w: 0.76,
          h: 0.84,
          d: 0.38,
          color: tones.main,
          shadeColor: tones.dark,
          topColor: tones.light,
          useFrontTexture: true,
        },
      ],
    };
  }

  switch (presetId) {
    case 'tree':
      return {
        id: 'prop-tree',
        name: 'Árbol',
        kind: 'prop',
        presetId,
        outlineColor: '#09090b',
        parts: [
          { id: 'trunk', label: 'Tronco', cx: 0, cy: 0.3, cz: 0, w: 0.18, h: 0.44, d: 0.18, color: '#78350f', shadeColor: '#451a03', topColor: '#92400e' },
          { id: 'canopy-1', label: 'Copa Base', cx: 0, cy: -0.02, cz: 0, w: 0.66, h: 0.32, d: 0.56, color: '#15803d', shadeColor: '#14532d', topColor: '#22c55e' },
          { id: 'canopy-2', label: 'Copa Alta', cx: 0, cy: -0.32, cz: 0, w: 0.46, h: 0.28, d: 0.42, color: '#16a34a', shadeColor: '#15803d', topColor: '#4ade80' },
        ],
      };
    case 'rock':
      return {
        id: 'prop-rock',
        name: 'Roca',
        kind: 'prop',
        presetId,
        outlineColor: '#09090b',
        parts: [
          { id: 'base', label: 'Base Roca', cx: -0.04, cy: 0.18, cz: 0, w: 0.72, h: 0.38, d: 0.62, color: '#64748b', shadeColor: '#334155', topColor: '#94a3b8' },
          { id: 'crest', label: 'Cresta', cx: 0.06, cy: -0.08, cz: -0.04, w: 0.44, h: 0.28, d: 0.42, color: '#94a3b8', shadeColor: '#475569', topColor: '#cbd5e1' },
        ],
      };
    case 'vehicle':
      return {
        id: 'prop-vehicle',
        name: 'Vehículo',
        kind: 'prop',
        presetId,
        outlineColor: '#09090b',
        parts: [
          { id: 'wheel-fl', label: 'Rueda DI', cx: -0.28, cy: 0.34, cz: 0.22, w: 0.18, h: 0.18, d: 0.12, color: '#1e293b', shadeColor: '#09090b', topColor: '#334155' },
          { id: 'wheel-fr', label: 'Rueda DD', cx: 0.28, cy: 0.34, cz: 0.22, w: 0.18, h: 0.18, d: 0.12, color: '#1e293b', shadeColor: '#09090b', topColor: '#334155' },
          { id: 'wheel-bl', label: 'Rueda TI', cx: -0.28, cy: 0.34, cz: -0.22, w: 0.18, h: 0.18, d: 0.12, color: '#1e293b', shadeColor: '#09090b', topColor: '#334155' },
          { id: 'wheel-br', label: 'Rueda TD', cx: 0.28, cy: 0.34, cz: -0.22, w: 0.18, h: 0.18, d: 0.12, color: '#1e293b', shadeColor: '#09090b', topColor: '#334155' },
          { id: 'chassis', label: 'Chasis', cx: 0, cy: 0.14, cz: 0, w: 0.92, h: 0.28, d: 0.5, color: '#dc2626', shadeColor: '#991b1b', topColor: '#f87171' },
          { id: 'cabin', label: 'Cabina', cx: -0.04, cy: -0.1, cz: 0, w: 0.5, h: 0.24, d: 0.44, color: '#38bdf8', shadeColor: '#0284c7', topColor: '#e0f2fe' },
        ],
      };
    case 'lamp':
      return {
        id: 'prop-lamp',
        name: 'Farola',
        kind: 'prop',
        presetId,
        outlineColor: '#09090b',
        parts: [
          { id: 'base', label: 'Pedestal', cx: 0, cy: 0.42, cz: 0, w: 0.26, h: 0.14, d: 0.26, color: '#334155', shadeColor: '#0f172a', topColor: '#64748b' },
          { id: 'pole', label: 'Poste', cx: 0, cy: 0, cz: 0, w: 0.1, h: 0.72, d: 0.1, color: '#475569', shadeColor: '#1e293b', topColor: '#94a3b8' },
          { id: 'arm', label: 'Brazo', cx: 0.12, cy: -0.36, cz: 0, w: 0.28, h: 0.08, d: 0.1, color: '#475569', shadeColor: '#1e293b', topColor: '#94a3b8' },
          { id: 'lantern', label: 'Linterna', cx: 0.22, cy: -0.26, cz: 0, w: 0.18, h: 0.18, d: 0.18, color: '#fde047', shadeColor: '#eab308', topColor: '#fef9c3' },
        ],
      };
    case 'table':
      return {
        id: 'prop-table',
        name: 'Mesa',
        kind: 'prop',
        presetId,
        outlineColor: '#09090b',
        parts: [
          { id: 'tl', label: 'Pata 1', cx: -0.34, cy: 0.22, cz: 0.18, w: 0.1, h: 0.42, d: 0.1, color: '#78350f', shadeColor: '#451a03', topColor: '#92400e' },
          { id: 'tr', label: 'Pata 2', cx: 0.34, cy: 0.22, cz: 0.18, w: 0.1, h: 0.42, d: 0.1, color: '#78350f', shadeColor: '#451a03', topColor: '#92400e' },
          { id: 'bl', label: 'Pata 3', cx: -0.34, cy: 0.22, cz: -0.18, w: 0.1, h: 0.42, d: 0.1, color: '#78350f', shadeColor: '#451a03', topColor: '#92400e' },
          { id: 'br', label: 'Pata 4', cx: 0.34, cy: 0.22, cz: -0.18, w: 0.1, h: 0.42, d: 0.1, color: '#78350f', shadeColor: '#451a03', topColor: '#92400e' },
          { id: 'top', label: 'Tablero', cx: 0, cy: -0.02, cz: 0, w: 0.88, h: 0.1, d: 0.52, color: '#b45309', shadeColor: '#78350f', topColor: '#d97706' },
        ],
      };
    case 'barrel':
      return {
        id: 'prop-barrel',
        name: 'Barril',
        kind: 'prop',
        presetId,
        outlineColor: '#09090b',
        parts: [
          { id: 'core', label: 'Duelas', cx: 0, cy: 0, cz: 0, w: 0.48, h: 0.72, d: 0.48, color: '#92400e', shadeColor: '#5c2606', topColor: '#b45309' },
          { id: 'ring-t', label: 'Aro Sup', cx: 0, cy: -0.2, cz: 0, w: 0.52, h: 0.08, d: 0.52, color: '#475569', shadeColor: '#1e293b', topColor: '#94a3b8' },
          { id: 'ring-b', label: 'Aro Inf', cx: 0, cy: 0.2, cz: 0, w: 0.52, h: 0.08, d: 0.52, color: '#475569', shadeColor: '#1e293b', topColor: '#94a3b8' },
        ],
      };
    case 'door':
    default:
      return buildStageObject25DModel('door', frontTextureGrid);
  }
}

// =========================================================
// 3D -> 2.5D PIXEL RASTERIZER (BOUNDED SPATIAL PROJECTION)
// =========================================================

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface ProjectedQuad {
  pts: { x: number; y: number }[];
  zAvg: number;
  fillColor: string;
  isFrontFace: boolean;
  textureGrid?: (string | null)[][];
}

function rotatePoint3D(
  p: Vec3,
  yawRad: number,
  pitchRad: number,
  rollRad: number
): Vec3 {
  // Yaw (Y axis): negative yaw turns camera to +X (Right), positive yaw to -X (Left)
  const cy = Math.cos(yawRad);
  const sy = Math.sin(yawRad);
  const x1 = p.x * cy + p.z * sy;
  const z1 = -p.x * sy + p.z * cy;
  const y1 = p.y;

  // Pitch (X axis): positive pitch tilts top (-Y) forward (+Z) so camera looks from above
  const cp = Math.cos(pitchRad);
  const sp = Math.sin(pitchRad);
  const y2 = y1 * cp + z1 * sp;
  const z2 = -y1 * sp + z1 * cp;
  const x2 = x1;

  // Roll (Z axis)
  const cr = Math.cos(rollRad);
  const sr = Math.sin(rollRad);
  return {
    x: x2 * cr - y2 * sr,
    y: x2 * sr + y2 * cr,
    z: z2,
  };
}

function rasterizeTexturedOrSolidQuad(
  grid: (string | null)[][],
  pts: { x: number; y: number }[],
  fillColor: string,
  textureGrid?: (string | null)[][]
) {
  const h = grid.length;
  const w = grid[0]?.length || 0;
  if (w === 0 || h === 0 || pts.length < 4) return;

  let minX = w;
  let maxX = -1;
  let minY = h;
  let maxY = -1;
  for (const pt of pts) {
    if (pt.x < minX) minX = Math.floor(pt.x);
    if (pt.x > maxX) maxX = Math.ceil(pt.x);
    if (pt.y < minY) minY = Math.floor(pt.y);
    if (pt.y > maxY) maxY = Math.ceil(pt.y);
  }
  minX = Math.max(0, minX);
  maxX = Math.min(w - 1, maxX);
  minY = Math.max(0, minY);
  maxY = Math.min(h - 1, maxY);

  const [p0, p1, p2, p3] = pts;
  const edgeFn = (ax: number, ay: number, bx: number, by: number, px: number, py: number) =>
    (bx - ax) * (py - ay) - (by - ay) * (px - ax);

  const area012 = edgeFn(p0.x, p0.y, p1.x, p1.y, p2.x, p2.y);
  const area023 = edgeFn(p0.x, p0.y, p2.x, p2.y, p3.x, p3.y);

  const texH = textureGrid?.length || 0;
  const texW = textureGrid?.[0]?.length || 0;

  for (let py = minY; py <= maxY; py++) {
    for (let px = minX; px <= maxX; px++) {
      const cx = px + 0.5;
      const cy = py + 0.5;

      // Test Triangle 1 (p0, p1, p2)
      let hit = false;
      let u = 0;
      let v = 0;

      if (Math.abs(area012) > 0.01) {
        const w0 = edgeFn(p1.x, p1.y, p2.x, p2.y, cx, cy) / area012;
        const w1 = edgeFn(p2.x, p2.y, p0.x, p0.y, cx, cy) / area012;
        const w2 = edgeFn(p0.x, p0.y, p1.x, p1.y, cx, cy) / area012;
        if (w0 >= -0.02 && w1 >= -0.02 && w2 >= -0.02) {
          hit = true;
          u = w1 + w2;
          v = w2;
        }
      }
      // Test Triangle 2 (p0, p2, p3)
      if (!hit && Math.abs(area023) > 0.01) {
        const w0 = edgeFn(p2.x, p2.y, p3.x, p3.y, cx, cy) / area023;
        const w2 = edgeFn(p3.x, p3.y, p0.x, p0.y, cx, cy) / area023;
        const w3 = edgeFn(p0.x, p0.y, p2.x, p2.y, cx, cy) / area023;
        if (w0 >= -0.02 && w2 >= -0.02 && w3 >= -0.02) {
          hit = true;
          u = w2;
          v = w2 + w3;
        }
      }

      if (!hit) continue;

      if (textureGrid && texW > 0 && texH > 0) {
        const tx = Math.max(0, Math.min(texW - 1, Math.floor(u * texW)));
        const ty = Math.max(0, Math.min(texH - 1, Math.floor(v * texH)));
        const sampled = textureGrid[ty]?.[tx];
        if (sampled) {
          grid[py][px] = sampled;
        }
      } else {
        grid[py][px] = fillColor;
      }
    }
  }
}

export function renderStage25DViewToGrid(
  model: Stage25DModel,
  yawDeg: number,
  pitchDeg: number,
  rollDeg: number,
  depthScale: number = 1.0,
  perspectiveStrength: number = 0.28,
  outW: number = 48,
  outH: number = 48,
  widthScale: number = 1.0,
  heightScale: number = 1.0
): (string | null)[][] {
  const w = Math.max(16, Math.min(160, Math.round(outW)));
  const h = Math.max(16, Math.min(160, Math.round(outH)));
  const grid = createEmptyGrid(w, h);

  const yaw = (yawDeg * Math.PI) / 180;
  const pitch = (pitchDeg * Math.PI) / 180;
  const roll = (rollDeg * Math.PI) / 180;
  const scalePx = Math.min(w, h) * 0.64;
  const cxScreen = w * 0.5;
  const cyScreen = h * 0.52;
  const camDist = 3.6 - Math.max(0, Math.min(0.95, perspectiveStrength)) * 1.4;
  const wMul = Math.max(0.4, Math.min(2.0, widthScale));
  const hMul = Math.max(0.4, Math.min(2.0, heightScale));

  const project = (v: Vec3) => {
    const r = rotatePoint3D(v, yaw, pitch, roll);
    const denom = Math.max(0.45, camDist - r.z * Math.max(0.1, perspectiveStrength));
    const pFactor = camDist / denom;
    return {
      x: cxScreen + r.x * scalePx * pFactor,
      y: cyScreen + r.y * scalePx * pFactor,
      z: r.z,
    };
  };

  const quads: ProjectedQuad[] = [];

  for (const part of model.parts) {
    const cxP = part.cx * wMul;
    const cyP = part.cy * hMul;
    const hw = part.w * 0.5 * wMul;
    const hh = part.h * 0.5 * hMul;
    const hd = part.d * 0.5 * Math.max(0.2, Math.min(2.2, depthScale));

    // 8 corners in model space (Y+ is down, Z+ faces camera)
    const corners: Vec3[] = [
      { x: cxP - hw, y: cyP - hh, z: part.cz + hd }, // 0: FTL
      { x: cxP + hw, y: cyP - hh, z: part.cz + hd }, // 1: FTR
      { x: cxP + hw, y: cyP + hh, z: part.cz + hd }, // 2: FBR
      { x: cxP - hw, y: cyP + hh, z: part.cz + hd }, // 3: FBL
      { x: cxP - hw, y: cyP - hh, z: part.cz - hd }, // 4: BTL
      { x: cxP + hw, y: cyP - hh, z: part.cz - hd }, // 5: BTR
      { x: cxP + hw, y: cyP + hh, z: part.cz - hd }, // 6: BBR
      { x: cxP - hw, y: cyP + hh, z: part.cz - hd }, // 7: BBL
    ];

    const proj = corners.map(project);

    const faces: {
      indices: [number, number, number, number];
      color: string;
      isFront: boolean;
    }[] = [
      { indices: [0, 1, 2, 3], color: part.color, isFront: true }, // Front
      { indices: [5, 4, 7, 6], color: part.shadeColor, isFront: false }, // Back
      { indices: [4, 0, 3, 7], color: part.shadeColor, isFront: false }, // Left
      { indices: [1, 5, 6, 2], color: part.shadeColor, isFront: false }, // Right
      { indices: [4, 5, 1, 0], color: part.topColor, isFront: false }, // Top
      { indices: [3, 2, 6, 7], color: part.shadeColor, isFront: false }, // Bottom
    ];

    for (const f of faces) {
      const p = f.indices.map((idx) => proj[idx]);
      // 2D cross product for front-facing culling in screen Y-down space
      const cross = (p[1].x - p[0].x) * (p[2].y - p[0].y) - (p[1].y - p[0].y) * (p[2].x - p[0].x);
      if (cross <= 0) continue;
      const zAvg = (p[0].z + p[1].z + p[2].z + p[3].z) * 0.25;
      quads.push({
        pts: p.map((pt) => ({ x: pt.x, y: pt.y })),
        zAvg,
        fillColor: f.color,
        isFrontFace: f.isFront,
        textureGrid: f.isFront && part.useFrontTexture ? model.frontTextureGrid : undefined,
      });
    }
  }

  // Painter sort back-to-front
  quads.sort((a, b) => a.zAvg - b.zAvg);

  for (const q of quads) {
    rasterizeTexturedOrSolidQuad(grid, q.pts, q.fillColor, q.textureGrid);
  }

  // Crisp 1px silhouette outline around non-empty pixels
  const outlined = grid.map((r) => [...r]);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (grid[y][x] !== null) continue;
      const hasNeighbor =
        (x > 0 && grid[y][x - 1] !== null) ||
        (x < w - 1 && grid[y][x + 1] !== null) ||
        (y > 0 && grid[y - 1][x] !== null) ||
        (y < h - 1 && grid[y + 1][x] !== null);
      if (hasNeighbor) {
        outlined[y][x] = model.outlineColor;
      }
    }
  }

  return outlined;
}

export function generateObjectMultiViews(
  model: Stage25DModel,
  size: number = 48,
  pitchDeg: number = 14,
  depthScale: number = 1.0,
  perspectiveStrength: number = 0.28,
  widthScale: number = 1.0,
  heightScale: number = 1.0
): StageGeneratedViewSnapshot[] {
  const specs = [
    { id: 'front', label: 'Vista frontal', yawDeg: 0 },
    { id: 'side', label: 'Vista lateral', yawDeg: 86 },
    { id: 'back', label: 'Vista trasera', yawDeg: 180 },
    { id: '3q_left', label: 'Vista 3/4 izquierda', yawDeg: -34 },
    { id: '3q_right', label: 'Vista 3/4 derecha', yawDeg: 34 },
  ];

  return specs.map((sp) => {
    const grid = renderStage25DViewToGrid(
      model,
      sp.yawDeg,
      pitchDeg,
      0,
      depthScale,
      perspectiveStrength,
      size,
      size,
      widthScale,
      heightScale
    );
    return {
      id: sp.id,
      label: sp.label,
      yawDeg: sp.yawDeg,
      pitchDeg,
      rollDeg: 0,
      grid,
      dataUrl: gridToPreviewDataUrl(grid, 140),
    };
  });
}

export function generatePropMultiViews(
  model: Stage25DModel,
  size: number = 48,
  pitchDeg: number = 14,
  depthScale: number = 1.0,
  perspectiveStrength: number = 0.28,
  widthScale: number = 1.0,
  heightScale: number = 1.0
): StageGeneratedViewSnapshot[] {
  const specs = [
    { id: 'front', label: 'Frente', yawDeg: 0 },
    { id: 'profile', label: 'Perfil', yawDeg: 86 },
    { id: 'three_quarter', label: '3/4', yawDeg: 32 },
    { id: 'back', label: 'Posterior', yawDeg: 180 },
  ];

  return specs.map((sp) => {
    const grid = renderStage25DViewToGrid(
      model,
      sp.yawDeg,
      pitchDeg,
      0,
      depthScale,
      perspectiveStrength,
      size,
      size,
      widthScale,
      heightScale
    );
    return {
      id: sp.id,
      label: sp.label,
      yawDeg: sp.yawDeg,
      pitchDeg,
      rollDeg: 0,
      grid,
      dataUrl: gridToPreviewDataUrl(grid, 140),
    };
  });
}

// =========================================================
// MODULAR STAGE COMPOSER
// =========================================================

export interface ModularBuildingPreset {
  id: string;
  name: string;
  cols: number;
  rows: number;
  blocks: ModularPlacedBlock[];
}

export const MODULAR_BUILDING_PRESETS: ModularBuildingPreset[] = [
  {
    id: 'house',
    name: 'Casa Arcade',
    cols: 6,
    rows: 5,
    blocks: [
      { id: 'r1', gx: 0, gy: 0, kind: 'roof' },
      { id: 'r2', gx: 1, gy: 0, kind: 'roof' },
      { id: 'r3', gx: 2, gy: 0, kind: 'roof' },
      { id: 'r4', gx: 3, gy: 0, kind: 'roof' },
      { id: 'r5', gx: 4, gy: 0, kind: 'roof' },
      { id: 'r6', gx: 5, gy: 0, kind: 'roof' },
      { id: 'w1', gx: 0, gy: 1, kind: 'wall' },
      { id: 'wi1', gx: 1, gy: 1, kind: 'window' },
      { id: 'w2', gx: 2, gy: 1, kind: 'wall' },
      { id: 'wi2', gx: 3, gy: 1, kind: 'window' },
      { id: 'wi3', gx: 4, gy: 1, kind: 'window' },
      { id: 'w3', gx: 5, gy: 1, kind: 'wall' },
      { id: 'w4', gx: 0, gy: 2, kind: 'wall' },
      { id: 'w5', gx: 1, gy: 2, kind: 'wall' },
      { id: 'd1', gx: 2, gy: 2, kind: 'door' },
      { id: 'w6', gx: 3, gy: 2, kind: 'wall' },
      { id: 'wi4', gx: 4, gy: 2, kind: 'window' },
      { id: 'w7', gx: 5, gy: 2, kind: 'wall' },
      { id: 'f1', gx: 0, gy: 3, kind: 'floor' },
      { id: 'f2', gx: 1, gy: 3, kind: 'floor' },
      { id: 's1', gx: 2, gy: 3, kind: 'stairs' },
      { id: 'f3', gx: 3, gy: 3, kind: 'floor' },
      { id: 'f4', gx: 4, gy: 3, kind: 'floor' },
      { id: 'f5', gx: 5, gy: 3, kind: 'floor' },
    ],
  },
  {
    id: 'dojo',
    name: 'Escenario Dojo',
    cols: 6,
    rows: 5,
    blocks: [
      { id: 'dr1', gx: 0, gy: 0, kind: 'roof' },
      { id: 'dr2', gx: 1, gy: 0, kind: 'roof' },
      { id: 'dr3', gx: 2, gy: 0, kind: 'roof' },
      { id: 'dr4', gx: 3, gy: 0, kind: 'roof' },
      { id: 'dr5', gx: 4, gy: 0, kind: 'roof' },
      { id: 'dr6', gx: 5, gy: 0, kind: 'roof' },
      { id: 'dc1', gx: 0, gy: 1, kind: 'column' },
      { id: 'dw1', gx: 1, gy: 1, kind: 'window' },
      { id: 'dd1', gx: 2, gy: 1, kind: 'wall' },
      { id: 'dd2', gx: 3, gy: 1, kind: 'wall' },
      { id: 'dw2', gx: 4, gy: 1, kind: 'window' },
      { id: 'dc2', gx: 5, gy: 1, kind: 'column' },
      { id: 'dc3', gx: 0, gy: 2, kind: 'column' },
      { id: 'ds1', gx: 1, gy: 2, kind: 'wall' },
      { id: 'ddo', gx: 2, gy: 2, kind: 'door' },
      { id: 'ddo2', gx: 3, gy: 2, kind: 'door' },
      { id: 'ds2', gx: 4, gy: 2, kind: 'wall' },
      { id: 'dc4', gx: 5, gy: 2, kind: 'column' },
      { id: 'df1', gx: 0, gy: 3, kind: 'floor' },
      { id: 'df2', gx: 1, gy: 3, kind: 'floor' },
      { id: 'df3', gx: 2, gy: 3, kind: 'floor' },
      { id: 'df4', gx: 3, gy: 3, kind: 'floor' },
      { id: 'df5', gx: 4, gy: 3, kind: 'floor' },
      { id: 'df6', gx: 5, gy: 3, kind: 'floor' },
    ],
  },
  {
    id: 'stairs_temple',
    name: 'Escaleras y Columnas',
    cols: 6,
    rows: 5,
    blocks: [
      { id: 'tc1', gx: 1, gy: 0, kind: 'column' },
      { id: 'tc2', gx: 4, gy: 0, kind: 'column' },
      { id: 'tc3', gx: 1, gy: 1, kind: 'column' },
      { id: 'td1', gx: 2, gy: 1, kind: 'door' },
      { id: 'tc4', gx: 4, gy: 1, kind: 'column' },
      { id: 'ts1', gx: 2, gy: 2, kind: 'stairs' },
      { id: 'ts2', gx: 3, gy: 2, kind: 'stairs' },
      { id: 'tf1', gx: 0, gy: 3, kind: 'floor' },
      { id: 'tf2', gx: 1, gy: 3, kind: 'floor' },
      { id: 'ts3', gx: 2, gy: 3, kind: 'stairs' },
      { id: 'ts4', gx: 3, gy: 3, kind: 'stairs' },
      { id: 'tf3', gx: 4, gy: 3, kind: 'floor' },
      { id: 'tf4', gx: 5, gy: 3, kind: 'floor' },
    ],
  },
];

export const MODULAR_BLOCK_META: {
  kind: ModularBlockKind;
  label: string;
  color: string;
}[] = [
  { kind: 'wall', label: 'Muro', color: '#64748b' },
  { kind: 'door', label: 'Puerta', color: '#92400e' },
  { kind: 'window', label: 'Ventana', color: '#38bdf8' },
  { kind: 'column', label: 'Columna', color: '#cbd5e1' },
  { kind: 'roof', label: 'Tejado', color: '#b91c1c' },
  { kind: 'stairs', label: 'Escalera', color: '#d97706' },
  { kind: 'floor', label: 'Suelo', color: '#334155' },
];

export function renderModularBlueprintToGrid(
  blocks: ModularPlacedBlock[],
  cols: number,
  rows: number,
  cellPx: number = 16
): (string | null)[][] {
  const cSize = Math.max(8, Math.min(32, Math.round(cellPx)));
  const w = Math.max(1, cols) * cSize;
  const h = Math.max(1, rows) * cSize;
  const grid = createEmptyGrid(w, h);

  for (const b of blocks) {
    if (b.gx < 0 || b.gx >= cols || b.gy < 0 || b.gy >= rows) continue;
    const x0 = b.gx * cSize;
    const y0 = b.gy * cSize;

    if (b.kind === 'custom' && b.customPixels && b.customPixels.length > 0) {
      const sh = b.customPixels.length;
      const sw = b.customPixels[0]?.length || 1;
      for (let dy = 0; dy < cSize; dy++) {
        const sy = Math.min(sh - 1, Math.floor((dy / cSize) * sh));
        for (let dx = 0; dx < cSize; dx++) {
          const sx = Math.min(sw - 1, Math.floor((dx / cSize) * sw));
          const col = b.customPixels[sy]?.[sx] ?? null;
          if (col) grid[y0 + dy][x0 + dx] = col;
        }
      }
      continue;
    }

    for (let dy = 0; dy < cSize; dy++) {
      for (let dx = 0; dx < cSize; dx++) {
        const px = x0 + dx;
        const py = y0 + dy;
        const isBorder = dx === 0 || dy === 0 || dx === cSize - 1 || dy === cSize - 1;

        if (b.kind === 'wall') {
          const brickRow = Math.floor(dy / 4);
          const mortar = dy % 4 === 0 || (dx + brickRow * 4) % 8 === 0;
          grid[py][px] = isBorder ? '#1e293b' : mortar ? '#475569' : b.colorHex || '#64748b';
        } else if (b.kind === 'roof') {
          const shingle = dy % 3 === 0 || (dx + dy) % 5 === 0;
          grid[py][px] = dy === 0 ? '#fca5a5' : dy === cSize - 1 ? '#450a0a' : shingle ? '#991b1b' : '#dc2626';
        } else if (b.kind === 'door') {
          const inLeaf = dx >= 2 && dx < cSize - 2 && dy >= 2;
          const knob = dx === cSize - 4 && Math.abs(dy - Math.floor(cSize * 0.58)) <= 1;
          grid[py][px] = knob ? '#facc15' : inLeaf ? (dy % 4 === 0 ? '#78350f' : '#92400e') : '#334155';
        } else if (b.kind === 'window') {
          const inGlass = dx >= 2 && dx < cSize - 2 && dy >= 2 && dy < cSize - 2;
          const cross = dx === Math.floor(cSize / 2) || dy === Math.floor(cSize / 2);
          grid[py][px] = cross ? '#334155' : inGlass ? (dx + dy < cSize ? '#bae6fd' : '#38bdf8') : '#475569';
        } else if (b.kind === 'column') {
          const inShaft = dx >= Math.floor(cSize * 0.25) && dx < Math.ceil(cSize * 0.75);
          const isCap = dy < 3 || dy >= cSize - 3;
          if (!inShaft && !isCap) continue;
          grid[py][px] = dx === Math.floor(cSize * 0.25) ? '#f8fafc' : dx >= Math.ceil(cSize * 0.7) ? '#64748b' : '#cbd5e1';
        } else if (b.kind === 'stairs') {
          const stepIndex = Math.floor((dy / cSize) * 4);
          const stepTop = Math.floor((cSize - 1 - dy) * 0.75);
          if (dx >= stepTop) {
            grid[py][px] = dy % Math.max(2, Math.floor(cSize / 4)) === 0 ? '#fbbf24' : stepIndex % 2 === 0 ? '#b45309' : '#92400e';
          }
        } else if (b.kind === 'floor') {
          grid[py][px] = dy === 0 ? '#94a3b8' : dy <= 2 ? '#475569' : '#1e293b';
        }
      }
    }
  }

  return grid;
}

// =========================================================
// DECORATION STAMPS
// =========================================================

export interface StageDecorationPreset {
  id: string;
  name: string;
  category: string;
  renderGrid: (size?: number) => (string | null)[][];
}

export const STAGE_DECORATION_PRESETS: StageDecorationPreset[] = [
  {
    id: 'deco-lantern',
    name: 'Farol Urbano',
    category: 'Iluminación',
    renderGrid: (size = 24) => renderStage25DViewToGrid(buildStageProp25DModel('lamp'), 18, 8, 0, 1, 0.2, size, size),
  },
  {
    id: 'deco-barrel',
    name: 'Barril',
    category: 'Calzada',
    renderGrid: (size = 24) => renderStage25DViewToGrid(buildStageProp25DModel('barrel'), 24, 12, 0, 1, 0.25, size, size),
  },
  {
    id: 'deco-crate',
    name: 'Caja Reforzada',
    category: 'Almacén',
    renderGrid: (size = 24) => renderStage25DViewToGrid(buildStageObject25DModel('crate'), -26, 14, 0, 1, 0.25, size, size),
  },
  {
    id: 'deco-bush',
    name: 'Arbusto / Seto',
    category: 'Vegetación',
    renderGrid: (size = 24) => renderStage25DViewToGrid(buildStageProp25DModel('tree'), 14, 10, 0, 0.9, 0.2, size, size),
  },
  {
    id: 'deco-column',
    name: 'Columna Clásica',
    category: 'Arquitectura',
    renderGrid: (size = 24) => renderStage25DViewToGrid(buildStageObject25DModel('column'), 22, 10, 0, 1, 0.25, size, size),
  },
  {
    id: 'deco-rock',
    name: 'Roca Natural',
    category: 'Terreno',
    renderGrid: (size = 24) => renderStage25DViewToGrid(buildStageProp25DModel('rock'), -22, 12, 0, 1, 0.25, size, size),
  },
];

// =========================================================
// STAGE LIBRARY PERSISTENCE
// =========================================================

export function loadStageLibrary(): StageLibraryItem[] {
  try {
    const raw = localStorage.getItem(STAGE_LIBRARY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

export function saveStageLibrary(items: StageLibraryItem[]): void {
  try {
    localStorage.setItem(STAGE_LIBRARY_STORAGE_KEY, JSON.stringify(items.slice(0, 60)));
  } catch {
    // ignore quota exceeded
  }
}

export function createStageLibraryEntry(
  name: string,
  category: StageLibraryCategory,
  grid: (string | null)[][],
  tags?: string[]
): StageLibraryItem {
  const height = grid.length;
  const width = grid[0]?.length || 0;
  return {
    id: `lib-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    category,
    width,
    height,
    grid,
    dataUrl: gridToPreviewDataUrl(grid, 140),
    createdAt: new Date().toISOString(),
    tags,
  };
}

// Helper to stamp any small grid onto a canvas-sized empty grid centered or bottom-aligned
export function stampGridOntoCanvas(
  stamp: (string | null)[][],
  canvasW: number,
  canvasH: number,
  align: 'center' | 'bottom_center' | 'top_left' = 'center'
): (string | null)[][] {
  const out = createEmptyGrid(canvasW, canvasH);
  const sh = stamp.length;
  const sw = stamp[0]?.length || 0;
  if (sw === 0 || sh === 0) return out;

  const ox =
    align === 'top_left'
      ? Math.round(canvasW * 0.08)
      : Math.round((canvasW - sw) / 2);
  const oy =
    align === 'top_left'
      ? Math.round(canvasH * 0.08)
      : align === 'bottom_center'
      ? Math.max(0, Math.round(canvasH * 0.88 - sh))
      : Math.round((canvasH - sh) / 2);

  for (let y = 0; y < sh; y++) {
    const ty = oy + y;
    if (ty < 0 || ty >= canvasH) continue;
    for (let x = 0; x < sw; x++) {
      const tx = ox + x;
      if (tx < 0 || tx >= canvasW) continue;
      const col = stamp[y]?.[x];
      if (col) out[ty][tx] = col;
    }
  }
  return out;
}

// =========================================================
// UNIFIED 3D VOXEL PROP MODEL & 6-VIEW / QUAD ENGINE
// =========================================================

export const PROP_ORTHO_VIEWS: {
  id: PropOrthoViewId;
  label: string;
  short: string;
}[] = [
  { id: 'front', label: 'Frente (+Z)', short: 'Frente' },
  { id: 'back', label: 'Trasera (-Z)', short: 'Atrás' },
  { id: 'right', label: 'Derecha (+X)', short: 'Derecha' },
  { id: 'left', label: 'Izquierda (-X)', short: 'Izquierda' },
  { id: 'top', label: 'Superior (-Y)', short: 'Superior' },
  { id: 'bottom', label: 'Inferior (+Y)', short: 'Inferior' },
];

export const PROP_CAMERA_PRESETS: {
  id: Exclude<PropCameraPresetId, 'free'>;
  label: string;
  yawDeg: number;
  pitchDeg: number;
  rollDeg: number;
}[] = [
  { id: 'front', label: 'Frontal', yawDeg: 0, pitchDeg: 0, rollDeg: 0 },
  { id: 'back', label: 'Trasera', yawDeg: 180, pitchDeg: 0, rollDeg: 0 },
  { id: 'right', label: 'Derecha', yawDeg: -90, pitchDeg: 0, rollDeg: 0 },
  { id: 'left', label: 'Izquierda', yawDeg: 90, pitchDeg: 0, rollDeg: 0 },
  { id: 'top', label: 'Superior', yawDeg: 0, pitchDeg: 90, rollDeg: 0 },
  { id: 'bottom', label: 'Inferior', yawDeg: 0, pitchDeg: -90, rollDeg: 0 },
  { id: 'three_quarter_left', label: '3/4 Izq', yawDeg: 35, pitchDeg: 22, rollDeg: 0 },
  { id: 'three_quarter_right', label: '3/4 Der', yawDeg: -35, pitchDeg: 22, rollDeg: 0 },
  { id: 'three_quarter_back_left', label: '3/4 Tr. Izq', yawDeg: 145, pitchDeg: 22, rollDeg: 0 },
  { id: 'three_quarter_back_right', label: '3/4 Tr. Der', yawDeg: -145, pitchDeg: 22, rollDeg: 0 },
];

export const PROP_VOXEL_PALETTE: string[] = [
  '#b45309',
  '#92400e',
  '#78350f',
  '#d97706',
  '#facc15',
  '#15803d',
  '#22c55e',
  '#64748b',
  '#94a3b8',
  '#334155',
  '#dc2626',
  '#38bdf8',
  '#f8fafc',
  '#1e293b',
];

function createEmptyVoxelTensor(sx = 16, sy = sx, sz = sx): (string | null)[][][] {
  return Array.from({ length: sz }, () =>
    Array.from({ length: sy }, () => Array<string | null>(sx).fill(null))
  );
}

export function getPropVoxelDims(model: PropVoxelModel): { sx: number; sy: number; sz: number } {
  const sz = model.sizeZ ?? model.voxels.length ?? model.size;
  const sy = model.sizeY ?? model.voxels[0]?.length ?? model.size;
  const sx = model.sizeX ?? model.voxels[0]?.[0]?.length ?? model.size;
  return {
    sx: Math.max(4, sx),
    sy: Math.max(4, sy),
    sz: Math.max(4, sz),
  };
}

export function clonePropVoxelModel(model: PropVoxelModel): PropVoxelModel {
  const { sx, sy, sz } = getPropVoxelDims(model);
  return {
    ...model,
    size: Math.max(sx, sy),
    sizeX: sx,
    sizeY: sy,
    sizeZ: sz,
    voxels: model.voxels.map((zPlane) => zPlane.map((row) => [...row])),
  };
}

export function resizePropVoxelWorkspace(
  model: PropVoxelModel,
  nextW: number,
  nextH: number,
  maxCap: number = 128
): PropVoxelModel {
  const { sx, sy, sz } = getPropVoxelDims(model);
  const safeMax = Math.max(48, Math.min(128, Math.round(maxCap)));
  const targetX = Math.max(8, Math.min(safeMax, Math.round(nextW)));
  const targetY = Math.max(8, Math.min(safeMax, Math.round(nextH)));
  const targetZ = Math.max(8, Math.min(48, Math.max(sz, Math.min(targetX, targetY))));
  const out = createEmptyVoxelTensor(targetX, targetY, targetZ);

  const offX = Math.floor((targetX - sx) / 2);
  const offY = Math.floor((targetY - sy) / 2);
  const offZ = Math.floor((targetZ - sz) / 2);

  for (let z = 0; z < sz; z++) {
    const nz = z + offZ;
    if (nz < 0 || nz >= targetZ) continue;
    for (let y = 0; y < sy; y++) {
      const ny = y + offY;
      if (ny < 0 || ny >= targetY) continue;
      for (let x = 0; x < sx; x++) {
        const nx = x + offX;
        if (nx < 0 || nx >= targetX) continue;
        const col = model.voxels[z]?.[y]?.[x];
        if (col) out[nz][ny][nx] = col;
      }
    }
  }

  return {
    ...model,
    size: Math.max(targetX, targetY),
    sizeX: targetX,
    sizeY: targetY,
    sizeZ: targetZ,
    voxels: out,
  };
}

export function measurePropVoxelBounds(model: PropVoxelModel) {
  const { sx, sy, sz } = getPropVoxelDims(model);
  let minX = sx;
  let maxX = -1;
  let minY = sy;
  let maxY = -1;

  for (let z = 0; z < sz; z++) {
    for (let y = 0; y < sy; y++) {
      for (let x = 0; x < sx; x++) {
        if (model.voxels[z]?.[y]?.[x]) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return {
      contentX: 0,
      contentY: 0,
      contentW: 0,
      contentH: 0,
      canvasW: sx,
      canvasH: sy,
      freePct: 100,
      hasContent: false,
      touchesEdge: { top: false, right: false, bottom: false, left: false },
    };
  }

  const contentW = maxX - minX + 1;
  const contentH = maxY - minY + 1;
  const freePct = Math.max(0, Math.min(100, Math.round((1 - (contentW * contentH) / Math.max(1, sx * sy)) * 100)));
  return {
    contentX: minX,
    contentY: minY,
    contentW,
    contentH,
    canvasW: sx,
    canvasH: sy,
    freePct,
    hasContent: true,
    touchesEdge: {
      top: minY <= 1,
      left: minX <= 1,
      right: maxX >= sx - 2,
      bottom: maxY >= sy - 2,
    },
  };
}

export function expandPropVoxelWorkspace(
  model: PropVoxelModel,
  step: number = 4
): PropVoxelModel {
  const { sx, sy } = getPropVoxelDims(model);
  return resizePropVoxelWorkspace(model, sx + step, sy + step);
}

export function shrinkPropVoxelWorkspace(
  model: PropVoxelModel,
  step: number = 4
): PropVoxelModel {
  const { sx, sy } = getPropVoxelDims(model);
  return resizePropVoxelWorkspace(model, sx - step, sy - step);
}

export function fitPropVoxelWorkspaceToContent(model: PropVoxelModel): PropVoxelModel {
  const { sx, sy, sz } = getPropVoxelDims(model);
  let minX = sx;
  let maxX = -1;
  let minY = sy;
  let maxY = -1;
  let minZ = sz;
  let maxZ = -1;

  for (let z = 0; z < sz; z++) {
    for (let y = 0; y < sy; y++) {
      for (let x = 0; x < sx; x++) {
        if (model.voxels[z]?.[y]?.[x]) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          if (z < minZ) minZ = z;
          if (z > maxZ) maxZ = z;
        }
      }
    }
  }
  if (maxX < minX || maxY < minY || maxZ < minZ) return model;

  const contentX = Math.max(8, maxX - minX + 1);
  const contentY = Math.max(8, maxY - minY + 1);
  const contentZ = Math.max(8, maxZ - minZ + 1);
  const out = createEmptyVoxelTensor(contentX, contentY, contentZ);

  const padX = Math.floor((contentX - (maxX - minX + 1)) / 2);
  const padY = Math.floor((contentY - (maxY - minY + 1)) / 2);
  const padZ = Math.floor((contentZ - (maxZ - minZ + 1)) / 2);

  for (let z = minZ; z <= maxZ; z++) {
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const col = model.voxels[z]?.[y]?.[x];
        if (col) out[z - minZ + padZ][y - minY + padY][x - minX + padX] = col;
      }
    }
  }

  return {
    ...model,
    size: Math.max(contentX, contentY),
    sizeX: contentX,
    sizeY: contentY,
    sizeZ: contentZ,
    voxels: out,
  };
}

export function centerPropVoxelContent(model: PropVoxelModel): PropVoxelModel {
  const { sx, sy, sz } = getPropVoxelDims(model);
  let minX = sx;
  let maxX = -1;
  let minY = sy;
  let maxY = -1;
  let minZ = sz;
  let maxZ = -1;

  for (let z = 0; z < sz; z++) {
    for (let y = 0; y < sy; y++) {
      for (let x = 0; x < sx; x++) {
        if (model.voxels[z]?.[y]?.[x]) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          if (z < minZ) minZ = z;
          if (z > maxZ) maxZ = z;
        }
      }
    }
  }
  if (maxX < minX || maxY < minY || maxZ < minZ) return model;

  const cw = maxX - minX + 1;
  const ch = maxY - minY + 1;
  const cd = maxZ - minZ + 1;
  const offX = Math.floor((sx - cw) / 2) - minX;
  const offY = Math.floor((sy - ch) / 2) - minY;
  const offZ = Math.floor((sz - cd) / 2) - minZ;

  const out = createEmptyVoxelTensor(sx, sy, sz);
  for (let z = minZ; z <= maxZ; z++) {
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const col = model.voxels[z]?.[y]?.[x];
        if (col) {
          const nx = x + offX;
          const ny = y + offY;
          const nz = z + offZ;
          if (nx >= 0 && nx < sx && ny >= 0 && ny < sy && nz >= 0 && nz < sz) {
            out[nz][ny][nx] = col;
          }
        }
      }
    }
  }

  return {
    ...model,
    voxels: out,
  };
}

function shadeHex(hex: string, mul: number): string {
  const [r, g, b] = hexToRgbTuple(hex);
  return rgbToHex(
    Math.max(0, Math.min(255, Math.round(r * mul))),
    Math.max(0, Math.min(255, Math.round(g * mul))),
    Math.max(0, Math.min(255, Math.round(b * mul)))
  );
}

function stage25DModelToVoxels(model25D: Stage25DModel, size = 20): (string | null)[][][] {
  const voxels = createEmptyVoxelTensor(size);
  const parts = model25D.parts;

  for (const part of parts) {
    const x0 = Math.max(0, Math.floor(((part.cx - part.w * 0.5 + 0.55) / 1.1) * size));
    const x1 = Math.min(size - 1, Math.ceil(((part.cx + part.w * 0.5 + 0.55) / 1.1) * size) - 1);
    const y0 = Math.max(0, Math.floor(((part.cy - part.h * 0.5 + 0.55) / 1.1) * size));
    const y1 = Math.min(size - 1, Math.ceil(((part.cy + part.h * 0.5 + 0.55) / 1.1) * size) - 1);
    const z0 = Math.max(0, Math.floor(((part.cz - part.d * 0.5 + 0.55) / 1.1) * size));
    const z1 = Math.min(size - 1, Math.ceil(((part.cz + part.d * 0.5 + 0.55) / 1.1) * size) - 1);

    for (let z = z0; z <= z1; z++) {
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          let c = part.color;
          if (part.useFrontTexture && model25D.frontTextureGrid && model25D.frontTextureGrid.length > 0) {
            const th = model25D.frontTextureGrid.length;
            const tw = model25D.frontTextureGrid[0]?.length || 1;
            const tx = Math.min(tw - 1, Math.max(0, Math.floor((x / size) * tw)));
            const ty = Math.min(th - 1, Math.max(0, Math.floor((y / size) * th)));
            const tex = model25D.frontTextureGrid[ty]?.[tx];
            if (!tex) continue;
            c = tex;
          } else {
            if (y === y0 && part.topColor) c = part.topColor;
          }
          voxels[z][y][x] = c;
        }
      }
    }
  }
  return voxels;
}

/**
 * Computes normalized interior distance field [0..1] for each occupied pixel in a 2D sprite grid.
 * Used by Chickxel-style 2D -> 3D volumetric interpretation so rounded/beveled shapes
 * naturally inflate into readable 3D depth without manual voxel-by-voxel sculpting.
 */
function compute2DSilhouetteDistanceField(grid: (string | null)[][]): {
  dist: number[][];
  maxDist: number;
} {
  const h = grid.length;
  const w = grid[0]?.length || 0;
  const dist: number[][] = Array.from({ length: h }, () => Array<number>(w).fill(0));
  if (w === 0 || h === 0) return { dist, maxDist: 1 };

  const INF = 1e6;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!grid[y]?.[x]) {
        dist[y][x] = 0;
      } else if (x === 0 || y === 0 || x === w - 1 || y === h - 1) {
        dist[y][x] = 1;
      } else {
        dist[y][x] = INF;
      }
    }
  }

  // Forward pass (chamfer 3-4 approximation / Manhattan)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (dist[y][x] === 0) continue;
      const top = y > 0 ? dist[y - 1][x] : 0;
      const left = x > 0 ? dist[y][x - 1] : 0;
      const tl = x > 0 && y > 0 ? dist[y - 1][x - 1] : 0;
      const tr = x < w - 1 && y > 0 ? dist[y - 1][x + 1] : 0;
      dist[y][x] = Math.min(dist[y][x], top + 1, left + 1, tl + 1.41, tr + 1.41);
    }
  }

  // Backward pass
  let maxDist = 1;
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      if (dist[y][x] === 0) continue;
      const bot = y < h - 1 ? dist[y + 1][x] : 0;
      const right = x < w - 1 ? dist[y][x + 1] : 0;
      const br = x < w - 1 && y < h - 1 ? dist[y + 1][x + 1] : 0;
      const bl = x > 0 && y < h - 1 ? dist[y + 1][x - 1] : 0;
      dist[y][x] = Math.min(dist[y][x], bot + 1, right + 1, br + 1.41, bl + 1.41);
      if (dist[y][x] > maxDist) maxDist = dist[y][x];
    }
  }

  return { dist, maxDist };
}

function computeProfileThicknessAtPixel(
  dVal: number,
  maxDist: number,
  targetThickness: number,
  profile: PropVolumeProfileId
): number {
  const safeT = Math.max(1, Math.round(targetThickness));
  if (dVal <= 0) return 0;
  if (profile === 'flat' || safeT <= 2) return safeT;

  const dNorm = Math.max(0, Math.min(1, (dVal - 1) / Math.max(1, maxDist - 1)));
  if (profile === 'bevel') {
    const t = Math.round(Math.max(2, safeT * (0.45 + 0.55 * Math.min(1, dNorm * 1.45))));
    return Math.min(safeT, t);
  }
  if (profile === 'rounded') {
    // Elliptical dome profile: thick core, gently curved silhouette rim
    const dome = Math.sqrt(Math.max(0.08, 1 - Math.pow(1 - dNorm, 2)));
    return Math.min(safeT, Math.max(2, Math.round(safeT * dome)));
  }
  // 'symmetric'
  return Math.min(safeT, Math.max(2, Math.round(safeT * (0.6 + 0.4 * dNorm))));
}

/**
 * Interprets a 2D sprite grid into a 3D volumetric PropVoxelModel (2D -> Volumen -> Vistas).
 */
export function extrude2DSpriteToPropVoxelModel(
  sourceGrid: (string | null)[][],
  options?: {
    name?: string;
    presetId?: StagePropPresetId | 'custom' | 'canvas_sprite';
    profile?: PropVolumeProfileId;
    thickness?: number;
    maxDim?: number;
    outlineColor?: string;
  }
): PropVoxelModel {
  const profile: PropVolumeProfileId = options?.profile ?? 'rounded';
  const maxDim = Math.max(12, Math.min(48, options?.maxDim ?? 32));
  const cropped = extractTightBoundingGrid(sourceGrid, maxDim - 4);

  if (!cropped || cropped.length === 0) {
    const emptySize = 20;
    return {
      id: `prop-voxel-canvas-${Date.now()}`,
      name: options?.name || 'Prop 2.5D',
      presetId: options?.presetId || 'canvas_sprite',
      size: emptySize,
      sizeX: emptySize,
      sizeY: emptySize,
      sizeZ: 16,
      voxels: createEmptyVoxelTensor(emptySize, emptySize, 16),
      outlineColor: options?.outlineColor || '#0f172a',
      volumeProfile: profile,
      volumeThickness: options?.thickness ?? 8,
    };
  }

  const sh = cropped.length;
  const sw = cropped[0]?.length || 1;
  const pad = 2;
  const sx = Math.max(12, Math.min(maxDim, sw + pad * 2));
  const sy = Math.max(12, Math.min(maxDim, sh + pad * 2));
  const thickness = Math.max(
    2,
    Math.min(20, Math.round(options?.thickness ?? Math.max(6, Math.min(12, Math.round(Math.min(sw, sh) * 0.45)))))
  );
  const sz = Math.max(12, Math.min(24, thickness + 4));

  const voxels = createEmptyVoxelTensor(sx, sy, sz);
  const { dist, maxDist } = compute2DSilhouetteDistanceField(cropped);
  const zCenter = (sz - 1) * 0.5;
  const offX = Math.floor((sx - sw) * 0.5);
  const offY = Math.floor((sy - sh) * 0.5);

  for (let py = 0; py < sh; py++) {
    for (let px = 0; px < sw; px++) {
      const col = cropped[py]?.[px];
      if (!col) continue;
      const localThick = computeProfileThicknessAtPixel(dist[py][px], maxDist, thickness, profile);
      const half = (localThick - 1) * 0.5;
      const zStart = Math.max(0, Math.round(zCenter - half));
      const zEnd = Math.min(sz - 1, Math.round(zCenter + half));
      const vx = offX + px;
      const vy = offY + py;
      if (vx < 0 || vx >= sx || vy < 0 || vy >= sy) continue;
      for (let vz = zStart; vz <= zEnd; vz++) {
        voxels[vz][vy][vx] = col;
      }
    }
  }

  return {
    id: `prop-voxel-canvas-${Date.now()}`,
    name: options?.name || 'Prop desde Lienzo',
    presetId: options?.presetId || 'canvas_sprite',
    size: Math.max(sx, sy),
    sizeX: sx,
    sizeY: sy,
    sizeZ: sz,
    voxels,
    outlineColor: options?.outlineColor || '#0f172a',
    volumeProfile: profile,
    volumeThickness: thickness,
  };
}

/**
 * Recomputes volumetric depth along the given orthographic view's axis using its current 2D silhouette.
 * Lets users switch volume profiles (Plano / Biselado / Redondeado / Simétrico) or thickness at any time.
 */
export function recomputePropVolumeFromView(
  model: PropVoxelModel,
  viewId: PropOrthoViewId,
  profile: PropVolumeProfileId,
  thickness: number
): PropVoxelModel {
  const { sx, sy, sz } = getPropVoxelDims(model);
  const { uMax, vMax, kMax } = getPropOrthoViewDims(model, viewId);
  const raw2D = renderPropOrthoViewToGrid(model, viewId, true);
  const { dist, maxDist } = compute2DSilhouetteDistanceField(raw2D);
  const clampedThick = Math.max(1, Math.min(kMax, Math.round(thickness)));
  const out = createEmptyVoxelTensor(sx, sy, sz);
  const kCenter = (kMax - 1) * 0.5;

  for (let v = 0; v < vMax; v++) {
    for (let u = 0; u < uMax; u++) {
      const col = raw2D[v]?.[u];
      if (!col) continue;
      const localThick = computeProfileThicknessAtPixel(dist[v][u], maxDist, clampedThick, profile);
      const half = (localThick - 1) * 0.5;
      const kStart = Math.max(0, Math.round(kCenter - half));
      const kEnd = Math.min(kMax - 1, Math.round(kCenter + half));
      for (let k = kStart; k <= kEnd; k++) {
        const { x, y, z } = orthoCoordToVoxelCoord(viewId, u, v, k, sx, sy, sz);
        if (z >= 0 && z < sz && y >= 0 && y < sy && x >= 0 && x < sx) {
          out[z][y][x] = col;
        }
      }
    }
  }

  return {
    ...model,
    voxels: out,
    volumeProfile: profile,
    volumeThickness: clampedThick,
  };
}

export function buildPropVoxelPreset(
  presetId: StagePropPresetId | 'canvas_sprite',
  canvasGrid?: (string | null)[][],
  options?: {
    profile?: PropVolumeProfileId;
    thickness?: number;
  }
): PropVoxelModel {
  const size = 20;

  if (presetId === 'empty') {
    return {
      id: `prop-voxel-empty-${Date.now()}`,
      name: 'Prop Nuevo',
      presetId: 'empty',
      size,
      sizeX: size,
      sizeY: size,
      sizeZ: 16,
      voxels: createEmptyVoxelTensor(size, size, 16),
      outlineColor: '#0f172a',
      volumeProfile: options?.profile ?? 'bevel',
      volumeThickness: options?.thickness ?? 6,
    };
  }

  if (presetId === 'canvas_sprite') {
    return extrude2DSpriteToPropVoxelModel(canvasGrid || [], {
      name: 'Prop desde Lienzo',
      presetId: 'canvas_sprite',
      profile: options?.profile ?? 'rounded',
      thickness: options?.thickness,
      maxDim: 32,
    });
  }

  const base25D: Stage25DModel =
    presetId === 'crate' || presetId === 'bench' || presetId === 'column'
      ? buildStageObject25DModel(presetId as StageObjectPresetId)
      : buildStageProp25DModel(presetId);

  return {
    id: `prop-voxel-${presetId}-${Date.now()}`,
    name: base25D.name,
    presetId,
    size,
    sizeX: size,
    sizeY: size,
    sizeZ: size,
    voxels: stage25DModelToVoxels(base25D, size),
    outlineColor: base25D.outlineColor || '#0f172a',
    volumeProfile: options?.profile ?? 'bevel',
    volumeThickness: options?.thickness ?? 8,
  };
}

/**
 * Maps 2D ortho coordinates (u, v) and ray depth k (0 = nearest to camera, size-1 = farthest)
 * into 3D voxel indices (x, y, z).
 */
export function orthoCoordToVoxelCoord(
  viewId: PropOrthoViewId,
  u: number,
  v: number,
  k: number,
  sx: number = 20,
  sy: number = sx,
  sz: number = sx
): { x: number; y: number; z: number } {
  switch (viewId) {
    case 'front':
      return { x: u, y: v, z: sz - 1 - k };
    case 'back':
      return { x: sx - 1 - u, y: v, z: k };
    case 'right':
      return { x: sx - 1 - k, y: v, z: sz - 1 - u };
    case 'left':
      return { x: k, y: v, z: u };
    case 'top':
      return { x: u, y: k, z: v };
    case 'bottom':
      return { x: u, y: sy - 1 - k, z: sz - 1 - v };
  }
}

export function getPropOrthoViewDims(
  model: PropVoxelModel,
  viewId: PropOrthoViewId
): { uMax: number; vMax: number; kMax: number } {
  const { sx, sy, sz } = getPropVoxelDims(model);
  switch (viewId) {
    case 'front':
    case 'back':
      return { uMax: sx, vMax: sy, kMax: sz };
    case 'right':
    case 'left':
      return { uMax: sz, vMax: sy, kMax: sx };
    case 'top':
    case 'bottom':
      return { uMax: sx, vMax: sz, kMax: sy };
  }
}

export function renderPropOrthoViewToGrid(
  model: PropVoxelModel,
  viewId: PropOrthoViewId,
  unshaded: boolean = false
): (string | null)[][] {
  const { sx, sy, sz } = getPropVoxelDims(model);
  const { uMax, vMax, kMax } = getPropOrthoViewDims(model, viewId);
  const grid = createEmptyGrid(uMax, vMax);
  for (let v = 0; v < vMax; v++) {
    for (let u = 0; u < uMax; u++) {
      for (let k = 0; k < kMax; k++) {
        const { x, y, z } = orthoCoordToVoxelCoord(viewId, u, v, k, sx, sy, sz);
        const col = model.voxels[z]?.[y]?.[x];
        if (col) {
          if (unshaded) {
            grid[v][u] = col;
          } else {
            const factor = Math.max(0.84, 1 - (k / Math.max(1, kMax)) * 0.16);
            grid[v][u] = factor >= 0.985 ? col : shadeHex(col, factor);
          }
          break;
        }
      }
    }
  }
  return grid;
}

export function applyPropOrthoEdit(
  model: PropVoxelModel,
  viewId: PropOrthoViewId,
  u: number,
  v: number,
  tool: PropEditTool,
  color: string,
  sliceDepth: number = 6,
  options?: {
    volumetric?: boolean;
    thickness?: number;
  }
): PropVoxelModel {
  if (tool === 'eyedropper') return model;
  const { sx, sy, sz } = getPropVoxelDims(model);
  const { uMax, vMax, kMax } = getPropOrthoViewDims(model, viewId);
  if (u < 0 || u >= uMax || v < 0 || v >= vMax) return model;

  const next = clonePropVoxelModel(model);
  let hitK = -1;
  for (let k = 0; k < kMax; k++) {
    const { x, y, z } = orthoCoordToVoxelCoord(viewId, u, v, k, sx, sy, sz);
    if (next.voxels[z]?.[y]?.[x]) {
      hitK = k;
      break;
    }
  }

  const volumetric = options?.volumetric !== false;
  const thickness = Math.max(
    1,
    Math.min(kMax, Math.round(options?.thickness ?? model.volumeThickness ?? 6))
  );
  const clampedSlice = Math.max(0, Math.min(kMax - 1, Math.round(sliceDepth)));

  if (tool === 'erase') {
    if (volumetric) {
      // Carve the full silhouette column along this view ray so editing any 2D view cleanly syncs geometry
      for (let k = 0; k < kMax; k++) {
        const { x, y, z } = orthoCoordToVoxelCoord(viewId, u, v, k, sx, sy, sz);
        if (next.voxels[z]?.[y]?.[x]) next.voxels[z][y][x] = null;
      }
    } else if (hitK >= 0) {
      const { x, y, z } = orthoCoordToVoxelCoord(viewId, u, v, hitK, sx, sy, sz);
      next.voxels[z][y][x] = null;
    }
    return next;
  }

  if (tool === 'extrude') {
    const targetK = hitK > 0 ? hitK - 1 : hitK === 0 ? 0 : clampedSlice;
    const { x, y, z } = orthoCoordToVoxelCoord(viewId, u, v, targetK, sx, sy, sz);
    next.voxels[z][y][x] = color;
    return next;
  }

  // 'paint'
  if (volumetric && hitK < 0) {
    // New pixel in 2D view: extrude symmetric volumetric thickness centered in depth
    const kCenter = (kMax - 1) * 0.5;
    const half = (thickness - 1) * 0.5;
    const kStart = Math.max(0, Math.round(kCenter - half));
    const kEnd = Math.min(kMax - 1, Math.round(kCenter + half));
    for (let k = kStart; k <= kEnd; k++) {
      const { x, y, z } = orthoCoordToVoxelCoord(viewId, u, v, k, sx, sy, sz);
      next.voxels[z][y][x] = color;
    }
    return next;
  }

  // Painting over an already occupied column updates the visible surface voxel without destroying opposite side details
  const targetK = hitK >= 0 ? hitK : clampedSlice;
  const { x, y, z } = orthoCoordToVoxelCoord(viewId, u, v, targetK, sx, sy, sz);
  next.voxels[z][y][x] = color;
  return next;
}

interface PropExposedFace {
  faceDir: 'px' | 'nx' | 'py' | 'ny' | 'pz' | 'nz';
}

function computePropFaceLightDir(lightYawDeg: number, lightPitchDeg: number): Vec3 {
  const ly = (lightYawDeg * Math.PI) / 180;
  const lp = (lightPitchDeg * Math.PI) / 180;
  const cp = Math.cos(lp);
  const lx = Math.sin(ly) * cp;
  const lyy = -Math.sin(lp);
  const lz = Math.cos(ly) * cp;
  const len = Math.hypot(lx, lyy, lz) || 1;
  return { x: lx / len, y: lyy / len, z: lz / len };
}

function computePropFaceShadedColor(
  baseHex: string,
  faceDir: PropExposedFace['faceDir'],
  rotatedNormal: Vec3,
  shadingMode: PropShadingMode,
  lightDir: Vec3,
  quantizeBands: boolean
): string {
  if (shadingMode === 'unlit') {
    return baseHex;
  }
  if (shadingMode === 'flat') {
    const flatMul: Record<PropExposedFace['faceDir'], number> = {
      ny: 1.14,
      pz: 1.0,
      nx: 0.9,
      px: 0.8,
      nz: 0.74,
      py: 0.62,
    };
    return shadeHex(baseHex, flatMul[faceDir]);
  }
  // Directional key light + subtle ambient bounce
  const ndotl = Math.max(
    0,
    rotatedNormal.x * lightDir.x + rotatedNormal.y * lightDir.y + rotatedNormal.z * lightDir.z
  );
  const effectiveDot = quantizeBands ? Math.round(ndotl * 4) / 4 : ndotl;
  const mul = 0.56 + effectiveDot * 0.62;
  return shadeHex(baseHex, mul);
}

const FACE_NORMALS: Record<PropExposedFace['faceDir'], Vec3> = {
  px: { x: 1, y: 0, z: 0 },
  nx: { x: -1, y: 0, z: 0 },
  py: { x: 0, y: 1, z: 0 },
  ny: { x: 0, y: -1, z: 0 },
  pz: { x: 0, y: 0, z: 1 },
  nz: { x: 0, y: 0, z: -1 },
};

function inverseRotatePoint3D(
  p: Vec3,
  yawRad: number,
  pitchRad: number,
  rollRad: number
): Vec3 {
  const cr = Math.cos(rollRad);
  const sr = Math.sin(rollRad);
  const x2 = p.x * cr + p.y * sr;
  const y2 = -p.x * sr + p.y * cr;
  const z2 = p.z;

  const cp = Math.cos(pitchRad);
  const sp = Math.sin(pitchRad);
  const y1 = y2 * cp - z2 * sp;
  const z1 = y2 * sp + z2 * cp;
  const x1 = x2;

  const cy = Math.cos(yawRad);
  const sy = Math.sin(yawRad);
  return {
    x: x1 * cy - z1 * sy,
    y: y1,
    z: x1 * sy + z1 * cy,
  };
}

interface VoxelRayHit {
  color: string;
  faceDir: PropExposedFace['faceDir'];
  t: number;
}

/**
 * Watertight 3D Amanatides-Woo DDA voxel ray traversal in grid index space [0..dimX]x[0..dimY]x[0..dimZ].
 * Eliminates all triangle-diagonal seams, Z-fighting, coplanar flicker, and pinhole artifacts during rotation.
 */
function castPropVoxelRayDDA(
  voxels: (string | null)[][][],
  dimX: number,
  dimY: number,
  dimZ: number,
  ro: Vec3,
  rd: Vec3
): VoxelRayHit | null {
  const invDx = Math.abs(rd.x) > 1e-8 ? 1 / rd.x : 1e12;
  const invDy = Math.abs(rd.y) > 1e-8 ? 1 / rd.y : 1e12;
  const invDz = Math.abs(rd.z) > 1e-8 ? 1 / rd.z : 1e12;

  const tx1 = (0 - ro.x) * invDx;
  const tx2 = (dimX - ro.x) * invDx;
  const tMinX = Math.min(tx1, tx2);
  const tMaxX = Math.max(tx1, tx2);

  const ty1 = (0 - ro.y) * invDy;
  const ty2 = (dimY - ro.y) * invDy;
  const tMinY = Math.min(ty1, ty2);
  const tMaxY = Math.max(ty1, ty2);

  const tz1 = (0 - ro.z) * invDz;
  const tz2 = (dimZ - ro.z) * invDz;
  const tMinZ = Math.min(tz1, tz2);
  const tMaxZ = Math.max(tz1, tz2);

  const tEnter = Math.max(tMinX, tMinY, tMinZ);
  const tExit = Math.min(tMaxX, tMaxY, tMaxZ);
  if (tExit < 0 || tEnter > tExit) return null;

  let entryFace: PropExposedFace['faceDir'] = rd.z <= 0 ? 'pz' : 'nz';
  if (tMinX >= tMinY && tMinX >= tMinZ) {
    entryFace = rd.x >= 0 ? 'nx' : 'px';
  } else if (tMinY >= tMinX && tMinY >= tMinZ) {
    entryFace = rd.y >= 0 ? 'ny' : 'py';
  } else {
    entryFace = rd.z >= 0 ? 'nz' : 'pz';
  }

  const tStart = Math.max(0, tEnter) + 1e-5;
  const px = ro.x + rd.x * tStart;
  const py = ro.y + rd.y * tStart;
  const pz = ro.z + rd.z * tStart;

  let vx = Math.max(0, Math.min(dimX - 1, Math.floor(px)));
  let vy = Math.max(0, Math.min(dimY - 1, Math.floor(py)));
  let vz = Math.max(0, Math.min(dimZ - 1, Math.floor(pz)));

  const firstCol = voxels[vz]?.[vy]?.[vx];
  if (firstCol) {
    return { color: firstCol, faceDir: entryFace, t: tStart };
  }

  const stepX = rd.x > 1e-8 ? 1 : rd.x < -1e-8 ? -1 : 0;
  const stepY = rd.y > 1e-8 ? 1 : rd.y < -1e-8 ? -1 : 0;
  const stepZ = rd.z > 1e-8 ? 1 : rd.z < -1e-8 ? -1 : 0;

  const tDeltaX = stepX !== 0 ? Math.abs(invDx) : 1e12;
  const tDeltaY = stepY !== 0 ? Math.abs(invDy) : 1e12;
  const tDeltaZ = stepZ !== 0 ? Math.abs(invDz) : 1e12;

  let nextTMaxX =
    stepX > 0
      ? tStart + (vx + 1 - px) * tDeltaX
      : stepX < 0
      ? tStart + (px - vx) * tDeltaX
      : 1e12;
  let nextTMaxY =
    stepY > 0
      ? tStart + (vy + 1 - py) * tDeltaY
      : stepY < 0
      ? tStart + (py - vy) * tDeltaY
      : 1e12;
  let nextTMaxZ =
    stepZ > 0
      ? tStart + (vz + 1 - pz) * tDeltaZ
      : stepZ < 0
      ? tStart + (pz - vz) * tDeltaZ
      : 1e12;

  const maxSteps = dimX + dimY + dimZ + 4;
  let lastFace = entryFace;
  let lastT = tStart;

  for (let i = 0; i < maxSteps; i++) {
    if (nextTMaxX <= nextTMaxY && nextTMaxX <= nextTMaxZ) {
      vx += stepX;
      lastT = nextTMaxX;
      nextTMaxX += tDeltaX;
      lastFace = stepX > 0 ? 'nx' : 'px';
      if (vx < 0 || vx >= dimX) break;
    } else if (nextTMaxY <= nextTMaxX && nextTMaxY <= nextTMaxZ) {
      vy += stepY;
      lastT = nextTMaxY;
      nextTMaxY += tDeltaY;
      lastFace = stepY > 0 ? 'ny' : 'py';
      if (vy < 0 || vy >= dimY) break;
    } else {
      vz += stepZ;
      lastT = nextTMaxZ;
      nextTMaxZ += tDeltaZ;
      lastFace = stepZ > 0 ? 'nz' : 'pz';
      if (vz < 0 || vz >= dimZ) break;
    }

    const c = voxels[vz]?.[vy]?.[vx];
    if (c) {
      return { color: c, faceDir: lastFace, t: lastT };
    }
  }

  return null;
}

/**
 * Clean 2.5D Pixel-Art Reference Renderer using exact voxel-space DDA raycasting.
 * Produces crisp, zero-artifact pixel art across any camera angle, with optional 1px silhouette outline
 * and configurable visualization shading (unlit / flat / directional).
 */
export function renderPropVoxel25DToGrid(
  model: PropVoxelModel,
  yawDeg: number,
  pitchDeg: number,
  rollDeg: number,
  scaleX: number = 1,
  scaleY: number = 1,
  scaleZ: number = 1,
  perspectiveStrength: number = 0.08,
  outWidth: number = 32,
  outHeight: number = 32,
  options?: Prop25DRenderOptions
): (string | null)[][] {
  const w = Math.max(16, Math.min(128, Math.round(outWidth)));
  const h = Math.max(16, Math.min(128, Math.round(outHeight)));
  const { sx: dimX, sy: dimY, sz: dimZ } = getPropVoxelDims(model);
  const sx = Math.max(0.4, Math.min(1.8, scaleX));
  const sy = Math.max(0.4, Math.min(1.8, scaleY));
  const sz = Math.max(0.4, Math.min(1.8, scaleZ));

  // Trim bounding box of occupied voxels so span scales cleanly to content & stays centered
  const span = Math.max(dimX * sx, dimY * sy, dimZ * sz, 1);
  const zoomMul = Math.max(0.55, Math.min(1.8, options?.zoom ?? 1));
  const voxelUnit = (Math.min(w, h) * 0.72 * zoomMul) / span;
  const cxScreen = w * 0.5;
  const cyScreen = h * 0.5;
  const pStr = Math.max(0, Math.min(0.95, perspectiveStrength));
  const camDist = 28 - pStr * 11;
  const usePersp = pStr > 0.005;
  const camZ = usePersp ? camDist / pStr : span * 3;

  const camYaw = (yawDeg * Math.PI) / 180;
  const camPitch = (pitchDeg * Math.PI) / 180;
  const camRoll = (rollDeg * Math.PI) / 180;

  const shadingMode: PropShadingMode = options?.shadingMode ?? 'flat';
  const lightDir = computePropFaceLightDir(
    options?.lightYawDeg ?? -35,
    options?.lightPitchDeg ?? 42
  );
  const pixelPerfect = options?.pixelPerfect !== false;
  const halfGridX = dimX * 0.5;
  const halfGridY = dimY * 0.5;
  const halfGridZ = dimZ * 0.5;

  const shootScreenPixel = (pxFloat: number, pyFloat: number): VoxelRayHit | null => {
    const u = (pxFloat - cxScreen) / voxelUnit;
    const v = (pyFloat - cyScreen) / voxelUnit;

    const camOrigin: Vec3 = usePersp ? { x: 0, y: 0, z: camZ } : { x: u, y: v, z: camZ };
    const camDirRaw: Vec3 = usePersp ? { x: u, y: v, z: -camZ } : { x: 0, y: 0, z: -1 };
    const dirLen = Math.hypot(camDirRaw.x, camDirRaw.y, camDirRaw.z) || 1;
    const camDir: Vec3 = {
      x: camDirRaw.x / dirLen,
      y: camDirRaw.y / dirLen,
      z: camDirRaw.z / dirLen,
    };

    const worldOrigin = inverseRotatePoint3D(camOrigin, camYaw, camPitch, camRoll);
    const worldDir = inverseRotatePoint3D(camDir, camYaw, camPitch, camRoll);

    const gridOrigin: Vec3 = {
      x: worldOrigin.x / sx + halfGridX,
      y: worldOrigin.y / sy + halfGridY,
      z: worldOrigin.z / sz + halfGridZ,
    };
    const gridDir: Vec3 = {
      x: worldDir.x / sx,
      y: worldDir.y / sy,
      z: worldDir.z / sz,
    };

    return castPropVoxelRayDDA(model.voxels, dimX, dimY, dimZ, gridOrigin, gridDir);
  };

  const shadeCache = new Map<string, string>();
  const resolveHitColor = (hit: VoxelRayHit): string => {
    if (shadingMode === 'unlit') return hit.color;
    const key = `${hit.color}|${hit.faceDir}|${shadingMode}`;
    const cached = shadeCache.get(key);
    if (cached) return cached;
    const baseNormal = FACE_NORMALS[hit.faceDir];
    const rn = rotatePoint3D(baseNormal, camYaw, camPitch, camRoll);
    const shaded = computePropFaceShadedColor(
      hit.color,
      hit.faceDir,
      rn,
      shadingMode,
      lightDir,
      pixelPerfect
    );
    shadeCache.set(key, shaded);
    return shaded;
  };

  const grid = createEmptyGrid(w, h);
  const cornerOffsets = [
    [0.27, 0.27],
    [0.73, 0.27],
    [0.27, 0.73],
    [0.73, 0.73],
  ];

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Exact pixel-center ray with tiny irrational offset to avoid exact grid corner ambiguity
      const centerHit = shootScreenPixel(x + 0.50013, y + 0.50017);
      if (!pixelPerfect) {
        if (centerHit) grid[y][x] = resolveHitColor(centerHit);
        continue;
      }

      if (centerHit) {
        grid[y][x] = resolveHitColor(centerHit);
      } else {
        // Subpixel edge check: recover genuine >50% covered boundary pixels without introducing floating noise
        let hitCount = 0;
        let bestCorner: VoxelRayHit | null = null;
        for (let i = 0; i < 4; i++) {
          const ch = shootScreenPixel(x + cornerOffsets[i][0], y + cornerOffsets[i][1]);
          if (ch) {
            hitCount++;
            if (!bestCorner || ch.t < bestCorner.t) bestCorner = ch;
          }
        }
        if (hitCount >= 2 && bestCorner) {
          grid[y][x] = resolveHitColor(bestCorner);
        }
      }
    }
  }

  if (pixelPerfect) {
    // Topological cleanup: fill any 1px interior pinhole and prune isolated 1px stray edge dots
    const cleaned = grid.map((r) => [...r]);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const cur = grid[y][x];
        const ortho = [
          y > 0 ? grid[y - 1][x] : null,
          y < h - 1 ? grid[y + 1][x] : null,
          x > 0 ? grid[y][x - 1] : null,
          x < w - 1 ? grid[y][x + 1] : null,
        ].filter((c): c is string => Boolean(c));

        if (!cur && ortho.length >= 3) {
          cleaned[y][x] = ortho[0];
        } else if (cur && ortho.length === 0) {
          let diagCount = 0;
          for (const dy of [-1, 1]) {
            for (const dx of [-1, 1]) {
              if (grid[y + dy]?.[x + dx]) diagCount++;
            }
          }
          if (diagCount <= 1) {
            cleaned[y][x] = null;
          }
        }
      }
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        grid[y][x] = cleaned[y][x];
      }
    }
  }

  if (options?.showOutline === false) {
    return grid;
  }

  const outlined = grid.map((r) => [...r]);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (grid[y][x]) continue;
      const hasNeighbor =
        (x > 0 && Boolean(grid[y][x - 1])) ||
        (x < w - 1 && Boolean(grid[y][x + 1])) ||
        (y > 0 && Boolean(grid[y - 1][x])) ||
        (y < h - 1 && Boolean(grid[y + 1][x]));
      if (hasNeighbor) outlined[y][x] = model.outlineColor || '#0f172a';
    }
  }

  return outlined;
}

/**
 * Generates clean, trimmed multi-angle pixel-art references (Frontal, Lateral, 3/4, plus optional Trasera & Superior)
 * for Stage Builder, Reference Layers, and Biblioteca -> Props multi-view cards.
 */
export function generatePropMultiViewBundle(
  model: PropVoxelModel,
  renderOpts?: {
    outSize?: number;
    scaleX?: number;
    scaleY?: number;
    scaleZ?: number;
    perspectiveAmt?: number;
    shadingMode?: PropShadingMode;
    lightYawDeg?: number;
    lightPitchDeg?: number;
    showOutline?: boolean;
  }
): PropMultiViewBundle {
  const outSize = Math.max(20, Math.min(64, renderOpts?.outSize ?? 32));
  const sx = renderOpts?.scaleX ?? 1;
  const sy = renderOpts?.scaleY ?? 1;
  const sz = renderOpts?.scaleZ ?? 1;
  const persp = renderOpts?.perspectiveAmt ?? 0.08;
  const baseOpts: Prop25DRenderOptions = {
    pixelPerfect: true,
    visualSmoothing: false,
    shadingMode: renderOpts?.shadingMode ?? 'flat',
    lightYawDeg: renderOpts?.lightYawDeg ?? -35,
    lightPitchDeg: renderOpts?.lightPitchDeg ?? 42,
    showOutline: renderOpts?.showOutline !== false,
  };

  const renderTight = (yaw: number, pitch: number, roll = 0): (string | null)[][] => {
    const raw = renderPropVoxel25DToGrid(
      model,
      yaw,
      pitch,
      roll,
      sx,
      sy,
      sz,
      persp,
      outSize,
      outSize,
      baseOpts
    );
    return extractTightBoundingGrid(raw, outSize) || raw;
  };

  return {
    front: renderTight(0, 0, 0),
    side: renderTight(-90, 0, 0),
    threeQuarter: renderTight(-35, 22, 0),
    back: renderTight(180, 0, 0),
    top: renderTight(0, 90, 0),
  };
}

/**
 * Combines Frontal, Lateral, and 3/4 grids into one aligned pixel-art reference sheet grid.
 */
export function composePropMultiViewSheetGrid(bundle: PropMultiViewBundle): (string | null)[][] {
  const views = [bundle.front, bundle.side, bundle.threeQuarter];
  const gap = 4;
  const pad = 2;
  const maxH = Math.max(16, ...views.map((g) => g.length));
  const widths = views.map((g) => g[0]?.length || 16);
  const totalW = pad * 2 + widths.reduce((a, b) => a + b, 0) + gap * (views.length - 1);
  const totalH = pad * 2 + maxH;
  const out = createEmptyGrid(totalW, totalH);

  let cursorX = pad;
  for (let i = 0; i < views.length; i++) {
    const g = views[i];
    const gw = widths[i];
    const gh = g.length;
    const oy = pad + (maxH - gh); // Bottom-align props on same baseline
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const col = g[y]?.[x];
        if (col) out[oy + y][cursorX + x] = col;
      }
    }
    cursorX += gw + gap;
  }

  return out;
}

export interface PropViewCubeHit {
  id: PropViewCubeTargetId;
  label: string;
  kind: 'face' | 'corner';
}

interface PropViewCubeFaceScreen {
  id: PropViewCubeTargetId;
  shortLabel: string;
  fullName: string;
  pts: { x: number; y: number }[];
  center: { x: number; y: number; z: number };
  uVec2D: { x: number; y: number };
  vVec2D: { x: number; y: number };
  normalZ: number;
  baseShade: number;
}

interface PropViewCubeCornerScreen {
  id: PropViewCubeTargetId;
  label: string;
  pt: { x: number; y: number; z: number };
}

export interface PropViewCubeGeometry {
  size: number;
  center: number;
  radius: number;
  faces: PropViewCubeFaceScreen[];
  corners: PropViewCubeCornerScreen[];
}

export function computePropViewCubeGeometry(
  size: number,
  yawDeg: number,
  pitchDeg: number,
  rollDeg: number
): PropViewCubeGeometry {
  const S = Math.max(48, size);
  const center = S * 0.5;
  const radius = S * 0.255;
  const camYaw = (yawDeg * Math.PI) / 180;
  const camPitch = (pitchDeg * Math.PI) / 180;
  const camRoll = (rollDeg * Math.PI) / 180;
  const camDist = 6.5;

  const projectCubePt = (v: Vec3) => {
    const r = rotatePoint3D(v, camYaw, camPitch, camRoll);
    const pFactor = camDist / Math.max(2.5, camDist - r.z * 0.42);
    return {
      x: center + r.x * radius * pFactor,
      y: center + r.y * radius * pFactor,
      z: r.z,
    };
  };

  const faceDefs: {
    id: PropViewCubeTargetId;
    shortLabel: string;
    fullName: string;
    normal: Vec3;
    u: Vec3;
    v: Vec3;
    baseShade: number;
  }[] = [
    {
      id: 'front',
      shortLabel: 'FRENTE',
      fullName: 'Frontal',
      normal: { x: 0, y: 0, z: 1 },
      u: { x: 1, y: 0, z: 0 },
      v: { x: 0, y: 1, z: 0 },
      baseShade: 1.0,
    },
    {
      id: 'back',
      shortLabel: 'ATRÁS',
      fullName: 'Trasera',
      normal: { x: 0, y: 0, z: -1 },
      u: { x: -1, y: 0, z: 0 },
      v: { x: 0, y: 1, z: 0 },
      baseShade: 0.78,
    },
    {
      id: 'right',
      shortLabel: 'DER',
      fullName: 'Derecha',
      normal: { x: 1, y: 0, z: 0 },
      u: { x: 0, y: 0, z: -1 },
      v: { x: 0, y: 1, z: 0 },
      baseShade: 0.86,
    },
    {
      id: 'left',
      shortLabel: 'IZQ',
      fullName: 'Izquierda',
      normal: { x: -1, y: 0, z: 0 },
      u: { x: 0, y: 0, z: 1 },
      v: { x: 0, y: 1, z: 0 },
      baseShade: 0.9,
    },
    {
      id: 'top',
      shortLabel: 'SUP',
      fullName: 'Superior',
      normal: { x: 0, y: -1, z: 0 },
      u: { x: 1, y: 0, z: 0 },
      v: { x: 0, y: 0, z: 1 },
      baseShade: 1.12,
    },
    {
      id: 'bottom',
      shortLabel: 'INF',
      fullName: 'Inferior',
      normal: { x: 0, y: 1, z: 0 },
      u: { x: 1, y: 0, z: 0 },
      v: { x: 0, y: 0, z: -1 },
      baseShade: 0.68,
    },
  ];

  const faces: PropViewCubeFaceScreen[] = [];
  for (const def of faceDefs) {
    const rn = rotatePoint3D(def.normal, camYaw, camPitch, camRoll);
    if (rn.z <= 0.01) continue;

    const c0 = projectCubePt({
      x: def.normal.x - def.u.x - def.v.x,
      y: def.normal.y - def.u.y - def.v.y,
      z: def.normal.z - def.u.z - def.v.z,
    });
    const c1 = projectCubePt({
      x: def.normal.x + def.u.x - def.v.x,
      y: def.normal.y + def.u.y - def.v.y,
      z: def.normal.z + def.u.z - def.v.z,
    });
    const c2 = projectCubePt({
      x: def.normal.x + def.u.x + def.v.x,
      y: def.normal.y + def.u.y + def.v.y,
      z: def.normal.z + def.u.z + def.v.z,
    });
    const c3 = projectCubePt({
      x: def.normal.x - def.u.x + def.v.x,
      y: def.normal.y - def.u.y + def.v.y,
      z: def.normal.z - def.u.z + def.v.z,
    });
    const fc = projectCubePt(def.normal);
    const fu = projectCubePt({
      x: def.normal.x + def.u.x,
      y: def.normal.y + def.u.y,
      z: def.normal.z + def.u.z,
    });
    const fv = projectCubePt({
      x: def.normal.x + def.v.x,
      y: def.normal.y + def.v.y,
      z: def.normal.z + def.v.z,
    });

    faces.push({
      id: def.id,
      shortLabel: def.shortLabel,
      fullName: def.fullName,
      pts: [
        { x: c0.x, y: c0.y },
        { x: c1.x, y: c1.y },
        { x: c2.x, y: c2.y },
        { x: c3.x, y: c3.y },
      ],
      center: fc,
      uVec2D: { x: fu.x - fc.x, y: fu.y - fc.y },
      vVec2D: { x: fv.x - fc.x, y: fv.y - fc.y },
      normalZ: rn.z,
      baseShade: def.baseShade,
    });
  }

  faces.sort((a, b) => a.center.z - b.center.z);

  const cornerDefs: { id: PropViewCubeTargetId; label: string; vec: Vec3 }[] = [
    { id: 'three_quarter_left', label: '3/4 Izquierda', vec: { x: -1, y: -1, z: 1 } },
    { id: 'three_quarter_right', label: '3/4 Derecha', vec: { x: 1, y: -1, z: 1 } },
    { id: 'three_quarter_back_left', label: '3/4 Trasera Izq.', vec: { x: -1, y: -1, z: -1 } },
    { id: 'three_quarter_back_right', label: '3/4 Trasera Der.', vec: { x: 1, y: -1, z: -1 } },
  ];

  const corners: PropViewCubeCornerScreen[] = cornerDefs
    .map((c) => ({
      id: c.id,
      label: c.label,
      pt: projectCubePt(c.vec),
    }))
    .filter((c) => c.pt.z > -0.6)
    .sort((a, b) => a.pt.z - b.pt.z);

  return { size: S, center, radius, faces, corners };
}

function pointInPolygon2D(px: number, py: number, pts: { x: number; y: number }[]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i].x;
    const yi = pts[i].y;
    const xj = pts[j].x;
    const yj = pts[j].y;
    const intersect =
      yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-6) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function hitTestPropViewCube(
  px: number,
  py: number,
  geom: PropViewCubeGeometry
): PropViewCubeHit | null {
  // Check front-most 3/4 corner hotspots first
  for (let i = geom.corners.length - 1; i >= 0; i--) {
    const c = geom.corners[i];
    if (Math.hypot(px - c.pt.x, py - c.pt.y) <= 7.5) {
      return { id: c.id, label: c.label, kind: 'corner' };
    }
  }

  // Then check visible cube faces front-most first
  for (let i = geom.faces.length - 1; i >= 0; i--) {
    const f = geom.faces[i];
    if (pointInPolygon2D(px, py, f.pts)) {
      return { id: f.id, label: f.fullName, kind: 'face' };
    }
  }

  return null;
}

export function renderPropViewCubeToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  yawDeg: number,
  pitchDeg: number,
  rollDeg: number,
  hoveredTargetId?: PropViewCubeTargetId | null,
  isDragging?: boolean
): void {
  const S = Math.min(width, height);
  const geom = computePropViewCubeGeometry(S, yawDeg, pitchDeg, rollDeg);

  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // Subtle navigation ring backdrop (Maya / Blender View Cube cue)
  ctx.beginPath();
  ctx.arc(geom.center, geom.center, S * 0.44, 0, Math.PI * 2);
  ctx.fillStyle = isDragging ? 'rgba(15, 23, 42, 0.78)' : 'rgba(9, 13, 22, 0.62)';
  ctx.fill();
  ctx.strokeStyle = isDragging
    ? 'rgba(56, 189, 248, 0.68)'
    : hoveredTargetId
    ? 'rgba(56, 189, 248, 0.45)'
    : 'rgba(148, 163, 184, 0.24)';
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // Draw visible cube faces sorted back-to-front
  for (const face of geom.faces) {
    const isHovered = hoveredTargetId === face.id;
    const lum = Math.round(38 + face.baseShade * 28 + face.normalZ * 18);
    ctx.beginPath();
    ctx.moveTo(face.pts[0].x, face.pts[0].y);
    for (let i = 1; i < face.pts.length; i++) {
      ctx.lineTo(face.pts[i].x, face.pts[i].y);
    }
    ctx.closePath();

    ctx.fillStyle = isHovered
      ? 'rgba(56, 189, 248, 0.42)'
      : `rgb(${Math.max(22, lum - 6)}, ${Math.max(30, lum + 4)}, ${Math.min(125, lum + 24)})`;
    ctx.fill();
    ctx.strokeStyle = isHovered ? '#bae6fd' : 'rgba(148, 163, 184, 0.55)';
    ctx.lineWidth = isHovered ? 1.5 : 1;
    ctx.stroke();

    // 3D perspective-aligned face label
    const uLen = Math.hypot(face.uVec2D.x, face.uVec2D.y);
    const vLen = Math.hypot(face.vVec2D.x, face.vVec2D.y);
    if (face.normalZ > 0.18 && uLen > 4 && vLen > 4) {
      ctx.save();
      const baseScale = Math.max(0.45, Math.min(1.1, geom.radius / 20));
      ctx.transform(
        face.uVec2D.x / Math.max(12, geom.radius * 0.9),
        face.uVec2D.y / Math.max(12, geom.radius * 0.9),
        face.vVec2D.x / Math.max(12, geom.radius * 0.9),
        face.vVec2D.y / Math.max(12, geom.radius * 0.9),
        face.center.x,
        face.center.y
      );
      ctx.font = `700 ${Math.round(9 * baseScale)}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isHovered ? '#ffffff' : 'rgba(226, 232, 240, 0.92)';
      ctx.fillText(face.shortLabel, 0, 0);
      ctx.restore();
    }
  }

  // Draw clickable 3/4 corner handles (3/4 Izq, 3/4 Der, 3/4 Tras. Izq, 3/4 Tras. Der)
  for (const corner of geom.corners) {
    const isHovered = hoveredTargetId === corner.id;
    const r = isHovered ? 4.2 : 2.8;
    ctx.save();
    ctx.beginPath();
    ctx.arc(corner.pt.x, corner.pt.y, r, 0, Math.PI * 2);
    ctx.fillStyle = isHovered ? '#fde047' : 'rgba(251, 191, 36, 0.85)';
    ctx.fill();
    ctx.strokeStyle = isHovered ? '#ffffff' : '#090d16';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Live PicoCAD / Crocotile 3D / Blender-style 2.5D viewport renderer.
 * Draws a 3D perspective floor plane, stationary voxel geometry with camera orbit
 * (pixel-perfect Z-buffered or smooth anti-aliased preview), shading cues, and XYZ triad.
 */
export function renderPropVoxel25DToCanvas(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number,
  model: PropVoxelModel,
  yawDeg: number,
  pitchDeg: number,
  rollDeg: number,
  scaleX: number = 1,
  scaleY: number = 1,
  scaleZ: number = 1,
  perspectiveStrength: number = 0.25,
  pixelOutSize: number = 48,
  options?: Prop25DRenderOptions
): void {
  const W = Math.max(32, canvasW);
  const H = Math.max(32, canvasH);
  const pixelPerfect = options?.pixelPerfect !== false;
  const visualSmoothing = Boolean(options?.visualSmoothing);
  const shadingMode: PropShadingMode = options?.shadingMode ?? 'flat';
  const showFloorGrid = options?.showFloorGrid !== false;

  ctx.save();
  ctx.clearRect(0, 0, W, H);

  // Subtle viewport gradient backdrop
  const bg = ctx.createRadialGradient(W * 0.5, H * 0.45, 10, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
  bg.addColorStop(0, '#131b2e');
  bg.addColorStop(1, '#080c15');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const camYaw = (yawDeg * Math.PI) / 180;
  const camPitch = (pitchDeg * Math.PI) / 180;
  const camRoll = (rollDeg * Math.PI) / 180;
  const sx = Math.max(0.4, Math.min(1.8, scaleX));
  const sy = Math.max(0.4, Math.min(1.8, scaleY));
  const sz = Math.max(0.4, Math.min(1.8, scaleZ));
  const { sx: dimX, sy: dimY, sz: dimZ } = getPropVoxelDims(model);
  const span = Math.max(dimX * sx, dimY * sy, dimZ * sz, 1);
  const zoomMul = Math.max(0.55, Math.min(1.8, options?.zoom ?? 1));
  const voxelUnit = (Math.min(W, H) * 0.72 * zoomMul) / span;
  const cxScreen = W * 0.5;
  const cyScreen = H * 0.5;
  const pStr = Math.max(0, Math.min(0.95, perspectiveStrength));
  const camDist = 28 - pStr * 11;

  const projectVec3 = (v: Vec3) => {
    const r = rotatePoint3D(v, camYaw, camPitch, camRoll);
    const denom = pStr > 0.005 ? Math.max(4, camDist - r.z * pStr) : camDist;
    const pFactor = camDist / denom;
    return {
      x: cxScreen + r.x * voxelUnit * pFactor,
      y: cyScreen + r.y * voxelUnit * pFactor,
      z: r.z,
    };
  };

  // 1. 3D Floor Reference Grid (Blender / Crocotile ground plane cue)
  if (showFloorGrid) {
    const floorY = dimY * 0.5 * sy + 0.15;
    const gridRadius = Math.max(5, Math.ceil(span * 0.65));
    const step = gridRadius > 8 ? 2 : 1;
    ctx.save();
    ctx.lineWidth = 1;
    for (let i = -gridRadius; i <= gridRadius; i += step) {
      const pA = projectVec3({ x: i, y: floorY, z: -gridRadius });
      const pB = projectVec3({ x: i, y: floorY, z: gridRadius });
      ctx.strokeStyle = i === 0 ? 'rgba(56, 189, 248, 0.36)' : 'rgba(148, 163, 184, 0.11)';
      ctx.beginPath();
      ctx.moveTo(pA.x, pA.y);
      ctx.lineTo(pB.x, pB.y);
      ctx.stroke();

      const pC = projectVec3({ x: -gridRadius, y: floorY, z: i });
      const pD = projectVec3({ x: gridRadius, y: floorY, z: i });
      ctx.strokeStyle = i === 0 ? 'rgba(251, 113, 133, 0.36)' : 'rgba(148, 163, 184, 0.11)';
      ctx.beginPath();
      ctx.moveTo(pC.x, pC.y);
      ctx.lineTo(pD.x, pD.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 2. Render 2.5D Prop Body using clean voxel-space DDA raycasting (stationary object; camera orbits)
  const rasterSize = !pixelPerfect && visualSmoothing
    ? Math.min(96, Math.max(48, pixelOutSize * 2))
    : pixelOutSize;
  const grid = renderPropVoxel25DToGrid(
    model,
    yawDeg,
    pitchDeg,
    rollDeg,
    scaleX,
    scaleY,
    scaleZ,
    perspectiveStrength,
    rasterSize,
    rasterSize,
    options
  );
  const gh = grid.length;
  const gw = grid[0]?.length || 1;
  const off = document.createElement('canvas');
  off.width = gw;
  off.height = gh;
  const octx = off.getContext('2d');
  if (octx) {
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const hex = grid[y][x];
        if (!hex) continue;
        octx.fillStyle = hex;
        octx.fillRect(x, y, 1, 1);
      }
    }
    const scale = Math.min(W / gw, H / gh);
    const drawW = gw * scale;
    const drawH = gh * scale;
    const dx = (W - drawW) * 0.5;
    const dy = (H - drawH) * 0.5;
    ctx.save();
    ctx.imageSmoothingEnabled = !pixelPerfect && visualSmoothing;
    if (ctx.imageSmoothingEnabled) ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(off, dx, dy, drawW, drawH);
    ctx.restore();
  }

  // 3. Blender-style XYZ Orientation Triad Gizmo (bottom-left)
  const gizmoCx = 22;
  const gizmoCy = H - 20;
  const gizmoLen = 13;
  const axes: { vec: Vec3; color: string; label: string }[] = [
    { vec: { x: 1, y: 0, z: 0 }, color: '#fb7185', label: 'X' },
    { vec: { x: 0, y: -1, z: 0 }, color: '#34d399', label: 'Y' },
    { vec: { x: 0, y: 0, z: 1 }, color: '#38bdf8', label: 'Z' },
  ];
  const rotatedAxes = axes
    .map((a) => ({ ...a, r: rotatePoint3D(a.vec, camYaw, camPitch, camRoll) }))
    .sort((a, b) => a.r.z - b.r.z);

  ctx.save();
  ctx.font = 'bold 8px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const ax of rotatedAxes) {
    const ex = gizmoCx + ax.r.x * gizmoLen;
    const ey = gizmoCy + ax.r.y * gizmoLen;
    ctx.strokeStyle = ax.color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(gizmoCx, gizmoCy);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.fillStyle = ax.color;
    ctx.fillText(ax.label, gizmoCx + ax.r.x * (gizmoLen + 6), gizmoCy + ax.r.y * (gizmoLen + 6));
  }
  ctx.restore();

  // 4. Directional Light Indicator (bottom-right when directional shading is active, keeping top-right clear for View Cube)
  if (shadingMode === 'directional') {
    const ld = computePropFaceLightDir(options?.lightYawDeg ?? -35, options?.lightPitchDeg ?? 42);
    const lCx = W - 20;
    const lCy = H - 20;
    ctx.save();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.38)';
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(lCx, lCy, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const sunX = lCx + ld.x * 6.5;
    const sunY = lCy + ld.y * 6.5;
    ctx.strokeStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(lCx, lCy);
    ctx.lineTo(sunX, sunY);
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

export function renderPerspectiveGuideGrid(
  width: number,
  height: number,
  horizonRatio: number,
  vanishingXRatio: number,
  rays: number,
  groundStepY: number,
  color: string = '#38bdf8'
): (string | null)[][] {
  const w = Math.max(8, Math.round(width));
  const h = Math.max(8, Math.round(height));
  const grid = createEmptyGrid(w, h);
  const hy = Math.max(1, Math.min(h - 2, Math.round(h * horizonRatio)));
  const vx = Math.max(1, Math.min(w - 2, Math.round(w * vanishingXRatio)));

  const drawSeg = (x0: number, y0: number, x1: number, y1: number, col: string) => {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= steps; i++) {
      const px = Math.round(x0 + ((x1 - x0) * i) / steps);
      const py = Math.round(y0 + ((y1 - y0) * i) / steps);
      if (px >= 0 && px < w && py >= 0 && py < h) {
        grid[py][px] = col;
      }
    }
  };

  for (let x = 0; x < w; x++) {
    grid[hy][x] = '#f59e0b';
  }
  const count = Math.max(4, rays);
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const bx = Math.round(t * (w - 1));
    drawSeg(vx, hy, bx, h - 1, color);
    drawSeg(vx, hy, bx, 0, color);
  }
  const step = Math.max(2, groundStepY);
  for (let y = hy + step; y < h; y += step) {
    for (let x = 0; x < w; x++) {
      if (x % 2 === 0 && !grid[y][x]) grid[y][x] = color;
    }
  }
  return grid;
}

