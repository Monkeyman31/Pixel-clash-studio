import {
  Frame,
  Layer,
  LayerGroup,
  LayerReferenceConfig,
  MotionReferenceSourceMode,
  ReferenceLayerColorPreset,
  ReferenceLayerSourceKind,
} from '../types';
import {
  decodeAnimatedGif,
  decodeAnyRasterFileToRgba,
  rgbaBufferToPixelGrid,
} from './fileImporter';
import {
  ImportedReferenceSession,
  importMotionReferenceFiles,
  tryDecodeAnimatedWebp,
} from './referenceAnalysisEngine';
import { getTiledStore } from './tiledImageEngine';

export const DEFAULT_LAYER_REFERENCE_CONFIG: LayerReferenceConfig = {
  ghostMode: false,
  ghostOpacity: 0.45,
  colorizePreset: 'original',
  colorizeHex: '#3b82f6',
  colorizeStrength: 0.65,
  invertColors: false,
  scale: 1,
  rotation: 0,
  offsetX: 0,
  offsetY: 0,
  lockEdit: true,
  lockMove: false,
  lockScale: false,
  onionSkinEnabled: false,
  onionSkinPrevOpacity: 0.35,
  onionSkinNextOpacity: 0.25,
  sourceName: undefined,
  sourceKind: 'empty',
};

export function createDefaultReferenceConfig(
  overrides?: Partial<LayerReferenceConfig>
): LayerReferenceConfig {
  return {
    ...DEFAULT_LAYER_REFERENCE_CONFIG,
    ...(overrides || {}),
  };
}

export function isReferenceLayer(
  layer: Layer | null | undefined,
  groups?: LayerGroup[]
): boolean {
  if (!layer) return false;
  if (layer.layerType === 'reference') return true;
  if (layer.groupId && groups && groups.length > 0) {
    const grp = groups.find((g) => g.id === layer.groupId);
    if (grp?.isReferenceGroup) return true;
  }
  return false;
}

export function isReferenceLocked(
  layer: Layer | null | undefined,
  kind: 'edit' | 'move' | 'scale'
): boolean {
  if (!layer || layer.layerType !== 'reference') return false;
  const cfg = layer.referenceConfig || DEFAULT_LAYER_REFERENCE_CONFIG;
  if (kind === 'edit') return layer.locked || cfg.lockEdit !== false;
  if (kind === 'move') return layer.locked || Boolean(layer.lockPosition) || Boolean(cfg.lockMove);
  if (kind === 'scale') return layer.locked || Boolean(cfg.lockScale);
  return false;
}

export function resolveReferenceTintHex(cfg: LayerReferenceConfig): string | null {
  switch (cfg.colorizePreset) {
    case 'original':
      return null;
    case 'red':
      return '#ef4444';
    case 'blue':
      return '#3b82f6';
    case 'green':
      return '#22c55e';
    case 'purple':
      return '#a855f7';
    case 'custom':
      return cfg.colorizeHex || '#3b82f6';
    default:
      return null;
  }
}

export function getEffectiveReferenceAlpha(layer: Layer): number {
  const baseOpacity = Math.max(0, Math.min(1, layer.opacity ?? 1));
  const fillOpacity = Math.max(0, Math.min(1, layer.fillOpacity ?? 1));
  const cfg = layer.referenceConfig;
  if (!cfg) return baseOpacity * fillOpacity;
  const ghostMul = cfg.ghostMode ? Math.max(0.05, Math.min(1, cfg.ghostOpacity ?? 0.45)) : 1;
  return baseOpacity * fillOpacity * ghostMul;
}

