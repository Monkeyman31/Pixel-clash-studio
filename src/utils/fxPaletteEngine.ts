import {
  Frame,
  FxCustomPaletteEntry,
  FxPaletteHistoryEntry,
  FxPaletteMode,
  FxPalettePolicyConfig,
  FxPresetPaletteId,
  LayerGroup,
} from '../types';

export interface StudioPaletteContext {
  projectPalette: string[];
  characterPalette: string[];
  stagePalette: string[];
}

export function createDefaultPalettePolicy(): FxPalettePolicyConfig {
  return {
    conserveCurrentPalette: true,
    inheritProjectPalette: false,
    mode: 'adapt',
    customSource: 'project',
    customColors: ['#ffffff', '#fde047', '#f97316', '#9a3412'],
    originalPalette: [],
    paletteHistory: [],
    activeHistoryId: undefined,
  };
}

export function normalizeHex(hex: string): string | null {
  const clean = hex.trim().toLowerCase();
  if (!clean) return null;
  const raw = clean.startsWith('#') ? clean.slice(1) : clean;
  if (raw.length === 3 && /^[0-9a-f]{3}$/.test(raw)) {
    return `#${raw[0]}${raw[0]}${raw[1]}${raw[1]}${raw[2]}${raw[2]}`;
  }
  if (raw.length === 6 && /^[0-9a-f]{6}$/.test(raw)) {
    return `#${raw}`;
  }
  if (raw.length === 8 && /^[0-9a-f]{8}$/.test(raw)) {
    return `#${raw.slice(0, 6)}`;
  }
  return null;
}

export function parseHexRgb(hex: string): [number, number, number] {
  const norm = normalizeHex(hex) || '#94a3b8';
  const num = parseInt(norm.slice(1), 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function toHexRgb(r: number, g: number, b: number): string {
  const c = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [c(r), c(g), c(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

export function colorLuminance(hex: string): number {
  const [r, g, b] = parseHexRgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h /= 6;
  }
  return [h, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s <= 0.001) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, h) * 255),
    Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
  ];
}

export function dedupePaletteColors(colors: string[], maxColors: number = 28): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of colors) {
    const norm = normalizeHex(raw);
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    out.push(norm);
    if (out.length >= maxColors) break;
  }
  return out;
}

/**
 * Stratified palette ranking: prevents high-pixel-count midtones from crowding out
 * critical shadow anchors, highlights, or vibrant accent sparks.
 * Always returns colors sorted from brightest to darkest.
 */
function rankBalancedPaletteFromFreq(
  freq: Map<string, number>,
  maxColors: number
): string[] {
  if (freq.size === 0) return [];
  const entries = Array.from(freq.entries()).map(([hex, count]) => {
    const [r, g, b] = parseHexRgb(hex);
    const [, sat, light] = rgbToHsl(r, g, b);
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return { hex, count, lum, sat, light };
  });

  if (entries.length <= maxColors) {
    return entries
      .sort((a, b) => b.lum - a.lum)
      .map((e) => e.hex);
  }

  const chosen = new Set<string>();
  const pick = (hex: string | undefined) => {
    if (hex && chosen.size < maxColors) chosen.add(hex);
  };

  // 1. Guarantee 1 representative per luminance band so contrast & shadows/highlights never vanish
  const bands: [number, number][] = [
    [0.84, 1.01], // Highlight / core
    [0.62, 0.84], // Light
    [0.40, 0.62], // Midtone
    [0.20, 0.40], // Shadow
    [0.0, 0.20],  // Deep / outline
  ];
  for (const [minL, maxL] of bands) {
    const inBand = entries
      .filter((e) => e.lum >= minL && e.lum < maxL)
      .sort((a, b) => b.count - a.count);
    pick(inBand[0]?.hex);
  }

  // 2. Guarantee top distinct saturated accents (if any) so key accent sparks aren't dropped
  const accents = entries
    .filter((e) => e.sat >= 0.35 && e.lum > 0.14 && e.lum < 0.94)
    .sort((a, b) => b.count * (0.6 + b.sat) - a.count * (0.6 + a.sat));
  for (let i = 0; i < Math.min(3, accents.length); i++) {
    pick(accents[i].hex);
  }

  // 3. Fill remaining slots by overall frequency
  const byFreq = [...entries].sort((a, b) => b.count - a.count);
  for (const e of byFreq) {
    if (chosen.size >= maxColors) break;
    pick(e.hex);
  }

  return Array.from(chosen).sort((a, b) => colorLuminance(b) - colorLuminance(a));
}

