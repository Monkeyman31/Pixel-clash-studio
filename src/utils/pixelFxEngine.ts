import { GIFEncoder, applyPalette, quantize } from 'gifenc';
import {
  clearFrame,
  composite,
  createFrame,
  createFx,
  fit,
  toHex,
  type PixelFxModule,
} from 'pixelfx';
import { effects as PIXELFX_EFFECTS } from 'pixelfx/fx/index';
import {
  AssetLibraryItem,
  EditableFxRecipe,
  FxEffectType,
  FxLayerOutputMode,
  FxPalettePolicyConfig,
  LayerBlendMode,
  PixelFxEngineMode,
  PixelFxRecipeOptions,
  PixelFxUnifiedCategory,
} from '../types';

export interface PixelFxLayerComponent {
  name: string;
  blendMode: LayerBlendMode;
  opacity?: number;
  colorTag?: string;
  pixels: (string | null)[][];
}
import {
  applyPaletteConservationToGrid,
  createDefaultPalettePolicy,
  extractSequencePalette,
  normalizeHex,
  resolveEffectiveFxPalette,
  StudioPaletteContext,
} from './fxPaletteEngine';
import {
  DEFAULT_FX_GENERATOR_CONFIG,
  synthesizeFxFrames,
} from './fxGeneratorEngine';
import {
  cloneFxGrid,
  createBlankFxGrid,
  resizeFxGridNearest,
  splitGridIntoFxComponents,
} from './fxLabSuiteEngine';
import {
  fitSequenceToContent,
  measureSequenceBounds,
  resizePixelGridCentered,
} from './smartCanvasEngine';

// =========================================================
// 1. UNIFIED 16 CATEGORIES FOR PIXELCLASH + PIXELFX
// =========================================================
export interface PixelFxCategoryMeta {
  id: PixelFxUnifiedCategory;
  label: string;
  fallbackEffectType: FxEffectType;
  accent: string;
}

export const PIXELFX_UNIFIED_CATEGORIES: PixelFxCategoryMeta[] = [
  { id: 'explosiones', label: 'Explosiones', fallbackEffectType: 'explosion', accent: '#f97316' },
  { id: 'impactos', label: 'Impactos', fallbackEffectType: 'impact', accent: '#f43f5e' },
  { id: 'fuego', label: 'Fuego', fallbackEffectType: 'fire', accent: '#fb923c' },
  { id: 'hielo', label: 'Hielo', fallbackEffectType: 'ice', accent: '#38bdf8' },
  { id: 'electricidad', label: 'Electricidad', fallbackEffectType: 'electricity', accent: '#facc15' },
  { id: 'plasma', label: 'Plasma', fallbackEffectType: 'plasma', accent: '#e879f9' },
  { id: 'energia', label: 'Energía', fallbackEffectType: 'energy', accent: '#22d3ee' },
  { id: 'chakra', label: 'Chakra', fallbackEffectType: 'chakra', accent: '#60a5fa' },
  { id: 'auras', label: 'Auras', fallbackEffectType: 'aura', accent: '#a855f7' },
  { id: 'humo', label: 'Humo', fallbackEffectType: 'smoke', accent: '#94a3b8' },
  { id: 'agua', label: 'Agua', fallbackEffectType: 'water', accent: '#0ea5e9' },
  { id: 'viento', label: 'Viento', fallbackEffectType: 'wind', accent: '#5eead4' },
  { id: 'naturaleza', label: 'Naturaleza', fallbackEffectType: 'earth', accent: '#4ade80' },
  { id: 'magia', label: 'Magia', fallbackEffectType: 'magic', accent: '#c084fc' },
  { id: 'proyectiles', label: 'Proyectiles', fallbackEffectType: 'energy', accent: '#fb7185' },
  { id: 'personalizados', label: 'Personalizados', fallbackEffectType: 'custom', accent: '#cbd5e1' },
];

export interface PixelFxCatalogEntry {
  id: string; // e.g. "explosions/big-explosion"
  name: string;
  desc: string;
  upstreamCategory: string;
  unifiedCategory: PixelFxUnifiedCategory;
  tags: string[];
  width: number;
  height: number;
  origin: [number, number];
  duration: number;
  fps: number;
  frameCount: number;
  loop: boolean;
  defaultPalette: string[];
  defaultSeed: number;
  hasBackLayer: boolean;
  hasActorMask: boolean;
}

function normalizePaletteHexList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return ['#ffffff', '#38bdf8', '#1d4ed8', '#0f172a'];
  const out: string[] = [];
  for (const c of raw) {
    if (typeof c === 'string') {
      const n = normalizeHex(c);
      if (n) out.push(n);
    } else if (typeof c === 'number') {
      try {
        const hx = normalizeHex(toHex(c));
        if (hx) out.push(hx);
      } catch {
        // ignore invalid number
      }
    }
  }
  return out.length > 0 ? out : ['#ffffff', '#38bdf8', '#1d4ed8', '#0f172a'];
}

