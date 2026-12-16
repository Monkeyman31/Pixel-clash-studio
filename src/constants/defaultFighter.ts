import { ActionTag, AnimationClip, Frame, Hitbox, Layer, LayerGroup } from '../types';
import { createEmptyGrid } from '../utils/pixelMath';
import {
  AnimationBoundingBoxResult,
  fitFramesToAnimationBoundingBox,
} from '../utils/smartCanvasEngine';

export const DEFAULT_FIGHTER_DEMO_PALETTE: string[] = [
  '#0c0a16', '#120b18', '#1f1524', '#332533', '#523e4d',
  '#361909', '#562d13', '#7c4622', '#a16236',
  '#965c29', '#cf904f', '#f2c185', '#fde6c4',
  '#3b0764', '#4c1d95', '#581c87', '#6b21a8', '#7e22ce', '#9333ea', '#c084fc',
  '#ffffff', '#e9d5ff', '#fef08a', '#facc15',
  '#f0abfc', '#d946ef', '#e11d48', '#fb7185',
  '#67e8f9', '#0ea5e9', '#0369a1', '#f97316',
];

export interface DefaultFighterProjectBundle {
  width: number;
  height: number;
  groundY: number;
  globalPivot: { x: number; y: number };
  animationBounds: AnimationBoundingBoxResult;
  frames: Frame[];
  layerGroups: LayerGroup[];
  actionTags: ActionTag[];
  clips: AnimationClip[];
  activeTrackKey: string;
  activeLayerIndex: number;
  paletteColors: string[];
}

/**
 * BRAND-NEW FIGHTER DEMO CHARACTER DESIGNED FROM SCRATCH
 * Concept: Juvenile Anthropomorphic Monkey Fighter ("Saru Kid") wearing a purple Japanese school uniform (gakuran)
 * Features:
 * - Unmistakable tousled/messy spiky hair silhouette + side monkey ears + warm tan muzzle & hands
 * - Fitted purple gakuran jacket with mandarin collar & gold buttons + separated purple school pants & clean sneakers
 * - Expressive animated monkey tail providing dynamic counterweight & readable silhouette arcs
 * - Each of the 44 animations lives in its OWN LayerGroup AND owns its OWN independent layers
 * - Rendered on a generous virtual canvas first, then auto-fitted via fitFramesToAnimationBoundingBox so zero frames clip
 */