/**
 * Extracts balanced unique colors from a pixel grid, sorted brightest -> darkest
 * while keeping shadow, midtone, highlight, and accent contrast intact.
 */
export function extractGridPalette(
  grid: (string | null)[][] | null | undefined,
  maxColors: number = 24
): string[] {
  if (!grid || grid.length === 0) return [];
  const freq = new Map<string, number>();
  for (let y = 0; y < grid.length; y++) {
    const row = grid[y];
    if (!row) continue;
    for (let x = 0; x < row.length; x++) {
      const c = row[x];
      if (!c) continue;
      const norm = normalizeHex(c);
      if (!norm) continue;
      freq.set(norm, (freq.get(norm) || 0) + 1);
    }
  }
  return rankBalancedPaletteFromFreq(freq, maxColors);
}

export function extractSequencePalette(
  grids: ((string | null)[][] | null | undefined)[],
  maxColors: number = 24
): string[] {
  const freq = new Map<string, number>();
  for (const grid of grids) {
    if (!grid) continue;
    for (let y = 0; y < grid.length; y++) {
      const row = grid[y];
      if (!row) continue;
      for (let x = 0; x < row.length; x++) {
        const c = row[x];
        if (!c) continue;
        const norm = normalizeHex(c);
        if (!norm) continue;
        freq.set(norm, (freq.get(norm) || 0) + 1);
      }
    }
  }
  return rankBalancedPaletteFromFreq(freq, maxColors);
}

/**
 * Extracts dominant palettes separated by Project, Character (Fighter/Sprite layers), and Stage (Parallax/Tiles/Background layers).
 */
export function extractStudioPalettes(opts: {
  frames: Frame[];
  activeFrameIndex: number;
  layerGroups?: LayerGroup[];
  activePaletteColors?: string[];
}): StudioPaletteContext {
  const frame = opts.frames[opts.activeFrameIndex] || opts.frames[0];
  const groupNameMap = new Map<string, string>();
  for (const g of opts.layerGroups || []) {
    groupNameMap.set(g.id, g.name.toLowerCase());
  }

  const stageFreq = new Map<string, number>();
  const charFreq = new Map<string, number>();
  const allFreq = new Map<string, number>();

  if (frame?.layers) {
    for (const layer of frame.layers) {
      if (!layer.visible || layer.layerType === 'reference' || Boolean(layer.referenceConfig)) continue;
      const lowerName = (layer.name || '').toLowerCase();
      const groupName = layer.groupId ? groupNameMap.get(layer.groupId) || '' : '';
      const isStageLayer =
        Boolean(layer.stageRole) ||
        /escenario|stage|fondo|background|tiles|parallax|suelo|cielo|decoraci|capa_base/.test(
          `${lowerName} ${groupName}`
        );

      const pixels = layer.pixels;
      if (!pixels) continue;
      for (let y = 0; y < pixels.length; y++) {
        const row = pixels[y];
        if (!row) continue;
        const stride = pixels.length > 160 ? 2 : 1;
        if (y % stride !== 0) continue;
        for (let x = 0; x < row.length; x += stride) {
          const c = row[x];
          if (!c) continue;
          const norm = normalizeHex(c);
          if (!norm) continue;
          allFreq.set(norm, (allFreq.get(norm) || 0) + 1);
          if (isStageLayer) {
            stageFreq.set(norm, (stageFreq.get(norm) || 0) + 1);
          } else {
            charFreq.set(norm, (charFreq.get(norm) || 0) + 1);
          }
        }
      }
    }
  }

  const rankMap = (map: Map<string, number>, fallback: string[], limit: number) => {
    if (map.size === 0) return dedupePaletteColors(fallback, limit);
    return rankBalancedPaletteFromFreq(map, limit);
  };

  const baseActive = dedupePaletteColors(opts.activePaletteColors || [], 20);
  const projectPalette = rankMap(allFreq, baseActive, 20);
  const characterPalette = rankMap(charFreq, projectPalette.length > 0 ? projectPalette : baseActive, 16);
  const stagePalette = rankMap(stageFreq, projectPalette.length > 0 ? projectPalette : baseActive, 16);

  return {
    projectPalette,
    characterPalette,
    stagePalette,
  };
}

