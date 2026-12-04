import {
  DummieBoneState,
  DummiePose,
  DummieSketchShape,
  Frame,
  MotionFrameAnalysis,
  MotionReferenceFrame,
  MotionReferenceSourceMode,
  MotionTransferAdaptationMode,
  MotionTransferOptions,
  ReferenceAnalysisData,
  ReferenceAnalysisLayerCommitPayload,
  ReferenceAnalysisLayerFlags,
  ReferenceBodyMassRegion,
  ReferenceFrameGroup,
  ReferenceLandmarkId,
  ReferenceLayerGenerationMode,
  ReferenceLayerSubKind,
  ReferenceManualTag,
  ReferenceReconstructedNode,
  SpritesheetCellConfig,
  SpritesheetDetectedRegion,
  SpritesheetManualGrid,
  SpritesheetSnapConfig,
  VectorPath,
} from '../types';
import {
  DecodedRgbaImage,
  decodeAnimatedGif,
  decodeAnyRasterFileToRgba,
  detectSpritesheetCandidate,
  rgbaBufferToPixelGrid,
  rgbaToDataUrl,
  sliceRgbaToSpritesheetResult,
} from './fileImporter';
import { clamp25DCameraAngles, cloneDummiePose, createPresetDummiePose } from './dummie25dEngine';
import { getTiledStore } from './tiledImageEngine';

export interface ImportedReferenceSession {
  sourceName: string;
  mode: MotionReferenceSourceMode;
  width: number;
  height: number;
  rawImage?: DecodedRgbaImage;
  rawImageDataUrl?: string;
  gridCols: number;
  gridRows: number;
  marginX: number;
  marginY: number;
  spacingX: number;
  spacingY: number;
  spritesheetGrid?: SpritesheetManualGrid;
  groups?: ReferenceFrameGroup[];
  frames: MotionReferenceFrame[];
}

export function frameToPixelGrid(frame: Frame, width: number, height: number): (string | null)[][] {
  const layer = frame.layers[0];
  if (!layer) {
    return Array.from({ length: height }, () => Array<string | null>(width).fill(null));
  }
  if (layer.tiledStoreId) {
    const store = getTiledStore(layer.tiledStoreId);
    if (store) {
      const rgba = store.sliceRegionToRgba(0, 0, width, height);
      return rgbaBufferToPixelGrid(rgba, width, height).grid;
    }
  }
  if (layer.pixels && layer.pixels.length > 0) {
    return layer.pixels;
  }
  return Array.from({ length: height }, () => Array<string | null>(width).fill(null));
}

export function pixelGridToDataUrl(grid: (string | null)[][]): string {
  const h = grid.length;
  const w = grid[0]?.length || 0;
  if (w === 0 || h === 0) return '';
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    const row = grid[y];
    if (!row) continue;
    for (let x = 0; x < w; x++) {
      const hex = row[x];
      if (!hex) continue;
      if (hex.startsWith('rgba(') || hex.startsWith('rgb(')) {
        const nums = hex.match(/[\d.]+/g);
        if (nums && nums.length >= 3) {
          const off = (y * w + x) * 4;
          img.data[off] = Number(nums[0]) || 0;
          img.data[off + 1] = Number(nums[1]) || 0;
          img.data[off + 2] = Number(nums[2]) || 0;
          img.data[off + 3] = nums[3] !== undefined ? Math.round(Number(nums[3]) * 255) : 255;
        }
        continue;
      }
      const clean = hex.replace('#', '');
      const r = parseInt(clean.slice(0, 2), 16) || 0;
      const g = parseInt(clean.slice(2, 4), 16) || 0;
      const b = parseInt(clean.slice(4, 6), 16) || 0;
      const a = clean.length >= 8 ? parseInt(clean.slice(6, 8), 16) : 255;
      const off = (y * w + x) * 4;
      img.data[off] = r;
      img.data[off + 1] = g;
      img.data[off + 2] = b;
      img.data[off + 3] = a;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL('image/png');
}

function rgbaBufferToScaledPreviewGrid(
  data: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  maxDim = 128
): (string | null)[][] {
  const scale = Math.min(1, maxDim / Math.max(1, srcW, srcH));
  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));
  if (scale === 1) {
    return rgbaBufferToPixelGrid(data, srcW, srcH).grid;
  }
  const out: (string | null)[][] = [];
  for (let y = 0; y < h; y++) {
    const sy = Math.min(srcH - 1, Math.floor((y / h) * srcH));
    const row: (string | null)[] = [];
    for (let x = 0; x < w; x++) {
      const sx = Math.min(srcW - 1, Math.floor((x / w) * srcW));
      const off = (sy * srcW + sx) * 4;
      const a = data[off + 3];
      if (a < 24) {
        row.push(null);
      } else {
        const hex = `#${data[off].toString(16).padStart(2, '0')}${data[off + 1]
          .toString(16)
          .padStart(2, '0')}${data[off + 2].toString(16).padStart(2, '0')}`;
        row.push(hex);
      }
    }
    out.push(row);
  }
  return out;
}

// =========================================================
// ANIMATED WEBP DECODER (via WebCodecs ImageDecoder when supported)
// =========================================================
async function tryDecodeAnimatedWebp(
  file: File
): Promise<{ width: number; height: number; frames: { rgba: Uint8ClampedArray; delayMs: number }[] } | null> {
  try {
    const WinAny = window as unknown as {
      ImageDecoder?: new (opts: { data: BufferSource; type: string }) => {
        tracks: { ready: Promise<void>; selectedTrack?: { frameCount: number } };
        decode: (opts: { frameIndex: number }) => Promise<{
          image: {
            displayWidth: number;
            displayHeight: number;
            duration?: number;
            close: () => void;
          };
        }>;
        close: () => void;
      };
    };
    if (!WinAny.ImageDecoder) return null;
    const buffer = await file.arrayBuffer();
    const decoder = new WinAny.ImageDecoder({
      data: buffer,
      type: file.type || 'image/webp',
    });
    await decoder.tracks.ready;
    const frameCount = decoder.tracks.selectedTrack?.frameCount || 1;
    if (frameCount <= 1) {
      decoder.close();
      return null;
    }

    const decodedFrames: { rgba: Uint8ClampedArray; delayMs: number }[] = [];
    let w = 64;
    let h = 64;
    const maxFrames = Math.min(frameCount, 120);
    for (let i = 0; i < maxFrames; i++) {
      const res = await decoder.decode({ frameIndex: i });
      const vf = res.image;
      w = vf.displayWidth || w;
      h = vf.displayHeight || h;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(vf as unknown as CanvasImageSource, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const durUs = vf.duration || 100000;
        const delayMs = Math.max(30, Math.min(2000, Math.round(durUs / 1000)));
        decodedFrames.push({ rgba: new Uint8ClampedArray(imgData.data), delayMs });
      }
      vf.close();
    }
    decoder.close();
    if (decodedFrames.length <= 1) return null;
    return { width: w, height: h, frames: decodedFrames };
  } catch {
    return null;
  }
}

// =========================================================
// FOREGROUND EXTRACTION HELPERS
// =========================================================
function buildForegroundMask(grid: (string | null)[][]): {
  w: number;
  h: number;
  mask: Uint8Array;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  fgCount: number;
} {
  const h = grid.length;
  const w = grid[0]?.length || 0;
  const mask = new Uint8Array(w * h);
  if (h === 0 || w === 0) {
    return { w, h, mask, minX: 0, maxX: 0, minY: 0, maxY: 0, fgCount: 0 };
  }

  let transparentCount = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!grid[y]?.[x]) transparentCount++;
    }
  }
  const useAlphaMask = transparentCount > w * h * 0.12;
  const cornerColors = [
    grid[0]?.[0],
    grid[0]?.[w - 1],
    grid[h - 1]?.[0],
    grid[h - 1]?.[w - 1],
  ].filter(Boolean) as string[];
  const bgColor = cornerColors[0] || null;

  let minX = w;
  let maxX = -1;
  let minY = h;
  let maxY = -1;
  let fgCount = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = grid[y]?.[x];
      const active = Boolean(c && (useAlphaMask || c !== bgColor));
      if (active) {
        mask[y * w + x] = 1;
        fgCount++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  return { w, h, mask, minX, maxX, minY, maxY, fgCount };
}

function generateSilhouetteMaskDataUrl(
  w: number,
  h: number,
  mask: Uint8Array
): { dataUrl: string; contour: { x: number; y: number }[] } {
  if (w <= 0 || h <= 0) return { dataUrl: '', contour: [] };
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { dataUrl: '', contour: [] };
  const img = ctx.createImageData(w, h);
  const contourLeft: { x: number; y: number }[] = [];
  const contourRight: { x: number; y: number }[] = [];

  for (let y = 0; y < h; y++) {
    let rowFirstX = -1;
    let rowLastX = -1;
    for (let x = 0; x < w; x++) {
      const active = mask[y * w + x] === 1;
      if (!active) continue;
      if (rowFirstX < 0) rowFirstX = x;
      rowLastX = x;
      const isEdge =
        x === 0 ||
        x === w - 1 ||
        y === 0 ||
        y === h - 1 ||
        mask[y * w + (x - 1)] === 0 ||
        mask[y * w + (x + 1)] === 0 ||
        mask[(y - 1) * w + x] === 0 ||
        mask[(y + 1) * w + x] === 0;
      const off = (y * w + x) * 4;
      if (isEdge) {
        img.data[off] = 56;
        img.data[off + 1] = 189;
        img.data[off + 2] = 248;
        img.data[off + 3] = 235;
      } else {
        img.data[off] = 14;
        img.data[off + 1] = 165;
        img.data[off + 2] = 233;
        img.data[off + 3] = 115;
      }
    }
    if (rowFirstX >= 0 && y % Math.max(1, Math.floor(h / 24)) === 0) {
      contourLeft.push({ x: rowFirstX / w, y: y / h });
      contourRight.unshift({ x: rowLastX / w, y: y / h });
    }
  }

  ctx.putImageData(img, 0, 0);
  return {
    dataUrl: canvas.toDataURL('image/png'),
    contour: [...contourLeft, ...contourRight],
  };
}

// =========================================================
// REFERENCE ANATOMICAL SILHOUETTE, LANDMARK & LAYER ANALYSIS
// =========================================================
export function analyzeReferenceFrameLandmarks(grid: (string | null)[][]): {
  landmarks: Partial<Record<ReferenceLandmarkId, { x: number; y: number }>>;
  sketchShapes: DummieSketchShape[];
  confidence: number;
} {
  const { w, h, mask, minX, maxX, minY, maxY, fgCount } = buildForegroundMask(grid);
  if (h === 0 || w === 0) {
    return { landmarks: {}, sketchShapes: [], confidence: 0 };
  }

  const isFg = (x: number, y: number): boolean => mask[y * w + x] === 1;

  const rowStats: { minX: number; maxX: number; sumX: number; count: number }[] = [];
  for (let y = 0; y < h; y++) {
    let rMin = w;
    let rMax = -1;
    let rSum = 0;
    let rCnt = 0;
    for (let x = 0; x < w; x++) {
      if (isFg(x, y)) {
        rCnt++;
        rSum += x;
        if (x < rMin) rMin = x;
        if (x > rMax) rMax = x;
      }
    }
    rowStats.push({ minX: rMin, maxX: rMax, sumX: rSum, count: rCnt });
  }

  if (fgCount < 6 || maxY <= minY || maxX < minX) {
    return {
      landmarks: {
        head: { x: 0.5, y: 0.16 },
        neck: { x: 0.5, y: 0.25 },
        chest: { x: 0.5, y: 0.35 },
        pelvis: { x: 0.5, y: 0.52 },
        shoulder_l: { x: 0.4, y: 0.3 },
        elbow_l: { x: 0.34, y: 0.43 },
        hand_l: { x: 0.31, y: 0.55 },
        shoulder_r: { x: 0.6, y: 0.3 },
        elbow_r: { x: 0.66, y: 0.43 },
        hand_r: { x: 0.69, y: 0.55 },
        hip_l: { x: 0.44, y: 0.54 },
        knee_l: { x: 0.42, y: 0.72 },
        foot_l: { x: 0.41, y: 0.9 },
        hip_r: { x: 0.56, y: 0.54 },
        knee_r: { x: 0.58, y: 0.72 },
        foot_r: { x: 0.59, y: 0.9 },
      },
      sketchShapes: [],
      confidence: 0.15,
    };
  }

  const bboxW = Math.max(1, maxX - minX + 1);
  const bboxH = Math.max(1, maxY - minY + 1);

  const sampleRegion = (t0: number, t1: number) => {
    const y0 = Math.max(minY, Math.floor(minY + bboxH * t0));
    const y1 = Math.min(maxY, Math.ceil(minY + bboxH * t1));
    let sumX = 0;
    let sumY = 0;
    let cnt = 0;
    let leftMost = maxX;
    let leftY = (y0 + y1) * 0.5;
    let rightMost = minX;
    let rightY = (y0 + y1) * 0.5;
    for (let y = y0; y <= y1; y++) {
      const rs = rowStats[y];
      if (!rs || rs.count === 0) continue;
      sumX += rs.sumX;
      sumY += y * rs.count;
      cnt += rs.count;
      if (rs.minX < leftMost) {
        leftMost = rs.minX;
        leftY = y;
      }
      if (rs.maxX > rightMost) {
        rightMost = rs.maxX;
        rightY = y;
      }
    }
    const cx = cnt > 0 ? sumX / cnt : minX + bboxW * 0.5;
    const cy = cnt > 0 ? sumY / cnt : (y0 + y1) * 0.5;
    return {
      cx: cx / w,
      cy: cy / h,
      leftX: leftMost / w,
      leftY: leftY / h,
      rightX: rightMost / w,
      rightY: rightY / h,
      widthNorm: Math.max(0.06, (rightMost - leftMost) / w),
    };
  };

  const headReg = sampleRegion(0.02, 0.2);
  const neckReg = sampleRegion(0.2, 0.27);
  const chestReg = sampleRegion(0.27, 0.44);
  const pelvisReg = sampleRegion(0.45, 0.58);
  const kneeReg = sampleRegion(0.64, 0.78);
  const footReg = sampleRegion(0.84, 0.99);

  // Split left/right lower-body mass around pelvis center for leg detection
  const splitLower = (t0: number, t1: number) => {
    const y0 = Math.max(minY, Math.floor(minY + bboxH * t0));
    const y1 = Math.min(maxY, Math.ceil(minY + bboxH * t1));
    const midPx = pelvisReg.cx * w;
    let lSumX = 0;
    let lSumY = 0;
    let lCnt = 0;
    let rSumX = 0;
    let rSumY = 0;
    let rCnt = 0;
    for (let y = y0; y <= y1; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (!isFg(x, y)) continue;
        if (x <= midPx) {
          lSumX += x;
          lSumY += y;
          lCnt++;
        } else {
          rSumX += x;
          rSumY += y;
          rCnt++;
        }
      }
    }
    return {
      lx: lCnt > 0 ? lSumX / lCnt / w : Math.max(0.05, pelvisReg.cx - 0.08),
      ly: lCnt > 0 ? lSumY / lCnt / h : ((y0 + y1) * 0.5) / h,
      rx: rCnt > 0 ? rSumX / rCnt / w : Math.min(0.95, pelvisReg.cx + 0.08),
      ry: rCnt > 0 ? rSumY / rCnt / h : ((y0 + y1) * 0.5) / h,
    };
  };

  const knees = splitLower(0.64, 0.78);
  const feet = splitLower(0.85, 0.99);

  const torsoHalfW = Math.max(0.06, Math.min(0.18, pelvisReg.widthNorm * 0.42));
  const shoulderL = { x: Math.max(0.04, chestReg.cx - torsoHalfW), y: chestReg.cy - 0.03 };
  const shoulderR = { x: Math.min(0.96, chestReg.cx + torsoHalfW), y: chestReg.cy - 0.03 };

  const armReachReg = sampleRegion(0.22, 0.6);
  const handL = {
    x: Math.min(shoulderL.x - 0.03, armReachReg.leftX),
    y: armReachReg.leftY,
  };
  const handR = {
    x: Math.max(shoulderR.x + 0.03, armReachReg.rightX),
    y: armReachReg.rightY,
  };
  const elbowL = {
    x: (shoulderL.x + handL.x) * 0.5,
    y: (shoulderL.y + handL.y) * 0.5 + 0.02,
  };
  const elbowR = {
    x: (shoulderR.x + handR.x) * 0.5,
    y: (shoulderR.y + handR.y) * 0.5 + 0.02,
  };

  const landmarks: Partial<Record<ReferenceLandmarkId, { x: number; y: number }>> = {
    head: { x: headReg.cx, y: headReg.cy },
    neck: { x: neckReg.cx, y: neckReg.cy },
    chest: { x: chestReg.cx, y: chestReg.cy },
    pelvis: { x: pelvisReg.cx, y: pelvisReg.cy },
    shoulder_l: shoulderL,
    elbow_l: elbowL,
    hand_l: handL,
    shoulder_r: shoulderR,
    elbow_r: elbowR,
    hand_r: handR,
    hip_l: { x: pelvisReg.cx - torsoHalfW * 0.55, y: pelvisReg.cy + 0.02 },
    knee_l: { x: knees.lx, y: kneeReg.cy },
    foot_l: { x: feet.lx, y: footReg.cy },
    hip_r: { x: pelvisReg.cx + torsoHalfW * 0.55, y: pelvisReg.cy + 0.02 },
    knee_r: { x: knees.rx, y: kneeReg.cy },
    foot_r: { x: feet.rx, y: footReg.cy },
  };

  const sketchShapes: DummieSketchShape[] = [];
  const density = fgCount / Math.max(1, bboxW * bboxH);
  const confidence = Math.max(0.45, Math.min(0.95, 0.55 + density * 0.45));

  return { landmarks, sketchShapes, confidence };
}

