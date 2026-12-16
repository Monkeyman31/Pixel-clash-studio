import type {
  FxAuraConfig,
  FxDeformerConfig,
  FxFluidConfig,
  FxGeneratorConfig,
  FxMaterialComposerConfig,
  FxMovementConfig,
} from '../types';

export const DEFAULT_FX_MOVEMENT: FxMovementConfig = {
  lockMovement: false,
  stabilizeCenter: false,
  vertical: 0,
  horizontal: 0,
  radial: 0,
  orbital: 0,
  random: 0,
  oscillationEnabled: false,
  oscillationAmplitude: 28,
  oscillationFrequency: 100,
  oscillationIntensity: 65,
  floatEnabled: false,
  floatHeight: 28,
  floatSpeed: 100,
  floatCycle: 0,
  tremorEnabled: false,
  tremorStrength: 24,
  tremorDirectionDeg: 0,
  tremorSpeed: 200,
  turbulenceEnabled: false,
  turbulenceIntensity: 32,
  turbulenceScale: 100,
  turbulenceInfluence: 65,
  seed: 42,
};

export interface FxMovementPreset {
  id: string;
  name: string;
  description: string;
  config: FxMovementConfig;
}

export const FX_MOVEMENT_PRESETS: FxMovementPreset[] = [
  {
    id: 'static_locked',
    name: 'Bloqueado (Estático)',
    description: 'Anula por completo flotación, oscilación, temblor, turbulencia y desplazamientos.',
    config: {
      ...DEFAULT_FX_MOVEMENT,
      lockMovement: true,
      stabilizeCenter: true,
    },
  },
  {
    id: 'stabilized_only',
    name: 'Centro Estabilizado',
    description: 'Elimina la deriva vertical u horizontal automática conservando el parpadeo interno.',
    config: {
      ...DEFAULT_FX_MOVEMENT,
      stabilizeCenter: true,
    },
  },
  {
    id: 'soft_float',
    name: 'Flotación Suave',
    description: 'Levitación cíclica armónica ideal para auras, orbes e íconos mágicos.',
    config: {
      ...DEFAULT_FX_MOVEMENT,
      stabilizeCenter: true,
      floatEnabled: true,
      floatHeight: 32,
      floatSpeed: 100,
      floatCycle: 0,
    },
  },
  {
    id: 'rhythmic_oscillation',
    name: 'Oscilación Rítmica',
    description: 'Vaivén horizontal y vertical controlado con precisión de ciclo.',
    config: {
      ...DEFAULT_FX_MOVEMENT,
      stabilizeCenter: true,
      oscillationEnabled: true,
      oscillationAmplitude: 36,
      oscillationFrequency: 120,
      oscillationIntensity: 75,
    },
  },
  {
    id: 'electric_tremor',
    name: 'Temblor Eléctrico',
    description: 'Vibración rápida para chispas, electricidad e impactos cargados.',
    config: {
      ...DEFAULT_FX_MOVEMENT,
      stabilizeCenter: true,
      tremorEnabled: true,
      tremorStrength: 34,
      tremorDirectionDeg: 0,
      tremorSpeed: 260,
    },
  },
  {
    id: 'organic_turbulence',
    name: 'Turbulencia Orgánica',
    description: 'Distorsión fluida en píxeles nítidos para humo, fuego y plasma.',
    config: {
      ...DEFAULT_FX_MOVEMENT,
      stabilizeCenter: true,
      turbulenceEnabled: true,
      turbulenceIntensity: 42,
      turbulenceScale: 95,
      turbulenceInfluence: 75,
    },
  },
  {
    id: 'orbital_energy',
    name: 'Órbita Energética',
    description: 'Trayectoria orbital continua con ligero pulso radial.',
    config: {
      ...DEFAULT_FX_MOVEMENT,
      stabilizeCenter: true,
      orbital: 38,
      radial: 14,
      floatEnabled: true,
      floatHeight: 16,
      floatSpeed: 100,
      floatCycle: 0,
    },
  },
];

function hash2d(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothNoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash2d(ix, iy, seed);
  const b = hash2d(ix + 1, iy, seed);
  const c = hash2d(ix, iy + 1, seed);
  const d = hash2d(ix + 1, iy + 1, seed);
  return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
}

function createEmptyGrid(w: number, h: number): (string | null)[][] {
  return Array.from({ length: h }, () => Array<string | null>(w).fill(null));
}

function cloneGrid(grid: (string | null)[][]): (string | null)[][] {
  return grid.map((row) => [...row]);
}

