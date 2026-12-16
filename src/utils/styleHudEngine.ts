import {
  ExternalHudDetectedTraits,
  ExternalStylePresetId,
  Frame,
  HudElementType,
  HudFormatPresetId,
  HudFrameArchitecture,
  HudLayoutPresetId,
  StudioGeneratedLayerCommitPayload,
  StudioGeneratedLayerSpec,
  StyleOutlineKind,
  StyleShadingKind,
  VisualStyleProfile,
} from '../types';
import { decodeAnyRasterFileToRgba, rgbaToDataUrl } from './fileImporter';
import { createEmptyGrid } from './pixelMath';
import { getTiledStore } from './tiledImageEngine';

// =========================================================
// COLOR & PIXEL HELPERS
// =========================================================

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

export function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.trim();
  if (clean.startsWith('#')) {
    const raw = clean.slice(1);
    if (raw.length === 3) {
      return [
        parseInt(raw[0] + raw[0], 16) || 0,
        parseInt(raw[1] + raw[1], 16) || 0,
        parseInt(raw[2] + raw[2], 16) || 0,
      ];
    }
    if (raw.length >= 6) {
      return [
        parseInt(raw.slice(0, 2), 16) || 0,
        parseInt(raw.slice(2, 4), 16) || 0,
        parseInt(raw.slice(4, 6), 16) || 0,
      ];
    }
  }
  const m = clean.match(/rgba?\((\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (m) {
    return [Number(m[1]) || 0, Number(m[2]) || 0, Number(m[3]) || 0];
  }
  return [128, 128, 128];
}

export function rgbToHex(r: number, g: number, b: number): string {
  return `#${((1 << 24) | (clampByte(r) << 16) | (clampByte(g) << 8) | clampByte(b))
    .toString(16)
    .slice(1)}`;
}

function colorLum(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function colorSat(r: number, g: number, b: number): number {
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  if (mx === 0) return 0;
  return (mx - mn) / mx;
}

function mixHex(a: string, b: string, t: number): string {
  const [ar, ag, ab] = hexToRgbTuple(a);
  const [br, bg, bb] = hexToRgbTuple(b);
  const k = Math.max(0, Math.min(1, t));
  return rgbToHex(ar + (br - ar) * k, ag + (bg - ag) * k, ab + (bb - ab) * k);
}

function shiftHex(hex: string, delta: number): string {
  const [r, g, b] = hexToRgbTuple(hex);
  return rgbToHex(r + delta, g + delta, b + delta);
}

export function gridToPreviewDataUrl(
  grid: (string | null)[][],
  maxPreviewW: number = 360
): string {
  const h = grid.length;
  const w = grid[0]?.length || 0;
  if (w <= 0 || h <= 0) return '';
  const scale = Math.max(1, Math.min(8, Math.floor(maxPreviewW / Math.max(w, h))));
  const c = document.createElement('canvas');
  c.width = w * scale;
  c.height = h * scale;
  const ctx = c.getContext('2d');
  if (!ctx) return '';
  ctx.imageSmoothingEnabled = false;
  for (let y = 0; y < h; y++) {
    const row = grid[y];
    if (!row) continue;
    for (let x = 0; x < w; x++) {
      const col = row[x];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(x * scale, y * scale, scale, scale);
    }
  }
  return c.toDataURL('image/png');
}

function mergeGrids(
  grids: (string | null)[][][],
  w: number,
  h: number
): (string | null)[][] {
  const out = createEmptyGrid(w, h);
  for (const g of grids) {
    for (let y = 0; y < h; y++) {
      const row = g[y];
      if (!row) continue;
      for (let x = 0; x < w; x++) {
        if (row[x]) out[y][x] = row[x];
      }
    }
  }
  return out;
}

// =========================================================
// EXTERNAL FIGHTING & ARCADE STYLE PRESETS
// =========================================================

export interface ExternalStylePresetInfo {
  id: ExternalStylePresetId;
  name: string;
  era: string;
  description: string;
  profile: VisualStyleProfile;
}

export const EXTERNAL_STYLE_PRESETS: ExternalStylePresetInfo[] = [
  {
    id: 'kof_2002',
    name: 'King of Fighters 2002',
    era: 'Neo Geo · 2002',
    description: 'Bisel metálico oscuro, barras amarillo-rojo vibrantes, retratos encuadrados y tipografía arcade.',
    profile: {
      id: 'preset-kof-2002',
      name: 'King of Fighters 2002',
      sourceMode: 'external',
      presetId: 'kof_2002',
      detectedResolution: '320x224',
      characterScaleDesc: 'Estilizado Neo Geo (72% alto útil)',
      palette: ['#0d111a', '#1e293b', '#facc15', '#ef4444', '#38bdf8', '#f8fafc', '#94a3b8', '#f97316'],
      primaryColor: '#facc15',
      secondaryColor: '#38bdf8',
      accentColor: '#f97316',
      dangerColor: '#ef4444',
      frameDarkColor: '#0d111a',
      frameLightColor: '#cbd5e1',
      shadingKind: 'dither_arcade',
      outlineKind: 'black_1px',
      fxIntensity: 'high',
      hudTraits: {
        hasFrames: true,
        hasPortraits: true,
        hasGauges: true,
        hasTimer: true,
        hasVisualTypography: true,
        hasOrnaments: true,
        frameStyle: 'arcade_bevel',
        summary: 'Marcos metálicos con doble bisel, medidores oblicuos de vida/MAX y placas de retrato.',
      },
    },
  },
  {
    id: 'sf_alpha',
    name: 'Street Fighter Alpha',
    era: 'CPS-2 · 1995-1998',
    description: 'Cel-shading limpio, colores saturados azul cobalto + oro, barras angulares clásicas CPS-2.',
    profile: {
      id: 'preset-sf-alpha',
      name: 'Street Fighter Alpha',
      sourceMode: 'external',
      presetId: 'sf_alpha',
      detectedResolution: '384x224',
      characterScaleDesc: 'Anime arcade robusto (65% alto útil)',
      palette: ['#10182b', '#1d4ed8', '#facc15', '#dc2626', '#22d3ee', '#ffffff', '#7dd3fc', '#fde047'],
      primaryColor: '#fde047',
      secondaryColor: '#22d3ee',
      accentColor: '#3b82f6',
      dangerColor: '#dc2626',
      frameDarkColor: '#0f172a',
      frameLightColor: '#e2e8f0',
      shadingKind: 'cel_2_tone',
      outlineKind: 'colored_1px',
      fxIntensity: 'high',
      hudTraits: {
        hasFrames: true,
        hasPortraits: true,
        hasGauges: true,
        hasTimer: true,
        hasVisualTypography: true,
        hasOrnaments: false,
        frameStyle: 'arcade_bevel',
        summary: 'Barras limpias con contorno grueso, temporizador central grande y retratos simétricos.',
      },
    },
  },
  {
    id: 'garou',
    name: 'Garou: Mark of the Wolves',
    era: 'Neo Geo · 1999',
    description: 'Sombreado multi-rampa refinado, verde esmeralda + oro T.O.P. y marcos sobrios de alta precisión.',
    profile: {
      id: 'preset-garou',
      name: 'Garou: Mark of the Wolves',
      sourceMode: 'external',
      presetId: 'garou',
      detectedResolution: '320x224',
      characterScaleDesc: 'Proporción detallada Neo Geo (70% alto útil)',
      palette: ['#111418', '#242b35', '#10b981', '#fbbf24', '#ef4444', '#f1f5f9', '#64748b', '#38bdf8'],
      primaryColor: '#10b981',
      secondaryColor: '#38bdf8',
      accentColor: '#fbbf24',
      dangerColor: '#ef4444',
      frameDarkColor: '#111418',
      frameLightColor: '#cbd5e1',
      shadingKind: 'multi_ramp',
      outlineKind: 'colored_1px',
      fxIntensity: 'medium',
      hudTraits: {
        hasFrames: true,
        hasPortraits: true,
        hasGauges: true,
        hasTimer: true,
        hasVisualTypography: true,
        hasOrnaments: true,
        frameStyle: 'ornate_gold',
        summary: 'Zonas T.O.P. doradas, barras estilizadas con remaches finos y medidor inferior S-Power.',
      },
    },
  },
  {
    id: 'skullgirls',
    name: 'Skullgirls',
    era: 'HD 2D · Art Deco',
    description: 'Estética Art Deco dorada/borgoña, líneas limpias, marcos ornamentales y alto contraste dramático.',
    profile: {
      id: 'preset-skullgirls',
      name: 'Skullgirls',
      sourceMode: 'external',
      presetId: 'skullgirls',
      detectedResolution: '480x270',
      characterScaleDesc: 'Silueta HD expresiva (68% alto útil)',
      palette: ['#160d18', '#4a1525', '#d97706', '#fde68a', '#be123c', '#f8fafc', '#2dd4bf', '#7c2d12'],
      primaryColor: '#fbbf24',
      secondaryColor: '#2dd4bf',
      accentColor: '#be123c',
      dangerColor: '#9f1239',
      frameDarkColor: '#160d18',
      frameLightColor: '#fde68a',
      shadingKind: 'cel_2_tone',
      outlineKind: 'thick_2px',
      fxIntensity: 'medium',
      hudTraits: {
        hasFrames: true,
        hasPortraits: true,
        hasGauges: true,
        hasTimer: true,
        hasVisualTypography: true,
        hasOrnaments: true,
        frameStyle: 'art_deco',
        summary: 'Marcos Art Deco escalonados en bronce/oro, retratos circulares/octogonales y ribetes simétricos.',
      },
    },
  },
  {
    id: 'guilty_gear',
    name: 'Guilty Gear',
    era: 'Rock / Heavy Cel',
    description: 'Diagonales agresivas tipo slash, acentos cian + carmesí, placas metálicas industriales.',
    profile: {
      id: 'preset-guilty-gear',
      name: 'Guilty Gear',
      sourceMode: 'external',
      presetId: 'guilty_gear',
      detectedResolution: '480x270',
      characterScaleDesc: 'Dinámico agresivo (74% alto útil)',
      palette: ['#0c0e14', '#27272a', '#ef4444', '#f59e0b', '#06b6d4', '#f4f4f5', '#71717a', '#a855f7'],
      primaryColor: '#ef4444',
      secondaryColor: '#06b6d4',
      accentColor: '#f59e0b',
      dangerColor: '#b91c1c',
      frameDarkColor: '#09090b',
      frameLightColor: '#e4e4e7',
      shadingKind: 'cel_2_tone',
      outlineKind: 'thick_2px',
      fxIntensity: 'high',
      hudTraits: {
        hasFrames: true,
        hasPortraits: true,
        hasGauges: true,
        hasTimer: true,
        hasVisualTypography: true,
        hasOrnaments: true,
        frameStyle: 'shonen_slash',
        summary: 'Barras en diagonal pronunciada, placas RISC/Tension metálicas y ornamentos en punta.',
      },
    },
  },
  {
    id: 'dbfz',
    name: 'Dragon Ball FighterZ',
    era: 'Shonen Cel 2.5D',
    description: 'Energía cian/dorada de alto impacto, cortes angulares limpios, brillo Ki y marcadores de equipo.',
    profile: {
      id: 'preset-dbfz',
      name: 'Dragon Ball FighterZ',
      sourceMode: 'external',
      presetId: 'dbfz',
      detectedResolution: '480x270',
      characterScaleDesc: 'Shonen 3v3 ágil (66% alto útil)',
      palette: ['#0a1220', '#1e3a8a', '#facc15', '#22d3ee', '#fb7185', '#ffffff', '#f97316', '#38bdf8'],
      primaryColor: '#facc15',
      secondaryColor: '#22d3ee',
      accentColor: '#f97316',
      dangerColor: '#fb7185',
      frameDarkColor: '#0a1220',
      frameLightColor: '#f8fafc',
      shadingKind: 'cel_2_tone',
      outlineKind: 'black_1px',
      fxIntensity: 'high',
      hudTraits: {
        hasFrames: true,
        hasPortraits: true,
        hasGauges: true,
        hasTimer: true,
        hasVisualTypography: true,
        hasOrnaments: true,
        frameStyle: 'tech_cyber',
        summary: 'Medidores trapezoidales Ki/Vida, retratos apilados en esquina y haces de brillo intenso.',
      },
    },
  },
];

export function createDefaultCustomStyleProfile(): VisualStyleProfile {
  return {
    id: 'custom-style-profile',
    name: 'Estilo Personalizado',
    sourceMode: 'custom',
    detectedResolution: 'Lienzo actual',
    characterScaleDesc: 'Definido manualmente',
    palette: ['#0f172a', '#1e293b', '#10b981', '#38bdf8', '#f59e0b', '#ef4444', '#f8fafc', '#64748b'],
    primaryColor: '#10b981',
    secondaryColor: '#38bdf8',
    accentColor: '#f59e0b',
    dangerColor: '#ef4444',
    frameDarkColor: '#0f172a',
    frameLightColor: '#e2e8f0',
    shadingKind: 'cel_2_tone',
    outlineKind: 'black_1px',
    fxIntensity: 'medium',
    hudTraits: {
      hasFrames: true,
      hasPortraits: true,
      hasGauges: true,
      hasTimer: true,
      hasVisualTypography: true,
      hasOrnaments: true,
      frameStyle: 'arcade_bevel',
      summary: 'Configuración manual editable de marcos, colores y acabados.',
    },
  };
}

// =========================================================
// MODE 1: PROJECT VISUAL STYLE ANALYZER (DETERMINISTIC)
// =========================================================

export function analyzeProjectVisualStyle(
  frames: Frame[],
  currentFrameIndex: number,
  canvasWidth: number,
  canvasHeight: number
): VisualStyleProfile {
  const safeW = Math.max(1, canvasWidth);
  const safeH = Math.max(1, canvasHeight);
  const targetFrame = frames[currentFrameIndex] || frames[0];

  const colorBuckets = new Map<string, { count: number; r: number; g: number; b: number }>();
  let totalOpaque = 0;
  let darkOutlineNeighbors = 0;
  let coloredOutlineNeighbors = 0;
  let boundaryCount = 0;
  let brightFxPixels = 0;
  let minX = safeW;
  let minY = safeH;
  let maxX = -1;
  let maxY = -1;
  const uniqueHueBuckets = new Set<number>();

  // Sample grid for current visible layers
  const sampleStep = Math.max(1, Math.floor(Math.max(safeW, safeH) / 160));
  const compositeSample = new Map<number, [number, number, number]>();

  const framesToInspect = targetFrame ? [targetFrame] : frames.slice(0, 1);
  for (const fr of framesToInspect) {
    for (const lyr of fr.layers) {
      if (!lyr.visible || lyr.opacity <= 0.05) continue;
      if (lyr.tiledStoreId) {
        const store = getTiledStore(lyr.tiledStoreId);
        if (store) {
          const sliceW = Math.min(safeW, 256);
          const sliceH = Math.min(safeH, 256);
          const stepX = safeW / sliceW;
          const stepY = safeH / sliceH;
          const rgba = store.sliceRegionToRgba(0, 0, safeW, safeH);
          for (let sy = 0; sy < safeH; sy += Math.max(1, Math.round(stepY))) {
            for (let sx = 0; sx < safeW; sx += Math.max(1, Math.round(stepX))) {
              const idx = (sy * safeW + sx) * 4;
              if (rgba[idx + 3] > 20) {
                compositeSample.set(sy * safeW + sx, [rgba[idx], rgba[idx + 1], rgba[idx + 2]]);
              }
            }
          }
          continue;
        }
      }
      if (!lyr.pixels || lyr.pixels.length === 0) continue;
      for (let y = 0; y < Math.min(safeH, lyr.pixels.length); y += sampleStep) {
        const row = lyr.pixels[y];
        if (!row) continue;
        for (let x = 0; x < Math.min(safeW, row.length); x += sampleStep) {
          const px = row[x];
          if (!px) continue;
          const [r, g, b] = hexToRgbTuple(px);
          compositeSample.set(y * safeW + x, [r, g, b]);
        }
      }
    }
  }

  compositeSample.forEach(([r, g, b], key) => {
    const x = key % safeW;
    const y = Math.floor(key / safeW);
    totalOpaque++;
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;

    const qr = Math.round(r / 24) * 24;
    const qg = Math.round(g / 24) * 24;
    const qb = Math.round(b / 24) * 24;
    const qKey = `${qr},${qg},${qb}`;
    const prev = colorBuckets.get(qKey);
    if (prev) {
      prev.count++;
    } else {
      colorBuckets.set(qKey, { count: 1, r: qr, g: qg, b: qb });
    }

    const lum = colorLum(r, g, b);
    const sat = colorSat(r, g, b);
    if (lum > 218 && sat > 0.35) brightFxPixels++;
    uniqueHueBuckets.add(Math.round((r * 3 + g * 5 + b * 7) / 48));

    // Check 4-neighbor transparency to detect outline style
    const hasLeft = compositeSample.has(y * safeW + Math.max(0, x - sampleStep));
    const hasRight = compositeSample.has(y * safeW + Math.min(safeW - 1, x + sampleStep));
    const hasUp = compositeSample.has(Math.max(0, y - sampleStep) * safeW + x);
    const hasDown = compositeSample.has(Math.min(safeH - 1, y + sampleStep) * safeW + x);
    if (!hasLeft || !hasRight || !hasUp || !hasDown) {
      boundaryCount++;
      if (lum < 48) darkOutlineNeighbors++;
      else if (lum < 110 && sat > 0.25) coloredOutlineNeighbors++;
    }
  });

  const sortedColors = Array.from(colorBuckets.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 10)
    .map((entry) => rgbToHex(entry.r, entry.g, entry.b));

  const fallback = createDefaultCustomStyleProfile();
  const palette = sortedColors.length >= 3 ? sortedColors : fallback.palette;

  // Pick chromatic / dark / light roles from extracted palette
  const withMetrics = palette.map((hex) => {
    const [r, g, b] = hexToRgbTuple(hex);
    return { hex, lum: colorLum(r, g, b), sat: colorSat(r, g, b) };
  });
  const saturated = [...withMetrics].sort((a, b) => b.sat - a.sat);
  const darks = [...withMetrics].sort((a, b) => a.lum - b.lum);
  const lights = [...withMetrics].sort((a, b) => b.lum - a.lum);

  const primaryColor = saturated[0]?.sat > 0.18 ? saturated[0].hex : fallback.primaryColor;
  const secondaryColor =
    saturated[1]?.sat > 0.16 && saturated[1].hex !== primaryColor
      ? saturated[1].hex
      : shiftHex(primaryColor, 36);
  const accentColor =
    saturated[2]?.sat > 0.14 ? saturated[2].hex : mixHex(primaryColor, '#facc15', 0.55);
  const frameDarkColor = darks[0]?.lum < 75 ? darks[0].hex : '#0f172a';
  const frameLightColor = lights[0]?.lum > 180 ? lights[0].hex : '#f1f5f9';

  // Outline detection
  let outlineKind: StyleOutlineKind = 'none';
  if (boundaryCount > 0) {
    const darkRatio = darkOutlineNeighbors / boundaryCount;
    const colRatio = coloredOutlineNeighbors / boundaryCount;
    if (darkRatio > 0.52) outlineKind = 'thick_2px';
    else if (darkRatio > 0.24) outlineKind = 'black_1px';
    else if (colRatio > 0.2) outlineKind = 'colored_1px';
  }

  // Shading complexity
  let shadingKind: StyleShadingKind = 'flat';
  if (colorBuckets.size >= 24) shadingKind = 'multi_ramp';
  else if (colorBuckets.size >= 11) shadingKind = 'cel_2_tone';
  else if (colorBuckets.size >= 6) shadingKind = 'dither_arcade';

  const fxRatio = totalOpaque > 0 ? brightFxPixels / totalOpaque : 0;
  const fxIntensity: 'low' | 'medium' | 'high' =
    fxRatio > 0.12 ? 'high' : fxRatio > 0.03 ? 'medium' : 'low';

  const occH = maxY >= minY ? Math.round(((maxY - minY + 1) / safeH) * 100) : 0;
  const occW = maxX >= minX ? Math.round(((maxX - minX + 1) / safeW) * 100) : 0;
  const characterScaleDesc =
    totalOpaque > 0
      ? `Silueta detectada ${occW}%×${occH}% del lienzo (${totalOpaque} muestras)`
      : 'Lienzo vacío — usando base neutra editable';

  const frameStyle: HudFrameArchitecture =
    outlineKind === 'thick_2px'
      ? 'shonen_slash'
      : shadingKind === 'dither_arcade'
      ? 'arcade_bevel'
      : shadingKind === 'multi_ramp'
      ? 'ornate_gold'
      : 'clean_flat';

  return {
    id: `project-style-${Date.now()}`,
    name: `Estilo del Proyecto (${safeW}×${safeH})`,
    sourceMode: 'project',
    detectedResolution: `${safeW}×${safeH}px`,
    characterScaleDesc,
    palette,
    primaryColor,
    secondaryColor,
    accentColor,
    dangerColor: '#ef4444',
    frameDarkColor,
    frameLightColor,
    shadingKind,
    outlineKind,
    fxIntensity,
    hudTraits: {
      hasFrames: true,
      hasPortraits: true,
      hasGauges: true,
      hasTimer: true,
      hasVisualTypography: true,
      hasOrnaments: outlineKind !== 'none',
      frameStyle,
      summary: `Detectado desde capas visibles: ${colorBuckets.size} tonos cuantizados, outline ${outlineKind}, sombreado ${shadingKind}.`,
    },
  };
}

// =========================================================
// MODE 2: EXTERNAL REFERENCE & HUD TRAITS ANALYZER
// =========================================================

export async function analyzeExternalStyleReference(
  file: File
): Promise<VisualStyleProfile> {
  const decoded = await decodeAnyRasterFileToRgba(file);
  const dataUrl = rgbaToDataUrl(decoded, 420);
  const w = Math.max(1, decoded.width);
  const h = Math.max(1, decoded.height);
  const buf = decoded.data;

  const step = Math.max(1, Math.floor(Math.max(w, h) / 220));
  const colorBuckets = new Map<string, { count: number; r: number; g: number; b: number }>();

  let edgeTransitions = 0;
  let totalSamples = 0;
  let topBarEnergy = 0;
  let topBarSamples = 0;
  let centerTopTransitions = 0;
  let cornerPortraitActivity = 0;
  let darkEdgeCount = 0;

  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const idx = (y * w + x) * 4;
      const a = buf[idx + 3];
      if (a < 24) continue;
      const r = buf[idx];
      const g = buf[idx + 1];
      const b = buf[idx + 2];
      totalSamples++;

      const qr = Math.round(r / 28) * 28;
      const qg = Math.round(g / 28) * 28;
      const qb = Math.round(b / 28) * 28;
      const key = `${qr},${qg},${qb}`;
      const prev = colorBuckets.get(key);
      if (prev) prev.count++;
      else colorBuckets.set(key, { count: 1, r: qr, g: qg, b: qb });

      const lum = colorLum(r, g, b);
      const sat = colorSat(r, g, b);

      // Horizontal gradient transition heuristic (typography/borders)
      if (x + step < w) {
        const nIdx = (y * w + (x + step)) * 4;
        const nLum = colorLum(buf[nIdx], buf[nIdx + 1], buf[nIdx + 2]);
        if (Math.abs(lum - nLum) > 55) {
          edgeTransitions++;
          if (y < h * 0.22 && x > w * 0.42 && x < w * 0.58) {
            centerTopTransitions++;
          }
        }
      }

      if (lum < 45) darkEdgeCount++;

      // HUD band heuristics (top 22% / bottom 18%)
      if (y < h * 0.22 || y > h * 0.82) {
        topBarSamples++;
        if (sat > 0.42 || lum > 195) topBarEnergy++;
      }

      // Corner portrait boxes
      if (y < h * 0.28 && (x < w * 0.16 || x > w * 0.84) && (sat > 0.22 || lum > 140)) {
        cornerPortraitActivity++;
      }
    }
  }

  const sorted = Array.from(colorBuckets.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 10)
    .map((c) => rgbToHex(c.r, c.g, c.b));

  const fallback = createDefaultCustomStyleProfile();
  const palette = sorted.length >= 3 ? sorted : fallback.palette;

  const metrics = palette.map((hex) => {
    const [r, g, b] = hexToRgbTuple(hex);
    return { hex, lum: colorLum(r, g, b), sat: colorSat(r, g, b) };
  });
  const satSorted = [...metrics].sort((a, b) => b.sat - a.sat);
  const darkSorted = [...metrics].sort((a, b) => a.lum - b.lum);
  const lightSorted = [...metrics].sort((a, b) => b.lum - a.lum);

  const primaryColor = satSorted[0]?.hex || fallback.primaryColor;
  const secondaryColor = satSorted[1]?.hex || fallback.secondaryColor;
  const accentColor = satSorted[2]?.hex || fallback.accentColor;
  const frameDarkColor = darkSorted[0]?.hex || '#0f172a';
  const frameLightColor = lightSorted[0]?.hex || '#f8fafc';

  const hasGauges = topBarSamples > 0 && topBarEnergy / topBarSamples > 0.2;
  const hasTimer = centerTopTransitions >= 4;
  const hasPortraits = cornerPortraitActivity >= 8;
  const hasVisualTypography = totalSamples > 0 && edgeTransitions / totalSamples > 0.08;
  const hasFrames = hasGauges || hasPortraits;
  const hasOrnaments = colorBuckets.size >= 14 && hasVisualTypography;

  const frameStyle: HudFrameArchitecture = hasOrnaments
    ? 'arcade_bevel'
    : hasGauges
    ? 'shonen_slash'
    : 'clean_flat';

  const outlineKind: StyleOutlineKind =
    totalSamples > 0 && darkEdgeCount / totalSamples > 0.22 ? 'black_1px' : 'colored_1px';

  const shadingKind: StyleShadingKind =
    colorBuckets.size >= 20
      ? 'multi_ramp'
      : colorBuckets.size >= 10
      ? 'cel_2_tone'
      : 'dither_arcade';

  const detectedFlags = [
    hasFrames ? 'Marcos' : null,
    hasPortraits ? 'Retratos' : null,
    hasGauges ? 'Medidores' : null,
    hasTimer ? 'Temporizador' : null,
    hasVisualTypography ? 'Tipografía visual' : null,
    hasOrnaments ? 'Ornamentos' : null,
  ].filter(Boolean);

  return {
    id: `ext-ref-${Date.now()}`,
    name: file.name.replace(/\.[^/.]+$/, ''),
    sourceMode: 'external',
    externalImageName: file.name,
    externalImageDataUrl: dataUrl,
    detectedResolution: `${w}×${h}px`,
    characterScaleDesc: `Referencia externa (${file.name})`,
    palette,
    primaryColor,
    secondaryColor,
    accentColor,
    dangerColor: '#ef4444',
    frameDarkColor,
    frameLightColor,
    shadingKind,
    outlineKind,
    fxIntensity: hasGauges ? 'high' : 'medium',
    hudTraits: {
      hasFrames,
      hasPortraits,
      hasGauges,
      hasTimer,
      hasVisualTypography,
      hasOrnaments,
      frameStyle,
      summary:
        detectedFlags.length > 0
          ? `Detectado en referencia: ${detectedFlags.join(', ')}.`
          : 'Paleta y contraste extraídos listos para construir HUD.',
    },
  };
}

// =========================================================
// PIXEL BITMAP FONT (CRISP 5x7 VISUAL TYPOGRAPHY)
// =========================================================

const PIXEL_FONT_5X7: Record<string, string[]> = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01111', '10000', '10000', '10111', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  '0': ['01110', '10011', '10101', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

function putSafePixel(
  grid: (string | null)[][],
  x: number,
  y: number,
  color: string | null
) {
  const h = grid.length;
  const w = grid[0]?.length || 0;
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix >= 0 && ix < w && iy >= 0 && iy < h && color) {
    grid[iy][ix] = color;
  }
}