export function computeReferenceAnalysisData(
  grid: (string | null)[][],
  landmarks: Partial<Record<ReferenceLandmarkId, { x: number; y: number }>>,
  prevFrame?: MotionReferenceFrame | null,
  nextFrame?: MotionReferenceFrame | null,
  allFrames?: MotionReferenceFrame[]
): ReferenceAnalysisData {
  const { w, h, mask, minX, maxX, minY, maxY, fgCount } = buildForegroundMask(grid);
  const safeW = Math.max(1, w);
  const safeH = Math.max(1, h);
  const silhouetteBBox =
    fgCount > 0
      ? {
          minX: minX / safeW,
          minY: minY / safeH,
          maxX: (maxX + 1) / safeW,
          maxY: (maxY + 1) / safeH,
        }
      : { minX: 0.25, minY: 0.1, maxX: 0.75, maxY: 0.92 };

  const { dataUrl: silhouetteMaskDataUrl, contour: silhouetteContour } =
    generateSilhouetteMaskDataUrl(w, h, mask);

  const lm = landmarks;
  const head = lm.head || { x: 0.5, y: 0.16 };
  const chest = lm.chest || { x: 0.5, y: 0.35 };
  const pelvis = lm.pelvis || { x: 0.5, y: 0.52 };
  const shL = lm.shoulder_l || { x: chest.x - 0.1, y: chest.y - 0.02 };
  const shR = lm.shoulder_r || { x: chest.x + 0.1, y: chest.y - 0.02 };
  const elL = lm.elbow_l || { x: shL.x - 0.06, y: shL.y + 0.12 };
  const elR = lm.elbow_r || { x: shR.x + 0.06, y: shR.y + 0.12 };
  const hdL = lm.hand_l || { x: elL.x - 0.03, y: elL.y + 0.12 };
  const hdR = lm.hand_r || { x: elR.x + 0.03, y: elR.y + 0.12 };
  const hipL = lm.hip_l || { x: pelvis.x - 0.06, y: pelvis.y + 0.02 };
  const hipR = lm.hip_r || { x: pelvis.x + 0.06, y: pelvis.y + 0.02 };
  const knL = lm.knee_l || { x: hipL.x - 0.02, y: hipL.y + 0.18 };
  const knR = lm.knee_r || { x: hipR.x + 0.02, y: hipR.y + 0.18 };
  const ftL = lm.foot_l || { x: knL.x - 0.01, y: knL.y + 0.18 };
  const ftR = lm.foot_r || { x: knR.x + 0.01, y: knR.y + 0.18 };

  const spanH = Math.max(0.25, silhouetteBBox.maxY - silhouetteBBox.minY);
  const spanW = Math.max(0.12, silhouetteBBox.maxX - silhouetteBBox.minX);
  const segAngle = (a: { x: number; y: number }, b: { x: number; y: number }) =>
    (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI + 90;

  // Perspective Cues first so volumetric prisms reflect yaw/pitch foreshortening
  const shoulderTiltDeg = Math.round((Math.atan2(shR.y - shL.y, shR.x - shL.x) * 180) / Math.PI);
  const hipTiltDeg = Math.round((Math.atan2(hipR.y - hipL.y, hipR.x - hipL.x) * 180) / Math.PI);
  const shoulderSpan = Math.max(0.04, Math.hypot(shR.x - shL.x, shR.y - shL.y));
  const foreshorteningRatio = Math.max(0.25, Math.min(1.2, shoulderSpan / Math.max(0.12, spanH * 0.34)));
  const headOffsetBias = (head.x - pelvis.x) / Math.max(0.08, spanH * 0.25);
  const sideAsym = (shR.x - chest.x - (chest.x - shL.x)) / Math.max(0.05, shoulderSpan);
  const estimatedYawDeg = Math.max(
    -75,
    Math.min(75, Math.round((1 - Math.min(1, foreshorteningRatio)) * 62 * (headOffsetBias >= 0 ? 1 : -1) + sideAsym * 35))
  );
  const estimatedPitchDeg = Math.max(-35, Math.min(35, Math.round((shoulderTiltDeg - hipTiltDeg) * 0.45 + 6)));

  const yawSign = estimatedYawDeg >= 0 ? 1 : -1;
  const depthShiftX = (Math.abs(estimatedYawDeg) / 75) * 0.045 * -yawSign;
  const depthShiftY = (estimatedPitchDeg / 35) * -0.025;

  const makeOrientedCylinder = (
    id: string,
    label: string,
    a: { x: number; y: number },
    b: { x: number; y: number },
    rStart: number,
    rEnd: number,
    massWeight: number,
    color: string
  ): ReferenceBodyMassRegion => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.max(0.015, Math.hypot(dx, dy));
    const nx = -dy / len;
    const ny = dx / len;
    const c1 = { x: a.x + nx * rStart, y: a.y + ny * rStart };
    const c2 = { x: a.x - nx * rStart, y: a.y - ny * rStart };
    const c3 = { x: b.x - nx * rEnd, y: b.y - ny * rEnd };
    const c4 = { x: b.x + nx * rEnd, y: b.y + ny * rEnd };
    const capH = Math.min(rStart * 0.45, len * 0.22);
    const ux = dx / len;
    const uy = dy / len;
    return {
      id,
      label,
      shapeKind: 'cylinder',
      cx: (a.x + b.x) * 0.5,
      cy: (a.y + b.y) * 0.5,
      rx: Math.max(rStart, rEnd),
      ry: len * 0.5,
      angleDeg: segAngle(a, b),
      massWeight,
      color,
      corners: [c1, c2, c3, c4],
      topCapCorners: [
        c1,
        { x: a.x - ux * capH, y: a.y - uy * capH },
        c2,
        { x: a.x + ux * capH, y: a.y + uy * capH },
      ],
      axisFrom: a,
      axisTo: b,
    };
  };

  const makePrismBox = (
    id: string,
    label: string,
    shapeKind: 'prism' | 'box',
    topL: { x: number; y: number },
    topR: { x: number; y: number },
    botR: { x: number; y: number },
    botL: { x: number; y: number },
    massWeight: number,
    color: string
  ): ReferenceBodyMassRegion => {
    const corners = [topL, topR, botR, botL];
    const sideAnchorTop = yawSign >= 0 ? topL : topR;
    const sideAnchorBot = yawSign >= 0 ? botL : botR;
    const sideBackTop = { x: sideAnchorTop.x + depthShiftX, y: sideAnchorTop.y + depthShiftY };
    const sideBackBot = { x: sideAnchorBot.x + depthShiftX, y: sideAnchorBot.y + depthShiftY };
    const topOther = yawSign >= 0 ? topR : topL;
    const topOtherBack = { x: topOther.x + depthShiftX, y: topOther.y + depthShiftY };
    return {
      id,
      label,
      shapeKind,
      cx: (topL.x + topR.x + botR.x + botL.x) * 0.25,
      cy: (topL.y + topR.y + botR.y + botL.y) * 0.25,
      rx: Math.max(0.03, Math.abs(topR.x - topL.x) * 0.5),
      ry: Math.max(0.03, Math.abs(botL.y - topL.y) * 0.5),
      angleDeg: segAngle(pelvis, chest),
      massWeight,
      color,
      corners,
      sideFaceCorners: [sideAnchorTop, sideBackTop, sideBackBot, sideAnchorBot],
      topCapCorners: [topL, topR, topOtherBack, sideBackTop],
      axisFrom: { x: (topL.x + topR.x) * 0.5, y: (topL.y + topR.y) * 0.5 },
      axisTo: { x: (botL.x + botR.x) * 0.5, y: (botL.y + botR.y) * 0.5 },
    };
  };

  // Faceted Cranial Polygon (Loomis-inspired faceted head + jaw wedge)
  const headW = spanH * 0.072;
  const headH = spanH * 0.092;
  const headFacing = yawSign * (Math.abs(estimatedYawDeg) > 12 ? 0.35 : 0.12);
  const headCorners = [
    { x: head.x - headW * 0.72, y: head.y - headH * 0.78 },
    { x: head.x + headW * 0.72, y: head.y - headH * 0.78 },
    { x: head.x + headW * 0.96, y: head.y - headH * 0.12 },
    { x: head.x + headW * (0.62 + headFacing * 0.35), y: head.y + headH * 0.62 },
    { x: head.x + headW * headFacing * 0.5, y: head.y + headH * 0.96 },
    { x: head.x - headW * (0.62 - headFacing * 0.35), y: head.y + headH * 0.62 },
    { x: head.x - headW * 0.96, y: head.y - headH * 0.12 },
  ];
  const headMass: ReferenceBodyMassRegion = {
    id: 'mass-head',
    label: 'Polígono Craneal',
    shapeKind: 'polygon',
    cx: head.x,
    cy: head.y,
    rx: headW,
    ry: headH,
    angleDeg: segAngle(chest, head),
    massWeight: 1.2,
    color: '#facc15',
    corners: headCorners,
    axisFrom: { x: head.x - headW * 0.7, y: head.y - headH * 0.08 },
    axisTo: { x: head.x + headW * 0.7, y: head.y - headH * 0.08 },
  };

  // Ribcage Trapezoidal Prism (Shoulder line to waist)
  const waistMid = {
    x: chest.x + (pelvis.x - chest.x) * 0.62,
    y: chest.y + (pelvis.y - chest.y) * 0.62,
  };
  const ribTopHalf = Math.max(spanW * 0.2, Math.hypot(shR.x - shL.x, shR.y - shL.y) * 0.48);
  const ribBotHalf = ribTopHalf * 0.72;
  const ribSpineDx = chest.x - pelvis.x;
  const ribSpineDy = chest.y - pelvis.y;
  const ribLen = Math.max(0.05, Math.hypot(ribSpineDx, ribSpineDy));
  const ribPerpX = -ribSpineDy / ribLen;
  const ribPerpY = ribSpineDx / ribLen;
  const ribTopMid = {
    x: chest.x + (ribSpineDx / ribLen) * (ribLen * 0.24),
    y: chest.y + (ribSpineDy / ribLen) * (ribLen * 0.24),
  };
  const chestMass = makePrismBox(
    'mass-chest',
    'Prisma Torácico',
    'prism',
    { x: ribTopMid.x - ribPerpX * ribTopHalf, y: ribTopMid.y - ribPerpY * ribTopHalf },
    { x: ribTopMid.x + ribPerpX * ribTopHalf, y: ribTopMid.y + ribPerpY * ribTopHalf },
    { x: waistMid.x + ribPerpX * ribBotHalf, y: waistMid.y + ribPerpY * ribBotHalf },
    { x: waistMid.x - ribPerpX * ribBotHalf, y: waistMid.y - ribPerpY * ribBotHalf },
    2.5,
    '#4ade80'
  );

  // Pelvic Box Wedge
  const pelvHalfTop = ribBotHalf * 1.05;
  const pelvHalfBot = Math.max(spanW * 0.15, Math.abs(hipR.x - hipL.x) * 0.78);
  const pelvH = Math.max(0.05, spanH * 0.078);
  const pelvisMass = makePrismBox(
    'mass-pelvis',
    'Caja Pélvica',
    'box',
    { x: pelvis.x - pelvHalfTop, y: pelvis.y - pelvH * 0.55 },
    { x: pelvis.x + pelvHalfTop, y: pelvis.y - pelvH * 0.55 },
    { x: pelvis.x + pelvHalfBot, y: pelvis.y + pelvH * 0.55 },
    { x: pelvis.x - pelvHalfBot, y: pelvis.y + pelvH * 0.55 },
    2.2,
    '#22c55e'
  );

  // Hands & Feet Wedge Boxes
  const makeTipBox = (
    id: string,
    label: string,
    center: { x: number; y: number },
    wHalf: number,
    hHalf: number,
    color: string
  ): ReferenceBodyMassRegion => ({
    id,
    label,
    shapeKind: 'box',
    cx: center.x,
    cy: center.y,
    rx: wHalf,
    ry: hHalf,
    angleDeg: 0,
    massWeight: 0.28,
    color,
    corners: [
      { x: center.x - wHalf, y: center.y - hHalf },
      { x: center.x + wHalf, y: center.y - hHalf },
      { x: center.x + wHalf * 1.12, y: center.y + hHalf },
      { x: center.x - wHalf * 0.9, y: center.y + hHalf },
    ],
  });

  // Body Mass Volumes (Prisms, Polygons, Boxes, Simplified Cylinders)
  const bodyMassRegions: ReferenceBodyMassRegion[] = [
    headMass,
    chestMass,
    pelvisMass,
    makeOrientedCylinder('mass-arm-l', 'Cilindro Brazo I', shL, elL, spanH * 0.036, spanH * 0.029, 0.65, '#ef4444'),
    makeOrientedCylinder('mass-forearm-l', 'Cilindro Anteb. I', elL, hdL, spanH * 0.029, spanH * 0.021, 0.45, '#f87171'),
    makeOrientedCylinder('mass-arm-r', 'Cilindro Brazo D', shR, elR, spanH * 0.036, spanH * 0.029, 0.65, '#f97316'),
    makeOrientedCylinder('mass-forearm-r', 'Cilindro Anteb. D', elR, hdR, spanH * 0.029, spanH * 0.021, 0.45, '#fb923c'),
    makeOrientedCylinder('mass-thigh-l', 'Cilindro Muslo I', hipL, knL, spanH * 0.052, spanH * 0.038, 1.15, '#3b82f6'),
    makeOrientedCylinder('mass-calf-l', 'Cilindro Pierna I', knL, ftL, spanH * 0.038, spanH * 0.024, 0.75, '#60a5fa'),
    makeOrientedCylinder('mass-thigh-r', 'Cilindro Muslo D', hipR, knR, spanH * 0.052, spanH * 0.038, 1.15, '#06b6d4'),
    makeOrientedCylinder('mass-calf-r', 'Cilindro Pierna D', knR, ftR, spanH * 0.038, spanH * 0.024, 0.75, '#38bdf8'),
    makeTipBox('mass-foot-l', 'Bloque Pie I', ftL, spanH * 0.038, spanH * 0.018, '#1d4ed8'),
    makeTipBox('mass-foot-r', 'Bloque Pie D', ftR, spanH * 0.038, spanH * 0.018, '#0e7490'),
  ];

  // Center of Gravity weighted by anatomical masses
  let sumMass = 0;
  let cogX = 0;
  let cogY = 0;
  for (const r of bodyMassRegions) {
    sumMass += r.massWeight;
    cogX += r.cx * r.massWeight;
    cogY += r.cy * r.massWeight;
  }
  cogX /= Math.max(0.01, sumMass);
  cogY /= Math.max(0.01, sumMass);
  const groundY = Math.max(ftL.y, ftR.y, silhouetteBBox.maxY);
  const footMinX = Math.min(ftL.x, ftR.x) - 0.04;
  const footMaxX = Math.max(ftL.x, ftR.x) + 0.04;
  const stanceSpan = Math.max(0.06, footMaxX - footMinX);
  const weightBias = Math.max(
    -1,
    Math.min(1, ((cogX - (ftL.x + ftR.x) * 0.5) / stanceSpan) * 2)
  );

  // Motion Direction & Motion Points (trajectory markers)
  let dirDx = chest.x - pelvis.x + (hdR.x - chest.x) * 0.25;
  let dirDy = chest.y - pelvis.y;
  if (nextFrame?.landmarks.pelvis && prevFrame?.landmarks.pelvis) {
    dirDx = (nextFrame.landmarks.pelvis.x - prevFrame.landmarks.pelvis.x) * 1.4;
    dirDy = (nextFrame.landmarks.pelvis.y - prevFrame.landmarks.pelvis.y) * 1.4;
  } else if (nextFrame?.landmarks.pelvis) {
    dirDx = (nextFrame.landmarks.pelvis.x - pelvis.x) * 1.8;
    dirDy = (nextFrame.landmarks.pelvis.y - pelvis.y) * 1.8;
  } else if (prevFrame?.landmarks.pelvis) {
    dirDx = (pelvis.x - prevFrame.landmarks.pelvis.x) * 1.8;
    dirDy = (pelvis.y - prevFrame.landmarks.pelvis.y) * 1.8;
  }
  const mag = Math.hypot(dirDx, dirDy);
  const arcPoints = allFrames
    ? allFrames
        .map((f) => f.landmarks.pelvis || f.landmarks.chest)
        .filter((p): p is { x: number; y: number } => Boolean(p))
    : undefined;

  const motionPoints: { x: number; y: number; label: string; kind: 'origin' | 'key' | 'arc' | 'peak' }[] = [
    { x: cogX, y: cogY, label: 'CoG', kind: 'origin' },
    { x: hdR.x, y: hdR.y, label: 'Impulso D', kind: 'key' },
    { x: hdL.x, y: hdL.y, label: 'Impulso I', kind: 'key' },
  ];
  if (nextFrame?.landmarks.hand_r) {
    motionPoints.push({
      x: (hdR.x + nextFrame.landmarks.hand_r.x) * 0.5,
      y: (hdR.y + nextFrame.landmarks.hand_r.y) * 0.5,
      label: 'Arco D',
      kind: 'arc',
    });
  }
  if (nextFrame?.landmarks.foot_r) {
    motionPoints.push({
      x: (ftR.x + nextFrame.landmarks.foot_r.x) * 0.5,
      y: (ftR.y + nextFrame.landmarks.foot_r.y) * 0.5,
      label: 'Paso D',
      kind: 'arc',
    });
  }
  if (arcPoints && arcPoints.length > 1) {
    arcPoints.forEach((ap, i) => {
      motionPoints.push({
        x: ap.x,
        y: ap.y,
        label: `F${i + 1}`,
        kind: i === 0 || i === arcPoints.length - 1 ? 'key' : 'peak',
      });
    });
  }

  return {
    silhouetteBBox,
    silhouetteMaskDataUrl,
    silhouetteContour,
    bodyMassRegions,
    centerOfGravity: {
      x: cogX,
      y: cogY,
      groundY,
      footLeftX: ftL.x,
      footRightX: ftR.x,
      balanced: cogX >= footMinX && cogX <= footMaxX,
      weightBias,
    },
    motionDirection: {
      originX: cogX,
      originY: cogY,
      dx: dirDx,
      dy: dirDy,
      angleDeg: Math.round((Math.atan2(dirDy, dirDx) * 180) / Math.PI),
      magnitude: mag,
      arcPoints,
      motionPoints,
    },
    perspectiveCue: {
      horizonY: Math.max(0.15, Math.min(0.85, pelvis.y - 0.04)),
      shoulderTiltDeg,
      hipTiltDeg,
      estimatedYawDeg,
      estimatedPitchDeg,
      foreshorteningRatio: Number(foreshorteningRatio.toFixed(2)),
    },
  };
}

