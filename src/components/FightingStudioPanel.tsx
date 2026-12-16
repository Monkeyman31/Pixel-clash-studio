import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ShieldAlert,
  Trash2,
  Swords,
  Play,
  Square,
  Zap,
  Plus,
  Copy,
  Edit3,
  ChevronDown,
  ChevronUp,
  Keyboard,
  Film,
  Maximize2,
  X,
  RotateCcw,
  Users,
  Sparkles,
  Check,
  TrendingUp,
} from 'lucide-react';
import {
  ActionTag,
  AnimationClip,
  AssetLibraryItem,
  CameraShakeConfig,
  CombatFxConfig,
  DummyBehaviorState,
  DummyOpponent,
  FightingAnimSlotCategory,
  FightingAnimSlotId,
  FightingControlActionId,
  FightingControlBindings,
  FightingCustomInputBinding,
  FightingGameProfileId,
  FightingJumpDirection,
  FightingMovementConfig,
  FightingMovementPresetId,
  Frame,
  Hitbox,
  HitboxType,
  LayerGroup,
} from '../types';
import { StudioSlider } from './StudioSlider';
import { StudioTopLayerPortal } from './StudioTopLayer';
import {
  DEFAULT_FIGHTING_CONTROLS,
  DEFAULT_FIGHTING_MOVEMENT_CONFIG,
  FIGHTING_ANIM_SLOTS,
  FIGHTING_CONTROL_META,
  FIGHTING_MOVEMENT_PRESETS,
  FighterPreviewSpritePack,
  buildDemoFighterSpritePack,
  buildSpritePackFromLibraryItem,
  buildSpritePackFromProject,
  collectProjectAnimationSources,
  computeJumpAirTimeMs,
  computeJumpLaunchVelocity,
  computeJumpTrajectoryArc,
  formatKeyDisplay,
  getCachedGridCanvas,
  loadFightingAnimOverrides,
  loadFightingControlBindings,
  loadFightingMovementConfig,
  normalizeInputKey,
  resolveAllFightingAnimMappings,
  saveFightingAnimOverrides,
  saveFightingControlBindings,
  saveFightingMovementConfig,
  solveGravityFromHeightAndAirTime,
} from '../utils/fightingStudioEngine';

type FightingStudioTab = 'visor' | 'movimiento' | 'controles' | 'animaciones' | 'hitboxes';
type FighterSourceChoice = 'project' | 'demo_p1' | 'demo_p2' | `lib:${string}`;
type P2BehaviorMode = 'idle' | 'guard' | 'crouch' | 'jump' | 'attack' | 'approach';
type ViewerStageTheme = 'dojo' | 'arena' | 'cyberpunk' | 'grid';

interface FightingStudioPanelProps {
  activeHitboxType: HitboxType;
  onChangeHitboxType: (type: HitboxType) => void;
  onSelectHitboxTool: () => void;
  currentFrame: Frame;
  onDeleteHitbox: (id: string) => void;
  onUpdateHitboxes?: (hitboxes: Hitbox[]) => void;
  onUpdateFrameAdvantage: (onHit: number, onBlock: number) => void;
  dummyOpponent: DummyOpponent;
  onChangeDummy: (next: DummyOpponent) => void;
  combatFx: CombatFxConfig;
  onChangeCombatFx: (next: CombatFxConfig) => void;
  cameraShake?: CameraShakeConfig;
  onChangeCameraShake?: (next: CameraShakeConfig) => void;
  onTriggerCameraShakeTest?: () => void;
  combatTestActive: boolean;
  onToggleCombatTest: () => void;
  canvasWidth: number;
  canvasHeight?: number;
  frames: Frame[];
  currentFrameIndex: number;
  layerGroups?: LayerGroup[];
  clips?: AnimationClip[];
  actionTags?: ActionTag[];
  libraryItems?: AssetLibraryItem[];
  projectName?: string;
  activeFightingProfile?: FightingGameProfileId;
  combatControls?: FightingControlBindings;
  onChangeCombatControls?: (next: FightingControlBindings) => void;
  combatMovement?: FightingMovementConfig;
  onChangeCombatMovement?: (next: FightingMovementConfig) => void;
  onFightingTestInputLockChange?: (locked: boolean) => void;
}

export const HITBOX_TYPE_CONFIG: {
  id: HitboxType;
  label: string;
  short: string;
  color: string;
}[] = [
  { id: 'hurtbox', label: 'Hurtbox (Cuerpo)', short: 'HURT', color: '#10b981' },
  { id: 'hitbox', label: 'Hitbox (Ataque)', short: 'HIT', color: '#ef4444' },
  { id: 'pushbox', label: 'Pushbox (Colisión)', short: 'PUSH', color: '#f59e0b' },
  { id: 'throwbox', label: 'Throwbox (Agarre)', short: 'THROW', color: '#a855f7' },
  { id: 'counterbox', label: 'Counterbox (Parry)', short: 'CNTR', color: '#06b6d4' },
  { id: 'clashbox', label: 'Clashbox (Choque)', short: 'CLASH', color: '#f97316' },
  { id: 'armorbox', label: 'Armorbox (Armadura)', short: 'ARMOR', color: '#e2e8f0' },
];

const DUMMY_STATES: { id: DummyBehaviorState; label: string }[] = [
  { id: 'idle', label: 'Idle (Quieto)' },
  { id: 'walk', label: 'Walk (Camina)' },
  { id: 'jump', label: 'Jump (Salto)' },
  { id: 'block', label: 'Block (Guardia)' },
  { id: 'counter_hit', label: 'Counter Hit' },
  { id: 'guard_cancel', label: 'Guard Cancel' },
];

const CATEGORY_LABELS: Record<'all' | FightingAnimSlotCategory, string> = {
  all: 'Todas (44)',
  base: 'Base (10)',
  attacks: 'Ataques (28)',
  specials: 'Especiales (6)',
};

const SLOT_ACTION_DURATION_MS = (slot: FightingAnimSlotId): number => {
  if (slot === 'hyper_1') return 720;
  if (slot.startsWith('special_') || slot === 'projectile_1') return 480;
  if (slot.startsWith('normal_') || slot.startsWith('ground_') || slot.startsWith('air_') || slot.startsWith('crouch_')) {
    return 320;
  }
  if (slot === 'taking_damage') return 260;
  return 260;
};

interface ActiveProjectile {
  id: number;
  owner: 'p1' | 'p2';
  x: number;
  y: number;
  vx: number;
  color: string;
}

interface HitSpark {
  x: number;
  y: number;
  ttl: number;
  maxTtl: number;
  color: string;
  label: string;
}

interface ArenaSimState {
  p1X: number;
  p1Y: number;
  p1Vx: number;
  p1Vy: number;
  p1Facing: 1 | -1;
  p1Hp: number;
  p1Slot: FightingAnimSlotId;
  p1ActionMs: number;
  p1ActionMaxMs: number;
  p1DashMs: number;
  p1DashDir: 1 | -1;
  p1BackDashMs: number;
  p1AirDashMs: number;
  p1AirDashUsed: boolean;
  p1DoubleJumpUsed: boolean;
  p1ShortHopPending: boolean;
  p1JumpHeldMs: number;
  p1SuperJumpActive: boolean;
  p1FastFalling: boolean;
  p1JumpDir: FightingJumpDirection;
  p1JumpOriginX: number;
  p1TrailPoints: { x: number; y: number }[];
  p1LastCrouchAtMs: number;
  p1LastTapLeftAtMs: number;
  p1LastTapRightAtMs: number;
  p1HitSent: boolean;
  p2X: number;
  p2Y: number;
  p2Vx: number;
  p2Vy: number;
  p2Facing: 1 | -1;
  p2Hp: number;
  p2Slot: FightingAnimSlotId;
  p2ActionMs: number;
  p2ActionMaxMs: number;
  p2AiTimerMs: number;
  comboCount: number;
  roundTimerSec: number;
  hitstopMs: number;
  shakeMs: number;
  hyperFlashMs: number;
  hyperOwnerLabel: string;
  elapsedMs: number;
  projectiles: ActiveProjectile[];
  sparks: HitSpark[];
}

function createInitialArenaState(): ArenaSimState {
  return {
    p1X: -95,
    p1Y: 0,
    p1Vx: 0,
    p1Vy: 0,
    p1Facing: 1,
    p1Hp: 100,
    p1Slot: 'idle',
    p1ActionMs: 0,
    p1ActionMaxMs: 0,
    p1DashMs: 0,
    p1DashDir: 1,
    p1BackDashMs: 0,
    p1AirDashMs: 0,
    p1AirDashUsed: false,
    p1DoubleJumpUsed: false,
    p1ShortHopPending: false,
    p1JumpHeldMs: 0,
    p1SuperJumpActive: false,
    p1FastFalling: false,
    p1JumpDir: 'vertical',
    p1JumpOriginX: -95,
    p1TrailPoints: [],
    p1LastCrouchAtMs: -9999,
    p1LastTapLeftAtMs: -9999,
    p1LastTapRightAtMs: -9999,
    p1HitSent: false,
    p2X: 95,
    p2Y: 0,
    p2Vx: 0,
    p2Vy: 0,
    p2Facing: -1,
    p2Hp: 100,
    p2Slot: 'idle',
    p2ActionMs: 0,
    p2ActionMaxMs: 0,
    p2AiTimerMs: 0,
    comboCount: 0,
    roundTimerSec: 99,
    hitstopMs: 0,
    shakeMs: 0,
    hyperFlashMs: 0,
    hyperOwnerLabel: '',
    elapsedMs: 0,
    projectiles: [],
    sparks: [],
  };
}