interface GridCentroid {
  cx: number;
  cy: number;
  count: number;
}

function computeGridCentroid(grid: (string | null)[][]): GridCentroid {
  const h = grid.length;
  const w = h > 0 ? grid[0].length : 0;
  let sumX = 0;
  let sumY = 0;
  let minX = w;
  let maxX = -1;
  let minY = h;
  let maxY = -1;
  let count = 0;

  for (let y = 0; y < h; y++) {
    const row = grid[y];
    for (let x = 0; x < w; x++) {
      if (row[x]) {
        sumX += x;
        sumY += y;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        count++;
      }
    }
  }

  if (count === 0) {
    return { cx: w / 2, cy: h / 2, count: 0 };
  }

  const massX = sumX / count;
  const massY = sumY / count;
  const bboxX = (minX + maxX) / 2;
  const bboxY = (minY + maxY) / 2;
  return {
    cx: massX * 0.65 + bboxX * 0.35,
    cy: massY * 0.65 + bboxY * 0.35,
    count,
  };
}

function translateGridNearest(
  grid: (string | null)[][],
  dx: number,
  dy: number
): (string | null)[][] {
  const h = grid.length;
  const w = h > 0 ? grid[0].length : 0;
  const ix = Math.round(dx);
  const iy = Math.round(dy);
  if (ix === 0 && iy === 0) return cloneGrid(grid);

  const out = createEmptyGrid(w, h);
  for (let y = 0; y < h; y++) {
    const srcY = y - iy;
    if (srcY < 0 || srcY >= h) continue;
    const srcRow = grid[srcY];
    const dstRow = out[y];
    for (let x = 0; x < w; x++) {
      const srcX = x - ix;
      if (srcX >= 0 && srcX < w) {
        dstRow[x] = srcRow[srcX];
      }
    }
  }
  return out;
}

/**
 * Anchors every non-empty frame's centroid to the median centroid across the sequence.
 * Cancels unintended upward/downward bounding-box drift while preserving internal detail.
 */
export function stabilizeSequenceFrames(
  frames: (string | null)[][][],
  referenceFrames?: (string | null)[][][]
): (string | null)[][][] {
  if (frames.length <= 1) return frames.map(cloneGrid);

  const basis = referenceFrames && referenceFrames.length === frames.length ? referenceFrames : frames;
  const centroids = basis.map(computeGridCentroid);
  const populated = centroids.filter((c) => c.count > 0);
  if (populated.length <= 1) return frames.map(cloneGrid);

  const sortedX = [...populated].sort((a, b) => a.cx - b.cx);
  const sortedY = [...populated].sort((a, b) => a.cy - b.cy);
  const mid = Math.floor(populated.length / 2);
  const anchorX = sortedX[mid].cx;
  const anchorY = sortedY[mid].cy;

  return frames.map((frame, idx) => {
    const c = centroids[idx];
    if (c.count === 0) return cloneGrid(frame);
    return translateGridNearest(frame, anchorX - c.cx, anchorY - c.cy);
  });
}

export function isFxMovementConfigured(cfg: FxMovementConfig): boolean {
  if (cfg.lockMovement || cfg.stabilizeCenter) return true;
  if (
    cfg.vertical !== 0 ||
    cfg.horizontal !== 0 ||
    cfg.radial !== 0 ||
    cfg.orbital !== 0 ||
    cfg.random !== 0
  ) {
    return true;
  }
  return (
    cfg.oscillationEnabled ||
    cfg.floatEnabled ||
    cfg.tremorEnabled ||
    cfg.turbulenceEnabled
  );
}

/**
 * Applies explicit, non-destructive movement physics across an animated or static frame sequence.
 * When `lockMovement` is active, disables all float/oscillation/tremor/turbulence/directional
 * displacements and stabilizes native frame drift so the effect stays cleanly anchored.
 */