/**
 * Resolves the active FX Palette Policy, target palette hex list, and readable label.
 */
export function resolveEffectiveFxPalette(opts: {
  policy?: FxPalettePolicyConfig;
  sourceGrid?: (string | null)[][] | null;
  materialPalette?: string[];
  studioPalettes?: StudioPaletteContext;
  fallbackActivePalette?: string[];
}): {
  active: boolean;
  effectiveMode: FxPaletteMode;
  palette: string[];
  sourceLabel: string;
} {
  const policy = opts.policy || createDefaultPalettePolicy();
  const studio: StudioPaletteContext = opts.studioPalettes || {
    projectPalette: dedupePaletteColors(opts.fallbackActivePalette || [], 20),
    characterPalette: dedupePaletteColors(opts.fallbackActivePalette || [], 16),
    stagePalette: dedupePaletteColors(opts.fallbackActivePalette || [], 16),
  };

  const isEnabled =
    policy.conserveCurrentPalette ||
    policy.inheritProjectPalette ||
    policy.mode !== 'free';

  if (!isEnabled) {
    return {
      active: false,
      effectiveMode: 'free',
      palette: [],
      sourceLabel: 'Paleta libre',
    };
  }

  let effectiveMode: FxPaletteMode = policy.mode;
  if (effectiveMode === 'free') {
    effectiveMode = 'adapt';
  }

  let rawTarget: string[] = [];
  let sourceLabel = 'Paleta actual del FX';

  if (policy.mode === 'custom') {
    switch (policy.customSource) {
      case 'character':
        rawTarget = studio.characterPalette.length > 0 ? studio.characterPalette : studio.projectPalette;
        sourceLabel = 'Paleta de personaje';
        break;
      case 'stage':
        rawTarget = studio.stagePalette.length > 0 ? studio.stagePalette : studio.projectPalette;
        sourceLabel = 'Paleta de escenario';
        break;
      case 'custom_list': {
        rawTarget = policy.customColors;
        const presetMatch = FX_PRESET_PALETTES.find((p) => p.id === policy.selectedPresetId);
        sourceLabel = presetMatch ? `Paleta ${presetMatch.label}` : 'Paleta personalizada';
        break;
      }
      case 'project':
      default:
        rawTarget = studio.projectPalette;
        sourceLabel = 'Paleta del proyecto';
        break;
    }
  } else {
    const sourceExtracted = extractGridPalette(opts.sourceGrid, 28);
    const savedOriginal = dedupePaletteColors(policy.originalPalette || [], 28);
    const baseMaterial = opts.materialPalette || [];
    const primaryFxColors =
      policy.conserveCurrentPalette && savedOriginal.length > 0
        ? savedOriginal
        : sourceExtracted.length > 0
        ? sourceExtracted
        : savedOriginal.length > 0
        ? savedOriginal
        : baseMaterial;

    if (policy.conserveCurrentPalette && policy.inheritProjectPalette) {
      rawTarget = [...primaryFxColors, ...studio.projectPalette];
      sourceLabel = 'FX actual + Proyecto';
    } else if (policy.inheritProjectPalette) {
      rawTarget = studio.projectPalette.length > 0 ? studio.projectPalette : primaryFxColors;
      sourceLabel = 'Heredada del proyecto';
    } else {
      rawTarget = primaryFxColors;
      sourceLabel =
        savedOriginal.length > 0 || sourceExtracted.length > 0
          ? 'Paleta Original'
          : 'Paleta del material base';
    }
  }

  let resolved = dedupePaletteColors(rawTarget, 28);
  if (resolved.length === 0) {
    resolved = dedupePaletteColors(
      [
        ...(opts.materialPalette || []),
        ...(opts.fallbackActivePalette || []),
        '#ffffff',
        '#94a3b8',
        '#334155',
      ],
      28
    );
  }
  resolved.sort((a, b) => colorLuminance(b) - colorLuminance(a));

  return {
    active: true,
    effectiveMode,
    palette: resolved,
    sourceLabel,
  };
}

