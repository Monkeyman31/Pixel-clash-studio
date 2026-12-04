import {
  DummiePose,
  FrameTrackingReport,
  LearnedPartCorrection,
  LocalRecognitionMemory,
  MotionReferenceFrame,
  PoseCandidateSolution,
  ReferenceLandmarkId,
  TrackedBodyPartId,
  TrackedPartObservation,
  TrackingPartStatus,
} from '../types';
import {
  analyzeReferenceFrameLandmarks,
  buildDummiePoseFromReference,
  computeReferenceAnalysisData,
} from './dummieReferenceEngine';

const LOCAL_LEARNING_STORAGE_KEY = 'pixelclash_dummie_local_learning_v1';

export interface DetailedPartCatalogMeta {
  partId: TrackedBodyPartId;
  persistentRole: string;
  label: string;
  color: string;
  mappedLandmark?: ReferenceLandmarkId;
  optional?: boolean;
}

export const DETAILED_TRACKED_PARTS_CATALOG: DetailedPartCatalogMeta[] = [
  { partId: 'head', persistentRole: 'head', label: 'Cabeza', color: '#facc15', mappedLandmark: 'head' },
  { partId: 'neck', persistentRole: 'neck', label: 'Cuello', color: '#fde047', mappedLandmark: 'neck' },
  { partId: 'torso', persistentRole: 'torso', label: 'Torso', color: '#4ade80', mappedLandmark: 'chest' },
  { partId: 'pelvis', persistentRole: 'pelvis', label: 'Pelvis', color: '#15803d', mappedLandmark: 'pelvis' },

  { partId: 'arm_front', persistentRole: 'arm_front', label: 'Brazo delantero', color: '#fb923c', mappedLandmark: 'shoulder_r' },
  { partId: 'forearm_front', persistentRole: 'forearm_front', label: 'Antebrazo delantero', color: '#f97316', mappedLandmark: 'elbow_r' },
  { partId: 'hand_front', persistentRole: 'hand_front', label: 'Mano delantera', color: '#fdba74', mappedLandmark: 'hand_r' },

  { partId: 'arm_back', persistentRole: 'arm_back', label: 'Brazo trasero', color: '#ef4444', mappedLandmark: 'shoulder_l' },
  { partId: 'forearm_back', persistentRole: 'forearm_back', label: 'Antebrazo trasero', color: '#dc2626', mappedLandmark: 'elbow_l' },
  { partId: 'hand_back', persistentRole: 'hand_back', label: 'Mano trasera', color: '#fca5a5', mappedLandmark: 'hand_l' },

  { partId: 'thigh_front', persistentRole: 'thigh_front', label: 'Muslo delantero', color: '#06b6d4', mappedLandmark: 'hip_r' },
  { partId: 'calf_front', persistentRole: 'calf_front', label: 'Pierna delantera', color: '#38bdf8', mappedLandmark: 'knee_r' },
  { partId: 'foot_front', persistentRole: 'foot_front', label: 'Pie delantero', color: '#0e7490', mappedLandmark: 'foot_r' },

  { partId: 'thigh_back', persistentRole: 'thigh_back', label: 'Muslo trasero', color: '#3b82f6', mappedLandmark: 'hip_l' },
  { partId: 'calf_back', persistentRole: 'calf_back', label: 'Pierna trasera', color: '#60a5fa', mappedLandmark: 'knee_l' },
  { partId: 'foot_back', persistentRole: 'foot_back', label: 'Pie trasero', color: '#1d4ed8', mappedLandmark: 'foot_l' },

  { partId: 'tail', persistentRole: 'tail', label: 'Cola', color: '#a855f7', mappedLandmark: 'tail_tip', optional: true },
  { partId: 'wings', persistentRole: 'wings', label: 'Alas', color: '#c084fc', optional: true },
];

// =========================================================
// PIXEL / COLOR / MASS / ASPECT SIGNATURE SAMPLING
// =========================================================
function parseColorToRgb(color: string): [number, number, number] {
  if (color.startsWith('rgb')) {
    const nums = color.match(/[\d.]+/g);
    if (nums && nums.length >= 3) {
      return [
        Math.max(0, Math.min(255, Number(nums[0]) || 0)),
        Math.max(0, Math.min(255, Number(nums[1]) || 0)),
        Math.max(0, Math.min(255, Number(nums[2]) || 0)),
      ];
    }
  }
  const clean = color.replace('#', '');
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) || 0,
      parseInt(clean[1] + clean[1], 16) || 0,
      parseInt(clean[2] + clean[2], 16) || 0,
    ];
  }
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 0,
    parseInt(clean.slice(4, 6), 16) || 0,
  ];
}