export const FightingStudioPanel: React.FC<FightingStudioPanelProps> = ({
  activeHitboxType,
  onChangeHitboxType,
  onSelectHitboxTool,
  currentFrame,
  onDeleteHitbox,
  onUpdateHitboxes,
  onUpdateFrameAdvantage,
  dummyOpponent,
  onChangeDummy,
  combatFx,
  onChangeCombatFx,
  cameraShake,
  onChangeCameraShake,
  onTriggerCameraShakeTest,
  combatTestActive,
  onToggleCombatTest,
  canvasWidth,
  canvasHeight = 64,
  frames,
  currentFrameIndex,
  layerGroups = [],
  clips = [],
  actionTags = [],
  libraryItems = [],
  projectName = 'Luchador Actual',
  activeFightingProfile = 'custom',
  combatControls,
  onChangeCombatControls,
  combatMovement,
  onChangeCombatMovement,
  onFightingTestInputLockChange,
}) => {
  const [activeTab, setActiveTab] = useState<FightingStudioTab>('visor');
  const [expandedHitboxId, setExpandedHitboxId] = useState<string | null>(null);

  // Controls state (synced with parent if controlled, persisted to localStorage)
  const [localControls, setLocalControls] = useState<FightingControlBindings>(() =>
    combatControls || loadFightingControlBindings()
  );
  useEffect(() => {
    if (combatControls) setLocalControls(combatControls);
  }, [combatControls]);

  // Movement & Jump Physics configuration (synced with parent & localStorage)
  const [localMovement, setLocalMovement] = useState<FightingMovementConfig>(() =>
    combatMovement || loadFightingMovementConfig()
  );
  useEffect(() => {
    if (combatMovement) setLocalMovement(combatMovement);
  }, [combatMovement]);

  const commitMovement = useCallback(
    (next: FightingMovementConfig) => {
      setLocalMovement(next);
      saveFightingMovementConfig(next);
      onChangeCombatMovement?.(next);
    },
    [onChangeCombatMovement]
  );

  const [trajectoryPreviewFilter, setTrajectoryPreviewFilter] = useState<'all' | FightingJumpDirection>('all');
  const [trajectoryCompareSpecials, setTrajectoryCompareSpecials] = useState<boolean>(true);

  const [capturingActionId, setCapturingActionId] = useState<string | null>(null);
  const [newCustomLabel, setNewCustomLabel] = useState<string>('Overhead');
  const [newCustomKey, setNewCustomKey] = useState<string>('u');
  const [newCustomSlot, setNewCustomSlot] = useState<FightingAnimSlotId>('normal_6');

  // Animation overrides (slot -> sourceId)
  const [animOverrides, setAnimOverrides] = useState<Partial<Record<FightingAnimSlotId, string>>>(() =>
    loadFightingAnimOverrides()
  );
  const [animCategoryFilter, setAnimCategoryFilter] = useState<'all' | FightingAnimSlotCategory>('all');

  // Visor de Combate (2-Character Playable Arena) state
  const [p1Source, setP1Source] = useState<FighterSourceChoice>('project');
  const [p2Source, setP2Source] = useState<FighterSourceChoice>('demo_p2');
  const [p1Scale, setP1Scale] = useState<number>(1.0);
  const [p2Scale, setP2Scale] = useState<number>(1.0);
  const [p2Behavior, setP2Behavior] = useState<P2BehaviorMode>('idle');
  const [stageTheme, setStageTheme] = useState<ViewerStageTheme>('dojo');
  const [showArenaHud, setShowArenaHud] = useState<boolean>(true);
  const [showArenaFx, setShowArenaFx] = useState<boolean>(true);
  const [showArenaBounds, setShowArenaBounds] = useState<boolean>(false);
  const [keyboardEnabled, setKeyboardEnabled] = useState<boolean>(false);
  const [viewerExpanded, setViewerExpanded] = useState<boolean>(false);
  const [liveReadout, setLiveReadout] = useState<{
    distancePx: number;
    p1StateLabel: string;
    p2StateLabel: string;
    combo: number;
  }>({ distancePx: 190, p1StateLabel: 'Idle', p2StateLabel: 'Idle', combo: 0 });

  const arenaCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const arenaModalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const arenaKeysRef = useRef<Record<string, boolean>>({});
  const arenaSimRef = useRef<ArenaSimState>(createInitialArenaState());
  const nextProjIdRef = useRef<number>(1);
  const normalCycleRef = useRef<number>(0);

  const commitControls = useCallback(
    (next: FightingControlBindings) => {
      setLocalControls(next);
      saveFightingControlBindings(next);
      onChangeCombatControls?.(next);
    },
    [onChangeCombatControls]
  );

  // Collect project animation folders/groups & resolve 44 slots automatically
  const animSources = useMemo(
    () => collectProjectAnimationSources(layerGroups, frames, clips, actionTags),
    [layerGroups, frames, clips, actionTags]
  );

  const animMappings = useMemo(
    () => resolveAllFightingAnimMappings(animSources, animOverrides),
    [animSources, animOverrides]
  );

  const handleSetAnimOverride = (slotId: FightingAnimSlotId, sourceId: string) => {
    const next = { ...animOverrides };
    if (!sourceId) {
      delete next[slotId];
    } else {
      next[slotId] = sourceId;
    }
    setAnimOverrides(next);
    saveFightingAnimOverrides(next);
  };

  // Build FighterSpritePacks for P1 and P2
  const demoP1Pack = useMemo(() => buildDemoFighterSpritePack('p1'), []);
  const demoP2Pack = useMemo(() => buildDemoFighterSpritePack('p2'), []);

  const projectPack = useMemo(
    () =>
      buildSpritePackFromProject(
        projectName || 'Proyecto Actual',
        frames,
        canvasWidth,
        canvasHeight,
        layerGroups,
        animMappings
      ),
    [projectName, frames, canvasWidth, canvasHeight, layerGroups, animMappings]
  );

  const visualLibraryItems = useMemo(
    () =>
      libraryItems.filter((item) => {
        const g = item.pixels?.length ? item.pixels : item.frames?.[0]?.pixels;
        return Boolean(g && g.length > 0);
      }),
    [libraryItems]
  );

  const resolveFighterPack = useCallback(
    (choice: FighterSourceChoice): FighterPreviewSpritePack => {
      if (choice === 'project') return projectPack;
      if (choice === 'demo_p1') return demoP1Pack;
      if (choice === 'demo_p2') return demoP2Pack;
      if (choice.startsWith('lib:')) {
        const id = choice.slice(4);
        const found = visualLibraryItems.find((it) => it.id === id);
        if (found) return buildSpritePackFromLibraryItem(found);
      }
      return demoP2Pack;
    },
    [projectPack, demoP1Pack, demoP2Pack, visualLibraryItems]
  );

  const p1Pack = useMemo(() => resolveFighterPack(p1Source), [resolveFighterPack, p1Source]);
  const p2Pack = useMemo(() => resolveFighterPack(p2Source), [resolveFighterPack, p2Source]);

  const launchP1Jump = useCallback(
    (
      dir: FightingJumpDirection,
      opts?: { shortHop?: boolean; superJump?: boolean; isDoubleJump?: boolean }
    ) => {
      const sim = arenaSimRef.current;
      const m = localMovement;
      const isSuper = Boolean(opts?.superJump && m.enableSuperJump);
      const isShort = Boolean(opts?.shortHop && m.enableShortHop && !isSuper);
      const heightScale = isSuper ? 1.36 : isShort ? 0.54 : opts?.isDoubleJump ? 0.85 : 1.0;
      const speedScale = isSuper ? 1.24 : isShort ? 0.92 : 1.0;

      const peakH = Math.max(16, m.jumpHeight * heightScale);
      const vy0 = computeJumpLaunchVelocity(peakH, m.gravity);
      const vx0 =
        dir === 'forward'
          ? sim.p1Facing * m.forwardJumpSpeed * speedScale
          : dir === 'backward'
          ? -sim.p1Facing * m.backwardJumpSpeed * speedScale
          : 0;

      sim.p1Vy = vy0;
      sim.p1Vx = vx0;
      sim.p1JumpDir = dir;
      sim.p1SuperJumpActive = isSuper;
      sim.p1FastFalling = false;
      sim.p1AirDashMs = 0;
      if (!opts?.isDoubleJump) {
        sim.p1JumpOriginX = sim.p1X;
        sim.p1TrailPoints = [{ x: sim.p1X, y: sim.p1Y }];
        sim.p1DoubleJumpUsed = false;
        sim.p1AirDashUsed = false;
      } else {
        sim.p1DoubleJumpUsed = true;
        if (showArenaFx) {
          sim.sparks.push({
            x: sim.p1X,
            y: sim.p1Y - 6,
            ttl: 220,
            maxTtl: 220,
            color: '#38bdf8',
            label: '2× JUMP',
          });
        }
      }
      if (isSuper && showArenaFx) {
        sim.sparks.push({
          x: sim.p1X,
          y: sim.p1Y - 8,
          ttl: 240,
          maxTtl: 240,
          color: '#f59e0b',
          label: 'SUPER!',
        });
      }
      sim.p1ShortHopPending = Boolean(m.enableShortHop && !isSuper && !isShort && !opts?.isDoubleJump);
      sim.p1JumpHeldMs = 0;
      sim.p1Slot = 'jump';
      sim.p1ActionMs = 0;
      sim.p1ActionMaxMs = 280;
    },
    [localMovement, showArenaFx]
  );

  const launchP1Dash = useCallback(
    (directionSign: 1 | -1, isAirborne: boolean) => {
      const sim = arenaSimRef.current;
      const m = localMovement;
      if (isAirborne) {
        if (!m.enableAirDash || sim.p1AirDashUsed) return;
        sim.p1AirDashUsed = true;
        sim.p1AirDashMs = 175;
        sim.p1DashDir = directionSign;
        sim.p1Vx = directionSign * m.runSpeed * 1.15;
        sim.p1Vy = 0;
        sim.p1Slot = 'run';
        sim.p1ActionMs = 0;
        sim.p1ActionMaxMs = 180;
        if (showArenaFx) {
          sim.sparks.push({
            x: sim.p1X,
            y: sim.p1Y - 26,
            ttl: 200,
            maxTtl: 200,
            color: '#22d3ee',
            label: 'AIR DASH',
          });
        }
        return;
      }
      const isForward = directionSign === sim.p1Facing;
      if (isForward && !m.enableForwardDash) return;
      if (!isForward && !m.enableBackDash) return;
      if (isForward) {
        sim.p1DashMs = 230;
        sim.p1BackDashMs = 0;
        sim.p1DashDir = directionSign;
      } else {
        sim.p1BackDashMs = 210;
        sim.p1DashMs = 0;
        sim.p1DashDir = directionSign;
        sim.p1Vy = -115;
        sim.p1Vx = directionSign * m.backDashSpeed;
      }
      sim.p1Slot = 'run';
      sim.p1ActionMs = 0;
      sim.p1ActionMaxMs = 230;
    },
    [localMovement, showArenaFx]
  );

  const triggerP1SlotAction = useCallback(
    (slotId: FightingAnimSlotId, labelHint?: string) => {
      const sim = arenaSimRef.current;
      if (slotId === 'jump') {
        const keys = arenaKeysRef.current;
        const movingLeft = Boolean(keys[localControls.moveLeft]);
        const movingRight = Boolean(keys[localControls.moveRight]);
        const dir: FightingJumpDirection =
          (sim.p1Facing === 1 && movingRight) || (sim.p1Facing === -1 && movingLeft)
            ? 'forward'
            : (sim.p1Facing === 1 && movingLeft) || (sim.p1Facing === -1 && movingRight)
            ? 'backward'
            : 'vertical';
        const isSuperTrigger =
          localMovement.enableSuperJump &&
          (Boolean(keys[localControls.crouch]) || sim.elapsedMs - sim.p1LastCrouchAtMs < 260);
        if (sim.p1Y >= 0) {
          launchP1Jump(dir, { superJump: isSuperTrigger });
        } else if (localMovement.enableDoubleJump && !sim.p1DoubleJumpUsed) {
          launchP1Jump(dir, { isDoubleJump: true });
        }
        return;
      }
      if (slotId === 'run') {
        const keys = arenaKeysRef.current;
        const movingLeft = Boolean(keys[localControls.moveLeft]);
        const movingRight = Boolean(keys[localControls.moveRight]);
        const dirSign: 1 | -1 = movingLeft && !movingRight ? -1 : movingRight && !movingLeft ? 1 : sim.p1Facing;
        launchP1Dash(dirSign, sim.p1Y < -4);
        return;
      }
      const dur = SLOT_ACTION_DURATION_MS(slotId);
      sim.p1Slot = slotId;
      sim.p1ActionMs = 0;
      sim.p1ActionMaxMs = dur;
      sim.p1HitSent = false;

      if (slotId === 'projectile_1') {
        sim.projectiles.push({
          id: nextProjIdRef.current++,
          owner: 'p1',
          x: sim.p1X + sim.p1Facing * 28,
          y: sim.p1Y - 38,
          vx: sim.p1Facing * 290,
          color: '#38bdf8',
        });
      }
      if (slotId === 'hyper_1') {
        sim.hyperFlashMs = 380;
        sim.hyperOwnerLabel = labelHint || 'HYPER FINISH!';
      }
    },
    [launchP1Dash, launchP1Jump, localControls, localMovement.enableDoubleJump, localMovement.enableSuperJump]
  );

  // Key capture listener inside "Controles" tab
  useEffect(() => {
    if (!capturingActionId) return;
    const onCapture = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const key = normalizeInputKey(e.key);
      if (key === 'escape') {
        setCapturingActionId(null);
        return;
      }
      if (capturingActionId.startsWith('custom:')) {
        const cid = capturingActionId.slice(7);
        commitControls({
          ...localControls,
          customInputs: localControls.customInputs.map((c) => (c.id === cid ? { ...c, key } : c)),
        });
      } else if (capturingActionId === 'new_custom') {
        setNewCustomKey(key);
      } else {
        commitControls({
          ...localControls,
          [capturingActionId as FightingControlActionId]: key,
        });
      }
      setCapturingActionId(null);
    };
    window.addEventListener('keydown', onCapture, true);
    return () => window.removeEventListener('keydown', onCapture, true);
  }, [capturingActionId, localControls, commitControls]);

  // Notify App.tsx when Fighting Test keyboard mode is active so global/tool shortcuts are disabled
  useEffect(() => {
    const isLocked = Boolean(
      !capturingActionId && ((keyboardEnabled && activeTab === 'visor') || viewerExpanded)
    );
    onFightingTestInputLockChange?.(isLocked);
    return () => {
      onFightingTestInputLockChange?.(false);
    };
  }, [activeTab, viewerExpanded, keyboardEnabled, capturingActionId, onFightingTestInputLockChange]);

  // Keyboard listener for Visor de Combate (exclusive test input mode)
  useEffect(() => {
    if ((!viewerExpanded && (activeTab !== 'visor' || !keyboardEnabled)) || capturingActionId) return;

    const boundTestKeys = new Set<string>([
      normalizeInputKey(localControls.moveLeft),
      normalizeInputKey(localControls.moveRight),
      normalizeInputKey(localControls.jump),
      normalizeInputKey(localControls.crouch),
      normalizeInputKey(localControls.guard),
      normalizeInputKey(localControls.lightAttack),
      normalizeInputKey(localControls.mediumAttack),
      normalizeInputKey(localControls.heavyAttack),
      normalizeInputKey(localControls.special),
      normalizeInputKey(localControls.hyper),
      normalizeInputKey(localControls.dash),
      ...localControls.customInputs.map((c) => normalizeInputKey(c.key)),
    ]);

    const onKeyDown = (e: KeyboardEvent) => {
      const targetTag = (e.target as HTMLElement | null)?.tagName;
      if (targetTag && ['INPUT', 'TEXTAREA', 'SELECT'].includes(targetTag)) return;

      const k = normalizeInputKey(e.key);
      if (k === 'escape' && viewerExpanded) {
        e.preventDefault();
        e.stopPropagation();
        setViewerExpanded(false);
        return;
      }

      if (boundTestKeys.has(k) || k.startsWith('arrow') || k === ' ') {
        e.preventDefault();
        e.stopPropagation();
      }

      const sim = arenaSimRef.current;
      const inAir = sim.p1Y < -4;

      // Double-tap Left / Right dash & air-dash detection on fresh press
      if (!e.repeat) {
        if (k === localControls.moveLeft || k === 'arrowleft') {
          if (sim.elapsedMs - sim.p1LastTapLeftAtMs < 240) {
            launchP1Dash(-1, inAir);
          }
          sim.p1LastTapLeftAtMs = sim.elapsedMs;
        } else if (k === localControls.moveRight || k === 'arrowright') {
          if (sim.elapsedMs - sim.p1LastTapRightAtMs < 240) {
            launchP1Dash(1, inAir);
          }
          sim.p1LastTapRightAtMs = sim.elapsedMs;
        }
      }

      if (
        e.repeat &&
        (k === localControls.jump ||
          k === localControls.lightAttack ||
          k === localControls.mediumAttack ||
          k === localControls.heavyAttack ||
          k === localControls.special ||
          k === localControls.hyper ||
          k === localControls.dash)
      ) {
        return;
      }
      arenaKeysRef.current[k] = true;

      const isCrouching = Boolean(arenaKeysRef.current[localControls.crouch]);
      if (k === localControls.crouch) {
        sim.p1LastCrouchAtMs = sim.elapsedMs;
        if (inAir && localMovement.enableFastFall && sim.p1Vy >= -45) {
          sim.p1FastFalling = true;
          sim.p1Vy = Math.max(sim.p1Vy, 155);
        }
      }

      if (k === localControls.jump) {
        triggerP1SlotAction('jump');
      } else if (k === localControls.dash) {
        triggerP1SlotAction('run');
      } else if (k === localControls.lightAttack) {
        if (inAir) {
          triggerP1SlotAction('air_1');
        } else if (isCrouching) {
          triggerP1SlotAction('crouch_hit_1');
        } else {
          const cycle: FightingAnimSlotId[] = ['normal_1', 'normal_2', 'normal_3'];
          const pick = cycle[normalCycleRef.current % cycle.length];
          normalCycleRef.current += 1;
          triggerP1SlotAction(pick);
        }
      } else if (k === localControls.mediumAttack) {
        if (inAir) {
          triggerP1SlotAction('air_3');
        } else if (isCrouching) {
          triggerP1SlotAction('crouch_hit_2');
        } else {
          triggerP1SlotAction('normal_5');
        }
      } else if (k === localControls.heavyAttack) {
        triggerP1SlotAction(inAir ? 'air_5' : 'normal_8');
      } else if (k === localControls.special) {
        triggerP1SlotAction('special_1');
      } else if (k === localControls.hyper) {
        triggerP1SlotAction('hyper_1');
      } else {
        const customMatch = localControls.customInputs.find((c) => normalizeInputKey(c.key) === k);
        if (customMatch) {
          triggerP1SlotAction(customMatch.slotId, customMatch.label);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const k = normalizeInputKey(e.key);
      arenaKeysRef.current[k] = false;
      const sim = arenaSimRef.current;
      if (k === localControls.crouch) {
        sim.p1LastCrouchAtMs = sim.elapsedMs;
      }
      if (
        k === localControls.jump &&
        sim.p1ShortHopPending &&
        sim.p1JumpHeldMs < 120 &&
        sim.p1Vy < 0
      ) {
        const shortVy = computeJumpLaunchVelocity(
          localMovement.jumpHeight * 0.54,
          localMovement.gravity
        );
        sim.p1Vy = Math.max(sim.p1Vy, shortVy);
        sim.p1ShortHopPending = false;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    activeTab,
    viewerExpanded,
    keyboardEnabled,
    capturingActionId,
    localControls,
    localMovement,
    launchP1Dash,
    triggerP1SlotAction,
  ]);

  // Real-time 60fps animation & rendering loop for the 2-Character Combat Viewer
  useEffect(() => {
    if (activeTab !== 'visor') return;

    let rafId = 0;
    let lastTs = performance.now();
    let hudSyncAcc = 0;

    const drawFighter = (
      ctx: CanvasRenderingContext2D,
      pack: FighterPreviewSpritePack,
      slotId: FightingAnimSlotId,
      elapsedMs: number,
      worldX: number,
      worldY: number,
      facing: 1 | -1,
      scale: number,
      centerX: number,
      floorY: number,
      isGuard: boolean,
      isHit: boolean,
      isHyper: boolean
    ) => {
      const slotFrames =
        pack.slotFrameGrids[slotId] && pack.slotFrameGrids[slotId]!.length > 0
          ? pack.slotFrameGrids[slotId]!
          : pack.idleFrames;
      const frame = slotFrames[Math.floor(elapsedMs / 110) % slotFrames.length] || pack.idleFrames[0];
      const fh = Math.max(1, frame.length);
      const fw = Math.max(1, frame[0]?.length || 1);
      const animBounds = pack.animationBounds;
      const curSlotBounds = pack.slotBounds[slotId] || animBounds;

      // Normalize character scale using true multi-frame reference body height (never assuming frame[0] dims)
      const baseTargetH = 88;
      const refBodyH = Math.max(24, animBounds.referenceBodyH || pack.height || fh);
      const normScale = (baseTargetH / refBodyH) * scale;
      const drawW = Math.max(12, Math.round(fw * normScale));
      const drawH = Math.max(16, Math.round(fh * normScale));
      // Align character's real ground baseline flush with floorY even when canvas contains bottom safety margin
      const baselineBottomMarginPx = Math.max(0, fh - 1 - animBounds.baselineY) * normScale;

      const screenX = centerX + worldX;
      const screenY = floorY + worldY;

      // Ground contact shadow scaled from real body width across animation bounds
      const airRatio = Math.max(0.35, 1 - Math.abs(worldY) / 140);
      const bodyDrawW = Math.max(12, Math.round(animBounds.contentW * normScale));
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
      ctx.beginPath();
      ctx.ellipse(screenX, floorY + 2, (bodyDrawW * 0.34) * airRatio, 5 * airRatio, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const offCanvas = getCachedGridCanvas(frame);
      if (offCanvas) {
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.translate(screenX, screenY);
        ctx.scale(facing, 1);

        let offsetY = Math.round(baselineBottomMarginPx);
        let squashX = 1;
        let squashY = 1;
        if ((slotId === 'crouch' || slotId.startsWith('crouch_')) && !pack.slotFrameGrids[slotId]) {
          squashY = 0.78;
          squashX = 1.12;
        } else if (slotId === 'run' && !pack.slotFrameGrids.run) {
          squashX = 1.08;
        } else if (slotId === 'taking_damage' || isHit) {
          offsetY -= 2;
          ctx.filter = 'brightness(1.45)';
        }
        if (isHyper) {
          ctx.shadowColor = '#f59e0b';
          ctx.shadowBlur = 12;
        }

        const dstX = -Math.round((drawW * squashX) / 2);
        const dstY = -Math.round(drawH * squashY) + offsetY;
        const dstW = Math.round(drawW * squashX);
        const dstH = Math.round(drawH * squashY);

        ctx.drawImage(offCanvas, dstX, dstY, dstW, dstH);

        // Optional real multi-frame Animation Bounding Box & Active Slot Bounds visualization
        if (showArenaBounds) {
          ctx.save();
          ctx.filter = 'none';
          ctx.shadowBlur = 0;
          const sxFactor = dstW / fw;
          const syFactor = dstH / fh;

          // 1. Full Animation Bounding Box across all frames (Emerald Dashed)
          ctx.setLineDash([4, 3]);
          ctx.strokeStyle = 'rgba(16, 185, 129, 0.92)';
          ctx.lineWidth = 1.25;
          ctx.strokeRect(
            dstX + animBounds.minX * sxFactor,
            dstY + animBounds.minY * syFactor,
            animBounds.contentW * sxFactor,
            animBounds.contentH * syFactor
          );

          // 2. Current Animation Slot Bounding Box (Amber Solid)
          ctx.setLineDash([]);
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.95)';
          ctx.lineWidth = 1.25;
          ctx.strokeRect(
            dstX + curSlotBounds.minX * sxFactor,
            dstY + curSlotBounds.minY * syFactor,
            curSlotBounds.contentW * sxFactor,
            curSlotBounds.contentH * syFactor
          );
          ctx.restore();
        }

        // Guard shield visual
        if (isGuard) {
          ctx.strokeStyle = '#38bdf8';
          ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(drawW * 0.22, -drawH * 0.5, drawH * 0.42, -Math.PI * 0.45, Math.PI * 0.45);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }
    };

    const renderArenaCanvas = (canvas: HTMLCanvasElement | null, sim: ArenaSimState) => {
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const W = canvas.width;
      const H = canvas.height;
      const floorY = Math.round(H * 0.8);
      const centerX = Math.round(W * 0.5);

      ctx.save();
      if (sim.shakeMs > 0) {
        const amp = Math.min(6, (sim.shakeMs / 160) * 5);
        ctx.translate((Math.random() - 0.5) * amp * 2, (Math.random() - 0.5) * amp * 2);
      }

      // 1. Stage backdrop
      if (stageTheme === 'dojo') {
        const g = ctx.createLinearGradient(0, 0, 0, floorY);
        g.addColorStop(0, '#1e1b2e');
        g.addColorStop(1, '#31253a');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, floorY);
        ctx.fillStyle = '#4a3525';
        ctx.fillRect(0, floorY, W, H - floorY);
        ctx.strokeStyle = '#7c583c';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, floorY);
        ctx.lineTo(W, floorY);
        ctx.stroke();
      } else if (stageTheme === 'cyberpunk') {
        const g = ctx.createLinearGradient(0, 0, 0, floorY);
        g.addColorStop(0, '#090d1f');
        g.addColorStop(1, '#1b113a');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, floorY);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, floorY, W, H - floorY);
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, floorY);
        ctx.lineTo(W, floorY);
        ctx.stroke();
      } else if (stageTheme === 'arena') {
        const g = ctx.createLinearGradient(0, 0, 0, floorY);
        g.addColorStop(0, '#0f172a');
        g.addColorStop(1, '#1e293b');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, floorY);
        ctx.fillStyle = '#141923';
        ctx.fillRect(0, floorY, W, H - floorY);
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, floorY);
        ctx.lineTo(W, floorY);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#0b101b';
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = 'rgba(148,163,184,0.12)';
        ctx.lineWidth = 1;
        for (let gx = 0; gx < W; gx += 24) {
          ctx.beginPath();
          ctx.moveTo(gx, 0);
          ctx.lineTo(gx, H);
          ctx.stroke();
        }
        for (let gy = 0; gy < H; gy += 24) {
          ctx.beginPath();
          ctx.moveTo(0, gy);
          ctx.lineTo(W, gy);
          ctx.stroke();
        }
        ctx.strokeStyle = '#64748b';
        ctx.beginPath();
        ctx.moveTo(0, floorY);
        ctx.lineTo(W, floorY);
        ctx.stroke();
      }

      // Hyper dramatic darken flash
      if (showArenaFx && sim.hyperFlashMs > 0) {
        ctx.fillStyle = `rgba(9, 9, 16, ${Math.min(0.65, (sim.hyperFlashMs / 380) * 0.65)})`;
        ctx.fillRect(0, 0, W, H);
      }

      // Distance measure line between P1 and P2 feet
      const p1ScreenX = centerX + sim.p1X;
      const p2ScreenX = centerX + sim.p2X;
      const distPx = Math.abs(Math.round(sim.p2X - sim.p1X));
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.25)';
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(p1ScreenX, floorY + 12);
      ctx.lineTo(p2ScreenX, floorY + 12);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${distPx} px`, (p1ScreenX + p2ScreenX) / 2, floorY + 23);

      // Jump Trajectory Preview Overlay (Inicio -> Punto más alto -> Caída -> Aterrizaje)
      if (localMovement.showTrajectoryPreview) {
        const keys = arenaKeysRef.current;
        const movingLeft = Boolean(keys[localControls.moveLeft]);
        const movingRight = Boolean(keys[localControls.moveRight]);
        const heldDir: FightingJumpDirection =
          (sim.p1Facing === 1 && movingRight) || (sim.p1Facing === -1 && movingLeft)
            ? 'forward'
            : (sim.p1Facing === 1 && movingLeft) || (sim.p1Facing === -1 && movingRight)
            ? 'backward'
            : 'vertical';
        const activeDir = sim.p1Y < -2 ? sim.p1JumpDir : heldDir;
        const originWorldX = sim.p1Y < -2 ? sim.p1JumpOriginX : sim.p1X;

        const arc = computeJumpTrajectoryArc(localMovement, activeDir, sim.p1Facing, {
          originX: originWorldX,
          originY: 0,
          superJump: sim.p1Y < -2 ? sim.p1SuperJumpActive : false,
        });

        // Faint background arcs for other jump directions when grounded
        if (sim.p1Y >= -2) {
          (['forward', 'vertical', 'backward'] as FightingJumpDirection[]).forEach((dir) => {
            if (dir === activeDir) return;
            const ghostArc = computeJumpTrajectoryArc(localMovement, dir, sim.p1Facing, {
              originX: originWorldX,
              originY: 0,
              steps: 18,
            });
            ctx.save();
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
            ctx.lineWidth = 1;
            ctx.setLineDash([3, 3]);
            ctx.beginPath();
            ghostArc.points.forEach((pt, idx) => {
              const sx = centerX + pt.x;
              const sy = floorY + pt.y;
              if (idx === 0) ctx.moveTo(sx, sy);
              else ctx.lineTo(sx, sy);
            });
            ctx.stroke();
            ctx.restore();
          });
        }

        // Primary highlighted trajectory curve
        ctx.save();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.75;
        ctx.setLineDash([5, 3]);
        ctx.beginPath();
        arc.points.forEach((pt, idx) => {
          const sx = centerX + pt.x;
          const sy = floorY + pt.y;
          if (idx === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        });
        ctx.stroke();
        ctx.setLineDash([]);

        // Live airborne trail dots
        if (sim.p1TrailPoints.length > 1) {
          ctx.fillStyle = 'rgba(251, 191, 36, 0.72)';
          sim.p1TrailPoints.forEach((tp) => {
            ctx.fillRect(centerX + tp.x - 1.5, floorY + tp.y - 1.5, 3, 3);
          });
        }

        // 1. Inicio
        const startSx = centerX + arc.start.x;
        const startSy = floorY + arc.start.y;
        ctx.fillStyle = '#34d399';
        ctx.beginPath();
        ctx.arc(startSx, startSy, 3.2, 0, Math.PI * 2);
        ctx.fill();

        // 2. Punto más alto (Apex)
        const apexSx = centerX + arc.apex.x;
        const apexSy = floorY + arc.apex.y;
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.moveTo(apexSx, apexSy - 4.5);
        ctx.lineTo(apexSx + 4.5, apexSy);
        ctx.lineTo(apexSx, apexSy + 4.5);
        ctx.lineTo(apexSx - 4.5, apexSy);
        ctx.closePath();
        ctx.fill();
        ctx.font = 'bold 8.5px monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fde68a';
        ctx.fillText(`Máx ${arc.peakHeightPx}px`, apexSx, Math.max(12, apexSy - 8));

        // 3. Caída (Descent indicator)
        const fallSx = centerX + arc.descentSample.x;
        const fallSy = floorY + arc.descentSample.y;
        ctx.fillStyle = '#7dd3fc';
        ctx.beginPath();
        ctx.moveTo(fallSx - 3, fallSy - 3);
        ctx.lineTo(fallSx + 3, fallSy - 3);
        ctx.lineTo(fallSx, fallSy + 3.5);
        ctx.closePath();
        ctx.fill();

        // 4. Aterrizaje (Landing)
        const landSx = centerX + arc.landing.x;
        const landSy = floorY + arc.landing.y;
        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(landSx - 4, landSy - 4);
        ctx.lineTo(landSx + 4, landSy + 4);
        ctx.moveTo(landSx + 4, landSy - 4);
        ctx.lineTo(landSx - 4, landSy + 4);
        ctx.stroke();
        ctx.restore();
      }

      // Draw P2 then P1
      drawFighter(
        ctx,
        p2Pack,
        sim.p2Slot,
        sim.elapsedMs,
        sim.p2X,
        sim.p2Y,
        sim.p2Facing,
        p2Scale,
        centerX,
        floorY,
        sim.p2Slot === 'guard',
        sim.p2Slot === 'taking_damage',
        sim.p2Slot === 'hyper_1'
      );

      drawFighter(
        ctx,
        p1Pack,
        sim.p1Slot,
        sim.elapsedMs,
        sim.p1X,
        sim.p1Y,
        sim.p1Facing,
        p1Scale,
        centerX,
        floorY,
        sim.p1Slot === 'guard',
        sim.p1Slot === 'taking_damage',
        sim.p1Slot === 'hyper_1'
      );

      // Projectiles
      if (showArenaFx) {
        for (const pr of sim.projectiles) {
          const px = centerX + pr.x;
          const py = floorY + pr.y;
          ctx.fillStyle = pr.color;
          ctx.beginPath();
          ctx.arc(px, py, 9, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(px, py, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }

        // Hit Sparks
        for (const sp of sim.sparks) {
          const sx = centerX + sp.x;
          const sy = floorY + sp.y;
          const t = sp.ttl / sp.maxTtl;
          ctx.save();
          ctx.globalAlpha = Math.max(0, t);
          ctx.strokeStyle = sp.color;
          ctx.lineWidth = 2;
          const r = (1 - t) * 20 + 6;
          for (let a = 0; a < 6; a++) {
            const ang = (Math.PI * 2 * a) / 6;
            ctx.beginPath();
            ctx.moveTo(sx + Math.cos(ang) * 4, sy + Math.sin(ang) * 4);
            ctx.lineTo(sx + Math.cos(ang) * r, sy + Math.sin(ang) * r);
            ctx.stroke();
          }
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 10px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(sp.label, sx, sy - 14);
          ctx.restore();
        }
      }

      // Arcade HUD Overlay
      if (showArenaHud) {
        const barW = Math.round(W * 0.37);
        const barH = 10;
        const topY = 12;

        // P1 HP
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(10, topY, barW, barH);
        const p1Fill = Math.round((sim.p1Hp / 100) * (barW - 2));
        ctx.fillStyle = sim.p1Hp > 25 ? '#eab308' : '#ef4444';
        ctx.fillRect(11 + (barW - 2 - p1Fill), topY + 1, p1Fill, barH - 2);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1;
        ctx.strokeRect(10, topY, barW, barH);

        // P2 HP
        const p2Left = W - 10 - barW;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(p2Left, topY, barW, barH);
        const p2Fill = Math.round((sim.p2Hp / 100) * (barW - 2));
        ctx.fillStyle = sim.p2Hp > 25 ? '#eab308' : '#ef4444';
        ctx.fillRect(p2Left + 1, topY + 1, p2Fill, barH - 2);
        ctx.strokeStyle = '#94a3b8';
        ctx.strokeRect(p2Left, topY, barW, barH);

        // Timer
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 13px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(String(Math.max(0, Math.ceil(sim.roundTimerSec))).padStart(2, '0'), W / 2, topY + 10);

        // Names
        ctx.font = 'bold 9px sans-serif';
        ctx.textAlign = 'left';
        ctx.fillStyle = '#e2e8f0';
        ctx.fillText(`P1 · ${p1Pack.name.slice(0, 18)}`, 10, topY + 22);
        ctx.textAlign = 'right';
        ctx.fillText(`${p2Pack.name.slice(0, 18)} · P2`, W - 10, topY + 22);

        if (sim.comboCount > 1) {
          ctx.textAlign = 'left';
          ctx.fillStyle = '#fbbf24';
          ctx.font = 'bold 11px monospace';
          ctx.fillText(`${sim.comboCount} HITS!`, 12, topY + 38);
        }
      }

      ctx.restore();
    };

    const stepLoop = (now: number) => {
      const dtMs = Math.min(50, now - lastTs);
      lastTs = now;
      const sim = arenaSimRef.current;

      if (sim.shakeMs > 0) sim.shakeMs = Math.max(0, sim.shakeMs - dtMs);
      if (sim.hyperFlashMs > 0) sim.hyperFlashMs = Math.max(0, sim.hyperFlashMs - dtMs);

      if (sim.hitstopMs > 0) {
        sim.hitstopMs = Math.max(0, sim.hitstopMs - dtMs);
      } else {
        const dt = dtMs / 1000;
        sim.elapsedMs += dtMs;
        sim.roundTimerSec = sim.roundTimerSec <= 0.1 ? 99 : sim.roundTimerSec - dt * 0.25;

        const keys = arenaKeysRef.current;
        const movingLeft = Boolean(keys[localControls.moveLeft] || keys['arrowleft']);
        const movingRight = Boolean(keys[localControls.moveRight] || keys['arrowright']);
        const jumpHeld = Boolean(keys[localControls.jump]);
        const crouching = Boolean(keys[localControls.crouch]) && sim.p1Y >= 0;
        const guarding = Boolean(keys[localControls.guard]) && sim.p1Y >= 0;

        // Facing updates automatically on ground
        if (sim.p1Y >= 0 && Math.abs(sim.p2X - sim.p1X) > 4) {
          sim.p1Facing = sim.p2X >= sim.p1X ? 1 : -1;
          sim.p2Facing = -sim.p1Facing as 1 | -1;
        }

        // P1 action timer
        if (sim.p1ActionMs < sim.p1ActionMaxMs) {
          sim.p1ActionMs += dtMs;
        } else if (sim.p1ActionMaxMs > 0) {
          sim.p1ActionMs = 0;
          sim.p1ActionMaxMs = 0;
        }

        // Track jump hold duration for Short Hop cutoff
        if (sim.p1Y < 0 && jumpHeld) {
          sim.p1JumpHeldMs += dtMs;
          if (sim.p1JumpHeldMs >= 120) {
            sim.p1ShortHopPending = false;
          }
        }

        // P1 horizontal & directional aerial physics
        if (sim.p1AirDashMs > 0) {
          sim.p1AirDashMs = Math.max(0, sim.p1AirDashMs - dtMs);
          sim.p1X += sim.p1Vx * dt;
        } else if (sim.p1BackDashMs > 0) {
          sim.p1BackDashMs = Math.max(0, sim.p1BackDashMs - dtMs);
          sim.p1X += sim.p1Vx * dt;
        } else if (sim.p1DashMs > 0) {
          sim.p1DashMs = Math.max(0, sim.p1DashMs - dtMs);
          sim.p1X += sim.p1DashDir * localMovement.runSpeed * dt;
        } else if (sim.p1Y < 0) {
          // Maintain jump trajectory horizontal velocity + optional mid-air steering
          const steerInput = (movingRight ? 1 : 0) - (movingLeft ? 1 : 0);
          if (steerInput !== 0 && localMovement.airSpeed > 0) {
            const targetDrift = steerInput * Math.max(localMovement.airSpeed, Math.abs(sim.p1Vx));
            sim.p1Vx += (targetDrift - sim.p1Vx) * Math.min(1, dt * 4.5);
          }
          sim.p1X += sim.p1Vx * dt;
        } else if (sim.p1ActionMaxMs === 0 && !crouching && !guarding) {
          if (movingLeft) sim.p1X -= localMovement.walkSpeed * dt;
          if (movingRight) sim.p1X += localMovement.walkSpeed * dt;
        }

        // Vertical jump & gravity integration
        if (sim.p1AirDashMs === 0 && (sim.p1Y < 0 || sim.p1Vy !== 0)) {
          const gravMul = sim.p1FastFalling ? 2.25 : 1.0;
          sim.p1Y += sim.p1Vy * dt;
          sim.p1Vy += localMovement.gravity * gravMul * dt;

          // Record live trajectory breadcrumbs while airborne
          const lastPt = sim.p1TrailPoints[sim.p1TrailPoints.length - 1];
          if (!lastPt || Math.hypot(sim.p1X - lastPt.x, sim.p1Y - lastPt.y) >= 8) {
            sim.p1TrailPoints.push({ x: sim.p1X, y: sim.p1Y });
            if (sim.p1TrailPoints.length > 42) sim.p1TrailPoints.shift();
          }

          if (sim.p1Y >= 0) {
            sim.p1Y = 0;
            sim.p1Vy = 0;
            sim.p1Vx = 0;
            sim.p1DoubleJumpUsed = false;
            sim.p1AirDashUsed = false;
            sim.p1ShortHopPending = false;
            sim.p1SuperJumpActive = false;
            sim.p1FastFalling = false;
          }
        }
        sim.p1X = Math.max(-155, Math.min(155, sim.p1X));

        if (sim.p1ActionMaxMs === 0) {
          if (sim.p1Y < -4) sim.p1Slot = 'jump';
          else if (guarding) sim.p1Slot = 'guard';
          else if (crouching) sim.p1Slot = 'crouch';
          else if (movingLeft || movingRight) sim.p1Slot = 'walk';
          else sim.p1Slot = 'idle';
        }

        // P2 behavior
        sim.p2AiTimerMs += dtMs;
        if (sim.p2ActionMs < sim.p2ActionMaxMs) {
          sim.p2ActionMs += dtMs;
        } else if (sim.p2ActionMaxMs > 0) {
          sim.p2ActionMs = 0;
          sim.p2ActionMaxMs = 0;
        }

        if (p2Behavior === 'jump') {
          if (sim.p2Y >= 0 && sim.p2AiTimerMs > 950) {
            sim.p2Vy = -370;
            sim.p2AiTimerMs = 0;
          }
        } else if (p2Behavior === 'attack') {
          if (sim.p2ActionMaxMs === 0 && sim.p2AiTimerMs > 1250) {
            sim.p2Slot = 'normal_1';
            sim.p2ActionMs = 0;
            sim.p2ActionMaxMs = 340;
            sim.p2AiTimerMs = 0;
          }
        } else if (p2Behavior === 'approach') {
          const dist = sim.p2X - sim.p1X;
          if (Math.abs(dist) > 56) {
            sim.p2X += (dist > 0 ? -1 : 1) * 72 * dt;
            if (sim.p2ActionMaxMs === 0) sim.p2Slot = 'walk';
          } else if (sim.p2ActionMaxMs === 0) {
            sim.p2Slot = 'idle';
          }
        }

        if (sim.p2Y < 0 || sim.p2Vy !== 0) {
          sim.p2Y += sim.p2Vy * dt;
          sim.p2Vy += 1120 * dt;
          if (sim.p2Y >= 0) {
            sim.p2Y = 0;
            sim.p2Vy = 0;
          }
        }
        sim.p2X = Math.max(-155, Math.min(155, sim.p2X));

        if (sim.p2ActionMaxMs === 0 && p2Behavior !== 'approach') {
          if (sim.p2Y < -4) sim.p2Slot = 'jump';
          else if (p2Behavior === 'guard') sim.p2Slot = 'guard';
          else if (p2Behavior === 'crouch') sim.p2Slot = 'crouch';
          else sim.p2Slot = 'idle';
        }

        // Pushbox separation derived from real multi-frame animation bounds
        const p1BodyHalf = Math.max(12, Math.min(24, (p1Pack.animationBounds.contentW / Math.max(24, p1Pack.animationBounds.referenceBodyH)) * 22 * p1Scale));
        const p2BodyHalf = Math.max(12, Math.min(24, (p2Pack.animationBounds.contentW / Math.max(24, p2Pack.animationBounds.referenceBodyH)) * 22 * p2Scale));
        const minSep = Math.max(26, Math.round((p1BodyHalf + p2BodyHalf) * 0.75));
        const dx = sim.p2X - sim.p1X;
        if (Math.abs(dx) < minSep && Math.abs(sim.p1Y - sim.p2Y) < 40) {
          const push = (minSep - Math.abs(dx)) * 0.5;
          if (dx >= 0) {
            sim.p1X = Math.max(-155, sim.p1X - push);
            sim.p2X = Math.min(155, sim.p2X + push);
          } else {
            sim.p1X = Math.min(155, sim.p1X + push);
            sim.p2X = Math.max(-155, sim.p2X - push);
          }
        }

        // Visual melee hit check for P1 attacks
        const isMelee =
          sim.p1Slot.startsWith('normal_') ||
          sim.p1Slot.startsWith('ground_') ||
          sim.p1Slot.startsWith('air_') ||
          sim.p1Slot.startsWith('crouch_') ||
          sim.p1Slot.startsWith('special_') ||
          sim.p1Slot === 'hyper_1';

        if (isMelee && !sim.p1HitSent && sim.p1ActionMs >= sim.p1ActionMaxMs * 0.25) {
          const reach =
            sim.p1Slot === 'hyper_1' ? 115 : sim.p1Slot.startsWith('special_') ? 92 : 68 * p1Scale;
          const dist = Math.abs(sim.p2X - sim.p1X);
          const facingToward = (sim.p2X - sim.p1X) * sim.p1Facing >= -10;
          if (dist <= reach && facingToward && Math.abs(sim.p1Y - sim.p2Y) < 65) {
            sim.p1HitSent = true;
            const blocked = p2Behavior === 'guard';
            const dmg = blocked ? 2 : sim.p1Slot === 'hyper_1' ? 18 : sim.p1Slot.startsWith('special_') ? 11 : 7;
            sim.p2Hp = sim.p2Hp - dmg <= 0 ? 100 : sim.p2Hp - dmg;
            sim.comboCount = blocked ? 0 : sim.comboCount + 1;
            if (!blocked) {
              sim.p2Slot = 'taking_damage';
              sim.p2ActionMs = 0;
              sim.p2ActionMaxMs = 220;
            }
            if (showArenaFx) {
              sim.sparks.push({
                x: (sim.p1X + sim.p2X) * 0.5,
                y: sim.p2Y - 42,
                ttl: 240,
                maxTtl: 240,
                color: blocked ? '#38bdf8' : '#fbbf24',
                label: blocked ? 'GUARD' : sim.p1Slot === 'hyper_1' ? 'HYPER!' : 'HIT!',
              });
              if (combatFx.hitstop) sim.hitstopMs = 55;
              if (combatFx.screenShake) sim.shakeMs = 150;
            }
          }
        }

        // Projectiles advance & hit
        sim.projectiles = sim.projectiles.filter((pr) => {
          pr.x += pr.vx * dt;
          if (Math.abs(pr.x) > 190) return false;
          if (pr.owner === 'p1' && Math.abs(pr.x - sim.p2X) < 18 && Math.abs(sim.p2Y) < 55) {
            const blocked = p2Behavior === 'guard';
            sim.p2Hp = sim.p2Hp - (blocked ? 2 : 9) <= 0 ? 100 : sim.p2Hp - (blocked ? 2 : 9);
            sim.comboCount = blocked ? 0 : sim.comboCount + 1;
            if (!blocked) {
              sim.p2Slot = 'taking_damage';
              sim.p2ActionMs = 0;
              sim.p2ActionMaxMs = 200;
            }
            if (showArenaFx) {
              sim.sparks.push({
                x: sim.p2X,
                y: sim.p2Y - 40,
                ttl: 240,
                maxTtl: 240,
                color: blocked ? '#38bdf8' : '#38bdf8',
                label: blocked ? 'GUARD' : 'BLAST!',
              });
            }
            return false;
          }
          return true;
        });

        // Sparks fade
        sim.sparks = sim.sparks
          .map((sp) => ({ ...sp, ttl: sp.ttl - dtMs }))
          .filter((sp) => sp.ttl > 0);
      }

      renderArenaCanvas(arenaCanvasRef.current, sim);
      if (viewerExpanded) {
        renderArenaCanvas(arenaModalCanvasRef.current, sim);
      }

      hudSyncAcc += dtMs;
      if (hudSyncAcc >= 90) {
        hudSyncAcc = 0;
        const p1Meta = FIGHTING_ANIM_SLOTS.find((s) => s.id === sim.p1Slot);
        const p2Meta = FIGHTING_ANIM_SLOTS.find((s) => s.id === sim.p2Slot);
        setLiveReadout({
          distancePx: Math.abs(Math.round(sim.p2X - sim.p1X)),
          p1StateLabel: p1Meta?.label || sim.p1Slot,
          p2StateLabel: p2Meta?.label || sim.p2Slot,
          combo: sim.comboCount,
        });
      }

      rafId = window.requestAnimationFrame(stepLoop);
    };

    rafId = window.requestAnimationFrame(stepLoop);
    return () => window.cancelAnimationFrame(rafId);
  }, [
    activeTab,
    viewerExpanded,
    localControls,
    localMovement,
    p1Pack,
    p2Pack,
    p1Scale,
    p2Scale,
    p2Behavior,
    stageTheme,
    showArenaHud,
    showArenaFx,
    showArenaBounds,
    combatFx.hitstop,
    combatFx.screenShake,
  ]);

  const hitboxes = currentFrame.hitboxes || [];
  const onHitAdv = currentFrame.onHitAdvantage ?? 0;
  const onBlockAdv = currentFrame.onBlockAdvantage ?? 0;
  const currentDummyState: DummyBehaviorState = dummyOpponent.state || 'idle';

  const handleAddFreeHitbox = () => {
    if (!onUpdateHitboxes) return;
    const defaultW = Math.max(4, Math.min(20, Math.round(canvasWidth * 0.25)));
    const defaultH = Math.max(4, Math.min(24, Math.round(canvasHeight * 0.3)));
    const newHb: Hitbox = {
      id: `hb-${Date.now()}-${Math.round(Math.random() * 999)}`,
      type: activeHitboxType,
      x: Math.max(0, Math.round(canvasWidth / 2 - defaultW / 2)),
      y: Math.max(0, Math.round(canvasHeight / 2 - defaultH / 2)),
      w: defaultW,
      h: defaultH,
      name: `${activeHitboxType.toUpperCase()} #${hitboxes.length + 1}`,
    };
    onUpdateHitboxes([...hitboxes, newHb]);
    setExpandedHitboxId(newHb.id);
  };

  const handlePatchHitbox = (id: string, patch: Partial<Hitbox>) => {
    if (!onUpdateHitboxes) return;
    onUpdateHitboxes(hitboxes.map((h) => (h.id === id ? { ...h, ...patch } : h)));
  };

  const handleDuplicateHitbox = (hb: Hitbox) => {
    if (!onUpdateHitboxes) return;
    const copy: Hitbox = {
      ...hb,
      id: `hb-${Date.now()}-${Math.round(Math.random() * 999)}`,
      x: Math.min(canvasWidth - 2, hb.x + 2),
      y: Math.min(canvasHeight - 2, hb.y + 2),
      name: `${hb.name || hb.type.toUpperCase()} Copia`,
    };
    onUpdateHitboxes([...hitboxes, copy]);
    setExpandedHitboxId(copy.id);
  };

  const assignedCount = animMappings.filter((m) => m.assignedType !== 'unassigned').length;

  const filteredAnimMappings = useMemo(
    () =>
      animCategoryFilter === 'all'
        ? animMappings
        : animMappings.filter((m) => m.category === animCategoryFilter),
    [animMappings, animCategoryFilter]
  );

  const handleAddCustomInput = () => {
    const cleanLabel = newCustomLabel.trim() || 'Input Extra';
    const nextItem: FightingCustomInputBinding = {
      id: `custom-${Date.now().toString(36)}`,
      label: cleanLabel,
      key: normalizeInputKey(newCustomKey || 'u'),
      slotId: newCustomSlot,
    };
    commitControls({
      ...localControls,
      customInputs: [...localControls.customInputs, nextItem],
    });
    setNewCustomLabel('Movimiento');
  };

  const renderArenaInteractivePad = (compact: boolean) => (
    <div className="flex flex-col gap-1.5">
      <div className={`grid ${compact ? 'grid-cols-4' : 'grid-cols-6'} gap-1`}>
        {[
          { label: '← Caminar', onPress: () => { arenaSimRef.current.p1X = Math.max(-155, arenaSimRef.current.p1X - 18); } },
          { label: '→ Caminar', onPress: () => { arenaSimRef.current.p1X = Math.min(155, arenaSimRef.current.p1X + 18); } },
          { label: '↖ Atrás', onPress: () => { if (arenaSimRef.current.p1Y >= 0) launchP1Jump('backward'); else if (localMovement.enableDoubleJump && !arenaSimRef.current.p1DoubleJumpUsed) launchP1Jump('backward', { isDoubleJump: true }); } },
          { label: '↑ Salto', onPress: () => { if (arenaSimRef.current.p1Y >= 0) launchP1Jump('vertical'); else if (localMovement.enableDoubleJump && !arenaSimRef.current.p1DoubleJumpUsed) launchP1Jump('vertical', { isDoubleJump: true }); } },
          { label: '↗ Adelante', onPress: () => { if (arenaSimRef.current.p1Y >= 0) launchP1Jump('forward'); else if (localMovement.enableDoubleJump && !arenaSimRef.current.p1DoubleJumpUsed) launchP1Jump('forward', { isDoubleJump: true }); } },
          ...(localMovement.enableShortHop
            ? [{ label: 'Salto Corto', onPress: () => { if (arenaSimRef.current.p1Y >= 0) launchP1Jump('forward', { shortHop: true }); } }]
            : []),
          ...(localMovement.enableSuperJump
            ? [{ label: 'Super Jump', onPress: () => { if (arenaSimRef.current.p1Y >= 0) launchP1Jump('forward', { superJump: true }); } }]
            : []),
          ...(localMovement.enableBackDash
            ? [{ label: 'Dash ←', onPress: () => launchP1Dash(-arenaSimRef.current.p1Facing as 1 | -1, arenaSimRef.current.p1Y < -4) }]
            : []),
          ...(localMovement.enableForwardDash
            ? [{ label: 'Dash →', onPress: () => launchP1Dash(arenaSimRef.current.p1Facing, arenaSimRef.current.p1Y < -4) }]
            : []),
          { label: 'Ligero', onPress: () => triggerP1SlotAction('normal_1') },
          { label: 'Medio', onPress: () => triggerP1SlotAction('normal_5') },
          { label: 'Fuerte', onPress: () => triggerP1SlotAction('normal_8') },
          { label: 'Especial', onPress: () => triggerP1SlotAction('special_1') },
          { label: 'Hyper', onPress: () => triggerP1SlotAction('hyper_1') },
          { label: 'Reset', onPress: () => { arenaSimRef.current = createInitialArenaState(); } },
        ].map((btn) => (
          <button
            key={btn.label}
            type="button"
            onClick={btn.onPress}
            className="py-1 px-1.5 rounded border text-[9.5px] font-semibold transition-colors hover:brightness-110 whitespace-nowrap truncate"
            style={{
              backgroundColor: 'var(--studio-bg-elevated)',
              borderColor: 'var(--studio-border)',
              color: 'var(--studio-text)',
            }}
          >
            {btn.label}
          </button>
        ))}
      </div>

      {localControls.customInputs.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {localControls.customInputs.map((ci) => (
            <button
              key={ci.id}
              type="button"
              onClick={() => triggerP1SlotAction(ci.slotId, ci.label)}
              className="py-0.5 px-2 rounded border text-[9px] font-mono"
              style={{
                backgroundColor: 'rgba(99, 102, 241, 0.14)',
                borderColor: 'var(--studio-accent)',
                color: 'var(--studio-text)',
              }}
            >
              [{formatKeyDisplay(ci.key)}] {ci.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );

  const renderFighterSelector = (
    label: string,
    value: FighterSourceChoice,
    onChange: (next: FighterSourceChoice) => void,
    scaleVal: number,
    onScaleChange: (v: number) => void
  ) => (
    <div
      className="p-2 rounded-lg border flex flex-col gap-1.5"
      style={{
        backgroundColor: 'var(--studio-bg-elevated)',
        borderColor: 'var(--studio-border)',
      }}
    >
      <div className="flex items-center justify-between gap-1">
        <span className="text-[10px] font-bold" style={{ color: 'var(--studio-text)' }}>
          {label}
        </span>
        <span className="text-[9.5px] font-mono tabular-nums" style={{ color: 'var(--studio-text-muted)' }}>
          Escala {scaleVal.toFixed(2)}×
        </span>
      </div>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as FighterSourceChoice)}
        className="w-full px-1.5 py-1 rounded border text-[10px] font-semibold"
        style={{
          backgroundColor: 'var(--studio-bg-card)',
          borderColor: 'var(--studio-border-strong)',
          color: 'var(--studio-text)',
        }}
      >
        <option value="project">Proyecto Actual ({projectName || 'Lienzo'})</option>
        <option value="demo_p1">Demo: Luchador P1</option>
        <option value="demo_p2">Demo: Rival P2</option>
        {visualLibraryItems.length > 0 && (
          <optgroup label="Biblioteca de Assets">
            {visualLibraryItems.map((it) => (
              <option key={it.id} value={`lib:${it.id}`}>
                Asset: {it.name} ({it.width}×{it.height})
              </option>
            ))}
          </optgroup>
        )}
      </select>
      <StudioSlider
        variant="panel"
        label="Proporción"
        value={Math.round(scaleVal * 100)}
        min={50}
        max={240}
        step={5}
        unit="%"
        defaultValue={100}
        onChange={(v) => onScaleChange(v / 100)}
      />
    </div>
  );

  return (
    <div className="flex flex-col gap-2.5 text-xs">
      {/* Fighting Studio Section Tabs */}
      <div
        className="flex flex-wrap gap-1 p-1 rounded-lg border"
        style={{
          backgroundColor: 'var(--studio-bg-elevated)',
          borderColor: 'var(--studio-border)',
        }}
      >
        {(
          [
            { id: 'visor', label: 'Visor 2P', Icon: Swords },
            { id: 'movimiento', label: 'Movimiento', Icon: TrendingUp },
            { id: 'controles', label: 'Controles', Icon: Keyboard },
            { id: 'animaciones', label: 'Anims', Icon: Film },
            { id: 'hitboxes', label: 'Hitboxes', Icon: ShieldAlert },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className="flex-1 min-w-[58px] py-1.5 px-1.5 rounded-md text-[10px] font-bold flex items-center justify-center gap-1 transition-colors whitespace-nowrap"
              style={{
                backgroundColor: active ? 'var(--studio-accent)' : 'transparent',
                color: active ? 'var(--studio-accent-text)' : 'var(--studio-text-muted)',
              }}
            >
              <Icon className="w-3 h-3 shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </div>

      {/* ========================================================= */}
      {/* TAB 1: VISOR DE COMBATE (2 PERSONAJES P1 vs P2 JUGABLE)   */}
      {/* ========================================================= */}
      {activeTab === 'visor' && (
        <div className="flex flex-col gap-2.5">
          {/* Playable 2P Stage Card */}
          <div
            className="p-2 rounded-xl border flex flex-col gap-2"
            style={{
              backgroundColor: 'var(--studio-bg-card)',
              borderColor: 'var(--studio-border-strong)',
            }}
          >
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1.5 min-w-0">
                <Users className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="font-bold text-[11px] truncate" style={{ color: 'var(--studio-text)' }}>
                  Visor de Combate (P1 vs P2)
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setKeyboardEnabled((v) => !v)}
                  title="Activar o pausar captura de teclado en el visor"
                  className="px-1.5 py-0.5 rounded border text-[9px] font-mono"
                  style={{
                    backgroundColor: keyboardEnabled ? 'rgba(16, 185, 129, 0.16)' : 'var(--studio-bg-elevated)',
                    borderColor: keyboardEnabled ? '#10b981' : 'var(--studio-border)',
                    color: keyboardEnabled ? '#34d399' : 'var(--studio-text-muted)',
                  }}
                >
                  {keyboardEnabled ? 'Teclado ON' : 'Teclado OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => setViewerExpanded(true)}
                  title="Ampliar Visor de Combate"
                  className="p-1 rounded border hover:bg-white/10"
                  style={{
                    backgroundColor: 'var(--studio-bg-elevated)',
                    borderColor: 'var(--studio-border)',
                  }}
                >
                  <Maximize2 className="w-3 h-3" />
                </button>
              </div>
            </div>

            <canvas
              ref={arenaCanvasRef}
              width={360}
              height={196}
              onClick={() => {
                if (!keyboardEnabled) setKeyboardEnabled(true);
              }}
              title={
                keyboardEnabled
                  ? 'Modo Test activo con teclado'
                  : 'Haz clic para probar al personaje con el teclado'
              }
              className="w-full rounded-lg border block bg-[#0b0f19] cursor-pointer"
              style={{ borderColor: 'var(--studio-border-strong)', imageRendering: 'pixelated' }}
            />

            {keyboardEnabled ? (
              <div
                className="px-2 py-1 rounded border text-[9.5px] font-mono flex items-center justify-between gap-2"
                style={{
                  backgroundColor: 'rgba(16, 185, 129, 0.1)',
                  borderColor: 'rgba(16, 185, 129, 0.35)',
                  color: '#6ee7b7',
                }}
              >
                <span className="truncate">Modo Test: atajos del editor pausados</span>
                <button
                  type="button"
                  onClick={() => setKeyboardEnabled(false)}
                  className="underline hover:opacity-80 shrink-0 cursor-pointer"
                >
                  Restaurar
                </button>
              </div>
            ) : (
              <div
                className="px-2 py-1 rounded border text-[9.5px] font-mono flex items-center justify-between gap-2"
                style={{
                  backgroundColor: 'var(--studio-bg-elevated)',
                  borderColor: 'var(--studio-border)',
                  color: 'var(--studio-text-muted)',
                }}
              >
                <span className="truncate">Atajos del editor activos</span>
                <button
                  type="button"
                  onClick={() => setKeyboardEnabled(true)}
                  className="underline hover:opacity-80 shrink-0 cursor-pointer text-amber-300"
                >
                  Activar Modo Test
                </button>
              </div>
            )}

            {/* Distance & Active State Readout */}
            <div
              className="px-2 py-1 rounded border flex items-center justify-between gap-2 text-[9.5px] font-mono tabular-nums"
              style={{
                backgroundColor: 'var(--studio-bg-elevated)',
                borderColor: 'var(--studio-border)',
                color: 'var(--studio-text-muted)',
              }}
            >
              <span className="truncate">
                P1: <b style={{ color: 'var(--studio-text)' }}>{liveReadout.p1StateLabel}</b>
              </span>
              <span>
                Dist: <b style={{ color: '#fbbf24' }}>{liveReadout.distancePx}px</b>
              </span>
              <span className="truncate">
                P2: <b style={{ color: 'var(--studio-text)' }}>{liveReadout.p2StateLabel}</b>
              </span>
            </div>

            {renderArenaInteractivePad(true)}

            <div className="text-[9.5px] font-mono leading-snug" style={{ color: 'var(--studio-text-muted)' }}>
              Teclas: <b>{formatKeyDisplay(localControls.moveLeft)}/{formatKeyDisplay(localControls.moveRight)}</b> mover ·{' '}
              <b>{formatKeyDisplay(localControls.jump)}</b> salto ·{' '}
              <b>{formatKeyDisplay(localControls.crouch)}</b> agachar ·{' '}
              <b>{formatKeyDisplay(localControls.lightAttack)}/{formatKeyDisplay(localControls.mediumAttack)}/{formatKeyDisplay(localControls.heavyAttack)}</b> golpes ·{' '}
              <b>{formatKeyDisplay(localControls.special)}</b> esp ·{' '}
              <b>{formatKeyDisplay(localControls.hyper)}</b> hyper
            </div>
          </div>

          {/* Fighter 1 & Fighter 2 Selectors + Independent Scale */}
          <div className="grid grid-cols-2 gap-2">
            {renderFighterSelector('Jugador 1 (P1)', p1Source, setP1Source, p1Scale, setP1Scale)}
            {renderFighterSelector('Jugador 2 (P2)', p2Source, setP2Source, p2Scale, setP2Scale)}
          </div>

          {/* Arena Stage, HUD, FX & P2 Behavior */}
          <div
            className="p-2 rounded-xl border flex flex-col gap-2"
            style={{
              backgroundColor: 'var(--studio-bg-card)',
              borderColor: 'var(--studio-border)',
            }}
          >
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-0.5 text-[10px]">
                <span style={{ color: 'var(--studio-text-muted)' }}>Escenario Visor</span>
                <select
                  value={stageTheme}
                  onChange={(e) => setStageTheme(e.target.value as ViewerStageTheme)}
                  className="px-1.5 py-1 rounded border text-[10px] font-semibold"
                  style={{
                    backgroundColor: 'var(--studio-bg-elevated)',
                    borderColor: 'var(--studio-border-strong)',
                    color: 'var(--studio-text)',
                  }}
                >
                  <option value="dojo">Dojo Clásico</option>
                  <option value="arena">Arena Torneo</option>
                  <option value="cyberpunk">Cyberpunk Neon</option>
                  <option value="grid">Cuadrícula Proporción</option>
                </select>
              </label>

              <label className="flex flex-col gap-0.5 text-[10px]">
                <span style={{ color: 'var(--studio-text-muted)' }}>Comportamiento P2</span>
                <select
                  value={p2Behavior}
                  onChange={(e) => setP2Behavior(e.target.value as P2BehaviorMode)}
                  className="px-1.5 py-1 rounded border text-[10px] font-semibold"
                  style={{
                    backgroundColor: 'var(--studio-bg-elevated)',
                    borderColor: 'var(--studio-border-strong)',
                    color: 'var(--studio-text)',
                  }}
                >
                  <option value="idle">Idle (Quieto)</option>
                  <option value="guard">Guardia Continua</option>
                  <option value="crouch">Agachado</option>
                  <option value="jump">Salto Periódico</option>
                  <option value="attack">Contraataque P2</option>
                  <option value="approach">Acercarse a P1</option>
                </select>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showArenaHud}
                  onChange={(e) => setShowArenaHud(e.target.checked)}
                  className="accent-amber-400"
                />
                <span>Mostrar HUD Combate</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={localMovement.showTrajectoryPreview}
                  onChange={(e) =>
                    commitMovement({ ...localMovement, showTrajectoryPreview: e.target.checked })
                  }
                  className="accent-sky-400"
                />
                <span>Trayectoria Salto</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showArenaFx}
                  onChange={(e) => setShowArenaFx(e.target.checked)}
                  className="accent-cyan-400"
                />
                <span>FX e Impactos</span>
              </label>
              <label
                className="flex items-center gap-1.5 cursor-pointer"
                title="Muestra el Bounding Box real de todas las animaciones (verde) y el rango activo (ámbar)"
              >
                <input
                  type="checkbox"
                  checked={showArenaBounds}
                  onChange={(e) => setShowArenaBounds(e.target.checked)}
                  className="accent-emerald-400"
                />
                <span>Cajas / Bounds</span>
              </label>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 2: CONFIGURACIÓN DE MOVIMIENTO & TRAYECTORIA DE SALTO */}
      {/* ========================================================= */}
      {activeTab === 'movimiento' && (() => {
        const airTimeMs = computeJumpAirTimeMs(localMovement.jumpHeight, localMovement.gravity);
        const airTimeFrames60 = Math.round((airTimeMs / 1000) * 60);
        const focusDir: FightingJumpDirection =
          trajectoryPreviewFilter === 'all' ? 'forward' : trajectoryPreviewFilter;

        const arcForward = computeJumpTrajectoryArc(localMovement, 'forward', 1, { steps: 26 });
        const arcVertical = computeJumpTrajectoryArc(localMovement, 'vertical', 1, { steps: 22 });
        const arcBackward = computeJumpTrajectoryArc(localMovement, 'backward', 1, { steps: 26 });
        const arcShort = localMovement.enableShortHop
          ? computeJumpTrajectoryArc(localMovement, focusDir, 1, { shortHop: true, steps: 20 })
          : null;
        const arcSuper = localMovement.enableSuperJump
          ? computeJumpTrajectoryArc(localMovement, focusDir, 1, { superJump: true, steps: 26 })
          : null;

        const focusArc =
          focusDir === 'forward' ? arcForward : focusDir === 'backward' ? arcBackward : arcVertical;

        // SVG viewport mapping (origin near bottom center-left)
        const svgW = 320;
        const svgH = 152;
        const floorPx = 128;
        const originPxX = trajectoryPreviewFilter === 'backward' ? 236 : trajectoryPreviewFilter === 'vertical' ? 160 : 128;
        const maxRangeX = Math.max(
          130,
          arcForward.landing.distancePx + 24,
          arcBackward.landing.distancePx + 24,
          arcSuper ? arcSuper.landing.distancePx + 24 : 0
        );
        const scaleX = (svgW - 44) / (maxRangeX * 1.85);
        const maxPeakY = Math.max(
          90,
          localMovement.jumpHeight * (localMovement.enableSuperJump ? 1.45 : 1.15)
        );
        const scaleY = (floorPx - 24) / maxPeakY;

        const mapPt = (wx: number, wy: number) => ({
          x: originPxX + wx * scaleX,
          y: floorPx + wy * scaleY,
        });

        const buildSvgPath = (pts: { x: number; y: number }[]) =>
          pts
            .map((p, idx) => {
              const mp = mapPt(p.x, p.y);
              return `${idx === 0 ? 'M' : 'L'} ${mp.x.toFixed(1)} ${mp.y.toFixed(1)}`;
            })
            .join(' ');

        const startPt = mapPt(focusArc.start.x, focusArc.start.y);
        const apexPt = mapPt(focusArc.apex.x, focusArc.apex.y);
        const fallPt = mapPt(focusArc.descentSample.x, focusArc.descentSample.y);
        const landPt = mapPt(focusArc.landing.x, focusArc.landing.y);

        return (
          <div className="flex flex-col gap-2.5">
            {/* Trajectory Preview Card */}
            <div
              className="p-2.5 rounded-xl border flex flex-col gap-2"
              style={{
                backgroundColor: 'var(--studio-bg-card)',
                borderColor: 'var(--studio-border-strong)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[11px] flex items-center gap-1.5" style={{ color: 'var(--studio-text)' }}>
                  <TrendingUp className="w-3.5 h-3.5 text-sky-400" />
                  <span>Previsualización de Trayectoria</span>
                </span>
                <button
                  type="button"
                  onClick={() => commitMovement({ ...DEFAULT_FIGHTING_MOVEMENT_CONFIG })}
                  className="px-2 py-0.5 rounded border text-[9.5px] font-semibold flex items-center gap-1 hover:bg-white/10"
                  style={{
                    backgroundColor: 'var(--studio-bg-elevated)',
                    borderColor: 'var(--studio-border)',
                    color: 'var(--studio-text-muted)',
                  }}
                >
                  <RotateCcw className="w-2.5 h-2.5" />
                  <span>Restablecer</span>
                </button>
              </div>

              {/* Direction Filter */}
              <div className="grid grid-cols-4 gap-1">
                {(
                  [
                    { id: 'all', label: 'Todos (3)' },
                    { id: 'forward', label: '↗ Adelante' },
                    { id: 'vertical', label: '↑ Vertical' },
                    { id: 'backward', label: '↖ Atrás' },
                  ] as const
                ).map((item) => {
                  const active = trajectoryPreviewFilter === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTrajectoryPreviewFilter(item.id)}
                      className="py-1 px-1 rounded border text-[9.5px] font-bold truncate"
                      style={{
                        backgroundColor: active ? 'var(--studio-accent)' : 'var(--studio-bg-elevated)',
                        borderColor: active ? 'var(--studio-accent)' : 'var(--studio-border)',
                        color: active ? 'var(--studio-accent-text)' : 'var(--studio-text-muted)',
                      }}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              {/* Parabolic Jump Arc SVG Preview */}
              <div
                className="rounded-lg border overflow-hidden"
                style={{
                  backgroundColor: '#0b101b',
                  borderColor: 'var(--studio-border)',
                }}
              >
                <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-auto block">
                  {/* Subtle grid lines */}
                  {[36, 66, 96].map((gy) => (
                    <line
                      key={gy}
                      x1="0"
                      y1={gy}
                      x2={svgW}
                      y2={gy}
                      stroke="rgba(148,163,184,0.12)"
                      strokeWidth="1"
                    />
                  ))}
                  <line x1={originPxX} y1="10" x2={originPxX} y2={floorPx} stroke="rgba(148,163,184,0.18)" strokeDasharray="3 3" />
                  {/* Playable Floor */}
                  <line x1="8" y1={floorPx} x2={svgW - 8} y2={floorPx} stroke="#475569" strokeWidth="1.5" />

                  {/* Optional Super Jump / Short Hop comparison curves */}
                  {trajectoryCompareSpecials && arcSuper && (
                    <path
                      d={buildSvgPath(arcSuper.points)}
                      fill="none"
                      stroke="rgba(245, 158, 11, 0.45)"
                      strokeWidth="1.2"
                      strokeDasharray="3 3"
                    />
                  )}
                  {trajectoryCompareSpecials && arcShort && (
                    <path
                      d={buildSvgPath(arcShort.points)}
                      fill="none"
                      stroke="rgba(168, 85, 247, 0.55)"
                      strokeWidth="1.2"
                      strokeDasharray="2 2"
                    />
                  )}

                  {/* Secondary arcs in 'all' view */}
                  {trajectoryPreviewFilter === 'all' && (
                    <>
                      <path
                        d={buildSvgPath(arcBackward.points)}
                        fill="none"
                        stroke="#94a3b8"
                        strokeWidth="1.5"
                        strokeDasharray="4 3"
                      />
                      <path
                        d={buildSvgPath(arcVertical.points)}
                        fill="none"
                        stroke="#a78bfa"
                        strokeWidth="1.5"
                        strokeDasharray="4 3"
                      />
                    </>
                  )}

                  {/* Focused trajectory arc */}
                  <path
                    d={buildSvgPath(focusArc.points)}
                    fill="none"
                    stroke="#38bdf8"
                    strokeWidth="2.2"
                  />

                  {/* 1. Inicio */}
                  <circle cx={startPt.x} cy={startPt.y} r="4" fill="#34d399" />
                  <text x={startPt.x} y={floorPx + 13} fill="#6ee7b7" fontSize="8.5" fontFamily="monospace" textAnchor="middle">
                    Inicio
                  </text>

                  {/* 2. Punto más alto */}
                  <polygon
                    points={`${apexPt.x},${apexPt.y - 5} ${apexPt.x + 5},${apexPt.y} ${apexPt.x},${apexPt.y + 5} ${apexPt.x - 5},${apexPt.y}`}
                    fill="#fbbf24"
                  />
                  <text
                    x={apexPt.x}
                    y={Math.max(11, apexPt.y - 8)}
                    fill="#fde68a"
                    fontSize="8.5"
                    fontFamily="monospace"
                    fontWeight="bold"
                    textAnchor="middle"
                  >
                    Punto más alto ({focusArc.peakHeightPx}px)
                  </text>

                  {/* 3. Caída */}
                  <polygon
                    points={`${fallPt.x - 4},${fallPt.y - 4} ${fallPt.x + 4},${fallPt.y - 4} ${fallPt.x},${fallPt.y + 4}`}
                    fill="#7dd3fc"
                  />
                  <text
                    x={fallPt.x + (focusDir === 'backward' ? -12 : 12)}
                    y={fallPt.y - 2}
                    fill="#bae6fd"
                    fontSize="8.5"
                    fontFamily="monospace"
                    textAnchor={focusDir === 'backward' ? 'end' : 'start'}
                  >
                    Caída
                  </text>

                  {/* 4. Aterrizaje */}
                  {focusDir !== 'vertical' && (
                    <>
                      <line x1={landPt.x - 4} y1={landPt.y - 4} x2={landPt.x + 4} y2={landPt.y + 4} stroke="#fb7185" strokeWidth="1.8" />
                      <line x1={landPt.x + 4} y1={landPt.y - 4} x2={landPt.x - 4} y2={landPt.y + 4} stroke="#fb7185" strokeWidth="1.8" />
                      <text x={landPt.x} y={floorPx + 13} fill="#fda4af" fontSize="8.5" fontFamily="monospace" textAnchor="middle">
                        Aterrizaje ({focusArc.landing.distancePx}px)
                      </text>
                    </>
                  )}
                </svg>
              </div>

              <div className="flex items-center justify-between gap-2 text-[9.5px] font-mono tabular-nums" style={{ color: 'var(--studio-text-muted)' }}>
                <span>Aire: <b style={{ color: 'var(--studio-text)' }}>{airTimeMs}ms ({airTimeFrames60}f)</b></span>
                <span>Adelante: <b className="text-sky-300">{arcForward.landing.distancePx}px</b></span>
                <span>Atrás: <b className="text-slate-200">{arcBackward.landing.distancePx}px</b></span>
              </div>

              <div className="flex items-center justify-between gap-2 text-[9.5px]">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={localMovement.showTrajectoryPreview}
                    onChange={(e) =>
                      commitMovement({ ...localMovement, showTrajectoryPreview: e.target.checked })
                    }
                    className="accent-sky-400"
                  />
                  <span>Mostrar trayectoria en Visor 2P</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={trajectoryCompareSpecials}
                    onChange={(e) => setTrajectoryCompareSpecials(e.target.checked)}
                    className="accent-amber-400"
                  />
                  <span>Ver Corto / Súper</span>
                </label>
              </div>
            </div>

            {/* Archetype Style Presets */}
            <div
              className="p-2 rounded-xl border flex flex-col gap-1.5"
              style={{
                backgroundColor: 'var(--studio-bg-card)',
                borderColor: 'var(--studio-border)',
              }}
            >
              <span className="text-[10px] font-bold" style={{ color: 'var(--studio-text-muted)' }}>
                Estilos de Juego de Lucha
              </span>
              <div className="grid grid-cols-2 gap-1">
                {(Object.keys(FIGHTING_MOVEMENT_PRESETS) as Exclude<FightingMovementPresetId, 'custom'>[]).map((pid) => {
                  const preset = FIGHTING_MOVEMENT_PRESETS[pid];
                  return (
                    <button
                      key={pid}
                      type="button"
                      title={preset.subtitle}
                      onClick={() => commitMovement({ ...preset.config })}
                      className="px-2 py-1 rounded border text-[9.5px] font-semibold text-left truncate hover:brightness-110"
                      style={{
                        backgroundColor: 'var(--studio-bg-elevated)',
                        borderColor: 'var(--studio-border)',
                        color: 'var(--studio-text)',
                      }}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Core Movement & Jump Sliders */}
            <div
              className="p-2.5 rounded-xl border flex flex-col gap-2"
              style={{
                backgroundColor: 'var(--studio-bg-card)',
                borderColor: 'var(--studio-border)',
              }}
            >
              <span className="font-bold text-[11px]" style={{ color: 'var(--studio-text)' }}>
                Configuración de Movimiento y Salto
              </span>

              <StudioSlider
                variant="panel"
                label="Altura del salto"
                value={localMovement.jumpHeight}
                min={24}
                max={160}
                step={2}
                unit="px"
                defaultValue={DEFAULT_FIGHTING_MOVEMENT_CONFIG.jumpHeight}
                onChange={(v) => commitMovement({ ...localMovement, jumpHeight: v })}
              />

              <StudioSlider
                variant="panel"
                label="Velocidad horizontal (caminar)"
                value={localMovement.walkSpeed}
                min={40}
                max={320}
                step={5}
                unit="px/s"
                defaultValue={DEFAULT_FIGHTING_MOVEMENT_CONFIG.walkSpeed}
                onChange={(v) => commitMovement({ ...localMovement, walkSpeed: v })}
              />

              <StudioSlider
                variant="panel"
                label="Control aéreo (mantener/ajustar)"
                value={localMovement.airSpeed}
                min={0}
                max={240}
                step={5}
                unit="px/s"
                defaultValue={DEFAULT_FIGHTING_MOVEMENT_CONFIG.airSpeed}
                onChange={(v) => commitMovement({ ...localMovement, airSpeed: v })}
              />

              <StudioSlider
                variant="panel"
                label="Salto hacia adelante"
                value={localMovement.forwardJumpSpeed}
                min={40}
                max={340}
                step={5}
                unit="px/s"
                defaultValue={DEFAULT_FIGHTING_MOVEMENT_CONFIG.forwardJumpSpeed}
                onChange={(v) => commitMovement({ ...localMovement, forwardJumpSpeed: v })}
              />

              <StudioSlider
                variant="panel"
                label="Salto hacia atrás"
                value={localMovement.backwardJumpSpeed}
                min={40}
                max={300}
                step={5}
                unit="px/s"
                defaultValue={DEFAULT_FIGHTING_MOVEMENT_CONFIG.backwardJumpSpeed}
                onChange={(v) => commitMovement({ ...localMovement, backwardJumpSpeed: v })}
              />

              <StudioSlider
                variant="panel"
                label="Gravedad"
                value={localMovement.gravity}
                min={350}
                max={2800}
                step={20}
                unit="px/s²"
                defaultValue={DEFAULT_FIGHTING_MOVEMENT_CONFIG.gravity}
                onChange={(v) => commitMovement({ ...localMovement, gravity: v })}
              />

              <StudioSlider
                variant="panel"
                label="Tiempo en el aire"
                value={airTimeMs}
                min={260}
                max={1200}
                step={10}
                unit="ms"
                defaultValue={computeJumpAirTimeMs(
                  DEFAULT_FIGHTING_MOVEMENT_CONFIG.jumpHeight,
                  DEFAULT_FIGHTING_MOVEMENT_CONFIG.gravity
                )}
                onChange={(targetMs) =>
                  commitMovement({
                    ...localMovement,
                    gravity: solveGravityFromHeightAndAirTime(localMovement.jumpHeight, targetMs),
                  })
                }
              />

              <div className="grid grid-cols-2 gap-2 pt-1 border-t" style={{ borderColor: 'var(--studio-border)' }}>
                <StudioSlider
                  variant="panel"
                  label="Dash Adelante"
                  value={localMovement.runSpeed}
                  min={140}
                  max={480}
                  step={10}
                  unit="px/s"
                  defaultValue={DEFAULT_FIGHTING_MOVEMENT_CONFIG.runSpeed}
                  onChange={(v) => commitMovement({ ...localMovement, runSpeed: v })}
                />
                <StudioSlider
                  variant="panel"
                  label="Dash Atrás"
                  value={localMovement.backDashSpeed}
                  min={120}
                  max={420}
                  step={10}
                  unit="px/s"
                  defaultValue={DEFAULT_FIGHTING_MOVEMENT_CONFIG.backDashSpeed}
                  onChange={(v) => commitMovement({ ...localMovement, backDashSpeed: v })}
                />
              </div>
            </div>

            {/* 7 Movement Mechanics Checkboxes */}
            <div
              className="p-2.5 rounded-xl border flex flex-col gap-2"
              style={{
                backgroundColor: 'var(--studio-bg-card)',
                borderColor: 'var(--studio-border)',
              }}
            >
              <span className="font-bold text-[11px]" style={{ color: 'var(--studio-text)' }}>
                Mecánicas Avanzadas de Desplazamiento
              </span>
              <div className="grid grid-cols-2 gap-1.5 text-[10.5px]">
                {(
                  [
                    { key: 'enableForwardDash', label: 'Dash Adelante' },
                    { key: 'enableBackDash', label: 'Dash Atrás' },
                    { key: 'enableAirDash', label: 'Air Dash' },
                    { key: 'enableDoubleJump', label: 'Doble Salto' },
                    { key: 'enableShortHop', label: 'Salto Corto' },
                    { key: 'enableSuperJump', label: 'Super Jump' },
                    { key: 'enableFastFall', label: 'Caída Rápida' },
                  ] as const
                ).map((item) => (
                  <label
                    key={item.key}
                    className="flex items-center gap-1.5 px-2 py-1.5 rounded border cursor-pointer hover:brightness-110"
                    style={{
                      backgroundColor: localMovement[item.key]
                        ? 'rgba(56, 189, 248, 0.1)'
                        : 'var(--studio-bg-elevated)',
                      borderColor: localMovement[item.key]
                        ? 'rgba(56, 189, 248, 0.45)'
                        : 'var(--studio-border)',
                      color: 'var(--studio-text)',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(localMovement[item.key])}
                      onChange={(e) =>
                        commitMovement({ ...localMovement, [item.key]: e.target.checked })
                      }
                      className="accent-sky-400"
                    />
                    <span className="truncate">{item.label}</span>
                  </label>
                ))}
              </div>
              <p className="text-[9.5px] leading-snug" style={{ color: 'var(--studio-text-muted)' }}>
                Atajos en Visor: <b>←/→ + Salto</b> salto diagonal · <b>doble toque ←/→</b> o <b>Dash</b> para dash/air-dash · <b>toque breve Salto</b> salto corto · <b>↓ + Salto</b> super jump · <b>↓ en aire</b> caída rápida.
              </p>
            </div>
          </div>
        );
      })()}

      {/* ========================================================= */}
      {/* TAB 3: CONTROLES RECONFIGURABLES & INPUTS PERSONALIZADOS  */}
      {/* ========================================================= */}
      {activeTab === 'controles' && (
        <div className="flex flex-col gap-2.5">
          <div
            className="p-2.5 rounded-xl border flex flex-col gap-2"
            style={{
              backgroundColor: 'var(--studio-bg-card)',
              borderColor: 'var(--studio-border)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-[11px] flex items-center gap-1.5" style={{ color: 'var(--studio-text)' }}>
                <Keyboard className="w-3.5 h-3.5 text-sky-400" />
                <span>Controles de Prueba Jugable</span>
              </span>
              <button
                type="button"
                onClick={() => commitControls(DEFAULT_FIGHTING_CONTROLS)}
                className="px-2 py-0.5 rounded border text-[9.5px] font-semibold flex items-center gap-1 hover:bg-white/10"
                style={{
                  backgroundColor: 'var(--studio-bg-elevated)',
                  borderColor: 'var(--studio-border)',
                  color: 'var(--studio-text-muted)',
                }}
              >
                <RotateCcw className="w-2.5 h-2.5" />
                <span>Restablecer</span>
              </button>
            </div>

            <div className="flex flex-col gap-1">
              {FIGHTING_CONTROL_META.map((meta) => {
                const isCapturing = capturingActionId === meta.id;
                const boundKey = localControls[meta.id];
                return (
                  <div
                    key={meta.id}
                    className="px-2 py-1.5 rounded-lg border flex items-center justify-between gap-2"
                    style={{
                      backgroundColor: 'var(--studio-bg-elevated)',
                      borderColor: isCapturing ? 'var(--studio-accent)' : 'var(--studio-border)',
                    }}
                  >
                    <span className="text-[10.5px] font-medium truncate" style={{ color: 'var(--studio-text)' }}>
                      {meta.label}
                    </span>
                    <button
                      type="button"
                      onClick={() => setCapturingActionId(isCapturing ? null : meta.id)}
                      className="px-2.5 py-0.5 rounded border font-mono text-[10px] font-bold min-w-[64px] text-center"
                      style={{
                        backgroundColor: isCapturing ? 'var(--studio-accent)' : 'var(--studio-bg-card)',
                        borderColor: isCapturing ? 'var(--studio-accent)' : 'var(--studio-border-strong)',
                        color: isCapturing ? 'var(--studio-accent-text)' : 'var(--studio-text)',
                      }}
                    >
                      {isCapturing ? 'Pulsa tecla...' : formatKeyDisplay(boundKey)}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Custom Inputs */}
          <div
            className="p-2.5 rounded-xl border flex flex-col gap-2"
            style={{
              backgroundColor: 'var(--studio-bg-card)',
              borderColor: 'var(--studio-border)',
            }}
          >
            <span className="font-bold text-[11px] flex items-center gap-1.5" style={{ color: 'var(--studio-text)' }}>
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>Inputs Personalizados</span>
            </span>

            {localControls.customInputs.length > 0 ? (
              <div className="flex flex-col gap-1">
                {localControls.customInputs.map((ci) => {
                  const isCapturing = capturingActionId === `custom:${ci.id}`;
                  const slotMeta = FIGHTING_ANIM_SLOTS.find((s) => s.id === ci.slotId);
                  return (
                    <div
                      key={ci.id}
                      className="p-1.5 rounded-lg border flex items-center justify-between gap-1.5"
                      style={{
                        backgroundColor: 'var(--studio-bg-elevated)',
                        borderColor: isCapturing ? 'var(--studio-accent)' : 'var(--studio-border)',
                      }}
                    >
                      <div className="min-w-0 flex flex-col">
                        <span className="text-[10px] font-bold truncate" style={{ color: 'var(--studio-text)' }}>
                          {ci.label}
                        </span>
                        <span className="text-[9px] font-mono opacity-75 truncate">
                          → {slotMeta?.label || ci.slotId}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setCapturingActionId(isCapturing ? null : `custom:${ci.id}`)}
                          className="px-2 py-0.5 rounded border font-mono text-[9.5px] font-bold"
                          style={{
                            backgroundColor: isCapturing ? 'var(--studio-accent)' : 'var(--studio-bg-card)',
                            borderColor: 'var(--studio-border-strong)',
                            color: isCapturing ? 'var(--studio-accent-text)' : 'var(--studio-text)',
                          }}
                        >
                          {isCapturing ? 'Tecla...' : formatKeyDisplay(ci.key)}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            commitControls({
                              ...localControls,
                              customInputs: localControls.customInputs.filter((x) => x.id !== ci.id),
                            })
                          }
                          className="p-1 text-rose-400 hover:bg-rose-500/15 rounded"
                          title="Eliminar input personalizado"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-[10px] opacity-70" style={{ color: 'var(--studio-text-muted)' }}>
                Sin inputs extra aún. Añade atajos para ataques o comandos propios.
              </div>
            )}

            <div className="pt-1.5 border-t flex flex-col gap-1.5" style={{ borderColor: 'var(--studio-border)' }}>
              <div className="grid grid-cols-3 gap-1">
                <input
                  type="text"
                  value={newCustomLabel}
                  onChange={(e) => setNewCustomLabel(e.target.value)}
                  placeholder="Nombre input"
                  className="col-span-2 px-1.5 py-1 rounded border text-[10px]"
                  style={{
                    backgroundColor: 'var(--studio-bg-elevated)',
                    borderColor: 'var(--studio-border-strong)',
                    color: 'var(--studio-text)',
                  }}
                />
                <button
                  type="button"
                  onClick={() => setCapturingActionId(capturingActionId === 'new_custom' ? null : 'new_custom')}
                  className="px-1.5 py-1 rounded border font-mono text-[10px] font-bold"
                  style={{
                    backgroundColor:
                      capturingActionId === 'new_custom' ? 'var(--studio-accent)' : 'var(--studio-bg-elevated)',
                    borderColor: 'var(--studio-border-strong)',
                    color:
                      capturingActionId === 'new_custom' ? 'var(--studio-accent-text)' : 'var(--studio-text)',
                  }}
                >
                  {capturingActionId === 'new_custom' ? 'Tecla...' : formatKeyDisplay(newCustomKey)}
                </button>
              </div>
              <div className="flex items-center gap-1">
                <select
                  value={newCustomSlot}
                  onChange={(e) => setNewCustomSlot(e.target.value as FightingAnimSlotId)}
                  className="flex-1 min-w-0 px-1.5 py-1 rounded border text-[10px]"
                  style={{
                    backgroundColor: 'var(--studio-bg-elevated)',
                    borderColor: 'var(--studio-border-strong)',
                    color: 'var(--studio-text)',
                  }}
                >
                  {FIGHTING_ANIM_SLOTS.map((s) => (
                    <option key={s.id} value={s.id}>
                      Animación: {s.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleAddCustomInput}
                  className="px-2.5 py-1 rounded font-bold text-[10px] flex items-center gap-1 shrink-0"
                  style={{
                    backgroundColor: 'var(--studio-accent)',
                    color: 'var(--studio-accent-text)',
                  }}
                >
                  <Plus className="w-3 h-3" />
                  <span>Añadir</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 3: ASIGNACIÓN AUTOMÁTICA DE ANIMACIONES (44 SLOTS)    */}
      {/* ========================================================= */}
      {activeTab === 'animaciones' && (
        <div className="flex flex-col gap-2">
          <div
            className="p-2 rounded-xl border flex flex-col gap-1.5"
            style={{
              backgroundColor: 'var(--studio-bg-card)',
              borderColor: 'var(--studio-border)',
            }}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="font-bold text-[11px]" style={{ color: 'var(--studio-text)' }}>
                Asignación por Nombre de Grupo
              </span>
              <span className="text-[9.5px] font-mono tabular-nums" style={{ color: '#34d399' }}>
                {assignedCount}/44 activas
              </span>
            </div>
            <p className="text-[9.5px] leading-snug" style={{ color: 'var(--studio-text-muted)' }}>
              Detecta carpetas/grupos del proyecto ({animSources.length} encontrados) sin configuración manual. Puedes reasignar cualquier slot manualmente si lo necesitas.
            </p>

            <div className="grid grid-cols-4 gap-1">
              {(['all', 'base', 'attacks', 'specials'] as const).map((cat) => {
                const active = animCategoryFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setAnimCategoryFilter(cat)}
                    className="py-1 px-1 rounded border text-[9px] font-bold truncate"
                    style={{
                      backgroundColor: active ? 'var(--studio-accent)' : 'var(--studio-bg-elevated)',
                      borderColor: active ? 'var(--studio-accent)' : 'var(--studio-border)',
                      color: active ? 'var(--studio-accent-text)' : 'var(--studio-text-muted)',
                    }}
                  >
                    {CATEGORY_LABELS[cat]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-1.5 max-h-[420px] overflow-y-auto pr-0.5">
            {filteredAnimMappings.map((m) => {
              const hasAssigned = Boolean(m.assignedSourceName);
              const overrideVal = animOverrides[m.slotId] || '';
              return (
                <div
                  key={m.slotId}
                  className="p-2 rounded-lg border flex flex-col gap-1.5"
                  style={{
                    backgroundColor: 'var(--studio-bg-card)',
                    borderColor:
                      m.assignedType === 'manual_override'
                        ? 'var(--studio-accent)'
                        : hasAssigned
                        ? 'rgba(16, 185, 129, 0.4)'
                        : 'var(--studio-border)',
                  }}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="min-w-0 flex items-center gap-1 text-[10.5px]">
                      <span
                        className="font-mono font-bold truncate"
                        style={{ color: hasAssigned ? '#34d399' : 'var(--studio-text-muted)' }}
                      >
                        {m.assignedSourceName || 'Sin grupo'}
                      </span>
                      <span className="opacity-60">→</span>
                      <span className="font-bold truncate" style={{ color: 'var(--studio-text)' }}>
                        {m.slotLabel}
                      </span>
                    </div>
                    <span
                      className="text-[8.5px] font-mono px-1.5 py-0.5 rounded shrink-0"
                      style={{
                        backgroundColor:
                          m.assignedType === 'manual_override'
                            ? 'rgba(99, 102, 241, 0.2)'
                            : m.assignedType === 'auto_group'
                            ? 'rgba(16, 185, 129, 0.16)'
                            : 'var(--studio-bg-elevated)',
                        color:
                          m.assignedType === 'manual_override'
                            ? '#a5b4fc'
                            : m.assignedType === 'auto_group'
                            ? '#34d399'
                            : 'var(--studio-text-muted)',
                      }}
                    >
                      {m.assignedType === 'manual_override'
                        ? `Manual · ${m.frameIndices.length}f`
                        : m.assignedType === 'auto_group'
                        ? `Auto · ${m.frameIndices.length}f`
                        : 'Vacío'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    <select
                      value={overrideVal}
                      onChange={(e) => handleSetAnimOverride(m.slotId, e.target.value)}
                      className="flex-1 min-w-0 px-1.5 py-0.5 rounded border text-[9.5px] font-mono"
                      style={{
                        backgroundColor: 'var(--studio-bg-elevated)',
                        borderColor: 'var(--studio-border)',
                        color: 'var(--studio-text)',
                      }}
                    >
                      <option value="">
                        Auto por nombre ({m.assignedType === 'auto_group' && m.assignedSourceName ? m.assignedSourceName : 'Auto'})
                      </option>
                      {animSources.map((src) => (
                        <option key={src.id} value={src.id}>
                          {src.name} → {m.slotLabel} ({src.frameIndices.length}f)
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        setP1Source('project');
                        setActiveTab('visor');
                        triggerP1SlotAction(m.slotId, m.slotLabel);
                      }}
                      title="Probar animación en el Visor de Combate"
                      className="px-2 py-0.5 rounded border text-[9.5px] font-semibold flex items-center gap-1 shrink-0 hover:brightness-110"
                      style={{
                        backgroundColor: 'var(--studio-bg-elevated)',
                        borderColor: 'var(--studio-border-strong)',
                        color: 'var(--studio-text)',
                      }}
                    >
                      <Play className="w-2.5 h-2.5" />
                      <span>Probar</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 4: HITBOXES, FRAME ADVANTAGE, DUMMY P2 & FX           */}
      {/* ========================================================= */}
      {activeTab === 'hitboxes' && (
        <div className="flex flex-col gap-2.5">
          {/* Real-time Combat Test Mode Launcher */}
          <div
            className="p-2.5 rounded-xl border flex flex-col gap-2"
            style={{
              backgroundColor: combatTestActive ? 'rgba(239, 68, 68, 0.14)' : 'var(--studio-bg-card)',
              borderColor: combatTestActive ? '#ef4444' : 'var(--studio-border-strong)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-[11px] flex items-center gap-1.5" style={{ color: 'var(--studio-text)' }}>
                <Swords className="w-3.5 h-3.5 text-rose-400" />
                <span>Modo Prueba en Lienzo ({activeFightingProfile})</span>
              </span>
              <span
                className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded"
                style={{
                  backgroundColor: combatTestActive ? '#ef4444' : 'var(--studio-bg-elevated)',
                  color: combatTestActive ? '#ffffff' : 'var(--studio-text-muted)',
                }}
              >
                {combatTestActive ? 'EN VIVO' : 'EDITOR'}
              </span>
            </div>

            <button
              type="button"
              onClick={onToggleCombatTest}
              className="w-full py-2 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
              style={{
                backgroundColor: combatTestActive ? '#ef4444' : 'var(--studio-accent)',
                color: combatTestActive ? '#ffffff' : 'var(--studio-accent-text)',
              }}
            >
              {combatTestActive ? <Square className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
              <span>{combatTestActive ? 'Detener Prueba en Lienzo' : 'Probar Combate en el Lienzo'}</span>
            </button>

            <span className="text-[10px] leading-snug" style={{ color: 'var(--studio-text-muted)' }}>
              Controles activos: <b>{formatKeyDisplay(localControls.moveLeft)} / {formatKeyDisplay(localControls.moveRight)}</b> mover ·{' '}
              <b>{formatKeyDisplay(localControls.jump)}</b> saltar ·{' '}
              <b>{formatKeyDisplay(localControls.lightAttack)} / {formatKeyDisplay(localControls.mediumAttack)} / {formatKeyDisplay(localControls.heavyAttack)}</b> atacar vs Dummy.
            </span>
          </div>

          {/* Free Hitbox Manager + 7 Combat Box Types */}
          <div
            className="p-2.5 rounded-xl border flex flex-col gap-2"
            style={{
              backgroundColor: 'var(--studio-bg-card)',
              borderColor: 'var(--studio-border)',
            }}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono uppercase font-semibold flex items-center gap-1" style={{ color: 'var(--studio-text-muted)' }}>
                <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
                <span>Manejo Libre de Hitboxes</span>
              </span>
              <span className="text-[10px] font-mono tabular-nums" style={{ color: 'var(--studio-text-muted)' }}>
                F#{currentFrameIndex + 1} · {hitboxes.length} cajas
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1">
              {HITBOX_TYPE_CONFIG.map((box) => {
                const active = activeHitboxType === box.id;
                return (
                  <button
                    key={box.id}
                    type="button"
                    onClick={() => {
                      onChangeHitboxType(box.id);
                      onSelectHitboxTool();
                    }}
                    className="px-2 py-1.5 rounded-lg border text-[10px] font-semibold flex items-center gap-1.5 transition-colors"
                    style={{
                      backgroundColor: active ? `${box.color}25` : 'var(--studio-bg-elevated)',
                      borderColor: active ? box.color : 'var(--studio-border)',
                      color: active ? '#ffffff' : 'var(--studio-text)',
                    }}
                  >
                    <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: box.color }} />
                    <span className="truncate">{box.label}</span>
                  </button>
                );
              })}
            </div>

            {onUpdateHitboxes && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleAddFreeHitbox}
                  className="flex-1 py-1.5 px-2 rounded-lg font-bold text-[11px] flex items-center justify-center gap-1 transition-colors"
                  style={{
                    backgroundColor: 'var(--studio-accent)',
                    color: 'var(--studio-accent-text)',
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>+ Añadir Caja Libre</span>
                </button>
                {hitboxes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onUpdateHitboxes([])}
                    title="Eliminar todas las hitboxes de este fotograma"
                    className="py-1.5 px-2 rounded-lg border border-rose-500/40 text-rose-300 hover:bg-rose-500/15 text-[10px] font-semibold"
                  >
                    Limpiar
                  </button>
                )}
              </div>
            )}

            {hitboxes.length > 0 ? (
              <div className="flex flex-col gap-1.5 max-h-60 overflow-y-auto pt-1 border-t" style={{ borderColor: 'var(--studio-border)' }}>
                {hitboxes.map((hb) => {
                  const cfg = HITBOX_TYPE_CONFIG.find((c) => c.id === hb.type) || HITBOX_TYPE_CONFIG[0];
                  const isExpanded = expandedHitboxId === hb.id;
                  return (
                    <div
                      key={hb.id}
                      className="rounded-lg border flex flex-col overflow-hidden"
                      style={{
                        backgroundColor: 'var(--studio-bg-elevated)',
                        borderColor: isExpanded ? cfg.color : 'var(--studio-border)',
                      }}
                    >
                      <div
                        onClick={() => setExpandedHitboxId(isExpanded ? null : hb.id)}
                        className="px-2 py-1.5 flex items-center justify-between gap-1 text-[10px] font-mono tabular-nums cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: cfg.color }} />
                          <span style={{ color: cfg.color }} className="font-bold shrink-0">
                            {cfg.short}
                          </span>
                          <span className="truncate font-semibold" style={{ color: 'var(--studio-text)' }}>
                            {hb.name || `${cfg.short}`}
                          </span>
                          <span className="opacity-70 shrink-0" style={{ color: 'var(--studio-text-muted)' }}>
                            [{hb.x},{hb.y} · {hb.w}×{hb.h}]
                          </span>
                        </div>

                        <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => setExpandedHitboxId(isExpanded ? null : hb.id)}
                            title="Editar propiedades"
                            className="p-0.5 opacity-75 hover:opacity-100"
                          >
                            {isExpanded ? <ChevronUp className="w-3 h-3" /> : <Edit3 className="w-3 h-3" />}
                          </button>
                          {onUpdateHitboxes && (
                            <button
                              type="button"
                              onClick={() => handleDuplicateHitbox(hb)}
                              title="Duplicar caja"
                              className="p-0.5 text-sky-400/80 hover:text-sky-300"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteHitbox(hb.id)}
                            title="Eliminar caja"
                            className="p-0.5 text-rose-400/80 hover:text-rose-400"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      {isExpanded && onUpdateHitboxes && (
                        <div className="p-2 border-t flex flex-col gap-1.5 text-[10px] font-mono" style={{ borderColor: 'var(--studio-border)' }}>
                          <div className="grid grid-cols-2 gap-1.5">
                            <label className="flex flex-col gap-0.5">
                              <span style={{ color: 'var(--studio-text-muted)' }}>Nombre</span>
                              <input
                                type="text"
                                value={hb.name || ''}
                                onChange={(e) => handlePatchHitbox(hb.id, { name: e.target.value })}
                                placeholder="Ej. Puño Débil"
                                className="px-1.5 py-0.5 rounded border text-[10px]"
                                style={{
                                  backgroundColor: 'var(--studio-bg-card)',
                                  borderColor: 'var(--studio-border-strong)',
                                  color: 'var(--studio-text)',
                                }}
                              />
                            </label>
                            <label className="flex flex-col gap-0.5">
                              <span style={{ color: 'var(--studio-text-muted)' }}>Tipo</span>
                              <select
                                value={hb.type}
                                onChange={(e) => handlePatchHitbox(hb.id, { type: e.target.value as HitboxType })}
                                className="px-1 py-0.5 rounded border text-[10px]"
                                style={{
                                  backgroundColor: 'var(--studio-bg-card)',
                                  borderColor: 'var(--studio-border-strong)',
                                  color: cfg.color,
                                }}
                              >
                                {HITBOX_TYPE_CONFIG.map((opt) => (
                                  <option key={opt.id} value={opt.id}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            </label>
                          </div>

                          <div className="grid grid-cols-4 gap-1 tabular-nums">
                            <label className="flex flex-col gap-0.5">
                              <span style={{ color: 'var(--studio-text-muted)' }}>X</span>
                              <input
                                type="number"
                                value={hb.x}
                                onChange={(e) =>
                                  handlePatchHitbox(hb.id, { x: parseInt(e.target.value, 10) || 0 })
                                }
                                className="w-full px-1 py-0.5 rounded border text-center"
                                style={{
                                  backgroundColor: 'var(--studio-bg-card)',
                                  borderColor: 'var(--studio-border-strong)',
                                  color: 'var(--studio-text)',
                                }}
                              />
                            </label>
                            <label className="flex flex-col gap-0.5">
                              <span style={{ color: 'var(--studio-text-muted)' }}>Y</span>
                              <input
                                type="number"
                                value={hb.y}
                                onChange={(e) =>
                                  handlePatchHitbox(hb.id, { y: parseInt(e.target.value, 10) || 0 })
                                }
                                className="w-full px-1 py-0.5 rounded border text-center"
                                style={{
                                  backgroundColor: 'var(--studio-bg-card)',
                                  borderColor: 'var(--studio-border-strong)',
                                  color: 'var(--studio-text)',
                                }}
                              />
                            </label>
                            <label className="flex flex-col gap-0.5">
                              <span style={{ color: 'var(--studio-text-muted)' }}>Ancho</span>
                              <input
                                type="number"
                                min={1}
                                value={hb.w}
                                onChange={(e) =>
                                  handlePatchHitbox(hb.id, { w: Math.max(1, parseInt(e.target.value, 10) || 1) })
                                }
                                className="w-full px-1 py-0.5 rounded border text-center"
                                style={{
                                  backgroundColor: 'var(--studio-bg-card)',
                                  borderColor: 'var(--studio-border-strong)',
                                  color: 'var(--studio-text)',
                                }}
                              />
                            </label>
                            <label className="flex flex-col gap-0.5">
                              <span style={{ color: 'var(--studio-text-muted)' }}>Alto</span>
                              <input
                                type="number"
                                min={1}
                                value={hb.h}
                                onChange={(e) =>
                                  handlePatchHitbox(hb.id, { h: Math.max(1, parseInt(e.target.value, 10) || 1) })
                                }
                                className="w-full px-1 py-0.5 rounded border text-center"
                                style={{
                                  backgroundColor: 'var(--studio-bg-card)',
                                  borderColor: 'var(--studio-border-strong)',
                                  color: 'var(--studio-text)',
                                }}
                              />
                            </label>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-[10px] font-mono py-2 text-center opacity-70" style={{ color: 'var(--studio-text-muted)' }}>
                Dibuja en el lienzo o pulsa &quot;+ Añadir Caja Libre&quot;. Selecciona y redimensiona libremente con la herramienta Mover (V).
              </div>
            )}
          </div>

          {/* Optional Frame Advantage Notes */}
          <div
            className="p-2.5 rounded-xl border flex flex-col gap-2"
            style={{
              backgroundColor: 'var(--studio-bg-card)',
              borderColor: 'var(--studio-border)',
            }}
          >
            <span className="text-[10px] font-mono uppercase font-semibold" style={{ color: 'var(--studio-text-muted)' }}>
              Ventaja de Impacto del Frame #{currentFrameIndex + 1}
            </span>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-0.5 text-[10px] font-mono">
                <span style={{ color: 'var(--studio-text-muted)' }}>On-Hit</span>
                <input
                  type="number"
                  min={-30}
                  max={30}
                  value={onHitAdv}
                  onChange={(e) => onUpdateFrameAdvantage(parseInt(e.target.value, 10) || 0, onBlockAdv)}
                  className="px-2 py-1 rounded border text-xs tabular-nums"
                  style={{
                    backgroundColor: 'var(--studio-bg-elevated)',
                    borderColor: 'var(--studio-border-strong)',
                    color: onHitAdv >= 0 ? '#34d399' : '#fb7185',
                  }}
                />
              </label>
              <label className="flex flex-col gap-0.5 text-[10px] font-mono">
                <span style={{ color: 'var(--studio-text-muted)' }}>On-Block</span>
                <input
                  type="number"
                  min={-30}
                  max={30}
                  value={onBlockAdv}
                  onChange={(e) => onUpdateFrameAdvantage(onHitAdv, parseInt(e.target.value, 10) || 0)}
                  className="px-2 py-1 rounded border text-xs tabular-nums"
                  style={{
                    backgroundColor: 'var(--studio-bg-elevated)',
                    borderColor: 'var(--studio-border-strong)',
                    color: onBlockAdv >= 0 ? '#34d399' : onBlockAdv >= -2 ? '#fbbf24' : '#fb7185',
                  }}
                />
              </label>
            </div>
          </div>

          {/* Dummy Opponent & 6 States */}
          <div
            className="p-2.5 rounded-xl border flex flex-col gap-2"
            style={{
              backgroundColor: 'var(--studio-bg-card)',
              borderColor: 'var(--studio-border)',
            }}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold" style={{ color: 'var(--studio-text)' }}>
                Dummy Sparring P2 (6 Estados)
              </span>
              <label className="flex items-center gap-1.5 text-[10px] font-mono cursor-pointer">
                <input
                  type="checkbox"
                  checked={dummyOpponent.enabled}
                  onChange={(e) => onChangeDummy({ ...dummyOpponent, enabled: e.target.checked })}
                  className="accent-indigo-500"
                />
                <span>{dummyOpponent.enabled ? 'Activo' : 'Oculto'}</span>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-1">
              {DUMMY_STATES.map((st) => {
                const active = currentDummyState === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() =>
                      onChangeDummy({
                        ...dummyOpponent,
                        enabled: true,
                        state: st.id,
                      })
                    }
                    className="px-2 py-1 rounded border text-[10px] font-mono text-left transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--studio-accent)' : 'var(--studio-bg-elevated)',
                      color: active ? 'var(--studio-accent-text)' : 'var(--studio-text)',
                      borderColor: active ? 'var(--studio-accent)' : 'var(--studio-border)',
                      fontWeight: active ? 700 : 500,
                    }}
                  >
                    {st.label}
                  </button>
                );
              })}
            </div>

            <StudioSlider
              variant="panel"
              label="Posición Dummy X"
              value={dummyOpponent.distance}
              min={8}
              max={Math.max(24, canvasWidth - 14)}
              step={1}
              unit="px"
              onChange={(v) => onChangeDummy({ ...dummyOpponent, distance: v })}
            />

            <div className="grid grid-cols-2 gap-1.5 text-[10px]">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={dummyOpponent.showHurtbox}
                  onChange={(e) =>
                    onChangeDummy({ ...dummyOpponent, showHurtbox: e.target.checked })
                  }
                  className="accent-emerald-500"
                />
                <span>Hurtbox P2</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={combatFx.hitstop}
                  onChange={(e) => onChangeCombatFx({ ...combatFx, hitstop: e.target.checked })}
                  className="accent-amber-500"
                />
                <span className="flex items-center gap-0.5">
                  <Zap className="w-2.5 h-2.5 text-amber-400" /> Hitstop
                </span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer col-span-2">
                <input
                  type="checkbox"
                  checked={combatFx.screenShake}
                  onChange={(e) => {
                    onChangeCombatFx({ ...combatFx, screenShake: e.target.checked });
                    if (cameraShake && onChangeCameraShake) {
                      onChangeCameraShake({ ...cameraShake, enabled: e.target.checked });
                    }
                  }}
                  className="accent-rose-500"
                />
                <span>Temblor de Cámara (Screen Shake) al impactar</span>
              </label>
            </div>

            {cameraShake && onChangeCameraShake && (
              <div className="pt-2 border-t flex flex-col gap-1.5 text-[10px] font-mono tabular-nums" style={{ borderColor: 'var(--studio-border)' }}>
                <div className="flex items-center justify-between gap-2">
                  <span style={{ color: 'var(--studio-text-muted)' }}>Intensidad: {cameraShake.intensity}px · {cameraShake.durationMs}ms</span>
                  {onTriggerCameraShakeTest && (
                    <button
                      type="button"
                      onClick={onTriggerCameraShakeTest}
                      className="px-2 py-0.5 rounded border font-bold"
                      style={{
                        borderColor: 'var(--studio-accent)',
                        color: 'var(--studio-accent)',
                        backgroundColor: 'var(--studio-bg-elevated)',
                      }}
                    >
                      Probar
                    </button>
                  )}
                </div>
                <StudioSlider
                  variant="panel"
                  label="Intensidad del Temblor"
                  value={cameraShake.intensity}
                  min={1}
                  max={24}
                  step={1}
                  unit="px"
                  defaultValue={6}
                  onChange={(v) => onChangeCameraShake({ ...cameraShake, intensity: v })}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Expanded 2P Combat Viewer Modal */}
      {viewerExpanded && (
        <StudioTopLayerPortal isOpen={viewerExpanded} tier="modal" autoFocus ariaRole="dialog">
          <div className="fixed inset-0 z-[150] bg-black/75 flex items-center justify-center p-4">
            <div
              className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl border p-4 flex flex-col gap-3 shadow-2xl"
              style={{
                backgroundColor: 'var(--studio-bg-panel)',
                borderColor: 'var(--studio-border-strong)',
                color: 'var(--studio-text)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Swords className="w-4 h-4 text-amber-400" />
                  <span className="font-bold text-sm">Visor de Combate Jugable · P1 vs P2</span>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-white/5 text-amber-300">
                    Distancia: {liveReadout.distancePx}px
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setViewerExpanded(false)}
                  className="p-1.5 rounded-lg border hover:bg-white/10"
                  style={{ borderColor: 'var(--studio-border)' }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <canvas
                ref={arenaModalCanvasRef}
                width={780}
                height={390}
                className="w-full rounded-xl border block bg-[#0b0f19]"
                style={{ borderColor: 'var(--studio-border-strong)', imageRendering: 'pixelated' }}
              />

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2 items-start">
                <div className="md:col-span-2">{renderArenaInteractivePad(false)}</div>
                <div className="flex items-center justify-end gap-2">
                  <span className="text-[11px] font-mono text-slate-300">
                    <Check className="w-3 h-3 inline text-emerald-400 mr-1" />
                    {liveReadout.p1StateLabel} vs {liveReadout.p2StateLabel}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </StudioTopLayerPortal>
      )}
    </div>
  );
};