export function refreshSessionAnalysis(frames: MotionReferenceFrame[]): MotionReferenceFrame[] {
  return frames.map((fr, idx) => {
    const prev = idx > 0 ? frames[idx - 1] : null;
    const next = idx < frames.length - 1 ? frames[idx + 1] : null;
    const analysis = computeReferenceAnalysisData(fr.grid, fr.landmarks, prev, next, frames);
    return {
      ...fr,
      analysis,
      pose: fr.pose || buildDummiePoseFromReference({ ...fr, analysis }),
    };
  });
}

// =========================================================
// CONVERT REFERENCE LANDMARKS & SKETCH PRIMITIVES -> DUMMIE 2.5D POSE
// =========================================================
function angleFromSegmentDeg(
  from: { x: number; y: number } | undefined,
  to: { x: number; y: number } | undefined,
  restAngleDeg: number
): number {
  if (!from || !to) return 0;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.hypot(dx, dy) < 0.005) return 0;
  const rad = Math.atan2(dy, dx);
  const deg = (rad * 180) / Math.PI - restAngleDeg;
  let norm = deg;
  while (norm > 180) norm -= 360;
  while (norm < -180) norm += 360;
  return Math.round(norm);
}

export function buildDummiePoseFromReference(
  frame: MotionReferenceFrame,
  baseTemplate?: DummiePose
): DummiePose {
  const base = baseTemplate
    ? cloneDummiePose(baseTemplate)
    : createPresetDummiePose('idle');

  const lm: Partial<Record<ReferenceLandmarkId, { x: number; y: number }>> = {
    ...frame.landmarks,
  };

  // Incorporate user-drawn Manual Tools (Box, Volume/Circle, Cylinder, Line) AND Modo Boceto Freehand strokes
  for (const sk of frame.sketchShapes || []) {
    let x1 = sk.x1;
    let y1 = sk.y1;
    let x2 = sk.x2;
    let y2 = sk.y2;

    if (sk.type === 'freehand' && sk.points && sk.points.length >= 2) {
      x1 = sk.points[0].x;
      y1 = sk.points[0].y;
      x2 = sk.points[sk.points.length - 1].x;
      y2 = sk.points[sk.points.length - 1].y;
      let minPx = 1;
      let maxPx = 0;
      let minPy = 1;
      let maxPy = 0;
      for (const p of sk.points) {
        if (p.x < minPx) minPx = p.x;
        if (p.x > maxPx) maxPx = p.x;
        if (p.y < minPy) minPy = p.y;
        if (p.y > maxPy) maxPy = p.y;
      }
      // Circular freehand loop in head area -> refine head
      const loopDist = Math.hypot(x2 - x1, y2 - y1);
      const spanDiag = Math.hypot(maxPx - minPx, maxPy - minPy);
      if (spanDiag > 0.03 && loopDist < spanDiag * 0.45 && (minPy + maxPy) * 0.5 < 0.36) {
        lm.head = { x: (minPx + maxPx) * 0.5, y: (minPy + maxPy) * 0.5 };
        continue;
      }
    }

    const cx = (x1 + x2) * 0.5;
    const cy = (y1 + y2) * 0.5;
    if (sk.partHint === 'head' || ((sk.type === 'circle' || sk.type === 'volume') && cy < 0.36)) {
      lm.head = { x: cx, y: cy };
    } else if (sk.partHint === 'chest' || (sk.type === 'box' && cy >= 0.24 && cy <= 0.55)) {
      lm.chest = { x: cx, y: Math.min(y1, y2) + Math.abs(y2 - y1) * 0.32 };
      lm.pelvis = { x: cx, y: Math.max(y1, y2) };
    } else if (sk.type === 'line' || sk.type === 'cylinder' || sk.type === 'freehand') {
      const endY = Math.max(y1, y2);
      const startP = y1 <= y2 ? { x: x1, y: y1 } : { x: x2, y: y2 };
      const endP = y1 <= y2 ? { x: x2, y: y2 } : { x: x1, y: y1 };
      const pelvisX = lm.pelvis?.x ?? 0.5;
      // Near vertical center -> spine/torso axis hint
      if (Math.abs(cx - pelvisX) < 0.08 && startP.y < 0.35 && endP.y > 0.42) {
        lm.chest = startP;
        lm.pelvis = endP;
      } else if (endY < 0.64) {
        if (endP.x < pelvisX) {
          lm.shoulder_l = startP;
          lm.hand_l = endP;
          lm.elbow_l = { x: (startP.x + endP.x) * 0.5, y: (startP.y + endP.y) * 0.5 };
        } else {
          lm.shoulder_r = startP;
          lm.hand_r = endP;
          lm.elbow_r = { x: (startP.x + endP.x) * 0.5, y: (startP.y + endP.y) * 0.5 };
        }
      } else {
        if (endP.x < pelvisX) {
          lm.hip_l = startP;
          lm.foot_l = endP;
          lm.knee_l = { x: (startP.x + endP.x) * 0.5, y: (startP.y + endP.y) * 0.5 };
        } else {
          lm.hip_r = startP;
          lm.foot_r = endP;
          lm.knee_r = { x: (startP.x + endP.x) * 0.5, y: (startP.y + endP.y) * 0.5 };
        }
      }
    }
  }

  // Upward bones rest at -90 deg in screen coordinates; downward bones rest at +90 deg
  const spineAngle = angleFromSegmentDeg(lm.pelvis, lm.chest, -90);
  const neckAngle = angleFromSegmentDeg(lm.chest, lm.head, -90) - spineAngle;

  base.bones.abdomen.rz = Math.round(spineAngle * 0.45);
  base.bones.chest.rz = Math.round(spineAngle * 0.55);
  base.bones.neck.rz = Math.round(neckAngle * 0.5);
  base.bones.head.rz = Math.round(neckAngle * 0.5);

  const armLWorld = angleFromSegmentDeg(lm.shoulder_l, lm.elbow_l, 90);
  const forearmLWorld = angleFromSegmentDeg(lm.elbow_l, lm.hand_l, 90);
  base.bones.arm_l.rz = Math.round(armLWorld - spineAngle);
  base.bones.forearm_l.rz = Math.round(forearmLWorld - armLWorld);

  const armRWorld = angleFromSegmentDeg(lm.shoulder_r, lm.elbow_r, 90);
  const forearmRWorld = angleFromSegmentDeg(lm.elbow_r, lm.hand_r, 90);
  base.bones.arm_r.rz = Math.round(armRWorld - spineAngle);
  base.bones.forearm_r.rz = Math.round(forearmRWorld - armRWorld);

  const thighLWorld = angleFromSegmentDeg(lm.hip_l, lm.knee_l, 90);
  const calfLWorld = angleFromSegmentDeg(lm.knee_l, lm.foot_l, 90);
  base.bones.thigh_l.rz = Math.round(thighLWorld);
  base.bones.calf_l.rz = Math.round(calfLWorld - thighLWorld);

  const thighRWorld = angleFromSegmentDeg(lm.hip_r, lm.knee_r, 90);
  const calfRWorld = angleFromSegmentDeg(lm.knee_r, lm.foot_r, 90);
  base.bones.thigh_r.rz = Math.round(thighRWorld);
  base.bones.calf_r.rz = Math.round(calfRWorld - thighRWorld);

  // Root translation normalized relative to reference center
  if (lm.pelvis) {
    base.rootOffsetX = Math.max(-0.35, Math.min(0.35, Number(((lm.pelvis.x - 0.5) * 0.9).toFixed(3))));
    base.rootOffsetY = Math.max(-0.35, Math.min(0.35, Number(((lm.pelvis.y - 0.52) * 0.85).toFixed(3))));
  }

  // Foreshortening estimation when forearm/calf looks compressed relative to torso height
  const torsoSpan = Math.max(
    0.08,
    Math.hypot((lm.chest?.x ?? 0.5) - (lm.pelvis?.x ?? 0.5), (lm.chest?.y ?? 0.35) - (lm.pelvis?.y ?? 0.52))
  );
  const armSpanR = Math.hypot((lm.hand_r?.x ?? 0.65) - (lm.shoulder_r?.x ?? 0.58), (lm.hand_r?.y ?? 0.5) - (lm.shoulder_r?.y ?? 0.3));
  const armSpanL = Math.hypot((lm.hand_l?.x ?? 0.35) - (lm.shoulder_l?.x ?? 0.42), (lm.hand_l?.y ?? 0.5) - (lm.shoulder_l?.y ?? 0.3));
  if (armSpanR < torsoSpan * 0.95) {
    base.bones.arm_r.rx = -48;
    base.bones.arm_r.depthOffset = 0.25;
    base.bones.forearm_r.depthOffset = 0.45;
  }
  if (armSpanL < torsoSpan * 0.95) {
    base.bones.arm_l.rx = -42;
    base.bones.arm_l.depthOffset = 0.2;
  }

  // Apply estimated 2.5D perspective angle if perspective cue exists (clamped safely to 2.5D limits)
  if (frame.analysis?.perspectiveCue) {
    const yawCandidate = frame.analysis.perspectiveCue.estimatedYawDeg;
    const pitchCandidate = frame.analysis.perspectiveCue.estimatedPitchDeg;
    if (Math.abs(yawCandidate) > 8) {
      const clamped = clamp25DCameraAngles(
        yawCandidate,
        pitchCandidate,
        base.display.cameraRollDeg ?? 0
      );
      base.display.cameraYawDeg = clamped.yaw;
      base.display.cameraPitchDeg = clamped.pitch;
      base.display.viewPreset = 'custom';
    }
  }

  base.id = `dummie-ref-${frame.index + 1}-${Date.now()}`;
  base.name = `Ref #${frame.index + 1}`;
  base.presetId = 'custom';
  base.updatedAt = Date.now();
  return base;
}