function drawPixelText(
  grid: (string | null)[][],
  text: string,
  x: number,
  y: number,
  color: string,
  shadowColor: string,
  scale: number = 1
) {
  const s = Math.max(1, Math.round(scale));
  let cursorX = Math.round(x);
  const upper = text.toUpperCase();
  for (let i = 0; i < upper.length; i++) {
    const glyph = PIXEL_FONT_5X7[upper[i]] || PIXEL_FONT_5X7[' '];
    for (let gy = 0; gy < 7; gy++) {
      for (let gx = 0; gx < 5; gx++) {
        if (glyph[gy][gx] !== '1') continue;
        for (let sy = 0; sy < s; sy++) {
          for (let sx = 0; sx < s; sx++) {
            putSafePixel(grid, cursorX + gx * s + sx + 1, y + gy * s + sy + 1, shadowColor);
            putSafePixel(grid, cursorX + gx * s + sx, y + gy * s + sy, color);
          }
        }
      }
    }
    cursorX += 6 * s;
  }
}

function drawStyledBox(
  grid: (string | null)[][],
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  borderLight: string,
  borderDark: string,
  arch: HudFrameArchitecture,
  skewPx: number = 0
) {
  const ix = Math.round(x);
  const iy = Math.round(y);
  const iw = Math.max(4, Math.round(w));
  const ih = Math.max(4, Math.round(h));

  for (let dy = 0; dy < ih; dy++) {
    const t = ih > 1 ? dy / (ih - 1) : 0;
    const skew =
      arch === 'shonen_slash' || arch === 'tech_cyber'
        ? Math.round((1 - t) * skewPx)
        : 0;
    const cornerCut =
      arch === 'art_deco' && (dy === 0 || dy === ih - 1)
        ? 2
        : arch === 'art_deco' && (dy === 1 || dy === ih - 2)
        ? 1
        : 0;

    for (let dx = cornerCut; dx < iw - cornerCut; dx++) {
      const px = ix + dx + skew;
      const py = iy + dy;
      const isTop = dy === 0;
      const isBottom = dy === ih - 1;
      const isLeft = dx === cornerCut;
      const isRight = dx === iw - 1 - cornerCut;
      const isInnerTop = dy === 1;
      const isInnerBot = dy === ih - 2;

      if (isTop || isLeft) {
        putSafePixel(grid, px, py, borderDark);
      } else if (isBottom || isRight) {
        putSafePixel(grid, px, py, borderDark);
      } else if (isInnerTop || dx === cornerCut + 1) {
        putSafePixel(grid, px, py, borderLight);
      } else if (isInnerBot || dx === iw - 2 - cornerCut) {
        putSafePixel(grid, px, py, shiftHex(borderDark, 18));
      } else {
        putSafePixel(grid, px, py, fill);
      }
    }
  }
}