/**
 * Finds the nearest color in targetPalette using weighted perceptual RGB + luminance distance.
 */
export function findNearestPaletteColor(hex: string, targetPalette: string[]): string {
  if (targetPalette.length === 0) return hex;
  const normInput = normalizeHex(hex);
  if (normInput && targetPalette.includes(normInput)) return normInput;

  const [r, g, b] = parseHexRgb(hex);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  let best = targetPalette[0];
  let bestScore = Infinity;

  for (let i = 0; i < targetPalette.length; i++) {
    const cand = targetPalette[i];
    const [cr, cg, cb] = parseHexRgb(cand);
    const cLum = (0.299 * cr + 0.587 * cg + 0.114 * cb) / 255;
    const dr = r - cr;
    const dg = g - cg;
    const db = b - cb;
    const lumDiff = (lum - cLum) * 255;
    const score = dr * dr * 0.28 + dg * dg * 0.52 + db * db * 0.2 + lumDiff * lumDiff * 0.95;
    if (score < bestScore) {
      bestScore = score;
      best = cand;
    }
  }
  return best;
}

/**
 * Picks a color from targetPalette aligned to luminance/role WITHOUT oversaturating
 * or destroying existing colors:
 * - If hex already exists in targetPalette -> returns exact original hex untouched.
 * - 'strict' / 'custom' -> zero new colors; returns closest palette entry.
 * - 'adapt' -> gentle tonal adaptation anchored to targetPalette without boosting saturation.
 */
export function conserveColorHex(
  hex: string,
  targetPalette: string[],
  mode: FxPaletteMode
): string {
  if (mode === 'free' || targetPalette.length === 0) return hex;
  const normInput = normalizeHex(hex);
  if (normInput && targetPalette.includes(normInput)) {
    return normInput;
  }
  if (mode === 'strict' || mode === 'custom') {
    return findNearestPaletteColor(hex, targetPalette);
  }

  // 'adapt': anchor to luminance match, gently align hue without oversaturating
  const [r, g, b] = parseHexRgb(hex);
  const srcLum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  const [, srcS] = rgbToHsl(r, g, b);

  let lumMatch = targetPalette[0];
  let bestLumDist = Infinity;
  for (let i = 0; i < targetPalette.length; i++) {
    const cand = targetPalette[i];
    const d = Math.abs(colorLuminance(cand) - srcLum);
    if (d < bestLumDist) {
      bestLumDist = d;
      lumMatch = cand;
    }
  }

  // If the anchor is already very close in luminance & saturation, snap directly to keep palette crisp
  const [tr, tg, tb] = parseHexRgb(lumMatch);
  const [th, ts, tl] = rgbToHsl(tr, tg, tb);
  if (bestLumDist < 0.045 && Math.abs(ts - srcS) < 0.12) {
    return lumMatch;
  }

  const blendedL = Math.max(0.04, Math.min(0.97, tl * 0.56 + srcLum * 0.44));
  // Never push saturation higher than the palette anchor + 0.05 (prevents neon oversaturation!)
  const maxAllowedSat = Math.min(0.95, Math.max(ts, Math.min(ts + 0.05, srcS)));
  const blendedS =
    ts < 0.08
      ? Math.min(0.1, ts * 0.8 + srcS * 0.2)
      : Math.max(0, Math.min(maxAllowedSat, ts * 0.88 + srcS * 0.12));
  const [ar, ag, ab] = hslToRgb(th, blendedS, blendedL);
  return toHexRgb(ar, ag, ab);
}