// =========================================================
// MOTION SEQUENCE ANALYSIS & DUMMIE ADAPTATION (MOTION TRANSFER)
// =========================================================
export function analyzeMotionSequence(frames: MotionReferenceFrame[]): MotionFrameAnalysis[] {
  if (frames.length === 0) return [];

  // Determine global floor Y across sequence for ground contact detection
  let maxFootY = 0;
  for (const fr of frames) {
    const flY = fr.landmarks.foot_l?.y ?? 0;
    const frY = fr.landmarks.foot_r?.y ?? 0;
    const bboxMaxY = fr.analysis?.silhouetteBBox.maxY ?? 0;
    maxFootY = Math.max(maxFootY, flY, frY, bboxMaxY);
  }
  if (maxFootY <= 0.1) maxFootY = 0.9;

  const basePelvis = frames[0].landmarks.pelvis || { x: 0.5, y: 0.52 };
  let accumTimeMs = 0;

  const rawMetrics = frames.map((fr, idx) => {
    const delayMs = Math.max(30, fr.delayMs || 100);
    const timeMs = accumTimeMs;
    accumTimeMs += delayMs;

    const pelvis = fr.landmarks.pelvis || basePelvis;
    const dx = pelvis.x - basePelvis.x;
    const dy = pelvis.y - basePelvis.y;
    const cogX = fr.analysis?.centerOfGravity.x ?? pelvis.x;
    const cogY = fr.analysis?.centerOfGravity.y ?? pelvis.y;

    const fl = fr.landmarks.foot_l;
    const fRight = fr.landmarks.foot_r;
    const prev = idx > 0 ? frames[idx - 1] : null;

    const flSpeed =
      fl && prev?.landmarks.foot_l
        ? Math.hypot(fl.x - prev.landmarks.foot_l.x, fl.y - prev.landmarks.foot_l.y)
        : 0;
    const frSpeed =
      fRight && prev?.landmarks.foot_r
        ? Math.hypot(fRight.x - prev.landmarks.foot_r.x, fRight.y - prev.landmarks.foot_r.y)
        : 0;

    const groundContactLeft = Boolean(fl && maxFootY - fl.y < 0.065 && flSpeed < 0.07);
    const groundContactRight = Boolean(fRight && maxFootY - fRight.y < 0.065 && frSpeed < 0.07);

    let jointDelta = 0;
    if (prev) {
      const keys: ReferenceLandmarkId[] = [
        'head',
        'chest',
        'pelvis',
        'hand_l',
        'hand_r',
        'foot_l',
        'foot_r',
      ];
      for (const k of keys) {
        const a = prev.landmarks[k];
        const b = fr.landmarks[k];
        if (a && b) {
          jointDelta += Math.hypot(b.x - a.x, b.y - a.y);
        }
      }
    }
    const velocity = Number(((jointDelta / Math.max(0.03, delayMs / 1000)) * 0.4).toFixed(2));

    return {
      frameIndex: idx,
      timeMs,
      delayMs,
      displacementDx: Number(dx.toFixed(3)),
      displacementDy: Number(dy.toFixed(3)),
      cogX: Number(cogX.toFixed(3)),
      cogY: Number(cogY.toFixed(3)),
      groundContactLeft,
      groundContactRight,
      velocity,
    };
  });

  // Detect Key Poses: first, last, local velocity minima (holds/anticipation) or velocity/height peaks
  return rawMetrics.map((m, idx) => {
    let isKeyPose = idx === 0 || idx === rawMetrics.length - 1;
    let keyPoseReason: string | undefined =
      idx === 0
        ? 'Inicio'
        : idx === rawMetrics.length - 1
        ? 'Cierre'
        : undefined;

    if (!isKeyPose && idx > 0 && idx < rawMetrics.length - 1) {
      const prevV = rawMetrics[idx - 1].velocity;
      const nextV = rawMetrics[idx + 1].velocity;
      const prevDy = rawMetrics[idx - 1].displacementDy;
      const nextDy = rawMetrics[idx + 1].displacementDy;

      if (m.velocity >= prevV && m.velocity > nextV && m.velocity > 0.25) {
        isKeyPose = true;
        keyPoseReason = 'Pico de Velocidad';
      } else if (m.velocity < prevV && m.velocity <= nextV) {
        isKeyPose = true;
        keyPoseReason = 'Cambio / Pose Clave';
      } else if (m.displacementDy < prevDy && m.displacementDy < nextDy) {
        isKeyPose = true;
        keyPoseReason = 'Ápice Vertical';
      } else if (
        (m.groundContactLeft && !rawMetrics[idx - 1].groundContactLeft) ||
        (m.groundContactRight && !rawMetrics[idx - 1].groundContactRight)
      ) {
        isKeyPose = true;
        keyPoseReason = 'Contacto Suelo';
      }
    }

    return {
      ...m,
      isKeyPose,
      keyPoseReason,
    };
  });
}

function lerpShortestAngle(a: number, b: number, t: number): number {
  let diff = b - a;
  while (diff > 180) diff -= 360;
  while (diff < -180) diff += 360;
  return Math.round(a + diff * t);
}

export function adaptMotionSequenceToDummie(
  frames: MotionReferenceFrame[],
  motionAnalysis: MotionFrameAnalysis[],
  mode: MotionTransferAdaptationMode,
  baseCharacterPose: DummiePose,
  options?: Partial<MotionTransferOptions>
): DummiePose[] {
  if (frames.length === 0) return [];
  const rawPoses = frames.map((fr) =>
    fr.pose ? cloneDummiePose(fr.pose) : buildDummiePoseFromReference(fr, baseCharacterPose)
  );

  return rawPoses.map((rawPose, idx) => {
    const out = cloneDummiePose(baseCharacterPose);
    const meta = motionAnalysis[idx];
    const prevRaw = idx > 0 ? rawPoses[idx - 1] : rawPose;
    const nextRaw = idx < rawPoses.length - 1 ? rawPoses[idx + 1] : rawPose;

    const blendStrength = mode === 'free' ? 0.72 : mode === 'adapted' ? 0.94 : 1.0;

    for (const boneId of Object.keys(out.bones)) {
      const targetB = rawPose.bones[boneId];
      const baseB = out.bones[boneId];
      if (!targetB || !baseB) continue;

      let targetRx = targetB.rx;
      let targetRy = targetB.ry;
      let targetRz = targetB.rz;

      // In 'adapted' mode, smooth micro-jitter across neighbor frames while keeping key poses crisp
      if (mode === 'adapted' && !meta?.isKeyPose && prevRaw.bones[boneId] && nextRaw.bones[boneId]) {
        targetRz = Math.round(
          prevRaw.bones[boneId].rz * 0.2 + targetB.rz * 0.6 + nextRaw.bones[boneId].rz * 0.2
        );
        targetRx = Math.round(
          prevRaw.bones[boneId].rx * 0.2 + targetB.rx * 0.6 + nextRaw.bones[boneId].rx * 0.2
        );
      }

      baseB.rx = lerpShortestAngle(baseB.rx, targetRx, blendStrength);
      baseB.ry = lerpShortestAngle(baseB.ry, targetRy, blendStrength);
      baseB.rz = lerpShortestAngle(baseB.rz, targetRz, blendStrength);
      baseB.depthOffset =
        baseB.depthOffset + (targetB.depthOffset - baseB.depthOffset) * blendStrength;
      baseB.foreshorten =
        baseB.foreshorten + (targetB.foreshorten - baseB.foreshorten) * blendStrength;
    }

    // Root displacement & ground contact stabilization
    const preserveDisp = options?.preserveRootDisplacement !== false;
    if (preserveDisp && meta) {
      const dispScale = mode === 'free' ? 0.5 : mode === 'adapted' ? 0.85 : 1.0;
      out.rootOffsetX = Number(
        Math.max(-0.4, Math.min(0.4, baseCharacterPose.rootOffsetX + meta.displacementDx * dispScale)).toFixed(3)
      );
      out.rootOffsetY = Number(
        Math.max(-0.4, Math.min(0.4, baseCharacterPose.rootOffsetY + meta.displacementDy * dispScale)).toFixed(3)
      );
    }

    if (options?.preserveContacts !== false && meta && (meta.groundContactLeft || meta.groundContactRight) && mode !== 'exact') {
      // Gently anchor vertical jitter when a foot is planted on the floor
      out.rootOffsetY = Number((out.rootOffsetY * 0.7 + baseCharacterPose.rootOffsetY * 0.3).toFixed(3));
    }

    out.id = `motion-xfer-${idx + 1}-${Date.now()}`;
    out.name = `${options?.layerNamePrefix || 'Mov'} #${idx + 1}`;
    out.presetId = 'custom';
    out.updatedAt = Date.now();
    return out;
  });
}

// =========================================================
// FILE IMPORTERS FOR MOTION REFERENCES (PNG, WEBP, GIF, JPG, SPRITESHEET, SEQUENCE)
// =========================================================
export async function importMotionReferenceFiles(
  files: File[],
  preferredMode?: MotionReferenceSourceMode
): Promise<ImportedReferenceSession> {
  if (files.length === 0) {
    throw new Error('No se seleccionaron archivos de referencia.');
  }

  // Multiple image files -> Sequence
  if (files.length > 1 || preferredMode === 'png_sequence') {
    const rawFrames: MotionReferenceFrame[] = [];
    let w = 64;
    let h = 64;
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const rgba = await decodeAnyRasterFileToRgba(f);
      if (i === 0) {
        w = rgba.width;
        h = rgba.height;
      }
      const grid = rgbaBufferToScaledPreviewGrid(rgba.data, rgba.width, rgba.height, 128);
      const analysisLandmarks = analyzeReferenceFrameLandmarks(grid);
      const refFrame: MotionReferenceFrame = {
        id: `ref-seq-${Date.now()}-${i}`,
        index: i,
        delayMs: 100,
        width: grid[0]?.length || rgba.width,
        height: grid.length || rgba.height,
        dataUrl: rgbaToDataUrl(rgba, 256),
        grid,
        landmarks: analysisLandmarks.landmarks,
        sketchShapes: analysisLandmarks.sketchShapes,
        confidence: analysisLandmarks.confidence,
      };
      rawFrames.push(refFrame);
    }

    const frames = refreshSessionAnalysis(rawFrames);
    return {
      sourceName: files.length > 1 ? `${files[0].name} (+${files.length - 1})` : files[0].name,
      mode: 'png_sequence',
      width: w,
      height: h,
      gridCols: files.length,
      gridRows: 1,
      marginX: 0,
      marginY: 0,
      spacingX: 0,
      spacingY: 0,
      frames,
    };
  }

  const file = files[0];
  const lower = file.name.toLowerCase();

  // Animated GIF
  if (lower.endsWith('.gif') || preferredMode === 'gif') {
    if (lower.endsWith('.webp')) {
      const animWebp = await tryDecodeAnimatedWebp(file);
      if (animWebp) {
        const rawFrames: MotionReferenceFrame[] = animWebp.frames.map((wf, i) => {
          const grid = rgbaBufferToScaledPreviewGrid(wf.rgba, animWebp.width, animWebp.height, 128);
          const dataUrl = pixelGridToDataUrl(grid);
          const lmRes = analyzeReferenceFrameLandmarks(grid);
          return {
            id: `ref-webp-${Date.now()}-${i}`,
            index: i,
            delayMs: wf.delayMs,
            width: grid[0]?.length || animWebp.width,
            height: grid.length || animWebp.height,
            dataUrl,
            grid,
            landmarks: lmRes.landmarks,
            sketchShapes: lmRes.sketchShapes,
            confidence: lmRes.confidence,
          };
        });
        const frames = refreshSessionAnalysis(rawFrames);
        return {
          sourceName: file.name,
          mode: 'gif',
          width: animWebp.width,
          height: animWebp.height,
          gridCols: frames.length,
          gridRows: 1,
          marginX: 0,
          marginY: 0,
          spacingX: 0,
          spacingY: 0,
          frames,
        };
      }
    }

    if (lower.endsWith('.gif')) {
      const buf = await file.arrayBuffer();
      const gif = decodeAnimatedGif(buf);
      const rawFrames: MotionReferenceFrame[] = gif.frames.map((gf, i) => {
        const grid = rgbaBufferToScaledPreviewGrid(gf.rgba, gif.width, gif.height, 128);
        const dataUrl = pixelGridToDataUrl(grid);
        const lmRes = analyzeReferenceFrameLandmarks(grid);
        return {
          id: `ref-gif-${Date.now()}-${i}`,
          index: i,
          delayMs: gf.delayMs || 100,
          width: grid[0]?.length || gif.width,
          height: grid.length || gif.height,
          dataUrl,
          grid,
          landmarks: lmRes.landmarks,
          sketchShapes: lmRes.sketchShapes,
          confidence: lmRes.confidence,
        };
      });
      const frames = refreshSessionAnalysis(rawFrames);
      return {
        sourceName: file.name,
        mode: 'gif',
        width: gif.width,
        height: gif.height,
        gridCols: frames.length,
        gridRows: 1,
        marginX: 0,
        marginY: 0,
        spacingX: 0,
        spacingY: 0,
        frames,
      };
    }
  }

  // Animated WebP auto-detection when user drops a .webp without forcing single_frame
  if (lower.endsWith('.webp') && preferredMode !== 'single_frame' && preferredMode !== 'spritesheet') {
    const animWebp = await tryDecodeAnimatedWebp(file);
    if (animWebp) {
      const rawFrames: MotionReferenceFrame[] = animWebp.frames.map((wf, i) => {
        const grid = rgbaBufferToScaledPreviewGrid(wf.rgba, animWebp.width, animWebp.height, 128);
        const dataUrl = pixelGridToDataUrl(grid);
        const lmRes = analyzeReferenceFrameLandmarks(grid);
        return {
          id: `ref-webp-${Date.now()}-${i}`,
          index: i,
          delayMs: wf.delayMs,
          width: grid[0]?.length || animWebp.width,
          height: grid.length || animWebp.height,
          dataUrl,
          grid,
          landmarks: lmRes.landmarks,
          sketchShapes: lmRes.sketchShapes,
          confidence: lmRes.confidence,
        };
      });
      const frames = refreshSessionAnalysis(rawFrames);
      return {
        sourceName: file.name,
        mode: 'gif',
        width: animWebp.width,
        height: animWebp.height,
        gridCols: frames.length,
        gridRows: 1,
        marginX: 0,
        marginY: 0,
        spacingX: 0,
        spacingY: 0,
        frames,
      };
    }
  }

  // Decode PNG/WEBP/JPG/JPEG
  const rawImage = await decodeAnyRasterFileToRgba(file);
  const rawImageDataUrl = rgbaToDataUrl(rawImage, 1024);
  const candidate = detectSpritesheetCandidate(file.name, rawImage.width, rawImage.height);
  const shouldSliceSpritesheet =
    preferredMode === 'spritesheet' || (preferredMode !== 'single_frame' && candidate.isCandidate);

  if (shouldSliceSpritesheet) {
    const cols = Math.max(1, candidate.suggestedCols || 4);
    const rows = Math.max(1, candidate.suggestedRows || 1);
    const spritesheetGrid = candidate.isCandidate
      ? buildSpritesheetManualGrid(rawImage, cols, rows, 0, 0, 0, 0)
      : autoDetectSpritesheetFrames(rawImage, undefined, 'auto', 4);
    const frames = extractConfirmedFramesFromManualGrid(rawImage, spritesheetGrid, file.name);
    return {
      sourceName: file.name,
      mode: 'spritesheet',
      width: rawImage.width,
      height: rawImage.height,
      rawImage,
      rawImageDataUrl,
      gridCols: cols,
      gridRows: rows,
      marginX: 0,
      marginY: 0,
      spacingX: 0,
      spacingY: 0,
      spritesheetGrid,
      groups: [],
      frames,
    };
  }

  // Single Frame (PNG/JPG/JPEG/WEBP)
  const grid = rgbaBufferToScaledPreviewGrid(rawImage.data, rawImage.width, rawImage.height, 128);
  const lmRes = analyzeReferenceFrameLandmarks(grid);
  const rawSingle: MotionReferenceFrame = {
    id: `ref-single-${Date.now()}`,
    name: file.name,
    index: 0,
    delayMs: 100,
    width: grid[0]?.length || rawImage.width,
    height: grid.length || rawImage.height,
    dataUrl: rgbaToDataUrl(rawImage, 512),
    grid,
    landmarks: lmRes.landmarks,
    sketchShapes: lmRes.sketchShapes,
    manualTags: [],
    confidence: lmRes.confidence,
  };
  const frames = refreshSessionAnalysis([rawSingle]);

  return {
    sourceName: file.name,
    mode: 'single_frame',
    width: rawImage.width,
    height: rawImage.height,
    rawImage,
    rawImageDataUrl,
    gridCols: 1,
    gridRows: 1,
    marginX: 0,
    marginY: 0,
    spacingX: 0,
    spacingY: 0,
    groups: [],
    frames,
  };
}