function parseColorRgb(colorStr: string): [number, number, number, number] | null {
  if (!colorStr) return null;
  if (colorStr.startsWith('#')) {
    const clean = colorStr.slice(1);
    if (clean.length === 3 || clean.length === 4) {
      const r = parseInt(clean[0] + clean[0], 16) || 0;
      const g = parseInt(clean[1] + clean[1], 16) || 0;
      const b = parseInt(clean[2] + clean[2], 16) || 0;
      const a = clean.length === 4 ? parseInt(clean[3] + clean[3], 16) : 255;
      return [r, g, b, a];
    }
    if (clean.length >= 6) {
      const r = parseInt(clean.slice(0, 2), 16) || 0;
      const g = parseInt(clean.slice(2, 4), 16) || 0;
      const b = parseInt(clean.slice(4, 6), 16) || 0;
      const a = clean.length >= 8 ? parseInt(clean.slice(6, 8), 16) : 255;
      return [r, g, b, a];
    }
  }
  if (colorStr.startsWith('rgb')) {
    const nums = colorStr.match(/[\d.]+/g);
    if (nums && nums.length >= 3) {
      const r = Math.max(0, Math.min(255, Number(nums[0]) || 0));
      const g = Math.max(0, Math.min(255, Number(nums[1]) || 0));
      const b = Math.max(0, Math.min(255, Number(nums[2]) || 0));
      const a = nums[3] !== undefined ? Math.round(Math.max(0, Math.min(1, Number(nums[3]))) * 255) : 255;
      return [r, g, b, a];
    }
  }
  return null;
}

interface RawCacheEntry {
  pixelsRef: (string | null)[][] | undefined;
  tiledStoreId: string | undefined;
  tiledRevision: number | undefined;
  width: number;
  height: number;
  canvas: HTMLCanvasElement;
}

interface StyledCacheEntry {
  key: string;
  canvas: HTMLCanvasElement;
}

const rawLayerCanvasCache = new WeakMap<Layer, RawCacheEntry>();
const styledLayerCanvasCache = new WeakMap<Layer, StyledCacheEntry>();

function buildRawCanvasForLayer(
  layer: Layer,
  width: number,
  height: number
): HTMLCanvasElement | null {
  const cached = rawLayerCanvasCache.get(layer);
  if (
    cached &&
    cached.pixelsRef === layer.pixels &&
    cached.tiledStoreId === layer.tiledStoreId &&
    cached.tiledRevision === layer.tiledRevision &&
    cached.width === width &&
    cached.height === height
  ) {
    return cached.canvas;
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  if (layer.tiledStoreId) {
    const store = getTiledStore(layer.tiledStoreId);
    if (store) {
      const rgba = store.sliceRegionToRgba(0, 0, width, height);
      const img = new ImageData(new Uint8ClampedArray(rgba), width, height);
      ctx.putImageData(img, 0, 0);
      rawLayerCanvasCache.set(layer, {
        pixelsRef: layer.pixels,
        tiledStoreId: layer.tiledStoreId,
        tiledRevision: layer.tiledRevision,
        width,
        height,
        canvas,
      });
      return canvas;
    }
  }

  const img = ctx.createImageData(width, height);
  const px = layer.pixels;
  if (px && px.length > 0) {
    const rowLimit = Math.min(height, px.length);
    for (let y = 0; y < rowLimit; y++) {
      const row = px[y];
      if (!row) continue;
      const colLimit = Math.min(width, row.length);
      for (let x = 0; x < colLimit; x++) {
        const val = row[x];
        if (!val) continue;
        const parsed = parseColorRgb(val);
        if (!parsed) continue;
        const off = (y * width + x) * 4;
        img.data[off] = parsed[0];
        img.data[off + 1] = parsed[1];
        img.data[off + 2] = parsed[2];
        img.data[off + 3] = parsed[3];
      }
    }
  }
  ctx.putImageData(img, 0, 0);

  rawLayerCanvasCache.set(layer, {
    pixelsRef: layer.pixels,
    tiledStoreId: layer.tiledStoreId,
    tiledRevision: layer.tiledRevision,
    width,
    height,
    canvas,
  });
  return canvas;
}

export function getStyledReferenceSourceCanvas(
  layer: Layer,
  width: number,
  height: number,
  tintOverrideHex?: string | null
): HTMLCanvasElement | null {
  const rawCanvas = buildRawCanvasForLayer(layer, width, height);
  if (!rawCanvas) return null;

  const cfg = layer.referenceConfig || DEFAULT_LAYER_REFERENCE_CONFIG;
  const effectiveTint = tintOverrideHex !== undefined ? tintOverrideHex : resolveReferenceTintHex(cfg);
  const strength = tintOverrideHex ? 0.85 : Math.max(0, Math.min(1, cfg.colorizeStrength ?? 0.65));
  const invert = Boolean(cfg.invertColors);

  if (!invert && !effectiveTint) {
    return rawCanvas;
  }

  const key = `${width}x${height}|inv:${invert ? 1 : 0}|tint:${effectiveTint || 'none'}|str:${strength.toFixed(2)}|v:${layer.tiledRevision ?? 0}`;
  const styledCached = styledLayerCanvasCache.get(layer);
  if (
    styledCached &&
    styledCached.key === key &&
    rawLayerCanvasCache.get(layer)?.pixelsRef === layer.pixels
  ) {
    return styledCached.canvas;
  }

  const out = document.createElement('canvas');
  out.width = width;
  out.height = height;
  const ctx = out.getContext('2d');
  if (!ctx) return rawCanvas;
  ctx.drawImage(rawCanvas, 0, 0);

  const img = ctx.getImageData(0, 0, width, height);
  const data = img.data;
  const tintRgb = effectiveTint ? parseColorRgb(effectiveTint) : null;

  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a === 0) continue;

    let r = data[i];
    let g = data[i + 1];
    let b = data[i + 2];

    if (invert) {
      r = 255 - r;
      g = 255 - g;
      b = 255 - b;
    }

    if (tintRgb) {
      // Preserve luminance while tinting cleanly so line-art and shading stay legible
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const lumLift = Math.max(0.28, Math.min(1.15, 0.35 + lum * 0.78));
      const tr = Math.min(255, tintRgb[0] * lumLift);
      const tg = Math.min(255, tintRgb[1] * lumLift);
      const tb = Math.min(255, tintRgb[2] * lumLift);
      r = Math.round(r * (1 - strength) + tr * strength);
      g = Math.round(g * (1 - strength) + tg * strength);
      b = Math.round(b * (1 - strength) + tb * strength);
    }

    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
  }

  ctx.putImageData(img, 0, 0);
  if (tintOverrideHex === undefined) {
    styledLayerCanvasCache.set(layer, { key, canvas: out });
  }
  return out;
}