function mapToUnifiedCategory(
  id: string,
  upstreamCat: string,
  tags: string[]
): PixelFxUnifiedCategory {
  const joined = `${id} ${upstreamCat} ${tags.join(' ')}`.toLowerCase();

  if (joined.includes('plasma')) return 'plasma';
  if (joined.includes('smoke') || joined.includes('fog') || joined.includes('ash') || joined.includes('cloud')) {
    if (upstreamCat === 'explosions' && !id.includes('smoke-bomb')) return 'explosiones';
    if (upstreamCat !== 'weather' || id.includes('fog') || id.includes('clouds')) return 'humo';
  }
  if (id.includes('chakra') || upstreamCat === 'holy') return 'chakra';
  if (
    upstreamCat === 'status' ||
    id.includes('force-field') ||
    id.includes('haste') ||
    id.includes('rage') ||
    id.includes('halo') ||
    tags.includes('aura')
  ) {
    return 'auras';
  }
  if (
    id.includes('tornado') ||
    id.includes('wind') ||
    id.includes('storm') ||
    upstreamCat === 'weather'
  ) {
    if (id.includes('blizzard') || id.includes('snow')) return 'hielo';
    if (id.includes('rain')) return 'agua';
    return 'viento';
  }

  switch (upstreamCat) {
    case 'explosions':
      return 'explosiones';
    case 'impacts':
    case 'melee':
      return 'impactos';
    case 'fire':
      return 'fuego';
    case 'ice':
      return 'hielo';
    case 'lightning':
      return 'electricidad';
    case 'water':
      return 'agua';
    case 'nature':
      return 'naturaleza';
    case 'arcane':
    case 'shadow':
    case 'spawn':
      return 'magia';
    case 'projectiles':
    case 'moves':
      return 'proyectiles';
    case 'scifi':
      return id.includes('plasma') ? 'plasma' : 'energia';
    case 'ui':
    case 'pickups':
    case 'transitions':
    case 'critters':
    default:
      return 'personalizados';
  }
}

export const PIXELFX_CATALOG: PixelFxCatalogEntry[] = Object.entries(PIXELFX_EFFECTS)
  .map(([id, mod]) => {
    const meta = mod?.meta || ({} as any);
    const upstreamCategory = id.split('/')[0] || 'custom';
    const tags: string[] = Array.isArray(meta.tags) ? meta.tags.map(String) : [upstreamCategory];
    const fps = Math.max(8, Math.min(60, Number(meta.fps) || 24));
    const duration = Math.max(0.2, Number(meta.duration) || 1);
    const estFrames = Math.max(4, Math.min(24, Math.round(duration * Math.min(fps, 18))));
    const w = Math.max(16, Number(meta.size?.[0]) || 96);
    const h = Math.max(16, Number(meta.size?.[1]) || 96);
    const ox = Number.isFinite(meta.origin?.[0]) ? Number(meta.origin[0]) : Math.round(w / 2);
    const oy = Number.isFinite(meta.origin?.[1]) ? Number(meta.origin[1]) : Math.round(h / 2);

    return {
      id,
      name: String(meta.name || id.split('/')[1] || id),
      desc: String(meta.desc || ''),
      upstreamCategory,
      unifiedCategory: mapToUnifiedCategory(id, upstreamCategory, tags),
      tags,
      width: w,
      height: h,
      origin: [ox, oy] as [number, number],
      duration,
      fps,
      frameCount: estFrames,
      loop: Boolean(meta.loop),
      defaultPalette: normalizePaletteHexList(meta.options?.palette),
      defaultSeed: Number.isFinite(meta.options?.seed) ? Number(meta.options?.seed) : 1,
      hasBackLayer: Boolean(mod?.drawBack),
      hasActorMask: Boolean(meta.actor),
    };
  })
  .sort((a, b) => a.name.localeCompare(b.name));

export function getPixelFxCatalogEntry(id: string): PixelFxCatalogEntry | null {
  return PIXELFX_CATALOG.find((e) => e.id === id) || null;
}

export function getPixelFxEffectsCount(): number {
  return PIXELFX_CATALOG.length;
}

// =========================================================
// 2. RGBA -> PIXELCLASH GRID CONVERSION
// =========================================================
function rgbToHexQuick(r: number, g: number, b: number): string {
  const hr = r.toString(16).padStart(2, '0');
  const hg = g.toString(16).padStart(2, '0');
  const hb = b.toString(16).padStart(2, '0');
  return `#${hr}${hg}${hb}`;
}