export async function createReferenceFrameFromImageFile(
  file: File,
  indexHint = 0
): Promise<MotionReferenceFrame> {
  const rgba = await decodeAnyRasterFileToRgba(file);
  const grid = rgbaBufferToScaledPreviewGrid(rgba.data, rgba.width, rgba.height, 128);
  const lmRes = analyzeReferenceFrameLandmarks(grid);
  const base: MotionReferenceFrame = {
    id: `ref-ins-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    name: file.name,
    index: indexHint,
    delayMs: 100,
    width: grid[0]?.length || rgba.width,
    height: grid.length || rgba.height,
    dataUrl: rgbaToDataUrl(rgba, 256),
    grid,
    landmarks: lmRes.landmarks,
    sketchShapes: lmRes.sketchShapes,
    manualTags: [],
    confidence: lmRes.confidence,
  };
  return refreshSessionAnalysis([base])[0];
}

// =========================================================
// ADVANCED SPRITESHEET MANUAL DIVIDERS & INDIVIDUAL CELLS
// =========================================================
function sliceRgbaRegion(
  rawImage: DecodedRgbaImage,
  rx: number,
  ry: number,
  rw: number,
  rh: number
): { grid: (string | null)[][]; dataUrl: string; hasContent: boolean } {
  const w = Math.max(1, Math.floor(rw));
  const h = Math.max(1, Math.floor(rh));
  const sx0 = Math.max(0, Math.min(rawImage.width - 1, Math.floor(rx)));
  const sy0 = Math.max(0, Math.min(rawImage.height - 1, Math.floor(ry)));
  const buf = new Uint8ClampedArray(w * h * 4);
  let nonEmpty = 0;

  for (let y = 0; y < h; y++) {
    const sy = sy0 + y;
    if (sy >= rawImage.height) break;
    for (let x = 0; x < w; x++) {
      const sx = sx0 + x;
      if (sx >= rawImage.width) break;
      const srcOff = (sy * rawImage.width + sx) * 4;
      const dstOff = (y * w + x) * 4;
      const a = rawImage.data[srcOff + 3];
      buf[dstOff] = rawImage.data[srcOff];
      buf[dstOff + 1] = rawImage.data[srcOff + 1];
      buf[dstOff + 2] = rawImage.data[srcOff + 2];
      buf[dstOff + 3] = a;
      if (a >= 24) nonEmpty++;
    }
  }

  const grid = rgbaBufferToScaledPreviewGrid(buf, w, h, 128);
  const dataUrl = rgbaToDataUrl({ width: w, height: h, data: buf, hasTransparency: nonEmpty < w * h }, 256);
  return { grid, dataUrl, hasContent: nonEmpty >= 4 };
}

export function buildSpritesheetManualGrid(
  rawImage: DecodedRgbaImage,
  cols: number,
  rows: number,
  marginX = 0,
  marginY = 0,
  spacingX = 0,
  spacingY = 0
): SpritesheetManualGrid {
  const safeCols = Math.max(1, Math.min(48, Math.floor(cols)));
  const safeRows = Math.max(1, Math.min(48, Math.floor(rows)));
  const mX = Math.max(0, Math.floor(marginX));
  const mY = Math.max(0, Math.floor(marginY));
  const sX = Math.max(0, Math.floor(spacingX));
  const sY = Math.max(0, Math.floor(spacingY));

  const usableW = Math.max(1, rawImage.width - mX * 2 - sX * (safeCols - 1));
  const usableH = Math.max(1, rawImage.height - mY * 2 - sY * (safeRows - 1));
  const cellW = Math.max(2, Math.floor(usableW / safeCols));
  const cellH = Math.max(2, Math.floor(usableH / safeRows));

  const colDividers: number[] = [mX];
  for (let c = 1; c < safeCols; c++) {
    colDividers.push(Math.min(rawImage.width, mX + c * (cellW + sX)));
  }
  colDividers.push(Math.min(rawImage.width, mX + safeCols * cellW + (safeCols - 1) * sX));

  const rowDividers: number[] = [mY];
  for (let r = 1; r < safeRows; r++) {
    rowDividers.push(Math.min(rawImage.height, mY + r * (cellH + sY)));
  }
  rowDividers.push(Math.min(rawImage.height, mY + safeRows * cellH + (safeRows - 1) * sY));

  return rebuildCellsFromDividers(rawImage, colDividers, rowDividers, undefined, sX, sY);
}

export function rebuildCellsFromDividers(
  rawImage: DecodedRgbaImage,
  colDividers: number[],
  rowDividers: number[],
  prevCells?: SpritesheetCellConfig[],
  spacingX = 0,
  spacingY = 0
): SpritesheetManualGrid {
  const sortedCols = [...colDividers]
    .map((v) => Math.max(0, Math.min(rawImage.width, Math.round(v))))
    .sort((a, b) => a - b);
  const sortedRows = [...rowDividers]
    .map((v) => Math.max(0, Math.min(rawImage.height, Math.round(v))))
    .sort((a, b) => a - b);

  const uniqueCols = sortedCols.filter((v, i) => i === 0 || v - sortedCols[i - 1] >= 2);
  const uniqueRows = sortedRows.filter((v, i) => i === 0 || v - sortedRows[i - 1] >= 2);
  if (uniqueCols.length < 2) uniqueCols.splice(0, uniqueCols.length, 0, rawImage.width);
  if (uniqueRows.length < 2) uniqueRows.splice(0, uniqueRows.length, 0, rawImage.height);

  const cells: SpritesheetCellConfig[] = [];
  let seq = 1;
  for (let r = 0; r < uniqueRows.length - 1; r++) {
    for (let c = 0; c < uniqueCols.length - 1; c++) {
      const x = uniqueCols[c];
      const y = uniqueRows[r];
      const nextX = uniqueCols[c + 1] - (c < uniqueCols.length - 2 ? spacingX : 0);
      const nextY = uniqueRows[r + 1] - (r < uniqueRows.length - 2 ? spacingY : 0);
      const width = Math.max(2, nextX - x);
      const height = Math.max(2, nextY - y);
      const prev = prevCells?.find((pc) => pc.row === r && pc.col === c);
      const sliced = sliceRgbaRegion(rawImage, x, y, width, height);
      cells.push({
        id: prev?.id || `cell-${r}-${c}`,
        row: r,
        col: c,
        rowSpan: 1,
        colSpan: 1,
        x,
        y,
        width,
        height,
        name: prev?.name || `Sprite_${seq}`,
        status: prev?.status || (sliced.hasContent ? 'keep' : 'ignore'),
        previewDataUrl: sliced.dataUrl,
      });
      seq++;
    }
  }

  const rawImgLocked = (prevCells || []).filter((pc) => pc.locked);
  const finalCells: SpritesheetCellConfig[] = [...rawImgLocked];
  for (const c of cells) {
    const overlapsLocked = rawImgLocked.some((lc) => {
      const cx = c.x + c.width * 0.5;
      const cy = c.y + c.height * 0.5;
      return cx >= lc.x && cx <= lc.x + lc.width && cy >= lc.y && cy <= lc.y + lc.height;
    });
    if (!overlapsLocked) finalCells.push(c);
  }
  finalCells.forEach((c, idx) => {
    c.orderIndex = idx + 1;
  });

  return {
    colDividers: uniqueCols,
    rowDividers: uniqueRows,
    cells: finalCells,
    slicingMode: 'grid',
  };
}

export function updateSpritesheetDivider(
  rawImage: DecodedRgbaImage,
  grid: SpritesheetManualGrid,
  axis: 'col' | 'row',
  dividerIndex: number,
  nextPx: number
): SpritesheetManualGrid {
  const arr = axis === 'col' ? [...grid.colDividers] : [...grid.rowDividers];
  const maxDim = axis === 'col' ? rawImage.width : rawImage.height;
  const minBound = dividerIndex === 0 ? 0 : arr[dividerIndex - 1] + 4;
  const maxBound = dividerIndex === arr.length - 1 ? maxDim : arr[dividerIndex + 1] - 4;
  arr[dividerIndex] = Math.max(minBound, Math.min(maxBound, Math.round(nextPx)));
  const rebuilt = rebuildCellsFromDividers(
    rawImage,
    axis === 'col' ? arr : grid.colDividers,
    axis === 'row' ? arr : grid.rowDividers,
    grid.cells
  );
  return { ...rebuilt, detectedRegions: grid.detectedRegions };
}

export function insertSpritesheetDivider(
  rawImage: DecodedRgbaImage,
  grid: SpritesheetManualGrid,
  axis: 'col' | 'row',
  atPx: number
): SpritesheetManualGrid {
  const arr = axis === 'col' ? [...grid.colDividers] : [...grid.rowDividers];
  const clamped = Math.max(
    2,
    Math.min((axis === 'col' ? rawImage.width : rawImage.height) - 2, Math.round(atPx))
  );
  if (arr.some((v) => Math.abs(v - clamped) < 4)) return grid;
  arr.push(clamped);
  arr.sort((a, b) => a - b);
  const rebuilt = rebuildCellsFromDividers(
    rawImage,
    axis === 'col' ? arr : grid.colDividers,
    axis === 'row' ? arr : grid.rowDividers,
    grid.cells
  );
  return { ...rebuilt, detectedRegions: grid.detectedRegions };
}

export function removeSpritesheetDivider(
  rawImage: DecodedRgbaImage,
  grid: SpritesheetManualGrid,
  axis: 'col' | 'row',
  dividerIndex: number
): SpritesheetManualGrid {
  const arr = axis === 'col' ? [...grid.colDividers] : [...grid.rowDividers];
  if (arr.length <= 2 || dividerIndex <= 0 || dividerIndex >= arr.length - 1) return grid;
  arr.splice(dividerIndex, 1);
  const rebuilt = rebuildCellsFromDividers(
    rawImage,
    axis === 'col' ? arr : grid.colDividers,
    axis === 'row' ? arr : grid.rowDividers,
    grid.cells
  );
  return { ...rebuilt, detectedRegions: grid.detectedRegions };
}

export function mergeSpritesheetCells(
  rawImage: DecodedRgbaImage,
  grid: SpritesheetManualGrid,
  selectedIds: string[]
): SpritesheetManualGrid {
  const targets = grid.cells.filter(
    (c) => selectedIds.includes(c.id) && c.status !== 'deleted' && !c.locked
  );
  if (targets.length < 2) return grid;
  const minX = Math.min(...targets.map((t) => t.x));
  const minY = Math.min(...targets.map((t) => t.y));
  const maxX = Math.max(...targets.map((t) => t.x + t.width));
  const maxY = Math.max(...targets.map((t) => t.y + t.height));
  const width = Math.max(2, maxX - minX);
  const height = Math.max(2, maxY - minY);
  const sliced = sliceRgbaRegion(rawImage, minX, minY, width, height);
  const first = targets[0];

  const mergedCell: SpritesheetCellConfig = {
    id: `cell-m-${Date.now()}`,
    row: Math.min(...targets.map((t) => t.row)),
    col: Math.min(...targets.map((t) => t.col)),
    rowSpan:
      Math.max(...targets.map((t) => t.row + t.rowSpan)) -
      Math.min(...targets.map((t) => t.row)),
    colSpan:
      Math.max(...targets.map((t) => t.col + t.colSpan)) -
      Math.min(...targets.map((t) => t.col)),
    x: minX,
    y: minY,
    width,
    height,
    name: first.name,
    status: 'keep',
    locked: false,
    source: 'manual',
    previewDataUrl: sliced.dataUrl,
  };

  const targetIds = new Set(targets.map((t) => t.id));
  const remaining = grid.cells.filter((c) => !targetIds.has(c.id));
  remaining.push(mergedCell);
  remaining.sort((a, b) => a.y - b.y || a.x - b.x);
  remaining.forEach((c, idx) => {
    c.orderIndex = idx + 1;
  });
  return { ...grid, cells: remaining };
}

export function splitSpritesheetCell(
  rawImage: DecodedRgbaImage,
  grid: SpritesheetManualGrid,
  cellId: string,
  axis: 'vertical' | 'horizontal'
): SpritesheetManualGrid {
  const target = grid.cells.find((c) => c.id === cellId);
  if (!target || target.locked) return grid;
  if (axis === 'vertical' && target.width < 6) return grid;
  if (axis === 'horizontal' && target.height < 6) return grid;

  const firstRect =
    axis === 'vertical'
      ? { x: target.x, y: target.y, width: Math.floor(target.width / 2), height: target.height }
      : { x: target.x, y: target.y, width: target.width, height: Math.floor(target.height / 2) };
  const secondRect =
    axis === 'vertical'
      ? {
          x: target.x + firstRect.width,
          y: target.y,
          width: target.width - firstRect.width,
          height: target.height,
        }
      : {
          x: target.x,
          y: target.y + firstRect.height,
          width: target.width,
          height: target.height - firstRect.height,
        };

  const s1 = sliceRgbaRegion(rawImage, firstRect.x, firstRect.y, firstRect.width, firstRect.height);
  const s2 = sliceRgbaRegion(rawImage, secondRect.x, secondRect.y, secondRect.width, secondRect.height);

  const c1: SpritesheetCellConfig = {
    ...target,
    id: `${target.id}_a`,
    ...firstRect,
    name: `${target.name}_A`,
    previewDataUrl: s1.dataUrl,
    status: s1.hasContent ? 'keep' : 'ignore',
    source: 'manual',
  };
  const c2: SpritesheetCellConfig = {
    ...target,
    id: `${target.id}_b`,
    ...secondRect,
    name: `${target.name}_B`,
    previewDataUrl: s2.dataUrl,
    status: s2.hasContent ? 'keep' : 'ignore',
    source: 'manual',
  };

  const nextCells = grid.cells.flatMap((c) => (c.id === cellId ? [c1, c2] : [c]));
  nextCells.forEach((c, idx) => {
    c.orderIndex = idx + 1;
  });
  return { ...grid, cells: nextCells };
}

// =========================================================
// AUTO-DETECTION, SILHOUETTE SEPARATION & INDEPENDENT BOXES
// =========================================================
export function buildSpritesheetForegroundMask(rawImage: DecodedRgbaImage): Uint8Array {
  const w = rawImage.width;
  const h = rawImage.height;
  const total = w * h;
  const mask = new Uint8Array(total);
  const data = rawImage.data;
  if (!data || data.length < total * 4) return mask;

  let transparentCount = 0;
  const sampleStep = Math.max(1, Math.floor(total / 2500));
  let sampled = 0;
  for (let i = 0; i < total; i += sampleStep) {
    sampled++;
    if (data[i * 4 + 3] < 24) transparentCount++;
  }

  // Standard transparent PNG / GIF / WEBP spritesheet
  if (rawImage.hasTransparency || transparentCount > sampled * 0.015) {
    for (let i = 0; i < total; i++) {
      if (data[i * 4 + 3] >= 24) mask[i] = 1;
    }
    return mask;
  }

  // Opaque spritesheet (e.g. solid magenta/green/black/white backdrop): sample border color
  const bins = new Map<string, { count: number; r: number; g: number; b: number }>();
  const recordSample = (x: number, y: number) => {
    const off = (y * w + x) * 4;
    const r = data[off];
    const g = data[off + 1];
    const b = data[off + 2];
    const key = `${r >> 3},${g >> 3},${b >> 3}`;
    const entry = bins.get(key);
    if (entry) entry.count++;
    else bins.set(key, { count: 1, r, g, b });
  };
  const stepX = Math.max(1, Math.floor(w / 64));
  const stepY = Math.max(1, Math.floor(h / 64));
  for (let x = 0; x < w; x += stepX) {
    recordSample(x, 0);
    recordSample(x, h - 1);
  }
  for (let y = 0; y < h; y += stepY) {
    recordSample(0, y);
    recordSample(w - 1, y);
  }
  let best: { count: number; r: number; g: number; b: number } | null = null;
  let totalBorder = 0;
  for (const entry of bins.values()) {
    totalBorder += entry.count;
    if (!best || entry.count > best.count) best = entry;
  }
  if (!best || best.count < totalBorder * 0.28) {
    mask.fill(1);
    return mask;
  }

  const tolSq = 24 * 24 * 3;
  for (let i = 0; i < total; i++) {
    const off = i * 4;
    const dr = data[off] - best.r;
    const dg = data[off + 1] - best.g;
    const db = data[off + 2] - best.b;
    if (dr * dr + dg * dg + db * db > tolSq) {
      mask[i] = 1;
    }
  }
  return mask;
}

function sortBoxesInReadingOrder<T extends { x: number; y: number; width: number; height: number }>(
  boxes: T[]
): T[] {
  if (boxes.length <= 1) return [...boxes];
  const byY = [...boxes].sort((a, b) => a.y - b.y || a.x - b.x);
  const rows: T[][] = [];
  for (const box of byY) {
    let placed = false;
    for (const row of rows) {
      const rowTop = Math.min(...row.map((r) => r.y));
      const rowBot = Math.max(...row.map((r) => r.y + r.height));
      const rowMid = (rowTop + rowBot) * 0.5;
      const boxMid = box.y + box.height * 0.5;
      const overlapY = Math.min(rowBot, box.y + box.height) - Math.max(rowTop, box.y);
      const minH = Math.min(rowBot - rowTop, box.height);
      if (overlapY >= minH * 0.35 || Math.abs(boxMid - rowMid) <= Math.max(8, minH * 0.45)) {
        row.push(box);
        placed = true;
        break;
      }
    }
    if (!placed) rows.push([box]);
  }
  rows.sort((ra, rb) => Math.min(...ra.map((r) => r.y)) - Math.min(...rb.map((r) => r.y)));
  return rows.flatMap((row) => row.sort((a, b) => a.x - b.x || a.y - b.y));
}

export function detectSilhouetteRegions(
  rawImage: DecodedRgbaImage,
  mode: 'auto' | 'silhouette',
  clusterGapPx = 4
): SpritesheetDetectedRegion[] {
  const fullW = rawImage.width;
  const fullH = rawImage.height;
  if (fullW < 2 || fullH < 2) return [];

  const fullMask = buildSpritesheetForegroundMask(rawImage);
  // Downsample ultra-huge spritesheets (> 3.5M px) by 2x for fast island BFS, then snap tight 1:1
  const scale = fullW * fullH > 3_500_000 ? 2 : 1;
  const w = Math.max(1, Math.ceil(fullW / scale));
  const h = Math.max(1, Math.ceil(fullH / scale));
  let mask: Uint8Array;
  if (scale === 1) {
    mask = fullMask;
  } else {
    mask = new Uint8Array(w * h);
    for (let y = 0; y < fullH; y++) {
      const dy = Math.floor(y / scale);
      for (let x = 0; x < fullW; x++) {
        if (fullMask[y * fullW + x]) {
          mask[dy * w + Math.floor(x / scale)] = 1;
        }
      }
    }
  }

  // Optional tiny dilation so 1px anti-aliased limb breaks stay connected inside a sprite
  const dilateR = mode === 'silhouette' ? 1 : Math.max(1, Math.min(3, Math.round(clusterGapPx / 4)));
  const workMask = new Uint8Array(w * h);
  if (dilateR <= 0) {
    workMask.set(mask);
  } else {
    for (let y = 0; y < h; y++) {
      const y0 = Math.max(0, y - dilateR);
      const y1 = Math.min(h - 1, y + dilateR);
      for (let x = 0; x < w; x++) {
        if (!mask[y * w + x]) continue;
        const x0 = Math.max(0, x - dilateR);
        const x1 = Math.min(w - 1, x + dilateR);
        for (let yy = y0; yy <= y1; yy++) {
          const rowOff = yy * w;
          for (let xx = x0; xx <= x1; xx++) {
            workMask[rowOff + xx] = 1;
          }
        }
      }
    }
  }

  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  const rawIslands: {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    pixelCount: number;
  }[] = [];

  for (let i = 0; i < w * h; i++) {
    if (!workMask[i] || visited[i]) continue;
    let head = 0;
    let tail = 0;
    queue[tail++] = i;
    visited[i] = 1;

    let minX = w;
    let minY = h;
    let maxX = -1;
    let maxY = -1;
    let origPixels = 0;

    while (head < tail) {
      const idx = queue[head++];
      const cx = idx % w;
      const cy = Math.floor(idx / w);
      if (mask[idx]) {
        origPixels++;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;
      }

      for (let dy = -1; dy <= 1; dy++) {
        const ny = cy + dy;
        if (ny < 0 || ny >= h) continue;
        const rowOff = ny * w;
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = cx + dx;
          if (nx < 0 || nx >= w) continue;
          const nIdx = rowOff + nx;
          if (workMask[nIdx] && !visited[nIdx]) {
            visited[nIdx] = 1;
            queue[tail++] = nIdx;
          }
        }
      }
    }

    if (origPixels >= 4 && maxX >= minX && maxY >= minY) {
      // Refine tight bounds in full resolution
      const sx0 = Math.max(0, minX * scale);
      const sy0 = Math.max(0, minY * scale);
      const sx1 = Math.min(fullW - 1, (maxX + 1) * scale - 1);
      const sy1 = Math.min(fullH - 1, (maxY + 1) * scale - 1);
      let tx0 = sx1;
      let ty0 = sy1;
      let tx1 = sx0;
      let ty1 = sy0;
      let exactCount = 0;
      for (let py = sy0; py <= sy1; py++) {
        const rOff = py * fullW;
        for (let px = sx0; px <= sx1; px++) {
          if (fullMask[rOff + px]) {
            exactCount++;
            if (px < tx0) tx0 = px;
            if (px > tx1) tx1 = px;
            if (py < ty0) ty0 = py;
            if (py > ty1) ty1 = py;
          }
        }
      }
      if (exactCount >= 4) {
        rawIslands.push({
          minX: tx0,
          minY: ty0,
          maxX: tx1,
          maxY: ty1,
          pixelCount: exactCount,
        });
      }
    }
  }

  if (rawIslands.length === 0) return [];

  let merged = rawIslands;
  if (mode === 'auto') {
    // Cluster nearby fragments (e.g. detached floating head/sword tip/FX spark near main body)
    // while keeping distinct frames separated by empty-space gaps apart!
    const gap = Math.max(1, Math.min(24, Math.round(clusterGapPx)));
    let changed = true;
    while (changed) {
      changed = false;
      for (let i = 0; i < merged.length; i++) {
        const a = merged[i];
        if (!a || a.pixelCount <= 0) continue;
        for (let j = i + 1; j < merged.length; j++) {
          const b = merged[j];
          if (!b || b.pixelCount <= 0) continue;
          const aW = a.maxX - a.minX + 1;
          const aH = a.maxY - a.minY + 1;
          const bW = b.maxX - b.minX + 1;
          const bH = b.maxY - b.minY + 1;

          const xGap = Math.max(0, Math.max(b.minX - a.maxX, a.minX - b.maxX) - 1);
          const yGap = Math.max(0, Math.max(b.minY - a.maxY, a.minY - b.maxY) - 1);

          // Only cluster if genuinely close in BOTH axes, OR small satellite fragment overlapping X corridor vertically
          const bothMajor = a.pixelCount > 60 && b.pixelCount > 60;
          const xOverlap = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
          const sameColumnFragment = !bothMajor && xOverlap > Math.min(aW, bW) * 0.2 && yGap <= gap * 2;
          const tightNeighbor = xGap <= gap && yGap <= gap;

          if (tightNeighbor || sameColumnFragment) {
            a.minX = Math.min(a.minX, b.minX);
            a.minY = Math.min(a.minY, b.minY);
            a.maxX = Math.max(a.maxX, b.maxX);
            a.maxY = Math.max(a.maxY, b.maxY);
            a.pixelCount += b.pixelCount;
            b.pixelCount = 0;
            changed = true;
          }
        }
      }
      merged = merged.filter((m) => m.pixelCount > 0);
    }
  }

  const regions: SpritesheetDetectedRegion[] = merged.map((m, idx) => ({
    id: `det-${idx}-${m.minX}-${m.minY}`,
    x: m.minX,
    y: m.minY,
    width: Math.max(2, m.maxX - m.minX + 1),
    height: Math.max(2, m.maxY - m.minY + 1),
    pixelCount: m.pixelCount,
  }));

  return sortBoxesInReadingOrder(regions);
}

export function autoDetectSpritesheetFrames(
  rawImage: DecodedRgbaImage,
  prevGrid: SpritesheetManualGrid | undefined,
  mode: 'auto' | 'silhouette',
  clusterGapPx = 4
): SpritesheetManualGrid {
  const detectedRegions = detectSilhouetteRegions(rawImage, mode, clusterGapPx);
  const lockedCells = (prevGrid?.cells || []).filter((c) => c.locked);

  const nextCells: SpritesheetCellConfig[] = [...lockedCells];
  let seq = 1;

  for (const reg of detectedRegions) {
    const cx = reg.x + reg.width * 0.5;
    const cy = reg.y + reg.height * 0.5;
    const coveredByLocked = lockedCells.some((lc) => {
      const centerInside = cx >= lc.x && cx <= lc.x + lc.width && cy >= lc.y && cy <= lc.y + lc.height;
      if (centerInside) return true;
      const ix = Math.max(0, Math.min(lc.x + lc.width, reg.x + reg.width) - Math.max(lc.x, reg.x));
      const iy = Math.max(0, Math.min(lc.y + lc.height, reg.y + reg.height) - Math.max(lc.y, reg.y));
      const inter = ix * iy;
      const minArea = Math.max(1, Math.min(lc.width * lc.height, reg.width * reg.height));
      return inter / minArea > 0.55;
    });
    if (coveredByLocked) continue;

    const sliced = sliceRgbaRegion(rawImage, reg.x, reg.y, reg.width, reg.height);
    while (nextCells.some((c) => c.name === `Sprite_${seq}`)) seq++;
    nextCells.push({
      id: `cell-${mode}-${Date.now()}-${seq}`,
      row: 0,
      col: seq - 1,
      rowSpan: 1,
      colSpan: 1,
      x: reg.x,
      y: reg.y,
      width: reg.width,
      height: reg.height,
      name: `Sprite_${seq}`,
      status: 'keep',
      locked: false,
      source: mode === 'silhouette' ? 'silhouette' : 'auto',
      previewDataUrl: sliced.dataUrl,
    });
    seq++;
  }

  const ordered = sortBoxesInReadingOrder(nextCells);
  ordered.forEach((c, idx) => {
    c.orderIndex = idx + 1;
  });

  return {
    colDividers: prevGrid?.colDividers || [0, rawImage.width],
    rowDividers: prevGrid?.rowDividers || [0, rawImage.height],
    cells: ordered,
    slicingMode: mode,
    detectedRegions,
  };
}

export function computeTightOpaqueBounds(
  rawImage: DecodedRgbaImage,
  rx: number,
  ry: number,
  rw: number,
  rh: number
): { x: number; y: number; width: number; height: number } {
  const mask = buildSpritesheetForegroundMask(rawImage);
  const w = rawImage.width;
  const h = rawImage.height;
  const x0 = Math.max(0, Math.floor(rx));
  const y0 = Math.max(0, Math.floor(ry));
  const x1 = Math.min(w - 1, Math.floor(rx + rw) - 1);
  const y1 = Math.min(h - 1, Math.floor(ry + rh) - 1);

  let minX = x1;
  let minY = y1;
  let maxX = x0;
  let maxY = y0;
  let found = 0;

  for (let py = y0; py <= y1; py++) {
    const rOff = py * w;
    for (let px = x0; px <= x1; px++) {
      if (mask[rOff + px]) {
        found++;
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
      }
    }
  }

  if (found === 0) {
    return {
      x: Math.max(0, Math.round(rx)),
      y: Math.max(0, Math.round(ry)),
      width: Math.max(2, Math.round(rw)),
      height: Math.max(2, Math.round(rh)),
    };
  }

  return {
    x: minX,
    y: minY,
    width: Math.max(2, maxX - minX + 1),
    height: Math.max(2, maxY - minY + 1),
  };
}

export function applySnapToSpritesheetRect(
  rawImage: DecodedRgbaImage,
  rect: { x: number; y: number; width: number; height: number },
  detectedRegions: SpritesheetDetectedRegion[] | undefined,
  snap: SpritesheetSnapConfig
): { x: number; y: number; width: number; height: number } {
  let x = Math.max(0, Math.min(rawImage.width - 2, Math.round(rect.x)));
  let y = Math.max(0, Math.min(rawImage.height - 2, Math.round(rect.y)));
  let right = Math.max(x + 2, Math.min(rawImage.width, Math.round(rect.x + rect.width)));
  let bottom = Math.max(y + 2, Math.min(rawImage.height, Math.round(rect.y + rect.height)));

  if (snap.snapToGrid && snap.gridStep >= 2) {
    const step = Math.round(snap.gridStep);
    x = Math.max(0, Math.min(rawImage.width - 2, Math.round(x / step) * step));
    y = Math.max(0, Math.min(rawImage.height - 2, Math.round(y / step) * step));
    right = Math.max(x + 2, Math.min(rawImage.width, Math.round(right / step) * step));
    bottom = Math.max(y + 2, Math.min(rawImage.height, Math.round(bottom / step) * step));
  }

  if (snap.snapToDetected && detectedRegions && detectedRegions.length > 0) {
    const thresh = 8;
    let bestDx = thresh + 1;
    let bestDy = thresh + 1;
    let bestDr = thresh + 1;
    let bestDb = thresh + 1;
    let sx = x;
    let sy = y;
    let sr = right;
    let sb = bottom;
    for (const reg of detectedRegions) {
      const rRight = reg.x + reg.width;
      const rBot = reg.y + reg.height;
      if (Math.abs(x - reg.x) < bestDx) {
        bestDx = Math.abs(x - reg.x);
        sx = reg.x;
      }
      if (Math.abs(y - reg.y) < bestDy) {
        bestDy = Math.abs(y - reg.y);
        sy = reg.y;
      }
      if (Math.abs(right - rRight) < bestDr) {
        bestDr = Math.abs(right - rRight);
        sr = rRight;
      }
      if (Math.abs(bottom - rBot) < bestDb) {
        bestDb = Math.abs(bottom - rBot);
        sb = rBot;
      }
    }
    if (sr - sx >= 2) {
      x = sx;
      right = sr;
    }
    if (sb - sy >= 2) {
      y = sy;
      bottom = sb;
    }
  }

  if (snap.snapToTransparency) {
    const tight = computeTightOpaqueBounds(rawImage, x, y, right - x, bottom - y);
    x = tight.x;
    y = tight.y;
    right = tight.x + tight.width;
    bottom = tight.y + tight.height;
  }

  return {
    x,
    y,
    width: Math.max(2, right - x),
    height: Math.max(2, bottom - y),
  };
}

export function createSpritesheetBoxCell(
  rawImage: DecodedRgbaImage,
  grid: SpritesheetManualGrid,
  rect: { x: number; y: number; width: number; height: number },
  name?: string
): { grid: SpritesheetManualGrid; createdCell: SpritesheetCellConfig } {
  const x = Math.max(0, Math.min(rawImage.width - 2, Math.round(rect.x)));
  const y = Math.max(0, Math.min(rawImage.height - 2, Math.round(rect.y)));
  const width = Math.max(2, Math.min(rawImage.width - x, Math.round(rect.width)));
  const height = Math.max(2, Math.min(rawImage.height - y, Math.round(rect.height)));
  const sliced = sliceRgbaRegion(rawImage, x, y, width, height);
  const nextIndex = grid.cells.length + 1;
  const createdCell: SpritesheetCellConfig = {
    id: `cell-box-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    orderIndex: nextIndex,
    row: 0,
    col: nextIndex - 1,
    rowSpan: 1,
    colSpan: 1,
    x,
    y,
    width,
    height,
    name: name || `Caja_${nextIndex}`,
    status: 'keep',
    locked: false,
    source: 'manual',
    previewDataUrl: sliced.dataUrl,
  };
  return {
    grid: {
      ...grid,
      slicingMode: 'manual_boxes',
      cells: [...grid.cells, createdCell],
    },
    createdCell,
  };
}