/**
 * Draws a Reference Layer into a target 2D canvas context with non-destructive transforms
 * (scale, rotation, offsetX, offsetY), invert, colorization, and ghost opacity.
 */
export function drawReferenceLayerOnContext(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  spriteWidth: number,
  spriteHeight: number,
  destX: number,
  destY: number,
  destW: number,
  destH: number,
  options?: {
    overrideAlpha?: number;
    tintOverrideHex?: string | null;
    pixelated?: boolean;
  }
): void {
  const srcCanvas = getStyledReferenceSourceCanvas(
    layer,
    spriteWidth,
    spriteHeight,
    options?.tintOverrideHex
  );
  if (!srcCanvas) return;

  const cfg = layer.referenceConfig || DEFAULT_LAYER_REFERENCE_CONFIG;
  const alpha =
    options?.overrideAlpha !== undefined
      ? Math.max(0, Math.min(1, options.overrideAlpha))
      : getEffectiveReferenceAlpha(layer);
  if (alpha <= 0) return;

  const scale = Math.max(0.1, Math.min(5, cfg.scale ?? 1));
  const rotRad = ((cfg.rotation ?? 0) * Math.PI) / 180;
  const pxScaleX = destW / Math.max(1, spriteWidth);
  const pxScaleY = destH / Math.max(1, spriteHeight);
  const ox = (cfg.offsetX ?? 0) * pxScaleX;
  const oy = (cfg.offsetY ?? 0) * pxScaleY;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.imageSmoothingEnabled = options?.pixelated === false ? true : Math.abs(rotRad) > 0.001 && scale !== 1;
  if (options?.pixelated !== false && Math.abs(rotRad) < 0.001) {
    ctx.imageSmoothingEnabled = false;
  }

  const cx = destX + destW * 0.5 + ox;
  const cy = destY + destH * 0.5 + oy;
  ctx.translate(cx, cy);
  if (Math.abs(rotRad) > 0.0001) {
    ctx.rotate(rotRad);
  }
  if (Math.abs(scale - 1) > 0.0001) {
    ctx.scale(scale, scale);
  }
  ctx.drawImage(srcCanvas, -destW * 0.5, -destH * 0.5, destW, destH);
  ctx.restore();
}