function detectBackgroundColor(grid: (string | null)[][]): string | null {
  const h = grid.length;
  const w = grid[0]?.length || 0;
  if (h === 0 || w === 0) return null;
  let transparentCount = 0;
  const total = w * h;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!grid[y]?.[x]) transparentCount++;
    }
  }
  if (transparentCount > total * 0.12) return null;
  const corners = [grid[0]?.[0], grid[0]?.[w - 1], grid[h - 1]?.[0], grid[h - 1]?.[w - 1]].filter(
    Boolean
  ) as string[];
  return corners[0] || null;
}

export interface LocalPixelSignature {
  dominantRgb: [number, number, number];
  pixelMass: number; // 0..1 fill ratio inside local window
  aspectRatio: number; // local fg width / height
  fgPixels: number;
  centroidX: number; // normalized 0..1
  centroidY: number; // normalized 0..1
}

export function sampleLocalPixelSignature(
  grid: (string | null)[][],
  nx: number,
  ny: number,
  windowNorm = 0.065
): LocalPixelSignature {
  const h = grid.length;
  const w = grid[0]?.length || 0;
  if (h === 0 || w === 0) {
    return {
      dominantRgb: [128, 128, 128],
      pixelMass: 0,
      aspectRatio: 1,
      fgPixels: 0,
      centroidX: nx,
      centroidY: ny,
    };
  }

  const bgColor = detectBackgroundColor(grid);
  const cxPx = Math.round(Math.max(0, Math.min(1, nx)) * (w - 1));
  const cyPx = Math.round(Math.max(0, Math.min(1, ny)) * (h - 1));
  const rx = Math.max(1, Math.round(w * windowNorm));
  const ry = Math.max(1, Math.round(h * windowNorm));

  const x0 = Math.max(0, cxPx - rx);
  const x1 = Math.min(w - 1, cxPx + rx);
  const y0 = Math.max(0, cyPx - ry);
  const y1 = Math.min(h - 1, cyPx + ry);

  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let sumX = 0;
  let sumY = 0;
  let fg = 0;
  let total = 0;
  let minFgX = x1;
  let maxFgX = x0;
  let minFgY = y1;
  let maxFgY = y0;

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      total++;
      const c = grid[y]?.[x];
      if (!c || (bgColor && c === bgColor)) continue;
      const [r, g, b] = parseColorToRgb(c);
      sumR += r;
      sumG += g;
      sumB += b;
      sumX += x;
      sumY += y;
      fg++;
      if (x < minFgX) minFgX = x;
      if (x > maxFgX) maxFgX = x;
      if (y < minFgY) minFgY = y;
      if (y > maxFgY) maxFgY = y;
    }
  }

  if (fg === 0) {
    return {
      dominantRgb: [128, 128, 128],
      pixelMass: 0,
      aspectRatio: 1,
      fgPixels: 0,
      centroidX: nx,
      centroidY: ny,
    };
  }

  const fgW = Math.max(1, maxFgX - minFgX + 1);
  const fgH = Math.max(1, maxFgY - minFgY + 1);

  return {
    dominantRgb: [Math.round(sumR / fg), Math.round(sumG / fg), Math.round(sumB / fg)],
    pixelMass: Number((fg / Math.max(1, total)).toFixed(3)),
    aspectRatio: Number((fgW / fgH).toFixed(2)),
    fgPixels: fg,
    centroidX: Number((sumX / fg / Math.max(1, w - 1)).toFixed(3)),
    centroidY: Number((sumY / fg / Math.max(1, h - 1)).toFixed(3)),
  };
}

function rgbSimilarity(a: [number, number, number], b: [number, number, number]): number {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  const dist = Math.sqrt(dr * dr + dg * dg + db * db);
  return Math.max(0, 1 - dist / 441.67);
}

// =========================================================
// LOCAL LEARNING MEMORY SYSTEM
// =========================================================
export function loadLocalRecognitionMemory(): LocalRecognitionMemory {
  try {
    const raw = localStorage.getItem(LOCAL_LEARNING_STORAGE_KEY);
    if (!raw) return { corrections: {}, totalCorrections: 0 };
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && parsed.corrections) {
      return {
        corrections: parsed.corrections,
        totalCorrections: Number(parsed.totalCorrections) || 0,
      };
    }
  } catch {
    // ignore storage errors
  }
  return { corrections: {}, totalCorrections: 0 };
}

export function saveLocalRecognitionMemory(memory: LocalRecognitionMemory): void {
  try {
    localStorage.setItem(LOCAL_LEARNING_STORAGE_KEY, JSON.stringify(memory));
  } catch {
    // ignore storage quota errors
  }
}

export function clearLocalRecognitionMemory(): LocalRecognitionMemory {
  const empty: LocalRecognitionMemory = { corrections: {}, totalCorrections: 0 };
  saveLocalRecognitionMemory(empty);
  return empty;
}

