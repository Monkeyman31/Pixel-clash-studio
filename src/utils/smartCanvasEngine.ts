import { Frame, SmartCanvasMetrics, SmartCanvasMode } from '../types';
import { applyCanvasRectTransform, computeAllFramesContentBounds } from './imageTransforms';

export interface SmartBox2D {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Measures the bounding box of non-empty pixels in a 2D pixel grid.
 */
export function measurePixelGridBounds(
  grid: (string | null)[][] | null | undefined,
  edgeMargin: number = 2
): SmartCanvasMetrics {
  const canvasH = grid?.length || 0;
  const canvasW = grid?.[0]?.length || 0;
  if (canvasW === 0 || canvasH === 0) {
    return {
      contentX: 0,
      contentY: 0,
      contentW: 0,
      contentH: 0,
      canvasW: Math.max(1, canvasW),
      canvasH: Math.max(1, canvasH),
      freePct: 100,
      hasContent: false,
      touchesEdge: { top: false, right: false, bottom: false, left: false },
    };
  }

  let minX = canvasW;
  let maxX = -1;
  let minY = canvasH;
  let maxY = -1;

  for (let y = 0; y < canvasH; y++) {
    const row = grid![y];
    if (!row) continue;
    for (let x = 0; x < canvasW; x++) {
      if (row[x] !== null && row[x] !== undefined && row[x] !== '') {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return {
      contentX: 0,
      contentY: 0,
      contentW: 0,
      contentH: 0,
      canvasW,
      canvasH,
      freePct: 100,
      hasContent: false,
      touchesEdge: { top: false, right: false, bottom: false, left: false },
    };
  }

  const contentW = maxX - minX + 1;
  const contentH = maxY - minY + 1;
  const totalArea = Math.max(1, canvasW * canvasH);
  const contentArea = contentW * contentH;
  const freePct = Math.max(0, Math.min(100, Math.round((1 - contentArea / totalArea) * 100)));

  const m = Math.max(0, edgeMargin);
  return {
    contentX: minX,
    contentY: minY,
    contentW,
    contentH,
    canvasW,
    canvasH,
    freePct,
    hasContent: true,
    touchesEdge: {
      top: minY <= m,
      bottom: maxY >= canvasH - 1 - m,
      left: minX <= m,
      right: maxX >= canvasW - 1 - m,
    },
  };
}

/**
 * Measures unified bounding box across an entire animation sequence of pixel grids.
 */
export function measureSequenceBounds(
  frames: (string | null)[][][] | null | undefined,
  edgeMargin: number = 2
): SmartCanvasMetrics {
  if (!frames || frames.length === 0) {
    return measurePixelGridBounds(null, edgeMargin);
  }
  const canvasH = frames[0]?.length || 0;
  const canvasW = frames[0]?.[0]?.length || 0;
  if (canvasW === 0 || canvasH === 0) {
    return measurePixelGridBounds(null, edgeMargin);
  }

  let minX = canvasW;
  let maxX = -1;
  let minY = canvasH;
  let maxY = -1;

  for (const frame of frames) {
    if (!frame) continue;
    for (let y = 0; y < frame.length; y++) {
      const row = frame[y];
      if (!row) continue;
      for (let x = 0; x < row.length; x++) {
        if (row[x] !== null && row[x] !== undefined && row[x] !== '') {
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
      canvasW,
      canvasH,
      freePct: 100,
      hasContent: false,
      touchesEdge: { top: false, right: false, bottom: false, left: false },
    };
  }

  const contentW = maxX - minX + 1;
  const contentH = maxY - minY + 1;
  const freePct = Math.max(0, Math.min(100, Math.round((1 - (contentW * contentH) / Math.max(1, canvasW * canvasH)) * 100)));
  const m = Math.max(0, edgeMargin);

  return {
    contentX: minX,
    contentY: minY,
    contentW,
    contentH,
    canvasW,
    canvasH,
    freePct,
    hasContent: true,
    touchesEdge: {
      top: minY <= m,
      bottom: maxY >= canvasH - 1 - m,
      left: minX <= m,
      right: maxX >= canvasW - 1 - m,
    },
  };
}

/**
 * Measures bounding box across 2D boxes (HUD widgets, Stage decorations, Modular grid blocks).
 */
export function measureBoxListBounds(
  boxes: SmartBox2D[],
  canvasW: number,
  canvasH: number,
  edgeMargin: number = 4
): SmartCanvasMetrics {
  const cw = Math.max(1, Math.round(canvasW));
  const ch = Math.max(1, Math.round(canvasH));
  if (!boxes || boxes.length === 0) {
    return {
      contentX: 0,
      contentY: 0,
      contentW: 0,
      contentH: 0,
      canvasW: cw,
      canvasH: ch,
      freePct: 100,
      hasContent: false,
      touchesEdge: { top: false, right: false, bottom: false, left: false },
    };
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const b of boxes) {
    if (b.x < minX) minX = b.x;
    if (b.y < minY) minY = b.y;
    if (b.x + b.width > maxX) maxX = b.x + b.width;
    if (b.y + b.height > maxY) maxY = b.y + b.height;
  }

  const contentX = Math.round(minX);
  const contentY = Math.round(minY);
  const contentW = Math.max(1, Math.round(maxX - minX));
  const contentH = Math.max(1, Math.round(maxY - minY));
  const freePct = Math.max(0, Math.min(100, Math.round((1 - (contentW * contentH) / Math.max(1, cw * ch)) * 100)));

  return {
    contentX,
    contentY,
    contentW,
    contentH,
    canvasW: cw,
    canvasH: ch,
    freePct,
    hasContent: true,
    touchesEdge: {
      top: minY <= edgeMargin,
      left: minX <= edgeMargin,
      right: maxX >= cw - edgeMargin,
      bottom: maxY >= ch - edgeMargin,
    },
  };
}

/**
 * Non-destructively resizes a 2D pixel grid by centering existing artwork onto targetW x targetH.
 */
export function resizePixelGridCentered(
  grid: (string | null)[][],
  targetW: number,
  targetH: number
): (string | null)[][] {
  const tw = Math.max(4, Math.round(targetW));
  const th = Math.max(4, Math.round(targetH));
  const sh = grid.length;
  const sw = grid[0]?.length || 0;
  const out: (string | null)[][] = Array.from({ length: th }, () => Array<string | null>(tw).fill(null));
  if (sh === 0 || sw === 0) return out;

  const offX = Math.floor((tw - sw) / 2);
  const offY = Math.floor((th - sh) / 2);

  for (let y = 0; y < sh; y++) {
    const ny = y + offY;
    if (ny < 0 || ny >= th) continue;
    const row = grid[y];
    if (!row) continue;
    for (let x = 0; x < sw; x++) {
      const nx = x + offX;
      if (nx < 0 || nx >= tw) continue;
      if (row[x]) out[ny][nx] = row[x];
    }
  }
  return out;
}

/**
 * Fits a pixel grid tightly around its non-empty visual content plus safe padding.
 */
export function fitPixelGridToContent(
  grid: (string | null)[][],
  padding: number = 4,
  minSize: number = 8
): (string | null)[][] {
  const bounds = measurePixelGridBounds(grid, 0);
  if (!bounds.hasContent) {
    return resizePixelGridCentered(grid, Math.max(minSize, bounds.canvasW), Math.max(minSize, bounds.canvasH));
  }
  const pad = Math.max(0, Math.round(padding));
  const targetW = Math.max(minSize, bounds.contentW + pad * 2);
  const targetH = Math.max(minSize, bounds.contentH + pad * 2);
  const out: (string | null)[][] = Array.from({ length: targetH }, () => Array<string | null>(targetW).fill(null));
  const startOutX = Math.floor((targetW - bounds.contentW) / 2);
  const startOutY = Math.floor((targetH - bounds.contentH) / 2);

  for (let y = 0; y < bounds.contentH; y++) {
    const srcY = bounds.contentY + y;
    const dstY = startOutY + y;
    if (dstY < 0 || dstY >= targetH) continue;
    for (let x = 0; x < bounds.contentW; x++) {
      const srcX = bounds.contentX + x;
      const dstX = startOutX + x;
      if (dstX < 0 || dstX >= targetW) continue;
      const col = grid[srcY]?.[srcX];
      if (col) out[dstY][dstX] = col;
    }
  }
  return out;
}

/**
 * Fits an entire animation sequence to the union bounding box across all frames so animation never clips.
 */
export function fitSequenceToContent(
  frames: (string | null)[][][],
  padding: number = 4,
  minSize: number = 8
): { frames: (string | null)[][][]; width: number; height: number } {
  if (!frames || frames.length === 0) return { frames: [], width: minSize, height: minSize };
  const bounds = measureSequenceBounds(frames, 0);
  if (!bounds.hasContent) {
    return { frames, width: bounds.canvasW, height: bounds.canvasH };
  }
  const pad = Math.max(0, Math.round(padding));
  const targetW = Math.max(minSize, bounds.contentW + pad * 2);
  const targetH = Math.max(minSize, bounds.contentH + pad * 2);
  const startOutX = Math.floor((targetW - bounds.contentW) / 2);
  const startOutY = Math.floor((targetH - bounds.contentH) / 2);

  const outFrames = frames.map((grid) => {
    const out: (string | null)[][] = Array.from({ length: targetH }, () => Array<string | null>(targetW).fill(null));
    for (let y = 0; y < bounds.contentH; y++) {
      const srcY = bounds.contentY + y;
      const dstY = startOutY + y;
      if (dstY < 0 || dstY >= targetH) continue;
      for (let x = 0; x < bounds.contentW; x++) {
        const srcX = bounds.contentX + x;
        const dstX = startOutX + x;
        if (dstX < 0 || dstX >= targetW) continue;
        const col = grid[srcY]?.[srcX];
        if (col) out[dstY][dstX] = col;
      }
    }
    return out;
  });

  return { frames: outFrames, width: targetW, height: targetH };
}

/**
 * Calculates expanded dimensions when content touches edges in Smart or Infinite mode.
 */
export function computeSmartExpansionTarget(
  metrics: SmartCanvasMetrics,
  mode: SmartCanvasMode,
  stepPx: number = 16,
  maxDim: number = 512
): { width: number; height: number } | null {
  if (mode !== 'smart' && mode !== 'adaptive' && mode !== 'infinite') return null;
  if (!metrics.hasContent) return null;

  const cap = mode === 'infinite' ? Math.max(maxDim, 1024) : maxDim;
  const { top, right, bottom, left } = metrics.touchesEdge;
  const needX = left || right;
  const needY = top || bottom;

  if (needX || needY) {
    const growX = needX ? (left && right ? stepPx * 2 : stepPx) : 0;
    const growY = needY ? (top && bottom ? stepPx * 2 : stepPx) : 0;

    const nextW = Math.min(cap, metrics.canvasW + growX);
    const nextH = Math.min(cap, metrics.canvasH + growY);

    if (nextW === metrics.canvasW && nextH === metrics.canvasH) return null;
    return { width: nextW, height: nextH };
  }

  // In 'adaptive' mode, also shrink excess blank padding cleanly if content uses <35% of space
  if (mode === 'adaptive') {
    const targetPad = Math.max(8, stepPx);
    const desiredW = Math.max(24, Math.min(cap, metrics.contentW + targetPad));
    const desiredH = Math.max(24, Math.min(cap, metrics.contentH + targetPad));
    if (metrics.canvasW - desiredW >= stepPx * 2 || metrics.canvasH - desiredH >= stepPx * 2) {
      return {
        width: metrics.canvasW - desiredW >= stepPx * 2 ? desiredW : metrics.canvasW,
        height: metrics.canvasH - desiredH >= stepPx * 2 ? desiredH : metrics.canvasH,
      };
    }
  }

  return null;
}

export type AnimationSafetyMarginPreset = 10 | 20 | 30;

export interface AnimationBoundingBoxResult {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  contentW: number;
  contentH: number;
  hasContent: boolean;
  hasOverflow: boolean;
  touchesBoundary: boolean;
  canvasW: number;
  canvasH: number;
  frameCount: number;
  centerX: number;
  baselineY: number;
}

/**
 * Inspects ALL frames and ALL layers (pixels, sparse tiles, off-canvas pixels, vectors, shapes)
 * to calculate the true union Animation Bounding Box without assuming frame[0] bounds.
 */
export function computeAnimationBoundingBox(
  frames: Frame[],
  canvasW: number,
  canvasH: number
): AnimationBoundingBoxResult {
  const safeW = Math.max(1, Math.round(canvasW));
  const safeH = Math.max(1, Math.round(canvasH));
  const raw = computeAllFramesContentBounds(frames, safeW, safeH);

  if (!raw.hasContent) {
    return {
      minX: 0,
      minY: 0,
      maxX: safeW - 1,
      maxY: safeH - 1,
      contentW: 0,
      contentH: 0,
      hasContent: false,
      hasOverflow: false,
      touchesBoundary: false,
      canvasW: safeW,
      canvasH: safeH,
      frameCount: frames.length,
      centerX: Math.floor(safeW / 2),
      baselineY: Math.floor(safeH * 0.85),
    };
  }

  const contentW = Math.max(1, raw.maxX - raw.minX + 1);
  const contentH = Math.max(1, raw.maxY - raw.minY + 1);
  const touchesBoundary =
    raw.hasOffCanvas ||
    raw.minX <= 0 ||
    raw.minY <= 0 ||
    raw.maxX >= safeW - 1 ||
    raw.maxY >= safeH - 1;

  return {
    minX: raw.minX,
    minY: raw.minY,
    maxX: raw.maxX,
    maxY: raw.maxY,
    contentW,
    contentH,
    hasContent: true,
    hasOverflow: raw.hasOffCanvas,
    touchesBoundary,
    canvasW: safeW,
    canvasH: safeH,
    frameCount: frames.length,
    centerX: Math.round((raw.minX + raw.maxX) / 2),
    baselineY: raw.maxY,
  };
}

/**
 * Computes canvas dimensions around an Animation Bounding Box using a configurable safety margin (%).
 */
export function computeCanvasSizeWithSafetyMargin(
  contentW: number,
  contentH: number,
  safetyMarginPct: number = 20,
  minWidth: number = 16,
  minHeight: number = 16
): {
  width: number;
  height: number;
  padLeft: number;
  padRight: number;
  padTop: number;
  padBottom: number;
} {
  const safeW = Math.max(1, Math.round(contentW));
  const safeH = Math.max(1, Math.round(contentH));
  const pct = Math.max(0, Math.min(200, Number.isFinite(safetyMarginPct) ? safetyMarginPct : 20));

  const totalMarginX = pct > 0 ? Math.max(4, Math.ceil((safeW * pct) / 100)) : 0;
  const totalMarginY = pct > 0 ? Math.max(4, Math.ceil((safeH * pct) / 100)) : 0;

  let padLeft = Math.floor(totalMarginX / 2);
  let padRight = totalMarginX - padLeft;
  let padTop = Math.floor(totalMarginY / 2);
  let padBottom = totalMarginY - padTop;

  let width = safeW + padLeft + padRight;
  let height = safeH + padTop + padBottom;

  if (width < minWidth) {
    const extra = minWidth - width;
    padLeft += Math.floor(extra / 2);
    padRight += extra - Math.floor(extra / 2);
    width = minWidth;
  }
  if (height < minHeight) {
    const extra = minHeight - height;
    padTop += Math.floor(extra / 2);
    padBottom += extra - Math.floor(extra / 2);
    height = minHeight;
  }

  return { width, height, padLeft, padRight, padTop, padBottom };
}

/**
 * Non-destructively fits ALL frames & layers to the full Animation Bounding Box + safety margin (%)
 * with 1:1 pixel fidelity and synchronous shift of hitboxes, pivots, vectors, and off-canvas pixels.
 */
export function fitFramesToAnimationBoundingBox(
  frames: Frame[],
  srcW: number,
  srcH: number,
  safetyMarginPct: number = 20,
  options?: { minWidth?: number; minHeight?: number; preserveCurrentIfLarger?: boolean }
): {
  frames: Frame[];
  width: number;
  height: number;
  offsetX: number;
  offsetY: number;
  bounds: AnimationBoundingBoxResult;
  safetyMarginPct: number;
} {
  const bounds = computeAnimationBoundingBox(frames, srcW, srcH);
  if (!bounds.hasContent) {
    return {
      frames,
      width: Math.max(1, Math.round(srcW)),
      height: Math.max(1, Math.round(srcH)),
      offsetX: 0,
      offsetY: 0,
      bounds,
      safetyMarginPct,
    };
  }

  const sized = computeCanvasSizeWithSafetyMargin(
    bounds.contentW,
    bounds.contentH,
    safetyMarginPct,
    options?.minWidth ?? 16,
    options?.minHeight ?? 16
  );

  let left = bounds.minX - sized.padLeft;
  let top = bounds.minY - sized.padTop;
  let targetW = sized.width;
  let targetH = sized.height;

  if (options?.preserveCurrentIfLarger) {
    const right = Math.max(srcW, bounds.maxX + 1 + sized.padRight);
    const bottom = Math.max(srcH, bounds.maxY + 1 + sized.padBottom);
    left = Math.min(0, left);
    top = Math.min(0, top);
    targetW = Math.max(targetW, right - left);
    targetH = Math.max(targetH, bottom - top);
  }

  const transformed = applyCanvasRectTransform(
    frames,
    srcW,
    srcH,
    { left, top, width: targetW, height: targetH },
    'keep'
  );

  return {
    frames: transformed.frames,
    width: transformed.width,
    height: transformed.height,
    offsetX: transformed.offsetX,
    offsetY: transformed.offsetY,
    bounds,
    safetyMarginPct,
  };
}

/**
 * Automatically expands the canvas ONLY when an animation has pixels/vectors/shapes
 * extending beyond the current canvas boundaries (preserving existing canvas origin unless overflowing left/top).
 */
export function expandFramesIfAnimationOverflow(
  frames: Frame[],
  canvasW: number,
  canvasH: number,
  safetyMarginPct: number = 20,
  includeEdgeTouch: boolean = false
): {
  expanded: boolean;
  frames: Frame[];
  width: number;
  height: number;
  offsetX: number;
  offsetY: number;
  bounds: AnimationBoundingBoxResult;
} {
  const bounds = computeAnimationBoundingBox(frames, canvasW, canvasH);
  if (!bounds.hasContent) {
    return { expanded: false, frames, width: canvasW, height: canvasH, offsetX: 0, offsetY: 0, bounds };
  }

  const needExpand = bounds.hasOverflow || (includeEdgeTouch && bounds.touchesBoundary);
  if (!needExpand) {
    return { expanded: false, frames, width: canvasW, height: canvasH, offsetX: 0, offsetY: 0, bounds };
  }

  const padFrac = Math.max(0.05, Math.min(0.5, safetyMarginPct / 100));
  const padX = Math.max(4, Math.ceil(bounds.contentW * padFrac * 0.5));
  const padY = Math.max(4, Math.ceil(bounds.contentH * padFrac * 0.5));

  const left = bounds.minX < 0 || (includeEdgeTouch && bounds.minX <= 0) ? bounds.minX - padX : 0;
  const top = bounds.minY < 0 || (includeEdgeTouch && bounds.minY <= 0) ? bounds.minY - padY : 0;
  const right =
    bounds.maxX >= canvasW || (includeEdgeTouch && bounds.maxX >= canvasW - 1)
      ? bounds.maxX + 1 + padX
      : canvasW;
  const bottom =
    bounds.maxY >= canvasH || (includeEdgeTouch && bounds.maxY >= canvasH - 1)
      ? bounds.maxY + 1 + padY
      : canvasH;

  const targetW = Math.max(canvasW, right - left);
  const targetH = Math.max(canvasH, bottom - top);

  if (left === 0 && top === 0 && targetW === canvasW && targetH === canvasH) {
    return { expanded: false, frames, width: canvasW, height: canvasH, offsetX: 0, offsetY: 0, bounds };
  }

  const transformed = applyCanvasRectTransform(
    frames,
    canvasW,
    canvasH,
    { left, top, width: targetW, height: targetH },
    'keep'
  );

  return {
    expanded: true,
    frames: transformed.frames,
    width: transformed.width,
    height: transformed.height,
    offsetX: transformed.offsetX,
    offsetY: transformed.offsetY,
    bounds,
  };
}

