import {
  ActionTag,
  AnimationClip,
  AssetLibraryItem,
  FightingAnimSlotCategory,
  FightingAnimSlotId,
  FightingControlActionId,
  FightingControlBindings,
  FightingJumpDirection,
  FightingMovementConfig,
  FightingMovementPresetId,
  FightingResolvedAnimMapping,
  Frame,
  LayerGroup,
} from '../types';
import { compositeFrame, createEmptyGrid } from './pixelMath';

export const FIGHTING_CONTROLS_STORAGE_KEY = 'pixelclash_fighting_controls_v1';
export const FIGHTING_ANIM_OVERRIDES_STORAGE_KEY = 'pixelclash_fighting_anim_overrides_v1';
export const FIGHTING_MOVEMENT_STORAGE_KEY = 'pixelclash_fighting_movement_v1';

export const DEFAULT_FIGHTING_CONTROLS: FightingControlBindings = {
  moveLeft: 'a',
  moveRight: 'd',
  jump: 'w',
  crouch: 's',
  guard: 'b',
  lightAttack: 'j',
  mediumAttack: 'k',
  heavyAttack: 'l',
  special: 'u',
  hyper: 'i',
  dash: 'Shift',
  customInputs: [],
};

export interface FightingControlMeta {
  id: FightingControlActionId;
  label: string;
  shortLabel: string;
  description: string;
  linkedSlotId?: FightingAnimSlotId;
}

export const FIGHTING_CONTROL_META: FightingControlMeta[] = [
  {
    id: 'moveLeft',
    label: 'Mover Izquierda',
    shortLabel: 'Izq.',
    description: 'Desplazamiento hacia atrás / izquierda en el visor.',
    linkedSlotId: 'walk',
  },
  {
    id: 'moveRight',
    label: 'Mover Derecha',
    shortLabel: 'Der.',
    description: 'Avance hacia el rival / derecha en el visor.',
    linkedSlotId: 'walk',
  },
  {
    id: 'jump',
    label: 'Salto',
    shortLabel: 'Salto',
    description: 'Salto vertical y arcos de salto aéreo.',
    linkedSlotId: 'jump',
  },
  {
    id: 'crouch',
    label: 'Agacharse',
    shortLabel: 'Agachar',
    description: 'Postura baja y acceso a ataques agachados.',
    linkedSlotId: 'crouch',
  },
  {
    id: 'guard',
    label: 'Guardia',
    shortLabel: 'Guardia',
    description: 'Bloqueo defensivo frente a ataques del oponente.',
    linkedSlotId: 'guard',
  },
  {
    id: 'lightAttack',
    label: 'Ataque Ligero',
    shortLabel: 'Ligero',
    description: 'Golpe rápido (Normal 1 / LP). En aire usa Air 1; agachado usa Crouch Hit 1.',
    linkedSlotId: 'normal_1',
  },
  {
    id: 'mediumAttack',
    label: 'Ataque Medio',
    shortLabel: 'Medio',
    description: 'Golpe medio (Normal 2 / MP). En aire usa Air 2; agachado usa Crouch Hit 2.',
    linkedSlotId: 'normal_2',
  },
  {
    id: 'heavyAttack',
    label: 'Ataque Fuerte',
    shortLabel: 'Fuerte',
    description: 'Golpe pesado de largo alcance (Normal 3 / HP).',
    linkedSlotId: 'normal_3',
  },
  {
    id: 'special',
    label: 'Especiales',
    shortLabel: 'Especial',
    description: 'Ejecuta Special 1 o Proyectil si está asignado.',
    linkedSlotId: 'special_1',
  },
  {
    id: 'hyper',
    label: 'Hyper',
    shortLabel: 'Hyper',
    description: 'Movimiento Súper / Hyper con destello cinemático.',
    linkedSlotId: 'hyper_1',
  },
  {
    id: 'dash',
    label: 'Dash',
    shortLabel: 'Dash',
    description: 'Impulso rápido hacia adelante o atrás (Run / Dash).',
    linkedSlotId: 'run',
  },
];

export function formatKeyDisplay(rawKey: string): string {
  if (!rawKey) return '—';
  if (rawKey === ' ') return 'Espacio';
  if (rawKey === 'ArrowLeft') return '←';
  if (rawKey === 'ArrowRight') return '→';
  if (rawKey === 'ArrowUp') return '↑';
  if (rawKey === 'ArrowDown') return '↓';
  if (rawKey === 'Shift') return 'Shift';
  if (rawKey === 'Control') return 'Ctrl';
  if (rawKey.length === 1) return rawKey.toUpperCase();
  return rawKey;
}

export function normalizeInputKey(rawKey: string): string {
  if (!rawKey) return '';
  if (rawKey === ' ' || rawKey === 'Spacebar') return ' ';
  if (rawKey.length === 1) return rawKey.toLowerCase();
  return rawKey;
}

export function loadFightingControlBindings(): FightingControlBindings {
  try {
    const raw = localStorage.getItem(FIGHTING_CONTROLS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_FIGHTING_CONTROLS, customInputs: [] };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_FIGHTING_CONTROLS,
      ...parsed,
      customInputs: Array.isArray(parsed?.customInputs) ? parsed.customInputs : [],
    };
  } catch {
    return { ...DEFAULT_FIGHTING_CONTROLS, customInputs: [] };
  }
}

export function saveFightingControlBindings(bindings: FightingControlBindings): void {
  try {
    localStorage.setItem(FIGHTING_CONTROLS_STORAGE_KEY, JSON.stringify(bindings));
  } catch {
    // ignore storage limits
  }
}

