import {
  DummieAnchorMode,
  DummieBodyProportions,
  DummieBoneState,
  DummieColorGroup,
  DummieDisplayMode,
  DummieDisplaySettings,
  DummieOptionalFeatures,
  DummiePose,
  DummieProportionPresetId,
  DummieSavedCameraView,
  DummieSavedPoseEntry,
  DummieViewPreset,
  DummieVolumeShape,
  PoseLibraryPresetId,
} from '../types';
import { validateAndCleanAiPixelGrid } from './projectContextAi';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface DummieBoneColorSpec {
  base: string;
  light: string;
  dark: string;
  stroke: string;
  label: string;
}

export interface ProjectedDummieBone {
  id: string;
  label: string;
  parentId: string | null;
  group: DummieColorGroup;
  shape: DummieVolumeShape;
  anchorMode: DummieAnchorMode;
  start3: Vec3;
  end3: Vec3;
  start2: { x: number; y: number };
  end2: { x: number; y: number };
  mid2: { x: number; y: number };
  zDepth: number;
  perspScale: number;
  effectiveRadius: number;
  effectiveWidth: number;
  deformSkew?: number;
  scaleLength?: number;
  scaleWidth?: number;
  foreshortenRatio: number;
  direction2: { x: number; y: number };
  color: DummieBoneColorSpec;
  gazeForward2?: { x: number; y: number };
  gazeRight2?: { x: number; y: number };
  gazeUp2?: { x: number; y: number };
  locked?: boolean;
}

export interface ProjectedJointCap {
  id: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  color: DummieBoneColorSpec;
}

export interface DummieCenterOfGravity {
  x: number;
  y: number;
  groundX: number;
  groundY: number;
  weightBias: number; // -1 (left foot) .. +1 (right foot)
  forceDx: number;
  forceDy: number;
  isBalanced: boolean;
}

export interface DummieProjectionResult {
  bones: Record<string, ProjectedDummieBone>;
  orderedBones: ProjectedDummieBone[]; // Sorted back-to-front by zDepth
  jointCaps: ProjectedJointCap[]; // Sorted back-to-front
  bounds: {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    width: number;
    height: number;
    centerX: number;
    centerY: number;
  };
  centerOfGravity: DummieCenterOfGravity;
  groundY: number;
}

export interface DummieCameraPresetMeta {
  id: DummieViewPreset;
  yaw: number;
  pitch: number;
  roll: number;
  label: string;
}

export const DUMMIE_CAMERA_PRESETS: DummieCameraPresetMeta[] = [
  { id: 'front', yaw: 0, pitch: 2, roll: 0, label: 'Frente' },
  { id: 'three_quarter_front', yaw: 28, pitch: 8, roll: 0, label: '3/4 Frente' },
  { id: 'profile', yaw: 88, pitch: 4, roll: 0, label: 'Perfil' },
  { id: 'three_quarter_back', yaw: 148, pitch: 8, roll: 0, label: '3/4 Trasero' },
  { id: 'back', yaw: 180, pitch: 4, roll: 0, label: 'Espalda' },
  { id: 'top', yaw: 0, pitch: -62, roll: 0, label: 'Superior' },
  { id: 'bottom', yaw: 0, pitch: 62, roll: 0, label: 'Inferior' },
];

export const VIEW_PRESET_ANGLES: Record<
  DummieViewPreset,
  { yaw: number; pitch: number; roll: number; label: string }
> = {
  front: { yaw: 0, pitch: 2, roll: 0, label: 'Frente' },
  three_quarter_front: { yaw: 28, pitch: 8, roll: 0, label: '3/4 Frente' },
  profile: { yaw: 88, pitch: 4, roll: 0, label: 'Perfil' },
  three_quarter_back: { yaw: 148, pitch: 8, roll: 0, label: '3/4 Trasero' },
  back: { yaw: 180, pitch: 4, roll: 0, label: 'Espalda' },
  top: { yaw: 0, pitch: -62, roll: 0, label: 'Superior' },
  bottom: { yaw: 0, pitch: 62, roll: 0, label: 'Inferior' },
  custom: { yaw: 28, pitch: 8, roll: 0, label: 'Personalizada' },
  // Legacy compatibility keys
  three_quarter: { yaw: 28, pitch: 8, roll: 0, label: '3/4 Frente' },
  side: { yaw: 88, pitch: 4, roll: 0, label: 'Perfil' },
  dynamic: { yaw: -34, pitch: 15, roll: 0, label: 'Dinámica' },
};

export function clamp25DCameraAngles(
  yaw: number,
  pitch: number,
  roll: number
): { yaw: number; pitch: number; roll: number } {
  return {
    yaw: Math.max(-180, Math.min(180, Math.round(yaw))),
    pitch: Math.max(-68, Math.min(68, Math.round(pitch))),
    roll: Math.max(-45, Math.min(45, Math.round(roll))),
  };
}

export const POSE_PRESET_META: { id: PoseLibraryPresetId; label: string; category: string }[] = [
  { id: 'idle', label: 'Idle', category: 'Base' },
  { id: 'walk', label: 'Walk', category: 'Locomoción' },
  { id: 'run', label: 'Run', category: 'Locomoción' },
  { id: 'jump', label: 'Jump', category: 'Aérea' },
  { id: 'attack', label: 'Attack', category: 'Combate' },
  { id: 'kick', label: 'Kick', category: 'Combate' },
  { id: 'block', label: 'Block', category: 'Defensa' },
  { id: 'hurt', label: 'Hurt', category: 'Reacción' },
  { id: 'victory', label: 'Victory', category: 'Celebración' },
];

export const DUMMIE_COLOR_GROUP_META: {
  id: DummieColorGroup;
  label: string;
  defaultHex: string;
}[] = [
  { id: 'head', label: 'Cabeza y Cuello', defaultHex: '#facc15' },
  { id: 'torso', label: 'Torso', defaultHex: '#22c55e' },
  { id: 'arm_l', label: 'Brazo Izquierdo', defaultHex: '#ef4444' },
  { id: 'arm_r', label: 'Brazo Derecho', defaultHex: '#f97316' },
  { id: 'leg_l', label: 'Pierna Izquierda', defaultHex: '#3b82f6' },
  { id: 'leg_r', label: 'Pierna Derecha', defaultHex: '#06b6d4' },
  { id: 'extra', label: 'Extras', defaultHex: '#8b5cf6' },
];

export function getGroupSpanishLabel(group: DummieColorGroup): string {
  const found = DUMMIE_COLOR_GROUP_META.find((g) => g.id === group);
  return found ? found.label : 'Extras';
}

export function getEffectiveDisplayMode(display?: Partial<DummieDisplaySettings>): DummieDisplayMode {
  if (display?.displayMode) return display.displayMode;
  if (display?.silhouetteMode) return 'silhouette';
  return 'anatomical';
}

function parseHexRgb(hex: string): [number, number, number] | null {
  const cleaned = hex.trim().replace(/^#/, '');
  if (cleaned.length === 3) {
    const r = parseInt(cleaned[0] + cleaned[0], 16);
    const g = parseInt(cleaned[1] + cleaned[1], 16);
    const b = parseInt(cleaned[2] + cleaned[2], 16);
    return Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b) ? null : [r, g, b];
  }
  if (cleaned.length >= 6) {
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    return Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b) ? null : [r, g, b];
  }
  return null;
}