/**
 * Maps an added modifier's role ('highlight' | 'mid' | 'shadow' | 'deep') onto the active palette's
 * luminance ramp so modifiers (Musgo, Cristales, Agua, Lava, etc.) preserve lights, shadows, and contrast
 * instead of collapsing to a single dominant color.
 */
export function conserveModifierRoleColor(
  rawHex: string,
  role: 'highlight' | 'mid' | 'shadow' | 'deep',
  targetPalette: string[],
  mode: FxPaletteMode
): string {
  if (mode === 'free' || targetPalette.length === 0) return rawHex;
  const sorted = [...targetPalette].sort((a, b) => colorLuminance(b) - colorLuminance(a));
  const lastIdx = sorted.length - 1;
  if (sorted.length === 1) return sorted[0];

  let slotRatio = 0.5;
  if (role === 'highlight') slotRatio = 0.08;
  else if (role === 'mid') slotRatio = 0.38;
  else if (role === 'shadow') slotRatio = 0.68;
  else slotRatio = 0.94;

  const idx = Math.max(0, Math.min(lastIdx, Math.round(slotRatio * lastIdx)));
  const anchor = sorted[idx];

  if (mode === 'strict' || mode === 'custom') {
    return anchor;
  }

  // 'adapt': subtle tint nudge toward rawHex only within safe non-oversaturated bounds
  const [ar, ag, ab] = parseHexRgb(anchor);
  const [rr, rg, rb] = parseHexRgb(rawHex);
  const [, anchorS, anchorL] = rgbToHsl(ar, ag, ab);
  const [rawH, rawS] = rgbToHsl(rr, rg, rb);
  const [anchorH] = rgbToHsl(ar, ag, ab);

  // Subtle 14% tint shift only if rawHex has distinct hue; keep anchor lightness & saturation dominant
  const hueDiff = Math.abs(rawH - anchorH);
  const circularHueDist = Math.min(hueDiff, 1 - hueDiff);
  if (rawS < 0.08 || circularHueDist < 0.03) return anchor;

  const mixR = ar * 0.86 + rr * 0.14;
  const mixG = ag * 0.86 + rg * 0.14;
  const mixB = ab * 0.86 + rb * 0.14;
  const [mh, ms] = rgbToHsl(mixR, mixG, mixB);
  const cappedS = Math.min(Math.max(anchorS + 0.06, 0.12), ms);
  const [fr, fg, fb] = hslToRgb(mh, cappedS, anchorL);
  return toHexRgb(fr, fg, fb);
}

/**
 * Conserves/quantizes a full pixel grid cleanly using a per-color cache.
 * Any pixel already in targetPalette stays untouched.
 */
export function applyPaletteConservationToGrid(
  grid: (string | null)[][],
  targetPalette: string[],
  mode: FxPaletteMode
): (string | null)[][] {
  if (mode === 'free' || targetPalette.length === 0 || !grid || grid.length === 0) {
    return grid;
  }
  const cache = new Map<string, string>();
  return grid.map((row) =>
    row.map((cell) => {
      if (!cell) return null;
      let mapped = cache.get(cell);
      if (!mapped) {
        mapped = conserveColorHex(cell, targetPalette, mode);
        cache.set(cell, mapped);
      }
      return mapped;
    })
  );
}

export function palettesEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if ((normalizeHex(a[i]) || a[i]) !== (normalizeHex(b[i]) || b[i])) return false;
  }
  return true;
}