export function applyMovementConfigToSequence(
  frames: (string | null)[][][],
  cfg: FxMovementConfig,
  livePhaseOffset: number = 0,
  referenceFrames?: (string | null)[][][]
): (string | null)[][][] {
  if (!frames || frames.length === 0) return [];

  if (cfg.lockMovement) {
    // Freeze spatial drift and bypass all additive motion layers
    return stabilizeSequenceFrames(frames, referenceFrames);
  }

  const working = cfg.stabilizeCenter
    ? stabilizeSequenceFrames(frames, referenceFrames)
    : frames.map(cloneGrid);

  const hasDynamicMotion =
    cfg.vertical !== 0 ||
    cfg.horizontal !== 0 ||
    cfg.radial !== 0 ||
    cfg.orbital !== 0 ||
    cfg.random !== 0 ||
    cfg.oscillationEnabled ||
    cfg.floatEnabled ||
    cfg.tremorEnabled ||
    cfg.turbulenceEnabled;

  if (!hasDynamicMotion) {
    return working;
  }

  const total = working.length;
  const seed = cfg.seed || 42;

  return working.map((srcGrid, frameIdx) => {
    const h = srcGrid.length;
    const w = h > 0 ? srcGrid[0].length : 0;
    if (w === 0 || h === 0) return cloneGrid(srcGrid);

    const minDim = Math.min(w, h);
    const phase = total > 1 ? frameIdx / total : livePhaseOffset % 1;
    const linearRamp = total > 1 ? frameIdx / Math.max(1, total - 1) - 0.5 : 0;

    // 1. Directional & orbital offsets
    let offsetX = 0;
    let offsetY = 0;

    if (cfg.horizontal !== 0) {
      const span = (cfg.horizontal / 100) * (w * 0.45);
      offsetX += total > 1 ? linearRamp * span : span * 0.45;
    }
    if (cfg.vertical !== 0) {
      const span = (cfg.vertical / 100) * (h * 0.45);
      offsetY += total > 1 ? linearRamp * span : span * 0.45;
    }

    if (cfg.orbital !== 0) {
      const radius = (Math.abs(cfg.orbital) / 100) * (minDim * 0.22);
      const dir = cfg.orbital >= 0 ? 1 : -1;
      const angle = phase * Math.PI * 2 * dir;
      offsetX += Math.cos(angle) * radius;
      offsetY += Math.sin(angle) * radius;
    }

    if (cfg.random > 0) {
      const jitterRange = (cfg.random / 100) * Math.max(2, minDim * 0.14);
      const rx = hash2d(frameIdx + 1.3, seed * 0.17, seed) * 2 - 1;
      const ry = hash2d(seed * 0.31, frameIdx + 7.9, seed + 13) * 2 - 1;
      offsetX += rx * jitterRange;
      offsetY += ry * jitterRange;
    }

    // 2. Oscillation
    if (cfg.oscillationEnabled && cfg.oscillationAmplitude > 0 && cfg.oscillationIntensity > 0) {
      const cycles = Math.max(1, Math.round(cfg.oscillationFrequency / 100));
      const ampPx =
        (cfg.oscillationAmplitude / 100) *
        (cfg.oscillationIntensity / 100) *
        Math.max(2, minDim * 0.18);
      const theta = phase * Math.PI * 2 * cycles;
      offsetX += Math.sin(theta) * ampPx;
      offsetY += Math.cos(theta * 2) * ampPx * 0.45;
    }

    // 3. Float
    if (cfg.floatEnabled && cfg.floatHeight > 0) {
      const cycles = Math.max(1, Math.round(cfg.floatSpeed / 100));
      const cycleRad = (cfg.floatCycle * Math.PI) / 180;
      const ampPx = (cfg.floatHeight / 100) * Math.max(2, h * 0.18);
      offsetY += -Math.sin(phase * Math.PI * 2 * cycles + cycleRad) * ampPx;
    }

    // 4. Tremor
    if (cfg.tremorEnabled && cfg.tremorStrength > 0) {
      const speedMult = Math.max(1, Math.round(cfg.tremorSpeed / 60));
      const stepIndex = frameIdx * speedMult + Math.floor(livePhaseOffset * 24);
      const ampPx = (cfg.tremorStrength / 100) * Math.max(1.2, minDim * 0.09);
      const n1 = hash2d(stepIndex * 3.1, seed, seed + 5) * 2 - 1;
      const n2 = hash2d(seed, stepIndex * 4.7, seed + 19) * 2 - 1;
      if (cfg.tremorDirectionDeg > 0) {
        const rad = (cfg.tremorDirectionDeg * Math.PI) / 180;
        const proj = n1 * ampPx * 1.25;
        const perp = n2 * ampPx * 0.28;
        offsetX += Math.cos(rad) * proj - Math.sin(rad) * perp;
        offsetY += Math.sin(rad) * proj + Math.cos(rad) * perp;
      } else {
        offsetX += n1 * ampPx;
        offsetY += n2 * ampPx;
      }
    }

    // Radial scale factor
    const radialScale =
      cfg.radial !== 0
        ? Math.max(
            0.45,
            1 +
              (cfg.radial / 100) *
                0.42 *
                (total > 1 ? Math.sin(phase * Math.PI) : 1)
          )
        : 1;

    const useTurb =
      cfg.turbulenceEnabled &&
      cfg.turbulenceIntensity > 0 &&
      cfg.turbulenceInfluence > 0;
    const turbAmp = useTurb
      ? (cfg.turbulenceIntensity / 100) *
        (cfg.turbulenceInfluence / 100) *
        Math.max(1.5, minDim * 0.12)
      : 0;
    const turbFreq = Math.max(0.06, 0.24 * (100 / Math.max(15, cfg.turbulenceScale)));

    // Fast path when only integer translation is needed
    if (radialScale === 1 && !useTurb) {
      return translateGridNearest(srcGrid, offsetX, offsetY);
    }

    // Inverse pixel-crisp sampling with radial scaling and turbulence field
    const basisGrid =
      referenceFrames && referenceFrames[frameIdx] ? referenceFrames[frameIdx] : srcGrid;
    const centroid = computeGridCentroid(basisGrid);
    const pivotX = centroid.count > 0 ? centroid.cx : w / 2;
    const pivotY = centroid.count > 0 ? centroid.cy : h / 2;
    const out = createEmptyGrid(w, h);
    const phaseTime = phase * Math.PI * 2;

    for (let y = 0; y < h; y++) {
      const dstRow = out[y];
      for (let x = 0; x < w; x++) {
        // Undo global offset
        let sx = x - offsetX;
        let sy = y - offsetY;

        // Undo radial scaling around effect centroid
        if (radialScale !== 1) {
          sx = pivotX + (sx - pivotX) / radialScale;
          sy = pivotY + (sy - pivotY) / radialScale;
        }

        // Apply pixel-crisp noise turbulence
        if (useTurb) {
          const nx =
            smoothNoise(
              x * turbFreq + Math.cos(phaseTime) * 2.1,
              y * turbFreq + Math.sin(phaseTime) * 2.1,
              seed + 101
            ) *
              2 -
            1;
          const ny =
            smoothNoise(
              x * turbFreq - Math.sin(phaseTime) * 2.1 + 17.3,
              y * turbFreq + Math.cos(phaseTime) * 2.1 + 9.1,
              seed + 211
            ) *
              2 -
            1;
          sx -= nx * turbAmp;
          sy -= ny * turbAmp;
        }

        const rx = Math.round(sx);
        const ry = Math.round(sy);
        if (rx >= 0 && rx < w && ry >= 0 && ry < h) {
          dstRow[x] = srcGrid[ry][rx];
        }
      }
    }

    return out;
  });
}