export function updateSpritesheetCellRect(
  rawImage: DecodedRgbaImage,
  grid: SpritesheetManualGrid,
  cellId: string,
  rect: { x: number; y: number; width: number; height: number }
): SpritesheetManualGrid {
  const target = grid.cells.find((c) => c.id === cellId);
  if (!target || target.locked) return grid;

  const x = Math.max(0, Math.min(rawImage.width - 2, Math.round(rect.x)));
  const y = Math.max(0, Math.min(rawImage.height - 2, Math.round(rect.y)));
  const width = Math.max(2, Math.min(rawImage.width - x, Math.round(rect.width)));
  const height = Math.max(2, Math.min(rawImage.height - y, Math.round(rect.height)));
  const sliced = sliceRgbaRegion(rawImage, x, y, width, height);

  return {
    ...grid,
    cells: grid.cells.map((c) =>
      c.id === cellId
        ? {
            ...c,
            x,
            y,
            width,
            height,
            source: c.source === 'grid' ? 'manual' : c.source || 'manual',
            previewDataUrl: sliced.dataUrl,
          }
        : c
    ),
  };
}

export function trimSpritesheetCellToSilhouette(
  rawImage: DecodedRgbaImage,
  grid: SpritesheetManualGrid,
  cellId: string
): SpritesheetManualGrid {
  const target = grid.cells.find((c) => c.id === cellId);
  if (!target || target.locked) return grid;
  const tight = computeTightOpaqueBounds(
    rawImage,
    target.x,
    target.y,
    target.width,
    target.height
  );
  return updateSpritesheetCellRect(rawImage, grid, cellId, tight);
}

