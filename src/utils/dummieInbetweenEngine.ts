import {
  DummiePose,
  GeneratedInbetweenFrame,
  InbetweenTimingConfig,
} from '../types';
import {
  cloneDummiePose,
  transferPoseToSpriteGrid,
} from './dummie25dEngine';

export const DEFAULT_INBETWEEN_CONFIG: InbetweenTimingConfig = {
  count: 2,
  speed: 1,
  acceleration: 0.35,
  deceleration: 0.45,
  bounce: 0.15,
  weight: 0.3,
  applyToCharacter: true,
};

function lerpAngleShortestDeg(a: number, b: number, t: number): number {
  let diff = b - a;
  while (diff > 180) diff -= 360;
  while (diff < -180) diff += 360;
  return Math.round(a + diff * t);
}

/**
 * Evaluates a tunable physical timing curve combining:
 * - Acceleration (ease-in power)
 * - Deceleration (ease-out power)
 * - Bounce (damped overshoot near t=1)
 * - Speed (frame duration multiplier)
 */
export function evaluateInbetweenCurve(
  tLinear: number,
  config: InbetweenTimingConfig
): number {
  const t = Math.max(0, Math.min(1, tLinear));
  const accel = Math.max(0, Math.min(1, config.acceleration));
  const decel = Math.max(0, Math.min(1, config.deceleration));
  const bounce = Math.max(0, Math.min(1, config.bounce));

  // Asymmetric ease-in / ease-out blend
  const pIn = 1 + accel * 2.2;
  const pOut = 1 + decel * 2.2;
  const easeInVal = Math.pow(t, pIn);
  const easeOutVal = 1 - Math.pow(1 - t, pOut);
  let eased = easeInVal * (1 - t) + easeOutVal * t;

  // Add secondary cushion/overshoot bounce near target Pose B
  if (bounce > 0.01 && t > 0.55) {
    const phase = ((t - 0.55) / 0.45) * Math.PI * 1.65;
    const envelope = Math.sin(phase) * (1 - (t - 0.55) * 0.65);
    eased += envelope * bounce * 0.16;
  }

  return eased;
}

const DISTAL_FOLLOW_THROUGH_BONES = new Set([
  'forearm_l',
  'hand_l',
  'forearm_r',
  'hand_r',
  'calf_l',
  'foot_l',
  'calf_r',
  'foot_r',
  'head',
  'tail_1',
  'tail_2',
  'wing_l',
  'wing_r',
]);