export function recordUserPartCorrection(
  memory: LocalRecognitionMemory,
  grid: (string | null)[][],
  partId: string,
  label: string,
  nx: number,
  ny: number,
  autoX: number,
  autoY: number
): LocalRecognitionMemory {
  const sig = sampleLocalPixelSignature(grid, nx, ny, 0.055);
  const existing = memory.corrections[partId];
  const deltaX = Math.max(-0.25, Math.min(0.25, nx - autoX));
  const deltaY = Math.max(-0.25, Math.min(0.25, ny - autoY));

  const nextEntry: LearnedPartCorrection = existing
    ? {
        partId,
        label,
        avgOffsetX: Number((existing.avgOffsetX * 0.45 + deltaX * 0.55).toFixed(4)),
        avgOffsetY: Number((existing.avgOffsetY * 0.45 + deltaY * 0.55).toFixed(4)),
        learnedRgb: [
          Math.round(existing.learnedRgb[0] * 0.4 + sig.dominantRgb[0] * 0.6),
          Math.round(existing.learnedRgb[1] * 0.4 + sig.dominantRgb[1] * 0.6),
          Math.round(existing.learnedRgb[2] * 0.4 + sig.dominantRgb[2] * 0.6),
        ],
        correctionCount: existing.correctionCount + 1,
        lastUpdated: Date.now(),
      }
    : {
        partId,
        label,
        avgOffsetX: Number(deltaX.toFixed(4)),
        avgOffsetY: Number(deltaY.toFixed(4)),
        learnedRgb: sig.dominantRgb,
        correctionCount: 1,
        lastUpdated: Date.now(),
      };

  const next: LocalRecognitionMemory = {
    corrections: {
      ...memory.corrections,
      [partId]: nextEntry,
    },
    totalCorrections: memory.totalCorrections + 1,
  };
  saveLocalRecognitionMemory(next);
  return next;
}

// =========================================================
// DETAILED MULTI-PART DETECTION & CONFIDENCE REPORTING
// =========================================================
export function statusFromConfidence(conf: number, manuallyPinned?: boolean): TrackingPartStatus {
  if (manuallyPinned || conf >= 0.72) return 'acierto';
  if (conf >= 0.45) return 'duda';
  return 'error';
}

export function buildFrameTrackingReport(
  frameId: string,
  frameIndex: number,
  parts: TrackedPartObservation[]
): FrameTrackingReport {
  let hitsCount = 0;
  let doubtsCount = 0;
  let errorsCount = 0;
  let confSum = 0;

  for (const p of parts) {
    confSum += p.confidence;
    if (p.status === 'acierto') hitsCount++;
    else if (p.status === 'duda') doubtsCount++;
    else errorsCount++;
  }

  const overallConfidence = parts.length > 0 ? Number((confSum / parts.length).toFixed(2)) : 0;
  const summary =
    errorsCount > 0
      ? `${hitsCount} aciertos · ${doubtsCount} dudas · ${errorsCount} errores probables`
      : doubtsCount > 0
      ? `${hitsCount} aciertos · ${doubtsCount} partes con duda`
      : `Identidad estable (${hitsCount} partes verificadas)`;

  return {
    frameId,
    frameIndex,
    hitsCount,
    doubtsCount,
    errorsCount,
    overallConfidence,
    summary,
  };
}

function deterministicSeedJitter(seed: number, idx: number): { dx: number; dy: number } {
  if (seed <= 0) return { dx: 0, dy: 0 };
  const angle = ((seed * 1.6180339 + idx * 0.731) % 1) * Math.PI * 2;
  const mag = 0.018 * (1 + (seed % 3) * 0.35);
  return { dx: Math.cos(angle) * mag, dy: Math.sin(angle) * mag };
}

function resolveFacingSideSwapped(frame: MotionReferenceFrame): boolean {
  const headX = frame.landmarks.head?.x ?? 0.5;
  const pelvisX = frame.landmarks.pelvis?.x ?? 0.5;
  const yaw = frame.analysis?.perspectiveCue?.estimatedYawDeg;
  if (typeof yaw === 'number' && Math.abs(yaw) >= 10) {
    return yaw < 0;
  }
  return headX < pelvisX - 0.025;
}