// =========================================================
// STYLE-DRIVEN HUD ELEMENT GENERATOR (NO GENERIC TEMPLATES)
// =========================================================

export interface HudGenerationOptions {
  fillPct: number; // 0..100 for gauges
  mirrorVersus: boolean; // For life/power bars (P1 & P2)
  labelText: string;
  includeOrnaments: boolean;
}

export interface GeneratedHudBundle {
  subLayers: StudioGeneratedLayerSpec[];
  compositeGrid: (string | null)[][];
  previewDataUrl: string;
  commitPayload: StudioGeneratedLayerCommitPayload;
}

export function generateStyledHudAssets(
  style: VisualStyleProfile,
  elementType: HudElementType,
  canvasWidth: number,
  canvasHeight: number,
  options: HudGenerationOptions
): GeneratedHudBundle {
  const w = Math.max(64, Math.min(512, Math.round(canvasWidth)));
  const h = Math.max(48, Math.min(512, Math.round(canvasHeight)));

  const frameGrid = createEmptyGrid(w, h);
  const fillGrid = createEmptyGrid(w, h);
  const ornamentGrid = createEmptyGrid(w, h);
  const typoGrid = createEmptyGrid(w, h);
  const fxGrid = createEmptyGrid(w, h);

  const arch = style.hudTraits.frameStyle;
  const dark = style.frameDarkColor;
  const light = style.frameLightColor;
  const primary = style.primaryColor;
  const secondary = style.secondaryColor;
  const accent = style.accentColor;
  const danger = style.dangerColor;
  const skew = arch === 'shonen_slash' ? 6 : arch === 'tech_cyber' ? 4 : 0;
  const fillRatio = Math.max(0.05, Math.min(1, options.fillPct / 100));
  const textScale = w >= 280 ? 2 : 1;

  if (elementType === 'life_bar') {
    const topY = Math.max(4, Math.round(h * 0.06));
    const barH = Math.max(10, Math.round(h * 0.095));
    const timerW = Math.max(22, Math.round(w * 0.12));
    const sideMargin = Math.max(6, Math.round(w * 0.04));
    const singleBarW = options.mirrorVersus
      ? Math.max(24, Math.round((w - sideMargin * 2 - timerW - 12) / 2))
      : Math.max(36, Math.round(w - sideMargin * 2));

    // P1 Bar
    drawStyledBox(frameGrid, sideMargin, topY, singleBarW, barH, dark, light, '#09090b', arch, skew);
    const innerW = Math.max(4, singleBarW - 4);
    const activeW = Math.max(2, Math.round(innerW * fillRatio));
    for (let dy = 2; dy < barH - 2; dy++) {
      const bandT = dy / Math.max(1, barH - 2);
      const rowHex =
        bandT < 0.3
          ? mixHex(primary, '#ffffff', 0.35)
          : bandT > 0.72
          ? shiftHex(primary, -45)
          : primary;
      const sk = arch === 'shonen_slash' || arch === 'tech_cyber' ? Math.round((1 - bandT) * skew) : 0;
      for (let dx = 0; dx < activeW; dx++) {
        // Fill shrinks toward center for P1
        const px = options.mirrorVersus ? sideMargin + 2 + (innerW - activeW) + dx + sk : sideMargin + 2 + dx + sk;
        putSafePixel(fillGrid, px, topY + dy, rowHex);
        if (dy === 2 && style.fxIntensity !== 'low' && dx % 2 === 0) {
          putSafePixel(fxGrid, px, topY + dy, '#ffffff');
        }
      }
      // Damage trail accent
      if (activeW < innerW - 2) {
        const trailW = Math.min(innerW - activeW, Math.max(3, Math.round(innerW * 0.08)));
        for (let dx = 0; dx < trailW; dx++) {
          const px = options.mirrorVersus
            ? sideMargin + 2 + (innerW - activeW - trailW) + dx + sk
            : sideMargin + 2 + activeW + dx + sk;
          putSafePixel(fillGrid, px, topY + dy, danger);
        }
      }
    }

    // P2 mirrored bar + Center Timer
    if (options.mirrorVersus) {
      const p2X = w - sideMargin - singleBarW;
      drawStyledBox(frameGrid, p2X, topY, singleBarW, barH, dark, light, '#09090b', arch, -skew);
      for (let dy = 2; dy < barH - 2; dy++) {
        const bandT = dy / Math.max(1, barH - 2);
        const rowHex =
          bandT < 0.3
            ? mixHex(primary, '#ffffff', 0.35)
            : bandT > 0.72
            ? shiftHex(primary, -45)
            : primary;
        const sk = arch === 'shonen_slash' || arch === 'tech_cyber' ? Math.round((1 - bandT) * -skew) : 0;
        for (let dx = 0; dx < activeW; dx++) {
          putSafePixel(fillGrid, p2X + 2 + dx + sk, topY + dy, rowHex);
        }
      }

      if (style.hudTraits.hasTimer) {
        const tx = Math.round((w - timerW) / 2);
        const th = barH + 6;
        drawStyledBox(frameGrid, tx, topY - 2, timerW, th, shiftHex(dark, 12), accent, '#09090b', arch, 0);
        drawPixelText(
          typoGrid,
          '99',
          tx + Math.max(2, Math.round((timerW - 12 * textScale) / 2)),
          topY + Math.max(1, Math.round((th - 7 * textScale) / 2)),
          light,
          '#09090b',
          textScale
        );
      }
    }

    // Ornaments & labels
    if (options.includeOrnaments && style.hudTraits.hasOrnaments) {
      for (let i = 0; i < 4; i++) {
        putSafePixel(ornamentGrid, sideMargin - 2 + i, topY - 1, accent);
        putSafePixel(ornamentGrid, sideMargin + singleBarW - i, topY + barH, accent);
      }
    }
    if (style.hudTraits.hasVisualTypography) {
      drawPixelText(typoGrid, options.labelText || 'P1', sideMargin + 2, topY + barH + 3, light, dark, 1);
      if (options.mirrorVersus) {
        drawPixelText(typoGrid, 'P2', w - sideMargin - 16, topY + barH + 3, light, dark, 1);
      }
    }
  } else if (elementType === 'power_bar') {
    const barW = Math.max(48, Math.round(w * 0.44));
    const barH = Math.max(10, Math.round(h * 0.085));
    const startX = Math.max(8, Math.round(w * 0.06));
    const baseY = Math.max(8, Math.round(h * 0.84));
    const segCount = 3;
    const segW = Math.max(10, Math.floor((barW - 8) / segCount));

    drawStyledBox(frameGrid, startX, baseY, barW, barH, dark, light, '#09090b', arch, skew);
    const activePixels = Math.round((barW - 6) * fillRatio);
    for (let dy = 2; dy < barH - 2; dy++) {
      const bandT = dy / Math.max(1, barH - 2);
      const col = bandT < 0.35 ? mixHex(secondary, '#ffffff', 0.4) : secondary;
      const sk = arch === 'shonen_slash' || arch === 'tech_cyber' ? Math.round((1 - bandT) * skew) : 0;
      for (let dx = 0; dx < activePixels; dx++) {
        putSafePixel(fillGrid, startX + 3 + dx + sk, baseY + dy, col);
        if (style.fxIntensity === 'high' && (dx + dy) % 5 === 0) {
          putSafePixel(fxGrid, startX + 3 + dx + sk, baseY + dy, accent);
        }
      }
    }
    // Segment dividers
    for (let s = 1; s < segCount; s++) {
      const divX = startX + 3 + s * segW;
      for (let dy = 1; dy < barH - 1; dy++) {
        putSafePixel(ornamentGrid, divX, baseY + dy, light);
      }
    }
    drawPixelText(typoGrid, options.labelText || 'MAX', startX + 2, baseY - 9, accent, dark, 1);
  } else if (elementType === 'portrait_frame') {
    const size = Math.max(28, Math.round(Math.min(w, h) * 0.46));
    const px = Math.round((w - size) / 2);
    const py = Math.round((h - size) / 2);

    drawStyledBox(frameGrid, px, py, size, size, shiftHex(dark, 14), light, '#09090b', arch, skew);
    // Inner silhouette / bust plate
    for (let dy = 4; dy < size - 4; dy++) {
      for (let dx = 4; dx < size - 4; dx++) {
        const nx = (dx - size / 2) / (size * 0.38);
        const ny = (dy - size * 0.42) / (size * 0.42);
        if (nx * nx + ny * ny < 0.35 || (dy > size * 0.56 && Math.abs(nx) < 0.65)) {
          putSafePixel(fillGrid, px + dx, py + dy, mixHex(secondary, dark, 0.35));
        } else {
          putSafePixel(fillGrid, px + dx, py + dy, mixHex(primary, dark, 0.72));
        }
      }
    }
    if (options.includeOrnaments) {
      for (let i = 0; i < 6; i++) {
        putSafePixel(ornamentGrid, px + i, py, accent);
        putSafePixel(ornamentGrid, px, py + i, accent);
        putSafePixel(ornamentGrid, px + size - 1 - i, py + size - 1, accent);
        putSafePixel(ornamentGrid, px + size - 1, py + size - 1 - i, accent);
      }
    }
    drawPixelText(typoGrid, options.labelText || 'P1', px + 4, py + size - 10, light, '#09090b', 1);
  } else if (elementType === 'menu_panel') {
    const panelW = Math.max(52, Math.round(w * 0.64));
    const panelH = Math.max(36, Math.round(h * 0.68));
    const px = Math.round((w - panelW) / 2);
    const py = Math.round((h - panelH) / 2);

    drawStyledBox(frameGrid, px, py, panelW, panelH, dark, light, '#09090b', arch, 0);
    // Header ribbon
    for (let dy = 3; dy < 14; dy++) {
      for (let dx = 3; dx < panelW - 3; dx++) {
        putSafePixel(fillGrid, px + dx, py + dy, shiftHex(primary, -30));
      }
    }
    // 3 menu option slots
    for (let i = 0; i < 3; i++) {
      const slotY = py + 18 + i * Math.max(9, Math.floor((panelH - 22) / 3));
      const isSelected = i === 0;
      for (let dx = 6; dx < panelW - 6; dx++) {
        putSafePixel(
          fillGrid,
          px + dx,
          slotY,
          isSelected ? accent : shiftHex(dark, 22)
        );
        putSafePixel(
          fillGrid,
          px + dx,
          slotY + 1,
          isSelected ? accent : shiftHex(dark, 22)
        );
      }
      if (isSelected) {
        putSafePixel(fxGrid, px + 4, slotY, '#ffffff');
      }
    }
    drawPixelText(typoGrid, options.labelText || 'MENU', px + 6, py + 5, light, '#09090b', 1);
  } else {
    // char_select
    const cols = 4;
    const rows = 2;
    const cellSize = Math.max(12, Math.round(Math.min(w * 0.16, h * 0.24)));
    const gap = 3;
    const gridW = cols * cellSize + (cols - 1) * gap;
    const gridH = rows * cellSize + (rows - 1) * gap;
    const gx0 = Math.round((w - gridW) / 2);
    const gy0 = Math.round(h * 0.28);

    drawPixelText(typoGrid, options.labelText || 'SELECT', Math.max(6, gx0), Math.max(4, gy0 - 12), accent, dark, 1);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cx = gx0 + c * (cellSize + gap);
        const cy = gy0 + r * (cellSize + gap);
        const isCursor = r === 0 && c === 0;
        drawStyledBox(
          frameGrid,
          cx,
          cy,
          cellSize,
          cellSize,
          shiftHex(dark, 15),
          isCursor ? accent : light,
          '#09090b',
          arch,
          0
        );
        const tint = style.palette[(r * cols + c) % style.palette.length] || secondary;
        for (let dy = 3; dy < cellSize - 3; dy++) {
          for (let dx = 3; dx < cellSize - 3; dx++) {
            putSafePixel(fillGrid, cx + dx, cy + dy, mixHex(tint, dark, 0.3));
          }
        }
        if (isCursor) {
          for (let i = 0; i < cellSize; i++) {
            putSafePixel(ornamentGrid, cx + i, cy, accent);
            putSafePixel(ornamentGrid, cx + i, cy + cellSize - 1, accent);
            putSafePixel(ornamentGrid, cx, cy + i, accent);
            putSafePixel(ornamentGrid, cx + cellSize - 1, cy + i, accent);
          }
          putSafePixel(fxGrid, cx + 2, cy + 2, '#ffffff');
        }
      }
    }
  }

  const labelMap: Record<HudElementType, string> = {
    life_bar: 'Barra de Vida',
    power_bar: 'Barra de Poder',
    portrait_frame: 'Marco de Retrato',
    menu_panel: 'Panel de Menú',
    char_select: 'Pantalla de Selección',
  };

  const subLayers: StudioGeneratedLayerSpec[] = (
    [
      { name: `HUD · Marco (${labelMap[elementType]})`, grid: frameGrid, colorTag: '#6366f1' },
      { name: `HUD · Relleno (${labelMap[elementType]})`, grid: fillGrid, colorTag: '#10b981' },
      { name: `HUD · Ornamentos`, grid: ornamentGrid, colorTag: '#f59e0b' },
      { name: `HUD · Tipografía Visual`, grid: typoGrid, colorTag: '#e2e8f0' },
      { name: `HUD · Brillos FX`, grid: fxGrid, colorTag: '#22d3ee', blendMode: 'screen' },
    ] as StudioGeneratedLayerSpec[]
  ).filter((spec) => spec.grid.some((row) => row.some((c) => c !== null)));

  const compositeGrid = mergeGrids(
    subLayers.map((s) => s.grid),
    w,
    h
  );
  const previewDataUrl = gridToPreviewDataUrl(compositeGrid, 380);

  return {
    subLayers,
    compositeGrid,
    previewDataUrl,
    commitPayload: {
      groupName: `HUD · ${labelMap[elementType]} (${style.name})`,
      groupColor: '#f59e0b',
      wrapInGroup: true,
      subLayers,
    },
  };
}