export interface FxMotionIndicators {
  locked: boolean;
  stabilized: boolean;
  hasFloat: boolean;
  hasOscillation: boolean;
  hasTremor: boolean;
  hasTurbulence: boolean;
  hasDirectional: boolean;
  activeBadges: Array<{
    key: 'locked' | 'stabilized' | 'float' | 'oscillation' | 'tremor' | 'turbulence' | 'directional';
    label: string;
  }>;
  sourceOrigins: string[];
}

export function detectActiveMotionIndicators(params: {
  movementConfig: FxMovementConfig;
  deformers: FxDeformerConfig;
  auraConfig: FxAuraConfig;
  fluidConfig: FxFluidConfig;
  genConfig: FxGeneratorConfig;
  composer: FxMaterialComposerConfig;
  effectiveSource: string;
}): FxMotionIndicators {
  const {
    movementConfig,
    deformers,
    auraConfig,
    fluidConfig,
    genConfig,
    composer,
    effectiveSource,
  } = params;

  const sourceOrigins: string[] = [];

  if (movementConfig.lockMovement) {
    return {
      locked: true,
      stabilized: true,
      hasFloat: false,
      hasOscillation: false,
      hasTremor: false,
      hasTurbulence: false,
      hasDirectional: false,
      activeBadges: [{ key: 'locked', label: 'Movimiento Bloqueado' }],
      sourceOrigins: ['Bloqueo total activo: flotación, oscilación, temblor y turbulencia anulados'],
    };
  }

  // Inspect intrinsic generators / deformers for visible traceability
  const deformerOsc = deformers.wave > 5 || deformers.flow > 5;
  const deformerTremor =
    deformers.vibration > 5 ||
    (composer.enabled && composer.energy.enabled && composer.energy.vibration > 10);
  const deformerTurb =
    deformers.turbulence > 5 ||
    deformers.distortion > 5 ||
    deformers.noise > 15 ||
    (composer.enabled && composer.energy.enabled && composer.energy.turbulence > 10);

  if (deformers.flow > 5) sourceOrigins.push(`Deformador Flujo (${deformers.flow}%)`);
  if (deformers.wave > 5) sourceOrigins.push(`Deformador Onda (${deformers.wave}%)`);
  if (deformers.vibration > 5) sourceOrigins.push(`Deformador Vibración (${deformers.vibration}%)`);
  if (deformers.turbulence > 5) sourceOrigins.push(`Deformador Turbulencia (${deformers.turbulence}%)`);
  if (deformers.distortion > 5) sourceOrigins.push(`Deformador Distorsión (${deformers.distortion}%)`);

  const fluidGravity = fluidConfig.gravity ?? 0;
  const fluidChaos = fluidConfig.chaos ?? 0;

  if (
    effectiveSource === 'fluids' ||
    fluidConfig.turbulence > 10 ||
    fluidGravity !== 0 ||
    fluidConfig.ripple > 10
  ) {
    if (fluidConfig.turbulence > 10) sourceOrigins.push(`Fluidos Turbulencia (${fluidConfig.turbulence}%)`);
    if (fluidGravity !== 0) sourceOrigins.push(`Fluidos Gravedad/Flotación (${fluidGravity})`);
    if (fluidChaos > 10) sourceOrigins.push(`Fluidos Caos (${fluidChaos}%)`);
  }

  if (effectiveSource === 'aura') {
    if (auraConfig.showCoreEnergy || auraConfig.components.smoke.enabled) {
      sourceOrigins.push('Aura: núcleo / humo ascendente');
    }
    if (auraConfig.components.rocks.enabled) {
      sourceOrigins.push('Aura: flotación de rocas');
    }
    if (auraConfig.turbulence > 10) {
      sourceOrigins.push(`Aura Turbulencia (${auraConfig.turbulence}%)`);
    }
  }

  if (effectiveSource === 'generator' && genConfig.modifiers.chaos > 15) {
    sourceOrigins.push(`Forma Caos (${genConfig.modifiers.chaos}%)`);
  }

  if (effectiveSource === 'pixelfx') {
    sourceOrigins.push('PixelFX: animación nativa del preset');
  }

  const hasFloat =
    movementConfig.floatEnabled ||
    (effectiveSource === 'aura' && auraConfig.components.rocks.enabled) ||
    (effectiveSource === 'fluids' && Math.abs(fluidGravity) > 10);

  const hasOscillation =
    movementConfig.oscillationEnabled ||
    deformerOsc ||
    (effectiveSource === 'fluids' && fluidConfig.ripple > 15);

  const hasTremor =
    movementConfig.tremorEnabled ||
    deformerTremor;

  const hasTurbulence =
    movementConfig.turbulenceEnabled ||
    deformerTurb ||
    (effectiveSource === 'aura' && auraConfig.turbulence > 12) ||
    (effectiveSource === 'fluids' && (fluidConfig.turbulence > 12 || fluidChaos > 15));

  const hasDirectional =
    movementConfig.vertical !== 0 ||
    movementConfig.horizontal !== 0 ||
    movementConfig.radial !== 0 ||
    movementConfig.orbital !== 0 ||
    movementConfig.random !== 0;

  const activeBadges: FxMotionIndicators['activeBadges'] = [];
  if (movementConfig.stabilizeCenter) {
    activeBadges.push({ key: 'stabilized', label: 'Centro Estabilizado' });
  }
  if (hasFloat) {
    activeBadges.push({ key: 'float', label: 'Flotación' });
  }
  if (hasOscillation) {
    activeBadges.push({ key: 'oscillation', label: 'Oscilación' });
  }
  if (hasTremor) {
    activeBadges.push({ key: 'tremor', label: 'Temblor' });
  }
  if (hasTurbulence) {
    activeBadges.push({ key: 'turbulence', label: 'Turbulencia' });
  }
  if (hasDirectional) {
    activeBadges.push({ key: 'directional', label: 'Desplazamiento' });
  }

  return {
    locked: false,
    stabilized: movementConfig.stabilizeCenter,
    hasFloat,
    hasOscillation,
    hasTremor,
    hasTurbulence,
    hasDirectional,
    activeBadges,
    sourceOrigins,
  };
}