export function detectDetailedFrameParts(
  frame: MotionReferenceFrame,
  learningMemory?: LocalRecognitionMemory,
  attemptSeed = 0
): {
  parts: TrackedPartObservation[];
  report: FrameTrackingReport;
  landmarks: Partial<Record<ReferenceLandmarkId, { x: number; y: number }>>;
} {
  const hasAnyLm = frame.landmarks && Object.keys(frame.landmarks).length >= 8;
  const baseAnalysis = hasAnyLm ? null : analyzeReferenceFrameLandmarks(frame.grid);
  const landmarks: Partial<Record<ReferenceLandmarkId, { x: number; y: number }>> = {
    ...(baseAnalysis?.landmarks || {}),
    ...(frame.landmarks || {}),
  };

  // Preserve manual pins if re-analyzing unless seed explicitly explores variations
  const existingMap = new Map<string, TrackedPartObservation>();
  for (const prevPart of frame.trackedParts || []) {
    existingMap.set(prevPart.partId, prevPart);
  }

  const leftIsFront = resolveFacingSideSwapped(frame);
  const parts: TrackedPartObservation[] = [];

  const getLandmarkForPart = (meta: DetailedPartCatalogMeta): ReferenceLandmarkId | undefined => {
    if (!meta.mappedLandmark) return undefined;
    if (!leftIsFront) return meta.mappedLandmark;
    // Flip L/R when character faces left so Brazo delantero follows front arm visually
    const flipMap: Partial<Record<ReferenceLandmarkId, ReferenceLandmarkId>> = {
      shoulder_r: 'shoulder_l',
      elbow_r: 'elbow_l',
      hand_r: 'hand_l',
      shoulder_l: 'shoulder_r',
      elbow_l: 'elbow_r',
      hand_l: 'hand_r',
      hip_r: 'hip_l',
      knee_r: 'knee_l',
      foot_r: 'foot_l',
      hip_l: 'hip_r',
      knee_l: 'knee_r',
      foot_l: 'foot_r',
    };
    return flipMap[meta.mappedLandmark] || meta.mappedLandmark;
  };

  const pelvisPt = landmarks.pelvis || { x: 0.5, y: 0.52 };
  const chestPt = landmarks.chest || { x: 0.5, y: 0.36 };

  DETAILED_TRACKED_PARTS_CATALOG.forEach((meta, idx) => {
    const existing = existingMap.get(meta.partId);
    if (existing?.manuallyPinned && attemptSeed === 0) {
      const sig = sampleLocalPixelSignature(frame.grid, existing.x, existing.y, 0.055);
      parts.push({
        ...existing,
        dominantRgb: sig.dominantRgb,
        pixelMass: sig.pixelMass,
        aspectRatio: sig.aspectRatio,
        confidence: Math.max(0.86, existing.confidence),
        status: 'acierto',
      });
      return;
    }

    const lmId = getLandmarkForPart(meta);
    let nx = 0.5;
    let ny = 0.5;

    if (meta.partId === 'tail') {
      const hasTailHint =
        Boolean(landmarks.tail_tip) ||
        (frame.manualTags || []).some((t) => t.category === 'tail');
      if (!hasTailHint) {
        // Probe behind pelvis for tail mass
        const probeX = Math.max(0.06, Math.min(0.94, pelvisPt.x + (leftIsFront ? 0.16 : -0.16)));
        const probeY = Math.max(0.1, Math.min(0.92, pelvisPt.y + 0.06));
        const tailProbe = sampleLocalPixelSignature(frame.grid, probeX, probeY, 0.055);
        if (tailProbe.pixelMass < 0.22) return;
        nx = tailProbe.centroidX;
        ny = tailProbe.centroidY;
      } else {
        const tailPt = landmarks.tail_tip || {
          x: Math.max(0.06, Math.min(0.94, pelvisPt.x - 0.14)),
          y: Math.min(0.92, pelvisPt.y + 0.06),
        };
        nx = tailPt.x;
        ny = tailPt.y;
      }
    } else if (meta.partId === 'wings') {
      const wingTag = (frame.manualTags || []).find(
        (t) => t.category === 'cape' || /ala|wing/i.test(t.label)
      );
      if (!wingTag) {
        const probeX = Math.max(0.06, Math.min(0.94, chestPt.x + (leftIsFront ? 0.22 : -0.22)));
        const probeY = Math.max(0.08, Math.min(0.85, chestPt.y - 0.08));
        const wingProbe = sampleLocalPixelSignature(frame.grid, probeX, probeY, 0.065);
        if (wingProbe.pixelMass < 0.24) return;
        nx = wingProbe.centroidX;
        ny = wingProbe.centroidY;
      } else {
        nx = wingTag.x;
        ny = wingTag.y;
      }
    } else if (lmId && landmarks[lmId]) {
      nx = landmarks[lmId]!.x;
      ny = landmarks[lmId]!.y;
      // Offset thigh & calf centers slightly along bone midpoint so thigh vs knee/calf stay separated
      if (meta.partId.startsWith('thigh_') && landmarks[lmId === 'hip_r' ? 'knee_r' : 'knee_l']) {
        const knee = landmarks[lmId === 'hip_r' ? 'knee_r' : 'knee_l']!;
        nx = nx * 0.62 + knee.x * 0.38;
        ny = ny * 0.62 + knee.y * 0.38;
      } else if (meta.partId.startsWith('calf_') && landmarks[lmId === 'knee_r' ? 'foot_r' : 'foot_l']) {
        const foot = landmarks[lmId === 'knee_r' ? 'foot_r' : 'foot_l']!;
        nx = nx * 0.55 + foot.x * 0.45;
        ny = ny * 0.55 + foot.y * 0.45;
      } else if (meta.partId.startsWith('arm_') && landmarks[lmId === 'shoulder_r' ? 'elbow_r' : 'elbow_l']) {
        const elb = landmarks[lmId === 'shoulder_r' ? 'elbow_r' : 'elbow_l']!;
        nx = nx * 0.65 + elb.x * 0.35;
        ny = ny * 0.65 + elb.y * 0.35;
      } else if (meta.partId.startsWith('forearm_') && landmarks[lmId === 'elbow_r' ? 'hand_r' : 'hand_l']) {
        const hnd = landmarks[lmId === 'elbow_r' ? 'hand_r' : 'hand_l']!;
        nx = nx * 0.55 + hnd.x * 0.45;
        ny = ny * 0.55 + hnd.y * 0.45;
      }
    }

    // Apply Local Recognition Memory learned corrections if available
    const learned = learningMemory?.corrections[meta.partId];
    if (learned && learned.correctionCount > 0) {
      const strength = Math.min(1, 0.45 + learned.correctionCount * 0.18);
      nx = Math.max(0.03, Math.min(0.97, nx + learned.avgOffsetX * strength));
      ny = Math.max(0.03, Math.min(0.97, ny + learned.avgOffsetY * strength));
    }

    // Apply attempt exploration shift if retrying
    if (attemptSeed > 0) {
      const jit = deterministicSeedJitter(attemptSeed, idx + 1);
      nx = Math.max(0.03, Math.min(0.97, nx + jit.dx));
      ny = Math.max(0.03, Math.min(0.97, ny + jit.dy));
    }

    const sig = sampleLocalPixelSignature(frame.grid, nx, ny, 0.058);

    // Refine slightly toward local foreground centroid if right on edge of silhouette
    if (sig.fgPixels > 2 && attemptSeed === 0) {
      nx = Number((nx * 0.65 + sig.centroidX * 0.35).toFixed(3));
      ny = Number((ny * 0.65 + sig.centroidY * 0.35).toFixed(3));
    }

    // Compute confidence from foreground support + color match with learned memory + arm/leg occlusion check
    let conf = 0.35 + Math.min(0.5, sig.pixelMass * 0.95);
    if (sig.fgPixels === 0) conf = 0.24;
    if (learned) {
      const colorBonus = rgbSimilarity(sig.dominantRgb, learned.learnedRgb) * 0.18;
      conf = Math.min(0.98, conf + colorBonus);
    }
    // Slight uncertainty when rear arm/leg sits very close to torso or front pair
    if (meta.partId.endsWith('_back')) {
      const frontId = meta.partId.replace('_back', '_front');
      const frontExisting = parts.find((p) => p.partId === frontId);
      if (frontExisting && Math.hypot(frontExisting.x - nx, frontExisting.y - ny) < 0.065) {
        conf = Math.max(0.32, conf - 0.22);
      }
    }
    conf = Number(Math.max(0.15, Math.min(0.98, conf)).toFixed(2));

    parts.push({
      partId: meta.partId,
      persistentRole: meta.persistentRole,
      label: meta.label,
      x: Number(nx.toFixed(3)),
      y: Number(ny.toFixed(3)),
      radius: meta.partId === 'torso' || meta.partId === 'head' ? 0.065 : 0.045,
      dominantRgb: sig.dominantRgb,
      pixelMass: sig.pixelMass,
      aspectRatio: sig.aspectRatio,
      confidence: conf,
      status: statusFromConfidence(conf, false),
      manuallyPinned: false,
      mappedLandmark: lmId,
      color: meta.color,
    });
  });

  // Include user's Custom Tags ("Partes personalizadas")
  for (const tag of frame.manualTags || []) {
    if (tag.category === 'tail') continue;
    const customId = `custom:${tag.id}`;
    const sig = sampleLocalPixelSignature(frame.grid, tag.x, tag.y, 0.055);
    parts.push({
      partId: customId,
      persistentRole: customId,
      label: tag.label,
      x: Number(tag.x.toFixed(3)),
      y: Number(tag.y.toFixed(3)),
      radius: 0.048,
      dominantRgb: sig.dominantRgb,
      pixelMass: sig.pixelMass,
      aspectRatio: sig.aspectRatio,
      confidence: 0.94,
      status: 'acierto',
      manuallyPinned: true,
      color: tag.color,
    });
  }

  const report = buildFrameTrackingReport(frame.id, frame.index, parts);
  return { parts, report, landmarks };
}