export function interpolateDummiePose(
  poseA: DummiePose,
  poseB: DummiePose,
  tEased: number,
  weight: number,
  label = 'Inbetween'
): DummiePose {
  const out = cloneDummiePose(poseA);
  const tClamped = Math.max(-0.15, Math.min(1.2, tEased));
  const w = Math.max(0, Math.min(1, weight));

  // Follow-through lag on extremities when weight > 0
  const tDistal = Math.max(-0.15, Math.min(1.2, tClamped - Math.sin(Math.PI * Math.min(1, Math.max(0, tClamped))) * w * 0.14));

  for (const boneId of Object.keys(out.bones)) {
    const bA = poseA.bones[boneId];
    const bB = poseB.bones[boneId];
    const target = out.bones[boneId];
    if (!bA || !bB || !target) continue;

    const tb = DISTAL_FOLLOW_THROUGH_BONES.has(boneId) ? tDistal : tClamped;

    target.rx = lerpAngleShortestDeg(bA.rx, bB.rx, tb);
    target.ry = lerpAngleShortestDeg(bA.ry, bB.ry, tb);
    target.rz = lerpAngleShortestDeg(bA.rz, bB.rz, tb);
    target.depthOffset = Number(
      (bA.depthOffset + (bB.depthOffset - bA.depthOffset) * tb).toFixed(2)
    );
    target.foreshorten = Number(
      (bA.foreshorten + (bB.foreshorten - bA.foreshorten) * tb).toFixed(2)
    );
    target.freeOffsetX = (bA.freeOffsetX || 0) + ((bB.freeOffsetX || 0) - (bA.freeOffsetX || 0)) * tb;
    target.freeOffsetY = (bA.freeOffsetY || 0) + ((bB.freeOffsetY || 0) - (bA.freeOffsetY || 0)) * tb;
  }

  // Custom limbs interpolation
  out.customLimbs = poseA.customLimbs.map((limbA) => {
    const limbB = poseB.customLimbs.find((c) => c.id === limbA.id) || limbA;
    return {
      ...limbA,
      rx: lerpAngleShortestDeg(limbA.rx, limbB.rx, tDistal),
      ry: lerpAngleShortestDeg(limbA.ry, limbB.ry, tDistal),
      rz: lerpAngleShortestDeg(limbA.rz, limbB.rz, tDistal),
      depthOffset: limbA.depthOffset + (limbB.depthOffset - limbA.depthOffset) * tDistal,
      foreshorten: limbA.foreshorten + (limbB.foreshorten - limbA.foreshorten) * tDistal,
    };
  });

  // Gravity / Weight arc: parabolic drop at mid-motion + knee/spine settle compression
  const midBell = Math.sin(Math.PI * Math.max(0, Math.min(1, tClamped)));
  const gravityDropY = midBell * w * 0.055;
  if (w > 0.05) {
    out.bones.chest.rx = Math.round(out.bones.chest.rx + midBell * w * 10);
    out.bones.thigh_l.rx = Math.round(out.bones.thigh_l.rx - midBell * w * 8);
    out.bones.thigh_r.rx = Math.round(out.bones.thigh_r.rx - midBell * w * 8);
    out.bones.calf_l.rx = Math.round(out.bones.calf_l.rx + midBell * w * 12);
    out.bones.calf_r.rx = Math.round(out.bones.calf_r.rx + midBell * w * 12);
  }

  out.rootOffsetX = Number(
    Math.max(-0.4, Math.min(0.4, poseA.rootOffsetX + (poseB.rootOffsetX - poseA.rootOffsetX) * tClamped)).toFixed(3)
  );
  out.rootOffsetY = Number(
    Math.max(
      -0.4,
      Math.min(0.4, poseA.rootOffsetY + (poseB.rootOffsetY - poseA.rootOffsetY) * tClamped + gravityDropY)
    ).toFixed(3)
  );
  out.bodyScale = Number(
    (poseA.bodyScale + (poseB.bodyScale - poseA.bodyScale) * tClamped).toFixed(3)
  );

  out.id = `inb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  out.name = label;
  out.presetId = 'custom';
  out.updatedAt = Date.now();
  return out;
}

export function generateInbetweenSequence(
  poseA: DummiePose,
  poseB: DummiePose,
  config: InbetweenTimingConfig,
  baseFps = 12,
  sourceCharGrid?: (string | null)[][] | null,
  sourceCharBasePose?: DummiePose | null
): GeneratedInbetweenFrame[] {
  const count = Math.max(1, Math.min(24, Math.round(config.count || 2)));
  const safeSpeed = Math.max(0.25, Math.min(2.5, config.speed || 1));
  const baseMs = Math.max(30, Math.round(1000 / Math.max(1, baseFps) / safeSpeed));

  const out: GeneratedInbetweenFrame[] = [];
  for (let i = 1; i <= count; i++) {
    const tLinear = i / (count + 1);
    const tEased = evaluateInbetweenCurve(tLinear, config);
    const pose = interpolateDummiePose(
      poseA,
      poseB,
      tEased,
      config.weight,
      `Inbetween #${i}`
    );

    let previewGrid: (string | null)[][] | undefined;
    if (config.applyToCharacter && sourceCharGrid && sourceCharBasePose) {
      previewGrid = transferPoseToSpriteGrid(sourceCharGrid, sourceCharBasePose, pose, {
        cleanOutlines: true,
        depthAware: true,
      });
    }

    out.push({
      id: `inb-frame-${i}-${Date.now()}`,
      index: i,
      tLinear: Number(tLinear.toFixed(3)),
      tEased: Number(tEased.toFixed(3)),
      durationMs: baseMs,
      pose,
      manuallyEdited: false,
      previewGrid,
    });
  }

  return out;
}