function rgbaBytesToGrid(
  rgba: Uint8ClampedArray,
  w: number,
  h: number,
  alphaCutoff: number = 16
): (string | null)[][] {
  const grid: (string | null)[][] = Array.from({ length: h }, () =>
    Array<string | null>(w).fill(null)
  );
  for (let y = 0; y < h; y++) {
    const row = grid[y];
    const rowOff = y * w;
    for (let x = 0; x < w; x++) {
      const idx = (rowOff + x) * 4;
      const a = rgba[idx + 3];
      if (a >= alphaCutoff) {
        row[x] = rgbToHexQuick(rgba[idx], rgba[idx + 1], rgba[idx + 2]);
      }
    }
  }
  return grid;
}

function lightBufferToGrid(
  lightBuf: Uint32Array,
  w: number,
  h: number,
  minBrightness: number = 28
): (string | null)[][] {
  const grid: (string | null)[][] = Array.from({ length: h }, () =>
    Array<string | null>(w).fill(null)
  );
  for (let y = 0; y < h; y++) {
    const row = grid[y];
    const rowOff = y * w;
    for (let x = 0; x < w; x++) {
      const c = lightBuf[rowOff + x] & 0xffffff;
      if (!c) continue;
      const r = c & 255;
      const g = (c >>> 8) & 255;
      const b = (c >>> 16) & 255;
      if (Math.max(r, g, b) >= minBrightness) {
        row[x] = rgbToHexQuick(r, g, b);
      }
    }
  }
  return grid;
}

function colorBufferToGrid(colorBuf: Uint32Array, w: number, h: number): (string | null)[][] {
  const grid: (string | null)[][] = Array.from({ length: h }, () =>
    Array<string | null>(w).fill(null)
  );
  for (let y = 0; y < h; y++) {
    const row = grid[y];
    const rowOff = y * w;
    for (let x = 0; x < w; x++) {
      const c = colorBuf[rowOff + x];
      const a = c >>> 24;
      if (a >= 16) {
        row[x] = rgbToHexQuick(c & 255, (c >>> 8) & 255, (c >>> 16) & 255);
      }
    }
  }
  return grid;
}

function isGridEmpty(grid: (string | null)[][]): boolean {
  for (let y = 0; y < grid.length; y++) {
    const row = grid[y];
    for (let x = 0; x < row.length; x++) {
      if (row[x]) return false;
    }
  }
  return true;
}

// =========================================================
// 3. BAKING PIXELFX + AUTOMATIC INTERNAL FALLBACK ENGINE
// =========================================================
export interface PixelFxBakeOptions {
  effectId: string;
  frameCount?: number;
  targetWidth?: number;
  targetHeight?: number;
  scalePct?: number;
  seed?: number;
  palette?: string[];
  lightStrength?: number;
  flip?: boolean;
  angleDeg?: number;
  speedMultiplier?: number;
  autoExpandCanvas?: boolean;
  engineMode?: PixelFxEngineMode;
  palettePolicy?: FxPalettePolicyConfig;
  studioPalettes?: StudioPaletteContext;
  fallbackActivePalette?: string[];
}

export interface PixelFxBakeResult {
  frames: (string | null)[][][];
  componentsByFrame: PixelFxLayerComponent[][];
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  palette: string[];
  engineUsed: 'pixelfx' | 'fallback';
  fallbackReason?: string;
}