// =========================================================
// HUD SCREEN FORMATS & SPATIAL LAYOUT PRESETS
// =========================================================

export interface HudFormatPresetInfo {
  id: HudFormatPresetId;
  aspect: '4:3' | '16:9' | '21:9' | 'custom';
  label: string;
  width: number;
  height: number;
}

export const HUD_FORMAT_PRESETS: HudFormatPresetInfo[] = [
  { id: '4_3_640', aspect: '4:3', label: '640×480', width: 640, height: 480 },
  { id: '4_3_800', aspect: '4:3', label: '800×600', width: 800, height: 600 },
  { id: '4_3_1024', aspect: '4:3', label: '1024×768', width: 1024, height: 768 },
  { id: '16_9_1280', aspect: '16:9', label: '1280×720', width: 1280, height: 720 },
  { id: '16_9_1600', aspect: '16:9', label: '1600×900', width: 1600, height: 900 },
  { id: '16_9_1920', aspect: '16:9', label: '1920×1080', width: 1920, height: 1080 },
  { id: '21_9_2560', aspect: '21:9', label: '2560×1080', width: 2560, height: 1080 },
  { id: '21_9_3440', aspect: '21:9', label: '3440×1440', width: 3440, height: 1440 },
];

export interface HudLayoutPresetInfo {
  id: HudLayoutPresetId;
  name: string;
  summary: string;
}

