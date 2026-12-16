import { FxFillMode } from '../types';
import { cloneFxGrid, createBlankFxGrid } from './fxLabSuiteEngine';

export interface FxManualSelection {
  active: boolean;
  kind: 'rect' | 'ellipse' | 'lasso';
  mask: boolean[][];
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
}

export type FxTransformAction =
  | 'flip_h'
  | 'flip_v'
  | 'rotate_cw'
  | 'rotate_ccw'
  | 'rotate_180'
  | 'scale_up'
  | 'scale_down'
  | 'nudge_up'
  | 'nudge_down'
  | 'nudge_left'
  | 'nudge_right';

function hexToRgbTuple(hex: string | null): [number, number, number, number] {
  if (!hex) return [0, 0, 0, 0];
  let clean = hex.trim().replace('#', '');
  if (clean.length === 3) {
    clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
  }
  if (clean.length !== 6) return [0, 0, 0, 255];
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  return [r, g, b, 255];
}

function colorsMatch(
  a: string | null,
  b: string | null,
  maxDistRatio: number
): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  if (a.toLowerCase() === b.toLowerCase()) return true;
  if (maxDistRatio <= 0) return false;
  const [r1, g1, b1] = hexToRgbTuple(a);
  const [r2, g2, b2] = hexToRgbTuple(b);
  const dist = Math.hypot(r1 - r2, g1 - g2, b1 - b2);
  return dist / 441.673 <= maxDistRatio;
}

export function createBlankSelectionMask(w: number, h: number): boolean[][] {
  return Array.from({ length: h }, () => Array<boolean>(w).fill(false));
}

function finalizeSelectionMask(
  w: number,
  h: number,
  mask: boolean[][],
  kind: FxManualSelection['kind']
): FxManualSelection | null {
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (mask[y]?.[x]) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return null;
  return {
    active: true,
    kind,
    mask,
    bounds: { minX, minY, maxX, maxY },
  };
}

export function createRectSelectionMask(
  w: number,
  h: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): FxManualSelection | null {
  const minX = Math.max(0, Math.min(w - 1, Math.min(x0, x1)));
  const maxX = Math.max(0, Math.min(w - 1, Math.max(x0, x1)));
  const minY = Math.max(0, Math.min(h - 1, Math.min(y0, y1)));
  const maxY = Math.max(0, Math.min(h - 1, Math.max(y0, y1)));
  const mask = createBlankSelectionMask(w, h);
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      mask[y][x] = true;
    }
  }
  return finalizeSelectionMask(w, h, mask, 'rect');
}

export function createEllipseSelectionMask(
  w: number,
  h: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): FxManualSelection | null {
  const minX = Math.max(0, Math.min(w - 1, Math.min(x0, x1)));
  const maxX = Math.max(0, Math.min(w - 1, Math.max(x0, x1)));
  const minY = Math.max(0, Math.min(h - 1, Math.min(y0, y1)));
  const maxY = Math.max(0, Math.min(h - 1, Math.max(y0, y1)));
  const rx = Math.max(0.5, (maxX - minX + 1) / 2);
  const ry = Math.max(0.5, (maxY - minY + 1) / 2);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  const mask = createBlankSelectionMask(w, h);
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      if (nx * nx + ny * ny <= 1.04) {
        mask[y][x] = true;
      }
    }
  }
  return finalizeSelectionMask(w, h, mask, 'ellipse');
}

export function createLassoSelectionMask(
  w: number,
  h: number,
  points: { x: number; y: number }[]
): FxManualSelection | null {
  if (!points || points.length < 3) return null;
  const mask = createBlankSelectionMask(w, h);
  const n = points.length;

  for (let y = 0; y < h; y++) {
    const py = y + 0.5;
    const intersections: number[] = [];
    for (let i = 0; i < n; i++) {
      const p1 = points[i];
      const p2 = points[(i + 1) % n];
      const y1 = p1.y + 0.5;
      const y2 = p2.y + 0.5;
      if ((y1 <= py && y2 > py) || (y2 <= py && y1 > py)) {
        const t = (py - y1) / (y2 - y1);
        intersections.push(p1.x + 0.5 + t * (p2.x - p1.x));
      }
    }
    intersections.sort((a, b) => a - b);
    for (let i = 0; i + 1 < intersections.length; i += 2) {
      const sx = Math.max(0, Math.floor(intersections[i]));
      const ex = Math.min(w - 1, Math.floor(intersections[i + 1]));
      for (let x = sx; x <= ex; x++) {
        mask[y][x] = true;
      }
    }
  }

  for (const pt of points) {
    const px = Math.max(0, Math.min(w - 1, Math.round(pt.x)));
    const py = Math.max(0, Math.min(h - 1, Math.round(pt.y)));
    mask[py][px] = true;
  }

  return finalizeSelectionMask(w, h, mask, 'lasso');
}

