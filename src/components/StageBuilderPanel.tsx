import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Box,
  Copy,
  Eye,
  FlipHorizontal,
  FlipVertical,
  Grid,
  Layers,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Save,
  Trash2,
  Trees,
} from 'lucide-react';
import {
  AssetCategory,
  AssetLibraryItem,
  AssetSourceKind,
  GuidesConfig,
  GuidesModalTab,
  Layer,
  ModularBlockKind,
  ModularPlacedBlock,
  ParallaxPlaneCustomElement,
  PropCameraPresetId,
  PropMultiViewBundle,
  PropShadingMode,
  PropVolumeProfileId,
  PropVoxelModel,
  SmartCanvasMode,
  StageBuilderRole,
  StageBuilderSectionId,
  StageDecorationInstance,
  StageParallaxConfig,
  StagePropPresetId,
  StudioGeneratedLayerCommitPayload,
  TilesetCollection,
  TileToolConfig,
  ToolType,
} from '../types';
import {
  MODULAR_BLOCK_META,
  PARALLAX_DEPTH_PLANES,
  STAGE_DECORATION_PRESETS,
  buildPropVoxelPreset,
  clonePropVoxelModel,
  generatePropMultiViewBundle,
  renderModularBlueprintToGrid,
  renderPropVoxel25DToGrid,
  stampGridOntoCanvas,
} from '../utils/stageBuilderEngine';
import { createEmptyGrid } from '../utils/pixelMath';
import { gridToPreviewDataUrl } from '../utils/styleHudEngine';
import { StudioTopLayerPortal } from './StudioTopLayer';
import { TilesetEditorPanel } from './TilesetEditorPanel';
import { SmartCanvasBar, SmartCanvasExtensionOverlay } from './SmartCanvasBar';
import { PropBuilderWorkspace } from './PropBuilderWorkspace';
import { computeSmartExpansionTarget, measureBoxListBounds } from '../utils/smartCanvasEngine';

export interface SaveAssetTriggerPayload {
  suggestedName: string;
  suggestedCategory: AssetCategory;
  suggestedTags?: string[];
  sourceKind: AssetSourceKind;
  width: number;
  height: number;
  pixels: (string | null)[][];
  propViews?: PropMultiViewBundle;
  voxelModelSnapshot?: PropVoxelModel;
}

interface StageBuilderPanelProps {
  canvasWidth: number;
  canvasHeight: number;
  layers?: Layer[];
  compositeGrid?: (string | null)[][];
  guidesConfig?: GuidesConfig;
  onChangeGuidesConfig?: (next: GuidesConfig) => void;
  onOpenGuidesModal?: (tab?: GuidesModalTab) => void;
  stageParallaxConfig?: StageParallaxConfig;
  onChangeStageParallaxConfig?: (next: StageParallaxConfig) => void;
  onUpdateLayerParallaxSpeed?: (idx: number, speed: number) => void;
  tilesets?: TilesetCollection[];
  onChangeTilesets?: (tilesets: TilesetCollection[]) => void;
  tileToolConfig?: TileToolConfig;
  onChangeTileToolConfig?: (next: TileToolConfig) => void;
  onCaptureTileFromCanvas?: (tileSize: number) => (string | null)[][] | null;
  onSelectTool?: (tool: ToolType) => void;
  onAddStageRoleLayer?: (role: StageBuilderRole) => void;
  onSwitchToTilesetsPanel?: () => void;
  libraryItems?: AssetLibraryItem[];
  onCaptureCurrentLayerGrid?: () => (string | null)[][];
  onCommitStudioGeneratedLayers?: (payload: StudioGeneratedLayerCommitPayload) => void;
  onSendStageReferenceLayer?: (
    name: string,
    grid: (string | null)[][],
    roleLabel?: string
  ) => void;
  onRequestSaveAsset?: (payload: SaveAssetTriggerPayload) => void;
  onNotify?: (message: string) => void;
}

const SECTION_TABS: {
  id: StageBuilderSectionId;
  label: string;
  Icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'prop_builder', label: 'Prop Builder', Icon: Box },
  { id: 'tilesets', label: 'Tilesets', Icon: LayoutGrid },
  { id: 'modular', label: 'Modular', Icon: Grid },
  { id: 'parallax', label: 'Parallax', Icon: Layers },
  { id: 'decoracion', label: 'Decoración', Icon: Trees },
];

const PLANE_DEPTH_SCALE: Record<ParallaxPlaneCustomElement['planeId'], number> = {
  muy_lejano: 0.65,
  lejano: 0.8,
  medio: 0.92,
  cercano: 1.0,
  primer_plano: 1.18,
};

function drawGridOntoCtx(
  ctx: CanvasRenderingContext2D,
  grid: (string | null)[][],
  dx: number,
  dy: number,
  dw: number,
  dh: number
) {
  const gh = grid.length;
  const gw = grid[0]?.length || 0;
  if (gh === 0 || gw === 0) return;
  const pxW = dw / gw;
  const pxH = dh / gh;
  for (let y = 0; y < gh; y++) {
    const row = grid[y];
    if (!row) continue;
    for (let x = 0; x < gw; x++) {
      const c = row[x];
      if (!c) continue;
      ctx.fillStyle = c;
      ctx.fillRect(
        Math.floor(dx + x * pxW),
        Math.floor(dy + y * pxH),
        Math.ceil(pxW),
        Math.ceil(pxH)
      );
    }
  }
}