function buildFallbackBakeResult(
  entry: PixelFxCatalogEntry | null,
  opts: PixelFxBakeOptions,
  reason: string
): PixelFxBakeResult {
  const w = Math.max(16, Math.min(256, Math.round(opts.targetWidth || 64)));
  const h = Math.max(16, Math.min(256, Math.round(opts.targetHeight || 64)));
  const count = Math.max(1, Math.min(24, Math.round(opts.frameCount || entry?.frameCount || 8)));
  const catMeta =
    PIXELFX_UNIFIED_CATEGORIES.find((c) => c.id === entry?.unifiedCategory) ||
    PIXELFX_UNIFIED_CATEGORIES[0];

  const pal =
    opts.palette && opts.palette.length >= 3
      ? opts.palette
      : entry?.defaultPalette && entry.defaultPalette.length >= 3
      ? entry.defaultPalette
      : ['#ffffff', '#fde047', '#f97316', '#334155'];

  const synth = synthesizeFxFrames(
    {
      ...DEFAULT_FX_GENERATOR_CONFIG,
      effectType: catMeta.fallbackEffectType,
      frameCount: count,
      animated: count > 1,
      useCustomColors: true,
      customPrimaryColor: pal[Math.min(1, pal.length - 1)] || '#fde047',
      customSecondaryColor: pal[0] || '#ffffff',
      seed: opts.seed ?? entry?.defaultSeed ?? 1337,
    },
    w,
    h
  );

  let frames = synth.frames.map((f) => f.merged);
  const resolved = resolveEffectiveFxPalette({
    policy: opts.palettePolicy,
    sourceGrid: frames[Math.floor(frames.length / 2)] || frames[0],
    materialPalette: pal,
    studioPalettes: opts.studioPalettes,
    fallbackActivePalette: opts.fallbackActivePalette,
  });
  if (resolved.active) {
    frames = frames.map((g) => applyPaletteConservationToGrid(g, resolved.palette, resolved.effectiveMode));
  }

  return {
    frames,
    componentsByFrame: synth.frames.map((f) => [
      { name: 'Humo', blendMode: 'normal', colorTag: '#64748b', pixels: f.smoke },
      { name: 'Base', blendMode: 'normal', colorTag: pal[1] || '#f97316', pixels: f.base },
      { name: 'Brillo', blendMode: 'screen', colorTag: pal[0] || '#38bdf8', pixels: f.glow },
      { name: 'Chispas', blendMode: 'screen', colorTag: '#fde047', pixels: f.sparks },
    ]),
    width: w,
    height: h,
    fps: entry?.fps || 12,
    durationSec: entry?.duration || count / 12,
    palette: extractSequencePalette(frames, 24),
    engineUsed: 'fallback',
    fallbackReason: reason,
  };
}