// =========================================================
// PERSISTENT IDENTITY MULTI-FRAME PROPAGATOR
// Tracks using: Shape (aspect), Color (RGB), Position, Volume (mass), Continuity
// =========================================================
function trackPartToFrame(
  part: TrackedPartObservation,
  prevPart: TrackedPartObservation,
  prevPrevPart: TrackedPartObservation | null,
  targetFrame: MotionReferenceFrame,
  learningMemory?: LocalRecognitionMemory
): TrackedPartObservation {
  const velX = prevPrevPart ? (prevPart.x - prevPrevPart.x) * 0.65 : 0;
  const velY = prevPrevPart ? (prevPart.y - prevPrevPart.y) * 0.65 : 0;

  let predX = prevPart.x + velX;
  let predY = prevPart.y + velY;

  const learned = learningMemory?.corrections[part.partId];
  if (learned && learned.correctionCount > 0) {
    predX += learned.avgOffsetX * 0.25;
    predY += learned.avgOffsetY * 0.25;
  }

  predX = Math.max(0.04, Math.min(0.96, predX));
  predY = Math.max(0.04, Math.min(0.96, predY));

  const targetRgb: [number, number, number] = learned
    ? [
        Math.round(part.dominantRgb[0] * 0.55 + learned.learnedRgb[0] * 0.45),
        Math.round(part.dominantRgb[1] * 0.55 + learned.learnedRgb[1] * 0.45),
        Math.round(part.dominantRgb[2] * 0.55 + learned.learnedRgb[2] * 0.45),
      ]
    : part.dominantRgb;

  const searchRadius = part.partId.includes('hand') || part.partId.includes('foot') ? 0.14 : 0.105;
  const maxDist = Math.max(0.08, searchRadius * 1.45);
  const steps = [-1, -0.5, 0, 0.5, 1];

  let bestX = predX;
  let bestY = predY;
  let bestScore = -1;
  let bestSig = sampleLocalPixelSignature(targetFrame.grid, predX, predY, 0.058);

  for (const sx of steps) {
    for (const sy of steps) {
      const cx = Math.max(0.03, Math.min(0.97, predX + sx * searchRadius));
      const cy = Math.max(0.03, Math.min(0.97, predY + sy * searchRadius));
      const sig = sampleLocalPixelSignature(targetFrame.grid, cx, cy, 0.058);

      const dist = Math.hypot(cx - predX, cy - predY);
      const continuity = Math.max(0, 1 - dist / maxDist);
      const colorSim = sig.fgPixels > 0 ? rgbSimilarity(sig.dominantRgb, targetRgb) : 0.12;
      const massBase = Math.max(0.15, part.pixelMass);
      const massSim =
        sig.fgPixels > 0 ? Math.max(0, 1 - Math.abs(sig.pixelMass - part.pixelMass) / massBase) : 0;
      const aspectBase = Math.max(0.5, part.aspectRatio);
      const aspectSim =
        sig.fgPixels > 0
          ? Math.max(0, 1 - Math.abs(sig.aspectRatio - part.aspectRatio) / aspectBase)
          : 0.2;

      const fgGate = sig.fgPixels === 0 ? 0.25 : 1;
      const score =
        (0.34 * continuity + 0.3 * colorSim + 0.2 * massSim + 0.16 * aspectSim) * fgGate;

      if (score > bestScore) {
        bestScore = score;
        bestX = sig.fgPixels > 2 ? cx * 0.55 + sig.centroidX * 0.45 : cx;
        bestY = sig.fgPixels > 2 ? cy * 0.55 + sig.centroidY * 0.45 : cy;
        bestSig = sig;
      }
    }
  }

  const confidence = Number(Math.max(0.18, Math.min(0.97, bestScore)).toFixed(2));
  return {
    ...part, // Keeps persistentRole, partId, label, color, mappedLandmark LOCKED!
    x: Number(bestX.toFixed(3)),
    y: Number(bestY.toFixed(3)),
    dominantRgb: bestSig.dominantRgb,
    pixelMass: bestSig.pixelMass,
    aspectRatio: bestSig.aspectRatio,
    confidence,
    status: statusFromConfidence(confidence, false),
    manuallyPinned: false,
  };
}

