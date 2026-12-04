import {
  ModularBlockKind,
  ModularPlacedBlock,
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
  accent: string;
  description: string;
}

export const PARALLAX_DEPTH_PLANES: ParallaxPlanePreset[] = [
  {
    id: 'muy_lejano',
    label: 'Muy lejano',
    speed: 0.12,
    accent: '#38bdf8',
    description: 'Cielo, nubes altas, montañas distantes y luna/sol.',
  },
  {
    id: 'lejano',
    label: 'Lejano',
    speed: 0.3,
    accent: '#818cf8',
    description: 'Siluetas de edificios, colinas secundarias o templos.',
  },
  {
    id: 'medio',
    label: 'Medio',
    speed: 0.62,
    accent: '#10b981',
    description: 'Arquitectura secundaria, árboles, farolas y vallas.',
  },
  {
    id: 'cercano',
    label: 'Cercano',
    speed: 1.0,
    accent: '#f59e0b',
    description: 'Plano jugable principal: suelo, muros y objetos activos.',
  },
  {
    id: 'primer_plano',
    label: 'Primer plano',
    speed: 1.32,
    accent: '#f43f5e',
    description: 'Elementos frontales desenfocados/silueta que cruzan cámara.',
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
  { id: 'door', label: 'Puerta frontal', summary: 'Marco profundo con hoja panelada y picaporte.' },
  { id: 'bench', label: 'Banco frontal', summary: 'Asiento de madera con patas laterales y respaldo.' },
  { id: 'window', label: 'Ventana frontal', summary: 'Marco rebajado, alféizar saliente y cristales.' },
  { id: 'crate', label: 'Caja frontal', summary: 'Cajón cúbico reforzado con travesaño diagonal.' },
  { id: 'column', label: 'Columna frontal', summary: 'Basa, fuste estriado y capitel volumétrico.' },
  { id: 'canvas_sprite', label: 'Desde Lienzo', summary: 'Convierte tu dibujo plano del lienzo en volumen 2.5D.' },
];

export const STAGE_PROP_PRESETS: {
  id: StagePropPresetId;
  label: string;
  summary: string;
}[] = [
  { id: 'tree', label: 'Árbol', summary: 'Tronco central + copa escalonada en volumen.' },
  { id: 'rock', label: 'Roca', summary: 'Bloque poligonal irregular con facetas.' },
  { id: 'vehicle', label: 'Vehículo', summary: 'Chasis urbano, cabina acristalada y ruedas.' },
  { id: 'lamp', label: 'Farola', summary: 'Poste vertical, brazo y linterna superior.' },
  { id: 'table', label: 'Mesa', summary: 'Tablero amplio y cuatro patas con profundidad.' },
  { id: 'barrel', label: 'Barril', summary: 'Cuerpo cilíndrico facetado con aros metálicos.' },
  { id: 'door', label: 'Puerta', summary: 'Puerta sólida lista para escenarios modulares.' },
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
    case 'door':
      return {
        id: 'obj-door',
        name: 'Puerta Frontal',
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
        name: 'Banco Frontal',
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
        name: 'Ventana Frontal',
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
        name: 'Columna Frontal',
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
        name: 'Caja Frontal',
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
  // Yaw (Y axis)
  const cy = Math.cos(yawRad);
  const sy = Math.sin(yawRad);
  const x1 = p.x * cy + p.z * sy;
  const z1 = -p.x * sy + p.z * cy;
  const y1 = p.y;

  // Pitch (X axis)
  const cp = Math.cos(pitchRad);
  const sp = Math.sin(pitchRad);
  const y2 = y1 * cp - z1 * sp;
  const z2 = y1 * sp + z1 * cp;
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
  outH: number = 48
): (string | null)[][] {
  const w = Math.max(16, Math.min(160, Math.round(outW)));
  const h = Math.max(16, Math.min(160, Math.round(outH)));
  const grid = createEmptyGrid(w, h);

  const yaw = (yawDeg * Math.PI) / 180;
  const pitch = (pitchDeg * Math.PI) / 180;
  const roll = (rollDeg * Math.PI) / 180;
  const scalePx = Math.min(w, h) * 0.66;
  const cxScreen = w * 0.5;
  const cyScreen = h * 0.52;
  const camDist = 3.6 - Math.max(0, Math.min(0.95, perspectiveStrength)) * 1.4;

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
    const hw = part.w * 0.5;
    const hh = part.h * 0.5;
    const hd = part.d * 0.5 * Math.max(0.2, Math.min(2.2, depthScale));

    // 8 corners in model space (Y+ is down, Z+ faces camera)
    const corners: Vec3[] = [
      { x: part.cx - hw, y: part.cy - hh, z: part.cz + hd }, // 0: FTL
      { x: part.cx + hw, y: part.cy - hh, z: part.cz + hd }, // 1: FTR
      { x: part.cx + hw, y: part.cy + hh, z: part.cz + hd }, // 2: FBR
      { x: part.cx - hw, y: part.cy + hh, z: part.cz + hd }, // 3: FBL
      { x: part.cx - hw, y: part.cy - hh, z: part.cz - hd }, // 4: BTL
      { x: part.cx + hw, y: part.cy - hh, z: part.cz - hd }, // 5: BTR
      { x: part.cx + hw, y: part.cy + hh, z: part.cz - hd }, // 6: BBR
      { x: part.cx - hw, y: part.cy + hh, z: part.cz - hd }, // 7: BBL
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
  perspectiveStrength: number = 0.28
): StageGeneratedViewSnapshot[] {
  const specs = [
    { id: 'front', label: 'Vista frontal', yawDeg: 0 },
    { id: '3q_left', label: 'Vista 3/4 izquierda', yawDeg: -34 },
    { id: '3q_right', label: 'Vista 3/4 derecha', yawDeg: 34 },
    { id: 'side', label: 'Vista lateral', yawDeg: 86 },
    { id: 'back', label: 'Vista posterior', yawDeg: 180 },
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
      size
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
  perspectiveStrength: number = 0.28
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
      size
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

  // Seed with clean starter items so Library is immediately useful
  const seedCrate = renderStage25DViewToGrid(buildStageObject25DModel('crate'), 28, 12, 0, 1, 0.25, 32, 32);
  const seedTree = renderStage25DViewToGrid(buildStageProp25DModel('tree'), 24, 10, 0, 1, 0.25, 32, 32);
  const seedBench = renderStage25DViewToGrid(buildStageObject25DModel('bench'), -28, 12, 0, 1, 0.25, 32, 32);
  return [
    {
      id: 'lib-seed-crate',
      name: 'Caja 3/4',
      category: 'objetos',
      width: 32,
      height: 32,
      grid: seedCrate,
      dataUrl: gridToPreviewDataUrl(seedCrate, 128),
      createdAt: new Date().toISOString(),
      tags: ['2.5D', 'madera'],
    },
    {
      id: 'lib-seed-bench',
      name: 'Banco Urbano 3/4',
      category: 'componentes',
      width: 32,
      height: 32,
      grid: seedBench,
      dataUrl: gridToPreviewDataUrl(seedBench, 128),
      createdAt: new Date().toISOString(),
      tags: ['urbano', 'asiento'],
    },
    {
      id: 'lib-seed-tree',
      name: 'Árbol Estilizado',
      category: 'props',
      width: 32,
      height: 32,
      grid: seedTree,
      dataUrl: gridToPreviewDataUrl(seedTree, 128),
      createdAt: new Date().toISOString(),
      tags: ['vegetación', 'prop'],
    },
  ];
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