export function bakePixelFxEffectToFrames(opts: PixelFxBakeOptions): PixelFxBakeResult {
  const entry = getPixelFxCatalogEntry(opts.effectId);
  const mod: PixelFxModule | undefined = PIXELFX_EFFECTS[opts.effectId];

  if (opts.engineMode === 'fallback') {
    return buildFallbackBakeResult(entry, opts, 'Modo Fallback seleccionado manualmente.');
  }
  if (!mod || !entry) {
    return buildFallbackBakeResult(entry, opts, `Módulo PixelFX "${opts.effectId}" no encontrado.`);
  }

  try {
    const [natW, natH] = entry.width && entry.height ? [entry.width, entry.height] : [96, 96];
    const [origX, origY] = entry.origin;
    const count = Math.max(1, Math.min(24, Math.round(opts.frameCount || entry.frameCount || 8)));
    const padMargin = opts.autoExpandCanvas ? 20 : 8;
    const workW = natW + padMargin * 2;
    const workH = natH + padMargin * 2;

    const frame = createFrame(workW, workH, -padMargin, -padMargin);
    const rgbaBuf = new Uint8ClampedArray(workW * workH * 4);

    const activePalette =
      opts.palette && opts.palette.length >= 2
        ? opts.palette
        : entry.defaultPalette;

    const fxOptions: Record<string, any> = {
      x: origX,
      y: origY,
      seed: opts.seed ?? entry.defaultSeed ?? 1,
      light: opts.lightStrength ?? 1,
      flip: Boolean(opts.flip),
      angle: ((opts.angleDeg ?? 0) * Math.PI) / 180,
    };
    if (activePalette && activePalette.length > 0) {
      fxOptions.palette = activePalette;
    }

    const inst = createFx(mod, fxOptions);
    const totalDur = Math.max(0.15, entry.duration / Math.max(0.25, opts.speedMultiplier ?? 1));
    // Sample steps slightly inside (0.04..0.96) for one-shots so first & last frames stay visually rich
    const stepTimes: number[] = [];
    for (let i = 0; i < count; i++) {
      if (count === 1) {
        stepTimes.push(totalDur * 0.38);
      } else if (entry.loop) {
        stepTimes.push((i / count) * totalDur);
      } else {
        const u = 0.04 + (i / (count - 1)) * 0.9;
        stepTimes.push(u * totalDur);
      }
    }

    const rawMerged: (string | null)[][][] = [];
    const rawBack: (string | null)[][][] = [];
    const rawFront: (string | null)[][][] = [];
    const rawGlow: (string | null)[][][] = [];

    let curT = 0;
    for (let i = 0; i < stepTimes.length; i++) {
      const targetT = stepTimes[i];
      const dt = Math.max(0, targetT - curT);
      if (dt > 0) {
        inst.update(dt);
        curT = targetT;
      }

      // 1. Combined render (merged + light buffer)
      clearFrame(frame);
      inst.draw(frame);
      composite(frame, rgbaBuf, null, opts.lightStrength ?? 1);
      const merged = rgbaBytesToGrid(rgbaBuf, workW, workH, 16);
      const glow = lightBufferToGrid(frame.light, workW, workH, 32);

      // 2. Separate back & front color layers
      let backGrid = createBlankFxGrid(workW, workH);
      let frontGrid = createBlankFxGrid(workW, workH);
      if (entry.hasBackLayer) {
        clearFrame(frame);
        inst.draw(frame, 'back');
        backGrid = colorBufferToGrid(frame.color, workW, workH);

        clearFrame(frame);
        inst.draw(frame, 'front');
        frontGrid = colorBufferToGrid(frame.color, workW, workH);
      } else {
        frontGrid = colorBufferToGrid(frame.color, workW, workH);
      }

      rawMerged.push(merged);
      rawBack.push(backGrid);
      rawFront.push(frontGrid);
      rawGlow.push(glow);
    }

    // Tight-crop to actual PixelFX drawing bounds + small breathing room
    const bounds = measureSequenceBounds(rawMerged, 0);
    if (!bounds.hasContent) {
      return buildFallbackBakeResult(entry, opts, 'El efecto no generó píxeles visibles en esta configuración.');
    }

    const cropPad = 4;
    const fittedSeq = fitSequenceToContent(rawMerged, cropPad, 16);
    const cropBox = {
      x: Math.max(0, bounds.contentX - cropPad),
      y: Math.max(0, bounds.contentY - cropPad),
      w: fittedSeq.width,
      h: fittedSeq.height,
    };

    const sliceLayer = (layerFrames: (string | null)[][][]): (string | null)[][][] =>
      layerFrames.map((src) => {
        const out = createBlankFxGrid(cropBox.w, cropBox.h);
        const startX = Math.floor((cropBox.w - bounds.contentW) / 2);
        const startY = Math.floor((cropBox.h - bounds.contentH) / 2);
        for (let y = 0; y < bounds.contentH; y++) {
          const sy = bounds.contentY + y;
          const dy = startY + y;
          if (dy < 0 || dy >= cropBox.h || sy < 0 || sy >= src.length) continue;
          for (let x = 0; x < bounds.contentW; x++) {
            const sx = bounds.contentX + x;
            const dx = startX + x;
            if (dx < 0 || dx >= cropBox.w || sx < 0 || sx >= (src[sy]?.length || 0)) continue;
            if (src[sy][sx]) out[dy][dx] = src[sy][sx];
          }
        }
        return out;
      });

    const croppedBack = sliceLayer(rawBack);
    const croppedFront = sliceLayer(rawFront);
    const croppedGlow = sliceLayer(rawGlow);

    // Determine final target canvas resolution
    const scaleFactor = Math.max(0.25, Math.min(2.5, (opts.scalePct ?? 100) / 100));
    const reqW = opts.targetWidth ? Math.max(16, Math.round(opts.targetWidth)) : fittedSeq.width;
    const reqH = opts.targetHeight ? Math.max(16, Math.round(opts.targetHeight)) : fittedSeq.height;

    const scaledNaturalW = Math.max(16, Math.round(fittedSeq.width * scaleFactor));
    const scaledNaturalH = Math.max(16, Math.round(fittedSeq.height * scaleFactor));

    let finalW = reqW;
    let finalH = reqH;

    if (opts.autoExpandCanvas) {
      // Auto-expand canvas so nothing clips, capped reasonably at 384px
      finalW = Math.min(384, Math.max(reqW, scaledNaturalW));
      finalH = Math.min(384, Math.max(reqH, scaledNaturalH));
    }

    const fitLayerGrid = (g: (string | null)[][]): (string | null)[][] => {
      let cur = g;
      if (scaledNaturalW !== fittedSeq.width || scaledNaturalH !== fittedSeq.height) {
        cur = resizeFxGridNearest(cur, scaledNaturalW, scaledNaturalH);
      }
      const cw = cur[0]?.length || 0;
      const ch = cur.length;
      if (cw === finalW && ch === finalH) return cur;
      if (cw > finalW || ch > finalH) {
        return resizeFxGridNearest(cur, finalW, finalH);
      }
      return resizePixelGridCentered(cur, finalW, finalH);
    };

    let finalFrames = fittedSeq.frames.map(fitLayerGrid);
    let finalBack = croppedBack.map(fitLayerGrid);
    let finalFront = croppedFront.map(fitLayerGrid);
    let finalGlow = croppedGlow.map(fitLayerGrid);

    // Apply PixelClash Palette Policy if active (Mantener / Estricta / Adaptar / Personalizada)
    const resolvedPal = resolveEffectiveFxPalette({
      policy: opts.palettePolicy,
      sourceGrid: finalFrames[Math.floor(finalFrames.length / 2)] || finalFrames[0],
      materialPalette: activePalette,
      studioPalettes: opts.studioPalettes,
      fallbackActivePalette: opts.fallbackActivePalette,
    });
    if (resolvedPal.active) {
      finalFrames = finalFrames.map((g) =>
        applyPaletteConservationToGrid(g, resolvedPal.palette, resolvedPal.effectiveMode)
      );
      finalBack = finalBack.map((g) =>
        applyPaletteConservationToGrid(g, resolvedPal.palette, resolvedPal.effectiveMode)
      );
      finalFront = finalFront.map((g) =>
        applyPaletteConservationToGrid(g, resolvedPal.palette, resolvedPal.effectiveMode)
      );
      finalGlow = finalGlow.map((g) =>
        applyPaletteConservationToGrid(g, resolvedPal.palette, resolvedPal.effectiveMode)
      );
    }

    const componentsByFrame: PixelFxLayerComponent[][] = finalFrames.map((merged, idx) => {
      const comps: PixelFxLayerComponent[] = [];
      if (!isGridEmpty(finalBack[idx])) {
        comps.push({
          name: 'Fondo FX',
          blendMode: 'normal',
          colorTag: activePalette[activePalette.length - 1] || '#475569',
          pixels: finalBack[idx],
        });
      }
      if (!isGridEmpty(finalFront[idx])) {
        comps.push({
          name: 'Núcleo FX',
          blendMode: 'normal',
          colorTag: activePalette[Math.min(1, activePalette.length - 1)] || '#f97316',
          pixels: finalFront[idx],
        });
      }
      if (!isGridEmpty(finalGlow[idx])) {
        comps.push({
          name: 'Luminiscencia',
          blendMode: 'screen',
          colorTag: activePalette[0] || '#fde047',
          pixels: finalGlow[idx],
        });
      }
      return comps.length > 0 ? comps : splitGridIntoFxComponents(merged);
    });

    return {
      frames: finalFrames,
      componentsByFrame,
      width: finalW,
      height: finalH,
      fps: Math.min(24, entry.fps),
      durationSec: totalDur,
      palette: extractSequencePalette(finalFrames, 24),
      engineUsed: 'pixelfx',
    };
  } catch (err: any) {
    return buildFallbackBakeResult(
      entry,
      opts,
      err?.message || 'Error ejecutando motor PixelFX; fallback interno activado.'
    );
  }
}