export function loadFightingAnimOverrides(): Partial<Record<FightingAnimSlotId, string>> {
  try {
    const raw = localStorage.getItem(FIGHTING_ANIM_OVERRIDES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveFightingAnimOverrides(
  overrides: Partial<Record<FightingAnimSlotId, string>>
): void {
  try {
    localStorage.setItem(FIGHTING_ANIM_OVERRIDES_STORAGE_KEY, JSON.stringify(overrides));
  } catch {
    // ignore storage limits
  }
}

// =========================================================
// FIGHTING MOVEMENT & JUMP TRAJECTORY ENGINE
// =========================================================

export const DEFAULT_FIGHTING_MOVEMENT_CONFIG: FightingMovementConfig = {
  walkSpeed: 145,
  runSpeed: 280,
  backDashSpeed: 235,
  jumpHeight: 82,
  airSpeed: 65,
  forwardJumpSpeed: 175,
  backwardJumpSpeed: 145,
  gravity: 1180,
  enableForwardDash: true,
  enableBackDash: true,
  enableAirDash: false,
  enableDoubleJump: false,
  enableShortHop: true,
  enableSuperJump: true,
  enableFastFall: false,
  showTrajectoryPreview: true,
};

export const FIGHTING_MOVEMENT_PRESETS: Record<
  Exclude<FightingMovementPresetId, 'custom'>,
  { label: string; subtitle: string; config: FightingMovementConfig }
> = {
  kof: {
    label: 'KOF / Garou',
    subtitle: 'Run, Short Hop, Super Jump y Roll/Backdash ágil',
    config: {
      ...DEFAULT_FIGHTING_MOVEMENT_CONFIG,
      walkSpeed: 150,
      runSpeed: 295,
      backDashSpeed: 245,
      jumpHeight: 80,
      airSpeed: 45,
      forwardJumpSpeed: 190,
      backwardJumpSpeed: 155,
      gravity: 1280,
      enableForwardDash: true,
      enableBackDash: true,
      enableAirDash: false,
      enableDoubleJump: false,
      enableShortHop: true,
      enableSuperJump: true,
      enableFastFall: false,
      showTrajectoryPreview: true,
    },
  },
  street_fighter: {
    label: 'Street Fighter',
    subtitle: 'Arco clásico firme, Dash/Backdash y sin Air Dash',
    config: {
      ...DEFAULT_FIGHTING_MOVEMENT_CONFIG,
      walkSpeed: 135,
      runSpeed: 255,
      backDashSpeed: 220,
      jumpHeight: 86,
      airSpeed: 25,
      forwardJumpSpeed: 165,
      backwardJumpSpeed: 140,
      gravity: 1080,
      enableForwardDash: true,
      enableBackDash: true,
      enableAirDash: false,
      enableDoubleJump: false,
      enableShortHop: false,
      enableSuperJump: false,
      enableFastFall: false,
      showTrajectoryPreview: true,
    },
  },
  guilty_gear: {
    label: 'Guilty Gear / BlazBlue',
    subtitle: 'Air Dash, Doble Salto, Super Jump y control aéreo alto',
    config: {
      ...DEFAULT_FIGHTING_MOVEMENT_CONFIG,
      walkSpeed: 155,
      runSpeed: 315,
      backDashSpeed: 260,
      jumpHeight: 88,
      airSpeed: 115,
      forwardJumpSpeed: 185,
      backwardJumpSpeed: 155,
      gravity: 1140,
      enableForwardDash: true,
      enableBackDash: true,
      enableAirDash: true,
      enableDoubleJump: true,
      enableShortHop: false,
      enableSuperJump: true,
      enableFastFall: true,
      showTrajectoryPreview: true,
    },
  },
  darkstalkers: {
    label: 'Darkstalkers',
    subtitle: 'Dash aéreo veloz, saltos rápidos y caída ágil',
    config: {
      ...DEFAULT_FIGHTING_MOVEMENT_CONFIG,
      walkSpeed: 160,
      runSpeed: 310,
      backDashSpeed: 255,
      jumpHeight: 84,
      airSpeed: 105,
      forwardJumpSpeed: 195,
      backwardJumpSpeed: 165,
      gravity: 1320,
      enableForwardDash: true,
      enableBackDash: true,
      enableAirDash: true,
      enableDoubleJump: false,
      enableShortHop: true,
      enableSuperJump: true,
      enableFastFall: true,
      showTrajectoryPreview: true,
    },
  },
};

export function loadFightingMovementConfig(): FightingMovementConfig {
  try {
    const raw = localStorage.getItem(FIGHTING_MOVEMENT_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_FIGHTING_MOVEMENT_CONFIG };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_FIGHTING_MOVEMENT_CONFIG,
      ...(parsed && typeof parsed === 'object' ? parsed : {}),
    };
  } catch {
    return { ...DEFAULT_FIGHTING_MOVEMENT_CONFIG };
  }
}

export function saveFightingMovementConfig(config: FightingMovementConfig): void {
  try {
    localStorage.setItem(FIGHTING_MOVEMENT_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage limits
  }
}

export function computeJumpLaunchVelocity(jumpHeightPx: number, gravityPxPerSec2: number): number {
  const safeH = Math.max(16, jumpHeightPx);
  const safeG = Math.max(200, gravityPxPerSec2);
  return -Math.sqrt(2 * safeG * safeH);
}

export function computeJumpAirTimeMs(jumpHeightPx: number, gravityPxPerSec2: number): number {
  const safeH = Math.max(16, jumpHeightPx);
  const safeG = Math.max(200, gravityPxPerSec2);
  const totalSec = 2 * Math.sqrt((2 * safeH) / safeG);
  return Math.round(totalSec * 1000);
}

export function solveGravityFromHeightAndAirTime(jumpHeightPx: number, airTimeMs: number): number {
  const safeH = Math.max(16, jumpHeightPx);
  const safeT = Math.max(0.18, airTimeMs / 1000);
  const g = (8 * safeH) / (safeT * safeT);
  return Math.round(Math.max(300, Math.min(3500, g)));
}

export interface JumpTrajectorySample {
  x: number;
  y: number;
  tMs: number;
  phase: 'ascent' | 'apex' | 'descent';
}

export interface JumpTrajectoryResult {
  points: JumpTrajectorySample[];
  start: { x: number; y: number };
  apex: { x: number; y: number; tMs: number; heightPx: number };
  descentSample: { x: number; y: number; tMs: number };
  landing: { x: number; y: number; tMs: number; distancePx: number };
  totalAirTimeMs: number;
  peakHeightPx: number;
  vy0: number;
  vx0: number;
  gravity: number;
}

export function computeJumpTrajectoryArc(
  config: FightingMovementConfig,
  direction: FightingJumpDirection,
  facing: 1 | -1,
  options?: {
    shortHop?: boolean;
    superJump?: boolean;
    originX?: number;
    originY?: number;
    steps?: number;
  }
): JumpTrajectoryResult {
  const originX = options?.originX ?? 0;
  const originY = options?.originY ?? 0;
  const steps = Math.max(12, Math.min(48, options?.steps ?? 28));

  const heightScale = options?.superJump ? 1.36 : options?.shortHop ? 0.56 : 1.0;
  const speedScale = options?.superJump ? 1.24 : options?.shortHop ? 0.92 : 1.0;
  const peakHeight = Math.max(16, config.jumpHeight * heightScale);
  const gravity = Math.max(250, config.gravity);
  const vy0 = computeJumpLaunchVelocity(peakHeight, gravity);

  const vxBase =
    direction === 'forward'
      ? facing * config.forwardJumpSpeed * speedScale
      : direction === 'backward'
      ? -facing * config.backwardJumpSpeed * speedScale
      : 0;

  const totalSec = (2 * Math.abs(vy0)) / gravity;
  const totalAirTimeMs = Math.round(totalSec * 1000);
  const tApexSec = totalSec * 0.5;
  const tDescentSec = totalSec * 0.74;

  const points: JumpTrajectorySample[] = [];
  for (let i = 0; i <= steps; i++) {
    const frac = i / steps;
    const t = frac * totalSec;
    const x = originX + vxBase * t;
    const y = originY + vy0 * t + 0.5 * gravity * t * t;
    const phase: 'ascent' | 'apex' | 'descent' =
      Math.abs(frac - 0.5) <= 0.06 ? 'apex' : frac < 0.5 ? 'ascent' : 'descent';
    points.push({ x, y, tMs: Math.round(t * 1000), phase });
  }

  const apexX = originX + vxBase * tApexSec;
  const apexY = originY - peakHeight;
  const descentX = originX + vxBase * tDescentSec;
  const descentY = originY + vy0 * tDescentSec + 0.5 * gravity * tDescentSec * tDescentSec;
  const landingX = originX + vxBase * totalSec;

  return {
    points,
    start: { x: originX, y: originY },
    apex: {
      x: apexX,
      y: apexY,
      tMs: Math.round(tApexSec * 1000),
      heightPx: Math.round(peakHeight),
    },
    descentSample: {
      x: descentX,
      y: descentY,
      tMs: Math.round(tDescentSec * 1000),
    },
    landing: {
      x: landingX,
      y: originY,
      tMs: totalAirTimeMs,
      distancePx: Math.round(Math.abs(landingX - originX)),
    },
    totalAirTimeMs,
    peakHeightPx: Math.round(peakHeight),
    vy0,
    vx0: vxBase,
    gravity,
  };
}

// =========================================================
// ANIMATION SLOTS DEFINITION (BASE 10 + ATTACKS 28 + SPECIALS 6)
// =========================================================

export interface FightingAnimSlotDefinition {
  id: FightingAnimSlotId;
  label: string;
  category: FightingAnimSlotCategory;
  subGroupLabel: string;
  aliases: string[];
}

const NORMAL_ALIASES: string[][] = [
  ['normal 1', 'normal_1', 'normal1', 'lp', 'standing lp', 'jab', 'golpe ligero', 'ataque ligero'],
  ['normal 2', 'normal_2', 'normal2', 'mp', 'standing mp', 'golpe medio', 'ataque medio'],
  ['normal 3', 'normal_3', 'normal3', 'hp', 'standing hp', 'fierce', 'golpe fuerte', 'ataque fuerte'],
  ['normal 4', 'normal_4', 'normal4', 'lk', 'standing lk', 'patada ligera'],
  ['normal 5', 'normal_5', 'normal5', 'mk', 'standing mk', 'patada media'],
  ['normal 6', 'normal_6', 'normal6', 'hk', 'standing hk', 'roundhouse', 'patada fuerte'],
  ['normal 7', 'normal_7', 'normal7', 'close lp', 'c.lp', 'comando 1', 'command 1'],
  ['normal 8', 'normal_8', 'normal8', 'close mp', 'c.mp', 'comando 2', 'command 2'],
  ['normal 9', 'normal_9', 'normal9', 'close hp', 'c.hp', 'comando 3', 'command 3'],
  ['normal 10', 'normal_10', 'normal10', 'close lk', 'c.lk', 'comando 4', 'command 4'],
  ['normal 11', 'normal_11', 'normal11', 'close mk', 'c.mk', 'overhead'],
  ['normal 12', 'normal_12', 'normal12', 'close hk', 'c.hk', 'launcher'],
  ['normal 13', 'normal_13', 'normal13', 'sweep', 'barrida', 'throw', 'agarre'],
  ['normal 14', 'normal_14', 'normal14', 'heavy blow', 'blowback', 'cd'],
];

const GROUND_HIT_ALIASES: string[][] = [
  ['ground 1', 'ground_1', 'ground1', 'ground hit 1', 'suelo 1', 'otg 1'],
  ['ground 2', 'ground_2', 'ground2', 'ground hit 2', 'suelo 2', 'otg 2'],
  ['ground 3', 'ground_3', 'ground3', 'ground hit 3', 'suelo 3'],
  ['ground 4', 'ground_4', 'ground4', 'ground hit 4', 'suelo 4'],
  ['ground 5', 'ground_5', 'ground5', 'ground hit 5', 'suelo 5'],
  ['ground 6', 'ground_6', 'ground6', 'ground hit 6', 'suelo 6'],
];

const AIR_HIT_ALIASES: string[][] = [
  ['air 1', 'air_1', 'air1', 'air hit 1', 'aereo 1', 'j.lp', 'jump lp'],
  ['air 2', 'air_2', 'air2', 'air hit 2', 'aereo 2', 'j.mp', 'jump mp'],
  ['air 3', 'air_3', 'air3', 'air hit 3', 'aereo 3', 'j.hp', 'jump hp'],
  ['air 4', 'air_4', 'air4', 'air hit 4', 'aereo 4', 'j.lk', 'jump lk'],
  ['air 5', 'air_5', 'air5', 'air hit 5', 'aereo 5', 'j.mk', 'jump mk'],
  ['air 6', 'air_6', 'air6', 'air hit 6', 'aereo 6', 'j.hk', 'jump hk'],
];

export const FIGHTING_ANIM_SLOTS: FightingAnimSlotDefinition[] = [
  // BASE (10)
  { id: 'idle', label: 'Idle', category: 'base', subGroupLabel: 'Base', aliases: ['idle', 'stand', 'stance', 'reposo', 'neutral', 'espera'] },
  { id: 'walk', label: 'Walk', category: 'base', subGroupLabel: 'Base', aliases: ['walk', 'caminar', 'marcha', 'walk_f', 'walk_b', 'andar'] },
  { id: 'run', label: 'Run', category: 'base', subGroupLabel: 'Base', aliases: ['run', 'correr', 'dash', 'sprint', 'run_f', 'step'] },
  { id: 'jump', label: 'Jump', category: 'base', subGroupLabel: 'Base', aliases: ['jump', 'salto', 'saltar', 'air', 'hop'] },
  { id: 'crouch', label: 'Crouch', category: 'base', subGroupLabel: 'Base', aliases: ['crouch', 'agachar', 'agacharse', 'duck', 'bajo'] },
  { id: 'guard', label: 'Guard', category: 'base', subGroupLabel: 'Base', aliases: ['guard', 'guardia', 'block', 'bloqueo', 'defensa', 'shield'] },
  { id: 'taking_damage', label: 'Taking Damage', category: 'base', subGroupLabel: 'Base', aliases: ['taking damage', 'taking_damage', 'damage', 'hitstun', 'hurt', 'dano', 'recibir dano', 'golpeado', 'knockdown'] },
  { id: 'intro', label: 'Intro', category: 'base', subGroupLabel: 'Base', aliases: ['intro', 'entrada', 'taunt', 'inicio combate'] },
  { id: 'win', label: 'Win', category: 'base', subGroupLabel: 'Base', aliases: ['win', 'victory', 'victoria', 'ganar', 'pose victoria'] },
  { id: 'lose', label: 'Lose', category: 'base', subGroupLabel: 'Base', aliases: ['lose', 'defeat', 'derrota', 'ko', 'perder', 'timeover'] },

  // ATTACKS: 14 Normal Hits
  ...Array.from({ length: 14 }, (_, idx) => ({
    id: `normal_${idx + 1}` as FightingAnimSlotId,
    label: `Normal ${idx + 1}`,
    category: 'attacks' as FightingAnimSlotCategory,
    subGroupLabel: 'Normal Hits (14)',
    aliases: NORMAL_ALIASES[idx] || [`normal ${idx + 1}`, `normal_${idx + 1}`],
  })),

  // ATTACKS: 6 Ground Hits
  ...Array.from({ length: 6 }, (_, idx) => ({
    id: `ground_${idx + 1}` as FightingAnimSlotId,
    label: `Ground Hit ${idx + 1}`,
    category: 'attacks' as FightingAnimSlotCategory,
    subGroupLabel: 'Ground Hits (6)',
    aliases: GROUND_HIT_ALIASES[idx] || [`ground ${idx + 1}`, `ground_${idx + 1}`],
  })),

  // ATTACKS: 6 Air Hits
  ...Array.from({ length: 6 }, (_, idx) => ({
    id: `air_${idx + 1}` as FightingAnimSlotId,
    label: `Air Hit ${idx + 1}`,
    category: 'attacks' as FightingAnimSlotCategory,
    subGroupLabel: 'Air Hits (6)',
    aliases: AIR_HIT_ALIASES[idx] || [`air ${idx + 1}`, `air_${idx + 1}`],
  })),

  // ATTACKS: 2 Crouching Hits
  {
    id: 'crouch_hit_1',
    label: 'Crouching Hit 1',
    category: 'attacks',
    subGroupLabel: 'Crouching Hits (2)',
    aliases: ['crouch hit 1', 'crouching hit 1', 'crouch_hit_1', 'cr.lp', 'cr.lk', 'agachado 1', 'golpe bajo 1'],
  },
  {
    id: 'crouch_hit_2',
    label: 'Crouching Hit 2',
    category: 'attacks',
    subGroupLabel: 'Crouching Hits (2)',
    aliases: ['crouch hit 2', 'crouching hit 2', 'crouch_hit_2', 'cr.hp', 'cr.hk', 'agachado 2', 'golpe bajo 2'],
  },

  // SPECIALS: 4 Special Moves + 1 Projectile + 1 Hyper
  {
    id: 'special_1',
    label: 'Special 1',
    category: 'specials',
    subGroupLabel: 'Special Moves (4)',
    aliases: ['special 1', 'special_1', 'special1', 'especial 1', 'sp1', 'shoryuken', 'dp'],
  },
  {
    id: 'special_2',
    label: 'Special 2',
    category: 'specials',
    subGroupLabel: 'Special Moves (4)',
    aliases: ['special 2', 'special_2', 'special2', 'especial 2', 'sp2', 'tatsu'],
  },
  {
    id: 'special_3',
    label: 'Special 3',
    category: 'specials',
    subGroupLabel: 'Special Moves (4)',
    aliases: ['special 3', 'special_3', 'special3', 'especial 3', 'sp3'],
  },
  {
    id: 'special_4',
    label: 'Special 4',
    category: 'specials',
    subGroupLabel: 'Special Moves (4)',
    aliases: ['special 4', 'special_4', 'special4', 'especial 4', 'sp4'],
  },
  {
    id: 'projectile_1',
    label: 'Projectile Move',
    category: 'specials',
    subGroupLabel: 'Projectile (1)',
    aliases: ['projectile', 'proyectil', 'projectile_1', 'fireball', 'hadouken', 'ki blast', 'bola energia'],
  },
  {
    id: 'hyper_1',
    label: 'Hyper Move',
    category: 'specials',
    subGroupLabel: 'Hyper (1)',
    aliases: ['hyper', 'hyper_1', 'super', 'super move', 'ultra', 'desperation', 'dm', 'sdm', 'max'],
  },
];

export interface ProjectAnimationSource {
  id: string;
  name: string;
  kind: 'group' | 'clip' | 'tag';
  frameIndices: number[];
  color?: string;
}

function normalizeToken(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[_\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function collectProjectAnimationSources(
  layerGroups: LayerGroup[] = [],
  frames: Frame[] = [],
  clips: AnimationClip[] = [],
  actionTags: ActionTag[] = []
): ProjectAnimationSource[] {
  const sources: ProjectAnimationSource[] = [];
  const totalFrames = frames.length;

  for (const grp of layerGroups) {
    let indices: number[] = [];
    if (Array.isArray(grp.frameIndices) && grp.frameIndices.length > 0) {
      indices = grp.frameIndices.filter((idx) => idx >= 0 && idx < totalFrames);
    } else {
      // Folder group of layers: find frames that contain visible content inside this folder
      frames.forEach((f, fIdx) => {
        const hasMemberContent = f.layers.some(
          (l) => l.groupId === grp.id && (l.pixels.some((r) => r.some(Boolean)) || Boolean(l.tiledStoreId))
        );
        if (hasMemberContent) indices.push(fIdx);
      });
      if (indices.length === 0 && totalFrames > 0) {
        // Still keep folder group discoverable with frame 0 fallback if layers exist in it
        const hasMemberLayer = frames.some((f) => f.layers.some((l) => l.groupId === grp.id));
        if (hasMemberLayer) indices = [0];
      }
    }
    sources.push({
      id: grp.id,
      name: grp.name,
      kind: 'group',
      frameIndices: indices,
      color: grp.color,
    });
  }

  // Also index Clips & ActionTags that aren't already mirrored as LayerGroups
  const seenNames = new Set(sources.map((s) => normalizeToken(s.name)));

  for (const tag of actionTags) {
    if (seenNames.has(normalizeToken(tag.name))) continue;
    const indices = (tag.frameIndices || []).filter((i) => i >= 0 && i < totalFrames);
    if (indices.length === 0) continue;
    sources.push({
      id: `tag:${tag.id}`,
      name: tag.name,
      kind: 'tag',
      frameIndices: indices,
      color: tag.color,
    });
    seenNames.add(normalizeToken(tag.name));
  }

  for (const clip of clips) {
    if (seenNames.has(normalizeToken(clip.name))) continue;
    const indices = (clip.frameIndices || []).filter((i) => i >= 0 && i < totalFrames);
    if (indices.length === 0) continue;
    sources.push({
      id: `clip:${clip.id}`,
      name: clip.name,
      kind: 'clip',
      frameIndices: indices,
    });
    seenNames.add(normalizeToken(clip.name));
  }

  return sources;
}

function matchSourceScore(sourceName: string, slot: FightingAnimSlotDefinition): number {
  const norm = normalizeToken(sourceName);
  if (!norm) return 0;

  // Strip trailing copy suffixes like "_01", " 02", "(2)" only for secondary fallback
  const baseNoNum = norm.replace(/\s*\(?\d+\)?$/, '').trim();

  let best = 0;
  for (const aliasRaw of slot.aliases) {
    const alias = normalizeToken(aliasRaw);
    if (norm === alias) return 100;
    if (baseNoNum === alias) best = Math.max(best, 85);
    if (norm.startsWith(alias + ' ') || norm.endsWith(' ' + alias)) best = Math.max(best, 72);
    if (norm.includes(alias) && alias.length >= 4) best = Math.max(best, 55);
  }
  return best;
}

export function resolveAllFightingAnimMappings(
  sources: ProjectAnimationSource[],
  manualOverrides: Partial<Record<FightingAnimSlotId, string>> = {}
): FightingResolvedAnimMapping[] {
  const usedAutoSourceIds = new Set<string>();
  const autoMatches = new Map<FightingAnimSlotId, ProjectAnimationSource>();

  // First pass: exact/best matches across slots not manually overridden
  for (const slot of FIGHTING_ANIM_SLOTS) {
    if (manualOverrides[slot.id]) continue;
    let bestScore = 0;
    let bestSrc: ProjectAnimationSource | null = null;
    for (const src of sources) {
      if (usedAutoSourceIds.has(src.id)) continue;
      const sc = matchSourceScore(src.name, slot);
      if (sc > bestScore) {
        bestScore = sc;
        bestSrc = src;
      }
    }
    if (bestSrc && bestScore >= 55) {
      autoMatches.set(slot.id, bestSrc);
      usedAutoSourceIds.add(bestSrc.id);
    }
  }

  return FIGHTING_ANIM_SLOTS.map((slot) => {
    const overrideId = manualOverrides[slot.id];
    if (overrideId) {
      const foundOverride = sources.find((s) => s.id === overrideId);
      if (foundOverride) {
        return {
          slotId: slot.id,
          slotLabel: slot.label,
          category: slot.category,
          subGroupLabel: slot.subGroupLabel,
          assignedSourceName: foundOverride.name,
          assignedGroupId: foundOverride.id,
          assignedType: 'manual_override',
          frameIndices: foundOverride.frameIndices,
        };
      }
    }

    const autoSrc = autoMatches.get(slot.id);
    if (autoSrc) {
      return {
        slotId: slot.id,
        slotLabel: slot.label,
        category: slot.category,
        subGroupLabel: slot.subGroupLabel,
        assignedSourceName: autoSrc.name,
        assignedGroupId: autoSrc.id,
        assignedType: 'auto_group',
        frameIndices: autoSrc.frameIndices,
      };
    }

    return {
      slotId: slot.id,
      slotLabel: slot.label,
      category: slot.category,
      subGroupLabel: slot.subGroupLabel,
      assignedSourceName: null,
      assignedGroupId: null,
      assignedType: 'unassigned',
      frameIndices: [],
    };
  });
}

// =========================================================
// BUILT-IN & ASSET SPRITE PACK EXTRACTION FOR COMBAT VIEWER
// =========================================================

export interface FighterSlotBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  contentW: number;
  contentH: number;
  maxFrameW: number;
  maxFrameH: number;
}

export interface FighterAnimationBounds extends FighterSlotBounds {
  baselineY: number;
  referenceBodyH: number;
  totalFramesChecked: number;
}

export interface FighterPreviewSpritePack {
  id: string;
  name: string;
  width: number;
  height: number;
  animationBounds: FighterAnimationBounds;
  slotBounds: Partial<Record<FightingAnimSlotId, FighterSlotBounds>>;
  idleFrames: (string | null)[][][];
  walkFrames: (string | null)[][][];
  attackFrames: (string | null)[][][];
  crouchFrames: (string | null)[][][];
  guardFrames: (string | null)[][][];
  jumpFrames: (string | null)[][][];
  specialFrames: (string | null)[][][];
  hyperFrames: (string | null)[][][];
  slotFrameGrids: Partial<Record<FightingAnimSlotId, (string | null)[][][]>>;
}

function measureGridsCollectionBounds(
  grids: (string | null)[][][],
  fallbackW: number,
  fallbackH: number
): FighterSlotBounds & { maxYBottomGrounded: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxFrameW = Math.max(1, fallbackW);
  let maxFrameH = Math.max(1, fallbackH);

  for (const grid of grids) {
    if (!grid || grid.length === 0) continue;
    const gh = grid.length;
    const gw = grid[0]?.length || 0;
    if (gw > maxFrameW) maxFrameW = gw;
    if (gh > maxFrameH) maxFrameH = gh;
    for (let y = 0; y < gh; y++) {
      const row = grid[y];
      if (!row) continue;
      for (let x = 0; x < row.length; x++) {
        if (row[x]) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
  }

  if (!Number.isFinite(minX)) {
    return {
      minX: 0,
      minY: 0,
      maxX: maxFrameW - 1,
      maxY: maxFrameH - 1,
      contentW: maxFrameW,
      contentH: maxFrameH,
      maxFrameW,
      maxFrameH,
      maxYBottomGrounded: maxFrameH - 1,
    };
  }

  return {
    minX,
    minY,
    maxX,
    maxY,
    contentW: Math.max(1, maxX - minX + 1),
    contentH: Math.max(1, maxY - minY + 1),
    maxFrameW,
    maxFrameH,
    maxYBottomGrounded: maxY,
  };
}

function computePackBoundsAcrossAllFrames(
  slotFrameGrids: Partial<Record<FightingAnimSlotId, (string | null)[][][]>>,
  allGrids: (string | null)[][][],
  idleGrids: (string | null)[][][],
  baseW: number,
  baseH: number
): {
  animationBounds: FighterAnimationBounds;
  slotBounds: Partial<Record<FightingAnimSlotId, FighterSlotBounds>>;
} {
  const slotBounds: Partial<Record<FightingAnimSlotId, FighterSlotBounds>> = {};
  const uniqueGrids: (string | null)[][][] = [...allGrids];

  for (const [slotKey, grids] of Object.entries(slotFrameGrids) as [
    FightingAnimSlotId,
    (string | null)[][][] | undefined
  ][]) {
    if (!grids || grids.length === 0) continue;
    const measured = measureGridsCollectionBounds(grids, baseW, baseH);
    slotBounds[slotKey] = {
      minX: measured.minX,
      minY: measured.minY,
      maxX: measured.maxX,
      maxY: measured.maxY,
      contentW: measured.contentW,
      contentH: measured.contentH,
      maxFrameW: measured.maxFrameW,
      maxFrameH: measured.maxFrameH,
    };
    for (const g of grids) {
      if (g && !uniqueGrids.includes(g)) uniqueGrids.push(g);
    }
  }

  const union = measureGridsCollectionBounds(uniqueGrids, baseW, baseH);
  const idleMeasured = measureGridsCollectionBounds(
    idleGrids.length > 0 ? idleGrids : uniqueGrids.slice(0, 1),
    union.maxFrameW,
    union.maxFrameH
  );

  return {
    slotBounds,
    animationBounds: {
      minX: union.minX,
      minY: union.minY,
      maxX: union.maxX,
      maxY: union.maxY,
      contentW: union.contentW,
      contentH: union.contentH,
      maxFrameW: union.maxFrameW,
      maxFrameH: union.maxFrameH,
      baselineY: Math.max(idleMeasured.maxY, union.maxY),
      referenceBodyH: Math.max(16, idleMeasured.contentH || union.contentH),
      totalFramesChecked: uniqueGrids.length,
    },
  };
}

function paintRect(
  g: (string | null)[][],
  x: number,
  y: number,
  w: number,
  h: number,
  col: string
) {
  const gh = g.length;
  const gw = g[0]?.length || 0;
  for (let py = Math.floor(y); py < Math.floor(y + h); py++) {
    if (py < 0 || py >= gh) continue;
    for (let px = Math.floor(x); px < Math.floor(x + w); px++) {
      if (px < 0 || px >= gw) continue;
      g[py][px] = col;
    }
  }
}

function makeStickFighterGrid(
  variant: 'p1' | 'p2',
  pose: 'idle_a' | 'idle_b' | 'walk_a' | 'walk_b' | 'punch' | 'kick' | 'crouch' | 'guard' | 'jump' | 'special' | 'hyper'
): (string | null)[][] {
  const w = 24;
  const h = 28;
  const g = createEmptyGrid(w, h);
  const skin = '#f8cfa0';
  const skinShade = '#d99e6b';
  const primary = variant === 'p1' ? '#ef4444' : '#3b82f6';
  const secondary = variant === 'p1' ? '#f8fafc' : '#cbd5e1';
  const accent = variant === 'p1' ? '#facc15' : '#22d3ee';
  const hair = variant === 'p1' ? '#1e293b' : '#f59e0b';
  const outline = '#090d16';

  const bodyDrop = pose === 'crouch' ? 7 : pose === 'idle_b' ? 1 : pose === 'jump' ? -2 : 0;
  const leanX = pose === 'punch' || pose === 'special' || pose === 'hyper' ? 2 : pose === 'guard' ? -1 : 0;

  // Head
  paintRect(g, 9 + leanX, 3 + bodyDrop, 6, 5, skin);
  paintRect(g, 9 + leanX, 2 + bodyDrop, 6, 2, hair);
  paintRect(g, 13 + leanX, 4 + bodyDrop, 2, 1, accent); // Headband / visor
  paintRect(g, 9 + leanX, 7 + bodyDrop, 5, 1, skinShade);

  // Torso (Gi / Vest)
  paintRect(g, 8 + leanX, 8 + bodyDrop, 8, pose === 'crouch' ? 6 : 8, secondary);
  paintRect(g, 10 + leanX, 8 + bodyDrop, 4, pose === 'crouch' ? 5 : 7, primary);
  paintRect(g, 8 + leanX, (pose === 'crouch' ? 13 : 15) + bodyDrop, 8, 2, outline); // Belt

  // Legs
  if (pose === 'crouch') {
    paintRect(g, 7, 21, 5, 7, primary);
    paintRect(g, 13, 22, 6, 6, primary);
    paintRect(g, 6, 26, 5, 2, outline);
    paintRect(g, 14, 26, 5, 2, outline);
  } else if (pose === 'walk_a') {
    paintRect(g, 7, 17, 4, 9, primary);
    paintRect(g, 14, 17, 4, 9, primary);
    paintRect(g, 6, 26, 5, 2, outline);
    paintRect(g, 14, 26, 5, 2, outline);
  } else if (pose === 'walk_b') {
    paintRect(g, 9, 17, 4, 9, primary);
    paintRect(g, 11, 17, 4, 8, primary);
    paintRect(g, 9, 26, 4, 2, outline);
    paintRect(g, 12, 25, 4, 2, outline);
  } else if (pose === 'kick') {
    paintRect(g, 8, 17, 4, 9, primary);
    paintRect(g, 7, 26, 5, 2, outline);
    paintRect(g, 12, 16, 10, 4, primary); // Extended kick leg
    paintRect(g, 20, 15, 3, 4, skin);
  } else if (pose === 'jump') {
    paintRect(g, 7, 14, 4, 6, primary);
    paintRect(g, 13, 13, 5, 5, primary);
  } else {
    paintRect(g, 8, 17 + bodyDrop, 4, 9 - bodyDrop, primary);
    paintRect(g, 13, 17 + bodyDrop, 4, 9 - bodyDrop, primary);
    paintRect(g, 7, 26, 5, 2, outline);
    paintRect(g, 13, 26, 5, 2, outline);
  }

  // Arms / Attacks
  if (pose === 'punch') {
    paintRect(g, 14, 9, 9, 3, skin);
    paintRect(g, 21, 8, 3, 4, primary);
    paintRect(g, 7, 10, 3, 4, skinShade);
  } else if (pose === 'special' || pose === 'hyper') {
    paintRect(g, 13, 9, 8, 4, skin);
    paintRect(g, 19, 7, 5, 7, pose === 'hyper' ? '#f43f5e' : accent);
    paintRect(g, 6, 10, 4, 4, skinShade);
  } else if (pose === 'guard') {
    paintRect(g, 13, 5, 3, 9, skin);
    paintRect(g, 14, 4, 3, 5, accent);
  } else {
    paintRect(g, 6 + leanX, 9 + bodyDrop, 3, 5, skinShade);
    paintRect(g, 15 + leanX, 9 + bodyDrop, 4, 4, skin);
    paintRect(g, 17 + leanX, 8 + bodyDrop, 2, 3, primary);
  }

  return g;
}

const DEMO_PACK_CACHE: Partial<Record<'p1' | 'p2', FighterPreviewSpritePack>> = {};

export function buildDemoFighterSpritePack(variant: 'p1' | 'p2'): FighterPreviewSpritePack {
  const existing = DEMO_PACK_CACHE[variant];
  if (existing) return existing;
  const idleFrames = [makeStickFighterGrid(variant, 'idle_a'), makeStickFighterGrid(variant, 'idle_b')];
  const walkFrames = [makeStickFighterGrid(variant, 'walk_a'), makeStickFighterGrid(variant, 'walk_b')];
  const punchFrame = makeStickFighterGrid(variant, 'punch');
  const kickFrame = makeStickFighterGrid(variant, 'kick');
  const crouchFrame = makeStickFighterGrid(variant, 'crouch');
  const guardFrame = makeStickFighterGrid(variant, 'guard');
  const jumpFrame = makeStickFighterGrid(variant, 'jump');
  const specialFrame = makeStickFighterGrid(variant, 'special');
  const hyperFrame = makeStickFighterGrid(variant, 'hyper');

  const slotFrameGrids: Partial<Record<FightingAnimSlotId, (string | null)[][][]>> = {
    idle: idleFrames,
    walk: walkFrames,
    run: walkFrames,
    jump: [jumpFrame],
    crouch: [crouchFrame],
    guard: [guardFrame],
    taking_damage: [guardFrame, idleFrames[1]],
    intro: [idleFrames[0], specialFrame],
    win: [jumpFrame, hyperFrame],
    lose: [crouchFrame],
    normal_1: [punchFrame],
    normal_2: [kickFrame],
    normal_3: [punchFrame, kickFrame],
    normal_4: [kickFrame],
    normal_5: [punchFrame, kickFrame],
    normal_6: [kickFrame, specialFrame],
    normal_7: [punchFrame],
    normal_8: [punchFrame, kickFrame],
    normal_9: [specialFrame],
    normal_10: [kickFrame],
    normal_11: [jumpFrame, punchFrame],
    normal_12: [jumpFrame, kickFrame],
    normal_13: [crouchFrame, kickFrame],
    normal_14: [specialFrame, punchFrame],
    ground_1: [crouchFrame, punchFrame],
    ground_2: [crouchFrame, kickFrame],
    ground_3: [crouchFrame, specialFrame],
    ground_4: [crouchFrame, punchFrame],
    ground_5: [crouchFrame, kickFrame],
    ground_6: [crouchFrame, hyperFrame],
    air_1: [jumpFrame, punchFrame],
    air_2: [jumpFrame, kickFrame],
    air_3: [jumpFrame, specialFrame],
    air_4: [jumpFrame, kickFrame],
    air_5: [jumpFrame, punchFrame],
    air_6: [jumpFrame, hyperFrame],
    crouch_hit_1: [crouchFrame, punchFrame],
    crouch_hit_2: [crouchFrame, kickFrame],
    special_1: [specialFrame],
    special_2: [kickFrame, specialFrame],
    special_3: [punchFrame, specialFrame],
    special_4: [hyperFrame],
    projectile_1: [specialFrame],
    hyper_1: [hyperFrame],
  };

  const allGrids = [
    ...idleFrames,
    ...walkFrames,
    punchFrame,
    kickFrame,
    crouchFrame,
    guardFrame,
    jumpFrame,
    specialFrame,
    hyperFrame,
  ];
  const { animationBounds, slotBounds } = computePackBoundsAcrossAllFrames(
    slotFrameGrids,
    allGrids,
    idleFrames,
    24,
    28
  );

  const pack: FighterPreviewSpritePack = {
    id: `demo-${variant}`,
    name: variant === 'p1' ? 'Luchador P1 (Demo)' : 'Rival P2 (Demo)',
    width: animationBounds.maxFrameW,
    height: animationBounds.maxFrameH,
    animationBounds,
    slotBounds,
    idleFrames,
    walkFrames,
    attackFrames: [punchFrame, kickFrame],
    crouchFrames: [crouchFrame],
    guardFrames: [guardFrame],
    jumpFrames: [jumpFrame],
    specialFrames: [specialFrame],
    hyperFrames: [hyperFrame],
    slotFrameGrids,
  };
  DEMO_PACK_CACHE[variant] = pack;
  return pack;
}

export function buildSpritePackFromProject(
  projectName: string,
  frames: Frame[],
  width: number,
  height: number,
  layerGroups: LayerGroup[],
  mappings: FightingResolvedAnimMapping[]
): FighterPreviewSpritePack {
  const allComposited = frames.map((f, idx) =>
    compositeFrame(f, width, height, idx, true, layerGroups)
  );
  const slotFrameGrids: Partial<Record<FightingAnimSlotId, (string | null)[][][]>> = {};

  for (const m of mappings) {
    if (m.frameIndices.length > 0) {
      const grids = m.frameIndices
        .map((i) => allComposited[i])
        .filter((g): g is (string | null)[][] => Boolean(g));
      if (grids.length > 0) {
        slotFrameGrids[m.slotId] = grids;
      }
    }
  }

  const fallbackAll = allComposited.length > 0 ? allComposited : [createEmptyGrid(width, height)];
  const idleFrames = slotFrameGrids.idle || [fallbackAll[0]];
  const { animationBounds, slotBounds } = computePackBoundsAcrossAllFrames(
    slotFrameGrids,
    fallbackAll,
    idleFrames,
    Math.max(1, width),
    Math.max(1, height)
  );

  return {
    id: 'active-project',
    name: projectName || 'Proyecto Actual',
    width: animationBounds.maxFrameW,
    height: animationBounds.maxFrameH,
    animationBounds,
    slotBounds,
    idleFrames,
    walkFrames: slotFrameGrids.walk || slotFrameGrids.run || fallbackAll,
    attackFrames:
      slotFrameGrids.normal_1 ||
      slotFrameGrids.normal_2 ||
      slotFrameGrids.normal_3 ||
      fallbackAll,
    crouchFrames: slotFrameGrids.crouch || idleFrames,
    guardFrames: slotFrameGrids.guard || idleFrames,
    jumpFrames: slotFrameGrids.jump || idleFrames,
    specialFrames: slotFrameGrids.special_1 || slotFrameGrids.projectile_1 || fallbackAll,
    hyperFrames: slotFrameGrids.hyper_1 || slotFrameGrids.special_1 || fallbackAll,
    slotFrameGrids,
  };
}

export function buildSpritePackFromLibraryItem(item: AssetLibraryItem): FighterPreviewSpritePack {
  const framesList =
    item.frames && item.frames.length > 0
      ? item.frames.map((f) => f.pixels)
      : [item.pixels];
  const valid = framesList.filter((g) => g && g.length > 0);
  const base = valid.length > 0 ? valid : [createEmptyGrid(item.width || 24, item.height || 24)];
  const baseH = base.reduce((acc, g) => Math.max(acc, g.length || 0), item.height || 24);
  const baseW = base.reduce((acc, g) => Math.max(acc, g[0]?.length || 0), item.width || 24);
  const slotFrameGrids: Partial<Record<FightingAnimSlotId, (string | null)[][][]>> = {
    idle: [base[0]],
    walk: base,
    normal_1: base,
    special_1: base,
    hyper_1: base,
  };
  const { animationBounds, slotBounds } = computePackBoundsAcrossAllFrames(
    slotFrameGrids,
    base,
    [base[0]],
    baseW,
    baseH
  );

  return {
    id: item.id,
    name: item.name,
    width: animationBounds.maxFrameW,
    height: animationBounds.maxFrameH,
    animationBounds,
    slotBounds,
    idleFrames: [base[0]],
    walkFrames: base,
    attackFrames: base,
    crouchFrames: [base[0]],
    guardFrames: [base[0]],
    jumpFrames: [base[0]],
    specialFrames: base,
    hyperFrames: base,
    slotFrameGrids,
  };
}

const offscreenGridCache = new WeakMap<(string | null)[][], HTMLCanvasElement>();

export function getCachedGridCanvas(grid: (string | null)[][]): HTMLCanvasElement {
  const hit = offscreenGridCache.get(grid);
  if (hit) return hit;

  const h = Math.max(1, grid.length);
  const w = Math.max(1, grid[0]?.length || 1);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (ctx) {
    for (let y = 0; y < h; y++) {
      const row = grid[y];
      if (!row) continue;
      for (let x = 0; x < w; x++) {
        const col = row[x];
        if (!col) continue;
        ctx.fillStyle = col;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  offscreenGridCache.set(grid, c);
  return c;
}