export function findMatchingReferenceLayerInFrame(
  targetFrame: Frame | undefined,
  refLayer: Layer
): Layer | null {
  if (!targetFrame) return null;
  if (refLayer.trackId) {
    const byTrack = targetFrame.layers.find(
      (l) => l.layerType === 'reference' && l.trackId === refLayer.trackId
    );
    if (byTrack) return byTrack;
  }
  const byName = targetFrame.layers.find(
    (l) => l.layerType === 'reference' && l.name === refLayer.name
  );
  if (byName) return byName;
  return targetFrame.layers.find((l) => l.layerType === 'reference') || null;
}

export function fitRgbaBufferToProjectGrid(
  data: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  targetW: number,
  targetH: number,
  fitMode: 'contain' | 'cover' | 'original_center' = 'contain'
): (string | null)[][] {
  if (srcW === targetW && srcH === targetH) {
    return rgbaBufferToPixelGrid(data, srcW, srcH).grid;
  }

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = Math.max(1, srcW);
  srcCanvas.height = Math.max(1, srcH);
  const srcCtx = srcCanvas.getContext('2d');
  if (!srcCtx) {
    return Array.from({ length: targetH }, () => Array<string | null>(targetW).fill(null));
  }
  srcCtx.putImageData(new ImageData(new Uint8ClampedArray(data), srcW, srcH), 0, 0);

  const dstCanvas = document.createElement('canvas');
  dstCanvas.width = Math.max(1, targetW);
  dstCanvas.height = Math.max(1, targetH);
  const dstCtx = dstCanvas.getContext('2d');
  if (!dstCtx) {
    return Array.from({ length: targetH }, () => Array<string | null>(targetW).fill(null));
  }
  dstCtx.imageSmoothingEnabled = srcW > targetW || srcH > targetH;

  let drawW = srcW;
  let drawH = srcH;
  if (fitMode === 'contain') {
    const ratio = Math.min(targetW / Math.max(1, srcW), targetH / Math.max(1, srcH));
    drawW = Math.max(1, Math.round(srcW * ratio));
    drawH = Math.max(1, Math.round(srcH * ratio));
  } else if (fitMode === 'cover') {
    const ratio = Math.max(targetW / Math.max(1, srcW), targetH / Math.max(1, srcH));
    drawW = Math.max(1, Math.round(srcW * ratio));
    drawH = Math.max(1, Math.round(srcH * ratio));
  }

  const dx = Math.round((targetW - drawW) * 0.5);
  const dy = Math.round((targetH - drawH) * 0.5);
  dstCtx.drawImage(srcCanvas, dx, dy, drawW, drawH);

  const outData = dstCtx.getImageData(0, 0, targetW, targetH).data;
  return rgbaBufferToPixelGrid(outData, targetW, targetH).grid;
}

export function fitPixelGridToTarget(
  srcGrid: (string | null)[][],
  targetW: number,
  targetH: number,
  fitMode: 'contain' | 'cover' | 'original_center' = 'contain'
): (string | null)[][] {
  const srcH = srcGrid.length;
  const srcW = srcGrid[0]?.length || 0;
  if (srcW === 0 || srcH === 0) {
    return Array.from({ length: targetH }, () => Array<string | null>(targetW).fill(null));
  }
  if (srcW === targetW && srcH === targetH) {
    return srcGrid.map((r) => [...r]);
  }
  const rgba = new Uint8ClampedArray(srcW * srcH * 4);
  for (let y = 0; y < srcH; y++) {
    const row = srcGrid[y];
    if (!row) continue;
    for (let x = 0; x < srcW; x++) {
      const hex = row[x];
      if (!hex) continue;
      const parsed = parseColorRgb(hex);
      if (!parsed) continue;
      const off = (y * srcW + x) * 4;
      rgba[off] = parsed[0];
      rgba[off + 1] = parsed[1];
      rgba[off + 2] = parsed[2];
      rgba[off + 3] = parsed[3];
    }
  }
  return fitRgbaBufferToProjectGrid(rgba, srcW, srcH, targetW, targetH, fitMode);
}

export interface DecodedReferenceFrameItem {
  name: string;
  delayMs: number;
  grid: (string | null)[][];
}