// =========================================================
// 4. THUMBNAIL CACHE FOR PIXELFX LIBRARY GALLERY
// =========================================================
const thumbnailCache = new Map<string, string>();

export function getPixelFxThumbnailDataUrl(effectId: string, sizePx: number = 64): string | null {
  const key = `${effectId}::${sizePx}`;
  if (thumbnailCache.has(key)) return thumbnailCache.get(key)!;
  if (typeof document === 'undefined') return null;

  try {
    const baked = bakePixelFxEffectToFrames({
      effectId,
      frameCount: 3,
      targetWidth: sizePx,
      targetHeight: sizePx,
      autoExpandCanvas: false,
    });
    const bestGrid = baked.frames[Math.min(1, baked.frames.length - 1)] || baked.frames[0];
    if (!bestGrid) return null;

    const gh = bestGrid.length;
    const gw = bestGrid[0]?.length || 1;
    const canvas = document.createElement('canvas');
    canvas.width = sizePx;
    canvas.height = sizePx;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, sizePx, sizePx);

    const cell = Math.min(sizePx / gw, sizePx / gh);
    const ox = (sizePx - gw * cell) / 2;
    const oy = (sizePx - gh * cell) / 2;

    for (let y = 0; y < gh; y++) {
      const row = bestGrid[y];
      for (let x = 0; x < gw; x++) {
        const col = row[x];
        if (!col) continue;
        ctx.fillStyle = col;
        ctx.fillRect(
          Math.floor(ox + x * cell),
          Math.floor(oy + y * cell),
          Math.max(1, Math.ceil(cell)),
          Math.max(1, Math.ceil(cell))
        );
      }
    }

    const url = canvas.toDataURL('image/png');
    thumbnailCache.set(key, url);
    return url;
  } catch {
    return null;
  }
}