export function toggleSpritesheetCellLock(
  grid: SpritesheetManualGrid,
  cellId: string,
  forceLock?: boolean
): SpritesheetManualGrid {
  return {
    ...grid,
    cells: grid.cells.map((c) => {
      if (c.id !== cellId) return c;
      const nextLock = forceLock !== undefined ? forceLock : !c.locked;
      return {
        ...c,
        locked: nextLock,
        status: nextLock ? 'keep' : c.status,
      };
    }),
  };
}

export function removeSpritesheetCell(
  grid: SpritesheetManualGrid,
  cellId: string
): SpritesheetManualGrid {
  const filtered = grid.cells.filter((c) => c.id !== cellId);
  filtered.forEach((c, idx) => {
    c.orderIndex = idx + 1;
  });
  return { ...grid, cells: filtered };
}

export function reorderSpritesheetCells(
  grid: SpritesheetManualGrid,
  cellId: string,
  delta: -1 | 1
): SpritesheetManualGrid {
  const idx = grid.cells.findIndex((c) => c.id === cellId);
  if (idx < 0) return grid;
  const nextIdx = idx + delta;
  if (nextIdx < 0 || nextIdx >= grid.cells.length) return grid;
  const arr = [...grid.cells];
  const [moved] = arr.splice(idx, 1);
  arr.splice(nextIdx, 0, moved);
  arr.forEach((c, i) => {
    c.orderIndex = i + 1;
  });
  return { ...grid, cells: arr };
}

export function extractConfirmedFramesFromManualGrid(
  rawImage: DecodedRgbaImage,
  grid: SpritesheetManualGrid,
  baseName = 'Sprite'
): MotionReferenceFrame[] {
  const kept = grid.cells.filter((c) => c.status === 'keep');
  const sourceCells =
    kept.length > 0 ? kept : grid.cells.filter((c) => c.status !== 'deleted').slice(0, 1);

  const rawFrames: MotionReferenceFrame[] = sourceCells.map((cell, idx) => {
    const sliced = sliceRgbaRegion(rawImage, cell.x, cell.y, cell.width, cell.height);
    const lmRes = analyzeReferenceFrameLandmarks(sliced.grid);
    return {
      id: `ref-cell-${cell.id}-${Date.now()}-${idx}`,
      name: cell.name || `${baseName} #${idx + 1}`,
      index: idx,
      delayMs: 83,
      width: cell.width,
      height: cell.height,
      dataUrl: sliced.dataUrl,
      grid: sliced.grid,
      landmarks: lmRes.landmarks,
      sketchShapes: lmRes.sketchShapes,
      manualTags: [],
      confidence: lmRes.confidence,
    };
  });

  return refreshSessionAnalysis(rawFrames);
}

export function resliceSpritesheetSession(
  session: ImportedReferenceSession,
  cols: number,
  rows: number,
  marginX: number,
  marginY: number,
  spacingX: number,
  spacingY: number
): ImportedReferenceSession {
  if (!session.rawImage) return session;
  const spritesheetGrid = buildSpritesheetManualGrid(
    session.rawImage,
    cols,
    rows,
    marginX,
    marginY,
    spacingX,
    spacingY
  );
  const frames = extractConfirmedFramesFromManualGrid(
    session.rawImage,
    spritesheetGrid,
    session.sourceName
  );

  return {
    ...session,
    mode: 'spritesheet',
    gridCols: Math.max(1, cols),
    gridRows: Math.max(1, rows),
    marginX,
    marginY,
    spacingX,
    spacingY,
    spritesheetGrid,
    frames,
  };
}

// =========================================================
// MANUAL TAGGING & STRUCTURAL RECONSTRUCTION ("ENTRENAMIENTO DE REFERENCIA")
// =========================================================
export function trainStructureFromManualTags(
  frame: MotionReferenceFrame,
  basePose: DummiePose,
  prevFrame?: MotionReferenceFrame | null,
  nextFrame?: MotionReferenceFrame | null,
  allFrames?: MotionReferenceFrame[]
): {
  updatedFrame: MotionReferenceFrame;
  pose: DummiePose;
  hierarchy: ReferenceReconstructedNode[];
} {
  const tags = frame.manualTags || [];
  const nextLandmarks: Partial<Record<ReferenceLandmarkId, { x: number; y: number }>> = {
    ...frame.landmarks,
  };
  const pelvisX = nextLandmarks.pelvis?.x ?? 0.5;
  const yawSign = (frame.analysis?.perspectiveCue.estimatedYawDeg ?? 18) >= 0 ? 1 : -1;

  const frontArmSide: 'r' | 'l' = yawSign >= 0 ? 'l' : 'r';
  const backArmSide: 'r' | 'l' = frontArmSide === 'l' ? 'r' : 'l';

  for (const tag of tags) {
    const pt = { x: tag.x, y: tag.y };
    if (tag.targetLandmarkId) {
      nextLandmarks[tag.targetLandmarkId] = pt;
      continue;
    }
    switch (tag.category) {
      case 'head':
        nextLandmarks.head = pt;
        nextLandmarks.neck = {
          x: (pt.x + (nextLandmarks.chest?.x ?? pt.x)) * 0.5,
          y: (pt.y + (nextLandmarks.chest?.y ?? pt.y + 0.1)) * 0.5,
        };
        break;
      case 'torso':
        nextLandmarks.chest = pt;
        break;
      case 'pelvis':
        nextLandmarks.pelvis = pt;
        break;
      case 'arm_front': {
        const shKey = `shoulder_${frontArmSide}` as ReferenceLandmarkId;
        const elKey = `elbow_${frontArmSide}` as ReferenceLandmarkId;
        const hdKey = `hand_${frontArmSide}` as ReferenceLandmarkId;
        nextLandmarks[elKey] = pt;
        if (!nextLandmarks[hdKey] && nextLandmarks[shKey]) {
          nextLandmarks[hdKey] = {
            x: pt.x + (pt.x - nextLandmarks[shKey]!.x) * 0.85,
            y: pt.y + (pt.y - nextLandmarks[shKey]!.y) * 0.85,
          };
        }
        break;
      }
      case 'arm_back': {
        const elKey = `elbow_${backArmSide}` as ReferenceLandmarkId;
        nextLandmarks[elKey] = pt;
        break;
      }
      case 'hand': {
        const side = pt.x <= pelvisX ? 'l' : 'r';
        nextLandmarks[`hand_${side}` as ReferenceLandmarkId] = pt;
        const sh = nextLandmarks[`shoulder_${side}` as ReferenceLandmarkId];
        if (sh) {
          nextLandmarks[`elbow_${side}` as ReferenceLandmarkId] = {
            x: (sh.x + pt.x) * 0.5,
            y: (sh.y + pt.y) * 0.5 + 0.015,
          };
        }
        break;
      }
      case 'leg_front': {
        const side = pt.x <= pelvisX ? 'l' : frontArmSide;
        nextLandmarks[`knee_${side}` as ReferenceLandmarkId] = pt;
        break;
      }
      case 'leg_back': {
        const side = pt.x > pelvisX ? 'r' : backArmSide;
        nextLandmarks[`knee_${side}` as ReferenceLandmarkId] = pt;
        break;
      }
      case 'foot': {
        const side = pt.x <= pelvisX ? 'l' : 'r';
        nextLandmarks[`foot_${side}` as ReferenceLandmarkId] = pt;
        const hip = nextLandmarks[`hip_${side}` as ReferenceLandmarkId];
        if (hip) {
          nextLandmarks[`knee_${side}` as ReferenceLandmarkId] = {
            x: (hip.x + pt.x) * 0.5,
            y: (hip.y + pt.y) * 0.5,
          };
        }
        break;
      }
      default:
        break;
    }
  }

  const preFrame: MotionReferenceFrame = {
    ...frame,
    landmarks: nextLandmarks,
  };
  const analysis = computeReferenceAnalysisData(
    preFrame.grid,
    nextLandmarks,
    prevFrame,
    nextFrame,
    allFrames
  );
  const trainedPose = buildDummiePoseFromReference({ ...preFrame, analysis }, basePose);

  // Attach tagged accessories / props ("Arma", "Cola", "Capa", "Objeto") as real limbs on Dummie
  const accessoryTags = tags.filter((t) =>
    ['weapon', 'tail', 'cape', 'object', 'custom'].includes(t.category)
  );
  if (accessoryTags.length > 0) {
    const existingIds = new Set(trainedPose.customLimbs.map((c) => c.id));
    for (const acc of accessoryTags) {
      const parentBone =
        acc.attachedBoneId ||
        (acc.category === 'weapon'
          ? acc.x <= pelvisX
            ? 'hand_l'
            : 'hand_r'
          : acc.category === 'tail'
          ? 'pelvis'
          : acc.category === 'cape'
          ? 'chest'
          : 'hand_r');
      const anchorLandmark =
        parentBone === 'hand_l'
          ? nextLandmarks.hand_l
          : parentBone === 'hand_r'
          ? nextLandmarks.hand_r
          : parentBone === 'pelvis'
          ? nextLandmarks.pelvis
          : nextLandmarks.chest;
      const angleDeg = anchorLandmark
        ? angleFromSegmentDeg(anchorLandmark, { x: acc.x, y: acc.y }, 90)
        : 20;
      const limbId = `tag_limb_${acc.id}`;
      const limb: DummieBoneState = {
        id: limbId,
        label: acc.label,
        parentId: parentBone,
        group: 'extra',
        shape: acc.category === 'cape' ? 'box' : 'cylinder',
        rx: 0,
        ry: 0,
        rz: angleDeg,
        length: acc.category === 'weapon' || acc.category === 'cape' ? 0.2 : 0.14,
        radius: acc.category === 'cape' ? 0.045 : 0.022,
        widthRatio: acc.category === 'cape' ? 1.8 : 1,
        depthOffset: 0.06,
        foreshorten: 1,
        anchorMode: 'total',
        optionalKind: acc.category === 'tail' ? 'tail' : 'custom',
      };
      if (existingIds.has(limbId)) {
        trainedPose.customLimbs = trainedPose.customLimbs.map((c) => (c.id === limbId ? limb : c));
      } else {
        trainedPose.customLimbs.push(limb);
      }
      if (acc.category === 'tail') {
        trainedPose.optionalFeatures.tail = true;
      }
    }
  }

  // Reconstructed Body Hierarchy Tree
  const hierarchy: ReferenceReconstructedNode[] = [
    {
      id: 'node-pelvis',
      label: 'Pelvis (Raíz)',
      role: 'root',
      parentId: null,
      x: nextLandmarks.pelvis?.x ?? 0.5,
      y: nextLandmarks.pelvis?.y ?? 0.52,
      boneId: 'pelvis',
      color: '#22c55e',
    },
    {
      id: 'node-chest',
      label: 'Torso',
      role: 'spine',
      parentId: 'node-pelvis',
      x: nextLandmarks.chest?.x ?? 0.5,
      y: nextLandmarks.chest?.y ?? 0.35,
      boneId: 'chest',
      color: '#4ade80',
    },
    {
      id: 'node-head',
      label: 'Cabeza',
      role: 'head',
      parentId: 'node-chest',
      x: nextLandmarks.head?.x ?? 0.5,
      y: nextLandmarks.head?.y ?? 0.16,
      boneId: 'head',
      color: '#facc15',
    },
    {
      id: 'node-arm-l',
      label: frontArmSide === 'l' ? 'Brazo Delantero (I)' : 'Brazo Trasero (I)',
      role: 'arm',
      parentId: 'node-chest',
      x: nextLandmarks.hand_l?.x ?? 0.32,
      y: nextLandmarks.hand_l?.y ?? 0.54,
      boneId: 'hand_l',
      color: '#ef4444',
    },
    {
      id: 'node-arm-r',
      label: frontArmSide === 'r' ? 'Brazo Delantero (D)' : 'Brazo Trasero (D)',
      role: 'arm',
      parentId: 'node-chest',
      x: nextLandmarks.hand_r?.x ?? 0.68,
      y: nextLandmarks.hand_r?.y ?? 0.54,
      boneId: 'hand_r',
      color: '#f97316',
    },
    {
      id: 'node-leg-l',
      label: 'Pierna I',
      role: 'leg',
      parentId: 'node-pelvis',
      x: nextLandmarks.foot_l?.x ?? 0.42,
      y: nextLandmarks.foot_l?.y ?? 0.9,
      boneId: 'foot_l',
      color: '#3b82f6',
    },
    {
      id: 'node-leg-r',
      label: 'Pierna D',
      role: 'leg',
      parentId: 'node-pelvis',
      x: nextLandmarks.foot_r?.x ?? 0.58,
      y: nextLandmarks.foot_r?.y ?? 0.9,
      boneId: 'foot_r',
      color: '#06b6d4',
    },
  ];

  for (const acc of accessoryTags) {
    const parentId =
      acc.category === 'tail'
        ? 'node-pelvis'
        : acc.category === 'cape'
        ? 'node-chest'
        : acc.x <= pelvisX
        ? 'node-arm-l'
        : 'node-arm-r';
    hierarchy.push({
      id: `node-tag-${acc.id}`,
      label: acc.label,
      role: acc.category,
      parentId,
      x: acc.x,
      y: acc.y,
      boneId: acc.attachedBoneId || 'custom',
      color: acc.color,
    });
  }

  const updatedFrame: MotionReferenceFrame = {
    ...preFrame,
    analysis,
    pose: trainedPose,
    reconstructedHierarchy: hierarchy,
    confidence: Math.min(0.99, Math.max(frame.confidence, 0.72 + tags.length * 0.04)),
  };

  return { updatedFrame, pose: trainedPose, hierarchy };
}