export function fillFxGrid(
  grid: (string | null)[][],
  startX: number,
  startY: number,
  fillColor: string,
  mode: FxFillMode,
  tolerance: number,
  selection?: FxManualSelection | null
): (string | null)[][] {
  const h = grid.length;
  const w = grid[0]?.length || 0;
  if (w === 0 || h === 0) return cloneFxGrid(grid);
  if (startX < 0 || startX >= w || startY < 0 || startY >= h) return cloneFxGrid(grid);
  if (selection?.active && !selection.mask[startY]?.[startX]) {
    return cloneFxGrid(grid);
  }

  const out = cloneFxGrid(grid);
  const target = out[startY][startX];
  const distRatio =
    mode === 'normal'
      ? 0
      : Math.max(0, Math.min(1, (tolerance || 0) / 100));

  if (target && target.toLowerCase() === fillColor.toLowerCase() && distRatio === 0) {
    return out;
  }

  if (mode === 'by_color' || mode === 'global') {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (selection?.active && !selection.mask[y]?.[x]) continue;
        if (mode === 'global' && !target && !out[y][x]) {
          out[y][x] = fillColor;
        } else if (colorsMatch(out[y][x], target, mode === 'global' ? Math.max(distRatio, 0.08) : distRatio)) {
          out[y][x] = fillColor;
        }
      }
    }
    return out;
  }

  // Flood fill ('normal', 'tolerance', 'contiguous')
  const effectiveRatio = mode === 'contiguous' ? Math.max(0.04, distRatio) : distRatio;
  const visited = new Uint8Array(w * h);
  const stack: number[] = [startY * w + startX];

  while (stack.length > 0) {
    const idx = stack.pop()!;
    if (visited[idx]) continue;
    visited[idx] = 1;

    const x = idx % w;
    const y = Math.floor(idx / w);
    if (selection?.active && !selection.mask[y]?.[x]) continue;

    if (!colorsMatch(out[y][x], target, effectiveRatio)) continue;
    out[y][x] = fillColor;

    if (x > 0) stack.push(idx - 1);
    if (x < w - 1) stack.push(idx + 1);
    if (y > 0) stack.push(idx - w);
    if (y < h - 1) stack.push(idx + w);
  }

  return out;
}

export function moveFxGridSelection(
  grid: (string | null)[][],
  dx: number,
  dy: number,
  selection?: FxManualSelection | null
): { grid: (string | null)[][]; selection: FxManualSelection | null } {
  const h = grid.length;
  const w = grid[0]?.length || 0;
  const rdx = Math.round(dx);
  const rdy = Math.round(dy);
  if (rdx === 0 && rdy === 0) {
    return { grid: cloneFxGrid(grid), selection: selection || null };
  }

  if (selection?.active) {
    const out = cloneFxGrid(grid);
    const nextMask = createBlankSelectionMask(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (selection.mask[y]?.[x]) out[y][x] = null;
      }
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!selection.mask[y]?.[x]) continue;
        const nx = x + rdx;
        const ny = y + rdy;
        if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
          nextMask[ny][nx] = true;
          if (grid[y][x] !== null) {
            out[ny][nx] = grid[y][x];
          }
        }
      }
    }
    return {
      grid: out,
      selection: finalizeSelectionMask(w, h, nextMask, selection.kind),
    };
  }

  const out = createBlankFxGrid(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const nx = x + rdx;
      const ny = y + rdy;
      if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
        out[ny][nx] = grid[y][x];
      }
    }
  }
  return { grid: out, selection: null };
}

function getEffectiveFxBounds(
  grid: (string | null)[][],
  selection?: FxManualSelection | null
): { minX: number; minY: number; maxX: number; maxY: number; empty: boolean } {
  const h = grid.length;
  const w = grid[0]?.length || 0;
  if (selection?.active) {
    return { ...selection.bounds, empty: false };
  }
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (grid[y]?.[x]) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return { minX: 0, minY: 0, maxX: 0, maxY: 0, empty: true };
  return { minX, minY, maxX, maxY, empty: false };
}