// =========================================================
// 5. PIXELFX <-> PIXELCLASH EDITABLE RECIPE & ASSET CONVERSION
// =========================================================
export function convertPixelFxEntryToRecipe(
  entry: PixelFxCatalogEntry,
  options?: Partial<PixelFxRecipeOptions> & {
    frameCount?: number;
    palettePolicy?: FxPalettePolicyConfig;
  }
): EditableFxRecipe {
  const pal =
    options?.palette && options.palette.length > 0 ? options.palette : entry.defaultPalette;
  const pol: FxPalettePolicyConfig = options?.palettePolicy
    ? {
        ...options.palettePolicy,
        originalPalette: pal,
      }
    : {
        ...createDefaultPalettePolicy(),
        originalPalette: pal,
      };

  const pixelFxConfig: PixelFxRecipeOptions = {
    effectId: entry.id,
    palette: pal,
    seed: options?.seed ?? entry.defaultSeed,
    lightStrength: options?.lightStrength ?? 1,
    flip: Boolean(options?.flip),
    angleDeg: options?.angleDeg ?? 0,
    scalePct: options?.scalePct ?? 100,
    speedMultiplier: options?.speedMultiplier ?? 1,
    engineMode: options?.engineMode ?? 'auto',
    autoExpandCanvas: options?.autoExpandCanvas ?? true,
    tags: entry.tags,
    unifiedCategory: entry.unifiedCategory,
  };

  return {
    id: `pixelfx-${entry.id.replace(/[^a-z0-9]+/gi, '-')}-${Date.now()}`,
    name: entry.name,
    source: 'pixelfx',
    origin: 'preset',
    createdAt: new Date().toISOString(),
    labAnimated: (options?.frameCount ?? entry.frameCount) > 1,
    labFrameCount: options?.frameCount ?? entry.frameCount,
    labLayerMode: 'per_component',
    pixelFxConfig,
    palettePolicy: pol,
  };
}