export const HUD_LAYOUT_PRESETS: HudLayoutPresetInfo[] = [
  {
    id: 'kof',
    name: 'King of Fighters',
    summary: 'Retratos en esquinas exteriores, barras simétricas y medidores inferiores.',
  },
  {
    id: 'street_fighter',
    name: 'Street Fighter',
    summary: 'Barras anchas exteriores, retratos junto al reloj y medidores en base.',
  },
  {
    id: 'garou',
    name: 'Garou',
    summary: 'Cabecera compacta, insignia bajo reloj y medidores inferiores centrados.',
  },
  {
    id: 'guilty_gear',
    name: 'Guilty Gear',
    summary: 'Barras inclinadas destacadas, medidores amplios e insignias laterales.',
  },
  {
    id: 'darkstalkers',
    name: 'Darkstalkers',
    summary: 'Retratos flotando junto al temporizador central y orbes inferiores.',
  },
];

// =========================================================
// MODULAR INTERACTIVE HUD CANVAS WIDGETS (FREE DRAG & GUIDES)
// =========================================================

export type HudCanvasWidgetId =
  | 'life_bar_p1'
  | 'life_bar_p2'
  | 'portrait_p1'
  | 'portrait_p2'
  | 'power_bar'
  | 'power_bar_p2'
  | 'timer'
  | 'menu_panel'
  | 'icon_badge';