export function transformFxGrid(
  grid: (string | null)[][],
  action: FxTransformAction,
  selection?: FxManualSelection | null
): { grid: (string | null)[][]; selection: FxManualSelection | null } {
  if (action === 'nudge_up') return moveFxGridSelection(grid, 0, -1, selection);
  if (action === 'nudge_down') return moveFxGridSelection(grid, 0, 1, selection);
  if (action === 'nudge_left') return moveFxGridSelection(grid, -1, 0, selection);
  if (action === 'nudge_right') return moveFxGridSelection(grid, 1, 0, selection);

  const h = grid.length;
  const w = grid[0]?.length || 0;
  const b = getEffectiveFxBounds(grid, selection);
  if (b.empty) return { grid: cloneFxGrid(grid), selection: selection || null };

  const out = cloneFxGrid(grid);
  const nextMask = selection?.active ? createBlankSelectionMask(w, h) : null;

  // Clear source masked pixels first
  for (let y = b.minY; y <= b.maxY; y++) {
    for (let x = b.minX; x <= b.maxX; x++) {
      if (!selection?.active || selection.mask[y]?.[x]) {
        out[y][x] = null;
      }
    }
  }

  if (action === 'flip_h' || action === 'flip_v') {
    for (let y = b.minY; y <= b.maxY; y++) {
      for (let x = b.minX; x <= b.maxX; x++) {
        if (selection?.active && !selection.mask[y]?.[x]) continue;
        const tx = action === 'flip_h' ? b.minX + (b.maxX - x) : x;
        const ty = action === 'flip_v' ? b.minY + (b.maxY - y) : y;
        if (tx >= 0 && tx < w && ty >= 0 && ty < h) {
          out[ty][tx] = grid[y][x];
          if (nextMask) nextMask[ty][tx] = true;
        }
      }
    }
    return {
      grid: out,
      selection: nextMask && selection ? finalizeSelectionMask(w, h, nextMask, selection.kind) : selection || null,
    };
  }

  const cx = (b.minX + b.maxX) / 2;
  const cy = (b.minY + b.maxY) / 2;

  if (action === 'rotate_180') {
    for (let y = b.minY; y <= b.maxY; y++) {
      for (let x = b.minX; x <= b.maxX; x++) {
        if (selection?.active && !selection.mask[y]?.[x]) continue;
        const tx = b.minX + (b.maxX - x);
        const ty = b.minY + (b.maxY - y);
        if (tx >= 0 && tx < w && ty >= 0 && ty < h) {
          out[ty][tx] = grid[y][x];
          if (nextMask) nextMask[ty][tx] = true;
        }
      }
    }
    return {
      grid: out,
      selection: nextMask && selection ? finalizeSelectionMask(w, h, nextMask, selection.kind) : selection || null,
    };
  }

  if (action === 'rotate_cw' || action === 'rotate_ccw') {
    const bw = b.maxX - b.minX + 1;
    const bh = b.maxY - b.minY + 1;
    // Target box has swapped width/height centered around (cx, cy)
    const dstMinX = Math.round(cx - bh / 2);
    const dstMaxX = dstMinX + bh - 1;
    const dstMinY = Math.round(cy - bw / 2);
    const dstMaxY = dstMinY + bw - 1;

    for (let ty = dstMinY; ty <= dstMaxY; ty++) {
      for (let tx = dstMinX; tx <= dstMaxX; tx++) {
        if (tx < 0 || tx >= w || ty < 0 || ty >= h) continue;
        const u = tx - dstMinX;
        const v = ty - dstMinY;
        const sx = action === 'rotate_cw' ? b.minX + v : b.maxX - v;
        const sy = action === 'rotate_cw' ? b.maxY - u : b.minY + u;
        if (sx < b.minX || sx > b.maxX || sy < b.minY || sy > b.maxY) continue;
        if (selection?.active && !selection.mask[sy]?.[sx]) continue;
        const col = grid[sy]?.[sx];
        if (col) out[ty][tx] = col;
        if (nextMask) nextMask[ty][tx] = true;
      }
    }
    return {
      grid: out,
      selection: nextMask && selection ? finalizeSelectionMask(w, h, nextMask, selection.kind) : selection || null,
    };
  }

  // Uniform Scale Up / Down around centroid
  const scaleFactor = action === 'scale_up' ? 1.15 : 0.87;
  const bw = b.maxX - b.minX + 1;
  const bh = b.maxY - b.minY + 1;
  const newHalfW = Math.ceil((bw * scaleFactor) / 2) + 1;
  const newHalfH = Math.ceil((bh * scaleFactor) / 2) + 1;
  const scanMinX = Math.max(0, Math.floor(cx - newHalfW));
  const scanMaxX = Math.min(w - 1, Math.ceil(cx + newHalfW));
  const scanMinY = Math.max(0, Math.floor(cy - newHalfH));
  const scanMaxY = Math.min(h - 1, Math.ceil(cy + newHalfH));

  for (let ty = scanMinY; ty <= scanMaxY; ty++) {
    for (let tx = scanMinX; tx <= scanMaxX; tx++) {
      const sx = Math.round(cx + (tx - cx) / scaleFactor);
      const sy = Math.round(cy + (ty - cy) / scaleFactor);
      if (sx < b.minX || sx > b.maxX || sy < b.minY || sy > b.maxY) continue;
      if (selection?.active && !selection.mask[sy]?.[sx]) continue;
      const col = grid[sy]?.[sx];
      if (col) out[ty][tx] = col;
      if (nextMask) nextMask[ty][tx] = true;
    }
  }

  return {
    grid: out,
    selection: nextMask && selection ? finalizeSelectionMask(w, h, nextMask, selection.kind) : selection || null,
  };
}

export function extractFxGridQuickColors(
  grid: (string | null)[][],
  maxColors: number = 12
): string[] {
  const counts = new Map<string, number>();
  for (const row of grid) {
    if (!row) continue;
    for (const c of row) {
      if (!c) continue;
      const key = c.toLowerCase();
      counts.set(key, (counts.get(key) || 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxColors)
    .map(([col]) => col);
}