export function buildAssetLibraryItemFromFx(opts: {
  name: string;
  frames: (string | null)[][][];
  fps: number;
  tags?: string[];
  description?: string;
  sourceProject?: string;
  folder?: string;
  origin?: 'preset' | 'user' | 'ai';
}): AssetLibraryItem {
  const safeFrames =
    opts.frames.length > 0 ? opts.frames.map((f) => cloneFxGrid(f)) : [createBlankFxGrid(32, 32)];
  const fitted = fitSequenceToContent(safeFrames, 2, 8);
  const w = fitted.width;
  const h = fitted.height;
  const frameDurationMs = Math.max(40, Math.round(1000 / Math.max(1, opts.fps)));
  const palette = extractSequencePalette(fitted.frames, 16);
  const createdAt = new Date().toISOString();

  return {
    id: `asset-fx-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    name: opts.name.trim() || 'Efecto FX',
    category: 'fx',
    origin: opts.origin || 'user',
    width: w,
    height: h,
    pixels: cloneFxGrid(fitted.frames[Math.min(1, fitted.frames.length - 1)] || fitted.frames[0]),
    frames:
      fitted.frames.length > 1
        ? fitted.frames.map((fr) => ({
            pixels: cloneFxGrid(fr),
            durationMs: frameDurationMs,
          }))
        : undefined,
    assetSourceKind: 'fx',
    createdAt,
    description: opts.description || `Asset FX reutilizable (${fitted.frames.length} frames, ${w}×${h}px).`,
    folder: opts.folder || 'FX',
    tags: Array.from(new Set(['fx', ...(opts.tags || [])])),
    metadata: {
      author: 'FX Lab · PixelFX',
      createdAt,
      palette,
      resolution: `${w}×${h}`,
      sourceProject: opts.sourceProject || 'PixelClash Studio',
      durationSec: Number(((fitted.frames.length * frameDurationMs) / 1000).toFixed(2)),
    },
  };
}

// =========================================================
// 6. MULTI-FORMAT EXPORT ENGINE (PNG, GIF, SHEET, JSON, ASSET FX)
// =========================================================
function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function renderGridToScaledCanvas(
  grid: (string | null)[][],
  scale: number,
  bgColor: string | null = null
): HTMLCanvasElement {
  const h = grid.length;
  const w = grid[0]?.length || 1;
  const s = Math.max(1, Math.round(scale));
  const canvas = document.createElement('canvas');
  canvas.width = w * s;
  canvas.height = h * s;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  if (bgColor) {
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  for (let y = 0; y < h; y++) {
    const row = grid[y];
    for (let x = 0; x < w; x++) {
      const c = row[x];
      if (!c) continue;
      ctx.fillStyle = c;
      ctx.fillRect(x * s, y * s, s, s);
    }
  }
  return canvas;
}

export async function exportFxPng(
  grid: (string | null)[][],
  name: string,
  scale: number = 2
): Promise<void> {
  const canvas = renderGridToScaledCanvas(grid, scale, null);
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
  if (!blob) throw new Error('No se pudo generar PNG.');
  const safeName = name.toLowerCase().replace(/[^a-z0-9]+/gi, '_') || 'fx';
  triggerBlobDownload(blob, `${safeName}.png`);
}

export function exportFxGif(
  frames: (string | null)[][][],
  name: string,
  fps: number = 12,
  scale: number = 2,
  transparent: boolean = true
): void {
  if (!frames || frames.length === 0) return;
  const h = frames[0].length;
  const w = frames[0][0]?.length || 1;
  const s = Math.max(1, Math.round(scale));
  const targetW = w * s;
  const targetH = h * s;

  const gif = GIFEncoder();
  const delay = Math.max(20, Math.round(1000 / Math.max(1, fps)));

  for (const grid of frames) {
    const canvas = renderGridToScaledCanvas(grid, s, transparent ? null : '#0d111a');
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    const { data } = ctx.getImageData(0, 0, targetW, targetH);
    const palette = quantize(data, 256, {
      format: 'rgba4444',
      oneBitAlpha: transparent,
    });
    const index = applyPalette(data, palette, 'rgba4444');
    gif.writeFrame(index, targetW, targetH, {
      palette,
      delay,
      repeat: 0,
      transparent,
      transparentIndex: transparent ? palette.findIndex((p: number[]) => p[3] === 0) : -1,
    });
  }
  gif.finish();

  const bytes = gif.bytes();
  const blob = new Blob([bytes as unknown as BlobPart], { type: 'image/gif' });
  const safeName = name.toLowerCase().replace(/[^a-z0-9]+/gi, '_') || 'fx';
  triggerBlobDownload(blob, `${safeName}.gif`);
}

export async function exportFxSpriteSheet(
  frames: (string | null)[][][],
  name: string,
  scale: number = 2,
  colsOverride?: number
): Promise<void> {
  if (!frames || frames.length === 0) return;
  const h = frames[0].length;
  const w = frames[0][0]?.length || 1;
  const s = Math.max(1, Math.round(scale));
  const cols = colsOverride && colsOverride > 0 ? colsOverride : Math.min(frames.length, Math.ceil(Math.sqrt(frames.length)));
  const rows = Math.ceil(frames.length / cols);

  const cellW = w * s;
  const cellH = h * s;
  const canvas = document.createElement('canvas');
  canvas.width = cols * cellW;
  canvas.height = rows * cellH;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  frames.forEach((grid, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const fc = renderGridToScaledCanvas(grid, s, null);
    ctx.drawImage(fc, col * cellW, row * cellH);
  });

  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
  if (!blob) throw new Error('No se pudo generar Sprite Sheet.');
  const safeName = name.toLowerCase().replace(/[^a-z0-9]+/gi, '_') || 'fx';
  triggerBlobDownload(blob, `${safeName}_spritesheet_${w}x${h}_${frames.length}f.png`);
}

export function buildFxAnimationJsonPayload(opts: {
  name: string;
  frames: (string | null)[][][];
  fps: number;
  tags?: string[];
  recipe?: EditableFxRecipe;
}) {
  const h = opts.frames[0]?.length || 0;
  const w = opts.frames[0]?.[0]?.length || 0;
  const frameDurationMs = Math.max(20, Math.round(1000 / Math.max(1, opts.fps)));
  const bounds = measureSequenceBounds(opts.frames, 0);
  const palette = extractSequencePalette(opts.frames, 24);

  return {
    format: 'pixelclash-fx-animation-v1',
    name: opts.name,
    width: w,
    height: h,
    fps: opts.fps,
    frameCount: opts.frames.length,
    durationSec: Number(((opts.frames.length * frameDurationMs) / 1000).toFixed(3)),
    palette,
    tags: opts.tags || [],
    contentBounds: {
      x: bounds.contentX,
      y: bounds.contentY,
      width: bounds.contentW,
      height: bounds.contentH,
    },
    frames: opts.frames.map((grid, index) => ({
      index,
      durationMs: frameDurationMs,
      x: index * w,
      y: 0,
      width: w,
      height: h,
      pixels: grid,
    })),
    recipe: opts.recipe,
  };
}

export function exportFxAnimationJson(opts: {
  name: string;
  frames: (string | null)[][][];
  fps: number;
  tags?: string[];
  recipe?: EditableFxRecipe;
}): void {
  const payload = buildFxAnimationJsonPayload(opts);
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const safeName = opts.name.toLowerCase().replace(/[^a-z0-9]+/gi, '_') || 'fx';
  triggerBlobDownload(blob, `${safeName}.anim.json`);
}

export function exportFxAssetJson(asset: AssetLibraryItem): void {
  const payload = {
    format: 'pixelclash-asset-fx-v1',
    asset,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const safeName = asset.name.toLowerCase().replace(/[^a-z0-9]+/gi, '_') || 'asset_fx';
  triggerBlobDownload(blob, `${safeName}.fxasset.json`);
}

// Re-export helpers for UI convenience
export { fit, toHex, cloneFxGrid };
export type { FxLayerOutputMode, LayerBlendMode };