export function createDefaultFighterProject(
  width: number = 64,
  height: number = 64,
  safetyMarginPct: number = 20
): DefaultFighterProjectBundle {
  const C = {
    OUTLINE: '#0c0a16',
    SHADOW_GROUND: '#07060f',

    // Tousled Messy Dark Hair (distinct silhouette value vs fur & purple uniform)
    HAIR_DEEP: '#120b18',
    HAIR_DARK: '#1f1524',
    HAIR_MID: '#332533',
    HAIR_LIGHT: '#523e4d',

    // Chestnut Monkey Fur (ears outer, tail, neck/wrist accents)
    FUR_HIGH: '#a16236',
    FUR_MID: '#7c4622',
    FUR_SHAD: '#562d13',
    FUR_DEEP: '#361909',

    // Light Warm Tan / Cream Face, Muzzle, Inner Ears & Hands
    SKIN_HIGH: '#fde6c4',
    SKIN_MID: '#f2c185',
    SKIN_SHAD: '#cf904f',
    SKIN_DEEP: '#965c29',

    EYE_WHITE: '#ffffff',
    EYE_PUPIL: '#0c0a16',

    // Purple Japanese School Uniform (Gakuran) — crisp front vs rear limb value separation
    UNI_HIGH: '#c084fc',
    UNI_MID: '#9333ea',
    UNI_SHAD: '#6b21a8',
    UNI_DEEP: '#4c1d95',

    UNI_BACK_MID: '#7e22ce',
    UNI_BACK_SHAD: '#581c87',
    UNI_BACK_DEEP: '#3b0764',

    // Gold School Buttons & Collar Clasp
    GOLD_HIGH: '#fef08a',
    GOLD_MID: '#facc15',

    // Crisp White Undershirt Collar, Sleeve Cuffs & Sneaker Soles
    CUFF_WHITE: '#ffffff',
    CUFF_SHAD: '#e9d5ff',

    // Simple Crisp Sneakers
    SHOE_MID: '#7e22ce',
    SHOE_HIGH: '#c084fc',
    SHOE_DEEP: '#3b0764',
    SHOE_SOLE: '#ffffff',

    // Harmonized Semantic Demo FX Colors (Amethyst / Gold / Electric Cyan)
    VFX_CORE: '#ffffff',
    VFX_CYAN: '#67e8f9',
    VFX_BLUE: '#0ea5e9',
    VFX_DEEP: '#0369a1',
    VFX_VIOLET_HIGH: '#f0abfc',
    VFX_VIOLET_MID: '#d946ef',
    VFX_VIOLET_DEEP: '#6b21a8',
    VFX_GOLD: '#facc15',
    VFX_GOLD_BRIGHT: '#fef08a',
    VFX_SPARK: '#f97316',
    VFX_CRIMSON: '#e11d48',
    VFX_ROSE: '#fb7185',
    VFX_ELEC_MID: '#67e8f9',
    VFX_ELEC_DEEP: '#0ea5e9',
    DUST_HIGH: '#e2e8f0',
    DUST_MID: '#94a3b8',
    DUST_DARK: '#475569',
  } as const;

  const baseScaleX = Math.max(0.5, width / 64);
  const baseScaleY = Math.max(0.5, height / 64);

  // Generous unclipped virtual canvas before union bounding-box fit
  const DX = 32;
  const DY = 40;
  const virtW = Math.max(144, Math.ceil(144 * baseScaleX));
  const virtH = Math.max(128, Math.ceil(128 * baseScaleY));

  const newLayerGrid = () => createEmptyGrid(virtW, virtH);

  const setPx = (grid: (string | null)[][], x: number, y: number, color: string) => {
    const px = Math.round((x + DX) * baseScaleX);
    const py = Math.round((y + DY) * baseScaleY);
    if (py >= 0 && py < virtH && px >= 0 && px < virtW) {
      grid[py][px] = color;
    }
  };

  const drawRect = (
    grid: (string | null)[][],
    x: number,
    y: number,
    w: number,
    h: number,
    color: string
  ) => {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        setPx(grid, x + dx, y + dy, color);
      }
    }
  };

  const drawLine = (
    grid: (string | null)[][],
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    color: string
  ) => {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      setPx(grid, Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), color);
    }
  };

  const drawEllipse = (
    grid: (string | null)[][],
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    color: string
  ) => {
    const minX = Math.floor(cx - rx - 1);
    const maxX = Math.ceil(cx + rx + 1);
    const minY = Math.floor(cy - ry - 1);
    const maxY = Math.ceil(cy + ry + 1);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const dx = (x - cx) / Math.max(0.5, rx);
        const dy = (y - cy) / Math.max(0.5, ry);
        if (dx * dx + dy * dy <= 1.0) {
          setPx(grid, x, y, color);
        }
      }
    }
  };

  const drawCapsule = (
    grid: (string | null)[][],
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    radius: number,
    midColor: string,
    shadowColor?: string,
    highlightColor?: string
  ) => {
    const minX = Math.floor(Math.min(x0, x1) - radius - 1);
    const maxX = Math.ceil(Math.max(x0, x1) + radius + 1);
    const minY = Math.floor(Math.min(y0, y1) - radius - 1);
    const maxY = Math.ceil(Math.max(y0, y1) + radius + 1);
    const vx = x1 - x0;
    const vy = y1 - y0;
    const lenSq = vx * vx + vy * vy || 1;
    const rSq = radius * radius;

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const t = Math.max(0, Math.min(1, ((x - x0) * vx + (y - y0) * vy) / lenSq));
        const px = x0 + vx * t;
        const py = y0 + vy * t;
        const dx = x - px;
        const dy = y - py;
        const dSq = dx * dx + dy * dy;
        if (dSq <= rSq) {
          let col = midColor;
          const lit = -dx * 0.55 - dy * 0.72;
          if (highlightColor && lit > radius * 0.44) {
            col = highlightColor;
          } else if (shadowColor && (lit < -radius * 0.28 || dy > radius * 0.36)) {
            col = shadowColor;
          }
          setPx(grid, x, y, col);
        }
      }
    }
  };

  const drawTaperedCapsule = (
    grid: (string | null)[][],
    x0: number,
    y0: number,
    r0: number,
    x1: number,
    y1: number,
    r1: number,
    midColor: string,
    shadowColor?: string,
    highlightColor?: string
  ) => {
    const maxR = Math.max(r0, r1);
    const minX = Math.floor(Math.min(x0, x1) - maxR - 1);
    const maxX = Math.ceil(Math.max(x0, x1) + maxR + 1);
    const minY = Math.floor(Math.min(y0, y1) - maxR - 1);
    const maxY = Math.ceil(Math.max(y0, y1) + maxR + 1);
    const vx = x1 - x0;
    const vy = y1 - y0;
    const lenSq = vx * vx + vy * vy || 1;

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const t = Math.max(0, Math.min(1, ((x - x0) * vx + (y - y0) * vy) / lenSq));
        const px = x0 + vx * t;
        const py = y0 + vy * t;
        const localR = r0 + (r1 - r0) * t;
        const dx = x - px;
        const dy = y - py;
        if (dx * dx + dy * dy <= localR * localR) {
          let col = midColor;
          const lit = -dx * 0.55 - dy * 0.72;
          if (highlightColor && lit > localR * 0.42) {
            col = highlightColor;
          } else if (shadowColor && (lit < -localR * 0.25 || dy > localR * 0.35)) {
            col = shadowColor;
          }
          setPx(grid, x, y, col);
        }
      }
    }
  };

  // =========================================================================
  // HARMONIZED DEMO FX HELPERS (Purple / Violet / Gold / Electric Cyan)
  // =========================================================================

  const drawArcSweep = (
    grid: (string | null)[][],
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    degStart: number,
    degEnd: number,
    thickness: number,
    outerColor: string,
    midColor: string,
    coreColor: string
  ) => {
    const steps = 40;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const deg = degStart + (degEnd - degStart) * t;
      const rad = (deg * Math.PI) / 180;
      const px = cx + Math.cos(rad) * rx;
      const py = cy + Math.sin(rad) * ry;
      const taper = Math.sin(t * Math.PI);
      const r = Math.max(0.55, thickness * (0.28 + 0.85 * taper));
      drawEllipse(grid, px, py, r + 0.55, r + 0.55, outerColor);
      drawEllipse(grid, px, py, r, r, midColor);
      if (t > 0.24 && t < 0.86) {
        setPx(grid, Math.round(px), Math.round(py), coreColor);
      }
    }
  };

  const drawStarHitSpark = (
    grid: (string | null)[][],
    cx: number,
    cy: number,
    size: number,
    outerColor: string,
    midColor: string,
    coreColor: string
  ) => {
    const arm = Math.max(2, Math.round(size));
    drawLine(grid, cx - arm - 1, cy, cx + arm + 1, cy, outerColor);
    drawLine(grid, cx, cy - arm - 1, cx, cy + arm + 1, outerColor);
    drawLine(grid, cx - arm, cy, cx + arm, cy, midColor);
    drawLine(grid, cx, cy - arm, cx, cy + arm, midColor);
    const diag = Math.max(1, Math.round(size * 0.65));
    drawLine(grid, cx - diag, cy - diag, cx + diag, cy + diag, midColor);
    drawLine(grid, cx - diag, cy + diag, cx + diag, cy - diag, midColor);
    drawEllipse(grid, cx, cy, 1.5, 1.5, coreColor);
  };

  const drawDustPuff = (
    grid: (string | null)[][],
    cx: number,
    cy: number,
    r: number,
    lightCol: string,
    midCol: string,
    darkCol: string
  ) => {
    drawEllipse(grid, cx, cy, r, r * 0.72, darkCol);
    drawEllipse(grid, cx - r * 0.36, cy + r * 0.1, r * 0.66, r * 0.52, midCol);
    drawEllipse(grid, cx + r * 0.34, cy + r * 0.08, r * 0.58, r * 0.46, midCol);
    drawEllipse(grid, cx - r * 0.14, cy - r * 0.26, r * 0.46, r * 0.36, lightCol);
  };

  const drawKiFlameAura = (
    grid: (string | null)[][],
    cx: number,
    baseY: number,
    halfW: number,
    flameH: number,
    phase: number,
    edgeCol: string,
    midCol: string,
    coreCol: string
  ) => {
    const tongues = [-0.88, -0.45, 0, 0.45, 0.88];
    for (let i = 0; i < tongues.length; i++) {
      const tx = cx + tongues[i] * halfW;
      const sway = Math.sin(phase * 3.1 + i * 1.4) * 2.1;
      const hFrac = 1 - Math.abs(tongues[i]) * 0.28;
      const tipY = baseY - flameH * hFrac;
      drawTaperedCapsule(grid, tx, baseY, 2.7, tx + sway, tipY, 0.5, edgeCol);
      drawTaperedCapsule(grid, tx, baseY - 1, 1.7, tx + sway * 0.85, tipY + 4, 0.4, midCol);
      if (i % 2 === 1 || Math.abs(tongues[i]) < 0.1) {
        drawLine(grid, tx, baseY - 3, tx + sway * 0.6, tipY + 7, coreCol);
      }
    }
    drawArcSweep(grid, cx, baseY + 1, halfW + 2, 2.3, 12, 168, 1.0, edgeCol, midCol, coreCol);
  };

  const drawElectricArc = (
    grid: (string | null)[][],
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    outerCol: string,
    midCol: string,
    coreCol: string
  ) => {
    const mx1 = (x0 * 2 + x1) / 3 + ((x0 + y0) % 2 === 0 ? 3 : -3);
    const my1 = (y0 * 2 + y1) / 3 - 2;
    const mx2 = (x0 + x1 * 2) / 3 - ((x1 + y1) % 2 === 0 ? 3 : -3);
    const my2 = (y0 + y1 * 2) / 3 + 2;
    drawCapsule(grid, x0, y0, mx1, my1, 0.95, outerCol);
    drawCapsule(grid, mx1, my1, mx2, my2, 0.95, outerCol);
    drawCapsule(grid, mx2, my2, x1, y1, 0.85, outerCol);
    drawLine(grid, x0, y0, mx1, my1, midCol);
    drawLine(grid, mx1, my1, mx2, my2, coreCol);
    drawLine(grid, mx2, my2, x1, y1, midCol);
  };

  const drawHadouProjectile = (
    grid: (string | null)[][],
    tailX: number,
    headX: number,
    cy: number,
    radius: number,
    outerCol: string,
    midCol: string,
    coreCol: string
  ) => {
    drawTaperedCapsule(grid, tailX, cy, radius * 0.35, headX, cy, radius * 1.15, outerCol);
    drawLine(grid, tailX + 2, cy - radius * 0.55, headX - 1, cy - radius * 0.4, midCol);
    drawLine(grid, tailX + 2, cy + radius * 0.55, headX - 1, cy + radius * 0.4, midCol);
    drawEllipse(grid, headX, cy, radius * 1.25, radius * 1.12, outerCol);
    drawEllipse(grid, headX, cy, radius * 0.9, radius * 0.82, midCol);
    drawEllipse(grid, headX + 0.5, cy, radius * 0.52, radius * 0.48, coreCol);
  };

  const drawHyperBeam = (
    grid: (string | null)[][],
    startX: number,
    endX: number,
    cy: number,
    halfHeight: number,
    outerCol: string,
    midCol: string,
    coreCol: string
  ) => {
    drawEllipse(grid, startX + 2, cy, halfHeight * 0.9, halfHeight * 1.35, outerCol);
    drawCapsule(grid, startX, cy, endX, cy, halfHeight, outerCol);
    drawCapsule(grid, startX + 1, cy, endX, cy, halfHeight * 0.65, midCol);
    drawCapsule(grid, startX + 2, cy, endX, cy, halfHeight * 0.3, coreCol);
  };

  interface FighterPoseSpec {
    ox?: number;
    oy?: number;
    leanX?: number;
    crouchDrop?: number;
    headTilt?: number;
    headYOffset?: number;
    backShoulder?: [number, number];
    backElbow?: [number, number];
    backHand?: [number, number];
    frontShoulder?: [number, number];
    frontElbow?: [number, number];
    frontHand?: [number, number];
    backHip?: [number, number];
    backKnee?: [number, number];
    backFoot?: [number, number];
    frontHip?: [number, number];
    frontKnee?: [number, number];
    frontFoot?: [number, number];
    tailWave?: number;
    tailExtend?: number;
    hairBounce?: number;
    mouthOpen?: boolean;
    hitFlash?: boolean;
    shadowScale?: number;
    shadowXOffset?: number;
    koLying?: boolean;
  }

  /**
   * Renders a smooth curved monkey tail into `bodyLayer` using 3 articulated segments
   * so the tail always projects cleanly into open silhouette space.
   */
  const drawMonkeyTail = (
    bodyLayer: (string | null)[][],
    rootX: number,
    rootY: number,
    midX: number,
    midY: number,
    tipX: number,
    tipY: number
  ) => {
    drawTaperedCapsule(bodyLayer, rootX, rootY, 1.35, midX, midY, 1.15, C.FUR_MID, C.FUR_SHAD, C.FUR_HIGH);
    drawTaperedCapsule(bodyLayer, midX, midY, 1.15, tipX, tipY, 0.9, C.FUR_MID, C.FUR_SHAD, C.FUR_HIGH);
    drawEllipse(bodyLayer, tipX, tipY, 1.05, 1.05, C.FUR_HIGH);
  };

  /**
   * Draws a simple readable sneaker at `foot` facing right (or raised in a kick).
   */
  const drawSneaker = (
    bodyLayer: (string | null)[][],
    fx: number,
    fy: number,
    isBack: boolean
  ) => {
    const x = Math.round(fx);
    const y = Math.round(fy);
    const upperCol = isBack ? C.UNI_BACK_MID : C.SHOE_MID;
    const hiCol = isBack ? C.UNI_MID : C.SHOE_HIGH;
    const soleCol = isBack ? C.CUFF_SHAD : C.SHOE_SOLE;

    // White sock cuff
    drawRect(bodyLayer, x - 2, y - 3, 4, 2, isBack ? C.CUFF_SHAD : C.CUFF_WHITE);
    // Purple sneaker body
    drawRect(bodyLayer, x - 2, y - 1, 6, 2, upperCol);
    setPx(bodyLayer, x, y - 1, hiCol);
    setPx(bodyLayer, x + 2, y - 1, C.GOLD_MID);
    // Clean white sole
    drawRect(bodyLayer, x - 2, y + 1, 7, 1, soleCol);
  };

  /**
   * Renders the Juvenile Anthropomorphic Monkey Fighter completely from scratch:
   * - Clear, friendly proportions (~38px standing height, compact nimble torso)
   * - Wild tousled spiky hair silhouette + monkey ears + tan muzzle & animated jaw
   * - Purple Japanese school uniform (gakuran) with high collar & gold buttons
   * - Expressive animated tail + clear limb separation (arms, hands, legs, shoes, head)
   */
  const renderUnifiedFighter = (
    spec: FighterPoseSpec
  ): { characterGrid: (string | null)[][]; shadowGrid: (string | null)[][] } => {
    const shadowGrid = newLayerGrid();
    const bodyLayer = newLayerGrid();

    const ox = (spec.ox ?? 30) + (spec.leanX ?? 0) * 0.25;
    const oy = spec.oy ?? 0;
    const lean = spec.leanX ?? 0;
    const crouch = spec.crouchDrop ?? 0;
    const groundBaseY = 55 + oy;

    // External Ground Shadow
    const shScale = spec.shadowScale ?? 1;
    drawEllipse(
      shadowGrid,
      Math.round(ox + (spec.shadowXOffset ?? 0)),
      56,
      Math.max(6, 12 * shScale),
      Math.max(1.5, 2.4 * shScale),
      C.SHADOW_GROUND
    );

    if (spec.koLying) {
      const ky = 50 + oy;
      // Curled limp monkey tail outside body
      drawMonkeyTail(bodyLayer, ox - 4, ky + 1, ox - 11, ky - 4, ox - 16, ky - 2);

      // Separated sprawling purple school uniform legs + simple shoes
      drawTaperedCapsule(bodyLayer, ox - 16, ky + 1, 2.0, ox - 5, ky + 1, 2.8, C.UNI_BACK_MID, C.UNI_BACK_SHAD);
      drawTaperedCapsule(bodyLayer, ox - 13, ky + 3, 2.0, ox - 4, ky + 2, 2.8, C.UNI_MID, C.UNI_SHAD, C.UNI_HIGH);
      drawRect(bodyLayer, Math.round(ox - 19), Math.round(ky + 1), 3, 3, C.SHOE_SOLE);
      drawRect(bodyLayer, Math.round(ox - 17), Math.round(ky + 1), 2, 2, C.SHOE_MID);

      // Purple gakuran jacket torso + gold buttons
      drawTaperedCapsule(bodyLayer, ox - 5, ky + 1, 3.2, ox + 5, ky, 3.9, C.UNI_MID, C.UNI_SHAD, C.UNI_HIGH);
      setPx(bodyLayer, Math.round(ox), Math.round(ky - 1), C.GOLD_MID);
      setPx(bodyLayer, Math.round(ox + 3), Math.round(ky - 1), C.GOLD_MID);

      // Sprawled arm cleanly outside body + cream cuff + tan monkey hand
      drawCapsule(bodyLayer, ox + 4, ky + 2, ox + 12, ky + 5, 1.7, C.UNI_MID, C.UNI_SHAD, C.UNI_HIGH);
      setPx(bodyLayer, Math.round(ox + 12), Math.round(ky + 4), C.CUFF_WHITE);
      drawEllipse(bodyLayer, ox + 14, ky + 5, 2.0, 1.8, C.SKIN_MID);

      // Monkey head + round ear + tan muzzle + tousled hair
      drawEllipse(bodyLayer, ox + 10, ky - 3, 4.1, 3.9, C.FUR_MID);
      drawEllipse(bodyLayer, ox + 11, ky - 2, 2.8, 2.2, C.SKIN_MID);
      drawEllipse(bodyLayer, ox + 7, ky - 4, 1.8, 1.8, C.FUR_HIGH);
      setPx(bodyLayer, Math.round(ox + 7), Math.round(ky - 4), C.SKIN_MID);
      setPx(bodyLayer, Math.round(ox + 10), Math.round(ky - 3), C.OUTLINE);
      // Messy hair spikes splayed cleanly
      drawTaperedCapsule(bodyLayer, ox + 12, ky - 6, 2.0, ox + 18, ky - 9, 0.65, C.HAIR_MID, C.HAIR_DARK);
      drawTaperedCapsule(bodyLayer, ox + 13, ky - 4, 1.8, ox + 19, ky - 4, 0.65, C.HAIR_MID, C.HAIR_DEEP);
      drawTaperedCapsule(bodyLayer, ox + 10, ky - 6, 1.8, ox + 12, ky - 11, 0.65, C.HAIR_DARK, C.HAIR_DEEP);
    } else {
      const waistY = groundBaseY - 17 + crouch;
      const chestY = groundBaseY - 27 + crouch * 0.92;
      const torsoCx = ox + lean * 0.48;

      // 1. Expressive Animated Monkey Tail (sweeping cleanly backward & upward into open silhouette space)
      const tw = spec.tailWave ?? 0;
      const te = spec.tailExtend ?? 0;
      const tailRootX = ox - 4;
      const tailRootY = waistY + 2;
      const tailMidX = ox - 13 - te;
      const tailMidY = waistY + 3 + tw * 0.35;
      const tailTipX = ox - 17 - te * 1.25;
      const tailTipY = waistY - 7 + tw;
      drawMonkeyTail(bodyLayer, tailRootX, tailRootY, tailMidX, tailMidY, tailTipX, tailTipY);

      // 2. Rear/Left Leg (darker purple school pants + crisp sneaker — clear sky gap vs front leg)
      const bHip = spec.backHip ?? [ox - 4, waistY + 2];
      const bKnee = spec.backKnee ?? [ox - 9, groundBaseY - 9 + crouch * 0.35];
      const bFoot = spec.backFoot ?? [ox - 11, groundBaseY - 2];

      drawTaperedCapsule(bodyLayer, bHip[0], bHip[1], 2.7, bKnee[0], bKnee[1], 2.4, C.UNI_BACK_MID, C.UNI_BACK_SHAD);
      drawTaperedCapsule(bodyLayer, bKnee[0], bKnee[1], 2.3, bFoot[0], bFoot[1] - 2, 1.9, C.UNI_BACK_SHAD, C.UNI_BACK_DEEP, C.UNI_BACK_MID);
      drawSneaker(bodyLayer, bFoot[0], bFoot[1], true);

      // 3. Lead/Right Arm (Purple Gakuran Sleeve + White Cuff + Tan Monkey Fist projecting FORWARD)
      const bSh = spec.backShoulder ?? [torsoCx + 4, chestY + 1];
      const bEl = spec.backElbow ?? [torsoCx + 10, chestY + 5];
      const bHa = spec.backHand ?? [torsoCx + 15, chestY - 1];

      drawTaperedCapsule(bodyLayer, bSh[0], bSh[1], 2.0, bEl[0], bEl[1], 1.8, C.UNI_BACK_MID, C.UNI_BACK_SHAD, C.UNI_MID);
      drawTaperedCapsule(bodyLayer, bEl[0], bEl[1], 1.8, bHa[0], bHa[1], 1.6, C.UNI_BACK_MID, C.UNI_BACK_SHAD, C.UNI_MID);
      // White cuff ring near wrist
      drawEllipse(bodyLayer, (bEl[0] + bHa[0] * 2.5) / 3.5, (bEl[1] + bHa[1] * 2.5) / 3.5, 1.7, 1.5, C.CUFF_SHAD);
      // Tan monkey fist
      drawEllipse(bodyLayer, bHa[0], bHa[1], 2.3, 2.0, C.SKIN_MID);
      setPx(bodyLayer, Math.round(bHa[0] + 1), Math.round(bHa[1] - 1), C.SKIN_HIGH);
      setPx(bodyLayer, Math.round(bHa[0] - 1), Math.round(bHa[1] + 1), C.SKIN_SHAD);

      // 4. Front/Right Leg (brighter purple school pants + crisp sneaker)
      const fHip = spec.frontHip ?? [ox + 3, waistY + 2];
      const fKnee = spec.frontKnee ?? [ox + 8, groundBaseY - 9 + crouch * 0.35];
      const fFoot = spec.frontFoot ?? [ox + 10, groundBaseY - 2];

      drawTaperedCapsule(bodyLayer, fHip[0], fHip[1], 2.9, fKnee[0], fKnee[1], 2.5, C.UNI_MID, C.UNI_SHAD, C.UNI_HIGH);
      drawTaperedCapsule(bodyLayer, fKnee[0], fKnee[1], 2.4, fFoot[0], fFoot[1] - 2, 2.0, C.UNI_MID, C.UNI_SHAD, C.UNI_HIGH);
      setPx(bodyLayer, Math.round(fKnee[0] + 1), Math.round(fKnee[1] - 1), C.UNI_HIGH);
      drawSneaker(bodyLayer, fFoot[0], fFoot[1], false);

      // Precompute Head Coordinates so neck renders cleanly BEHIND the gakuran collar
      const hx = Math.round(torsoCx + 1 + (spec.headTilt ?? 0));
      const hy = Math.round(chestY - 8 + (spec.headYOffset ?? 0));
      const hb = spec.hairBounce ?? 0;

      // Clear visible neck drawn BEFORE collar for clean jaw-to-collar notch
      drawRect(bodyLayer, hx - 2, hy + 3, 4, 3, C.FUR_SHAD);
      setPx(bodyLayer, hx, hy + 3, C.SKIN_SHAD);

      // 5. Fitted Purple Japanese School Uniform Torso (Gakuran Jacket)
      drawTaperedCapsule(bodyLayer, ox, waistY + 1, 3.8, torsoCx, chestY, 4.9, C.UNI_MID, C.UNI_SHAD, C.UNI_HIGH);
      // Crisp gakuran jacket hem flap at waist (kept clean above leg gap)
      drawRect(bodyLayer, Math.round(ox - 4), Math.round(waistY - 1), 9, 3, C.UNI_MID);
      drawRect(bodyLayer, Math.round(ox - 4), Math.round(waistY + 1), 9, 1, C.UNI_DEEP);
      // High purple gakuran standing collar & tiny white undershirt V-notch
      drawRect(bodyLayer, Math.round(torsoCx - 3), Math.round(chestY - 4), 7, 3, C.UNI_HIGH);
      drawRect(bodyLayer, Math.round(torsoCx - 2), Math.round(chestY - 3), 5, 2, C.UNI_MID);
      setPx(bodyLayer, Math.round(torsoCx + 1), Math.round(chestY - 3), C.CUFF_WHITE);
      setPx(bodyLayer, Math.round(torsoCx + 2), Math.round(chestY - 2), C.GOLD_HIGH);
      // Gold school buttons down jacket front
      setPx(bodyLayer, Math.round(torsoCx + 2), Math.round(chestY), C.GOLD_MID);
      setPx(bodyLayer, Math.round(torsoCx + 2), Math.round(chestY + 3), C.GOLD_MID);
      setPx(bodyLayer, Math.round(torsoCx + 1), Math.round(chestY + 6), C.GOLD_MID);

      // Subtle purple jacket shoulder seam highlights
      drawEllipse(bodyLayer, torsoCx - 4.5, chestY - 0.5, 2.2, 1.7, C.UNI_MID);
      setPx(bodyLayer, Math.round(torsoCx - 5), Math.round(chestY - 1), C.UNI_HIGH);
      drawEllipse(bodyLayer, torsoCx + 4.5, chestY - 0.5, 2.2, 1.7, C.UNI_HIGH);

      // 6. Expressive Monkey Head + Side Ears + Wild Tousled Hair

      // Monkey Side Ears (round, prominent in silhouette!)
      drawEllipse(bodyLayer, hx - 5, hy + 0.5, 2.2, 2.2, C.FUR_MID);
      drawEllipse(bodyLayer, hx - 5, hy + 0.5, 1.2, 1.2, C.SKIN_MID);
      drawEllipse(bodyLayer, hx + 4.5, hy + 0.5, 1.5, 1.8, C.FUR_MID);
      setPx(bodyLayer, hx + 5, hy + 1, C.SKIN_MID);

      // Monkey Head Cranium (warm chestnut fur)
      drawEllipse(bodyLayer, hx, hy, 4.5, 4.3, C.FUR_MID);
      drawEllipse(bodyLayer, hx - 1, hy - 1, 3.2, 3.0, C.FUR_HIGH);

      // Warm Tan/Cream Monkey Face Mask & Rounded Muzzle
      drawEllipse(bodyLayer, hx + 2, hy + 0.5, 2.8, 2.2, C.SKIN_MID);
      drawEllipse(bodyLayer, hx + 2.5, hy + 2.1, 3.0, 1.8, C.SKIN_MID);
      drawEllipse(bodyLayer, hx + 2, hy + 1.5, 1.8, 1.1, C.SKIN_HIGH);
      // Cute monkey nose & mouth expression
      setPx(bodyLayer, hx + 4, hy + 1, C.FUR_DEEP);
      if (spec.mouthOpen) {
        drawRect(bodyLayer, hx + 2, hy + 3, 2, 1, C.FUR_DEEP);
      } else {
        setPx(bodyLayer, hx + 3, hy + 3, C.SKIN_SHAD);
      }

      // Expressive Friendly-Spirited Eyes & Brow
      setPx(bodyLayer, hx + 1, hy, C.EYE_WHITE);
      setPx(bodyLayer, hx + 2, hy, C.EYE_PUPIL);
      setPx(bodyLayer, hx + 3, hy, C.EYE_WHITE);
      setPx(bodyLayer, hx + 1, hy - 1, C.OUTLINE);
      setPx(bodyLayer, hx + 2, hy - 1, C.OUTLINE);

      // Wild Tousled / Messy Spiky Hair Silhouette (peinado alborotado!)
      // Recognizable messy tufts bursting asymmetrically in front, top & back
      drawEllipse(bodyLayer, hx - 1, hy - 4, 4.8, 2.2, C.HAIR_DARK);
      // Back-down messy tuft
      drawTaperedCapsule(bodyLayer, hx - 4, hy - 3, 1.7, hx - 9, hy - 1 + hb * 0.5, 0.55, C.HAIR_MID, C.HAIR_DEEP, C.HAIR_LIGHT);
      // Upper-back wild spike
      drawTaperedCapsule(bodyLayer, hx - 3, hy - 4, 1.8, hx - 9, hy - 9 + hb, 0.55, C.HAIR_MID, C.HAIR_DARK, C.HAIR_LIGHT);
      // Tall center cowlick spike
      drawTaperedCapsule(bodyLayer, hx - 1, hy - 5, 1.9, hx - 3, hy - 12 + hb, 0.55, C.HAIR_MID, C.HAIR_DARK, C.HAIR_LIGHT);
      // Forward crown spike
      drawTaperedCapsule(bodyLayer, hx + 1, hy - 5, 1.8, hx + 4, hy - 11 + hb, 0.55, C.HAIR_MID, C.HAIR_DARK, C.HAIR_LIGHT);
      // Messy front bangs sweeping forward over brow
      drawTaperedCapsule(bodyLayer, hx + 2, hy - 4, 1.5, hx + 7, hy - 6 + hb * 0.6, 0.5, C.HAIR_MID, C.HAIR_DEEP, C.HAIR_LIGHT);
      drawTaperedCapsule(bodyLayer, hx + 2, hy - 3, 1.1, hx + 6, hy - 2, 0.45, C.HAIR_DARK, C.HAIR_DEEP);
      // Sideburn tuft cleanly framing ear
      drawTaperedCapsule(bodyLayer, hx - 3, hy - 2, 1.1, hx - 4, hy + 2, 0.5, C.HAIR_DARK, C.HAIR_DEEP);

      // 7. Rear/Near Arm (Purple Gakuran Sleeve -> White Cuff -> Tan Monkey Fist)
      //    Clean sky triangle between elbow and torso so arm & tail stay distinct!
      const fSh = spec.frontShoulder ?? [torsoCx - 5, chestY + 1];
      const fEl = spec.frontElbow ?? [torsoCx - 11, chestY + 6];
      const fHa = spec.frontHand ?? [torsoCx - 4, chestY + 5];

      drawEllipse(bodyLayer, fSh[0], fSh[1], 2.2, 2.0, C.UNI_HIGH);
      drawTaperedCapsule(bodyLayer, fSh[0], fSh[1], 2.0, fEl[0], fEl[1], 1.9, C.UNI_MID, C.UNI_SHAD, C.UNI_HIGH);
      drawTaperedCapsule(
        bodyLayer,
        fEl[0],
        fEl[1],
        1.9,
        (fEl[0] + fHa[0]) * 0.55,
        (fEl[1] + fHa[1]) * 0.55,
        1.8,
        C.UNI_MID,
        C.UNI_SHAD,
        C.UNI_HIGH
      );
      // Crisp white gakuran sleeve cuff
      drawTaperedCapsule(
        bodyLayer,
        (fEl[0] + fHa[0]) * 0.52,
        (fEl[1] + fHa[1]) * 0.52,
        1.8,
        (fEl[0] + fHa[0] * 3) * 0.25,
        (fEl[1] + fHa[1] * 3) * 0.25,
        1.8,
        C.CUFF_WHITE,
        C.CUFF_SHAD,
        C.CUFF_WHITE
      );
      // Tan monkey fist
      drawCapsule(
        bodyLayer,
        (fEl[0] + fHa[0] * 3) * 0.25,
        (fEl[1] + fHa[1] * 3) * 0.25,
        fHa[0],
        fHa[1],
        2.0,
        C.SKIN_MID,
        C.SKIN_SHAD,
        C.SKIN_HIGH
      );
      drawEllipse(bodyLayer, fHa[0], fHa[1], 2.3, 2.0, C.SKIN_HIGH);
      setPx(bodyLayer, Math.round(fHa[0] - 1), Math.round(fHa[1] + 1), C.SKIN_SHAD);
    }

    // Crisp 1px Exterior Silhouette Outline ONLY around outside perimeter
    const characterGrid = bodyLayer.map((row) => [...row]);
    for (let y = 1; y < virtH - 1; y++) {
      for (let x = 1; x < virtW - 1; x++) {
        if (bodyLayer[y][x]) continue;
        if (
          bodyLayer[y - 1][x] ||
          bodyLayer[y + 1][x] ||
          bodyLayer[y][x - 1] ||
          bodyLayer[y][x + 1]
        ) {
          characterGrid[y][x] = spec.hitFlash ? C.VFX_CRIMSON : C.OUTLINE;
        }
      }
    }

    return { characterGrid, shadowGrid };
  };

  const makeHitboxes = (
    bodyX: number,
    bodyY: number,
    bodyW: number,
    bodyH: number,
    strike?: { x: number; y: number; w: number; h: number; name: string }
  ): Hitbox[] => {
    const list: Hitbox[] = [
      {
        id: `hb-body-${Math.round(bodyX)}-${Math.round(bodyY)}`,
        type: 'hurtbox',
        x: Math.round((bodyX + DX) * baseScaleX),
        y: Math.round((bodyY + DY) * baseScaleY),
        w: Math.max(4, Math.round(bodyW * baseScaleX)),
        h: Math.max(4, Math.round(bodyH * baseScaleY)),
        name: 'Body Hurtbox',
      },
    ];
    if (strike) {
      list.push({
        id: `hb-atk-${Math.round(strike.x)}-${Math.round(strike.y)}`,
        type: 'hitbox',
        x: Math.round((strike.x + DX) * baseScaleX),
        y: Math.round((strike.y + DY) * baseScaleY),
        w: Math.max(3, Math.round(strike.w * baseScaleX)),
        h: Math.max(3, Math.round(strike.h * baseScaleY)),
        name: strike.name,
      });
    }
    return list;
  };

  const frames: Frame[] = [];
  const moveGroups: LayerGroup[] = [];
  const actionTags: ActionTag[] = [];
  const moveClips: AnimationClip[] = [];

  interface FrameDraft {
    name: string;
    ticks: number;
    phase: 'neutral' | 'startup' | 'active' | 'recovery';
    pose: FighterPoseSpec;
    hurtbox?: [number, number, number, number];
    hit?: { x: number; y: number; w: number; h: number; name: string };
    drawAttack?: (grid: (string | null)[][]) => void;
    drawAura?: (grid: (string | null)[][]) => void;
    drawProjectile?: (grid: (string | null)[][]) => void;
    drawSparks?: (grid: (string | null)[][]) => void;
  }

  const pushMoveGroup = (
    id: string,
    name: string,
    color: string,
    category: LayerGroup['category'],
    playbackMode: 'loop' | 'pingpong' | 'once',
    fps: number,
    drafts: FrameDraft[],
    collapsed: boolean = true
  ) => {
    const frameIndices: number[] = [];
    const usesAttack = drafts.some((d) => Boolean(d.drawAttack));
    const usesAura = drafts.some((d) => Boolean(d.drawAura));
    const usesProjectile = drafts.some((d) => Boolean(d.drawProjectile));
    const usesSparks = drafts.some((d) => Boolean(d.drawSparks));

    for (const d of drafts) {
      const idx = frames.length;
      frameIndices.push(idx);

      const { characterGrid, shadowGrid } = renderUnifiedFighter(d.pose);
      const [hx, hy, hw, hh] = d.hurtbox ?? [19, 15, 24, 40];

      const layers: Layer[] = [
        {
          id: `l-${id}-${idx + 1}-shadow`,
          trackId: `${id}-shadow`,
          name: 'Sombra Dinámica',
          groupId: id,
          visible: true,
          locked: false,
          opacity: 0.45,
          fillOpacity: 1,
          blendMode: 'normal',
          layerType: 'raster',
          colorTag: '#64748b',
          pixels: shadowGrid,
        },
        {
          id: `l-${id}-${idx + 1}-character`,
          trackId: `${id}-character`,
          name: 'Personaje',
          groupId: id,
          visible: true,
          locked: false,
          opacity: 1,
          fillOpacity: 1,
          blendMode: 'normal',
          layerType: 'raster',
          colorTag: color,
          pixels: characterGrid,
        },
      ];

      if (usesAttack) {
        const fxAttackGrid = newLayerGrid();
        if (d.drawAttack) d.drawAttack(fxAttackGrid);
        layers.push({
          id: `l-${id}-${idx + 1}-fx-attack`,
          trackId: `${id}-fx-attack`,
          name: 'FX Ataque',
          groupId: id,
          visible: true,
          locked: false,
          opacity: 1,
          fillOpacity: 1,
          blendMode: 'normal',
          layerType: 'animation',
          colorTag: '#c084fc',
          pixels: fxAttackGrid,
        });
      }

      if (usesAura) {
        const fxAuraGrid = newLayerGrid();
        if (d.drawAura) d.drawAura(fxAuraGrid);
        layers.push({
          id: `l-${id}-${idx + 1}-fx-aura`,
          trackId: `${id}-fx-aura`,
          name: 'FX Aura',
          groupId: id,
          visible: true,
          locked: false,
          opacity: 0.94,
          fillOpacity: 1,
          blendMode: 'screen',
          layerType: 'animation',
          colorTag: '#d946ef',
          pixels: fxAuraGrid,
        });
      }

      if (usesProjectile) {
        const fxProjectileGrid = newLayerGrid();
        if (d.drawProjectile) d.drawProjectile(fxProjectileGrid);
        layers.push({
          id: `l-${id}-${idx + 1}-fx-projectile`,
          trackId: `${id}-fx-projectile`,
          name: 'FX Proyectil',
          groupId: id,
          visible: true,
          locked: false,
          opacity: 1,
          fillOpacity: 1,
          blendMode: 'normal',
          layerType: 'animation',
          colorTag: '#67e8f9',
          pixels: fxProjectileGrid,
        });
      }

      if (usesSparks) {
        const fxSparksGrid = newLayerGrid();
        if (d.drawSparks) d.drawSparks(fxSparksGrid);
        layers.push({
          id: `l-${id}-${idx + 1}-fx-sparks`,
          trackId: `${id}-fx-sparks`,
          name: 'Hit Sparks / Partículas',
          groupId: id,
          visible: true,
          locked: false,
          opacity: 1,
          fillOpacity: 1,
          blendMode: 'normal',
          layerType: 'animation',
          colorTag: '#facc15',
          pixels: fxSparksGrid,
        });
      }

      frames.push({
        id: `frame-demo-${idx + 1}`,
        name: d.name,
        durationTicks: d.ticks,
        durationMs: Math.round((d.ticks / 60) * 1000),
        phase: d.phase,
        groupId: id,
        hitboxes: makeHitboxes(hx, hy, hw, hh, d.hit),
        layers,
      });
    }

    moveGroups.push({
      id,
      name,
      color,
      category,
      frameIndices,
      collapsed,
      visible: true,
      locked: false,
      playbackMode,
      fps,
    });

    actionTags.push({
      id: `tag-${id}`,
      name,
      color,
      frameIndices,
      playbackMode,
      category,
    });

    moveClips.push({
      id: `clip-${id}`,
      name,
      frameIndices,
      loop: playbackMode !== 'once',
      fps,
      playbackMode,
    });
  };

  // =========================================================================
  // 1. MOVESET BASE (10 GRUPOS INDEPENDIENTES)
  // =========================================================================

  // 1. Idle (4 frames — bouncy monkey guard + rhythmic swaying tail + messy hair bounce)
  pushMoveGroup(
    'group-idle',
    'Idle',
    '#9333ea',
    'Idle',
    'pingpong',
    10,
    [
      { name: 'Idle 1', ticks: 5, phase: 'neutral', pose: { oy: 0, tailWave: 0, hairBounce: 0 } },
      { name: 'Idle 2', ticks: 5, phase: 'neutral', pose: { oy: 1, tailWave: -2, hairBounce: 1 } },
      { name: 'Idle 3', ticks: 5, phase: 'neutral', pose: { oy: 1, tailWave: -4, hairBounce: 1 } },
      { name: 'Idle 4', ticks: 5, phase: 'neutral', pose: { oy: 0, tailWave: 2, hairBounce: 0 } },
    ],
    false
  );

  // 2. Walk (4 frames — jaunty monkey stride + swinging tail)
  pushMoveGroup('group-walk', 'Walk', '#10b981', 'Movement', 'loop', 12, [
    {
      name: 'Walk 1', ticks: 4, phase: 'neutral',
      pose: { leanX: 2, oy: 0, tailWave: 1, tailExtend: 1, backHip: [26, 40], backKnee: [21, 47], backFoot: [18, 53], frontHip: [33, 40], frontKnee: [39, 46], frontFoot: [42, 53], backShoulder: [35, 29], backElbow: [40, 33], backHand: [44, 28], frontShoulder: [26, 29], frontElbow: [21, 34], frontHand: [26, 33] },
    },
    {
      name: 'Walk 2', ticks: 4, phase: 'neutral',
      pose: { leanX: 3, oy: -1, tailWave: -2, tailExtend: 2, hairBounce: -1, backHip: [27, 39], backKnee: [25, 46], backFoot: [24, 52], frontHip: [33, 39], frontKnee: [36, 46], frontFoot: [35, 53], backShoulder: [36, 28], backElbow: [40, 32], backHand: [43, 27], frontShoulder: [27, 28], frontElbow: [22, 33], frontHand: [28, 32] },
    },
    {
      name: 'Walk 3', ticks: 4, phase: 'neutral',
      pose: { leanX: 2, oy: 0, tailWave: 2, tailExtend: 1, backHip: [27, 40], backKnee: [34, 47], backFoot: [39, 53], frontHip: [32, 40], frontKnee: [25, 47], frontFoot: [21, 53], backShoulder: [35, 29], backElbow: [39, 33], backHand: [42, 29], frontShoulder: [26, 29], frontElbow: [22, 34], frontHand: [28, 32] },
    },
    {
      name: 'Walk 4', ticks: 4, phase: 'neutral',
      pose: { leanX: 2, oy: -1, tailWave: -1, hairBounce: -1, backHip: [26, 39], backKnee: [25, 46], backFoot: [24, 53], frontHip: [33, 39], frontKnee: [35, 45], frontFoot: [35, 51], backShoulder: [36, 28], backElbow: [41, 32], backHand: [44, 27], frontShoulder: [26, 28], frontElbow: [22, 34], frontHand: [28, 33] },
    },
  ]);

  // 3. Run (4 frames — low nimble dash lean + streaming tail + matte dust puffs)
  pushMoveGroup('group-run', 'Run', '#06b6d4', 'Movement', 'loop', 14, [
    {
      name: 'Run 1', ticks: 3, phase: 'neutral', hurtbox: [18, 16, 27, 38],
      pose: { leanX: 8, oy: 1, headTilt: 2, tailWave: 4, tailExtend: 5, hairBounce: 1, backShoulder: [37, 29], backElbow: [43, 33], backHand: [47, 29], frontShoulder: [27, 29], frontElbow: [20, 33], frontHand: [17, 28], backHip: [26, 40], backKnee: [19, 46], backFoot: [14, 51], frontHip: [35, 40], frontKnee: [43, 45], frontFoot: [46, 53] },
      drawSparks: (g) => { drawDustPuff(g, 14, 53, 3.4, C.DUST_HIGH, C.DUST_MID, C.DUST_DARK); },
    },
    {
      name: 'Run 2', ticks: 3, phase: 'neutral', hurtbox: [18, 16, 27, 38],
      pose: { leanX: 9, oy: -1, headTilt: 2, tailWave: 2, tailExtend: 6, hairBounce: 1, backShoulder: [38, 27], backElbow: [44, 30], backHand: [47, 24], frontShoulder: [28, 28], frontElbow: [21, 33], frontHand: [26, 35], backHip: [27, 39], backKnee: [32, 45], backFoot: [28, 52], frontHip: [35, 39], frontKnee: [29, 46], frontFoot: [22, 51] },
      drawSparks: (g) => { drawDustPuff(g, 16, 53, 2.6, C.DUST_HIGH, C.DUST_MID, C.DUST_DARK); },
    },
    {
      name: 'Run 3', ticks: 3, phase: 'neutral', hurtbox: [18, 16, 27, 38],
      pose: { leanX: 8, oy: 1, headTilt: 2, tailWave: 5, tailExtend: 5, hairBounce: 1, backShoulder: [37, 29], backElbow: [42, 32], backHand: [46, 28], frontShoulder: [27, 29], frontElbow: [20, 33], frontHand: [18, 30], backHip: [27, 40], backKnee: [37, 45], backFoot: [42, 53], frontHip: [34, 40], frontKnee: [24, 46], frontFoot: [16, 50] },
      drawSparks: (g) => { drawDustPuff(g, 14, 53, 3.4, C.DUST_HIGH, C.DUST_MID, C.DUST_DARK); },
    },
    {
      name: 'Run 4', ticks: 3, phase: 'neutral', hurtbox: [18, 16, 27, 38],
      pose: { leanX: 9, oy: -1, headTilt: 2, tailWave: 3, tailExtend: 6, hairBounce: 1, backShoulder: [38, 27], backElbow: [43, 31], backHand: [47, 28], frontShoulder: [28, 28], frontElbow: [21, 33], frontHand: [27, 34], backHip: [27, 39], backKnee: [26, 45], backFoot: [24, 53], frontHip: [35, 39], frontKnee: [41, 44], frontFoot: [43, 50] },
    },
  ]);

  // 4. Jump (4 frames — springy monkey leap + tucked knees + swirling tail)
  pushMoveGroup('group-jump', 'Jump', '#8b5cf6', 'Movement', 'once', 11, [
    {
      name: 'Jump Takeoff', ticks: 3, phase: 'startup', hurtbox: [18, 22, 26, 33],
      pose: { leanX: 2, crouchDrop: 5, tailWave: 3, shadowScale: 1.15, backShoulder: [36, 33], backElbow: [41, 36], backHand: [45, 32], frontShoulder: [26, 33], frontElbow: [20, 37], frontHand: [25, 39], backHip: [26, 43], backKnee: [20, 48], backFoot: [21, 54], frontHip: [33, 43], frontKnee: [40, 47], frontFoot: [39, 54] },
      drawSparks: (g) => { drawDustPuff(g, 19, 54, 3.2, C.DUST_HIGH, C.DUST_MID, C.DUST_DARK); drawDustPuff(g, 41, 54, 3.2, C.DUST_HIGH, C.DUST_MID, C.DUST_DARK); },
    },
    {
      name: 'Jump Rising', ticks: 4, phase: 'neutral', hurtbox: [18, 10, 26, 35],
      pose: { leanX: 3, oy: -7, tailWave: 6, tailExtend: 3, hairBounce: 1, shadowScale: 0.72, backShoulder: [36, 23], backElbow: [42, 19], backHand: [46, 14], frontShoulder: [26, 24], frontElbow: [20, 28], frontHand: [23, 22], backHip: [26, 33], backKnee: [22, 41], backFoot: [20, 49], frontHip: [33, 32], frontKnee: [41, 36], frontFoot: [39, 44] },
      drawSparks: (g) => { drawArcSweep(g, 31, 50, 9, 2.0, 10, 170, 0.9, C.VFX_VIOLET_DEEP, C.VFX_VIOLET_HIGH, C.VFX_CORE); },
    },
    {
      name: 'Jump Apex', ticks: 4, phase: 'neutral', hurtbox: [18, 5, 26, 34],
      pose: { leanX: 4, oy: -12, tailWave: 7, tailExtend: 4, hairBounce: 1, shadowScale: 0.55, backShoulder: [36, 18], backElbow: [43, 15], backHand: [47, 11], frontShoulder: [26, 19], frontElbow: [20, 24], frontHand: [22, 19], backHip: [26, 28], backKnee: [21, 35], backFoot: [19, 43], frontHip: [33, 27], frontKnee: [42, 30], frontFoot: [40, 38] },
      drawSparks: (g) => { drawArcSweep(g, 31, 45, 8, 1.8, 15, 165, 0.8, C.VFX_VIOLET_DEEP, C.VFX_CYAN, C.VFX_CORE); },
    },
    {
      name: 'Jump Landing', ticks: 3, phase: 'recovery', hurtbox: [18, 21, 26, 34],
      pose: { leanX: 2, crouchDrop: 4, tailWave: -2, shadowScale: 1.15, backShoulder: [36, 32], backElbow: [41, 35], backHand: [45, 31], frontShoulder: [26, 32], frontElbow: [20, 36], frontHand: [25, 37], backHip: [26, 42], backKnee: [20, 47], backFoot: [21, 54], frontHip: [33, 42], frontKnee: [41, 47], frontFoot: [39, 54] },
      drawSparks: (g) => { drawDustPuff(g, 19, 54, 3.4, C.DUST_HIGH, C.DUST_MID, C.DUST_DARK); drawDustPuff(g, 41, 54, 3.4, C.DUST_HIGH, C.DUST_MID, C.DUST_DARK); },
    },
  ]);

  // 5. Crouch (2 frames — low agile monkey crouch)
  pushMoveGroup('group-crouch', 'Crouch', '#14b8a6', 'Movement', 'pingpong', 10, [
    {
      name: 'Crouch Guard', ticks: 5, phase: 'neutral', hurtbox: [17, 27, 29, 27],
      pose: { leanX: 2, crouchDrop: 10, tailWave: -3, tailExtend: 3, shadowScale: 1.22, backShoulder: [36, 37], backElbow: [42, 41], backHand: [46, 35], frontShoulder: [25, 37], frontElbow: [19, 41], frontHand: [27, 40], backHip: [25, 45], backKnee: [17, 48], backFoot: [19, 54], frontHip: [34, 45], frontKnee: [43, 47], frontFoot: [41, 54] },
    },
    {
      name: 'Crouch Breath', ticks: 5, phase: 'neutral', hurtbox: [17, 27, 29, 27],
      pose: { leanX: 2, crouchDrop: 9, tailWave: -1, tailExtend: 3, shadowScale: 1.2, backShoulder: [36, 36], backElbow: [42, 40], backHand: [46, 34], frontShoulder: [25, 36], frontElbow: [19, 40], frontHand: [27, 39], backHip: [25, 44], backKnee: [17, 48], backFoot: [19, 54], frontHip: [34, 44], frontKnee: [43, 47], frontFoot: [41, 54] },
    },
  ]);

  // 6. Guard (2 frames — cross-sleeve block + violet energy barrier)
  pushMoveGroup('group-guard', 'Guard', '#38bdf8', 'Movement', 'once', 12, [
    {
      name: 'Guard Block', ticks: 5, phase: 'neutral', hurtbox: [18, 16, 24, 38],
      pose: { leanX: -3, crouchDrop: 2, headTilt: -1, tailWave: -2, backShoulder: [34, 29], backElbow: [40, 32], backHand: [40, 23], frontShoulder: [26, 29], frontElbow: [35, 34], frontHand: [38, 25] },
      drawAttack: (g) => { drawArcSweep(g, 39, 28, 7, 13, -72, 72, 1.3, C.VFX_VIOLET_DEEP, C.VFX_VIOLET_MID, C.VFX_CORE); },
    },
    {
      name: 'Guard Hold', ticks: 4, phase: 'neutral', hurtbox: [18, 16, 24, 38],
      pose: { leanX: -2, crouchDrop: 2, tailWave: -1, backShoulder: [34, 29], backElbow: [40, 32], backHand: [40, 24], frontShoulder: [26, 29], frontElbow: [35, 34], frontHand: [38, 26] },
    },
  ]);

  // 7. Taking Damage (3 frames — startled monkey recoil + star spark)
  pushMoveGroup('group-damage', 'Taking Damage', '#f43f5e', 'Movement', 'once', 12, [
    {
      name: 'Damage Impact', ticks: 4, phase: 'neutral', hurtbox: [15, 15, 25, 39],
      pose: { leanX: -7, headTilt: -3, mouthOpen: true, hitFlash: true, tailWave: -6, tailExtend: 3, hairBounce: -1, backShoulder: [31, 29], backElbow: [36, 25], backHand: [41, 21], frontShoulder: [22, 29], frontElbow: [16, 33], frontHand: [19, 27] },
      drawSparks: (g) => { drawStarHitSpark(g, 37, 26, 5, C.VFX_CRIMSON, C.VFX_GOLD, C.VFX_CORE); },
    },
    {
      name: 'Damage Stagger', ticks: 4, phase: 'neutral', hurtbox: [14, 16, 25, 38],
      pose: { leanX: -8, crouchDrop: 2, headTilt: -2, mouthOpen: true, tailWave: -4, backShoulder: [30, 31], backElbow: [35, 30], backHand: [39, 34], frontShoulder: [21, 31], frontElbow: [15, 35], frontHand: [18, 31] },
      drawSparks: (g) => { drawStarHitSpark(g, 34, 27, 3, C.VFX_ROSE, C.VFX_GOLD, C.VFX_CORE); },
    },
    {
      name: 'Damage Recover', ticks: 4, phase: 'recovery', hurtbox: [17, 15, 25, 39],
      pose: { leanX: -2, crouchDrop: 1, tailWave: 1, backHand: [42, 28], frontElbow: [20, 34], frontHand: [26, 33] },
    },
  ]);

  // 8. Intro (3 frames — cheeky school-collar adjust / salute -> violet Ki flare)
  pushMoveGroup('group-intro', 'Intro', '#a855f7', 'Idle', 'once', 10, [
    {
      name: 'Intro Bow', ticks: 5, phase: 'neutral',
      pose: { leanX: -1, headTilt: -1, tailWave: 2, backShoulder: [34, 29], backElbow: [38, 34], backHand: [33, 33], frontShoulder: [25, 29], frontElbow: [21, 34], frontHand: [29, 34] },
    },
    {
      name: 'Intro Ignite', ticks: 5, phase: 'neutral',
      pose: { leanX: 1, mouthOpen: true, tailWave: -5, tailExtend: 4, hairBounce: -1, backShoulder: [35, 28], backElbow: [41, 24], backHand: [44, 17], frontShoulder: [25, 29], frontElbow: [18, 33], frontHand: [23, 35] },
      drawAura: (g) => { drawKiFlameAura(g, 30, 54, 12, 35, 1.2, C.VFX_VIOLET_DEEP, C.VFX_VIOLET_MID, C.VFX_VIOLET_HIGH); },
    },
    {
      name: 'Intro Stance', ticks: 5, phase: 'neutral',
      pose: { leanX: 2, tailWave: -2 },
      drawAura: (g) => { drawKiFlameAura(g, 30, 54, 11, 31, 2.4, C.VFX_VIOLET_DEEP, C.VFX_CYAN, C.VFX_CORE); },
    },
  ]);

  // 9. Win (3 frames — triumphant sky fist + swirling gold-violet aura)
  pushMoveGroup('group-win', 'Win', '#eab308', 'Idle', 'once', 10, [
    {
      name: 'Win Raise', ticks: 5, phase: 'neutral',
      pose: { leanX: 0, mouthOpen: true, tailWave: -6, tailExtend: 3, hairBounce: -1, backShoulder: [35, 27], backElbow: [41, 21], backHand: [43, 13], frontShoulder: [25, 28], frontElbow: [19, 33], frontHand: [22, 37] },
      drawAura: (g) => { drawKiFlameAura(g, 30, 54, 12, 36, 0.8, C.VFX_VIOLET_MID, C.VFX_GOLD, C.VFX_CORE); },
    },
    {
      name: 'Win Blaze', ticks: 6, phase: 'neutral',
      pose: { leanX: 1, oy: -1, mouthOpen: true, tailWave: -8, tailExtend: 4, hairBounce: -1, backShoulder: [36, 26], backElbow: [42, 19], backHand: [44, 12], frontShoulder: [25, 28], frontElbow: [18, 30], frontHand: [16, 25] },
      drawAura: (g) => { drawKiFlameAura(g, 30, 54, 13, 39, 2.1, C.VFX_VIOLET_MID, C.VFX_GOLD, C.VFX_CORE); },
      drawSparks: (g) => { drawStarHitSpark(g, 44, 12, 4, C.VFX_VIOLET_MID, C.VFX_GOLD, C.VFX_CORE); },
    },
    {
      name: 'Win Pose', ticks: 6, phase: 'neutral',
      pose: { leanX: 1, tailWave: -4, tailExtend: 2, backShoulder: [35, 27], backElbow: [41, 20], backHand: [43, 13], frontShoulder: [25, 29], frontElbow: [19, 34], frontHand: [21, 38] },
      drawAura: (g) => { drawArcSweep(g, 30, 54, 12, 2.2, 10, 170, 0.9, C.VFX_VIOLET_MID, C.VFX_GOLD, C.VFX_CORE); },
    },
  ]);

  // 10. Lose (3 frames — kneel stagger -> sprawled KO + dust)
  pushMoveGroup('group-lose', 'Lose', '#64748b', 'Idle', 'once', 8, [
    {
      name: 'Lose Kneel', ticks: 5, phase: 'neutral', hurtbox: [17, 25, 26, 29],
      pose: { leanX: -4, crouchDrop: 9, headTilt: -2, tailWave: 3, backShoulder: [31, 36], backElbow: [35, 43], backHand: [39, 46], frontShoulder: [23, 36], frontElbow: [20, 43], frontHand: [26, 48], backHip: [25, 45], backKnee: [21, 50], backFoot: [17, 54], frontHip: [33, 45], frontKnee: [40, 48], frontFoot: [41, 54] },
    },
    {
      name: 'Lose Fall', ticks: 5, phase: 'neutral', hurtbox: [12, 38, 36, 16],
      pose: { leanX: -6, koLying: true, shadowScale: 1.4 },
      drawSparks: (g) => { drawDustPuff(g, 20, 54, 4.0, C.DUST_HIGH, C.DUST_MID, C.DUST_DARK); drawDustPuff(g, 40, 54, 4.0, C.DUST_HIGH, C.DUST_MID, C.DUST_DARK); },
    },
    {
      name: 'Lose Down', ticks: 6, phase: 'neutral', hurtbox: [11, 40, 37, 14],
      pose: { oy: 1, koLying: true, shadowScale: 1.45 },
    },
  ]);

  // =========================================================================
  // 2. ATAQUES: 14 NORMAL HITS
  // =========================================================================

  // Normal 1: Standing LP (Quick Monkey Jab)
  pushMoveGroup('group-normal-1', 'Normal 1', '#f59e0b', 'Normal', 'once', 14, [
    { name: 'N1 Startup', ticks: 2, phase: 'startup', pose: { leanX: -2, tailWave: 2, backShoulder: [34, 29], backElbow: [31, 32], backHand: [36, 30] } },
    {
      name: 'N1 Active', ticks: 4, phase: 'active',
      hit: { x: 42, y: 23, w: 14, h: 8, name: 'Normal 1 Hitbox' },
      pose: { leanX: 6, mouthOpen: true, tailWave: -3, tailExtend: 3, backShoulder: [37, 28], backElbow: [44, 28], backHand: [51, 27], frontShoulder: [27, 29], frontElbow: [19, 33], frontHand: [24, 34] },
      drawAttack: (g) => { drawLine(g, 43, 27, 55, 27, C.VFX_CYAN); drawLine(g, 46, 26, 54, 26, C.VFX_CORE); setPx(g, 55, 27, C.VFX_CORE); },
    },
    { name: 'N1 Recovery', ticks: 3, phase: 'recovery', pose: { leanX: 2, backHand: [45, 29] } },
  ]);

  // Normal 2: Standing MP (Strong Cross Straight)
  pushMoveGroup('group-normal-2', 'Normal 2', '#f59e0b', 'Normal', 'once', 14, [
    { name: 'N2 Startup', ticks: 3, phase: 'startup', pose: { leanX: -3, tailWave: 3, frontShoulder: [25, 29], frontElbow: [17, 32], frontHand: [16, 28], backHand: [41, 27] } },
    {
      name: 'N2 Active', ticks: 4, phase: 'active',
      hit: { x: 43, y: 22, w: 15, h: 10, name: 'Normal 2 Hitbox' },
      pose: { leanX: 7, mouthOpen: true, tailWave: -4, tailExtend: 4, frontShoulder: [35, 28], frontElbow: [44, 28], frontHand: [52, 27], backShoulder: [28, 29], backElbow: [21, 33], backHand: [27, 34], frontHip: [35, 40], frontKnee: [42, 46], frontFoot: [45, 53] },
      drawAttack: (g) => { drawArcSweep(g, 48, 27, 7, 3.0, -55, 55, 1.3, C.VFX_VIOLET_MID, C.VFX_GOLD, C.VFX_CORE); },
    },
    { name: 'N2 Recovery', ticks: 3, phase: 'recovery', pose: { leanX: 3, backHand: [45, 28] } },
  ]);

  // Normal 3: Standing HP (Heavy Lunging Haymaker)
  pushMoveGroup('group-normal-3', 'Normal 3', '#f97316', 'Normal', 'once', 12, [
    { name: 'N3 Startup', ticks: 4, phase: 'startup', pose: { leanX: -5, crouchDrop: 2, tailWave: 4, frontShoulder: [23, 31], frontElbow: [15, 34], frontHand: [13, 29], backHand: [40, 28] } },
    {
      name: 'N3 Active', ticks: 5, phase: 'active',
      hit: { x: 42, y: 20, w: 17, h: 13, name: 'Normal 3 Hitbox' },
      pose: { leanX: 8, mouthOpen: true, tailWave: -5, tailExtend: 5, hairBounce: 1, frontShoulder: [38, 27], frontElbow: [46, 26], frontHand: [53, 25], backShoulder: [28, 29], backElbow: [20, 34], backHand: [24, 36], frontHip: [36, 40], frontKnee: [44, 46], frontFoot: [47, 53] },
      drawAttack: (g) => { drawArcSweep(g, 47, 26, 9, 6.0, -75, 45, 1.5, C.VFX_VIOLET_MID, C.VFX_SPARK, C.VFX_CORE); },
      drawSparks: (g) => { drawStarHitSpark(g, 55, 25, 4, C.VFX_VIOLET_MID, C.VFX_GOLD, C.VFX_CORE); },
    },
    { name: 'N3 Recovery', ticks: 4, phase: 'recovery', pose: { leanX: 3, backHand: [44, 28] } },
  ]);

  // Normal 4: Standing LK (Snap Low Kick)
  pushMoveGroup('group-normal-4', 'Normal 4', '#f59e0b', 'Normal', 'once', 14, [
    { name: 'N4 Startup', ticks: 2, phase: 'startup', pose: { leanX: -1, tailWave: -2, frontHip: [33, 39], frontKnee: [39, 41], frontFoot: [37, 48] } },
    {
      name: 'N4 Active', ticks: 4, phase: 'active',
      hit: { x: 39, y: 39, w: 15, h: 8, name: 'Normal 4 Hitbox' },
      pose: { leanX: -2, tailWave: -4, tailExtend: 3, frontHip: [33, 39], frontKnee: [43, 42], frontFoot: [51, 44], backHand: [41, 27], frontElbow: [19, 33] },
      drawAttack: (g) => { drawLine(g, 44, 43, 54, 44, C.VFX_CYAN); drawLine(g, 46, 42, 53, 43, C.VFX_CORE); },
    },
  ]);

  // Normal 5: Standing MK (Mid Side Thrust Kick)
  pushMoveGroup('group-normal-5', 'Normal 5', '#f59e0b', 'Normal', 'once', 13, [
    { name: 'N5 Startup', ticks: 3, phase: 'startup', pose: { leanX: -3, tailWave: -3, frontHip: [32, 38], frontKnee: [39, 35], frontFoot: [34, 43] } },
    {
      name: 'N5 Active', ticks: 4, phase: 'active',
      hit: { x: 40, y: 29, w: 17, h: 10, name: 'Normal 5 Hitbox' },
      pose: { leanX: -5, mouthOpen: true, tailWave: -6, tailExtend: 4, frontHip: [33, 38], frontKnee: [44, 35], frontFoot: [53, 33], backHand: [37, 27], frontElbow: [18, 32], frontHand: [22, 27] },
      drawAttack: (g) => { drawArcSweep(g, 48, 33, 8, 3.8, -55, 55, 1.3, C.VFX_VIOLET_MID, C.VFX_GOLD, C.VFX_CORE); },
    },
    { name: 'N5 Recovery', ticks: 3, phase: 'recovery', pose: { leanX: 1, frontHip: [33, 40], frontKnee: [39, 46], frontFoot: [41, 53] } },
  ]);

  // Normal 6: Standing HK (High Roundhouse Kick)
  pushMoveGroup('group-normal-6', 'Normal 6', '#f97316', 'Normal', 'once', 12, [
    { name: 'N6 Startup', ticks: 4, phase: 'startup', pose: { leanX: -4, tailWave: -4, frontHip: [32, 38], frontKnee: [40, 32], frontFoot: [35, 40] } },
    {
      name: 'N6 Active', ticks: 5, phase: 'active',
      hit: { x: 39, y: 19, w: 18, h: 14, name: 'Normal 6 Hitbox' },
      pose: { leanX: -6, mouthOpen: true, tailWave: -7, tailExtend: 5, frontHip: [33, 37], frontKnee: [44, 29], frontFoot: [53, 23], backShoulder: [30, 28], backElbow: [35, 30], backHand: [38, 25], frontShoulder: [22, 29], frontElbow: [15, 32], frontHand: [18, 27] },
      drawAttack: (g) => { drawArcSweep(g, 43, 29, 12, 9, -75, 28, 1.5, C.VFX_VIOLET_MID, C.VFX_GOLD, C.VFX_CORE); },
      drawSparks: (g) => { drawStarHitSpark(g, 54, 23, 3, C.VFX_VIOLET_MID, C.VFX_GOLD, C.VFX_CORE); },
    },
    { name: 'N6 Recovery', ticks: 4, phase: 'recovery', pose: { leanX: 0, frontKnee: [38, 46], frontFoot: [41, 53] } },
  ]);

  // Normal 7: Close LP (Sharp Palm Strike)
  pushMoveGroup('group-normal-7', 'Normal 7', '#fbbf24', 'Normal', 'once', 14, [
    { name: 'N7 Startup', ticks: 2, phase: 'startup', pose: { leanX: 1, backShoulder: [35, 29], backElbow: [32, 32], backHand: [37, 29] } },
    {
      name: 'N7 Active', ticks: 3, phase: 'active',
      hit: { x: 41, y: 23, w: 12, h: 8, name: 'Normal 7 Hitbox' },
      pose: { leanX: 5, tailWave: -2, backShoulder: [37, 28], backElbow: [43, 28], backHand: [49, 27] },
      drawAttack: (g) => { drawArcSweep(g, 49, 27, 3.5, 5, -75, 75, 1.1, C.VFX_BLUE, C.VFX_CYAN, C.VFX_CORE); },
    },
  ]);

  // Normal 8: Close MP (Rising Body Uppercut)
  pushMoveGroup('group-normal-8', 'Normal 8', '#fbbf24', 'Normal', 'once', 13, [
    { name: 'N8 Startup', ticks: 3, phase: 'startup', pose: { leanX: 0, crouchDrop: 3, frontElbow: [21, 37], frontHand: [26, 40] } },
    {
      name: 'N8 Active', ticks: 4, phase: 'active',
      hit: { x: 40, y: 23, w: 13, h: 12, name: 'Normal 8 Hitbox' },
      pose: { leanX: 5, mouthOpen: true, tailWave: -4, backShoulder: [36, 29], backElbow: [43, 32], backHand: [47, 24], frontElbow: [20, 34], frontHand: [25, 34] },
      drawAttack: (g) => { drawArcSweep(g, 44, 28, 5, 8, -75, 70, 1.4, C.VFX_VIOLET_MID, C.VFX_GOLD, C.VFX_CORE); },
    },
  ]);

  // Normal 9: Close HP (Fierce Elbow Smash)
  pushMoveGroup('group-normal-9', 'Normal 9', '#f97316', 'Normal', 'once', 12, [
    { name: 'N9 Startup', ticks: 3, phase: 'startup', pose: { leanX: -2, backShoulder: [34, 28], backElbow: [38, 23], backHand: [33, 27] } },
    {
      name: 'N9 Active', ticks: 4, phase: 'active',
      hit: { x: 39, y: 20, w: 15, h: 11, name: 'Normal 9 Hitbox' },
      pose: { leanX: 7, mouthOpen: true, tailWave: -5, tailExtend: 3, backShoulder: [38, 27], backElbow: [48, 26], backHand: [41, 24] },
      drawAttack: (g) => { drawArcSweep(g, 48, 26, 5, 6, -65, 65, 1.5, C.VFX_CRIMSON, C.VFX_VIOLET_HIGH, C.VFX_CORE); },
      drawSparks: (g) => { drawStarHitSpark(g, 51, 26, 4, C.VFX_VIOLET_MID, C.VFX_GOLD, C.VFX_CORE); },
    },
    { name: 'N9 Recovery', ticks: 3, phase: 'recovery', pose: { leanX: 2, backHand: [43, 28] } },
  ]);

  // Normal 10: Close LK (Driving Knee Strike)
  pushMoveGroup('group-normal-10', 'Normal 10', '#fbbf24', 'Normal', 'once', 14, [
    { name: 'N10 Startup', ticks: 2, phase: 'startup', pose: { leanX: 2, frontHip: [33, 39], frontKnee: [38, 43], frontFoot: [35, 50] } },
    {
      name: 'N10 Active', ticks: 4, phase: 'active',
      hit: { x: 38, y: 31, w: 13, h: 10, name: 'Normal 10 Hitbox' },
      pose: { leanX: 4, mouthOpen: true, tailWave: -4, frontHip: [34, 38], frontKnee: [46, 35], frontFoot: [39, 45], backHand: [44, 26], frontElbow: [20, 33] },
      drawAttack: (g) => { drawArcSweep(g, 46, 35, 4, 5, -75, 60, 1.1, C.VFX_BLUE, C.VFX_CYAN, C.VFX_CORE); },
    },
  ]);

  // Normal 11: Command Overhead (Two-Handed Monkey Double Fist Slam)
  pushMoveGroup('group-normal-11', 'Normal 11', '#fb923c', 'Normal', 'once', 12, [
    { name: 'N11 Windup', ticks: 4, phase: 'startup', pose: { leanX: 1, oy: -4, tailWave: -5, hairBounce: -1, backShoulder: [34, 23], backElbow: [39, 17], backHand: [43, 12], frontShoulder: [26, 24], frontElbow: [32, 18], frontHand: [39, 13] } },
    {
      name: 'N11 Impact', ticks: 4, phase: 'active',
      hit: { x: 39, y: 24, w: 16, h: 14, name: 'Normal 11 Overhead' },
      pose: { leanX: 6, crouchDrop: 3, mouthOpen: true, tailWave: 3, tailExtend: 3, backShoulder: [37, 30], backElbow: [44, 34], backHand: [49, 37], frontShoulder: [28, 31], frontElbow: [38, 34], frontHand: [46, 36] },
      drawAttack: (g) => { drawArcSweep(g, 43, 25, 10, 13, -80, 45, 1.6, C.VFX_VIOLET_MID, C.VFX_GOLD, C.VFX_CORE); },
    },
    { name: 'N11 Recovery', ticks: 3, phase: 'recovery', pose: { leanX: 3, crouchDrop: 2, backHand: [44, 29] } },
  ]);

  // Normal 12: Launcher (Skyward Acrobatic Kick)
  pushMoveGroup('group-normal-12', 'Normal 12', '#fb923c', 'Normal', 'once', 12, [
    { name: 'N12 Coil', ticks: 3, phase: 'startup', pose: { leanX: -2, crouchDrop: 4, tailWave: 3, frontKnee: [40, 47], frontFoot: [42, 53] } },
    {
      name: 'N12 Launch', ticks: 5, phase: 'active',
      hit: { x: 39, y: 14, w: 16, h: 19, name: 'Normal 12 Launcher' },
      pose: { leanX: -5, oy: -2, mouthOpen: true, tailWave: -6, tailExtend: 4, frontHip: [33, 35], frontKnee: [43, 26], frontFoot: [50, 17], backHand: [36, 26], frontElbow: [17, 33], frontHand: [20, 27] },
      drawAttack: (g) => { drawArcSweep(g, 42, 29, 10, 14, -75, 55, 1.6, C.VFX_VIOLET_MID, C.VFX_GOLD, C.VFX_CORE); },
    },
    { name: 'N12 Recovery', ticks: 3, phase: 'recovery', pose: { leanX: 0, frontKnee: [39, 46], frontFoot: [41, 53] } },
  ]);

  // Normal 13: Sweep (Low Tail-Balanced Leg Trip + Dust)
  pushMoveGroup('group-normal-13', 'Normal 13', '#f97316', 'Normal', 'once', 12, [
    { name: 'N13 Coil', ticks: 3, phase: 'startup', hurtbox: [17, 27, 28, 27], pose: { crouchDrop: 9, backHand: [40, 36] } },
    {
      name: 'N13 Sweep', ticks: 4, phase: 'active', hurtbox: [16, 31, 30, 23],
      hit: { x: 39, y: 45, w: 18, h: 9, name: 'Normal 13 Sweep Hitbox' },
      pose: { leanX: -5, crouchDrop: 12, tailWave: -5, tailExtend: 4, frontHip: [33, 47], frontKnee: [45, 50], frontFoot: [54, 52], backHip: [24, 46], backKnee: [18, 50], backFoot: [16, 54], backShoulder: [29, 39], backElbow: [22, 44], backHand: [18, 47], frontShoulder: [22, 40], frontElbow: [17, 45], frontHand: [22, 49] },
      drawAttack: (g) => { drawArcSweep(g, 48, 51, 9, 2.5, -35, 35, 1.3, C.VFX_CRIMSON, C.VFX_VIOLET_HIGH, C.VFX_CORE); },
      drawSparks: (g) => { drawDustPuff(g, 52, 54, 3.8, C.DUST_HIGH, C.DUST_MID, C.DUST_DARK); },
    },
    { name: 'N13 Recovery', ticks: 4, phase: 'recovery', hurtbox: [17, 27, 28, 27], pose: { crouchDrop: 8, frontFoot: [42, 53] } },
  ]);

  // Normal 14: Heavy Blowback (Double Monkey Palm Cannon)
  pushMoveGroup('group-normal-14', 'Normal 14', '#ef4444', 'Normal', 'once', 12, [
    { name: 'N14 Charge', ticks: 4, phase: 'startup', pose: { leanX: -4, crouchDrop: 3, tailWave: 3, backShoulder: [30, 31], backElbow: [23, 34], backHand: [22, 29], frontShoulder: [24, 32], frontElbow: [17, 35], frontHand: [21, 31] } },
    {
      name: 'N14 Blowback', ticks: 5, phase: 'active',
      hit: { x: 42, y: 19, w: 18, h: 17, name: 'Normal 14 Blowback' },
      pose: { leanX: 9, mouthOpen: true, tailWave: -6, tailExtend: 5, backShoulder: [39, 27], backElbow: [46, 27], backHand: [53, 26], frontShoulder: [31, 29], frontElbow: [42, 29], frontHand: [51, 29], frontHip: [36, 40], frontKnee: [44, 46], frontFoot: [47, 53] },
      drawAttack: (g) => { drawArcSweep(g, 51, 27, 6.5, 8.5, -85, 85, 1.6, C.VFX_CRIMSON, C.VFX_VIOLET_HIGH, C.VFX_CORE); },
      drawSparks: (g) => { drawStarHitSpark(g, 55, 27, 5, C.VFX_VIOLET_MID, C.VFX_GOLD, C.VFX_CORE); },
    },
    { name: 'N14 Recovery', ticks: 4, phase: 'recovery', pose: { leanX: 4, backHand: [45, 28] } },
  ]);

  // =========================================================================
  // 3. ATAQUES: 6 GROUND HITS
  // =========================================================================
  const groundDefs: { label: string; specStart: FighterPoseSpec; specHit: FighterPoseSpec; hit: { x: number; y: number; w: number; h: number }; fxColor: string }[] = [
    {
      label: 'Ground Hit 1',
      specStart: { leanX: 2, frontHip: [33, 39], frontKnee: [41, 41], frontFoot: [43, 45] },
      specHit: { leanX: 5, crouchDrop: 3, mouthOpen: true, tailWave: -3, frontHip: [35, 41], frontKnee: [43, 47], frontFoot: [48, 53], backHand: [42, 29] },
      hit: { x: 40, y: 44, w: 15, h: 9 },
      fxColor: C.VFX_GOLD,
    },
    {
      label: 'Ground Hit 2',
      specStart: { leanX: 1, crouchDrop: 4, backHand: [41, 24] },
      specHit: { leanX: 6, crouchDrop: 9, mouthOpen: true, tailWave: -4, backShoulder: [36, 36], backElbow: [43, 43], backHand: [48, 50] },
      hit: { x: 41, y: 43, w: 15, h: 11 },
      fxColor: C.VFX_VIOLET_HIGH,
    },
    {
      label: 'Ground Hit 3',
      specStart: { leanX: -2, crouchDrop: 6, backHand: [38, 35] },
      specHit: { leanX: 9, crouchDrop: 8, mouthOpen: true, tailWave: -5, tailExtend: 4, backShoulder: [41, 35], backElbow: [46, 39], backHand: [43, 44], frontFoot: [49, 54] },
      hit: { x: 41, y: 34, w: 15, h: 15 },
      fxColor: C.VFX_CYAN,
    },
    {
      label: 'Ground Hit 4',
      specStart: { leanX: 0, crouchDrop: 5, backHand: [39, 32], frontHand: [32, 34] },
      specHit: { leanX: 5, crouchDrop: 10, mouthOpen: true, tailWave: -4, backElbow: [42, 43], backHand: [48, 50], frontShoulder: [27, 38], frontElbow: [38, 43], frontHand: [46, 50] },
      hit: { x: 41, y: 42, w: 16, h: 11 },
      fxColor: C.VFX_CRIMSON,
    },
    {
      label: 'Ground Hit 5',
      specStart: { leanX: -3, crouchDrop: 8, frontKnee: [38, 48], frontFoot: [40, 53] },
      specHit: { leanX: -4, crouchDrop: 11, tailWave: -5, frontHip: [33, 46], frontKnee: [44, 49], frontFoot: [53, 52] },
      hit: { x: 40, y: 44, w: 18, h: 9 },
      fxColor: C.VFX_GOLD,
    },
    {
      label: 'Ground Hit 6',
      specStart: { leanX: 2, oy: -4, frontKnee: [41, 37], frontFoot: [44, 43] },
      specHit: { leanX: 5, crouchDrop: 5, mouthOpen: true, tailWave: -3, frontHip: [35, 42], frontKnee: [44, 48], frontFoot: [49, 53] },
      hit: { x: 41, y: 42, w: 17, h: 12 },
      fxColor: C.VFX_BLUE,
    },
  ];

  groundDefs.forEach((gd, i) => {
    pushMoveGroup(`group-ground-${i + 1}`, gd.label, '#f43f5e', 'Normal', 'once', 13, [
      { name: `${gd.label} Prep`, ticks: 3, phase: 'startup', hurtbox: [18, 21, 26, 33], pose: gd.specStart },
      {
        name: `${gd.label} Impact`, ticks: 4, phase: 'active', hurtbox: [18, 25, 27, 29],
        hit: { ...gd.hit, name: `${gd.label} Hitbox` },
        pose: gd.specHit,
        drawAttack: (g) => { drawArcSweep(g, gd.hit.x + 6, 51, 7, 2.8, 0, 180, 1.3, C.VFX_VIOLET_DEEP, gd.fxColor, C.VFX_CORE); },
        drawSparks: (g) => { drawStarHitSpark(g, gd.hit.x + 7, 50, 4, gd.fxColor, C.VFX_GOLD, C.VFX_CORE); drawDustPuff(g, gd.hit.x + 4, 54, 4.0, C.DUST_HIGH, C.DUST_MID, C.DUST_DARK); },
      },
    ]);
  });

  // =========================================================================
  // 4. ATAQUES: 6 AIR HITS
  // =========================================================================
  const airDefs: { label: string; specHit: FighterPoseSpec; hit: { x: number; y: number; w: number; h: number }; fxColor: string; isKick?: boolean }[] = [
    {
      label: 'Air Hit 1',
      specHit: { leanX: 4, oy: -11, tailWave: 5, shadowScale: 0.6, backShoulder: [36, 19], backElbow: [43, 20], backHand: [51, 20], frontShoulder: [26, 20], frontElbow: [19, 25], frontHand: [23, 26], backHip: [26, 29], backKnee: [21, 37], backFoot: [19, 44], frontHip: [33, 28], frontKnee: [41, 33], frontFoot: [38, 41] },
      hit: { x: 43, y: 16, w: 14, h: 8 },
      fxColor: C.VFX_CYAN,
    },
    {
      label: 'Air Hit 2',
      specHit: { leanX: 6, oy: -11, mouthOpen: true, tailWave: 6, shadowScale: 0.6, backShoulder: [37, 19], backElbow: [44, 22], backHand: [52, 24], frontShoulder: [26, 20], frontElbow: [19, 25], frontHand: [23, 27], backHip: [26, 29], backKnee: [22, 37], backFoot: [19, 45], frontHip: [33, 29], frontKnee: [41, 35], frontFoot: [38, 42] },
      hit: { x: 43, y: 19, w: 14, h: 10 },
      fxColor: C.VFX_GOLD,
    },
    {
      label: 'Air Hit 3',
      specHit: { leanX: 8, oy: -11, mouthOpen: true, tailWave: 7, shadowScale: 0.6, backShoulder: [38, 19], backElbow: [45, 23], backHand: [53, 28], frontShoulder: [28, 20], frontElbow: [39, 24], frontHand: [49, 27], backHip: [26, 29], backKnee: [21, 37], backFoot: [18, 44], frontHip: [33, 29], frontKnee: [41, 34], frontFoot: [39, 42] },
      hit: { x: 43, y: 20, w: 15, h: 12 },
      fxColor: C.VFX_VIOLET_HIGH,
    },
    {
      label: 'Air Hit 4',
      isKick: true,
      specHit: { leanX: 2, oy: -11, tailWave: 5, tailExtend: 3, shadowScale: 0.6, frontHip: [33, 28], frontKnee: [43, 31], frontFoot: [51, 34], backHip: [26, 29], backKnee: [22, 37], backFoot: [19, 43], backHand: [40, 20] },
      hit: { x: 40, y: 27, w: 16, h: 10 },
      fxColor: C.VFX_CYAN,
    },
    {
      label: 'Air Hit 5',
      isKick: true,
      specHit: { leanX: -2, oy: -11, mouthOpen: true, tailWave: 6, tailExtend: 4, shadowScale: 0.6, frontHip: [33, 28], frontKnee: [44, 28], frontFoot: [53, 29], backHip: [26, 29], backKnee: [21, 37], backFoot: [18, 44], backHand: [36, 19], frontElbow: [17, 25], frontHand: [21, 21] },
      hit: { x: 41, y: 24, w: 17, h: 10 },
      fxColor: C.VFX_GOLD,
    },
    {
      label: 'Air Hit 6',
      isKick: true,
      specHit: { leanX: -5, oy: -12, mouthOpen: true, tailWave: 7, tailExtend: 4, shadowScale: 0.55, frontHip: [33, 27], frontKnee: [44, 32], frontFoot: [52, 37], backHip: [25, 28], backKnee: [20, 35], backFoot: [17, 42], backHand: [34, 18], frontElbow: [16, 24], frontHand: [19, 20] },
      hit: { x: 41, y: 26, w: 17, h: 13 },
      fxColor: C.VFX_CRIMSON,
    },
  ];

  airDefs.forEach((ad, i) => {
    pushMoveGroup(`group-air-${i + 1}`, ad.label, '#8b5cf6', 'Normal', 'once', 13, [
      {
        name: `${ad.label} Startup`, ticks: 2, phase: 'startup', hurtbox: [18, 6, 26, 34],
        pose: { leanX: 2, oy: -11, tailWave: 5, shadowScale: 0.6, backHip: [26, 29], backKnee: [21, 37], backFoot: [19, 44], frontHip: [33, 28], frontKnee: [40, 31], frontFoot: [36, 39], backHand: [40, 20] },
      },
      {
        name: `${ad.label} Active`, ticks: 4, phase: 'active', hurtbox: [18, 6, 27, 34],
        hit: { ...ad.hit, name: `${ad.label} Hitbox` },
        pose: ad.specHit,
        drawAttack: (g) => {
          drawArcSweep(
            g,
            ad.hit.x + ad.hit.w * 0.4,
            ad.hit.y + ad.hit.h * 0.5,
            ad.hit.w * 0.48,
            ad.hit.h * 0.45,
            -65,
            65,
            ad.isKick ? 1.6 : 1.3,
            C.VFX_VIOLET_DEEP,
            ad.fxColor,
            C.VFX_CORE
          );
        },
      },
    ]);
  });

  // =========================================================================
  // 5. ATAQUES: 2 CROUCHING HITS
  // =========================================================================
  pushMoveGroup('group-crouch-hit-1', 'Crouching Hit 1', '#14b8a6', 'Normal', 'once', 14, [
    { name: 'Cr.1 Startup', ticks: 2, phase: 'startup', hurtbox: [17, 27, 29, 27], pose: { leanX: 1, crouchDrop: 9, backShoulder: [35, 36], backElbow: [32, 40], backHand: [37, 38], backHip: [25, 44], backKnee: [17, 48], backFoot: [19, 54], frontHip: [34, 44], frontKnee: [43, 47], frontFoot: [41, 54] } },
    {
      name: 'Cr.1 Active', ticks: 4, phase: 'active', hurtbox: [17, 27, 29, 27],
      hit: { x: 43, y: 34, w: 14, h: 7, name: 'Crouching Hit 1' },
      pose: { leanX: 6, crouchDrop: 9, mouthOpen: true, tailWave: -3, backShoulder: [37, 36], backElbow: [44, 36], backHand: [51, 36], frontShoulder: [26, 36], frontElbow: [19, 40], frontHand: [26, 40], backHip: [25, 44], backKnee: [17, 48], backFoot: [19, 54], frontHip: [34, 44], frontKnee: [43, 47], frontFoot: [41, 54] },
      drawAttack: (g) => { drawLine(g, 45, 36, 55, 36, C.VFX_CYAN); drawLine(g, 48, 35, 54, 35, C.VFX_CORE); },
    },
  ]);

  pushMoveGroup('group-crouch-hit-2', 'Crouching Hit 2', '#0d9488', 'Normal', 'once', 12, [
    { name: 'Cr.2 Startup', ticks: 3, phase: 'startup', hurtbox: [17, 27, 29, 27], pose: { crouchDrop: 10, backHand: [39, 37], backHip: [25, 44], backKnee: [17, 48], backFoot: [19, 54], frontHip: [34, 44], frontKnee: [43, 47], frontFoot: [41, 54] } },
    {
      name: 'Cr.2 Active', ticks: 4, phase: 'active', hurtbox: [16, 31, 30, 23],
      hit: { x: 39, y: 45, w: 18, h: 9, name: 'Crouching Hit 2' },
      pose: { leanX: -4, crouchDrop: 12, mouthOpen: true, tailWave: -4, frontHip: [33, 47], frontKnee: [44, 49], frontFoot: [54, 52], backHip: [24, 46], backKnee: [18, 50], backFoot: [16, 54], backHand: [22, 45], frontElbow: [17, 45], frontHand: [22, 49] },
      drawAttack: (g) => { drawArcSweep(g, 49, 51, 9, 2.5, -35, 35, 1.4, C.VFX_VIOLET_MID, C.VFX_GOLD, C.VFX_CORE); },
      drawSparks: (g) => { drawDustPuff(g, 52, 54, 3.8, C.DUST_HIGH, C.DUST_MID, C.DUST_DARK); },
    },
    { name: 'Cr.2 Recovery', ticks: 3, phase: 'recovery', hurtbox: [17, 27, 29, 27], pose: { crouchDrop: 9, frontFoot: [41, 54] } },
  ]);

  // =========================================================================
  // 6. ESPECIALES: 4 SPECIAL MOVES + 1 PROJECTILE + 1 HYPER
  // =========================================================================

  // Special 1: Rising Monkey Uppercut (Amethyst-Gold Flame Arc)
  pushMoveGroup('group-special-1', 'Special 1', '#f97316', 'Special', 'once', 13, [
    {
      name: 'Sp1 Coil', ticks: 3, phase: 'startup', hurtbox: [18, 22, 26, 32],
      pose: { leanX: 2, crouchDrop: 5, tailWave: 4, backShoulder: [35, 33], backElbow: [31, 38], backHand: [36, 41], frontShoulder: [26, 33], frontElbow: [19, 36], frontHand: [25, 37] },
      drawAura: (g) => { drawKiFlameAura(g, 30, 54, 11, 28, 0.4, C.VFX_VIOLET_DEEP, C.VFX_VIOLET_MID, C.VFX_GOLD); },
    },
    {
      name: 'Sp1 Rising Upper', ticks: 5, phase: 'active', hurtbox: [18, 7, 26, 37],
      hit: { x: 39, y: 9, w: 17, h: 23, name: 'Special 1 Rising Hitbox' },
      pose: { leanX: 5, oy: -9, mouthOpen: true, tailWave: 7, tailExtend: 4, hairBounce: 1, shadowScale: 0.65, backShoulder: [36, 21], backElbow: [43, 16], backHand: [47, 10], frontShoulder: [26, 23], frontElbow: [19, 27], frontHand: [24, 24], backHip: [26, 31], backKnee: [22, 39], backFoot: [20, 47], frontHip: [33, 30], frontKnee: [42, 34], frontFoot: [39, 42] },
      drawAttack: (g) => { drawArcSweep(g, 43, 21, 9, 13, -75, 45, 1.8, C.VFX_VIOLET_MID, C.VFX_GOLD, C.VFX_CORE); },
      drawAura: (g) => { drawKiFlameAura(g, 30, 46, 12, 33, 1.6, C.VFX_VIOLET_MID, C.VFX_GOLD, C.VFX_CORE); },
      drawSparks: (g) => { drawStarHitSpark(g, 49, 11, 4, C.VFX_VIOLET_MID, C.VFX_GOLD, C.VFX_CORE); },
    },
    {
      name: 'Sp1 Descent', ticks: 4, phase: 'recovery', hurtbox: [18, 14, 26, 37],
      pose: { leanX: 2, oy: -3, tailWave: 3, shadowScale: 0.85, backHand: [43, 26] },
    },
  ]);

  // Special 2: Tail-Spin Hurricane Kick (Whirlwind Cyclone Rings)
  pushMoveGroup('group-special-2', 'Special 2', '#06b6d4', 'Special', 'once', 14, [
    {
      name: 'Sp2 Spin Prep', ticks: 3, phase: 'startup', hurtbox: [18, 14, 26, 34],
      pose: { leanX: 0, oy: -4, tailWave: -5, shadowScale: 0.8, frontKnee: [40, 35], frontFoot: [37, 43] },
    },
    {
      name: 'Sp2 Hurricane Kick', ticks: 5, phase: 'active', hurtbox: [17, 12, 27, 34],
      hit: { x: 13, y: 22, w: 43, h: 14, name: 'Special 2 Whirlwind Hitbox' },
      pose: { leanX: -3, oy: -8, mouthOpen: true, tailWave: -6, tailExtend: 6, shadowScale: 0.65, frontHip: [33, 31], frontKnee: [44, 30], frontFoot: [53, 30], backHip: [26, 31], backKnee: [21, 38], backFoot: [19, 45], backHand: [39, 22], frontElbow: [18, 25], frontHand: [22, 22] },
      drawAttack: (g) => {
        drawArcSweep(g, 33, 29, 21, 5.0, -20, 320, 1.5, C.VFX_DEEP, C.VFX_CYAN, C.VFX_CORE);
        drawArcSweep(g, 33, 25, 15, 3.0, 20, 200, 0.9, C.VFX_VIOLET_MID, C.VFX_VIOLET_HIGH, C.VFX_CORE);
      },
      drawAura: (g) => { drawArcSweep(g, 31, 35, 13, 3.3, 10, 175, 1.0, C.VFX_VIOLET_DEEP, C.VFX_BLUE, C.VFX_CYAN); },
    },
    {
      name: 'Sp2 Land', ticks: 3, phase: 'recovery',
      pose: { leanX: 2, crouchDrop: 4, tailWave: -1, backHand: [43, 30] },
      drawSparks: (g) => { drawDustPuff(g, 19, 54, 3.4, C.DUST_HIGH, C.DUST_MID, C.DUST_DARK); drawDustPuff(g, 41, 54, 3.4, C.DUST_HIGH, C.DUST_MID, C.DUST_DARK); },
    },
  ]);

  // Special 3: Thunder Dash Breaker (Branching Electric Arcs + Kinetic Dash)
  pushMoveGroup('group-special-3', 'Special 3', '#ef4444', 'Special', 'once', 14, [
    {
      name: 'Sp3 Charge', ticks: 3, phase: 'startup',
      pose: { leanX: -3, crouchDrop: 4, tailWave: -4, backShoulder: [32, 33], backElbow: [26, 36], backHand: [34, 34], frontElbow: [17, 35], frontHand: [23, 37] },
      drawAura: (g) => {
        drawElectricArc(g, 17, 46, 25, 25, C.VFX_ELEC_DEEP, C.VFX_ELEC_MID, C.VFX_CORE);
        drawElectricArc(g, 40, 47, 36, 23, C.VFX_ELEC_DEEP, C.VFX_ELEC_MID, C.VFX_CORE);
      },
    },
    {
      name: 'Sp3 Dash Breaker', ticks: 5, phase: 'active', hurtbox: [17, 15, 28, 38],
      hit: { x: 41, y: 21, w: 17, h: 13, name: 'Special 3 Dash Hitbox' },
      pose: { leanX: 10, crouchDrop: 2, mouthOpen: true, tailWave: 4, tailExtend: 6, hairBounce: 1, backShoulder: [40, 27], backElbow: [49, 27], backHand: [44, 24], frontShoulder: [28, 29], frontElbow: [18, 33], frontHand: [23, 35], backHip: [25, 40], backKnee: [18, 46], backFoot: [14, 53], frontHip: [36, 40], frontKnee: [44, 45], frontFoot: [48, 53] },
      drawAttack: (g) => {
        drawArcSweep(g, 48, 27, 9, 5.5, -70, 70, 1.6, C.VFX_ELEC_DEEP, C.VFX_ELEC_MID, C.VFX_CORE);
        drawElectricArc(g, 41, 22, 57, 29, C.VFX_ELEC_DEEP, C.VFX_ELEC_MID, C.VFX_CORE);
      },
      drawSparks: (g) => {
        drawStarHitSpark(g, 55, 27, 4, C.VFX_ELEC_MID, C.VFX_GOLD, C.VFX_CORE);
        drawDustPuff(g, 14, 54, 4.0, C.DUST_HIGH, C.DUST_MID, C.DUST_DARK);
      },
    },
    {
      name: 'Sp3 Brake', ticks: 3, phase: 'recovery',
      pose: { leanX: 4, crouchDrop: 1, backHand: [45, 29] },
    },
  ]);

  // Special 4: Meteor Ground Slam (Amethyst Shockwave + Expanding Earth Dust)
  pushMoveGroup('group-special-4', 'Special 4', '#a855f7', 'Special', 'once', 12, [
    {
      name: 'Sp4 Leap Slam', ticks: 3, phase: 'startup', hurtbox: [18, 11, 26, 35],
      pose: { leanX: 2, oy: -6, tailWave: -6, hairBounce: -1, shadowScale: 0.75, backShoulder: [35, 22], backElbow: [41, 16], backHand: [45, 11], frontShoulder: [26, 23], frontElbow: [32, 17], frontHand: [41, 12] },
      drawAura: (g) => { drawKiFlameAura(g, 30, 48, 11, 33, 3.1, C.VFX_VIOLET_DEEP, C.VFX_VIOLET_HIGH, C.VFX_CORE); },
    },
    {
      name: 'Sp4 Meteor Crash', ticks: 5, phase: 'active', hurtbox: [17, 24, 28, 30],
      hit: { x: 38, y: 29, w: 21, h: 23, name: 'Special 4 Shockwave' },
      pose: { leanX: 6, crouchDrop: 9, mouthOpen: true, tailWave: -5, tailExtend: 3, backShoulder: [37, 36], backElbow: [44, 43], backHand: [49, 50], frontShoulder: [27, 37], frontElbow: [38, 44], frontHand: [46, 51] },
      drawAttack: (g) => {
        drawArcSweep(g, 48, 45, 9, 13, -85, 10, 1.7, C.VFX_VIOLET_DEEP, C.VFX_VIOLET_HIGH, C.VFX_CORE);
        drawArcSweep(g, 48, 53, 10, 3.0, 0, 180, 1.3, C.VFX_VIOLET_DEEP, C.VFX_CYAN, C.VFX_CORE);
      },
      drawSparks: (g) => {
        drawStarHitSpark(g, 49, 50, 5, C.VFX_VIOLET_MID, C.VFX_GOLD, C.VFX_CORE);
        drawDustPuff(g, 43, 54, 3.8, C.DUST_HIGH, C.DUST_MID, C.DUST_DARK);
        drawDustPuff(g, 54, 54, 3.4, C.DUST_HIGH, C.DUST_MID, C.DUST_DARK);
      },
    },
    {
      name: 'Sp4 Stand', ticks: 4, phase: 'recovery',
      pose: { leanX: 2, crouchDrop: 3, backHand: [44, 29] },
    },
  ]);

  // Projectile (4 frames — Charge Ki -> Double-Palm Thrust -> Amethyst-Cyan Spirit Comet -> Recovery)
  pushMoveGroup('group-projectile-1', 'Projectile', '#38bdf8', 'Special', 'once', 13, [
    {
      name: 'Proj Charge', ticks: 4, phase: 'startup',
      pose: { leanX: -3, crouchDrop: 3, tailWave: 3, tailExtend: 2, backShoulder: [31, 30], backElbow: [25, 34], backHand: [26, 30], frontShoulder: [24, 31], frontElbow: [18, 35], frontHand: [23, 32] },
      drawAura: (g) => { drawKiFlameAura(g, 29, 53, 11, 31, 0.9, C.VFX_VIOLET_DEEP, C.VFX_VIOLET_MID, C.VFX_CYAN); },
      drawProjectile: (g) => { drawHadouProjectile(g, 20, 24, 31, 3.2, C.VFX_VIOLET_DEEP, C.VFX_CYAN, C.VFX_CORE); },
    },
    {
      name: 'Proj Push', ticks: 3, phase: 'startup',
      pose: { leanX: 4, oy: 1, mouthOpen: true, tailWave: -3, tailExtend: 3, backShoulder: [35, 29], backElbow: [39, 30], backHand: [43, 29], frontShoulder: [27, 30], frontElbow: [34, 31], frontHand: [41, 30] },
      drawProjectile: (g) => { drawHadouProjectile(g, 38, 45, 30, 3.8, C.VFX_VIOLET_DEEP, C.VFX_CYAN, C.VFX_CORE); },
    },
    {
      name: 'Proj Blast', ticks: 5, phase: 'active',
      hit: { x: 46, y: 22, w: 17, h: 14, name: 'Projectile Hitbox' },
      pose: { leanX: 7, oy: 1, mouthOpen: true, tailWave: -4, tailExtend: 4, backShoulder: [37, 28], backElbow: [42, 28], backHand: [47, 28], frontShoulder: [28, 29], frontElbow: [38, 30], frontHand: [45, 29], frontHip: [35, 40], frontKnee: [43, 46], frontFoot: [46, 53] },
      drawProjectile: (g) => {
        drawHadouProjectile(g, 45, 56, 29, 4.7, C.VFX_VIOLET_MID, C.VFX_CYAN, C.VFX_CORE);
      },
      drawSparks: (g) => {
        drawArcSweep(g, 46, 29, 3.0, 6.0, -75, 75, 0.9, C.VFX_VIOLET_DEEP, C.VFX_CYAN, C.VFX_CORE);
        setPx(g, 49, 23, C.VFX_CYAN);
        setPx(g, 49, 35, C.VFX_CYAN);
      },
    },
    {
      name: 'Proj Follow', ticks: 4, phase: 'recovery',
      pose: { leanX: 3, tailWave: -1, backHand: [45, 29], frontElbow: [35, 31], frontHand: [41, 30] },
      drawSparks: (g) => { setPx(g, 49, 28, C.VFX_CYAN); setPx(g, 53, 29, C.VFX_VIOLET_HIGH); setPx(g, 47, 30, C.VFX_CORE); },
    },
  ]);

  // Hyper (4 frames — Super Amethyst Flash -> Twin Surge -> Nova Hyper Beam -> Ember Finish)
  pushMoveGroup('group-hyper-1', 'Hyper', '#ec4899', 'Special', 'once', 14, [
    {
      name: 'Hyper Flash', ticks: 4, phase: 'startup',
      pose: { leanX: -2, crouchDrop: 4, mouthOpen: true, tailWave: -7, tailExtend: 4, hairBounce: -1, backShoulder: [33, 30], backElbow: [28, 33], backHand: [26, 29], frontShoulder: [24, 31], frontElbow: [18, 34], frontHand: [23, 30] },
      drawAura: (g) => {
        drawKiFlameAura(g, 29, 54, 14, 38, 1.5, C.VFX_VIOLET_MID, C.VFX_GOLD, C.VFX_CORE);
      },
      drawSparks: (g) => {
        drawStarHitSpark(g, 26, 29, 5, C.VFX_VIOLET_MID, C.VFX_GOLD, C.VFX_CORE);
      },
    },
    {
      name: 'Hyper Surge', ticks: 4, phase: 'active',
      hit: { x: 39, y: 20, w: 18, h: 17, name: 'Hyper Barrage Hitbox' },
      pose: { leanX: 7, oy: 0, mouthOpen: true, tailWave: -5, tailExtend: 5, hairBounce: 1, backShoulder: [37, 27], backElbow: [44, 26], backHand: [50, 25], frontShoulder: [28, 29], frontElbow: [37, 31], frontHand: [45, 30] },
      drawAura: (g) => { drawKiFlameAura(g, 29, 53, 13, 36, 2.7, C.VFX_VIOLET_MID, C.VFX_GOLD, C.VFX_CORE); },
      drawAttack: (g) => {
        drawArcSweep(g, 47, 25, 8.5, 5, -60, 60, 1.6, C.VFX_VIOLET_MID, C.VFX_GOLD, C.VFX_CORE);
        drawArcSweep(g, 45, 31, 7.5, 4, -55, 55, 1.3, C.VFX_VIOLET_HIGH, C.VFX_GOLD, C.VFX_CORE);
      },
      drawSparks: (g) => { drawStarHitSpark(g, 54, 26, 4, C.VFX_VIOLET_MID, C.VFX_GOLD, C.VFX_CORE); },
    },
    {
      name: 'Hyper Mega Beam', ticks: 6, phase: 'active',
      hit: { x: 44, y: 17, w: 19, h: 21, name: 'Hyper Nova Beam Hitbox' },
      pose: { leanX: 8, oy: 1, mouthOpen: true, tailWave: -6, tailExtend: 5, backShoulder: [38, 27], backElbow: [43, 27], backHand: [48, 27], frontShoulder: [29, 29], frontElbow: [39, 30], frontHand: [46, 29], frontHip: [35, 40], frontKnee: [43, 46], frontFoot: [46, 53] },
      drawAura: (g) => { drawKiFlameAura(g, 28, 54, 13, 37, 3.8, C.VFX_VIOLET_MID, C.VFX_GOLD, C.VFX_CORE); },
      drawProjectile: (g) => {
        drawHyperBeam(g, 46, 62, 28, 6.5, C.VFX_VIOLET_MID, C.VFX_GOLD, C.VFX_CORE);
      },
      drawSparks: (g) => { drawStarHitSpark(g, 48, 28, 5, C.VFX_VIOLET_HIGH, C.VFX_GOLD, C.VFX_CORE); },
    },
    {
      name: 'Hyper Finish', ticks: 4, phase: 'recovery',
      pose: { leanX: 3, tailWave: -2, backHand: [46, 28], frontElbow: [36, 31], frontHand: [42, 30] },
      drawAura: (g) => { drawArcSweep(g, 30, 54, 11, 2.0, 15, 165, 0.8, C.VFX_VIOLET_MID, C.VFX_GOLD, C.VFX_CORE); },
      drawSparks: (g) => { drawStarHitSpark(g, 52, 28, 3, C.VFX_VIOLET_HIGH, C.VFX_GOLD, C.VFX_CORE); },
    },
  ]);

  // Each animation has its own independent LayerGroup folder and independent layers inside it
  const layerGroups: LayerGroup[] = [...moveGroups];

  // Every animation lives in its own independent group, tag, AND clip
  const clips: AnimationClip[] = [...moveClips];

  // Inspect ALL 119 frames and compute the true union Animation Bounding Box + safety margin so nothing clips
  const fitted = fitFramesToAnimationBoundingBox(frames, virtW, virtH, safetyMarginPct, {
    minWidth: 16,
    minHeight: 16,
  });

  const groundY = Math.max(
    1,
    Math.min(fitted.height - 2, Math.round((55 + DY) * baseScaleY) + fitted.offsetY)
  );
  const globalPivot = {
    x: Math.max(1, Math.min(fitted.width - 1, Math.round((30 + DX) * baseScaleX) + fitted.offsetX)),
    y: groundY,
  };

  const finalBounds: AnimationBoundingBoxResult = {
    ...fitted.bounds,
    minX: fitted.bounds.minX + fitted.offsetX,
    maxX: fitted.bounds.maxX + fitted.offsetX,
    minY: fitted.bounds.minY + fitted.offsetY,
    maxY: fitted.bounds.maxY + fitted.offsetY,
    canvasW: fitted.width,
    canvasH: fitted.height,
    centerX: fitted.bounds.centerX + fitted.offsetX,
    baselineY: fitted.bounds.baselineY + fitted.offsetY,
    hasOverflow: false,
    touchesBoundary: false,
  };

  return {
    width: fitted.width,
    height: fitted.height,
    groundY,
    globalPivot,
    animationBounds: finalBounds,
    frames: fitted.frames,
    layerGroups,
    actionTags,
    clips,
    activeTrackKey: 'trk:group-idle-character',
    activeLayerIndex: 1,
    paletteColors: [...DEFAULT_FIGHTER_DEMO_PALETTE],
  };
}

export function createDefaultFighterFrames(width: number = 64, height: number = 64): Frame[] {
  return createDefaultFighterProject(width, height).frames;
}