export interface HudCanvasWidget {
  id: HudCanvasWidgetId;
  label: string;
  visible: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  grid: (string | null)[][];
  dataUrl: string;
}

export function generateInteractiveHudWidgets(
  style: VisualStyleProfile,
  hudWidth: number,
  hudHeight: number,
  options: {
    fillPct: number;
    labelText: string;
    includeOrnaments: boolean;
  },
  previousPlacements?: Partial<Record<HudCanvasWidgetId, { x: number; y: number; visible: boolean }>>,
  layoutPresetId: HudLayoutPresetId = 'kof'
): HudCanvasWidget[] {
  const w = Math.max(160, Math.round(hudWidth));
  const h = Math.max(120, Math.round(hudHeight));

  const primary = style.primaryColor || style.palette[0] || '#22c55e';
  const secondary = style.secondaryColor || style.palette[1] || '#38bdf8';
  const accent = style.accentColor || style.palette[2] || '#facc15';
  const danger = style.dangerColor || style.palette[3] || '#ef4444';
  const dark = style.frameDarkColor || '#0f172a';
  const light = style.frameLightColor || '#f8fafc';
  const arch = style.hudTraits.frameStyle || 'arcade_bevel';
  const skew = arch === 'shonen_slash' || arch === 'tech_cyber' ? 3 : 0;
  const fillRatio = Math.max(0.08, Math.min(1, options.fillPct / 100));

  // Crisp pixel-art sprites for each widget (fast regardless of 640x480 or 3440x1440 screen scale)
  const spBarW = 72;
  const spBarH = 14;
  const spPowW = 58;
  const spPowH = 12;
  const spPort = 28;
  const spTimerW = 28;
  const spTimerH = 18;
  const spMenuW = 52;
  const spMenuH = 22;
  const spIcon = 16;

  // 1. Barra de vida P1
  const p1Grid = createEmptyGrid(spBarW, spBarH);
  drawStyledBox(p1Grid, 0, 0, spBarW, spBarH, dark, light, '#09090b', arch, skew);
  const innerW1 = spBarW - 4;
  const actW1 = Math.max(3, Math.round(innerW1 * fillRatio));
  for (let dy = 2; dy < spBarH - 2; dy++) {
    const col = dy <= 3 ? mixHex(primary, '#ffffff', 0.32) : dy >= spBarH - 4 ? shiftHex(primary, -35) : primary;
    for (let dx = 0; dx < actW1; dx++) {
      putSafePixel(p1Grid, 2 + (innerW1 - actW1) + dx, dy, col);
    }
    if (actW1 < innerW1 - 2) {
      const trail = Math.min(innerW1 - actW1, 5);
      for (let dx = 0; dx < trail; dx++) {
        putSafePixel(p1Grid, 2 + (innerW1 - actW1 - trail) + dx, dy, danger);
      }
    }
  }

  // 2. Barra de vida P2
  const p2Grid = createEmptyGrid(spBarW, spBarH);
  drawStyledBox(p2Grid, 0, 0, spBarW, spBarH, dark, light, '#09090b', arch, -skew);
  for (let dy = 2; dy < spBarH - 2; dy++) {
    const col = dy <= 3 ? mixHex(primary, '#ffffff', 0.32) : dy >= spBarH - 4 ? shiftHex(primary, -35) : primary;
    for (let dx = 0; dx < actW1; dx++) {
      putSafePixel(p2Grid, 2 + dx, dy, col);
    }
    if (actW1 < innerW1 - 2) {
      const trail = Math.min(innerW1 - actW1, 5);
      for (let dx = 0; dx < trail; dx++) {
        putSafePixel(p2Grid, 2 + actW1 + dx, dy, danger);
      }
    }
  }

  // 3. Medidores de Poder P1 & P2
  const buildPowerGrid = (mirrored: boolean) => {
    const g = createEmptyGrid(spPowW, spPowH);
    drawStyledBox(g, 0, 0, spPowW, spPowH, dark, light, '#09090b', arch, mirrored ? -skew : skew);
    const powAct = Math.max(3, Math.round((spPowW - 4) * fillRatio));
    for (let dy = 2; dy < spPowH - 2; dy++) {
      const col = dy <= 3 ? mixHex(secondary, '#ffffff', 0.36) : secondary;
      for (let dx = 0; dx < powAct; dx++) {
        const px = mirrored ? spPowW - 3 - dx : 2 + dx;
        putSafePixel(g, px, dy, col);
      }
    }
    if (options.includeOrnaments) {
      for (const frac of [0.33, 0.66]) {
        const divX = Math.floor(spPowW * frac);
        for (let dy = 1; dy < spPowH - 1; dy++) {
          putSafePixel(g, divX, dy, accent);
        }
      }
    }
    return g;
  };
  const powGridP1 = buildPowerGrid(false);
  const powGridP2 = buildPowerGrid(true);

  // 4. Retratos P1 & P2
  const buildPortraitGrid = (tag: string) => {
    const g = createEmptyGrid(spPort, spPort);
    drawStyledBox(g, 0, 0, spPort, spPort, shiftHex(dark, 14), light, '#09090b', arch, 0);
    for (let dy = 3; dy < spPort - 3; dy++) {
      for (let dx = 3; dx < spPort - 3; dx++) {
        const nx = (dx - spPort / 2) / (spPort * 0.35);
        const ny = (dy - spPort * 0.4) / (spPort * 0.36);
        if (nx * nx + ny * ny < 0.38 || (dy > spPort * 0.56 && Math.abs(nx) < 0.62)) {
          putSafePixel(g, dx, dy, mixHex(secondary, dark, 0.32));
        } else {
          putSafePixel(g, dx, dy, mixHex(primary, dark, 0.68));
        }
      }
    }
    if (options.includeOrnaments) {
      for (let i = 0; i < 4; i++) {
        putSafePixel(g, i + 1, 1, accent);
        putSafePixel(g, spPort - 2 - i, spPort - 2, accent);
      }
    }
    drawPixelText(g, tag, 4, spPort - 10, light, '#09090b', 1);
    return g;
  };
  const portGridP1 = buildPortraitGrid((options.labelText || 'P1').slice(0, 2));
  const portGridP2 = buildPortraitGrid('P2');

  // 5. Temporizador
  const timerGrid = createEmptyGrid(spTimerW, spTimerH);
  drawStyledBox(timerGrid, 0, 0, spTimerW, spTimerH, shiftHex(dark, 12), accent, '#09090b', arch, 0);
  drawPixelText(
    timerGrid,
    '99',
    Math.max(2, Math.round((spTimerW - 11) / 2)),
    Math.max(2, Math.round((spTimerH - 7) / 2)),
    light,
    dark,
    1
  );

  // 6. Panel de Menú
  const menuGrid = createEmptyGrid(spMenuW, spMenuH);
  drawStyledBox(menuGrid, 0, 0, spMenuW, spMenuH, dark, light, '#09090b', arch, 0);
  for (let dy = 3; dy < 11; dy++) {
    for (let dx = 3; dx < spMenuW - 3; dx++) {
      putSafePixel(menuGrid, dx, dy, shiftHex(primary, -30));
    }
  }
  drawPixelText(menuGrid, 'MENU', 6, 4, light, '#09090b', 1);
  for (let dx = 5; dx < spMenuW - 5; dx++) {
    putSafePixel(menuGrid, dx, 14, accent);
    putSafePixel(menuGrid, dx, 18, shiftHex(dark, 28));
  }

  // 7. Icono / Insignia Ronda
  const iconGrid = createEmptyGrid(spIcon, spIcon);
  const icx = Math.floor(spIcon / 2);
  const icy = Math.floor(spIcon / 2);
  const ir = Math.max(4, Math.floor(spIcon * 0.4));
  for (let dy = -ir; dy <= ir; dy++) {
    for (let dx = -ir; dx <= ir; dx++) {
      const dist = Math.hypot(dx, dy);
      if (dist <= ir && dist >= ir - 1.6) {
        putSafePixel(iconGrid, icx + dx, icy + dy, accent);
      } else if (dist < ir - 1.6) {
        putSafePixel(iconGrid, icx + dx, icy + dy, danger);
      }
    }
  }

  // Proportional non-overlapping coordinates for selected format & spatial preset
  const sideGap = Math.round(w * 0.035);
  const innerGap = Math.max(6, Math.round(w * 0.012));
  const topY = Math.round(h * 0.055);
  const portSize = Math.max(28, Math.round(h * 0.145));
  const timerW = Math.max(36, Math.round(h * 0.145));
  const timerH = Math.max(26, Math.round(h * 0.11));
  const halfAvailable = Math.floor(w / 2) - Math.ceil(timerW / 2) - sideGap - innerGap * 2;
  const barW = Math.max(72, Math.round(halfAvailable - portSize));
  const barH = Math.max(18, Math.round(portSize * 0.48));
  const powW = Math.max(64, Math.round(w * 0.27));
  const powH = Math.max(18, Math.round(h * 0.068));
  const menuW = Math.max(70, Math.round(w * 0.22));
  const menuH = Math.max(24, Math.round(h * 0.088));
  const iconSize = Math.max(20, Math.round(h * 0.072));

  const timerX = Math.round((w - timerW) / 2);
  let timerY = topY;

  let p1PortX = sideGap;
  let p1PortY = topY;
  let p2PortX = w - sideGap - portSize;
  let p2PortY = topY;
  let p1BarX = p1PortX + portSize + innerGap;
  let p1BarY = topY + Math.round((portSize - barH) * 0.25);
  let p2BarX = p2PortX - innerGap - barW;
  let p2BarY = p1BarY;
  let iconX = timerX + Math.round((timerW - iconSize) / 2);
  let iconY = timerY + timerH + Math.round(h * 0.018);
  let pow1X = sideGap;
  let pow1Y = h - powH - Math.round(h * 0.055);
  let pow2X = w - sideGap - powW;
  let pow2Y = pow1Y;
  const menuX = Math.round((w - menuW) / 2);
  const menuY = h - menuH - Math.round(h * 0.05);

  if (layoutPresetId === 'street_fighter') {
    // Wide outer life bars, portraits flanking center timer
    p1BarX = sideGap;
    p1BarY = topY + Math.round(h * 0.015);
    p1PortX = p1BarX + barW + innerGap;
    p1PortY = topY;
    p2PortX = timerX + timerW + innerGap;
    p2PortY = topY;
    p2BarX = p2PortX + portSize + innerGap;
    p2BarY = p1BarY;
    iconX = p1BarX;
    iconY = p1BarY + barH + Math.round(h * 0.018);
  } else if (layoutPresetId === 'garou') {
    // Compact top bars with centered timer slightly lower and inset bottom gauges
    timerY = topY + Math.round(h * 0.015);
    p1PortX = sideGap;
    p1PortY = topY;
    p1BarX = p1PortX + portSize + innerGap;
    p1BarY = topY + Math.round(h * 0.018);
    p2PortX = w - sideGap - portSize;
    p2PortY = topY;
    p2BarX = p2PortX - innerGap - barW;
    p2BarY = p1BarY;
    pow1X = sideGap + Math.round(w * 0.02);
    pow2X = w - sideGap - Math.round(w * 0.02) - powW;
    iconX = timerX + Math.round((timerW - iconSize) / 2);
    iconY = timerY + timerH + Math.round(h * 0.022);
  } else if (layoutPresetId === 'guilty_gear') {
    // Top flush life bars + icons tucked directly beneath outer portraits
    p1PortX = sideGap;
    p1PortY = topY;
    p1BarX = p1PortX + portSize + innerGap;
    p1BarY = topY;
    p2PortX = w - sideGap - portSize;
    p2PortY = topY;
    p2BarX = p2PortX - innerGap - barW;
    p2BarY = topY;
    iconX = p1PortX + Math.round((portSize - iconSize) / 2);
    iconY = p1PortY + portSize + Math.round(h * 0.016);
    pow1Y = h - powH - Math.round(h * 0.045);
    pow2Y = pow1Y;
  } else if (layoutPresetId === 'darkstalkers') {
    // Portraits close to center timer, outer health bars, centered round badge under timer
    p1BarX = sideGap;
    p1BarY = topY + Math.round(h * 0.022);
    p1PortX = timerX - innerGap - portSize;
    p1PortY = topY + Math.round(h * 0.008);
    p2PortX = timerX + timerW + innerGap;
    p2PortY = p1PortY;
    p2BarX = w - sideGap - barW;
    p2BarY = p1BarY;
    iconX = timerX + Math.round((timerW - iconSize) / 2);
    iconY = timerY + timerH + Math.round(h * 0.02);
  }

  const clampPos = (px: number, py: number, cw: number, ch: number) => ({
    x: Math.max(0, Math.min(w - cw, Math.round(px))),
    y: Math.max(0, Math.min(h - ch, Math.round(py))),
  });

  const defs: Array<{
    id: HudCanvasWidgetId;
    label: string;
    defX: number;
    defY: number;
    width: number;
    height: number;
    defaultVisible: boolean;
    grid: (string | null)[][];
  }> = [
    {
      id: 'portrait_p1',
      label: 'Retrato P1',
      defX: p1PortX,
      defY: p1PortY,
      width: portSize,
      height: portSize,
      defaultVisible: true,
      grid: portGridP1,
    },
    {
      id: 'portrait_p2',
      label: 'Retrato P2',
      defX: p2PortX,
      defY: p2PortY,
      width: portSize,
      height: portSize,
      defaultVisible: true,
      grid: portGridP2,
    },
    {
      id: 'life_bar_p1',
      label: `Vida ${options.labelText || 'P1'}`,
      defX: p1BarX,
      defY: p1BarY,
      width: barW,
      height: barH,
      defaultVisible: true,
      grid: p1Grid,
    },
    {
      id: 'life_bar_p2',
      label: 'Vida P2',
      defX: p2BarX,
      defY: p2BarY,
      width: barW,
      height: barH,
      defaultVisible: true,
      grid: p2Grid,
    },
    {
      id: 'timer',
      label: 'Temporizador',
      defX: timerX,
      defY: timerY,
      width: timerW,
      height: timerH,
      defaultVisible: true,
      grid: timerGrid,
    },
    {
      id: 'power_bar',
      label: 'Medidor P1',
      defX: pow1X,
      defY: pow1Y,
      width: powW,
      height: powH,
      defaultVisible: true,
      grid: powGridP1,
    },
    {
      id: 'power_bar_p2',
      label: 'Medidor P2',
      defX: pow2X,
      defY: pow2Y,
      width: powW,
      height: powH,
      defaultVisible: true,
      grid: powGridP2,
    },
    {
      id: 'menu_panel',
      label: 'Menús',
      defX: menuX,
      defY: menuY,
      width: menuW,
      height: menuH,
      defaultVisible: true,
      grid: menuGrid,
    },
    {
      id: 'icon_badge',
      label: 'Iconos',
      defX: iconX,
      defY: iconY,
      width: iconSize,
      height: iconSize,
      defaultVisible: true,
      grid: iconGrid,
    },
  ];

  return defs.map((def) => {
    const prev = previousPlacements?.[def.id];
    const pos = clampPos(prev?.x ?? def.defX, prev?.y ?? def.defY, def.width, def.height);
    return {
      id: def.id,
      label: def.label,
      visible: prev?.visible ?? def.defaultVisible,
      x: pos.x,
      y: pos.y,
      width: def.width,
      height: def.height,
      grid: def.grid,
      dataUrl: gridToPreviewDataUrl(def.grid, 160),
    };
  });
}