// =========================================================
// EDITABLE CANVAS LAYER RASTERIZATION (OPCIÓN A, B, C)
// =========================================================
function createBlankRaster(w: number, h: number): (string | null)[][] {
  return Array.from({ length: h }, () => Array<string | null>(w).fill(null));
}

function plotGridPixel(grid: (string | null)[][], x: number, y: number, color: string) {
  const h = grid.length;
  const w = grid[0]?.length || 0;
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || ix >= w || iy < 0 || iy >= h) return;
  grid[iy][ix] = color;
}

function drawGridLine(
  grid: (string | null)[][],
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
  dashed = false
) {
  let ix0 = Math.round(x0);
  let iy0 = Math.round(y0);
  const ix1 = Math.round(x1);
  const iy1 = Math.round(y1);
  const dx = Math.abs(ix1 - ix0);
  const dy = Math.abs(iy1 - iy0);
  const sx = ix0 < ix1 ? 1 : -1;
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx - dy;
  let step = 0;

  while (true) {
    if (!dashed || step % 4 < 2) {
      plotGridPixel(grid, ix0, iy0, color);
    }
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      ix0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      iy0 += sy;
    }
    step++;
    if (step > 4096) break;
  }
}

function drawGridPolygonOutline(
  grid: (string | null)[][],
  pts: { x: number; y: number }[],
  color: string,
  w: number,
  h: number
) {
  if (pts.length < 2) return;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    drawGridLine(grid, a.x * (w - 1), a.y * (h - 1), b.x * (w - 1), b.y * (h - 1), color);
  }
}

function drawGridCircle(grid: (string | null)[][], cx: number, cy: number, r: number, color: string) {
  const ir = Math.max(1, Math.round(r));
  for (let dy = -ir; dy <= ir; dy++) {
    for (let dx = -ir; dx <= ir; dx++) {
      if (dx * dx + dy * dy <= ir * ir) {
        plotGridPixel(grid, cx + dx, cy + dy, color);
      }
    }
  }
}

export function buildReferenceAnalysisLayerCommitPayload(
  frame: MotionReferenceFrame,
  analysis: ReferenceAnalysisData,
  canvasWidth: number,
  canvasHeight: number,
  mode: ReferenceLayerGenerationMode,
  selectedKinds: ReferenceLayerSubKind[],
  includeVectors = false,
  groupName = 'Análisis Referencia'
): ReferenceAnalysisLayerCommitPayload {
  const w = Math.max(8, canvasWidth);
  const h = Math.max(8, canvasHeight);
  const subLayers: ReferenceAnalysisLayerCommitPayload['subLayers'] = [];
  const makeVec = (
    name: string,
    pts: { x: number; y: number }[],
    color: string,
    closed = false
  ): VectorPath => ({
    id: `vec-ref-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    mode: 'polyline',
    closed,
    nodes: pts.map((p, i) => ({
      id: `n-${i}`,
      x: Math.round(p.x * (w - 1)),
      y: Math.round(p.y * (h - 1)),
      nodeType: 'corner',
    })),
    color,
    widthMode: 'uniform',
    strokeWidth: 1,
    profile: 'uniform',
    capStyle: 'round',
    joinStyle: 'round',
    tension: 0,
    smoothing: 0,
    curveRadius: 0,
    pixelPerfect: true,
    smartPixelCurve: false,
    penPressureEnabled: false,
  });

  if (selectedKinds.includes('silhouette')) {
    const grid = createBlankRaster(w, h);
    const { mask, w: fgW, h: fgH } = buildForegroundMask(frame.grid);
    if (fgW > 0 && fgH > 0) {
      for (let y = 0; y < h; y++) {
        const sy = Math.min(fgH - 1, Math.floor((y / h) * fgH));
        for (let x = 0; x < w; x++) {
          const sx = Math.min(fgW - 1, Math.floor((x / w) * fgW));
          if (mask[sy * fgW + sx] === 1) {
            const isEdge =
              sx === 0 ||
              sx === fgW - 1 ||
              sy === 0 ||
              sy === fgH - 1 ||
              mask[sy * fgW + (sx - 1)] === 0 ||
              mask[sy * fgW + (sx + 1)] === 0 ||
              mask[(sy - 1) * fgW + sx] === 0 ||
              mask[(sy + 1) * fgW + sx] === 0;
            grid[y][x] = isEdge ? '#38bdf8' : 'rgba(56, 189, 248, 0.35)';
          }
        }
      }
    }
    const vecs =
      includeVectors && analysis.silhouetteContour.length > 2
        ? [makeVec('Contorno Silueta', analysis.silhouetteContour, '#38bdf8', true)]
        : undefined;
    subLayers.push({ kind: 'silhouette', name: 'Silueta', colorTag: '#38bdf8', grid, vectorPaths: vecs });
  }

  if (selectedKinds.includes('center_of_gravity')) {
    const grid = createBlankRaster(w, h);
    const cog = analysis.centerOfGravity;
    const cx = cog.x * (w - 1);
    const cy = cog.y * (h - 1);
    const gy = cog.groundY * (h - 1);
    drawGridLine(grid, cx, cy, cx, gy, '#fbbf24', true);
    drawGridLine(grid, cog.footLeftX * (w - 1), gy, cog.footRightX * (w - 1), gy, cog.balanced ? '#34d399' : '#f43f5e');
    drawGridCircle(grid, cx, cy, Math.max(1, Math.round(Math.min(w, h) * 0.02)), '#fbbf24');
    const vecs = includeVectors
      ? [
          makeVec('Plomada CoG', [{ x: cog.x, y: cog.y }, { x: cog.x, y: cog.groundY }], '#fbbf24'),
          makeVec('Base Apoyo', [{ x: cog.footLeftX, y: cog.groundY }, { x: cog.footRightX, y: cog.groundY }], cog.balanced ? '#34d399' : '#f43f5e'),
        ]
      : undefined;
    subLayers.push({
      kind: 'center_of_gravity',
      name: 'Centro de Gravedad',
      colorTag: '#fbbf24',
      grid,
      vectorPaths: vecs,
    });
  }

  if (selectedKinds.includes('volumes')) {
    const grid = createBlankRaster(w, h);
    const vecs: VectorPath[] = [];
    for (const reg of analysis.bodyMassRegions) {
      if (reg.corners.length >= 2) {
        drawGridPolygonOutline(grid, reg.corners, reg.color, w, h);
        if (includeVectors) vecs.push(makeVec(reg.label, reg.corners, reg.color, true));
      }
      if (reg.sideFaceCorners && reg.sideFaceCorners.length >= 2) {
        drawGridPolygonOutline(grid, reg.sideFaceCorners, reg.color, w, h);
      }
      if (reg.topCapCorners && reg.topCapCorners.length >= 2) {
        drawGridPolygonOutline(grid, reg.topCapCorners, reg.color, w, h);
      }
      if (reg.axisFrom && reg.axisTo) {
        drawGridLine(
          grid,
          reg.axisFrom.x * (w - 1),
          reg.axisFrom.y * (h - 1),
          reg.axisTo.x * (w - 1),
          reg.axisTo.y * (h - 1),
          reg.color,
          true
        );
      }
    }
    subLayers.push({
      kind: 'volumes',
      name: 'Volúmenes',
      colorTag: '#4ade80',
      grid,
      vectorPaths: includeVectors ? vecs : undefined,
    });
  }

  if (selectedKinds.includes('joints')) {
    const grid = createBlankRaster(w, h);
    const vecs: VectorPath[] = [];
    const links: [ReferenceLandmarkId, ReferenceLandmarkId][] = [
      ['pelvis', 'chest'],
      ['chest', 'neck'],
      ['neck', 'head'],
      ['chest', 'shoulder_l'],
      ['shoulder_l', 'elbow_l'],
      ['elbow_l', 'hand_l'],
      ['chest', 'shoulder_r'],
      ['shoulder_r', 'elbow_r'],
      ['elbow_r', 'hand_r'],
      ['pelvis', 'hip_l'],
      ['hip_l', 'knee_l'],
      ['knee_l', 'foot_l'],
      ['pelvis', 'hip_r'],
      ['hip_r', 'knee_r'],
      ['knee_r', 'foot_r'],
    ];
    for (const [a, b] of links) {
      const pa = frame.landmarks[a];
      const pb = frame.landmarks[b];
      if (!pa || !pb) continue;
      drawGridLine(grid, pa.x * (w - 1), pa.y * (h - 1), pb.x * (w - 1), pb.y * (h - 1), '#e2e8f0');
      if (includeVectors) vecs.push(makeVec(`${a}-${b}`, [pa, pb], '#e2e8f0'));
    }
    for (const pt of Object.values(frame.landmarks)) {
      if (!pt) continue;
      drawGridCircle(grid, pt.x * (w - 1), pt.y * (h - 1), 1, '#f43f5e');
    }
    subLayers.push({
      kind: 'joints',
      name: 'Articulaciones',
      colorTag: '#f43f5e',
      grid,
      vectorPaths: includeVectors ? vecs : undefined,
    });
  }

  if (selectedKinds.includes('notes')) {
    const grid = createBlankRaster(w, h);
    const vecs: VectorPath[] = [];
    // Perspective horizon + shoulder/hip tilt
    const hy = analysis.perspectiveCue.horizonY * (h - 1);
    drawGridLine(grid, 0, hy, w - 1, hy, '#38bdf8', true);
    // Motion direction vector
    const md = analysis.motionDirection;
    const ox = md.originX * (w - 1);
    const oy = md.originY * (h - 1);
    const tx = Math.max(0, Math.min(w - 1, ox + md.dx * (w - 1) * 0.9));
    const ty = Math.max(0, Math.min(h - 1, oy + md.dy * (h - 1) * 0.9));
    drawGridLine(grid, ox, oy, tx, ty, '#e879f9');
    drawGridCircle(grid, tx, ty, 1, '#e879f9');
    if (includeVectors) {
      vecs.push(makeVec('Dirección Movimiento', [{ x: md.originX, y: md.originY }, { x: tx / (w - 1), y: ty / (h - 1) }], '#e879f9'));
    }
    // Sketch shapes & Manual Tags
    for (const sk of frame.sketchShapes) {
      const col = sk.color || '#f97316';
      if (sk.points && sk.points.length > 1) {
        for (let i = 1; i < sk.points.length; i++) {
          drawGridLine(
            grid,
            sk.points[i - 1].x * (w - 1),
            sk.points[i - 1].y * (h - 1),
            sk.points[i].x * (w - 1),
            sk.points[i].y * (h - 1),
            col
          );
        }
      } else {
        drawGridLine(grid, sk.x1 * (w - 1), sk.y1 * (h - 1), sk.x2 * (w - 1), sk.y2 * (h - 1), col);
      }
    }
    for (const tag of frame.manualTags || []) {
      drawGridCircle(grid, tag.x * (w - 1), tag.y * (h - 1), 1, tag.color || '#22d3ee');
    }
    subLayers.push({
      kind: 'notes',
      name: 'Notas',
      colorTag: '#c084fc',
      grid,
      vectorPaths: includeVectors ? vecs : undefined,
    });
  }

  return {
    mode,
    groupName,
    subLayers,
    combineAsVector: includeVectors,
  };
}