export function buildPaletteHistoryEntry(
  kind: FxPaletteHistoryEntry['kind'],
  label: string,
  colors: string[],
  mode: FxPaletteMode
): FxPaletteHistoryEntry {
  return {
    id: `pal-${kind}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    kind,
    label,
    colors: dedupePaletteColors(colors, 28),
    mode,
    createdAt: Date.now(),
  };
}

// =========================================================
// 18 PRE-BUILT FX PALETTE PRESETS + PERSONAL PALETTE LIBRARY
// =========================================================
export interface FxPresetPaletteDef {
  id: FxPresetPaletteId;
  label: string;
  group: 'Clásico / Consolas' | 'Arcade / Fighting' | 'Elemental / Anime';
  desc: string;
  colors: string[];
}

export const FX_PRESET_PALETTES: FxPresetPaletteDef[] = [
  {
    id: 'pixel_art_clasico',
    label: 'Pixel Art Clásico',
    group: 'Clásico / Consolas',
    desc: 'Equilibrio clásico de alto contraste para VFX pixel art versátil',
    colors: ['#ffffff', '#fde047', '#f97316', '#ef4444', '#38bdf8', '#2563eb', '#475569', '#0f172a'],
  },
  {
    id: 'nes',
    label: 'NES',
    group: 'Clásico / Consolas',
    desc: 'Tonos icónicos de 8 bits con cortes nítidos y negro puro',
    colors: ['#fcfcfc', '#f8d878', '#f87858', '#d82800', '#3cbcfc', '#0058f8', '#00a800', '#000000'],
  },
  {
    id: 'game_boy',
    label: 'Game Boy',
    group: 'Clásico / Consolas',
    desc: 'Monocromo verde oliva clásico de 4 niveles',
    colors: ['#e0f8d0', '#88c070', '#346856', '#081820'],
  },
  {
    id: 'snes',
    label: 'SNES',
    group: 'Clásico / Consolas',
    desc: 'Degradados cálidos y saturación rica de 16 bits',
    colors: ['#fffbeb', '#fcd34d', '#fb923c', '#dc2626', '#67e8f9', '#3b82f6', '#7e22ce', '#18181b'],
  },
  {
    id: 'genesis',
    label: 'Genesis',
    group: 'Clásico / Consolas',
    desc: 'Contraste marcado y cian/naranja característico de Sega 16-bit',
    colors: ['#ffffff', '#fef08a', '#f97316', '#991b1b', '#22d3ee', '#1d4ed8', '#6b21a8', '#090d16'],
  },
  {
    id: 'cps1',
    label: 'CPS1',
    group: 'Arcade / Fighting',
    desc: 'Rampa arcade de finales de los 80 / inicios de los 90',
    colors: ['#fff7ed', '#fde047', '#f97316', '#b91c1c', '#7dd3fc', '#1d4ed8', '#334155', '#09090b'],
  },
  {
    id: 'cps2',
    label: 'CPS2',
    group: 'Arcade / Fighting',
    desc: 'Colores vibrantes Capcom arcade para slashes, chispas e impactos',
    colors: ['#ffffff', '#fef08a', '#fb923c', '#ef4444', '#67e8f9', '#0284c7', '#c026d3', '#111827'],
  },
  {
    id: 'neo_geo',
    label: 'Neo Geo',
    group: 'Arcade / Fighting',
    desc: 'Arcade SNK de alto contraste y luces incisivas',
    colors: ['#ffffff', '#fde68a', '#f59e0b', '#dc2626', '#38bdf8', '#1e40af', '#475569', '#090a0f'],
  },
  {
    id: 'metal_slug',
    label: 'Metal Slug',
    group: 'Arcade / Fighting',
    desc: 'Explosiones densas, pólvora, bronce y llamas cálidas SNK',
    colors: ['#fffbeb', '#fde047', '#f97316', '#991b1b', '#a8a29e', '#57534e', '#292524', '#0c0a09'],
  },
  {
    id: 'kof',
    label: 'KOF',
    group: 'Arcade / Fighting',
    desc: 'Energía ígnea, violeta y cian intenso estilo King of Fighters',
    colors: ['#ffffff', '#fef08a', '#f97316', '#c026d3', '#38bdf8', '#1d4ed8', '#312e81', '#090d16'],
  },
  {
    id: 'garou',
    label: 'Garou',
    group: 'Arcade / Fighting',
    desc: 'Estética refinada de luces cálidas y sombras profundas',
    colors: ['#fffbeb', '#fcd34d', '#ea580c', '#7c2d12', '#7dd3fc', '#0369a1', '#334155', '#0b0f19'],
  },
  {
    id: 'darkstalkers',
    label: 'Darkstalkers',
    group: 'Arcade / Fighting',
    desc: 'Neón sobrenatural violeta, magenta y cian fantasmagórico',
    colors: ['#ffffff', '#f0abfc', '#c026d3', '#6b21a8', '#67e8f9', '#0284c7', '#311042', '#0a0612'],
  },
  {
    id: 'guilty_gear',
    label: 'Guilty Gear',
    group: 'Arcade / Fighting',
    desc: 'Trazos anime agresivos con alto brillo y sombras negras',
    colors: ['#ffffff', '#fef08a', '#f43f5e', '#9f1239', '#22d3ee', '#2563eb', '#1e1b4b', '#05070d'],
  },
  {
    id: 'anime',
    label: 'Anime',
    group: 'Elemental / Anime',
    desc: 'Cel shading limpio con cortes de luz y acentos vibrantes',
    colors: ['#ffffff', '#bae6fd', '#38bdf8', '#0284c7', '#fde047', '#f97316', '#475569', '#0f172a'],
  },
  {
    id: 'fuego',
    label: 'Fuego',
    group: 'Elemental / Anime',
    desc: 'Rampa térmica pura del blanco incandescente al rojo brasa',
    colors: ['#ffffff', '#fef08a', '#fde047', '#fb923c', '#f97316', '#dc2626', '#7f1d1d', '#290b0b'],
  },
  {
    id: 'agua',
    label: 'Agua',
    group: 'Elemental / Anime',
    desc: 'Espuma blanca, turquesa claro y profundidad oceánica',
    colors: ['#ffffff', '#ecfeff', '#a5f3fc', '#67e8f9', '#0ea5e9', '#0284c7', '#075985', '#082f49'],
  },
  {
    id: 'electricidad',
    label: 'Electricidad',
    group: 'Elemental / Anime',
    desc: 'Núcleo blanco eléctrico con halos cian y azul voltaico',
    colors: ['#ffffff', '#e0f2fe', '#bae6fd', '#38bdf8', '#2563eb', '#fde047', '#1e3a8a', '#090d1a'],
  },
  {
    id: 'plasma',
    label: 'Plasma',
    group: 'Elemental / Anime',
    desc: 'Núcleo blanco-rosa con plasma magenta, violeta y reflejos cian',
    colors: ['#ffffff', '#f5d0fe', '#d946ef', '#a21caf', '#67e8f9', '#0284c7', '#3b0764', '#090d16'],
  },
  {
    id: 'hielo',
    label: 'Hielo',
    group: 'Elemental / Anime',
    desc: 'Destellos glaciales, cristal celeste y azul ártico profundo',
    colors: ['#ffffff', '#f0f9ff', '#bae6fd', '#7dd3fc', '#38bdf8', '#0284c7', '#1e3a8a', '#082f49'],
  },
];

const FX_PERSONAL_PALETTES_KEY = 'pixelclash_fx_personal_palettes_v1';

export function loadPersonalFxPalettes(): FxCustomPaletteEntry[] {
  try {
    const raw = localStorage.getItem(FX_PERSONAL_PALETTES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (p) => p && typeof p.id === 'string' && typeof p.name === 'string' && Array.isArray(p.colors)
    );
  } catch {
    return [];
  }
}

export function savePersonalFxPalette(entry: FxCustomPaletteEntry): FxCustomPaletteEntry[] {
  const clean: FxCustomPaletteEntry = {
    ...entry,
    colors: dedupePaletteColors(entry.colors, 16),
  };
  const current = loadPersonalFxPalettes().filter((p) => p.id !== clean.id);
  const next = [clean, ...current];
  try {
    localStorage.setItem(FX_PERSONAL_PALETTES_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function deletePersonalFxPalette(id: string): FxCustomPaletteEntry[] {
  const next = loadPersonalFxPalettes().filter((p) => p.id !== id);
  try {
    localStorage.setItem(FX_PERSONAL_PALETTES_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