export function compositeHudWidgetsToLayers(
  widgets: HudCanvasWidget[],
  hudWidth: number,
  hudHeight: number,
  targetCanvasW: number,
  targetCanvasH: number,
  styleName: string
): {
  compositeGrid: (string | null)[][];
  commitPayload: StudioGeneratedLayerCommitPayload;
} {
  const srcW = Math.max(32, hudWidth);
  const srcH = Math.max(32, hudHeight);
  const outW = Math.max(16, Math.min(512, Math.round(targetCanvasW)));
  const outH = Math.max(16, Math.min(512, Math.round(targetCanvasH)));
  const subLayers: StudioGeneratedLayerSpec[] = [];

  for (const wid of widgets) {
    if (!wid.visible) continue;
    const layerGrid = createEmptyGrid(outW, outH);
    const spH = wid.grid.length;
    const spW = wid.grid[0]?.length || 0;
    if (spW <= 0 || spH <= 0) continue;

    const dstX = Math.round((wid.x / srcW) * outW);
    const dstY = Math.round((wid.y / srcH) * outH);
    const dstW = Math.max(1, Math.round((wid.width / srcW) * outW));
    const dstH = Math.max(1, Math.round((wid.height / srcH) * outH));

    for (let dy = 0; dy < dstH; dy++) {
      const ty = dstY + dy;
      if (ty < 0 || ty >= outH) continue;
      const sy = Math.min(spH - 1, Math.floor((dy / dstH) * spH));
      for (let dx = 0; dx < dstW; dx++) {
        const tx = dstX + dx;
        if (tx < 0 || tx >= outW) continue;
        const sx = Math.min(spW - 1, Math.floor((dx / dstW) * spW));
        const c = wid.grid[sy]?.[sx] ?? null;
        if (c) layerGrid[ty][tx] = c;
      }
    }
    subLayers.push({
      name: `HUD · ${wid.label}`,
      colorTag: '#f59e0b',
      grid: layerGrid,
    });
  }

  const compositeGrid = mergeGrids(
    subLayers.map((s) => s.grid),
    outW,
    outH
  );

  return {
    compositeGrid,
    commitPayload: {
      groupName: `HUD Modular (${styleName})`,
      groupColor: '#f59e0b',
      wrapInGroup: true,
      subLayers,
    },
  };
}