export function propagatePartsAcrossSequence(
  frames: MotionReferenceFrame[],
  anchorFrameIndex: number,
  anchorParts: TrackedPartObservation[],
  learningMemory?: LocalRecognitionMemory
): MotionReferenceFrame[] {
  if (frames.length === 0) return [];
  const safeAnchor = Math.max(0, Math.min(frames.length - 1, anchorFrameIndex));
  const out = frames.map((fr) => ({ ...fr }));

  const applyPartsToFrame = (
    fr: MotionReferenceFrame,
    parts: TrackedPartObservation[]
  ): MotionReferenceFrame => {
    const nextLandmarks: Partial<Record<ReferenceLandmarkId, { x: number; y: number }>> = {
      ...fr.landmarks,
    };
    for (const p of parts) {
      if (p.mappedLandmark) {
        nextLandmarks[p.mappedLandmark] = { x: p.x, y: p.y };
      }
    }
    const avgConf =
      parts.length > 0
        ? Number((parts.reduce((s, p) => s + p.confidence, 0) / parts.length).toFixed(2))
        : fr.confidence;

    const updated: MotionReferenceFrame = {
      ...fr,
      landmarks: nextLandmarks,
      trackedParts: parts,
      trackingReport: buildFrameTrackingReport(fr.id, fr.index, parts),
      confidence: avgConf,
    };
    updated.analysis = computeReferenceAnalysisData(
      updated.grid,
      updated.landmarks,
      null,
      null,
      out
    );
    updated.pose = buildDummiePoseFromReference(updated, updated.pose);
    return updated;
  };

  // Lock anchor frame
  out[safeAnchor] = applyPartsToFrame(out[safeAnchor], anchorParts);

  // Forward propagation: anchor + 1 .. end
  for (let i = safeAnchor + 1; i < out.length; i++) {
    const prevParts = out[i - 1].trackedParts || anchorParts;
    const prevPrevParts = i - 2 >= safeAnchor ? out[i - 2].trackedParts || null : null;
    const existingById = new Map((out[i].trackedParts || []).map((p) => [p.partId, p]));

    const nextParts = prevParts.map((prevPart) => {
      const existingPin = existingById.get(prevPart.partId);
      if (existingPin?.manuallyPinned) return existingPin;
      const prevPrev = prevPrevParts?.find((p) => p.partId === prevPart.partId) || null;
      return trackPartToFrame(prevPart, prevPart, prevPrev, out[i], learningMemory);
    });
    out[i] = applyPartsToFrame(out[i], nextParts);
  }

  // Backward propagation: anchor - 1 .. 0
  for (let i = safeAnchor - 1; i >= 0; i--) {
    const nextParts = out[i + 1].trackedParts || anchorParts;
    const nextNextParts = i + 2 <= safeAnchor ? out[i + 2].trackedParts || null : null;
    const existingById = new Map((out[i].trackedParts || []).map((p) => [p.partId, p]));

    const prevTracked = nextParts.map((nextPart) => {
      const existingPin = existingById.get(nextPart.partId);
      if (existingPin?.manuallyPinned) return existingPin;
      const nextNext = nextNextParts?.find((p) => p.partId === nextPart.partId) || null;
      return trackPartToFrame(nextPart, nextPart, nextNext, out[i], learningMemory);
    });
    out[i] = applyPartsToFrame(out[i], prevTracked);
  }

  return out;
}