export async function importFilesToReferenceFrames(
  files: File[],
  options: {
    sourceKind: ReferenceLayerSourceKind;
    targetWidth: number;
    targetHeight: number;
    fitMode?: 'contain' | 'cover' | 'original_center';
  }
): Promise<{
  sourceName: string;
  sourceKind: ReferenceLayerSourceKind;
  frames: DecodedReferenceFrameItem[];
}> {
  if (files.length === 0) {
    throw new Error('Selecciona al menos una imagen o spritesheet de referencia.');
  }

  const fitMode = options.fitMode || 'contain';
  const targetW = Math.max(1, options.targetWidth);
  const targetH = Math.max(1, options.targetHeight);

  // Image Sequence (multiple files)
  if (files.length > 1 || options.sourceKind === 'sequence') {
    const frames: DecodedReferenceFrameItem[] = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const rgba = await decodeAnyRasterFileToRgba(f);
      frames.push({
        name: f.name,
        delayMs: 100,
        grid: fitRgbaBufferToProjectGrid(rgba.data, rgba.width, rgba.height, targetW, targetH, fitMode),
      });
    }
    return {
      sourceName: files.length > 1 ? `${files[0].name} (+${files.length - 1})` : files[0].name,
      sourceKind: 'sequence',
      frames,
    };
  }

  const file = files[0];
  const lower = file.name.toLowerCase();

  // Animated GIF
  if (lower.endsWith('.gif') || options.sourceKind === 'gif') {
    const buf = await file.arrayBuffer();
    const gif = decodeAnimatedGif(buf);
    const frames = gif.frames.map((gf, i) => ({
      name: `${file.name} #${i + 1}`,
      delayMs: gf.delayMs || 100,
      grid: fitRgbaBufferToProjectGrid(gf.rgba, gif.width, gif.height, targetW, targetH, fitMode),
    }));
    return {
      sourceName: file.name,
      sourceKind: 'gif',
      frames,
    };
  }

  // Animated WebP (fallback to static if 1 frame)
  if (lower.endsWith('.webp') || options.sourceKind === 'webp') {
    const anim = await tryDecodeAnimatedWebp(file);
    if (anim && anim.frames.length > 1) {
      return {
        sourceName: file.name,
        sourceKind: 'webp',
        frames: anim.frames.map((wf, i) => ({
          name: `${file.name} #${i + 1}`,
          delayMs: wf.delayMs || 100,
          grid: fitRgbaBufferToProjectGrid(wf.rgba, anim.width, anim.height, targetW, targetH, fitMode),
        })),
      };
    }
  }

  // Spritesheet (auto-detect or grid slicing via referenceAnalysisEngine)
  if (options.sourceKind === 'spritesheet') {
    const session = await importMotionReferenceFiles([file], 'spritesheet' as MotionReferenceSourceMode);
    return {
      sourceName: file.name,
      sourceKind: 'spritesheet',
      frames: session.frames.map((fr, i) => ({
        name: fr.name || `${file.name} #${i + 1}`,
        delayMs: fr.delayMs || 100,
        grid: fitPixelGridToTarget(fr.grid, targetW, targetH, fitMode),
      })),
    };
  }

  // Single PNG / WEBP / JPG
  const rgba = await decodeAnyRasterFileToRgba(file);
  return {
    sourceName: file.name,
    sourceKind: lower.endsWith('.webp') ? 'webp' : 'png',
    frames: [
      {
        name: file.name,
        delayMs: 100,
        grid: fitRgbaBufferToProjectGrid(rgba.data, rgba.width, rgba.height, targetW, targetH, fitMode),
      },
    ],
  };
}

export function sessionToReferenceFrames(
  session: ImportedReferenceSession,
  targetWidth: number,
  targetHeight: number,
  fitMode: 'contain' | 'cover' | 'original_center' = 'contain'
): DecodedReferenceFrameItem[] {
  return session.frames.map((fr, i) => ({
    name: fr.name || `${session.sourceName} #${i + 1}`,
    delayMs: fr.delayMs || 100,
    grid: fitPixelGridToTarget(fr.grid, targetWidth, targetHeight, fitMode),
  }));
}