function rasterizeDecorationsToGrid(
  decorations: StageDecorationInstance[],
  canvasW: number,
  canvasH: number,
  stageW: number = canvasW,
  stageH: number = canvasH
): (string | null)[][] {
  const out = createEmptyGrid(canvasW, canvasH);
  const offsetX = (stageW - canvasW) * 0.5;
  const offsetY = (stageH - canvasH) * 0.5;
  for (const dec of decorations) {
    const gh = dec.pixels.length;
    const gw = dec.pixels[0]?.length || 0;
    if (gw === 0 || gh === 0) continue;

    const decX = dec.x - offsetX;
    const decY = dec.y - offsetY;
    const scale = Math.max(0.25, Math.min(4, dec.scale));
    const rad = (dec.rotationDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const halfDiag = Math.ceil(Math.hypot(gw * scale, gh * scale) * 0.55) + 1;

    const minX = Math.max(0, Math.floor(decX - halfDiag));
    const maxX = Math.min(canvasW - 1, Math.ceil(decX + halfDiag));
    const minY = Math.max(0, Math.floor(decY - halfDiag));
    const maxY = Math.min(canvasH - 1, Math.ceil(decY + halfDiag));

    for (let py = minY; py <= maxY; py++) {
      for (let px = minX; px <= maxX; px++) {
        const rx = (px + 0.5 - decX) / scale;
        const ry = (py + 0.5 - decY) / scale;
        const ux = rx * cos + ry * sin;
        const uy = -rx * sin + ry * cos;
        let sx = Math.floor(ux + gw * 0.5);
        let sy = Math.floor(uy + gh * 0.5);
        if (dec.flipX) sx = gw - 1 - sx;
        if (dec.flipY) sy = gh - 1 - sy;
        if (sx >= 0 && sx < gw && sy >= 0 && sy < gh) {
          const c = dec.pixels[sy]?.[sx];
          if (c) out[py][px] = c;
        }
      }
    }
  }
  return out;
}

export const StageBuilderPanel: React.FC<StageBuilderPanelProps> = ({
  canvasWidth,
  canvasHeight,
  compositeGrid,
  tilesets = [],
  onChangeTilesets,
  tileToolConfig,
  onChangeTileToolConfig,
  onCaptureTileFromCanvas,
  onSelectTool,
  onSwitchToTilesetsPanel,
  libraryItems = [],
  onCaptureCurrentLayerGrid,
  onCommitStudioGeneratedLayers,
  onSendStageReferenceLayer,
  onRequestSaveAsset,
  onNotify,
}) => {
  const [section, setSection] = useState<StageBuilderSectionId>('prop_builder');
  const [expandedModal, setExpandedModal] = useState<boolean>(false);

  // =========================================================
  // 1. PROP BUILDER (CHICKXEL 2D -> VOLUMEN -> VISTAS -> REFERENCIA 2.5D)
  // =========================================================
  const [propPreset, setPropPreset] = useState<StagePropPresetId | 'canvas_sprite'>('crate');
  const [voxelModel, setVoxelModel] = useState<PropVoxelModel>(() =>
    buildPropVoxelPreset('crate')
  );

  // Camera & 2.5D viewport navigation (object remains stationary; camera orbits around it)
  const [cameraPreset, setCameraPreset] = useState<PropCameraPresetId>('three_quarter_right');
  const [freeOrbitActive, setFreeOrbitActive] = useState<boolean>(true);
  const [yawDeg, setYawDeg] = useState<number>(-35);
  const [pitchDeg, setPitchDeg] = useState<number>(22);
  const [rollDeg, setRollDeg] = useState<number>(0);
  const [scaleX] = useState<number>(1.0);
  const [scaleY] = useState<number>(1.0);
  const [scaleZ, setScaleZ] = useState<number>(1.0);
  const [perspectiveAmt, setPerspectiveAmt] = useState<number>(0.08);
  const [pixelPerfectPreview, setPixelPerfectPreview] = useState<boolean>(true);
  const [propShadingMode, setPropShadingMode] = useState<PropShadingMode>('flat');
  const [lightYawDeg, setLightYawDeg] = useState<number>(-35);
  const [lightPitchDeg, setLightPitchDeg] = useState<number>(42);

  // =========================================================
  // 2. MODULAR BUILDER (Blocks + Tiles + Library Assets + Active Prop)
  // =========================================================
  const [modCols, setModCols] = useState<number>(8);
  const [modRows, setModRows] = useState<number>(5);
  const [modSmartMode, setModSmartMode] = useState<SmartCanvasMode>('smart');
  const [modShowBounds, setModShowBounds] = useState<boolean>(false);
  const [modTool, setModTool] = useState<ModularBlockKind>('wall');
  const [selectedCustomBrush, setSelectedCustomBrush] = useState<{
    label: string;
    pixels: (string | null)[][];
    sourceType: 'tile' | 'library' | 'prop_builder';
  } | null>(null);
  const [modBlocks, setModBlocks] = useState<ModularPlacedBlock[]>(() => {
    const init: ModularPlacedBlock[] = [];
    for (let x = 1; x <= 6; x++) {
      init.push({ id: `mb-r-${x}`, gx: x, gy: 1, kind: 'roof' });
      init.push({ id: `mb-w1-${x}`, gx: x, gy: 2, kind: x === 3 || x === 5 ? 'window' : 'wall' });
      init.push({
        id: `mb-w2-${x}`,
        gx: x,
        gy: 3,
        kind: x === 4 ? 'door' : x === 1 || x === 6 ? 'column' : 'wall',
      });
      init.push({ id: `mb-f-${x}`, gx: x, gy: 4, kind: 'floor' });
    }
    return init;
  });

  // =========================================================
  // 3. PARALLAX DEMO + CUSTOM ELEMENTS PER PLANE
  // =========================================================
  const [parallaxCamX, setParallaxCamX] = useState<number>(0);
  const [parallaxPlaying, setParallaxPlaying] = useState<boolean>(true);
  const [selectedParallaxId, setSelectedParallaxId] =
    useState<ParallaxPlaneCustomElement['planeId']>('cercano');
  const [parallaxPreviewSpeed, setParallaxPreviewSpeed] = useState<number>(1.0);
  const [parallaxElements, setParallaxElements] = useState<ParallaxPlaneCustomElement[]>([]);
  const [parallaxLibModalOpen, setParallaxLibModalOpen] = useState<boolean>(false);
  const parallaxCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // =========================================================
  // 4. DECORACIÓN (LIVE STAGE CANVAS PREVIEW & DIRECT MANIPULATION)
  // =========================================================
  const [decorations, setDecorations] = useState<StageDecorationInstance[]>([]);
  const [selectedDecoId, setSelectedDecoId] = useState<string | null>(null);
  const [decoStageDragOver, setDecoStageDragOver] = useState<boolean>(false);
  const [decoStageW, setDecoStageW] = useState<number>(() => Math.max(64, canvasWidth));
  const [decoStageH, setDecoStageH] = useState<number>(() => Math.max(64, canvasHeight));
  const [decoSmartMode, setDecoSmartMode] = useState<SmartCanvasMode>('smart');
  const [decoShowBounds, setDecoShowBounds] = useState<boolean>(false);
  const decoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const decoDragRef = useRef<{
    id: string;
    offsetX: number;
    offsetY: number;
  } | null>(null);

  // =========================================================
  // PROP MODEL & MULTI-VIEW BUNDLE HELPERS
  // =========================================================
  const loadPresetModel = (
    preset: StagePropPresetId | 'canvas_sprite',
    profile?: PropVolumeProfileId,
    thickness?: number
  ) => {
    setPropPreset(preset);
    if (preset === 'canvas_sprite') {
      const captured =
        onCaptureCurrentLayerGrid?.() ||
        compositeGrid ||
        createEmptyGrid(canvasWidth, canvasHeight);
      setVoxelModel(buildPropVoxelPreset('canvas_sprite', captured, { profile, thickness }));
      onNotify?.('Dibujo del lienzo interpretado como volumen 2.5D con vistas sincronizadas.');
    } else {
      setVoxelModel(buildPropVoxelPreset(preset, undefined, { profile, thickness }));
    }
  };

  const perspRenderOutSize = useMemo(
    () => Math.max(24, Math.min(48, Math.round(Math.min(canvasWidth, canvasHeight) * 0.65))),
    [canvasWidth, canvasHeight]
  );

  // Baked pixel-art output siempre Pixel Perfect y libre de artefactos
  const perspGrid = useMemo(
    () =>
      renderPropVoxel25DToGrid(
        voxelModel,
        yawDeg,
        pitchDeg,
        rollDeg,
        scaleX,
        scaleY,
        scaleZ,
        perspectiveAmt,
        perspRenderOutSize,
        perspRenderOutSize,
        {
          pixelPerfect: true,
          visualSmoothing: false,
          shadingMode: propShadingMode,
          lightYawDeg,
          lightPitchDeg,
        }
      ),
    [
      voxelModel,
      yawDeg,
      pitchDeg,
      rollDeg,
      scaleX,
      scaleY,
      scaleZ,
      perspectiveAmt,
      perspRenderOutSize,
      propShadingMode,
      lightYawDeg,
      lightPitchDeg,
    ]
  );

  const multiViewBundle = useMemo(
    () =>
      generatePropMultiViewBundle(voxelModel, {
        outSize: perspRenderOutSize,
        scaleX,
        scaleY,
        scaleZ,
        perspectiveAmt,
        shadingMode: propShadingMode,
        lightYawDeg,
        lightPitchDeg,
      }),
    [
      voxelModel,
      perspRenderOutSize,
      scaleX,
      scaleY,
      scaleZ,
      perspectiveAmt,
      propShadingMode,
      lightYawDeg,
      lightPitchDeg,
    ]
  );

  const perspPreviewUrl = useMemo(() => gridToPreviewDataUrl(perspGrid, 160), [perspGrid]);

  const activeTilesetId = tileToolConfig?.activeTilesetId || tilesets[0]?.id || null;
  const activeTileset = useMemo(
    () => tilesets.find((t) => t.id === activeTilesetId) || tilesets[0] || null,
    [tilesets, activeTilesetId]
  );

  const visualLibraryAssets = useMemo(
    () =>
      libraryItems.filter((item) => {
        const g = item.pixels?.length ? item.pixels : item.frames?.[0]?.pixels;
        return Boolean(g && g.length > 0);
      }),
    [libraryItems]
  );

  const modularGrid = useMemo(
    () => renderModularBlueprintToGrid(modBlocks, modCols, modRows, 14),
    [modBlocks, modCols, modRows]
  );
  const modularPreviewUrl = useMemo(() => gridToPreviewDataUrl(modularGrid, 190), [modularGrid]);

  const modMetrics = useMemo(
    () =>
      measureBoxListBounds(
        modBlocks.map((b) => ({ x: b.gx, y: b.gy, width: 1, height: 1 })),
        modCols,
        modRows,
        0
      ),
    [modBlocks, modCols, modRows]
  );

  const decoMetrics = useMemo(
    () =>
      measureBoxListBounds(
        decorations.map((d) => {
          const w = (d.pixels[0]?.length || 16) * d.scale;
          const h = (d.pixels.length || 16) * d.scale;
          return { x: d.x - w * 0.5, y: d.y - h * 0.5, width: w, height: h };
        }),
        decoStageW,
        decoStageH,
        4
      ),
    [decorations, decoStageW, decoStageH]
  );

  useEffect(() => {
    if (section !== 'decoracion') return;
    if (decoSmartMode !== 'smart' && decoSmartMode !== 'infinite') return;
    const cap = decoSmartMode === 'infinite' ? 1024 : 512;
    const next = computeSmartExpansionTarget(decoMetrics, decoSmartMode, 24, cap);
    if (!next) return;
    const dx = Math.round((next.width - decoStageW) * 0.5);
    const dy = Math.round((next.height - decoStageH) * 0.5);
    setDecoStageW(next.width);
    setDecoStageH(next.height);
    if (dx !== 0 || dy !== 0) {
      setDecorations((prev) => prev.map((d) => ({ ...d, x: d.x + dx, y: d.y + dy })));
    }
  }, [section, decoSmartMode, decoMetrics, decoStageW, decoStageH]);

  // =========================================================
  // PARALLAX 5-PLANE INTERACTIVE DEMO ANIMATION & CANVAS
  // =========================================================
  useEffect(() => {
    if (section !== 'parallax' || !parallaxPlaying) return;
    let rafId = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      setParallaxCamX((prev) => {
        const next = prev + dt * 52 * parallaxPreviewSpeed;
        return next > 320 ? -320 : next;
      });
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [section, parallaxPlaying, parallaxPreviewSpeed]);

  useEffect(() => {
    if (section !== 'parallax') return;
    const canvas = parallaxCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, W, H);

    // 1. Sky backdrop
    const skyGrad = ctx.createLinearGradient(0, 0, 0, H * 0.72);
    skyGrad.addColorStop(0, '#0f172a');
    skyGrad.addColorStop(0.55, '#1e293b');
    skyGrad.addColorStop(1, '#312e81');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, H);

    const isFocused = (id: string) => selectedParallaxId === id;
    const wrapOffset = (offset: number, span: number) => ((offset % span) + span) % span;

    const renderCustomPlaneItems = (planeId: ParallaxPlaneCustomElement['planeId'], speed: number, baseY: number) => {
      const items = parallaxElements.filter((el) => el.planeId === planeId);
      const scale = PLANE_DEPTH_SCALE[planeId];
      for (const el of items) {
        const gh = el.pixels.length;
        const gw = el.pixels[0]?.length || 1;
        const targetH = Math.max(12, Math.min(72, Math.round(gh * scale * 1.1)));
        const targetW = Math.max(12, Math.round((gw / Math.max(1, gh)) * targetH));
        const ox = wrapOffset(el.offsetX - parallaxCamX * speed, W + targetW) - targetW;
        drawGridOntoCtx(ctx, el.pixels, ox, Math.max(4, baseY - targetH + el.offsetY), targetW, targetH);
      }
    };

    // Layer 1: x0.25 (Plano Lejano)
    const ox025 = wrapOffset(-parallaxCamX * 0.25, W);
    for (let rep = -1; rep <= 1; rep++) {
      const bx = ox025 + rep * W;
      ctx.fillStyle = isFocused('muy_lejano') ? '#7dd3fc' : '#475569';
      ctx.fillRect(Math.round(bx + 26), 14, 34, 7);
      ctx.fillRect(Math.round(bx + 34), 10, 18, 5);
      ctx.fillRect(Math.round(bx + 150), 22, 42, 6);
      ctx.fillStyle = isFocused('muy_lejano') ? '#0284c7' : '#1e293b';
      ctx.beginPath();
      ctx.moveTo(bx, 95);
      ctx.lineTo(bx + 52, 46);
      ctx.lineTo(bx + 108, 86);
      ctx.lineTo(bx + 168, 38);
      ctx.lineTo(bx + 240, 82);
      ctx.lineTo(bx + 290, 50);
      ctx.lineTo(bx + W, 95);
      ctx.closePath();
      ctx.fill();
    }
    renderCustomPlaneItems('muy_lejano', 0.25, 86);

    // Layer 2: x0.5 (Plano Medio)
    const ox05 = wrapOffset(-parallaxCamX * 0.5, 160);
    for (let rep = -1; rep <= 3; rep++) {
      const bx = ox05 + rep * 160;
      ctx.fillStyle = isFocused('lejano') ? '#6366f1' : '#312e81';
      ctx.fillRect(Math.round(bx + 8), 52, 34, 52);
      ctx.fillRect(Math.round(bx + 50), 42, 42, 62);
      ctx.fillRect(Math.round(bx + 102), 58, 44, 46);
      ctx.fillStyle = isFocused('lejano') ? '#fde047' : '#fbbf24';
      for (let wy = 58; wy < 94; wy += 10) {
        ctx.fillRect(Math.round(bx + 15), wy, 5, 5);
        ctx.fillRect(Math.round(bx + 28), wy, 5, 5);
        ctx.fillRect(Math.round(bx + 58), wy - 6, 6, 5);
        ctx.fillRect(Math.round(bx + 76), wy - 6, 6, 5);
      }
    }
    renderCustomPlaneItems('lejano', 0.5, 96);

    // Layer 3: x0.75 (Plano Intermedio)
    const ox075 = wrapOffset(-parallaxCamX * 0.75, 96);
    for (let rep = -1; rep <= 4; rep++) {
      const bx = ox075 + rep * 96;
      ctx.fillStyle = isFocused('medio') ? '#10b981' : '#334155';
      ctx.fillRect(Math.round(bx), 92, 96, 3);
      ctx.fillRect(Math.round(bx + 12), 78, 4, 24);
      ctx.fillRect(Math.round(bx + 54), 78, 4, 24);
      ctx.fillStyle = isFocused('medio') ? '#6ee7b7' : '#facc15';
      ctx.fillRect(Math.round(bx + 11), 73, 6, 5);
    }
    renderCustomPlaneItems('medio', 0.75, 102);

    // Layer 4: x1.0 (Plano Principal)
    const ox1 = wrapOffset(-parallaxCamX * 1.0, 48);
    ctx.fillStyle = isFocused('cercano') ? '#b45309' : '#1e293b';
    ctx.fillRect(0, 102, W, H - 102);
    ctx.fillStyle = isFocused('cercano') ? '#f59e0b' : '#475569';
    ctx.fillRect(0, 102, W, 3);
    for (let rep = -1; rep <= 8; rep++) {
      const bx = ox1 + rep * 48;
      ctx.fillStyle = isFocused('cercano') ? '#78350f' : '#0f172a';
      ctx.fillRect(Math.round(bx), 106, 2, H - 106);
      ctx.fillStyle = isFocused('cercano') ? '#fbbf24' : '#334155';
      ctx.fillRect(Math.round(bx + 14), 114, 18, 2);
    }
    renderCustomPlaneItems('cercano', 1.0, 104);

    // Layer 5: x2.0 (Primer Plano)
    const ox2 = wrapOffset(-parallaxCamX * 2.0, 220);
    for (let rep = -1; rep <= 2; rep++) {
      const bx = ox2 + rep * 220;
      ctx.fillStyle = isFocused('primer_plano') ? '#f43f5e' : '#020617';
      ctx.fillRect(Math.round(bx + 14), 0, 14, H);
      ctx.fillStyle = isFocused('primer_plano') ? '#fda4af' : '#1e293b';
      ctx.fillRect(Math.round(bx + 16), 0, 2, H);
    }
    renderCustomPlaneItems('primer_plano', 2.0, H - 4);
  }, [section, parallaxCamX, selectedParallaxId, parallaxElements]);

  // =========================================================
  // LIVE DECORATION STAGE PREVIEW CANVAS RENDERER
  // =========================================================
  useEffect(() => {
    if (section !== 'decoracion') return;
    const canvas = decoCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, W, H);

    // Checkerboard dark studio backdrop
    const checker = 8;
    for (let y = 0; y < H; y += checker) {
      for (let x = 0; x < W; x += checker) {
        ctx.fillStyle = ((x / checker + y / checker) | 0) % 2 === 0 ? '#0b101d' : '#101729';
        ctx.fillRect(x, y, checker, checker);
      }
    }

    // Fit stage project dimensions centered inside preview canvas
    const pad = 8;
    const availW = W - pad * 2;
    const availH = H - pad * 2;
    const fitScale = Math.min(availW / Math.max(1, decoStageW), availH / Math.max(1, decoStageH));
    const stageW = decoStageW * fitScale;
    const stageH = decoStageH * fitScale;
    const ox = (W - stageW) * 0.5;
    const oy = (H - stageH) * 0.5;

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.floor(ox) + 0.5, Math.floor(oy) + 0.5, Math.round(stageW), Math.round(stageH));

    if (compositeGrid && compositeGrid.length > 0) {
      drawGridOntoCtx(ctx, compositeGrid, ox, oy, stageW, stageH);
    }

    for (const dec of decorations) {
      const gh = dec.pixels.length;
      const gw = dec.pixels[0]?.length || 0;
      if (gw === 0 || gh === 0) continue;
      const cx = ox + dec.x * fitScale;
      const cy = oy + dec.y * fitScale;
      const dw = gw * dec.scale * fitScale;
      const dh = gh * dec.scale * fitScale;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((dec.rotationDeg * Math.PI) / 180);
      ctx.scale(dec.flipX ? -1 : 1, dec.flipY ? -1 : 1);
      drawGridOntoCtx(ctx, dec.pixels, -dw * 0.5, -dh * 0.5, dw, dh);
      if (dec.id === selectedDecoId) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-dw * 0.5 - 1, -dh * 0.5 - 1, dw + 2, dh + 2);
      }
      ctx.restore();
    }
  }, [section, compositeGrid, decorations, selectedDecoId, decoStageW, decoStageH]);

  // =========================================================
  // PROP BUILDER CALLBACKS & RENDERER
  // =========================================================
  const commitPropToLayer = (
    grid: (string | null)[][],
    asReference: boolean,
    labelSuffix: string
  ) => {
    const stamped = stampGridOntoCanvas(grid, canvasWidth, canvasHeight, 'bottom_center');
    const propName = voxelModel.name || 'Prop 2.5D';
    if (asReference && onSendStageReferenceLayer) {
      onSendStageReferenceLayer(`Ref Prop · ${propName} (${labelSuffix})`, stamped, 'Prop 2.5D');
    } else {
      onCommitStudioGeneratedLayers?.({
        groupName: `Prop · ${propName}`,
        groupColor: '#f59e0b',
        wrapInGroup: true,
        subLayers: [
          {
            name: `${propName} (${labelSuffix})`,
            stageRole: 'objetos',
            grid: stamped,
          },
        ],
      });
    }
  };

  const handleSavePropAsset = (bundle: PropMultiViewBundle) => {
    if (!onRequestSaveAsset) return;
    const hero = bundle.threeQuarter;
    onRequestSaveAsset({
      suggestedName: voxelModel.name || 'Prop 2.5D',
      suggestedCategory: 'props',
      suggestedTags: ['#Prop', '#Escenario', '#2.5D'],
      sourceKind: 'prop',
      width: hero[0]?.length || 32,
      height: hero.length || 32,
      pixels: hero,
      propViews: bundle,
      voxelModelSnapshot: clonePropVoxelModel(voxelModel),
    });
  };

  const renderPropBuilder = () => (
    <PropBuilderWorkspace
      voxelModel={voxelModel}
      onChangeVoxelModel={setVoxelModel}
      propPreset={propPreset}
      onLoadPreset={loadPresetModel}
      yawDeg={yawDeg}
      pitchDeg={pitchDeg}
      rollDeg={rollDeg}
      cameraPreset={cameraPreset}
      freeOrbitActive={freeOrbitActive}
      onChangeCamera={(next) => {
        if (next.preset !== undefined) setCameraPreset(next.preset);
        if (next.yawDeg !== undefined) setYawDeg(next.yawDeg);
        if (next.pitchDeg !== undefined) setPitchDeg(next.pitchDeg);
        if (next.rollDeg !== undefined) setRollDeg(next.rollDeg);
        if (next.freeOrbitActive !== undefined) setFreeOrbitActive(next.freeOrbitActive);
      }}
      scaleX={scaleX}
      scaleY={scaleY}
      scaleZ={scaleZ}
      perspectiveAmt={perspectiveAmt}
      onChangeProportions={(patch) => {
        if (patch.scaleZ !== undefined) setScaleZ(patch.scaleZ);
        if (patch.perspectiveAmt !== undefined) setPerspectiveAmt(patch.perspectiveAmt);
      }}
      pixelPerfectPreview={pixelPerfectPreview}
      onChangePixelPerfectPreview={setPixelPerfectPreview}
      propShadingMode={propShadingMode}
      onChangePropShadingMode={setPropShadingMode}
      lightYawDeg={lightYawDeg}
      lightPitchDeg={lightPitchDeg}
      onChangeLight={(patch) => {
        if (patch.lightYawDeg !== undefined) setLightYawDeg(patch.lightYawDeg);
        if (patch.lightPitchDeg !== undefined) setLightPitchDeg(patch.lightPitchDeg);
      }}
      perspRenderOutSize={perspRenderOutSize}
      perspGrid={perspGrid}
      multiViewBundle={multiViewBundle}
      expandedModal={expandedModal}
      onCommitPropToLayer={commitPropToLayer}
      onSaveAsProp={handleSavePropAsset}
      onSendToDecoration={(grid, name) => {
        addDecorationToStage(name, 'Prop 2.5D', grid);
        setSection('decoracion');
        onNotify?.(`"${name}" añadido al escenario en Decoración.`);
      }}
      onUseInModular={(grid, name) => {
        setModTool('custom');
        setSelectedCustomBrush({
          label: name,
          pixels: grid.map((r) => [...r]),
          sourceType: 'prop_builder',
        });
        setSection('modular');
        onNotify?.(`"${name}" listo como bloque personalizado en Modular.`);
      }}
      onNotify={onNotify}
    />
  );

  // =========================================================
  // RENDER PARALLAX EXPANDIDO (5 PLANOS + INSERTAR ELEMENTOS + DEMO)
  // =========================================================
  const addParallaxElement = (
    planeId: ParallaxPlaneCustomElement['planeId'],
    name: string,
    sourceKind: string,
    pixels: (string | null)[][] | null | undefined
  ) => {
    if (!pixels || pixels.length === 0) {
      onNotify?.('No hay contenido en esa fuente para insertar en el plano.');
      return;
    }
    const el: ParallaxPlaneCustomElement = {
      id: `px-el-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      planeId,
      name,
      sourceKind,
      pixels: pixels.map((r) => [...r]),
      offsetX: 40 + (parallaxElements.length * 48) % 200,
      offsetY: 0,
    };
    setParallaxElements((prev) => [...prev, el]);
    onNotify?.(`"${name}" añadido a ${PARALLAX_DEPTH_PLANES.find((p) => p.id === planeId)?.label || planeId}`);
  };

  const renderParallaxDemo = () => {
    const activePlane =
      PARALLAX_DEPTH_PLANES.find((p) => p.id === selectedParallaxId) || PARALLAX_DEPTH_PLANES[3];
    const planeElements = parallaxElements.filter((e) => e.planeId === activePlane.id);
    const activeTile =
      activeTileset?.tiles.find((t) => t.id === tileToolConfig?.activeTileId) ||
      activeTileset?.tiles[0] ||
      null;

    return (
      <div className="flex flex-col gap-2">
        {/* Interactive 5-Plane Demo Stage */}
        <div
          className="rounded-lg border p-2 flex flex-col gap-1.5"
          style={{
            backgroundColor: 'var(--studio-bg-card)',
            borderColor: 'var(--studio-border)',
          }}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10.5px] font-bold">Modo Demostración Parallax</span>
            <button
              type="button"
              onClick={() => setParallaxPlaying((v) => !v)}
              className="px-2 py-0.5 rounded font-bold text-[9.5px] flex items-center gap-1 cursor-pointer"
              style={{
                backgroundColor: parallaxPlaying ? '#f43f5e' : 'var(--studio-accent)',
                color: parallaxPlaying ? '#fff' : 'var(--studio-accent-text)',
              }}
            >
              {parallaxPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              <span>{parallaxPlaying ? 'Pausar' : 'Reproducir'}</span>
            </button>
          </div>

          <canvas
            ref={parallaxCanvasRef}
            width={280}
            height={138}
            className="w-full h-[138px] rounded border border-slate-800 block"
            style={{ imageRendering: 'pixelated' }}
          />

          <div className="flex flex-col gap-1 pt-0.5">
            <div className="flex items-center gap-2 text-[9px] font-mono tabular-nums">
              <span className="opacity-70 shrink-0">Cámara X:</span>
              <input
                type="range"
                min={-320}
                max={320}
                value={Math.round(parallaxCamX)}
                onChange={(e) => {
                  setParallaxPlaying(false);
                  setParallaxCamX(Number(e.target.value));
                }}
                className="flex-1 accent-amber-400"
              />
              <span className="w-12 text-right">{Math.round(parallaxCamX)}px</span>
            </div>

            <div className="flex items-center justify-between gap-1">
              <span className="text-[9px] opacity-75">Velocidad demo:</span>
              <div className="flex items-center gap-1">
                {[0.25, 0.5, 1, 2].map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => setParallaxPreviewSpeed(spd)}
                    className="px-1.5 py-0.5 rounded border text-[9px] font-mono tabular-nums font-bold cursor-pointer"
                    style={{
                      backgroundColor:
                        parallaxPreviewSpeed === spd
                          ? 'var(--studio-accent)'
                          : 'var(--studio-bg-elevated)',
                      borderColor:
                        parallaxPreviewSpeed === spd
                          ? 'var(--studio-accent)'
                          : 'var(--studio-border)',
                      color:
                        parallaxPreviewSpeed === spd
                          ? 'var(--studio-accent-text)'
                          : 'var(--studio-text-muted)',
                    }}
                  >
                    x{spd}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* 5 Planes Table with Simulated Distance, Relative Scale, Speed & Parallax Factor */}
        <div
          className="rounded-lg border p-2 flex flex-col gap-1"
          style={{
            backgroundColor: 'var(--studio-bg-elevated)',
            borderColor: 'var(--studio-border)',
          }}
        >
          <div className="text-[9px] font-bold uppercase tracking-wider opacity-75 mb-0.5">
            Planos · Distancia, Escala, Velocidad y Factor
          </div>
          {PARALLAX_DEPTH_PLANES.map((plane) => {
            const active = selectedParallaxId === plane.id;
            const offsetPx = Math.round(parallaxCamX * plane.speed);
            const itemCount = parallaxElements.filter((e) => e.planeId === plane.id).length;
            return (
              <button
                key={plane.id}
                type="button"
                onClick={() => setSelectedParallaxId(plane.id)}
                className="p-1.5 rounded border text-left flex items-center justify-between gap-2 cursor-pointer transition-colors"
                style={{
                  backgroundColor: active
                    ? `color-mix(in srgb, ${plane.accent} 16%, var(--studio-bg-card))`
                    : 'var(--studio-bg-card)',
                  borderColor: active ? plane.accent : 'var(--studio-border)',
                }}
              >
                <div className="min-w-0 flex flex-col">
                  <span className="text-[10px] font-bold" style={{ color: plane.accent }}>
                    {plane.label}
                  </span>
                  <span className="text-[8.5px] opacity-80 font-mono tabular-nums truncate">
                    Recomendación: {plane.recommendedLabel} · {itemCount} elem.
                  </span>
                  <span className="text-[8px] opacity-60 font-mono tabular-nums truncate">
                    {plane.distanceLabel}
                  </span>
                </div>
                <div className="text-right font-mono tabular-nums shrink-0">
                  <div className="text-[9.5px] font-bold" style={{ color: 'var(--studio-text)' }}>
                    {Math.round(plane.speed * 100)}% vel
                  </div>
                  <div className="text-[8.5px] opacity-70">Δ {offsetPx}px</div>
                </div>
              </button>
            );
          })}

          <div
            className="mt-1 p-1.5 rounded border text-[9px] flex flex-col gap-0.5"
            style={{
              backgroundColor: 'var(--studio-bg-card)',
              borderColor: activePlane.accent,
            }}
          >
            <div>
              <strong style={{ color: activePlane.accent }}>{activePlane.label}:</strong>{' '}
              {activePlane.description}
            </div>
            <div className="font-mono tabular-nums opacity-85" style={{ color: activePlane.accent }}>
              Recomendación: {activePlane.recommendedLabel} px
            </div>
          </div>
        </div>

        {/* Insert Elements into Active Plane from 6 Sources */}
        <div
          className="rounded-lg border p-2 flex flex-col gap-1.5"
          style={{
            backgroundColor: 'var(--studio-bg-card)',
            borderColor: 'var(--studio-border)',
          }}
        >
          <div className="flex items-center justify-between">
            <span className="text-[9.5px] font-bold" style={{ color: activePlane.accent }}>
              Insertar en {activePlane.label}
            </span>
            <span className="text-[8.5px] opacity-70 font-mono tabular-nums">
              {planeElements.length} asignados
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1">
            <button
              type="button"
              onClick={() =>
                addParallaxElement(
                  activePlane.id,
                  'Lienzo Actual',
                  'lienzo',
                  onCaptureCurrentLayerGrid?.() || compositeGrid
                )
              }
              className="py-1 px-1 rounded border text-[8.5px] font-semibold cursor-pointer hover:bg-white/5"
              style={{
                backgroundColor: 'var(--studio-bg-elevated)',
                borderColor: 'var(--studio-border)',
              }}
            >
              + Lienzo
            </button>
            <button
              type="button"
              onClick={() => setParallaxLibModalOpen((v) => !v)}
              className="py-1 px-1 rounded border text-[8.5px] font-semibold cursor-pointer hover:bg-white/5"
              style={{
                backgroundColor: parallaxLibModalOpen
                  ? 'color-mix(in srgb, var(--studio-accent) 20%, var(--studio-bg-elevated))'
                  : 'var(--studio-bg-elevated)',
                borderColor: parallaxLibModalOpen ? 'var(--studio-accent)' : 'var(--studio-border)',
              }}
            >
              + Biblioteca
            </button>
            <button
              type="button"
              onClick={() => addParallaxElement(activePlane.id, voxelModel.name, 'prop', perspGrid)}
              className="py-1 px-1 rounded border text-[8.5px] font-semibold cursor-pointer hover:bg-white/5"
              style={{
                backgroundColor: 'var(--studio-bg-elevated)',
                borderColor: 'var(--studio-border)',
              }}
            >
              + Prop 2.5D
            </button>
            <button
              type="button"
              onClick={() =>
                addParallaxElement(
                  activePlane.id,
                  activeTile?.name || 'Tile',
                  'tile',
                  activeTile?.pixels
                )
              }
              className="py-1 px-1 rounded border text-[8.5px] font-semibold cursor-pointer hover:bg-white/5"
              style={{
                backgroundColor: 'var(--studio-bg-elevated)',
                borderColor: 'var(--studio-border)',
              }}
            >
              + Tile Activo
            </button>
            <button
              type="button"
              onClick={() => {
                const dec = STAGE_DECORATION_PRESETS[0];
                addParallaxElement(activePlane.id, dec.name, 'decoracion', dec.renderGrid(24));
              }}
              className="py-1 px-1 rounded border text-[8.5px] font-semibold cursor-pointer hover:bg-white/5"
              style={{
                backgroundColor: 'var(--studio-bg-elevated)',
                borderColor: 'var(--studio-border)',
              }}
            >
              + Decoración
            </button>
            <button
              type="button"
              onClick={() => {
                const bg = createEmptyGrid(48, 16);
                for (let y = 0; y < 16; y++) {
                  for (let x = 0; x < 48; x++) {
                    bg[y][x] = y > 9 ? '#1e293b' : y > 5 ? '#312e81' : null;
                  }
                }
                addParallaxElement(activePlane.id, 'Silueta Fondo', 'fondo', bg);
              }}
              className="py-1 px-1 rounded border text-[8.5px] font-semibold cursor-pointer hover:bg-white/5"
              style={{
                backgroundColor: 'var(--studio-bg-elevated)',
                borderColor: 'var(--studio-border)',
              }}
            >
              + Fondo
            </button>
          </div>

          {parallaxLibModalOpen && (
            <div
              className="p-1.5 rounded border max-h-28 overflow-y-auto grid grid-cols-2 gap-1"
              style={{
                backgroundColor: 'var(--studio-bg-elevated)',
                borderColor: 'var(--studio-border-strong)',
              }}
            >
              {visualLibraryAssets.length === 0 ? (
                <div className="col-span-2 text-[9px] opacity-65 text-center py-1">
                  Sin assets en la Biblioteca todavía.
                </div>
              ) : (
                visualLibraryAssets.slice(0, 12).map((asset) => {
                  const px = asset.pixels?.length ? asset.pixels : asset.frames?.[0]?.pixels || [];
                  return (
                    <button
                      key={asset.id}
                      type="button"
                      onClick={() => {
                        addParallaxElement(activePlane.id, asset.name, 'biblioteca', px);
                        setParallaxLibModalOpen(false);
                      }}
                      className="flex items-center gap-1 p-1 rounded border text-left hover:bg-white/5 cursor-pointer"
                      style={{ borderColor: 'var(--studio-border)' }}
                    >
                      <img
                        src={gridToPreviewDataUrl(px, 28)}
                        alt={asset.name}
                        className="w-5 h-5 object-contain shrink-0"
                        style={{ imageRendering: 'pixelated' }}
                      />
                      <span className="text-[8.5px] truncate">{asset.name}</span>
                    </button>
                  );
                })
              )}
            </div>
          )}

          {planeElements.length > 0 && (
            <div className="flex flex-col gap-1 pt-0.5">
              {planeElements.map((el) => (
                <div
                  key={el.id}
                  className="flex items-center justify-between gap-1.5 px-1.5 py-1 rounded border text-[9px]"
                  style={{
                    backgroundColor: 'var(--studio-bg-elevated)',
                    borderColor: 'var(--studio-border)',
                  }}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <img
                      src={gridToPreviewDataUrl(el.pixels, 28)}
                      alt={el.name}
                      className="w-4 h-4 object-contain shrink-0"
                      style={{ imageRendering: 'pixelated' }}
                    />
                    <span className="truncate font-semibold">{el.name}</span>
                    <span className="opacity-60 text-[8px] font-mono">· {el.sourceKind}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setParallaxElements((prev) => prev.filter((item) => item.id !== el.id))
                    }
                    className="p-0.5 text-rose-400 hover:opacity-80 cursor-pointer"
                    title="Quitar elemento del plano"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Commit 5 Parallax Layers into Project */}
        <button
          type="button"
          onClick={() => {
            onCommitStudioGeneratedLayers?.({
              groupName: 'Escenario Parallax (5 Planos)',
              groupColor: '#38bdf8',
              wrapInGroup: true,
              subLayers: PARALLAX_DEPTH_PLANES.map((p) => {
                const g = createEmptyGrid(canvasWidth, canvasHeight);
                if (p.id === 'cercano') {
                  const fy = Math.floor(canvasHeight * 0.8);
                  for (let x = 0; x < canvasWidth; x++) {
                    g[fy][x] = '#f59e0b';
                    for (let y = fy + 1; y < canvasHeight; y++) {
                      g[y][x] = y % 4 === 0 ? '#78350f' : '#451a03';
                    }
                  }
                }
                const assigned = parallaxElements.filter((el) => el.planeId === p.id);
                assigned.forEach((el, idx) => {
                  const sh = el.pixels.length;
                  const sw = el.pixels[0]?.length || 0;
                  const sx0 = Math.round(((idx + 1) / (assigned.length + 1)) * canvasWidth - sw / 2);
                  const sy0 = Math.max(0, Math.round(canvasHeight * 0.72 - sh));
                  for (let y = 0; y < sh; y++) {
                    const ty = sy0 + y;
                    if (ty < 0 || ty >= canvasHeight) continue;
                    for (let x = 0; x < sw; x++) {
                      const tx = sx0 + x;
                      if (tx < 0 || tx >= canvasWidth) continue;
                      if (el.pixels[y]?.[x]) g[ty][tx] = el.pixels[y][x];
                    }
                  }
                });
                return {
                  name: p.label,
                  stageRole: 'parallax',
                  grid: g,
                };
              }),
            });
          }}
          className="w-full py-1.5 px-2.5 rounded-lg font-bold text-[10.5px] flex items-center justify-center gap-1.5 cursor-pointer"
          style={{
            backgroundColor: 'var(--studio-accent)',
            color: 'var(--studio-accent-text)',
          }}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Crear Estructura de 5 Capas Parallax en Proyecto</span>
        </button>
      </div>
    );
  };

  // =========================================================
  // RENDER OTHER SECTIONS (TILESETS, MODULAR, DECORACIÓN)
  // =========================================================
  const addDecorationToStage = (
    name: string,
    sourceLabel: string,
    pixels: (string | null)[][],
    dropX?: number,
    dropY?: number
  ) => {
    const inst: StageDecorationInstance = {
      id: `deco-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name,
      sourceLabel,
      pixels: pixels.map((r) => [...r]),
      x: dropX ?? Math.round(decoStageW * 0.5),
      y: dropY ?? Math.round(decoStageH * 0.65),
      scale: 1,
      rotationDeg: 0,
      flipX: false,
      flipY: false,
    };
    setDecorations((prev) => [...prev, inst]);
    setSelectedDecoId(inst.id);
  };

  const selectedDeco = useMemo(
    () => decorations.find((d) => d.id === selectedDecoId) || null,
    [decorations, selectedDecoId]
  );

  const stagePointerToCoords = (e: React.PointerEvent<HTMLCanvasElement> | React.DragEvent<HTMLCanvasElement>) => {
    const canvas = decoCanvasRef.current;
    if (!canvas) return { sx: decoStageW * 0.5, sy: decoStageH * 0.5 };
    const rect = canvas.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / Math.max(1, rect.width)) * canvas.width;
    const py = ((e.clientY - rect.top) / Math.max(1, rect.height)) * canvas.height;
    const pad = 8;
    const fitScale = Math.min(
      (canvas.width - pad * 2) / Math.max(1, decoStageW),
      (canvas.height - pad * 2) / Math.max(1, decoStageH)
    );
    const ox = (canvas.width - decoStageW * fitScale) * 0.5;
    const oy = (canvas.height - decoStageH * fitScale) * 0.5;
    return {
      sx: (px - ox) / fitScale,
      sy: (py - oy) / fitScale,
    };
  };

  const renderOtherSections = () => {
    if (section === 'tilesets') {
      return (
        <div className="flex flex-col gap-2">
          {onSwitchToTilesetsPanel && (
            <div className="flex items-center justify-between px-1">
              <span className="text-[10px] font-semibold opacity-75">
                Editor completo de Tilesets y Biblioteca
              </span>
              <button
                type="button"
                onClick={onSwitchToTilesetsPanel}
                className="text-[9.5px] font-bold flex items-center gap-1 cursor-pointer"
                style={{ color: 'var(--studio-accent)' }}
              >
                <span>Fijar Panel</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          )}
          {onChangeTilesets && onChangeTileToolConfig && tileToolConfig ? (
            <TilesetEditorPanel
              tilesets={tilesets}
              onChangeTilesets={onChangeTilesets}
              tileToolConfig={tileToolConfig}
              onChangeTileToolConfig={onChangeTileToolConfig}
              onSelectTool={onSelectTool}
              onCaptureTileFromCanvas={onCaptureTileFromCanvas}
              libraryItems={libraryItems}
              onRequestSaveAsset={onRequestSaveAsset}
              onNotify={onNotify}
            />
          ) : (
            <div className="p-2 rounded border text-[10px] opacity-75">
              Activa el Editor de Tilesets desde el botón superior.
            </div>
          )}
        </div>
      );
    }

    if (section === 'modular') {
      const handleFitModular = () => {
        if (modBlocks.length === 0) return;
        const minX = Math.min(...modBlocks.map((b) => b.gx));
        const maxX = Math.max(...modBlocks.map((b) => b.gx));
        const minY = Math.min(...modBlocks.map((b) => b.gy));
        const maxY = Math.max(...modBlocks.map((b) => b.gy));
        setModBlocks((prev) => prev.map((b) => ({ ...b, gx: b.gx - minX, gy: b.gy - minY })));
        setModCols(Math.max(3, maxX - minX + 1));
        setModRows(Math.max(2, maxY - minY + 1));
      };
      return (
        <div
          className="rounded-lg border p-2 flex flex-col gap-2"
          style={{ backgroundColor: 'var(--studio-bg-card)', borderColor: 'var(--studio-border)' }}
        >
          <span className="text-[10.5px] font-bold">Constructor Arquitectónico Modular</span>
          <SmartCanvasBar
            compact
            title="Rejilla Modular"
            mode={modSmartMode}
            onChangeMode={setModSmartMode}
            width={modCols}
            height={modRows}
            onChangeDimensions={(nw, nh) => {
              const maxC = modSmartMode === 'infinite' ? 40 : 24;
              const maxR = modSmartMode === 'infinite' ? 32 : 20;
              setModCols(Math.max(3, Math.min(maxC, nw)));
              setModRows(Math.max(2, Math.min(maxR, nh)));
            }}
            onFitToContent={handleFitModular}
            metrics={modMetrics}
            showExtensionOverlay={modShowBounds}
            onToggleExtensionOverlay={() => setModShowBounds((v) => !v)}
            minDim={3}
            maxDim={modSmartMode === 'infinite' ? 40 : 24}
            unitLabel="cel"
          />

          {/* Standard Architectural Blocks */}
          <div className="flex flex-wrap gap-1">
            {MODULAR_BLOCK_META.map((bm) => (
              <button
                key={bm.kind}
                type="button"
                onClick={() => {
                  setModTool(bm.kind);
                  setSelectedCustomBrush(null);
                }}
                className="px-1.5 py-0.5 rounded border text-[9px] font-semibold cursor-pointer"
                style={{
                  backgroundColor:
                    modTool === bm.kind && !selectedCustomBrush
                      ? bm.color
                      : 'var(--studio-bg-elevated)',
                  borderColor:
                    modTool === bm.kind && !selectedCustomBrush ? '#fff' : 'var(--studio-border)',
                  color:
                    modTool === bm.kind && !selectedCustomBrush
                      ? '#0f172a'
                      : 'var(--studio-text)',
                }}
              >
                {bm.label}
              </button>
            ))}
          </div>

          {/* Custom Sources: Active Prop Builder, Tilesets, User Library Assets */}
          <div
            className="p-1.5 rounded border flex flex-col gap-1"
            style={{
              backgroundColor: 'var(--studio-bg-elevated)',
              borderColor: 'var(--studio-border)',
            }}
          >
            <div className="flex items-center justify-between text-[8.5px]">
              <span className="font-bold uppercase tracking-wider opacity-75">
                Tiles, Props y Biblioteca (clic o arrastra a celda)
              </span>
              {selectedCustomBrush && (
                <button
                  type="button"
                  onClick={() => setSelectedCustomBrush(null)}
                  className="text-sky-400 hover:underline font-semibold"
                >
                  Activo: {selectedCustomBrush.label}
                </button>
              )}
            </div>
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => {
                  setModTool('custom');
                  setSelectedCustomBrush({
                    label: voxelModel.name,
                    pixels: perspGrid,
                    sourceType: 'prop_builder',
                  });
                }}
                className="p-1 rounded border shrink-0 flex items-center gap-1 cursor-pointer"
                style={{
                  backgroundColor: 'var(--studio-bg-card)',
                  borderColor:
                    selectedCustomBrush?.sourceType === 'prop_builder'
                      ? 'var(--studio-accent)'
                      : 'var(--studio-border)',
                }}
                title="Usar modelo actual del Prop Builder 2.5D"
              >
                <img
                  src={perspPreviewUrl}
                  alt={voxelModel.name}
                  className="w-5 h-5 object-contain"
                  style={{ imageRendering: 'pixelated' }}
                />
                <span className="text-[8.5px] font-semibold max-w-[68px] truncate">
                  Prop 2.5D
                </span>
              </button>

              {(activeTileset?.tiles || []).slice(0, 8).map((tile) => (
                <button
                  key={tile.id}
                  type="button"
                  onClick={() => {
                    setModTool('custom');
                    setSelectedCustomBrush({
                      label: tile.name,
                      pixels: tile.pixels,
                      sourceType: 'tile',
                    });
                  }}
                  className="p-1 rounded border shrink-0 flex items-center gap-1 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--studio-bg-card)',
                    borderColor:
                      selectedCustomBrush?.label === tile.name && selectedCustomBrush?.sourceType === 'tile'
                        ? 'var(--studio-accent)'
                        : 'var(--studio-border)',
                  }}
                  title={`Tile: ${tile.name}`}
                >
                  <img
                    src={gridToPreviewDataUrl(tile.pixels, 28)}
                    alt={tile.name}
                    className="w-5 h-5 object-contain"
                    style={{ imageRendering: 'pixelated' }}
                  />
                  <span className="text-[8.5px] max-w-[60px] truncate">{tile.name}</span>
                </button>
              ))}

              {visualLibraryAssets.slice(0, 10).map((asset) => {
                const px = asset.pixels?.length ? asset.pixels : asset.frames?.[0]?.pixels || [];
                return (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => {
                      setModTool('custom');
                      setSelectedCustomBrush({
                        label: asset.name,
                        pixels: px,
                        sourceType: 'library',
                      });
                    }}
                    className="p-1 rounded border shrink-0 flex items-center gap-1 cursor-pointer"
                    style={{
                      backgroundColor: 'var(--studio-bg-card)',
                      borderColor:
                        selectedCustomBrush?.label === asset.name &&
                        selectedCustomBrush?.sourceType === 'library'
                          ? 'var(--studio-accent)'
                          : 'var(--studio-border)',
                    }}
                    title={`Asset de Biblioteca: ${asset.name}`}
                  >
                    <img
                      src={gridToPreviewDataUrl(px, 28)}
                      alt={asset.name}
                      className="w-5 h-5 object-contain"
                      style={{ imageRendering: 'pixelated' }}
                    />
                    <span className="text-[8.5px] max-w-[64px] truncate">{asset.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Interactive Modular Placement Grid (supports Click + Drag & Drop from Library) */}
          <div className="overflow-auto max-h-[220px] flex justify-center">
            <div className="relative inline-block">
              <div
                className="mx-auto grid gap-0.5 p-1 rounded border bg-slate-950"
                style={{
                  gridTemplateColumns: `repeat(${modCols}, 22px)`,
                  borderColor: 'var(--studio-border)',
                }}
              >
                {Array.from({ length: modRows }).map((_, gy) =>
                  Array.from({ length: modCols }).map((__, gx) => {
                    const found = modBlocks.find((b) => b.gx === gx && b.gy === gy);
                    const meta =
                      found && found.kind !== 'custom'
                        ? MODULAR_BLOCK_META.find((m) => m.kind === found.kind)
                        : null;
                    return (
                      <button
                        key={`m-${gx}-${gy}`}
                        type="button"
                        onClick={() => {
                          setModBlocks((prev) => {
                            const filtered = prev.filter((b) => !(b.gx === gx && b.gy === gy));
                            if (selectedCustomBrush) {
                              if (found?.kind === 'custom' && found.customLabel === selectedCustomBrush.label) {
                                return filtered;
                              }
                              return [
                                ...filtered,
                                {
                                  id: `mb-${gx}-${gy}-${Date.now()}`,
                                  gx,
                                  gy,
                                  kind: 'custom',
                                  customLabel: selectedCustomBrush.label,
                                  customPixels: selectedCustomBrush.pixels,
                                  sourceType: selectedCustomBrush.sourceType,
                                },
                              ];
                            }
                            if (found?.kind === modTool) return filtered;
                            return [
                              ...filtered,
                              { id: `mb-${gx}-${gy}-${Date.now()}`, gx, gy, kind: modTool },
                            ];
                          });
                          if (modSmartMode === 'smart' || modSmartMode === 'infinite') {
                            const maxC = modSmartMode === 'infinite' ? 40 : 24;
                            const maxR = modSmartMode === 'infinite' ? 32 : 20;
                            if (gx >= modCols - 1 && modCols < maxC) setModCols((c) => Math.min(maxC, c + 2));
                            if (gy >= modRows - 1 && modRows < maxR) setModRows((r) => Math.min(maxR, r + 2));
                          }
                        }}
                    onDragOver={(e) => {
                      if (e.dataTransfer.types.includes('application/x-pixelclash-asset')) {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'copy';
                      }
                    }}
                    onDrop={(e) => {
                      const assetId = e.dataTransfer.getData('application/x-pixelclash-asset');
                      if (!assetId) return;
                      e.preventDefault();
                      const asset = libraryItems.find((x) => x.id === assetId);
                      const px = asset?.pixels?.length ? asset.pixels : asset?.frames?.[0]?.pixels;
                      if (!asset || !px) return;
                      setModBlocks((prev) => [
                        ...prev.filter((b) => !(b.gx === gx && b.gy === gy)),
                        {
                          id: `mb-drop-${gx}-${gy}-${Date.now()}`,
                          gx,
                          gy,
                          kind: 'custom',
                          customLabel: asset.name,
                          customPixels: px,
                          sourceType: 'library',
                        },
                      ]);
                      if (modSmartMode === 'smart' || modSmartMode === 'infinite') {
                        const maxC = modSmartMode === 'infinite' ? 40 : 24;
                        const maxR = modSmartMode === 'infinite' ? 32 : 20;
                        if (gx >= modCols - 1 && modCols < maxC) setModCols((c) => Math.min(maxC, c + 2));
                        if (gy >= modRows - 1 && modRows < maxR) setModRows((r) => Math.min(maxR, r + 2));
                      }
                    }}
                    className="w-[22px] h-[22px] rounded-xs border border-slate-800 overflow-hidden flex items-center justify-center cursor-pointer"
                    style={{ backgroundColor: meta?.color || '#0f172a' }}
                    title={
                      found?.customLabel
                        ? `${found.customLabel} (${gx},${gy})`
                        : meta
                        ? `${meta.label} (${gx},${gy})`
                        : `Vacío (${gx},${gy})`
                    }
                  >
                    {found?.kind === 'custom' && found.customPixels && (
                      <img
                        src={gridToPreviewDataUrl(found.customPixels, 22)}
                        alt={found.customLabel || 'Bloque'}
                        className="w-full h-full object-contain pointer-events-none"
                        style={{ imageRendering: 'pixelated' }}
                      />
                    )}
                  </button>
                );
              })
            )}
              </div>
              <SmartCanvasExtensionOverlay metrics={modMetrics} visible={modShowBounds} mode={modSmartMode} />
            </div>
          </div>

          <img
            src={modularPreviewUrl}
            alt="Modular Preview"
            className="w-full h-[92px] object-contain rounded border border-slate-800 bg-slate-950"
            style={{ imageRendering: 'pixelated' }}
          />
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                const stamped = stampGridOntoCanvas(
                  modularGrid,
                  canvasWidth,
                  canvasHeight,
                  'bottom_center'
                );
                onCommitStudioGeneratedLayers?.({
                  groupName: 'Estructura Modular',
                  groupColor: '#64748b',
                  wrapInGroup: true,
                  subLayers: [{ name: 'Fachada Modular', stageRole: 'tiles', grid: stamped }],
                });
              }}
              className="flex-1 py-1.5 px-2 rounded-lg font-bold text-[10px] cursor-pointer"
              style={{
                backgroundColor: 'var(--studio-accent)',
                color: 'var(--studio-accent-text)',
              }}
            >
              Insertar Estructura Modular en Lienzo
            </button>
            <button
              type="button"
              onClick={() => setModBlocks([])}
              className="py-1.5 px-2 rounded-lg border text-[9.5px] font-semibold cursor-pointer hover:bg-white/5"
              style={{ borderColor: 'var(--studio-border)' }}
              title="Vaciar cuadrícula modular"
            >
              Limpiar
            </button>
          </div>
        </div>
      );
    }

    // DECORACIÓN RECONSTRUCTED: LIVE STAGE PREVIEW + SMART ADAPTIVE WORKSPACE
    const handleFitDecoStage = () => {
      if (!decoMetrics.hasContent) return;
      const targetW = Math.max(32, decoMetrics.contentW + 16);
      const targetH = Math.max(32, decoMetrics.contentH + 16);
      const shiftX = -decoMetrics.contentX + 8;
      const shiftY = -decoMetrics.contentY + 8;
      setDecorations((prev) => prev.map((d) => ({ ...d, x: Math.round(d.x + shiftX), y: Math.round(d.y + shiftY) })));
      setDecoStageW(targetW);
      setDecoStageH(targetH);
    };

    return (
      <div className="flex flex-col gap-2">
        <SmartCanvasBar
          compact
          title="Lienzo Escenario"
          mode={decoSmartMode}
          onChangeMode={setDecoSmartMode}
          width={decoStageW}
          height={decoStageH}
          onChangeDimensions={(nw, nh) => {
            const dx = Math.round((nw - decoStageW) * 0.5);
            const dy = Math.round((nh - decoStageH) * 0.5);
            setDecoStageW(nw);
            setDecoStageH(nh);
            if (dx !== 0 || dy !== 0) {
              setDecorations((prev) => prev.map((d) => ({ ...d, x: d.x + dx, y: d.y + dy })));
            }
          }}
          onFitToContent={handleFitDecoStage}
          metrics={decoMetrics}
          showExtensionOverlay={decoShowBounds}
          onToggleExtensionOverlay={() => setDecoShowBounds((v) => !v)}
          minDim={32}
          maxDim={decoSmartMode === 'infinite' ? 1024 : 512}
        />
        <div
          className="rounded-lg border p-2 flex flex-col gap-1.5"
          style={{
            backgroundColor: 'var(--studio-bg-card)',
            borderColor: decoStageDragOver ? '#38bdf8' : 'var(--studio-border)',
          }}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10.5px] font-bold">
              Vista Previa en Escenario ({decorations.length})
            </span>
            {decorations.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setDecorations([]);
                  setSelectedDecoId(null);
                }}
                className="text-[9px] text-rose-400 hover:underline cursor-pointer"
              >
                Limpiar todo
              </button>
            )}
          </div>

          <div className="relative">
            <canvas
              ref={decoCanvasRef}
              width={280}
              height={160}
              onPointerDown={(e) => {
                const { sx, sy } = stagePointerToCoords(e);
                // Hit test topmost decoration first
                for (let i = decorations.length - 1; i >= 0; i--) {
                  const d = decorations[i];
                  const hw = ((d.pixels[0]?.length || 16) * d.scale) * 0.55;
                  const hh = ((d.pixels.length || 16) * d.scale) * 0.55;
                  if (Math.abs(sx - d.x) <= Math.max(8, hw) && Math.abs(sy - d.y) <= Math.max(8, hh)) {
                    setSelectedDecoId(d.id);
                    decoDragRef.current = { id: d.id, offsetX: d.x - sx, offsetY: d.y - sy };
                    e.currentTarget.setPointerCapture(e.pointerId);
                    return;
                  }
                }
                setSelectedDecoId(null);
              }}
              onPointerMove={(e) => {
                const drag = decoDragRef.current;
                if (!drag) return;
                const { sx, sy } = stagePointerToCoords(e);
                setDecorations((prev) =>
                  prev.map((d) =>
                    d.id === drag.id
                      ? { ...d, x: Math.round(sx + drag.offsetX), y: Math.round(sy + drag.offsetY) }
                      : d
                  )
                );
              }}
              onPointerUp={(e) => {
                if (!decoDragRef.current) return;
                decoDragRef.current = null;
                try {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                } catch {
                  // ignore
                }
              }}
              onDragOver={(e) => {
                if (e.dataTransfer.types.includes('application/x-pixelclash-asset')) {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'copy';
                  if (!decoStageDragOver) setDecoStageDragOver(true);
                }
              }}
              onDragLeave={() => setDecoStageDragOver(false)}
              onDrop={(e) => {
                setDecoStageDragOver(false);
                const assetId = e.dataTransfer.getData('application/x-pixelclash-asset');
                if (!assetId) return;
                e.preventDefault();
                const found = libraryItems.find((x) => x.id === assetId);
                const px = found?.pixels?.length ? found.pixels : found?.frames?.[0]?.pixels;
                if (!found || !px) return;
                const { sx, sy } = stagePointerToCoords(e);
                addDecorationToStage(found.name, 'Biblioteca', px, Math.round(sx), Math.round(sy));
              }}
              className="w-full h-[160px] rounded border border-slate-800 block cursor-move touch-none"
              style={{ imageRendering: 'pixelated' }}
              title="Arrastra elementos en el escenario o suelta assets de la Biblioteca aquí"
            />
            <SmartCanvasExtensionOverlay metrics={decoMetrics} visible={decoShowBounds} mode={decoSmartMode} />
          </div>

          {/* Selected Decoration Transform Controls */}
          {selectedDeco ? (
            <div
              className="p-1.5 rounded border flex flex-col gap-1.5"
              style={{
                backgroundColor: 'var(--studio-bg-elevated)',
                borderColor: 'var(--studio-border-strong)',
              }}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[9.5px] font-bold truncate text-sky-300">
                  {selectedDeco.name} · ({selectedDeco.x}, {selectedDeco.y})
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      setDecorations((prev) =>
                        prev.map((d) =>
                          d.id === selectedDeco.id ? { ...d, flipX: !d.flipX } : d
                        )
                      )
                    }
                    title="Voltear horizontal"
                    className="p-1 rounded border cursor-pointer"
                    style={{
                      borderColor: selectedDeco.flipX ? 'var(--studio-accent)' : 'var(--studio-border)',
                    }}
                  >
                    <FlipHorizontal className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDecorations((prev) =>
                        prev.map((d) =>
                          d.id === selectedDeco.id ? { ...d, flipY: !d.flipY } : d
                        )
                      )
                    }
                    title="Voltear vertical"
                    className="p-1 rounded border cursor-pointer"
                    style={{
                      borderColor: selectedDeco.flipY ? 'var(--studio-accent)' : 'var(--studio-border)',
                    }}
                  >
                    <FlipVertical className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      addDecorationToStage(
                        `${selectedDeco.name} (Copia)`,
                        selectedDeco.sourceLabel,
                        selectedDeco.pixels,
                        Math.min(Math.max(canvasWidth, decoStageW), selectedDeco.x + 12),
                        selectedDeco.y
                      )
                    }
                    title="Duplicar elemento"
                    className="p-1 rounded border cursor-pointer"
                    style={{ borderColor: 'var(--studio-border)' }}
                  >
                    <Copy className="w-3 h-3 text-sky-400" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDecorations((prev) => prev.filter((d) => d.id !== selectedDeco.id));
                      setSelectedDecoId(null);
                    }}
                    title="Eliminar elemento"
                    className="p-1 rounded border cursor-pointer"
                    style={{ borderColor: 'var(--studio-border)' }}
                  >
                    <Trash2 className="w-3 h-3 text-rose-400" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5 text-[9px] font-mono tabular-nums">
                <label className="flex items-center justify-between gap-1">
                  <span className="opacity-70">Escala {selectedDeco.scale.toFixed(1)}x</span>
                  <input
                    type="range"
                    min={0.4}
                    max={2.5}
                    step={0.1}
                    value={selectedDeco.scale}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setDecorations((prev) =>
                        prev.map((d) => (d.id === selectedDeco.id ? { ...d, scale: val } : d))
                      );
                    }}
                    className="w-16 accent-amber-400"
                  />
                </label>
                <label className="flex items-center justify-between gap-1">
                  <span className="opacity-70">Rot {selectedDeco.rotationDeg}°</span>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    step={5}
                    value={selectedDeco.rotationDeg}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setDecorations((prev) =>
                        prev.map((d) => (d.id === selectedDeco.id ? { ...d, rotationDeg: val } : d))
                      );
                    }}
                    className="w-16 accent-amber-400"
                  />
                </label>
              </div>
            </div>
          ) : (
            <div className="text-[9px] opacity-70 text-center">
              Haz clic en un objeto o asset abajo para colocarlo y arrastrarlo en el escenario.
            </div>
          )}
        </div>

        {/* Decoration Sources: Presets + Prop 2.5D + User Library */}
        <div
          className="rounded-lg border p-2 flex flex-col gap-1.5"
          style={{
            backgroundColor: 'var(--studio-bg-elevated)',
            borderColor: 'var(--studio-border)',
          }}
        >
          <span className="text-[9px] font-bold uppercase tracking-wider opacity-75">
            Añadir Elementos al Escenario
          </span>
          <div className="grid grid-cols-3 gap-1">
            <button
              type="button"
              onClick={() => addDecorationToStage(voxelModel.name, 'Prop 2.5D', perspGrid)}
              className="p-1.5 rounded border flex flex-col items-center gap-0.5 cursor-pointer hover:bg-white/5"
              style={{
                backgroundColor: 'var(--studio-bg-card)',
                borderColor: 'var(--studio-border)',
              }}
            >
              <img
                src={perspPreviewUrl}
                alt={voxelModel.name}
                className="w-8 h-8 object-contain"
                style={{ imageRendering: 'pixelated' }}
              />
              <span className="text-[8.5px] font-semibold truncate max-w-full">Prop 2.5D</span>
            </button>

            {STAGE_DECORATION_PRESETS.map((dec) => {
              const g = dec.renderGrid(24);
              const url = gridToPreviewDataUrl(g, 64);
              return (
                <button
                  key={dec.id}
                  type="button"
                  onClick={() => addDecorationToStage(dec.name, dec.category, g)}
                  className="p-1.5 rounded border flex flex-col items-center gap-0.5 cursor-pointer hover:bg-white/5"
                  style={{
                    backgroundColor: 'var(--studio-bg-card)',
                    borderColor: 'var(--studio-border)',
                  }}
                >
                  <img
                    src={url}
                    alt={dec.name}
                    className="w-8 h-8 object-contain"
                    style={{ imageRendering: 'pixelated' }}
                  />
                  <span className="text-[8.5px] font-semibold truncate max-w-full">{dec.name}</span>
                </button>
              );
            })}

            {visualLibraryAssets.slice(0, 8).map((asset) => {
              const px = asset.pixels?.length ? asset.pixels : asset.frames?.[0]?.pixels || [];
              return (
                <button
                  key={asset.id}
                  type="button"
                  onClick={() => addDecorationToStage(asset.name, 'Biblioteca', px)}
                  className="p-1.5 rounded border flex flex-col items-center gap-0.5 cursor-pointer hover:bg-white/5"
                  style={{
                    backgroundColor: 'var(--studio-bg-card)',
                    borderColor: 'var(--studio-border)',
                  }}
                >
                  <img
                    src={gridToPreviewDataUrl(px, 64)}
                    alt={asset.name}
                    className="w-8 h-8 object-contain"
                    style={{ imageRendering: 'pixelated' }}
                  />
                  <span className="text-[8.5px] font-semibold truncate max-w-full">
                    {asset.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Commit / Reference / Save Asset Actions */}
        <div className="grid grid-cols-2 gap-1">
          {onSendStageReferenceLayer && (
            <button
              type="button"
              disabled={decorations.length === 0}
              onClick={() => {
                const g = rasterizeDecorationsToGrid(decorations, canvasWidth, canvasHeight, decoStageW, decoStageH);
                onSendStageReferenceLayer('Ref Decoración Escenario', g, 'Decoración');
              }}
              className="py-1.5 px-2 rounded-lg border font-bold text-[10px] flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
              style={{
                backgroundColor: 'color-mix(in srgb, #38bdf8 18%, var(--studio-bg-card))',
                borderColor: '#38bdf8',
                color: '#bae6fd',
              }}
            >
              <Eye className="w-3 h-3" />
              <span>Capa de Referencia</span>
            </button>
          )}
          <button
            type="button"
            disabled={decorations.length === 0}
            onClick={() => {
              const g = rasterizeDecorationsToGrid(decorations, canvasWidth, canvasHeight, decoStageW, decoStageH);
              onCommitStudioGeneratedLayers?.({
                groupName: 'Decoración Escenario',
                groupColor: '#10b981',
                wrapInGroup: true,
                subLayers: [
                  {
                    name: `Decoración (${decorations.length} elem.)`,
                    stageRole: 'decoracion',
                    grid: g,
                  },
                ],
              });
            }}
            className="py-1.5 px-2 rounded-lg font-bold text-[10px] flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
            style={{
              backgroundColor: 'var(--studio-accent)',
              color: 'var(--studio-accent-text)',
            }}
          >
            <Layers className="w-3 h-3" />
            <span>Aplicar en Capa</span>
          </button>
        </div>

        {onRequestSaveAsset && selectedDeco && (
          <button
            type="button"
            onClick={() =>
              onRequestSaveAsset({
                suggestedName: selectedDeco.name,
                suggestedCategory: 'props',
                suggestedTags: ['#Decoración', '#Escenario'],
                sourceKind: 'prop',
                width: selectedDeco.pixels[0]?.length || 24,
                height: selectedDeco.pixels.length || 24,
                pixels: selectedDeco.pixels,
              })
            }
            className="w-full py-1.5 px-2 rounded-lg border font-bold text-[10px] flex items-center justify-center gap-1.5 cursor-pointer hover:bg-white/5"
            style={{
              backgroundColor: 'var(--studio-bg-card)',
              borderColor: 'var(--studio-border-strong)',
              color: 'var(--studio-text)',
            }}
          >
            <Save className="w-3 h-3 text-emerald-400" />
            <span>Guardar "{selectedDeco.name}" como Asset</span>
          </button>
        )}
      </div>
    );
  };

  const content = (
    <div className="flex flex-col gap-2 text-[10px]">
      <div
        className="flex items-center justify-between pb-1 border-b"
        style={{ borderColor: 'var(--studio-border)' }}
      >
        <div className="flex flex-col">
          <span className="text-[11px] font-bold" style={{ color: 'var(--studio-text)' }}>
            Stage & Prop Builder 2.5D
          </span>
          <span className="text-[9px] opacity-70">
            Prop Builder, Tilesets, Modular, Parallax y Decoración en vivo
          </span>
        </div>
        <button
          type="button"
          onClick={() => setExpandedModal((v) => !v)}
          title={expandedModal ? 'Contraer' : 'Ventana amplia'}
          className="p-1 rounded border cursor-pointer hover:bg-white/5"
          style={{
            backgroundColor: 'var(--studio-bg-card)',
            borderColor: 'var(--studio-border)',
          }}
        >
          {expandedModal ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
        </button>
      </div>

      {/* Section Navigation (Strictly 5 sections: Prop Builder, Tilesets, Modular, Parallax, Decoración) */}
      <div className="flex flex-wrap gap-1">
        {SECTION_TABS.map((tab) => {
          const active = section === tab.id;
          const Icon = tab.Icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className="px-2 py-1 rounded border text-[9.5px] font-bold flex items-center gap-1 cursor-pointer"
              style={{
                backgroundColor: active ? 'var(--studio-accent)' : 'var(--studio-bg-card)',
                borderColor: active ? 'var(--studio-accent)' : 'var(--studio-border)',
                color: active ? 'var(--studio-accent-text)' : 'var(--studio-text-muted)',
              }}
            >
              <Icon className="w-3 h-3" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {section === 'prop_builder'
        ? renderPropBuilder()
        : section === 'parallax'
        ? renderParallaxDemo()
        : renderOtherSections()}
    </div>
  );

  return (
    <>
      {content}
      {expandedModal && (
        <StudioTopLayerPortal isOpen={expandedModal} tier="modal" ariaRole="dialog">
          <div
            className="fixed inset-0 z-[140] flex items-center justify-center p-4"
            style={{ backgroundColor: 'rgba(5, 8, 16, 0.8)' }}
            onClick={() => setExpandedModal(false)}
          >
            <div
              className={`w-full ${
                section === 'prop_builder' ? 'max-w-4xl' : 'max-w-3xl'
              } max-h-[90vh] overflow-y-auto rounded-xl border p-4 shadow-2xl`}
              style={{
                backgroundColor: 'var(--studio-bg-panel)',
                borderColor: 'var(--studio-border-strong)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {content}
            </div>
          </div>
        </StudioTopLayerPortal>
      )}
    </>
  );
};