// =========================================================
// MULTIPLE CANDIDATE SOLUTIONS (Opción A / B / C)
// Used for "Generar otro intento", "Generar variante", "Reanalizar"
// =========================================================
function swapSideLandmarks(
  lm: Partial<Record<ReferenceLandmarkId, { x: number; y: number }>>,
  swapArms: boolean,
  swapLegs: boolean
): Partial<Record<ReferenceLandmarkId, { x: number; y: number }>> {
  const out = { ...lm };
  if (swapArms) {
    out.shoulder_l = lm.shoulder_r ? { ...lm.shoulder_r } : lm.shoulder_l;
    out.shoulder_r = lm.shoulder_l ? { ...lm.shoulder_l } : lm.shoulder_r;
    out.elbow_l = lm.elbow_r ? { ...lm.elbow_r } : lm.elbow_l;
    out.elbow_r = lm.elbow_l ? { ...lm.elbow_l } : lm.elbow_r;
    out.hand_l = lm.hand_r ? { ...lm.hand_r } : lm.hand_l;
    out.hand_r = lm.hand_l ? { ...lm.hand_l } : lm.hand_r;
  }
  if (swapLegs) {
    out.hip_l = lm.hip_r ? { ...lm.hip_r } : lm.hip_l;
    out.hip_r = lm.hip_l ? { ...lm.hip_l } : lm.hip_r;
    out.knee_l = lm.knee_r ? { ...lm.knee_r } : lm.knee_l;
    out.knee_r = lm.knee_l ? { ...lm.knee_l } : lm.knee_r;
    out.foot_l = lm.foot_r ? { ...lm.foot_r } : lm.foot_l;
    out.foot_r = lm.foot_l ? { ...lm.foot_l } : lm.foot_r;
  }
  return out;
}