function mixHex(hexA: string, hexB: string, ratioB: number): string {
  const a = parseHexRgb(hexA);
  const b = parseHexRgb(hexB);
  if (!a || !b) return hexA;
  const t = Math.max(0, Math.min(1, ratioB));
  const r = Math.round(a[0] * (1 - t) + b[0] * t);
  const g = Math.round(a[1] * (1 - t) + b[1] * t);
  const bl = Math.round(a[2] * (1 - t) + b[2] * t);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${bl.toString(16).padStart(2, '0')}`;
}

export function buildShadedColorSpec(baseHex: string, label: string): DummieBoneColorSpec {
  return {
    base: baseHex,
    light: mixHex(baseHex, '#ffffff', 0.42),
    dark: mixHex(baseHex, '#0f172a', 0.36),
    stroke: mixHex(baseHex, '#020617', 0.65),
    label,
  };
}

function getAnatomicalBoneColorSpec(id: string, group: DummieColorGroup): DummieBoneColorSpec {
  if (id === 'head' || id === 'neck' || group === 'head') {
    return {
      base: '#facc15',
      light: '#fef08a',
      dark: '#ca8a04',
      stroke: '#713f12',
      label: 'Cabeza y Cuello',
    };
  }
  if (group === 'torso') {
    if (id === 'chest') {
      return {
        base: '#4ade80',
        light: '#bbf7d0',
        dark: '#16a34a',
        stroke: '#14532d',
        label: 'Torso (Pecho)',
      };
    }
    if (id === 'abdomen') {
      return {
        base: '#22c55e',
        light: '#86efac',
        dark: '#15803d',
        stroke: '#14532d',
        label: 'Torso (Abdomen)',
      };
    }
    return {
      base: '#15803d',
      light: '#4ade80',
      dark: '#14532d',
      stroke: '#052e16',
      label: 'Torso (Pelvis)',
    };
  }
  if (group === 'arm_l') {
    const shade = id === 'arm_l' ? '#ef4444' : id === 'forearm_l' ? '#f87171' : '#dc2626';
    return {
      base: shade,
      light: '#fecaca',
      dark: '#991b1b',
      stroke: '#450a0a',
      label: 'Brazo Izquierdo',
    };
  }
  if (group === 'arm_r') {
    const shade = id === 'arm_r' ? '#f97316' : id === 'forearm_r' ? '#fb923c' : '#ea580c';
    return {
      base: shade,
      light: '#fed7aa',
      dark: '#9a3412',
      stroke: '#431407',
      label: 'Brazo Derecho',
    };
  }
  if (group === 'leg_l') {
    const shade = id === 'thigh_l' ? '#3b82f6' : id === 'calf_l' ? '#60a5fa' : '#2563eb';
    return {
      base: shade,
      light: '#bfdbfe',
      dark: '#1e40af',
      stroke: '#172554',
      label: 'Pierna Izquierda',
    };
  }
  if (group === 'leg_r') {
    const shade = id === 'thigh_r' ? '#06b6d4' : id === 'calf_r' ? '#38bdf8' : '#0891b2';
    return {
      base: shade,
      light: '#a5f3fc',
      dark: '#155e75',
      stroke: '#083344',
      label: 'Pierna Derecha',
    };
  }
  return {
    base: '#8b5cf6',
    light: '#ddd6fe',
    dark: '#6d28d9',
    stroke: '#2e1065',
    label: 'Extras',
  };
}

export function getBoneColorSpec(
  id: string,
  group: DummieColorGroup,
  display?: Partial<DummieDisplaySettings>
): DummieBoneColorSpec {
  const mode = getEffectiveDisplayMode(display);
  const groupLabel = getGroupSpanishLabel(group);

  if (mode === 'silhouette') {
    const sil = display?.silhouetteColor || '#0b0f19';
    return {
      base: sil,
      light: sil,
      dark: sil,
      stroke: 'rgba(255,255,255,0.22)',
      label: groupLabel,
    };
  }

  if (mode === 'monochrome') {
    const isLightTone = group === 'head' || id === 'chest' || id === 'arm_r' || id === 'thigh_r';
    const isMidTone = group === 'torso' || group === 'arm_l' || group === 'leg_l';
    const base = isLightTone ? '#cbd5e1' : isMidTone ? '#94a3b8' : '#64748b';
    return {
      base,
      light: '#f1f5f9',
      dark: '#475569',
      stroke: '#1e293b',
      label: `${groupLabel} (Mono)`,
    };
  }

  if (mode === 'custom') {
    const boneHex = display?.customBoneColors?.[id];
    const groupHex = display?.customGroupColors?.[group];
    const picked = boneHex || groupHex;
    if (picked) {
      return buildShadedColorSpec(picked, groupLabel);
    }
  }

  return getAnatomicalBoneColorSpec(id, group);
}

export const DEFAULT_DISPLAY_SETTINGS: DummieDisplaySettings = {
  viewPreset: 'three_quarter_front',
  cameraYawDeg: 28,
  cameraPitchDeg: 8,
  cameraRollDeg: 0,
  cameraLocked: false,
  perspectiveStrength: 0.42,
  displayMode: 'anatomical',
  customGroupColors: {},
  customBoneColors: {},
  silhouetteMode: false,
  silhouetteColor: '#0b0f19',
  showJointCaps: true,
  showCenterOfGravity: true,
  showBoneLabels: false,
  showGroundShadow: true,
  autoSymmetry: false,
  overlayOnCanvas: false,
  overlayOpacity: 0.65,
  canvasOffsetX: 0.5,
  canvasOffsetY: 0.52,
  canvasScale: 0.85,
};

export const DEFAULT_OPTIONAL_FEATURES: DummieOptionalFeatures = {
  tail: false,
  wings: false,
  ears: false,
  horns: false,
};

function createCoreBones(): Record<string, DummieBoneState> {
  return {
    pelvis: {
      id: 'pelvis',
      label: 'Pelvis',
      parentId: null,
      group: 'torso',
      shape: 'box',
      rx: 0,
      ry: 0,
      rz: 0,
      length: 0.085,
      radius: 0.072,
      widthRatio: 1.45,
      depthOffset: 0,
      foreshorten: 1,
      anchorMode: 'total',
    },
    abdomen: {
      id: 'abdomen',
      label: 'Abdomen',
      parentId: 'pelvis',
      group: 'torso',
      shape: 'cylinder',
      rx: 2,
      ry: 0,
      rz: 0,
      length: 0.105,
      radius: 0.062,
      widthRatio: 1.28,
      depthOffset: 0,
      foreshorten: 1,
      anchorMode: 'total',
    },
    chest: {
      id: 'chest',
      label: 'Pecho',
      parentId: 'abdomen',
      group: 'torso',
      shape: 'box',
      rx: 4,
      ry: -4,
      rz: 0,
      length: 0.145,
      radius: 0.088,
      widthRatio: 1.65,
      depthOffset: 0,
      foreshorten: 1,
      anchorMode: 'total',
    },
    neck: {
      id: 'neck',
      label: 'Cuello',
      parentId: 'chest',
      group: 'head',
      shape: 'cylinder',
      rx: 4,
      ry: 0,
      rz: 0,
      length: 0.055,
      radius: 0.028,
      widthRatio: 1,
      depthOffset: 0,
      foreshorten: 1,
      anchorMode: 'total',
    },
    head: {
      id: 'head',
      label: 'Cabeza',
      parentId: 'neck',
      group: 'head',
      shape: 'sphere',
      rx: 4,
      ry: 6,
      rz: 0,
      length: 0.13,
      radius: 0.074,
      widthRatio: 1,
      depthOffset: 0.05,
      foreshorten: 1,
      anchorMode: 'total',
    },
    // Left Arm (Red)
    arm_l: {
      id: 'arm_l',
      label: 'Brazo Sup. Izq',
      parentId: 'chest',
      group: 'arm_l',
      shape: 'cylinder',
      rx: 8,
      ry: 0,
      rz: 22,
      length: 0.155,
      radius: 0.032,
      depthOffset: -0.08,
      foreshorten: 1,
      anchorMode: 'total',
      mirrorId: 'arm_r',
    },
    forearm_l: {
      id: 'forearm_l',
      label: 'Antebrazo Izq',
      parentId: 'arm_l',
      group: 'arm_l',
      shape: 'cylinder',
      rx: -28,
      ry: 0,
      rz: -36,
      length: 0.145,
      radius: 0.026,
      depthOffset: 0.08,
      foreshorten: 1,
      anchorMode: 'total',
      mirrorId: 'forearm_r',
    },
    hand_l: {
      id: 'hand_l',
      label: 'Mano Izq',
      parentId: 'forearm_l',
      group: 'arm_l',
      shape: 'box',
      rx: -10,
      ry: 0,
      rz: -8,
      length: 0.062,
      radius: 0.024,
      widthRatio: 1.15,
      depthOffset: 0.1,
      foreshorten: 1,
      anchorMode: 'total',
      mirrorId: 'hand_r',
    },
    // Right Arm (Orange)
    arm_r: {
      id: 'arm_r',
      label: 'Brazo Sup. Der',
      parentId: 'chest',
      group: 'arm_r',
      shape: 'cylinder',
      rx: -10,
      ry: 0,
      rz: -24,
      length: 0.155,
      radius: 0.032,
      depthOffset: 0.12,
      foreshorten: 1,
      anchorMode: 'total',
      mirrorId: 'arm_l',
    },
    forearm_r: {
      id: 'forearm_r',
      label: 'Antebrazo Der',
      parentId: 'arm_r',
      group: 'arm_r',
      shape: 'cylinder',
      rx: -36,
      ry: 0,
      rz: 32,
      length: 0.145,
      radius: 0.026,
      depthOffset: 0.22,
      foreshorten: 1,
      anchorMode: 'total',
      mirrorId: 'forearm_l',
    },
    hand_r: {
      id: 'hand_r',
      label: 'Mano Der',
      parentId: 'forearm_r',
      group: 'arm_r',
      shape: 'box',
      rx: -8,
      ry: 0,
      rz: 8,
      length: 0.062,
      radius: 0.024,
      widthRatio: 1.15,
      depthOffset: 0.25,
      foreshorten: 1,
      anchorMode: 'total',
      mirrorId: 'hand_l',
    },
    // Left Leg (Blue)
    thigh_l: {
      id: 'thigh_l',
      label: 'Muslo Izq',
      parentId: 'pelvis',
      group: 'leg_l',
      shape: 'cylinder',
      rx: -10,
      ry: 0,
      rz: 12,
      length: 0.195,
      radius: 0.044,
      depthOffset: 0.06,
      foreshorten: 1,
      anchorMode: 'total',
      mirrorId: 'thigh_r',
    },
    calf_l: {
      id: 'calf_l',
      label: 'Pierna Inf. Izq',
      parentId: 'thigh_l',
      group: 'leg_l',
      shape: 'cylinder',
      rx: 14,
      ry: 0,
      rz: -6,
      length: 0.185,
      radius: 0.033,
      depthOffset: 0.04,
      foreshorten: 1,
      anchorMode: 'total',
      mirrorId: 'calf_r',
    },
    foot_l: {
      id: 'foot_l',
      label: 'Pie Izq',
      parentId: 'calf_l',
      group: 'leg_l',
      shape: 'box',
      rx: 0,
      ry: 0,
      rz: 6,
      length: 0.088,
      radius: 0.026,
      widthRatio: 1.15,
      depthOffset: 0.06,
      foreshorten: 1,
      anchorMode: 'total',
      mirrorId: 'foot_r',
    },
    // Right Leg (Cyan)
    thigh_r: {
      id: 'thigh_r',
      label: 'Muslo Der',
      parentId: 'pelvis',
      group: 'leg_r',
      shape: 'cylinder',
      rx: 10,
      ry: 0,
      rz: -14,
      length: 0.195,
      radius: 0.044,
      depthOffset: -0.04,
      foreshorten: 1,
      anchorMode: 'total',
      mirrorId: 'thigh_l',
    },
    calf_r: {
      id: 'calf_r',
      label: 'Pierna Inf. Der',
      parentId: 'thigh_r',
      group: 'leg_r',
      shape: 'cylinder',
      rx: 16,
      ry: 0,
      rz: 4,
      length: 0.185,
      radius: 0.033,
      depthOffset: -0.06,
      foreshorten: 1,
      anchorMode: 'total',
      mirrorId: 'calf_l',
    },
    foot_r: {
      id: 'foot_r',
      label: 'Pie Der',
      parentId: 'calf_r',
      group: 'leg_r',
      shape: 'box',
      rx: 0,
      ry: 0,
      rz: -4,
      length: 0.088,
      radius: 0.026,
      widthRatio: 1.15,
      depthOffset: -0.04,
      foreshorten: 1,
      anchorMode: 'total',
      mirrorId: 'foot_l',
    },
    // Optional Extras (Violet)
    tail_1: {
      id: 'tail_1',
      label: 'Cola Base',
      parentId: 'pelvis',
      group: 'extra',
      shape: 'cylinder',
      rx: 20,
      ry: 0,
      rz: 12,
      length: 0.14,
      radius: 0.026,
      depthOffset: -0.18,
      foreshorten: 1,
      anchorMode: 'total',
      optionalKind: 'tail',
    },
    tail_2: {
      id: 'tail_2',
      label: 'Cola Punta',
      parentId: 'tail_1',
      group: 'extra',
      shape: 'cylinder',
      rx: 22,
      ry: 0,
      rz: 18,
      length: 0.14,
      radius: 0.017,
      depthOffset: -0.22,
      foreshorten: 1,
      anchorMode: 'total',
      optionalKind: 'tail',
    },
    wing_l: {
      id: 'wing_l',
      label: 'Ala Izq',
      parentId: 'chest',
      group: 'extra',
      shape: 'box',
      rx: -18,
      ry: -20,
      rz: 42,
      length: 0.24,
      radius: 0.052,
      widthRatio: 1.8,
      depthOffset: -0.22,
      foreshorten: 1,
      anchorMode: 'total',
      mirrorId: 'wing_r',
      optionalKind: 'wings',
    },
    wing_r: {
      id: 'wing_r',
      label: 'Ala Der',
      parentId: 'chest',
      group: 'extra',
      shape: 'box',
      rx: -18,
      ry: 20,
      rz: -42,
      length: 0.24,
      radius: 0.052,
      widthRatio: 1.8,
      depthOffset: -0.22,
      foreshorten: 1,
      anchorMode: 'total',
      mirrorId: 'wing_l',
      optionalKind: 'wings',
    },
    ear_l: {
      id: 'ear_l',
      label: 'Oreja Izq',
      parentId: 'head',
      group: 'extra',
      shape: 'cylinder',
      rx: -10,
      ry: 0,
      rz: 26,
      length: 0.085,
      radius: 0.018,
      depthOffset: 0,
      foreshorten: 1,
      anchorMode: 'total',
      mirrorId: 'ear_r',
      optionalKind: 'ears',
    },
    ear_r: {
      id: 'ear_r',
      label: 'Oreja Der',
      parentId: 'head',
      group: 'extra',
      shape: 'cylinder',
      rx: -10,
      ry: 0,
      rz: -26,
      length: 0.085,
      radius: 0.018,
      depthOffset: 0,
      foreshorten: 1,
      anchorMode: 'total',
      mirrorId: 'ear_l',
      optionalKind: 'ears',
    },
    horn_l: {
      id: 'horn_l',
      label: 'Cuerno Izq',
      parentId: 'head',
      group: 'extra',
      shape: 'cylinder',
      rx: 15,
      ry: 0,
      rz: 20,
      length: 0.095,
      radius: 0.016,
      depthOffset: 0.04,
      foreshorten: 1,
      anchorMode: 'total',
      mirrorId: 'horn_r',
      optionalKind: 'horns',
    },
    horn_r: {
      id: 'horn_r',
      label: 'Cuerno Der',
      parentId: 'head',
      group: 'extra',
      shape: 'cylinder',
      rx: 15,
      ry: 0,
      rz: -20,
      length: 0.095,
      radius: 0.016,
      depthOffset: 0.04,
      foreshorten: 1,
      anchorMode: 'total',
      mirrorId: 'horn_l',
      optionalKind: 'horns',
    },
  };
}

type BoneOverridePatch = Partial<
  Pick<DummieBoneState, 'rx' | 'ry' | 'rz' | 'depthOffset' | 'foreshorten'>
>;

const POSE_LIBRARY_OVERRIDES: Record<
  PoseLibraryPresetId,
  {
    name: string;
    category: string;
    rootOffsetX?: number;
    rootOffsetY?: number;
    bones: Record<string, BoneOverridePatch>;
  }
> = {
  idle: {
    name: 'Idle (3/4 Guardia)',
    category: 'Base',
    rootOffsetX: 0,
    rootOffsetY: 0,
    bones: {
      pelvis: { rx: 0, ry: 0, rz: 0 },
      abdomen: { rx: 4, ry: 0, rz: 0 },
      chest: { rx: 6, ry: -6, rz: 2 },
      head: { rx: 4, ry: 8, rz: -2 },
      arm_l: { rx: -20, ry: 0, rz: 24, depthOffset: -0.05 },
      forearm_l: { rx: -55, ry: 0, rz: -42, depthOffset: 0.15 },
      arm_r: { rx: 14, ry: 0, rz: -28, depthOffset: 0.14 },
      forearm_r: { rx: -62, ry: 0, rz: 46, depthOffset: 0.28 },
      thigh_l: { rx: -14, ry: 0, rz: 14, depthOffset: 0.08 },
      calf_l: { rx: 18, ry: 0, rz: -6, depthOffset: 0.05 },
      thigh_r: { rx: 14, ry: 0, rz: -14, depthOffset: -0.06 },
      calf_r: { rx: 16, ry: 0, rz: 4, depthOffset: -0.08 },
    },
  },
  walk: {
    name: 'Walk (Caminata)',
    category: 'Locomoción',
    rootOffsetX: 0,
    rootOffsetY: -0.01,
    bones: {
      pelvis: { rx: 4, ry: 8, rz: 0 },
      abdomen: { rx: 6, ry: -4, rz: 2 },
      chest: { rx: 8, ry: -10, rz: 3 },
      head: { rx: 2, ry: 6, rz: -2 },
      arm_l: { rx: 28, ry: 0, rz: 18, depthOffset: 0.14 },
      forearm_l: { rx: -28, ry: 0, rz: -12, depthOffset: 0.2 },
      arm_r: { rx: -26, ry: 0, rz: -20, depthOffset: -0.1 },
      forearm_r: { rx: -35, ry: 0, rz: 16, depthOffset: -0.06 },
      thigh_l: { rx: -28, ry: 0, rz: 18, depthOffset: 0.16 },
      calf_l: { rx: 24, ry: 0, rz: -10, depthOffset: 0.1 },
      foot_l: { rx: -10, ry: 0, rz: 12 },
      thigh_r: { rx: 26, ry: 0, rz: -22, depthOffset: -0.14 },
      calf_r: { rx: 32, ry: 0, rz: -18, depthOffset: -0.2 },
      foot_r: { rx: 16, ry: 0, rz: -18 },
    },
  },
  run: {
    name: 'Run (Carrera Dinámica)',
    category: 'Locomoción',
    rootOffsetX: 0.02,
    rootOffsetY: 0.01,
    bones: {
      pelvis: { rx: 16, ry: 10, rz: 10 },
      abdomen: { rx: 12, ry: -8, rz: 8 },
      chest: { rx: 18, ry: -14, rz: 10 },
      neck: { rx: -10, ry: 0, rz: -8 },
      head: { rx: -10, ry: 12, rz: -8 },
      arm_l: { rx: 45, ry: 0, rz: 48, depthOffset: 0.22 },
      forearm_l: { rx: -68, ry: 0, rz: -64, depthOffset: 0.35 },
      arm_r: { rx: -45, ry: 0, rz: -56, depthOffset: -0.18 },
      forearm_r: { rx: -72, ry: 0, rz: 66, depthOffset: -0.05 },
      thigh_l: { rx: -48, ry: 0, rz: 52, depthOffset: 0.28 },
      calf_l: { rx: 74, ry: 0, rz: -68, depthOffset: 0.12 },
      thigh_r: { rx: 46, ry: 0, rz: -48, depthOffset: -0.22 },
      calf_r: { rx: 64, ry: 0, rz: -52, depthOffset: -0.35 },
    },
  },
  jump: {
    name: 'Jump (Salto en el Aire)',
    category: 'Aérea',
    rootOffsetX: 0,
    rootOffsetY: -0.06,
    bones: {
      pelvis: { rx: -8, ry: 0, rz: -4 },
      abdomen: { rx: 8, ry: 0, rz: 2 },
      chest: { rx: 12, ry: -8, rz: 4 },
      head: { rx: -8, ry: 10, rz: -4 },
      arm_l: { rx: -25, ry: 0, rz: 118, depthOffset: -0.05 },
      forearm_l: { rx: -35, ry: 0, rz: -38, depthOffset: 0.12 },
      arm_r: { rx: -30, ry: 0, rz: -125, depthOffset: 0.12 },
      forearm_r: { rx: -30, ry: 0, rz: 35, depthOffset: 0.24 },
      thigh_l: { rx: -58, ry: 0, rz: 48, depthOffset: 0.26 },
      calf_l: { rx: 86, ry: 0, rz: -58, depthOffset: 0.08 },
      thigh_r: { rx: 18, ry: 0, rz: -26, depthOffset: -0.08 },
      calf_r: { rx: 52, ry: 0, rz: -36, depthOffset: -0.2 },
    },
  },
  attack: {
    name: 'Attack (Puño Escorzo)',
    category: 'Combate',
    rootOffsetX: 0.03,
    rootOffsetY: 0.02,
    bones: {
      pelvis: { rx: 10, ry: 22, rz: 8 },
      abdomen: { rx: 12, ry: 16, rz: 6 },
      chest: { rx: 14, ry: 24, rz: 8 },
      neck: { rx: -6, ry: -12, rz: -6 },
      head: { rx: -6, ry: -18, rz: -4 },
      arm_r: { rx: -58, ry: 14, rz: -78, depthOffset: 0.42, foreshorten: 0.78 },
      forearm_r: { rx: -18, ry: 0, rz: 14, depthOffset: 0.68, foreshorten: 0.74 },
      hand_r: { rx: 0, ry: 0, rz: 4, depthOffset: 0.85, foreshorten: 1.15 },
      arm_l: { rx: 25, ry: 0, rz: 38, depthOffset: -0.22 },
      forearm_l: { rx: -70, ry: 0, rz: -58, depthOffset: -0.1 },
      thigh_l: { rx: -34, ry: 0, rz: 34, depthOffset: 0.22 },
      calf_l: { rx: 38, ry: 0, rz: -24, depthOffset: 0.16 },
      thigh_r: { rx: 28, ry: 0, rz: -38, depthOffset: -0.18 },
      calf_r: { rx: 24, ry: 0, rz: 10, depthOffset: -0.22 },
    },
  },
  kick: {
    name: 'Kick (Patada Alta)',
    category: 'Combate',
    rootOffsetX: -0.02,
    rootOffsetY: -0.02,
    bones: {
      pelvis: { rx: -12, ry: -18, rz: -22 },
      abdomen: { rx: -8, ry: 12, rz: -12 },
      chest: { rx: -6, ry: 18, rz: -14 },
      head: { rx: 10, ry: -10, rz: 22 },
      arm_l: { rx: -14, ry: 0, rz: 54, depthOffset: -0.06 },
      forearm_l: { rx: -45, ry: 0, rz: -46, depthOffset: 0.1 },
      arm_r: { rx: 18, ry: 0, rz: -68, depthOffset: 0.12 },
      forearm_r: { rx: -52, ry: 0, rz: 54, depthOffset: 0.24 },
      thigh_l: { rx: 8, ry: 0, rz: 12, depthOffset: -0.05 },
      calf_l: { rx: 8, ry: 0, rz: 4, depthOffset: -0.06 },
      thigh_r: { rx: -52, ry: 16, rz: -104, depthOffset: 0.36, foreshorten: 0.82 },
      calf_r: { rx: -14, ry: 0, rz: -6, depthOffset: 0.56, foreshorten: 0.85 },
      foot_r: { rx: 0, ry: 0, rz: -16, depthOffset: 0.72, foreshorten: 1.1 },
    },
  },
  block: {
    name: 'Block (Guardia Cerrada)',
    category: 'Defensa',
    rootOffsetX: -0.02,
    rootOffsetY: 0.03,
    bones: {
      pelvis: { rx: 12, ry: -10, rz: -6 },
      abdomen: { rx: 14, ry: -6, rz: -4 },
      chest: { rx: 16, ry: -10, rz: -2 },
      head: { rx: 14, ry: 8, rz: 6 },
      arm_l: { rx: -48, ry: 12, rz: 36, depthOffset: 0.24 },
      forearm_l: { rx: -85, ry: 0, rz: -108, depthOffset: 0.45 },
      arm_r: { rx: -44, ry: -14, rz: -32, depthOffset: 0.32 },
      forearm_r: { rx: -88, ry: 0, rz: 106, depthOffset: 0.52 },
      thigh_l: { rx: -28, ry: 0, rz: 24, depthOffset: 0.14 },
      calf_l: { rx: 38, ry: 0, rz: -22, depthOffset: 0.08 },
      thigh_r: { rx: 22, ry: 0, rz: -24, depthOffset: -0.1 },
      calf_r: { rx: 36, ry: 0, rz: 14, depthOffset: -0.14 },
    },
  },
  hurt: {
    name: 'Hurt (Impacto / Retroceso)',
    category: 'Reacción',
    rootOffsetX: -0.04,
    rootOffsetY: 0.02,
    bones: {
      pelvis: { rx: -14, ry: -12, rz: -14 },
      abdomen: { rx: -22, ry: -8, rz: -16 },
      chest: { rx: -26, ry: -12, rz: -14 },
      neck: { rx: -18, ry: 0, rz: -10 },
      head: { rx: -24, ry: 16, rz: -12 },
      arm_l: { rx: 18, ry: 0, rz: 74, depthOffset: -0.12 },
      forearm_l: { rx: -24, ry: 0, rz: 28, depthOffset: -0.05 },
      arm_r: { rx: -22, ry: 0, rz: -68, depthOffset: 0.22 },
      forearm_r: { rx: -32, ry: 0, rz: -26, depthOffset: 0.32 },
      thigh_l: { rx: -24, ry: 0, rz: 26, depthOffset: 0.16 },
      calf_l: { rx: 28, ry: 0, rz: -18, depthOffset: 0.08 },
      thigh_r: { rx: 20, ry: 0, rz: -22, depthOffset: -0.12 },
      calf_r: { rx: 34, ry: 0, rz: 12, depthOffset: -0.2 },
    },
  },
  victory: {
    name: 'Victory (Pose Victoria)',
    category: 'Celebración',
    rootOffsetX: 0,
    rootOffsetY: -0.01,
    bones: {
      pelvis: { rx: -6, ry: 6, rz: 4 },
      abdomen: { rx: -10, ry: 4, rz: 4 },
      chest: { rx: -12, ry: -6, rz: 2 },
      head: { rx: -10, ry: 10, rz: -6 },
      arm_l: { rx: -18, ry: 0, rz: 138, depthOffset: 0.08 },
      forearm_l: { rx: -18, ry: 0, rz: 16, depthOffset: 0.14 },
      hand_l: { rx: 0, ry: 0, rz: 6 },
      arm_r: { rx: 14, ry: 0, rz: -38, depthOffset: 0.1 },
      forearm_r: { rx: -42, ry: 0, rz: -52, depthOffset: 0.18 },
      thigh_l: { rx: -12, ry: 0, rz: 18, depthOffset: 0.08 },
      calf_l: { rx: 14, ry: 0, rz: -8 },
      thigh_r: { rx: 12, ry: 0, rz: -18, depthOffset: -0.06 },
      calf_r: { rx: 16, ry: 0, rz: 8 },
    },
  },
};

export function createPresetDummiePose(
  presetId: PoseLibraryPresetId = 'idle',
  prevDisplay?: Partial<DummieDisplaySettings>,
  prevOptional?: Partial<DummieOptionalFeatures>,
  prevCustomLimbs?: DummieBoneState[]
): DummiePose {
  const baseBones = createCoreBones();
  const preset = POSE_LIBRARY_OVERRIDES[presetId] || POSE_LIBRARY_OVERRIDES.idle;

  for (const [boneId, patch] of Object.entries(preset.bones)) {
    if (baseBones[boneId]) {
      baseBones[boneId] = {
        ...baseBones[boneId],
        ...patch,
      };
    }
  }

  return {
    id: `dummie-${presetId}`,
    name: preset.name,
    category: preset.category,
    presetId,
    rootOffsetX: preset.rootOffsetX ?? 0,
    rootOffsetY: preset.rootOffsetY ?? 0,
    bodyScale: 1,
    bones: baseBones,
    customLimbs: prevCustomLimbs ? prevCustomLimbs.map((c) => ({ ...c })) : [],
    optionalFeatures: {
      ...DEFAULT_OPTIONAL_FEATURES,
      ...(prevOptional || {}),
    },
    display: {
      ...DEFAULT_DISPLAY_SETTINGS,
      ...(prevDisplay || {}),
    },
    updatedAt: Date.now(),
  };
}

export function cloneDummiePose(pose: DummiePose): DummiePose {
  const bonesClone: Record<string, DummieBoneState> = {};
  for (const [k, v] of Object.entries(pose.bones)) {
    bonesClone[k] = { ...v };
  }
  return {
    ...pose,
    bones: bonesClone,
    customLimbs: (pose.customLimbs || []).map((c) => ({ ...c })),
    optionalFeatures: { ...pose.optionalFeatures },
    proportions: pose.proportions ? { ...pose.proportions } : { ...DEFAULT_BODY_PROPORTIONS },
    display: { ...pose.display },
  };
}

export function applyViewPresetToPose(pose: DummiePose, viewPreset: DummieViewPreset): DummiePose {
  const cfg = VIEW_PRESET_ANGLES[viewPreset] || VIEW_PRESET_ANGLES.three_quarter_front;
  return {
    ...pose,
    display: {
      ...pose.display,
      viewPreset,
      cameraYawDeg: cfg.yaw,
      cameraPitchDeg: cfg.pitch,
      cameraRollDeg: cfg.roll,
    },
    updatedAt: Date.now(),
  };
}

export function isBoneVisibleInPose(bone: DummieBoneState, opt: DummieOptionalFeatures): boolean {
  if (!bone.optionalKind || bone.optionalKind === 'custom') return true;
  if (bone.optionalKind === 'tail') return opt.tail;
  if (bone.optionalKind === 'wings') return opt.wings;
  if (bone.optionalKind === 'ears') return opt.ears;
  if (bone.optionalKind === 'horns') return opt.horns;
  return true;
}

// =========================================================
// 3D-LITE MATRIX / VECTOR MATH FOR 2.5D ARTICULATED CHAIN
// =========================================================
const DEG2RAD = Math.PI / 180;

function rotateVecX(v: Vec3, deg: number): Vec3 {
  if (deg === 0) return v;
  const r = deg * DEG2RAD;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return { x: v.x, y: v.y * c - v.z * s, z: v.y * s + v.z * c };
}

function rotateVecY(v: Vec3, deg: number): Vec3 {
  if (deg === 0) return v;
  const r = deg * DEG2RAD;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return { x: v.x * c + v.z * s, y: v.y, z: -v.x * s + v.z * c };
}

function rotateVecZ(v: Vec3, deg: number): Vec3 {
  if (deg === 0) return v;
  const r = deg * DEG2RAD;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return { x: v.x * c - v.y * s, y: v.x * s + v.y * c, z: v.z };
}

function applyEulerXYZ(v: Vec3, rx: number, ry: number, rz: number): Vec3 {
  return rotateVecY(rotateVecX(rotateVecZ(v, rz), rx), ry);
}

function addVec3(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

function scaleVec3(v: Vec3, s: number): Vec3 {
  return { x: v.x * s, y: v.y * s, z: v.z * s };
}

function getLocalRestDirection(bone: DummieBoneState): Vec3 {
  switch (bone.id) {
    case 'pelvis':
      return { x: 0, y: 1, z: 0 };
    case 'abdomen':
    case 'chest':
    case 'neck':
    case 'head':
      return { x: 0, y: -1, z: 0 };
    case 'foot_l':
    case 'foot_r':
      return { x: 0, y: 0.35, z: 0.94 };
    case 'tail_1':
    case 'tail_2':
      return { x: 0, y: 0.38, z: -0.92 };
    case 'wing_l':
      return { x: -0.82, y: -0.42, z: -0.38 };
    case 'wing_r':
      return { x: 0.82, y: -0.42, z: -0.38 };
    case 'ear_l':
      return { x: -0.38, y: -0.9, z: -0.18 };
    case 'ear_r':
      return { x: 0.38, y: -0.9, z: -0.18 };
    case 'horn_l':
      return { x: -0.34, y: -0.92, z: 0.2 };
    case 'horn_r':
      return { x: 0.34, y: -0.92, z: 0.2 };
    default:
      return { x: 0, y: 1, z: 0 };
  }
}

function getLocalAttachmentOffset(
  boneId: string,
  parentStart: Vec3,
  parentEnd: Vec3,
  parentEuler: Vec3
): Vec3 {
  const rotOffset = (dx: number, dy: number, dz: number) =>
    applyEulerXYZ({ x: dx, y: dy, z: dz }, parentEuler.x, parentEuler.y, parentEuler.z);

  switch (boneId) {
    case 'abdomen':
      return parentStart;
    case 'chest':
    case 'neck':
    case 'head':
    case 'forearm_l':
    case 'hand_l':
    case 'forearm_r':
    case 'hand_r':
    case 'calf_l':
    case 'foot_l':
    case 'calf_r':
    case 'foot_r':
    case 'tail_2':
      return parentEnd;
    case 'arm_l':
      return addVec3(parentEnd, rotOffset(-0.125, 0.025, 0));
    case 'arm_r':
      return addVec3(parentEnd, rotOffset(0.125, 0.025, 0));
    case 'thigh_l':
      return addVec3(parentEnd, rotOffset(-0.068, -0.015, 0));
    case 'thigh_r':
      return addVec3(parentEnd, rotOffset(0.068, -0.015, 0));
    case 'tail_1':
      return addVec3(parentStart, rotOffset(0, 0.025, -0.048));
    case 'wing_l':
      return addVec3(parentEnd, rotOffset(-0.045, 0.055, -0.045));
    case 'wing_r':
      return addVec3(parentEnd, rotOffset(0.045, 0.055, -0.045));
    case 'ear_l':
      return addVec3(parentEnd, rotOffset(-0.062, 0.055, -0.01));
    case 'ear_r':
      return addVec3(parentEnd, rotOffset(0.062, 0.055, -0.01));
    case 'horn_l':
      return addVec3(parentEnd, rotOffset(-0.04, 0.018, 0.015));
    case 'horn_r':
      return addVec3(parentEnd, rotOffset(0.04, 0.018, 0.015));
    default:
      return parentEnd;
  }
}

const CORE_EVALUATION_ORDER: string[] = [
  'pelvis',
  'abdomen',
  'chest',
  'neck',
  'head',
  'arm_l',
  'forearm_l',
  'hand_l',
  'arm_r',
  'forearm_r',
  'hand_r',
  'thigh_l',
  'calf_l',
  'foot_l',
  'thigh_r',
  'calf_r',
  'foot_r',
  'tail_1',
  'tail_2',
  'wing_l',
  'wing_r',
  'ear_l',
  'ear_r',
  'horn_l',
  'horn_r',
];

function project3DPointTo25D(
  p: Vec3,
  depthBias: number,
  yawDeg: number,
  pitchDeg: number,
  rollDeg: number,
  perspectiveStrength: number
): { x: number; y: number; z: number; perspScale: number } {
  const rotated = rotateVecX(rotateVecY(p, yawDeg), pitchDeg);
  const effectiveZ = rotated.z + depthBias * 0.28;
  const perspScale = Math.max(
    0.58,
    Math.min(1.55, 1 / Math.max(0.35, 1 - effectiveZ * perspectiveStrength * 0.55))
  );
  let px = rotated.x * perspScale;
  let py = rotated.y * perspScale;
  if (rollDeg !== 0) {
    const r = rollDeg * DEG2RAD;
    const c = Math.cos(r);
    const s = Math.sin(r);
    const rx = px * c - py * s;
    const ry = px * s + py * c;
    px = rx;
    py = ry;
  }
  return {
    x: px,
    y: py,
    z: effectiveZ,
    perspScale,
  };
}

export function projectDummie25D(pose: DummiePose): DummieProjectionResult {
  const clamped = clamp25DCameraAngles(
    pose.display.cameraYawDeg ?? 28,
    pose.display.cameraPitchDeg ?? 8,
    pose.display.cameraRollDeg ?? 0
  );
  const yaw = clamped.yaw;
  const pitch = clamped.pitch;
  const roll = clamped.roll;
  const persp = pose.display.perspectiveStrength ?? 0.42;
  const bodyScale = pose.bodyScale || 1;

  const allBonesMap: Record<string, DummieBoneState> = { ...pose.bones };
  for (const custom of pose.customLimbs || []) {
    allBonesMap[custom.id] = custom;
  }

  const evalIds: string[] = [
    ...CORE_EVALUATION_ORDER.filter((id) => {
      const b = allBonesMap[id];
      return b ? isBoneVisibleInPose(b, pose.optionalFeatures) : false;
    }),
    ...(pose.customLimbs || []).map((c) => c.id),
  ];

  const worldStart: Record<string, Vec3> = {};
  const worldEnd: Record<string, Vec3> = {};
  const accEuler: Record<string, Vec3> = {};
  const accDepthBias: Record<string, number> = {};

  for (const id of evalIds) {
    const bone = allBonesMap[id];
    if (!bone) continue;

    let start: Vec3 = {
      x: pose.rootOffsetX || 0,
      y: pose.rootOffsetY || 0,
      z: 0,
    };
    let parentEuler: Vec3 = { x: 0, y: 0, z: 0 };
    let parentDepth = 0;

    if (bone.parentId && worldEnd[bone.parentId]) {
      const pStart = worldStart[bone.parentId];
      const pEnd = worldEnd[bone.parentId];
      const pEuler = accEuler[bone.parentId] || { x: 0, y: 0, z: 0 };
      parentDepth = accDepthBias[bone.parentId] || 0;

      if (bone.anchorMode === 'free') {
        start = {
          x: pStart.x + (bone.freeOffsetX || 0),
          y: pStart.y + (bone.freeOffsetY || 0),
          z: pStart.z,
        };
        parentEuler = { x: 0, y: 0, z: 0 };
      } else if (bone.anchorMode === 'partial') {
        const attach = getLocalAttachmentOffset(id, pStart, pEnd, pEuler);
        start = {
          x: attach.x + (bone.freeOffsetX || 0),
          y: attach.y + (bone.freeOffsetY || 0),
          z: attach.z,
        };
        // Partial anchor inherits 35% of parent rotation so user can isolate poses smoothly
        parentEuler = {
          x: pEuler.x * 0.35,
          y: pEuler.y * 0.35,
          z: pEuler.z * 0.35,
        };
      } else {
        start = getLocalAttachmentOffset(id, pStart, pEnd, pEuler);
        parentEuler = pEuler;
      }
    }

    const totalEuler: Vec3 = {
      x: parentEuler.x + (bone.rx || 0),
      y: parentEuler.y + (bone.ry || 0),
      z: parentEuler.z + (bone.rz || 0),
    };

    const restDir = getLocalRestDirection(bone);
    const rotatedDir = applyEulerXYZ(restDir, totalEuler.x, totalEuler.y, totalEuler.z);
    const foreshortenMod = Math.max(0.4, Math.min(1.45, bone.foreshorten ?? 1));
    const segLengthScale = Math.max(0.35, Math.min(2.4, bone.scaleLength ?? 1));
    const segLen = bone.length * bodyScale * foreshortenMod * segLengthScale;
    const end = addVec3(start, scaleVec3(rotatedDir, segLen));

    worldStart[id] = start;
    worldEnd[id] = end;
    accEuler[id] = totalEuler;
    accDepthBias[id] = parentDepth * 0.35 + (bone.depthOffset || 0);
  }

  const projectedBones: Record<string, ProjectedDummieBone> = {};
  const orderedBones: ProjectedDummieBone[] = [];
  const jointCaps: ProjectedJointCap[] = [];

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const id of evalIds) {
    const bone = allBonesMap[id];
    if (!bone || !worldStart[id] || !worldEnd[id]) continue;

    const s3 = worldStart[id];
    const e3 = worldEnd[id];
    const depthBias = bone.depthOffset || 0;
    const pStart = project3DPointTo25D(s3, depthBias, yaw, pitch, roll, persp);
    const pEnd = project3DPointTo25D(e3, depthBias, yaw, pitch, roll, persp);

    const mid2 = {
      x: (pStart.x + pEnd.x) * 0.5,
      y: (pStart.y + pEnd.y) * 0.5,
    };
    const perspScale = (pStart.perspScale + pEnd.perspScale) * 0.5;
    const segWidthScale = Math.max(0.35, Math.min(2.4, bone.scaleWidth ?? 1));
    const effectiveRadius = bone.radius * bodyScale * perspScale * segWidthScale;
    const effectiveWidth = effectiveRadius * (bone.widthRatio || 1);
    const dx2 = pEnd.x - pStart.x;
    const dy2 = pEnd.y - pStart.y;
    const len2 = Math.hypot(dx2, dy2);
    const foreshortenRatio = Math.max(
      0.15,
      Math.min(1.5, len2 / Math.max(0.001, bone.length * bodyScale * (bone.scaleLength ?? 1)))
    );
    const dir2 = len2 > 0.0001 ? { x: dx2 / len2, y: dy2 / len2 } : { x: 0, y: 1 };
    const color = getBoneColorSpec(id, bone.group, pose.display);

    let gazeForward2: { x: number; y: number } | undefined;
    let gazeRight2: { x: number; y: number } | undefined;
    let gazeUp2: { x: number; y: number } | undefined;

    if (id === 'head') {
      const eu = accEuler[id] || { x: 0, y: 0, z: 0 };
      const mid3 = scaleVec3(addVec3(s3, e3), 0.5);
      const fwd3 = addVec3(mid3, scaleVec3(applyEulerXYZ({ x: 0, y: 0, z: 1 }, eu.x, eu.y, eu.z), effectiveRadius));
      const right3 = addVec3(mid3, scaleVec3(applyEulerXYZ({ x: 1, y: 0, z: 0 }, eu.x, eu.y, eu.z), effectiveRadius));
      const up3 = addVec3(mid3, scaleVec3(applyEulerXYZ({ x: 0, y: -1, z: 0 }, eu.x, eu.y, eu.z), effectiveRadius));
      const pm = project3DPointTo25D(mid3, depthBias, yaw, pitch, roll, persp);
      const pf = project3DPointTo25D(fwd3, depthBias, yaw, pitch, roll, persp);
      const pr = project3DPointTo25D(right3, depthBias, yaw, pitch, roll, persp);
      const pu = project3DPointTo25D(up3, depthBias, yaw, pitch, roll, persp);
      gazeForward2 = { x: pf.x - pm.x, y: pf.y - pm.y };
      gazeRight2 = { x: pr.x - pm.x, y: pr.y - pm.y };
      gazeUp2 = { x: pu.x - pm.x, y: pu.y - pm.y };
    }

    const zDepth = (pStart.z + pEnd.z) * 0.5 + (id === 'chest' ? -0.01 : 0);

    const projected: ProjectedDummieBone = {
      id,
      label: bone.label,
      parentId: bone.parentId,
      group: bone.group,
      shape: bone.shape,
      anchorMode: bone.anchorMode,
      start3: s3,
      end3: e3,
      start2: { x: pStart.x, y: pStart.y },
      end2: { x: pEnd.x, y: pEnd.y },
      mid2,
      zDepth,
      perspScale,
      effectiveRadius,
      effectiveWidth,
      deformSkew: bone.deformSkew ?? 0,
      scaleLength: bone.scaleLength ?? 1,
      scaleWidth: bone.scaleWidth ?? 1,
      foreshortenRatio,
      direction2: dir2,
      color,
      gazeForward2,
      gazeRight2,
      gazeUp2,
      locked: bone.locked,
    };

    projectedBones[id] = projected;
    orderedBones.push(projected);

    const pad = Math.max(effectiveRadius, effectiveWidth) * 1.15;
    minX = Math.min(minX, pStart.x - pad, pEnd.x - pad);
    maxX = Math.max(maxX, pStart.x + pad, pEnd.x + pad);
    minY = Math.min(minY, pStart.y - pad, pEnd.y - pad);
    maxY = Math.max(maxY, pStart.y + pad, pEnd.y + pad);

    if (id !== 'pelvis' && id !== 'abdomen' && id !== 'chest' && id !== 'head') {
      jointCaps.push({
        id,
        x: pStart.x,
        y: pStart.y,
        z: pStart.z + 0.008,
        radius: Math.max(0.016, effectiveRadius * 0.85),
        color,
      });
    }
  }

  orderedBones.sort((a, b) => a.zDepth - b.zDepth);
  jointCaps.sort((a, b) => a.z - b.z);

  if (!Number.isFinite(minX)) {
    minX = -0.35;
    maxX = 0.35;
    minY = -0.55;
    maxY = 0.55;
  }

  // Ground Y at lowest foot (or maxY)
  const footL = projectedBones.foot_l;
  const footR = projectedBones.foot_r;
  const groundY = Math.max(
    footL ? footL.end2.y + footL.effectiveRadius * 0.45 : maxY,
    footR ? footR.end2.y + footR.effectiveRadius * 0.45 : maxY,
    maxY
  );

  // Center of Gravity weighted by body mass
  const massWeights: Record<string, number> = {
    pelvis: 2.2,
    abdomen: 1.8,
    chest: 2.4,
    head: 1.2,
    thigh_l: 1.1,
    thigh_r: 1.1,
    calf_l: 0.7,
    calf_r: 0.7,
    arm_l: 0.6,
    arm_r: 0.6,
    forearm_l: 0.4,
    forearm_r: 0.4,
  };
  let sumW = 0;
  let cogX = 0;
  let cogY = 0;
  for (const b of orderedBones) {
    const w = massWeights[b.id] || 0.25;
    sumW += w;
    cogX += b.mid2.x * w;
    cogY += b.mid2.y * w;
  }
  cogX /= Math.max(0.01, sumW);
  cogY /= Math.max(0.01, sumW);

  const footMidL = footL ? footL.end2.x : cogX - 0.1;
  const footMidR = footR ? footR.end2.x : cogX + 0.1;
  const minFootX = Math.min(footMidL, footMidR) - 0.05;
  const maxFootX = Math.max(footMidL, footMidR) + 0.05;
  const stanceSpan = Math.max(0.08, maxFootX - minFootX);
  const weightBias = Math.max(-1, Math.min(1, ((cogX - (footMidL + footMidR) * 0.5) / stanceSpan) * 2));
  const isBalanced = cogX >= minFootX && cogX <= maxFootX;

  const chest = projectedBones.chest;
  const pelvis = projectedBones.pelvis;
  const forceDx = chest && pelvis ? (chest.end2.x - pelvis.start2.x) * 0.85 : 0;
  const forceDy = 0.16;

  return {
    bones: projectedBones,
    orderedBones,
    jointCaps,
    bounds: {
      minX,
      minY,
      maxX,
      maxY: Math.max(maxY, groundY + 0.02),
      width: Math.max(0.2, maxX - minX),
      height: Math.max(0.2, Math.max(maxY, groundY + 0.02) - minY),
      centerX: (minX + maxX) * 0.5,
      centerY: (minY + Math.max(maxY, groundY + 0.02)) * 0.5,
    },
    centerOfGravity: {
      x: cogX,
      y: cogY,
      groundX: cogX,
      groundY,
      weightBias,
      forceDx,
      forceDy,
      isBalanced,
    },
    groundY,
  };
}

// =========================================================
// INTERACTIVE JOINT DRAG KINEMATIC SOLVER
// =========================================================
export function solveBoneDragUpdate(
  pose: DummiePose,
  boneId: string,
  targetWorldDx: number,
  targetWorldDy: number,
  mode: 'rotate_chain' | 'depth_foreshorten' | 'stretch_scale' | 'volume_width'
): DummiePose {
  const isCustom = pose.customLimbs.some((c) => c.id === boneId);
  const bone = isCustom
    ? pose.customLimbs.find((c) => c.id === boneId)
    : pose.bones[boneId];
  if (!bone || bone.locked) return pose;

  const next = cloneDummiePose(pose);
  const targetBone = isCustom
    ? next.customLimbs.find((c) => c.id === boneId)!
    : next.bones[boneId];

  if (targetBone.anchorMode === 'free' && mode === 'rotate_chain') {
    targetBone.freeOffsetX = Math.max(-0.6, Math.min(0.6, (targetBone.freeOffsetX || 0) + targetWorldDx));
    targetBone.freeOffsetY = Math.max(-0.6, Math.min(0.6, (targetBone.freeOffsetY || 0) + targetWorldDy));
    next.updatedAt = Date.now();
    return next;
  }

  if (mode === 'depth_foreshorten') {
    targetBone.depthOffset = Math.max(-1.5, Math.min(1.5, Number((targetBone.depthOffset - targetWorldDy * 2.4).toFixed(2))));
    targetBone.foreshorten = Math.max(0.4, Math.min(1.4, Number((targetBone.foreshorten + targetWorldDx * 1.6).toFixed(2))));
    next.updatedAt = Date.now();
    return next;
  }

  // Kinematic projection needed for rotate, stretch, and width handles
  const proj = projectDummie25D(pose);
  const pb = proj.bones[boneId];
  if (!pb) return pose;

  if (mode === 'volume_width') {
    const nx = -pb.direction2.y;
    const ny = pb.direction2.x;
    const outwardDelta = (targetWorldDx * nx + targetWorldDy * ny) * 4.5;
    const curW = targetBone.scaleWidth ?? 1;
    targetBone.scaleWidth = Math.max(0.35, Math.min(2.4, Number((curW + outwardDelta).toFixed(2))));
    targetBone.deformSkew = Math.max(
      -45,
      Math.min(45, Math.round((targetBone.deformSkew ?? 0) + (targetWorldDx * pb.direction2.x + targetWorldDy * pb.direction2.y) * 90))
    );
    next.presetId = 'custom';
    next.updatedAt = Date.now();
    return next;
  }

  if (mode === 'stretch_scale') {
    const curVecX = pb.end2.x - pb.start2.x;
    const curVecY = pb.end2.y - pb.start2.y;
    const curLen = Math.max(0.02, Math.hypot(curVecX, curVecY));
    const nextVecX = curVecX + targetWorldDx;
    const nextVecY = curVecY + targetWorldDy;
    const nextLen = Math.max(0.015, Math.hypot(nextVecX, nextVecY));

    const ratio = nextLen / curLen;
    targetBone.scaleLength = Math.max(
      0.35,
      Math.min(2.4, Number(((targetBone.scaleLength ?? 1) * ratio).toFixed(2)))
    );

    const a0 = Math.atan2(curVecY, curVecX);
    const a1 = Math.atan2(nextVecY, nextVecX);
    let deltaDeg = ((a1 - a0) * 180) / Math.PI;
    if (deltaDeg > 180) deltaDeg -= 360;
    if (deltaDeg < -180) deltaDeg += 360;
    let nextRz = targetBone.rz + deltaDeg;
    while (nextRz > 180) nextRz -= 360;
    while (nextRz < -180) nextRz += 360;
    targetBone.rz = Math.round(nextRz);

    next.presetId = 'custom';
    next.updatedAt = Date.now();
    return next;
  }

  if (boneId === 'pelvis') {
    next.rootOffsetX = Math.max(-0.4, Math.min(0.4, Number((next.rootOffsetX + targetWorldDx).toFixed(3))));
    next.rootOffsetY = Math.max(-0.4, Math.min(0.4, Number((next.rootOffsetY + targetWorldDy).toFixed(3))));
    next.updatedAt = Date.now();
    return next;
  }

  const curVecX = pb.end2.x - pb.start2.x;
  const curVecY = pb.end2.y - pb.start2.y;
  const nextVecX = curVecX + targetWorldDx;
  const nextVecY = curVecY + targetWorldDy;
  const a0 = Math.atan2(curVecY, curVecX);
  const a1 = Math.atan2(nextVecY, nextVecX);
  let deltaDeg = ((a1 - a0) * 180) / Math.PI;
  if (deltaDeg > 180) deltaDeg -= 360;
  if (deltaDeg < -180) deltaDeg += 360;

  let nextRz = targetBone.rz + deltaDeg;
  while (nextRz > 180) nextRz -= 360;
  while (nextRz < -180) nextRz += 360;
  targetBone.rz = Math.round(nextRz);

  if (pose.display.autoSymmetry && targetBone.mirrorId && next.bones[targetBone.mirrorId]) {
    next.bones[targetBone.mirrorId].rz = -targetBone.rz;
    next.bones[targetBone.mirrorId].rx = targetBone.rx;
    next.bones[targetBone.mirrorId].ry = -targetBone.ry;
  }

  next.presetId = 'custom';
  next.updatedAt = Date.now();
  return next;
}

// =========================================================
// SAVE / EXPORT / IMPORT / SHARE PERSISTENCE
// =========================================================
const SAVED_DUMMIE_POSES_KEY = 'pixelclash_dummie25d_saved_poses_v1';
const SAVED_CAMERA_VIEWS_KEY = 'pixelclash_dummie25d_camera_views_v1';

export function loadSavedDummiePoses(): DummieSavedPoseEntry[] {
  try {
    const raw = localStorage.getItem(SAVED_DUMMIE_POSES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveSavedDummiePoses(entries: DummieSavedPoseEntry[]): void {
  try {
    localStorage.setItem(SAVED_DUMMIE_POSES_KEY, JSON.stringify(entries.slice(0, 60)));
  } catch {
    // ignore storage quota errors
  }
}

export function loadSavedCameraViews(): DummieSavedCameraView[] {
  try {
    const raw = localStorage.getItem(SAVED_CAMERA_VIEWS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveSavedCameraViews(views: DummieSavedCameraView[]): void {
  try {
    localStorage.setItem(SAVED_CAMERA_VIEWS_KEY, JSON.stringify(views.slice(0, 24)));
  } catch {
    // ignore storage quota errors
  }
}

export function serializePoseToShareCode(pose: DummiePose): string {
  const payload = JSON.stringify(pose);
  return `PCS25D:${btoa(unescape(encodeURIComponent(payload)))}`;
}

export function parsePoseFromImportText(text: string): DummiePose | null {
  try {
    const trimmed = text.trim();
    const jsonStr = trimmed.startsWith('PCS25D:')
      ? decodeURIComponent(escape(atob(trimmed.slice(7))))
      : trimmed;
    const raw = JSON.parse(jsonStr);
    if (!raw || typeof raw !== 'object' || !raw.bones) return null;
    const base = createPresetDummiePose('idle');
    return {
      ...base,
      ...raw,
      bones: { ...base.bones, ...raw.bones },
      customLimbs: Array.isArray(raw.customLimbs) ? raw.customLimbs : [],
      optionalFeatures: { ...base.optionalFeatures, ...(raw.optionalFeatures || {}) },
      display: { ...base.display, ...(raw.display || {}) },
      updatedAt: Date.now(),
    };
  } catch {
    return null;
  }
}

// =========================================================
// POSE TRANSFER: REFERENCIA -> DUMMIE -> PERSONAJE
// Non-destructive pixel retargeting preserving original style & palette
// =========================================================
export function transferPoseToSpriteGrid(
  sourceGrid: (string | null)[][],
  sourcePose: DummiePose,
  targetPose: DummiePose,
  options?: { cleanOutlines?: boolean; depthAware?: boolean }
): (string | null)[][] {
  const height = sourceGrid.length;
  const width = sourceGrid[0]?.length || 0;
  if (height === 0 || width === 0) return sourceGrid;

  const srcProj = projectDummie25D(sourcePose);
  const dstProj = projectDummie25D(targetPose);

  // Collect character foreground bounding box in sprite space
  let minX = width;
  let maxX = -1;
  let minY = height;
  let maxY = -1;
  const fgPixels: { x: number; y: number; color: string }[] = [];

  for (let y = 0; y < height; y++) {
    const row = sourceGrid[y];
    if (!row) continue;
    for (let x = 0; x < width; x++) {
      const c = row[x];
      if (c) {
        fgPixels.push({ x, y, color: c });
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (fgPixels.length === 0) {
    return Array.from({ length: height }, () => Array<string | null>(width).fill(null));
  }

  const charW = Math.max(1, maxX - minX + 1);
  const charH = Math.max(1, maxY - minY + 1);
  const charCenterX = (minX + maxX) * 0.5;
  const charBottomY = maxY + 0.5;

  // Map Dummie normalized coordinates into sprite coordinates anchored at character feet/center
  const srcSpanH = Math.max(0.25, srcProj.bounds.height);
  const scaleToSprite = charH / srcSpanH;
  const mapSrcToSprite = (p: { x: number; y: number }) => ({
    x: charCenterX + (p.x - srcProj.bounds.centerX) * scaleToSprite,
    y: charBottomY - (srcProj.groundY - p.y) * scaleToSprite,
  });

  const dstCenterX = charCenterX + (targetPose.rootOffsetX - sourcePose.rootOffsetX) * charW * 0.65;
  const dstBottomY = charBottomY + (targetPose.rootOffsetY - sourcePose.rootOffsetY) * charH * 0.55;
  const mapDstToSprite = (p: { x: number; y: number }) => ({
    x: dstCenterX + (p.x - dstProj.bounds.centerX) * scaleToSprite,
    y: dstBottomY - (srcProj.groundY - p.y) * scaleToSprite,
  });

  interface MappedBonePair {
    id: string;
    zDepth: number;
    s0: { x: number; y: number };
    s1: { x: number; y: number };
    d0: { x: number; y: number };
    d1: { x: number; y: number };
    srcAngle: number;
    dstAngle: number;
    lenRatio: number;
    radiusPx: number;
  }

  const bonePairs: MappedBonePair[] = [];
  for (const dstBone of dstProj.orderedBones) {
    const srcBone = srcProj.bones[dstBone.id];
    if (!srcBone) continue;
    const s0 = mapSrcToSprite(srcBone.start2);
    const s1 = mapSrcToSprite(srcBone.end2);
    const d0 = mapDstToSprite(dstBone.start2);
    const d1 = mapDstToSprite(dstBone.end2);
    const sLen = Math.max(1, Math.hypot(s1.x - s0.x, s1.y - s0.y));
    const dLen = Math.max(0.5, Math.hypot(d1.x - d0.x, d1.y - d0.y));
    bonePairs.push({
      id: dstBone.id,
      zDepth: dstBone.zDepth,
      s0,
      s1,
      d0,
      d1,
      srcAngle: Math.atan2(s1.y - s0.y, s1.x - s0.x),
      dstAngle: Math.atan2(d1.y - d0.y, d1.x - d0.x),
      lenRatio: Math.max(0.45, Math.min(1.6, dLen / sLen)),
      radiusPx: Math.max(2, dstBone.effectiveRadius * scaleToSprite),
    });
  }

  // Assign each foreground pixel to its nearest bone segment
  const buckets = new Map<string, { x: number; y: number; color: string }[]>();
  for (const bp of bonePairs) buckets.set(bp.id, []);

  for (const px of fgPixels) {
    let bestId = bonePairs[0]?.id || 'chest';
    let bestScore = Infinity;

    for (const bp of bonePairs) {
      const vx = bp.s1.x - bp.s0.x;
      const vy = bp.s1.y - bp.s0.y;
      const lenSq = Math.max(0.5, vx * vx + vy * vy);
      const t = Math.max(0, Math.min(1, ((px.x - bp.s0.x) * vx + (px.y - bp.s0.y) * vy) / lenSq));
      const cx = bp.s0.x + vx * t;
      const cy = bp.s0.y + vy * t;
      const dist = Math.hypot(px.x - cx, px.y - cy);
      // Bias slightly by inverse thickness so skinny limbs don't steal torso pixels
      const normDist = dist / Math.max(1.5, bp.radiusPx * 0.9);
      if (normDist < bestScore) {
        bestScore = normDist;
        bestId = bp.id;
      }
    }

    buckets.get(bestId)?.push(px);
  }

  const out: (string | null)[][] = Array.from({ length: height }, () =>
    Array<string | null>(width).fill(null)
  );
  const depthBuf: number[][] = Array.from({ length: height }, () =>
    Array<number>(width).fill(-Infinity)
  );

  // Paint segments ordered back-to-front by zDepth
  const orderedPairs = options?.depthAware !== false
    ? [...bonePairs].sort((a, b) => a.zDepth - b.zDepth)
    : bonePairs;

  for (const bp of orderedPairs) {
    const pixels = buckets.get(bp.id) || [];
    if (pixels.length === 0) continue;

    const dAngle = bp.dstAngle - bp.srcAngle;
    const cosA = Math.cos(dAngle);
    const sinA = Math.sin(dAngle);

    for (const px of pixels) {
      const rx = px.x - bp.s0.x;
      const ry = px.y - bp.s0.y;
      // Project onto bone axis & perpendicular axis to preserve thickness while supporting escorzo foreshortening
      const srcDirX = Math.cos(bp.srcAngle);
      const srcDirY = Math.sin(bp.srcAngle);
      const axial = rx * srcDirX + ry * srcDirY;
      const perp = -rx * srcDirY + ry * srcDirX;

      const scaledAxial = axial * bp.lenRatio;
      const origX = srcDirX * scaledAxial - srcDirY * perp;
      const origY = srcDirY * scaledAxial + srcDirX * perp;

      const rotX = origX * cosA - origY * sinA;
      const rotY = origX * sinA + origY * cosA;

      const tx = Math.round(bp.d0.x + rotX);
      const ty = Math.round(bp.d0.y + rotY);

      if (tx >= 0 && tx < width && ty >= 0 && ty < height) {
        if (bp.zDepth >= depthBuf[ty][tx]) {
          out[ty][tx] = px.color;
          depthBuf[ty][tx] = bp.zDepth;
        }
      }
    }
  }

  // Subtle 1px gap-closing pass for rotated limbs without blurring colors
  const filled = out.map((r) => [...r]);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      if (out[y][x]) continue;
      const l = out[y][x - 1];
      const r = out[y][x + 1];
      const u = out[y - 1][x];
      const d = out[y + 1][x];
      if (l && r && (u || d)) {
        filled[y][x] = l;
      } else if (u && d && (l || r)) {
        filled[y][x] = u;
      }
    }
  }

  if (options?.cleanOutlines !== false) {
    return validateAndCleanAiPixelGrid(filled, 'sprite', {
      coherenceLevel: 'high',
      repairOutlines: true,
    }).grid;
  }
  return filled;
}

// =========================================================
// STYLE & PROPORTION PRESETS + GLOBAL VOLUME ADAPTATION
// =========================================================
export const DEFAULT_BODY_PROPORTIONS: DummieBodyProportions = {
  presetId: 'adult_human',
  torsoWidth: 1,
  pelvisWidth: 1,
  legLength: 1,
  armLength: 1,
  headScale: 1,
  handScale: 1,
  footScale: 1,
};

export interface DummieProportionPresetMeta {
  id: DummieProportionPresetId;
  label: string;
  category: 'proporcion' | 'estilo';
  proportions: DummieBodyProportions;
  enableTail?: boolean;
  enableEars?: boolean;
  enableHorns?: boolean;
  quadrupedLean?: boolean;
}

export const DUMMIE_PROPORTION_PRESETS: DummieProportionPresetMeta[] = [
  {
    id: 'adult_human',
    label: 'Humano adulto',
    category: 'proporcion',
    proportions: {
      presetId: 'adult_human',
      torsoWidth: 1,
      pelvisWidth: 1,
      legLength: 1,
      armLength: 1,
      headScale: 1,
      handScale: 1,
      footScale: 1,
    },
  },
  {
    id: 'child',
    label: 'Niño',
    category: 'proporcion',
    proportions: {
      presetId: 'child',
      torsoWidth: 0.85,
      pelvisWidth: 0.88,
      legLength: 0.78,
      armLength: 0.8,
      headScale: 1.24,
      handScale: 0.95,
      footScale: 0.95,
    },
  },
  {
    id: 'chibi',
    label: 'Chibi',
    category: 'estilo',
    proportions: {
      presetId: 'chibi',
      torsoWidth: 0.95,
      pelvisWidth: 1.05,
      legLength: 0.62,
      armLength: 0.68,
      headScale: 1.65,
      handScale: 1.25,
      footScale: 1.3,
    },
  },
  {
    id: 'anime',
    label: 'Anime',
    category: 'estilo',
    proportions: {
      presetId: 'anime',
      torsoWidth: 0.9,
      pelvisWidth: 0.86,
      legLength: 1.15,
      armLength: 1.04,
      headScale: 1.06,
      handScale: 0.92,
      footScale: 0.95,
    },
  },
  {
    id: 'neogeo',
    label: 'Neo Geo',
    category: 'estilo',
    proportions: {
      presetId: 'neogeo',
      torsoWidth: 1.22,
      pelvisWidth: 1.02,
      legLength: 1.04,
      armLength: 1.1,
      headScale: 0.95,
      handScale: 1.28,
      footScale: 1.22,
    },
  },
  {
    id: 'cartoon',
    label: 'Cartoon',
    category: 'estilo',
    proportions: {
      presetId: 'cartoon',
      torsoWidth: 1.12,
      pelvisWidth: 1.1,
      legLength: 0.88,
      armLength: 1.15,
      headScale: 1.32,
      handScale: 1.48,
      footScale: 1.42,
    },
  },
  {
    id: 'beast',
    label: 'Bestia',
    category: 'proporcion',
    enableTail: true,
    enableEars: true,
    proportions: {
      presetId: 'beast',
      torsoWidth: 1.42,
      pelvisWidth: 0.95,
      legLength: 0.94,
      armLength: 1.28,
      headScale: 1.08,
      handScale: 1.45,
      footScale: 1.32,
    },
  },
  {
    id: 'creature',
    label: 'Criatura',
    category: 'estilo',
    enableTail: true,
    enableHorns: true,
    proportions: {
      presetId: 'creature',
      torsoWidth: 1.25,
      pelvisWidth: 0.92,
      legLength: 1.08,
      armLength: 1.34,
      headScale: 1.18,
      handScale: 1.38,
      footScale: 1.28,
    },
  },
  {
    id: 'quadruped',
    label: 'Cuadrúpedo',
    category: 'proporcion',
    enableTail: true,
    enableEars: true,
    quadrupedLean: true,
    proportions: {
      presetId: 'quadruped',
      torsoWidth: 1.15,
      pelvisWidth: 1.05,
      legLength: 0.92,
      armLength: 1.06,
      headScale: 1.05,
      handScale: 1.2,
      footScale: 1.2,
    },
  },
  {
    id: 'robot',
    label: 'Robot',
    category: 'proporcion',
    proportions: {
      presetId: 'robot',
      torsoWidth: 1.36,
      pelvisWidth: 1.04,
      legLength: 1.12,
      armLength: 1.18,
      headScale: 0.88,
      handScale: 1.35,
      footScale: 1.36,
    },
  },
  {
    id: 'custom',
    label: 'Personalizado',
    category: 'proporcion',
    proportions: { ...DEFAULT_BODY_PROPORTIONS, presetId: 'custom' },
  },
];

export function applyGlobalVolumeModifiers(
  pose: DummiePose,
  proportions: DummieBodyProportions
): DummiePose {
  const next = cloneDummiePose(pose);
  next.proportions = { ...proportions };

  if (next.bones.chest) next.bones.chest.scaleWidth = proportions.torsoWidth;
  if (next.bones.abdomen) next.bones.abdomen.scaleWidth = Number((0.4 + proportions.torsoWidth * 0.6).toFixed(2));
  if (next.bones.pelvis) next.bones.pelvis.scaleWidth = proportions.pelvisWidth;

  for (const id of ['thigh_l', 'thigh_r', 'calf_l', 'calf_r']) {
    if (next.bones[id]) next.bones[id].scaleLength = proportions.legLength;
  }
  for (const id of ['arm_l', 'arm_r', 'forearm_l', 'forearm_r']) {
    if (next.bones[id]) next.bones[id].scaleLength = proportions.armLength;
  }
  if (next.bones.head) {
    next.bones.head.scaleLength = proportions.headScale;
    next.bones.head.scaleWidth = proportions.headScale;
  }
  for (const id of ['hand_l', 'hand_r']) {
    if (next.bones[id]) {
      next.bones[id].scaleLength = proportions.handScale;
      next.bones[id].scaleWidth = proportions.handScale;
    }
  }
  for (const id of ['foot_l', 'foot_r']) {
    if (next.bones[id]) {
      next.bones[id].scaleLength = proportions.footScale;
      next.bones[id].scaleWidth = proportions.footScale;
    }
  }

  next.updatedAt = Date.now();
  return next;
}

export function applyProportionPresetToPose(
  pose: DummiePose,
  presetId: DummieProportionPresetId
): DummiePose {
  const meta = DUMMIE_PROPORTION_PRESETS.find((p) => p.id === presetId);
  if (!meta) return pose;
  const modified = applyGlobalVolumeModifiers(pose, meta.proportions);
  if (meta.enableTail !== undefined) modified.optionalFeatures.tail = meta.enableTail;
  if (meta.enableEars !== undefined) modified.optionalFeatures.ears = meta.enableEars;
  if (meta.enableHorns !== undefined) modified.optionalFeatures.horns = meta.enableHorns;

  if (meta.quadrupedLean) {
    // Adjust torso & limbs forward into four-legged stance cleanly
    if (modified.bones.abdomen) modified.bones.abdomen.rz = 32;
    if (modified.bones.chest) modified.bones.chest.rz = 40;
    if (modified.bones.neck) modified.bones.neck.rz = -44;
    if (modified.bones.head) modified.bones.head.rz = -28;
    if (modified.bones.arm_l) modified.bones.arm_l.rz = -65;
    if (modified.bones.arm_r) modified.bones.arm_r.rz = -58;
    if (modified.bones.forearm_l) modified.bones.forearm_l.rz = 10;
    if (modified.bones.forearm_r) modified.bones.forearm_r.rz = 8;
  } else if (presetId === 'adult_human') {
    if (modified.bones.abdomen) modified.bones.abdomen.rz = 0;
    if (modified.bones.chest) modified.bones.chest.rz = 0;
  }

  return modified;
}