export function generateCandidateSolutions(
  frame: MotionReferenceFrame,
  prevFrame: MotionReferenceFrame | null,
  nextFrame: MotionReferenceFrame | null,
  learningMemory?: LocalRecognitionMemory,
  attemptSeed = 0,
  baseTemplate?: DummiePose
): PoseCandidateSolution[] {
  const detectedA = detectDetailedFrameParts(frame, learningMemory, attemptSeed);
  const lmA: Partial<Record<ReferenceLandmarkId, { x: number; y: number }>> = {
    ...detectedA.landmarks,
  };
  for (const p of detectedA.parts) {
    if (p.mappedLandmark) {
      lmA[p.mappedLandmark] = { x: p.x, y: p.y };
    }
  }

  // Smooth Option A slightly toward neighbor midpoint if previous & next exist
  if (prevFrame && nextFrame) {
    const keys: ReferenceLandmarkId[] = ['hand_l', 'hand_r', 'foot_l', 'foot_r'];
    for (const k of keys) {
      const a = prevFrame.landmarks[k];
      const b = nextFrame.landmarks[k];
      const cur = lmA[k];
      if (a && b && cur) {
        lmA[k] = {
          x: Number((cur.x * 0.78 + ((a.x + b.x) * 0.5) * 0.22).toFixed(3)),
          y: Number((cur.y * 0.78 + ((a.y + b.y) * 0.5) * 0.22).toFixed(3)),
        };
      }
    }
  }

  const poseA = buildDummiePoseFromReference({ ...frame, landmarks: lmA }, baseTemplate);

  // Option B: Crossed-limb depth reversal (Front/Back arm or leg swap)
  const swapLegsToo = attemptSeed % 2 === 1;
  const lmB = swapSideLandmarks(lmA, true, swapLegsToo);
  const poseB = buildDummiePoseFromReference({ ...frame, landmarks: lmB }, baseTemplate);
  if (poseB.bones.arm_l && poseB.bones.arm_r) {
    const tmpDepth = poseB.bones.arm_l.depthOffset;
    poseB.bones.arm_l.depthOffset = poseB.bones.arm_r.depthOffset;
    poseB.bones.arm_r.depthOffset = tmpDepth;
  }

  // Option C: Dynamic silhouette reach + foreshortening boost
  const lmC: Partial<Record<ReferenceLandmarkId, { x: number; y: number }>> = { ...lmA };
  const bbox = frame.analysis?.silhouetteBBox || { minX: 0.25, minY: 0.12, maxX: 0.75, maxY: 0.92 };
  const pelvisX = lmC.pelvis?.x ?? 0.5;
  const reachFactor = 0.045 * (1 + (attemptSeed % 3) * 0.25);
  if (lmC.hand_r) {
    lmC.hand_r = {
      x: Math.min(0.96, Math.max(lmC.hand_r.x, bbox.maxX - 0.04) + reachFactor * 0.35),
      y: Math.max(0.05, lmC.hand_r.y - reachFactor * 0.4),
    };
  }
  if (lmC.hand_l) {
    lmC.hand_l = {
      x: Math.max(0.04, Math.min(lmC.hand_l.x, bbox.minX + 0.04) - reachFactor * 0.35),
      y: Math.max(0.05, lmC.hand_l.y - reachFactor * 0.2),
    };
  }
  if (lmC.foot_r && lmC.foot_r.x >= pelvisX) {
    lmC.foot_r = {
      x: Math.min(0.95, lmC.foot_r.x + reachFactor * 0.5),
      y: lmC.foot_r.y,
    };
  }
  const poseC = buildDummiePoseFromReference({ ...frame, landmarks: lmC }, baseTemplate);
  poseC.bones.chest.ry = Math.max(-45, Math.min(45, poseC.bones.chest.ry + (attemptSeed % 2 === 0 ? 14 : -14)));

  const baseConf = detectedA.report.overallConfidence || frame.confidence || 0.65;

  return [
    {
      id: 'A',
      title: 'Opción A · Color + Continuidad',
      strategy: 'Prioriza firmas cromáticas, memoria local y trayectoria temporal.',
      confidence: Number(Math.min(0.97, baseConf + 0.05).toFixed(2)),
      landmarks: lmA,
      pose: poseA,
      previewNote: `${detectedA.report.hitsCount} aciertos · ${detectedA.report.doubtsCount} dudas`,
    },
    {
      id: 'B',
      title: 'Opción B · Profundidad Alterna',
      strategy: swapLegsToo
        ? 'Invierte orden frente/fondo en brazos y piernas cruzadas.'
        : 'Invierte brazo delantero/trasero para poses con cruce.',
      confidence: Number(Math.max(0.42, baseConf - 0.08).toFixed(2)),
      landmarks: lmB,
      pose: poseB,
      previewNote: swapLegsToo ? 'Cruce brazos + piernas' : 'Cruce brazos L/R',
    },
    {
      id: 'C',
      title: 'Opción C · Silueta Dinámica',
      strategy: 'Extiende extremos hacia el contorno máximo y acentúa escorzo.',
      confidence: Number(Math.max(0.4, baseConf - 0.11).toFixed(2)),
      landmarks: lmC,
      pose: poseC,
      previewNote: `Extensión dinámica #${attemptSeed + 1}`,
    },
  ];
}
