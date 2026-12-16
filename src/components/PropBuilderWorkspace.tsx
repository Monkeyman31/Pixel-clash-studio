import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Eraser,
  Eye,
  FlipHorizontal,
  Grid,
  Layers,
  Move3d,
  Paintbrush,
  Pipette,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trees,
} from 'lucide-react';
import {
  PropCameraPresetId,
  PropEditTool,
  PropMultiViewBundle,
  PropOrthoViewId,
  PropShadingMode,
  PropVolumeProfileId,
  PropVoxelModel,
  SmartCanvasMode,
  StagePropPresetId,
} from '../types';
import {
  PROP_CAMERA_PRESETS,
  PROP_ORTHO_VIEWS,
  PROP_VOXEL_PALETTE,
  PropViewCubeHit,
  STAGE_PROP_PRESETS,
  applyPropOrthoEdit,
  buildPropVoxelPreset,
  centerPropVoxelContent,
  composePropMultiViewSheetGrid,
  computePropViewCubeGeometry,
  fitPropVoxelWorkspaceToContent,
  generatePropMultiViewBundle,
  getPropOrthoViewDims,
  getPropVoxelDims,
  hitTestPropViewCube,
  measurePropVoxelBounds,
  recomputePropVolumeFromView,
  renderPropOrthoViewToGrid,
  renderPropViewCubeToCanvas,
  renderPropVoxel25DToCanvas,
  renderPropVoxel25DToGrid,
  resizePropVoxelWorkspace,
} from '../utils/stageBuilderEngine';
import { SmartCanvasBar, SmartCanvasExtensionOverlay } from './SmartCanvasBar';

const VOLUME_PROFILES: { id: PropVolumeProfileId; label: string }[] = [
  { id: 'rounded', label: 'Redondeado' },
  { id: 'bevel', label: 'Biselado' },
  { id: 'symmetric', label: 'Simétrico' },
  { id: 'flat', label: 'Plano' },
];

export interface PropBuilderWorkspaceProps {
  voxelModel: PropVoxelModel;
  onChangeVoxelModel: React.Dispatch<React.SetStateAction<PropVoxelModel>>;
  propPreset: StagePropPresetId | 'canvas_sprite';
  onLoadPreset: (preset: StagePropPresetId | 'canvas_sprite', profile?: PropVolumeProfileId, thickness?: number) => void;
  yawDeg: number;
  pitchDeg: number;
  rollDeg: number;
  cameraPreset: PropCameraPresetId;
  freeOrbitActive: boolean;
  onChangeCamera: (next: {
    preset?: PropCameraPresetId;
    yawDeg?: number;
    pitchDeg?: number;
    rollDeg?: number;
    freeOrbitActive?: boolean;
  }) => void;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  perspectiveAmt: number;
  onChangeProportions: (patch: { scaleZ?: number; perspectiveAmt?: number }) => void;
  pixelPerfectPreview: boolean;
  onChangePixelPerfectPreview: (v: boolean) => void;
  propShadingMode: PropShadingMode;
  onChangePropShadingMode: (m: PropShadingMode) => void;
  lightYawDeg: number;
  lightPitchDeg: number;
  onChangeLight: (patch: { lightYawDeg?: number; lightPitchDeg?: number }) => void;
  perspRenderOutSize: number;
  perspGrid: (string | null)[][];
  multiViewBundle: PropMultiViewBundle;
  expandedModal: boolean;
  onCommitPropToLayer: (grid: (string | null)[][], asReference: boolean, labelSuffix: string) => void;
  onSaveAsProp: (bundle: PropMultiViewBundle) => void;
  onSendToDecoration: (grid: (string | null)[][], name: string) => void;
  onUseInModular: (grid: (string | null)[][], name: string) => void;
  onNotify?: (message: string) => void;
}

export const PropBuilderWorkspace: React.FC<PropBuilderWorkspaceProps> = ({
  voxelModel,
  onChangeVoxelModel,
  propPreset,
  onLoadPreset,
  yawDeg,
  pitchDeg,
  rollDeg,
  cameraPreset,
  freeOrbitActive,
  onChangeCamera,
  scaleX,
  scaleY,
  scaleZ,
  perspectiveAmt,
  onChangeProportions,
  pixelPerfectPreview,
  onChangePixelPerfectPreview,
  propShadingMode,
  onChangePropShadingMode,
  lightYawDeg,
  lightPitchDeg,
  onChangeLight,
  perspRenderOutSize,
  perspGrid,
  multiViewBundle,
  expandedModal,
  onCommitPropToLayer,
  onSaveAsProp,
  onSendToDecoration,
  onUseInModular,
  onNotify,
}) => {
  // Single primary editable 2D view (Frontal, Trasera, Izquierda, Derecha, Superior, Inferior)
  const [activeViewId, setActiveViewId] = useState<PropOrthoViewId>('front');
  const [activeTool, setActiveTool] = useState<PropEditTool>('paint');
  const [activeColor, setActiveColor] = useState<string>('#d97706');
  const [volumetricBrush, setVolumetricBrush] = useState<boolean>(true);
  const [mirrorX, setMirrorX] = useState<boolean>(false);
  const [sliceDepth, setSliceDepth] = useState<number>(6);
  const [hoverCell, setHoverCell] = useState<{ u: number; v: number } | null>(null);

  // Smart Canvas sizing (scoped exclusively to Prop Builder internal voxel grid)
  const propDims = useMemo(() => getPropVoxelDims(voxelModel), [voxelModel]);
  const [propSmartMode, setPropSmartMode] = useState<SmartCanvasMode>('smart');
  const [propShowBounds, setPropShowBounds] = useState<boolean>(false);
  const propMetrics = useMemo(() => measurePropVoxelBounds(voxelModel), [voxelModel]);

  // 2.5D Visor & View Cube state
  const [propViewportZoom, setPropViewportZoom] = useState<number>(1.0);
  const [showViewportFloorGrid, setShowViewportFloorGrid] = useState<boolean>(true);
  const [showReferenceOutline, setShowReferenceOutline] = useState<boolean>(true);
  const [exportOutputMode, setExportOutputMode] = useState<'current_view' | 'multi_sheet'>('current_view');
  const [hoveredViewCubeHit, setHoveredViewCubeHit] = useState<PropViewCubeHit | null>(null);
  const [isViewCubeDragging, setIsViewCubeDragging] = useState<boolean>(false);

  const editorCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const perspCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewCubeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const paintStateRef = useRef<{ active: boolean; eraseOverride: boolean; lastKey: string }>({
    active: false,
    eraseOverride: false,
    lastKey: '',
  });

  const orbitDragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    startYaw: number;
    startPitch: number;
  }>({ active: false, startX: 0, startY: 0, startYaw: -35, startPitch: 22 });

  const viewCubeDragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    startYaw: number;
    startPitch: number;
    hitOnDown: PropViewCubeHit | null;
  }>({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    startYaw: -35,
    startPitch: 22,
    hitOnDown: null,
  });

  const volumeProfile: PropVolumeProfileId = voxelModel.volumeProfile ?? 'bevel';
  const volumeThickness: number = voxelModel.volumeThickness ?? 8;

  // Unshaded raw view for accurate 2D editing & color picking
  const activeOrthoGrid = useMemo(
    () => renderPropOrthoViewToGrid(voxelModel, activeViewId, false),
    [voxelModel, activeViewId]
  );
  const activeRawOrthoGrid = useMemo(
    () => renderPropOrthoViewToGrid(voxelModel, activeViewId, true),
    [voxelModel, activeViewId]
  );
  const activeViewDims = useMemo(
    () => getPropOrthoViewDims(voxelModel, activeViewId),
    [voxelModel, activeViewId]
  );

  // Dynamic palette extracted from the current object + base curated swatches
  const modelPalette = useMemo(() => {
    const found = new Set<string>();
    for (let z = 0; z < propDims.sz; z++) {
      for (let y = 0; y < propDims.sy; y++) {
        for (let x = 0; x < propDims.sx; x++) {
          const c = voxelModel.voxels[z]?.[y]?.[x];
          if (c) {
            found.add(c.toLowerCase());
            if (found.size >= 14) break;
          }
        }
        if (found.size >= 14) break;
      }
      if (found.size >= 14) break;
    }
    for (const c of PROP_VOXEL_PALETTE) {
      if (found.size >= 16) break;
      found.add(c.toLowerCase());
    }
    return Array.from(found);
  }, [voxelModel, propDims]);

  const applyCameraTarget = (presetId: PropCameraPresetId) => {
    if (presetId === 'free') {
      onChangeCamera({ preset: 'free', freeOrbitActive: !freeOrbitActive });
      return;
    }
    const found = PROP_CAMERA_PRESETS.find((p) => p.id === presetId);
    if (found) {
      onChangeCamera({
        preset: presetId,
        yawDeg: found.yawDeg,
        pitchDeg: found.pitchDeg,
        rollDeg: found.rollDeg,
      });
    }
  };

  // Draw the Single Main Editable 2D Canvas cleanly
  useEffect(() => {
    const canvas = editorCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cols = Math.max(1, activeViewDims.uMax);
    const rows = Math.max(1, activeViewDims.vMax);
    const W = canvas.width;
    const H = canvas.height;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, W, H);

    const cell = Math.min(W / cols, H / rows);
    const drawW = cols * cell;
    const drawH = rows * cell;
    const ox = (W - drawW) * 0.5;
    const oy = (H - drawH) * 0.5;

    for (let v = 0; v < rows; v++) {
      for (let u = 0; u < cols; u++) {
        const px = ox + u * cell;
        const py = oy + v * cell;
        const col = activeOrthoGrid[v]?.[u];
        ctx.fillStyle = col || ((u + v) % 2 === 0 ? '#0d1322' : '#11182b');
        ctx.fillRect(Math.floor(px), Math.floor(py), Math.ceil(cell), Math.ceil(cell));
      }
    }

    // Subtle pixel gridlines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let u = 0; u <= cols; u++) {
      const gx = Math.round(ox + u * cell) + 0.5;
      ctx.moveTo(gx, oy);
      ctx.lineTo(gx, oy + drawH);
    }
    for (let v = 0; v <= rows; v++) {
      const gy = Math.round(oy + v * cell) + 0.5;
      ctx.moveTo(ox, gy);
      ctx.lineTo(ox + drawW, gy);
    }
    ctx.stroke();

    // Horizontal symmetry axis cue
    if (mirrorX) {
      const midX = Math.round(ox + drawW * 0.5) + 0.5;
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
      ctx.beginPath();
      ctx.moveTo(midX, oy);
      ctx.lineTo(midX, oy + drawH);
      ctx.stroke();
      ctx.restore();
    }

    // Hover cell highlight (and mirror twin preview)
    if (hoverCell && hoverCell.u >= 0 && hoverCell.u < cols && hoverCell.v >= 0 && hoverCell.v < rows) {
      const drawHighlight = (hu: number, hv: number, alpha: number) => {
        ctx.strokeStyle = `rgba(251, 191, 36, ${alpha})`;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(
          Math.floor(ox + hu * cell) + 0.5,
          Math.floor(oy + hv * cell) + 0.5,
          Math.max(2, Math.floor(cell) - 1),
          Math.max(2, Math.floor(cell) - 1)
        );
      };
      drawHighlight(hoverCell.u, hoverCell.v, 0.95);
      if (mirrorX) {
        const mu = cols - 1 - hoverCell.u;
        if (mu !== hoverCell.u) drawHighlight(mu, hoverCell.v, 0.45);
      }
    }
  }, [activeOrthoGrid, activeViewDims, mirrorX, hoverCell]);

  // Draw the Clean 2.5D Visor Canvas
  useEffect(() => {
    const canvas = perspCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    renderPropVoxel25DToCanvas(
      ctx,
      canvas.width,
      canvas.height,
      voxelModel,
      yawDeg,
      pitchDeg,
      rollDeg,
      scaleX,
      scaleY,
      scaleZ,
      perspectiveAmt,
      perspRenderOutSize,
      {
        pixelPerfect: pixelPerfectPreview,
        visualSmoothing: false,
        shadingMode: propShadingMode,
        lightYawDeg,
        lightPitchDeg,
        zoom: propViewportZoom,
        showFloorGrid: showViewportFloorGrid,
        showOutline: showReferenceOutline,
      }
    );
  }, [
    voxelModel,
    yawDeg,
    pitchDeg,
    rollDeg,
    scaleX,
    scaleY,
    scaleZ,
    perspectiveAmt,
    perspRenderOutSize,
    pixelPerfectPreview,
    propShadingMode,
    lightYawDeg,
    lightPitchDeg,
    propViewportZoom,
    showViewportFloorGrid,
    showReferenceOutline,
    expandedModal,
  ]);

  // Draw the View Cube Gizmo
  useEffect(() => {
    const vc = viewCubeCanvasRef.current;
    if (!vc) return;
    const ctx = vc.getContext('2d');
    if (!ctx) return;
    renderPropViewCubeToCanvas(
      ctx,
      vc.width,
      vc.height,
      yawDeg,
      pitchDeg,
      rollDeg,
      hoveredViewCubeHit?.id ?? null,
      isViewCubeDragging
    );
  }, [yawDeg, pitchDeg, rollDeg, hoveredViewCubeHit, isViewCubeDragging, expandedModal]);

  const pointerToEditorCell = (e: React.PointerEvent<HTMLCanvasElement>): { u: number; v: number } | null => {
    const canvas = editorCanvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / Math.max(1, rect.width)) * canvas.width;
    const py = ((e.clientY - rect.top) / Math.max(1, rect.height)) * canvas.height;
    const cols = Math.max(1, activeViewDims.uMax);
    const rows = Math.max(1, activeViewDims.vMax);
    const cell = Math.min(canvas.width / cols, canvas.height / rows);
    const ox = (canvas.width - cols * cell) * 0.5;
    const oy = (canvas.height - rows * cell) * 0.5;
    const u = Math.floor((px - ox) / cell);
    const v = Math.floor((py - oy) / cell);
    if (u < 0 || u >= cols || v < 0 || v >= rows) return null;
    return { u, v };
  };

  const handleCellAction = (u: number, v: number, forceErase: boolean, forceEyedropper: boolean) => {
    const effectiveTool: PropEditTool = forceEyedropper
      ? 'eyedropper'
      : forceErase
      ? 'erase'
      : activeTool;

    if (effectiveTool === 'eyedropper') {
      const sampled = activeRawOrthoGrid[v]?.[u];
      if (sampled) {
        setActiveColor(sampled);
        setActiveTool('paint');
      }
      return;
    }

    onChangeVoxelModel((prev) => {
      let updated = applyPropOrthoEdit(prev, activeViewId, u, v, effectiveTool, activeColor, sliceDepth, {
        volumetric: volumetricBrush,
        thickness: volumeThickness,
      });

      if (mirrorX) {
        const { uMax } = getPropOrthoViewDims(updated, activeViewId);
        const mirrorU = uMax - 1 - u;
        if (mirrorU !== u) {
          updated = applyPropOrthoEdit(
            updated,
            activeViewId,
            mirrorU,
            v,
            effectiveTool,
            activeColor,
            sliceDepth,
            {
              volumetric: volumetricBrush,
              thickness: volumeThickness,
            }
          );
        }
      }

      if (effectiveTool !== 'erase' && (propSmartMode === 'smart' || propSmartMode === 'infinite')) {
        const { sx, sy } = getPropVoxelDims(updated);
        const cap = propSmartMode === 'infinite' ? 96 : 64;
        const { uMax, vMax } = getPropOrthoViewDims(updated, activeViewId);
        const nearU = u <= 0 || u >= uMax - 1;
        const nearV = v <= 0 || v >= vMax - 1;
        if ((nearU || nearV) && (sx < cap || sy < cap)) {
          updated = resizePropVoxelWorkspace(updated, nearU ? sx + 4 : sx, nearV ? sy + 4 : sy, cap);
        }
      }

      return updated;
    });
  };

  const clientToViewCubeCoords = (canvasEl: HTMLCanvasElement, clientX: number, clientY: number) => {
    const rect = canvasEl.getBoundingClientRect();
    const cw = canvasEl.width || 72;
    const ch = canvasEl.height || 72;
    return {
      cx: ((clientX - rect.left) / Math.max(1, rect.width)) * cw,
      cy: ((clientY - rect.top) / Math.max(1, rect.height)) * ch,
    };
  };

  const activeExportGrid = useMemo(
    () => (exportOutputMode === 'multi_sheet' ? composePropMultiViewSheetGrid(multiViewBundle) : perspGrid),
    [exportOutputMode, multiViewBundle, perspGrid]
  );

  const activeViewLabel = PROP_ORTHO_VIEWS.find((v) => v.id === activeViewId)?.short || 'Frente';

  return (
    <div className="flex flex-col gap-2">
      {/* 1. Source, Name & Chickxel-style 2D -> 3D Volume Controls */}
      <div
        className="p-2 rounded-lg border flex flex-col gap-1.5"
        style={{
          backgroundColor: 'var(--studio-bg-card)',
          borderColor: 'var(--studio-border)',
        }}
      >
        <div className="flex items-center gap-1">
          <select
            value={propPreset}
            onChange={(e) =>
              onLoadPreset(
                e.target.value as StagePropPresetId | 'canvas_sprite',
                volumeProfile,
                volumeThickness
              )
            }
            className="flex-1 min-w-0 h-7 rounded border px-1.5 text-[10px] font-semibold"
            style={{
              backgroundColor: 'var(--studio-bg-elevated)',
              borderColor: 'var(--studio-border)',
              color: 'var(--studio-text)',
            }}
          >
            {STAGE_PROP_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                Base: {p.label}
              </option>
            ))}
            <option value="canvas_sprite">Desde Lienzo 2D</option>
          </select>

          <button
            type="button"
            onClick={() => onLoadPreset('canvas_sprite', volumeProfile, volumeThickness)}
            className="h-7 px-2 rounded border text-[10px] font-semibold flex items-center gap-1 shrink-0 cursor-pointer hover:bg-white/5 whitespace-nowrap"
            style={{
              backgroundColor: 'var(--studio-bg-elevated)',
              borderColor: 'var(--studio-border-strong)',
              color: 'var(--studio-accent)',
            }}
            title="Capturar el dibujo 2D del lienzo actual e interpretarlo como volumen 2.5D"
          >
            <Sparkles className="w-3 h-3" />
            <span>Desde Lienzo</span>
          </button>

          <button
            type="button"
            onClick={() => onLoadPreset(propPreset, volumeProfile, volumeThickness)}
            title="Restablecer objeto"
            className="h-7 w-7 rounded border flex items-center justify-center shrink-0 cursor-pointer hover:bg-white/5"
            style={{
              backgroundColor: 'var(--studio-bg-elevated)',
              borderColor: 'var(--studio-border)',
            }}
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>

        <div className="grid grid-cols-12 gap-1.5 items-center">
          <input
            type="text"
            value={voxelModel.name}
            onChange={(e) => onChangeVoxelModel((prev) => ({ ...prev, name: e.target.value }))}
            placeholder="Nombre del prop..."
            className="col-span-6 h-6 rounded border px-2 text-[10px] font-semibold focus:outline-none"
            style={{
              backgroundColor: 'var(--studio-bg-elevated)',
              borderColor: 'var(--studio-border)',
              color: 'var(--studio-text)',
            }}
          />

          <select
            value={volumeProfile}
            onChange={(e) => {
              const nextProf = e.target.value as PropVolumeProfileId;
              onChangeVoxelModel((prev) =>
                recomputePropVolumeFromView(prev, activeViewId, nextProf, volumeThickness)
              );
            }}
            title="Perfil de interpretación volumétrica desde la vista activa"
            className="col-span-6 h-6 rounded border px-1.5 text-[9.5px] font-semibold"
            style={{
              backgroundColor: 'var(--studio-bg-elevated)',
              borderColor: 'var(--studio-border)',
              color: 'var(--studio-text)',
            }}
          >
            {VOLUME_PROFILES.map((vp) => (
              <option key={vp.id} value={vp.id}>
                Volumen: {vp.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-between gap-2 text-[9px] font-mono tabular-nums">
          <label className="flex items-center gap-1.5 flex-1">
            <span className="opacity-75 shrink-0">Grosor 3D</span>
            <input
              type="range"
              min={2}
              max={Math.min(20, activeViewDims.kMax)}
              value={Math.min(volumeThickness, activeViewDims.kMax)}
              onChange={(e) => {
                const nextT = Number(e.target.value);
                onChangeVoxelModel((prev) =>
                  recomputePropVolumeFromView(prev, activeViewId, volumeProfile, nextT)
                );
              }}
              className="flex-1 accent-amber-400"
            />
            <span className="w-7 text-right font-bold">{volumeThickness}</span>
          </label>

          <button
            type="button"
            onClick={() => {
              onChangeVoxelModel((prev) => centerPropVoxelContent(prev));
              onNotify?.('Contenido centrado en el espacio Prop Builder.');
            }}
            className="px-2 py-0.5 rounded border text-[9px] font-semibold cursor-pointer hover:bg-white/5 shrink-0"
            style={{
              backgroundColor: 'var(--studio-bg-elevated)',
              borderColor: 'var(--studio-border)',
            }}
          >
            Centrar
          </button>
        </div>
      </div>

      {/* Adaptive Internal Workspace Bar */}
      <SmartCanvasBar
        compact
        title="Área Prop Builder"
        mode={propSmartMode}
        onChangeMode={setPropSmartMode}
        width={propDims.sx}
        height={propDims.sy}
        onChangeDimensions={(nw, nh) => {
          const cap = propSmartMode === 'infinite' ? 96 : 64;
          const next = resizePropVoxelWorkspace(voxelModel, nw, nh, cap);
          onChangeVoxelModel(next);
          onNotify?.(`Área interna ajustada a ${next.sizeX}×${next.sizeY}`);
        }}
        onFitToContent={() => {
          const next = fitPropVoxelWorkspaceToContent(voxelModel);
          onChangeVoxelModel(next);
          onNotify?.(`Área ajustada al objeto (${next.sizeX ?? next.size}×${next.sizeY ?? next.size})`);
        }}
        metrics={propMetrics}
        showExtensionOverlay={propShowBounds}
        onToggleExtensionOverlay={() => setPropShowBounds((v) => !v)}
        minDim={8}
        maxDim={propSmartMode === 'infinite' ? 96 : 64}
        unitLabel="vox"
      />

      {/* 2. Main Chickxel 2-Zone Workspace (1 column in sidebar, 2 side-by-side columns when expanded) */}
      <div className={expandedModal ? 'grid grid-cols-1 lg:grid-cols-2 gap-2.5 items-start' : 'flex flex-col gap-2'}>
        {/* ZONE 1: SINGLE PRIMARY EDITABLE 2D VIEW */}
        <div
          className="p-2 rounded-lg border flex flex-col gap-1.5"
          style={{
            backgroundColor: 'var(--studio-bg-card)',
            borderColor: 'var(--studio-border)',
          }}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-bold" style={{ color: 'var(--studio-text)' }}>
              Editor 2D · Vista {activeViewLabel}
            </span>
            <span className="text-[9px] font-mono tabular-nums opacity-70">
              {activeViewDims.uMax}×{activeViewDims.vMax} · Sincronizado
            </span>
          </div>

          {/* Radio-style 6 View Switcher (Single Editable View) */}
          <div
            role="radiogroup"
            aria-label="Vista editable principal"
            className="grid grid-cols-3 gap-1"
          >
            {PROP_ORTHO_VIEWS.map((v) => {
              const selected = activeViewId === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setActiveViewId(v.id)}
                  className="py-1 px-1.5 rounded border text-[9px] font-semibold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: selected ? 'var(--studio-accent)' : 'var(--studio-bg-elevated)',
                    borderColor: selected ? 'var(--studio-accent)' : 'var(--studio-border)',
                    color: selected ? 'var(--studio-accent-text)' : 'var(--studio-text-muted)',
                  }}
                >
                  <span
                    className="w-2 h-2 rounded-full border shrink-0"
                    style={{
                      borderColor: selected ? 'var(--studio-accent-text)' : 'currentColor',
                      backgroundColor: selected ? 'var(--studio-accent-text)' : 'transparent',
                    }}
                  />
                  <span>{v.short}</span>
                </button>
              );
            })}
          </div>

          {/* Drawing Tools & Mode */}
          <div className="flex items-center justify-between gap-1 flex-wrap">
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'paint', label: 'Pintar', Icon: Paintbrush },
                  { id: 'extrude', label: 'Relieve', Icon: Plus },
                  { id: 'erase', label: 'Borrar', Icon: Eraser },
                  { id: 'eyedropper', label: 'Gotero', Icon: Pipette },
                ] as const
              ).map((t) => {
                const active = activeTool === t.id;
                const Icon = t.Icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTool(t.id)}
                    className="px-1.5 py-1 rounded border text-[9px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor: active
                        ? 'color-mix(in srgb, var(--studio-accent) 22%, var(--studio-bg-elevated))'
                        : 'var(--studio-bg-elevated)',
                      borderColor: active ? 'var(--studio-accent)' : 'var(--studio-border)',
                      color: active ? 'var(--studio-text)' : 'var(--studio-text-muted)',
                    }}
                  >
                    <Icon className="w-2.5 h-2.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setMirrorX((m) => !m)}
              title="Simetría horizontal en la vista actual"
              className="px-1.5 py-1 rounded border text-[9px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: mirrorX
                  ? 'color-mix(in srgb, #38bdf8 20%, var(--studio-bg-elevated))'
                  : 'var(--studio-bg-elevated)',
                borderColor: mirrorX ? '#38bdf8' : 'var(--studio-border)',
                color: mirrorX ? '#bae6fd' : 'var(--studio-text-muted)',
              }}
            >
              <FlipHorizontal className="w-2.5 h-2.5" />
              <span>Simetría</span>
            </button>
          </div>

          {/* Volumetric 2D vs Depth Slice toggle */}
          <div className="flex items-center justify-between gap-2 text-[9px]">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setVolumetricBrush(true)}
                className="px-1.5 py-0.5 rounded border font-semibold cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: volumetricBrush ? 'var(--studio-bg-elevated)' : 'transparent',
                  borderColor: volumetricBrush ? 'var(--studio-accent)' : 'var(--studio-border)',
                  color: volumetricBrush ? 'var(--studio-text)' : 'var(--studio-text-muted)',
                }}
              >
                Trazo Volumen 2D
              </button>
              <button
                type="button"
                onClick={() => setVolumetricBrush(false)}
                className="px-1.5 py-0.5 rounded border font-semibold cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: !volumetricBrush ? 'var(--studio-bg-elevated)' : 'transparent',
                  borderColor: !volumetricBrush ? 'var(--studio-accent)' : 'var(--studio-border)',
                  color: !volumetricBrush ? 'var(--studio-text)' : 'var(--studio-text-muted)',
                }}
              >
                Capa Z
              </button>
            </div>

            {!volumetricBrush && (
              <label className="flex items-center gap-1 font-mono tabular-nums">
                <span className="opacity-70">Z:</span>
                <input
                  type="range"
                  min={0}
                  max={Math.max(1, activeViewDims.kMax - 1)}
                  value={Math.min(sliceDepth, Math.max(0, activeViewDims.kMax - 1))}
                  onChange={(e) => setSliceDepth(Number(e.target.value))}
                  className="w-14 accent-amber-400"
                />
                <span className="w-4 text-right">{sliceDepth}</span>
              </label>
            )}
          </div>

          {/* Palette Swatches */}
          <div className="flex items-center gap-1 flex-wrap">
            {modelPalette.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => {
                  setActiveColor(hex);
                  if (activeTool === 'erase' || activeTool === 'eyedropper') setActiveTool('paint');
                }}
                className="w-4 h-4 rounded-xs border cursor-pointer"
                style={{
                  backgroundColor: hex,
                  borderColor: activeColor.toLowerCase() === hex.toLowerCase() ? '#ffffff' : 'rgba(255,255,255,0.2)',
                }}
                title={hex}
              />
            ))}
            <input
              type="color"
              value={/^#[0-9a-f]{6}$/i.test(activeColor) ? activeColor.toLowerCase() : '#d97706'}
              onChange={(e) => {
                setActiveColor(e.target.value);
                if (activeTool === 'erase' || activeTool === 'eyedropper') setActiveTool('paint');
              }}
              title="Color personalizado"
              className="w-5 h-4 rounded border border-slate-700 bg-transparent cursor-pointer"
            />
          </div>

          {/* Interactive Spacious 2D Canvas */}
          <div className="relative mx-auto w-full flex justify-center">
            <div className="relative inline-block">
              <canvas
                ref={editorCanvasRef}
                width={expandedModal ? 320 : 252}
                height={expandedModal ? 320 : 252}
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  e.preventDefault();
                  const cell = pointerToEditorCell(e);
                  if (!cell) return;
                  const rightBtn = e.button === 2;
                  const altSample = e.altKey;
                  paintStateRef.current = {
                    active: true,
                    eraseOverride: rightBtn,
                    lastKey: `${cell.u},${cell.v}`,
                  };
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch {
                    // ignore
                  }
                  handleCellAction(cell.u, cell.v, rightBtn, altSample);
                }}
                onPointerMove={(e) => {
                  const cell = pointerToEditorCell(e);
                  setHoverCell(cell);
                  if (!paintStateRef.current.active || !cell) return;
                  if (activeTool === 'extrude' || activeTool === 'eyedropper') return;
                  const key = `${cell.u},${cell.v}`;
                  if (key === paintStateRef.current.lastKey) return;
                  paintStateRef.current.lastKey = key;
                  handleCellAction(cell.u, cell.v, paintStateRef.current.eraseOverride, false);
                }}
                onPointerUp={(e) => {
                  paintStateRef.current.active = false;
                  paintStateRef.current.lastKey = '';
                  try {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  } catch {
                    // ignore
                  }
                }}
                onPointerCancel={(e) => {
                  paintStateRef.current.active = false;
                  paintStateRef.current.lastKey = '';
                  try {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  } catch {
                    // ignore
                  }
                }}
                onPointerLeave={() => {
                  setHoverCell(null);
                  paintStateRef.current.active = false;
                }}
                className="rounded border border-slate-800 bg-[#090d16] block cursor-crosshair touch-none select-none"
                style={{
                  width: expandedModal ? 320 : 252,
                  height: expandedModal ? 320 : 252,
                  imageRendering: 'pixelated',
                }}
                title="Clic izquierdo para dibujar/editar · Clic derecho para borrar · Alt+Clic para capturar color"
              />
              <SmartCanvasExtensionOverlay metrics={propMetrics} visible={propShowBounds} mode={propSmartMode} />
            </div>
          </div>
        </div>

        {/* ZONE 2: CLEAN 2.5D VISOR + VIEW CUBE (CAMERA ONLY) */}
        <div
          className="p-2 rounded-lg border flex flex-col gap-1.5"
          style={{
            backgroundColor: 'var(--studio-bg-card)',
            borderColor: freeOrbitActive ? 'var(--studio-accent)' : 'var(--studio-border)',
          }}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-bold flex items-center gap-1" style={{ color: 'var(--studio-text)' }}>
              <Move3d className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--studio-accent)' }} />
              <span>Visor 2.5D Limpio</span>
            </span>
            <div className="flex items-center gap-1.5">
              <span className="text-[8.5px] font-mono tabular-nums opacity-70">
                Y:{yawDeg}° P:{pitchDeg}°
              </span>
              <button
                type="button"
                onClick={() => {
                  onChangeCamera({
                    preset: 'three_quarter_right',
                    yawDeg: -35,
                    pitchDeg: 22,
                    rollDeg: 0,
                  });
                  setPropViewportZoom(1.0);
                }}
                title="Restablecer cámara 3/4"
                className="p-0.5 rounded border border-slate-700/80 text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                <RotateCcw className="w-2.5 h-2.5" />
              </button>
            </div>
          </div>

          {/* Interactive 2.5D Viewport + View Cube Gizmo */}
          <div
            onPointerDown={(e) => {
              if (!freeOrbitActive) return;
              e.preventDefault();
              orbitDragRef.current = {
                active: true,
                startX: e.clientX,
                startY: e.clientY,
                startYaw: yawDeg,
                startPitch: pitchDeg,
              };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (!orbitDragRef.current.active) return;
              const dx = e.clientX - orbitDragRef.current.startX;
              const dy = e.clientY - orbitDragRef.current.startY;
              onChangeCamera({
                preset: 'free',
                yawDeg: Math.round(orbitDragRef.current.startYaw + dx * 0.9),
                pitchDeg: Math.max(-90, Math.min(90, Math.round(orbitDragRef.current.startPitch + dy * 0.8))),
              });
            }}
            onPointerUp={(e) => {
              if (!orbitDragRef.current.active) return;
              orbitDragRef.current.active = false;
              try {
                e.currentTarget.releasePointerCapture(e.pointerId);
              } catch {
                // ignore
              }
            }}
            onPointerCancel={(e) => {
              if (!orbitDragRef.current.active) return;
              orbitDragRef.current.active = false;
              try {
                e.currentTarget.releasePointerCapture(e.pointerId);
              } catch {
                // ignore
              }
            }}
            className={`relative w-full ${
              expandedModal ? 'h-[280px]' : 'h-[210px]'
            } flex items-center justify-center rounded border border-slate-800 bg-[#080c15] select-none overflow-hidden touch-none ${
              freeOrbitActive ? 'cursor-grab active:cursor-grabbing' : ''
            }`}
            title={
              freeOrbitActive
                ? 'Arrastra para orbitar únicamente la cámara alrededor del objeto'
                : 'Usa el View Cube o los ángulos rápidos para inspeccionar'
            }
          >
            <canvas
              ref={perspCanvasRef}
              width={320}
              height={240}
              className="w-full h-full object-contain pointer-events-none"
              style={{ imageRendering: pixelPerfectPreview ? 'pixelated' : 'auto' }}
            />

            {/* View Cube (Camera Only — Blender / Rhino / Maya style) */}
            <div
              className="absolute top-1.5 right-1.5 z-20 flex flex-col items-end gap-0.5"
              onPointerDown={(e) => e.stopPropagation()}
            >
              <canvas
                ref={viewCubeCanvasRef}
                width={72}
                height={72}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  const canvasEl = e.currentTarget;
                  const { cx, cy } = clientToViewCubeCoords(canvasEl, e.clientX, e.clientY);
                  const geom = computePropViewCubeGeometry(canvasEl.width, yawDeg, pitchDeg, rollDeg);
                  const hit = hitTestPropViewCube(cx, cy, geom);
                  viewCubeDragRef.current = {
                    active: true,
                    moved: false,
                    startX: e.clientX,
                    startY: e.clientY,
                    startYaw: yawDeg,
                    startPitch: pitchDeg,
                    hitOnDown: hit,
                  };
                  canvasEl.setPointerCapture(e.pointerId);
                }}
                onPointerMove={(e) => {
                  e.stopPropagation();
                  const drag = viewCubeDragRef.current;
                  const canvasEl = e.currentTarget;
                  if (drag.active) {
                    const dx = e.clientX - drag.startX;
                    const dy = e.clientY - drag.startY;
                    if (!drag.moved && Math.hypot(dx, dy) > 3.5) {
                      drag.moved = true;
                      setIsViewCubeDragging(true);
                    }
                    if (drag.moved) {
                      onChangeCamera({
                        preset: 'free',
                        yawDeg: Math.round(drag.startYaw + dx * 1.15),
                        pitchDeg: Math.max(-90, Math.min(90, Math.round(drag.startPitch + dy * 1.0))),
                      });
                    }
                    return;
                  }
                  const { cx, cy } = clientToViewCubeCoords(canvasEl, e.clientX, e.clientY);
                  const geom = computePropViewCubeGeometry(canvasEl.width, yawDeg, pitchDeg, rollDeg);
                  const hit = hitTestPropViewCube(cx, cy, geom);
                  if (hit?.id !== hoveredViewCubeHit?.id) {
                    setHoveredViewCubeHit(hit);
                  }
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  const drag = viewCubeDragRef.current;
                  if (!drag.active) return;
                  const wasMoved = drag.moved;
                  const hit = drag.hitOnDown;
                  drag.active = false;
                  drag.moved = false;
                  drag.hitOnDown = null;
                  setIsViewCubeDragging(false);
                  try {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  } catch {
                    // ignore
                  }
                  if (!wasMoved && hit) {
                    applyCameraTarget(hit.id);
                  }
                }}
                onPointerCancel={(e) => {
                  e.stopPropagation();
                  viewCubeDragRef.current.active = false;
                  viewCubeDragRef.current.moved = false;
                  viewCubeDragRef.current.hitOnDown = null;
                  setIsViewCubeDragging(false);
                  try {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  } catch {
                    // ignore
                  }
                }}
                onPointerLeave={() => {
                  if (!viewCubeDragRef.current.active && hoveredViewCubeHit) {
                    setHoveredViewCubeHit(null);
                  }
                }}
                className={`w-[68px] h-[68px] touch-none select-none ${
                  isViewCubeDragging
                    ? 'cursor-grabbing'
                    : hoveredViewCubeHit
                    ? 'cursor-pointer'
                    : 'cursor-grab'
                }`}
                title="Clic en cara o esquina 3/4 para enfocar cámara · Arrastra para orbitar"
              />
              {hoveredViewCubeHit && !isViewCubeDragging && (
                <span className="px-1.5 py-0.5 rounded bg-slate-950/90 border border-sky-400/50 text-[8px] font-semibold text-sky-200 whitespace-nowrap pointer-events-none">
                  {hoveredViewCubeHit.label}
                </span>
              )}
            </div>
          </div>

          {/* Visor Bottom Bar: Resolution, Floor Grid, Outline, Zoom */}
          <div className="flex items-center justify-between gap-1 text-[8.5px] font-mono tabular-nums text-slate-400">
            <span>
              {perspRenderOutSize}×{perspRenderOutSize}px · {Math.round(propViewportZoom * 100)}%
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setShowReferenceOutline((v) => !v)}
                className="px-1.5 py-0.5 rounded border text-[8px] cursor-pointer"
                style={{
                  backgroundColor: showReferenceOutline ? 'rgba(245,158,11,0.16)' : 'transparent',
                  borderColor: showReferenceOutline ? 'rgba(245,158,11,0.45)' : 'rgba(148,163,184,0.25)',
                  color: showReferenceOutline ? '#fde68a' : '#94a3b8',
                }}
              >
                Contorno
              </button>
              <button
                type="button"
                onClick={() => setShowViewportFloorGrid((v) => !v)}
                className="px-1.5 py-0.5 rounded border text-[8px] cursor-pointer"
                style={{
                  backgroundColor: showViewportFloorGrid ? 'rgba(56,189,248,0.16)' : 'transparent',
                  borderColor: showViewportFloorGrid ? 'rgba(56,189,248,0.45)' : 'rgba(148,163,184,0.25)',
                  color: showViewportFloorGrid ? '#bae6fd' : '#94a3b8',
                }}
              >
                Rejilla
              </button>
              <button
                type="button"
                onClick={() => setPropViewportZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
                className="w-4 h-4 rounded border border-slate-700/80 text-slate-300 hover:bg-slate-800 cursor-pointer flex items-center justify-center"
              >
                -
              </button>
              <button
                type="button"
                onClick={() => setPropViewportZoom((z) => Math.min(1.7, Number((z + 0.15).toFixed(2))))}
                className="w-4 h-4 rounded border border-slate-700/80 text-slate-300 hover:bg-slate-800 cursor-pointer flex items-center justify-center"
              >
                +
              </button>
            </div>
          </div>

          {/* Quick Camera Views + Free Orbit */}
          <div className="flex items-center justify-between gap-1 pt-0.5">
            <span className="text-[9px] font-bold opacity-75">Cámara (solo vista)</span>
            <button
              type="button"
              onClick={() => applyCameraTarget('free')}
              className="px-2 py-0.5 rounded border text-[9px] font-semibold cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: freeOrbitActive ? 'var(--studio-accent)' : 'var(--studio-bg-elevated)',
                borderColor: freeOrbitActive ? 'var(--studio-accent)' : 'var(--studio-border)',
                color: freeOrbitActive ? 'var(--studio-accent-text)' : 'var(--studio-text-muted)',
              }}
            >
              Modo Libre
            </button>
          </div>

          <div className="grid grid-cols-5 gap-1">
            {PROP_CAMERA_PRESETS.map((cam) => {
              const active = cameraPreset === cam.id;
              return (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => applyCameraTarget(cam.id)}
                  className="py-1 px-1 rounded border text-[8.5px] font-semibold whitespace-nowrap truncate cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--studio-accent)' : 'var(--studio-bg-elevated)',
                    borderColor: active ? 'var(--studio-accent)' : 'var(--studio-border)',
                    color: active ? 'var(--studio-accent-text)' : 'var(--studio-text-muted)',
                  }}
                  title={`Vista de cámara: ${cam.label}`}
                >
                  {cam.label}
                </button>
              );
            })}
          </div>

          {/* Pixel Perfect Preview + Shading + Subtle Proportions */}
          <div
            className="pt-1.5 border-t flex flex-col gap-1.5"
            style={{ borderColor: 'var(--studio-border)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <label
                className="flex items-center gap-1.5 px-2 py-1 rounded border cursor-pointer select-none text-[9.5px]"
                style={{
                  backgroundColor: pixelPerfectPreview
                    ? 'color-mix(in srgb, var(--studio-accent) 14%, var(--studio-bg-elevated))'
                    : 'var(--studio-bg-elevated)',
                  borderColor: pixelPerfectPreview ? 'var(--studio-accent)' : 'var(--studio-border)',
                }}
              >
                <input
                  type="checkbox"
                  checked={pixelPerfectPreview}
                  onChange={(e) => onChangePixelPerfectPreview(e.target.checked)}
                  className="accent-amber-400 cursor-pointer"
                />
                <span className="font-semibold whitespace-nowrap">Pixel Perfect Preview</span>
              </label>

              <div className="flex items-center gap-2 text-[8.5px] font-mono tabular-nums">
                <label className="flex items-center gap-1">
                  <span className="opacity-70">Persp.</span>
                  <input
                    type="range"
                    min={0}
                    max={0.45}
                    step={0.02}
                    value={perspectiveAmt}
                    onChange={(e) => onChangeProportions({ perspectiveAmt: Number(e.target.value) })}
                    className="w-12 accent-amber-400"
                  />
                </label>
                <label className="flex items-center gap-1">
                  <span className="opacity-70">Prof.</span>
                  <input
                    type="range"
                    min={0.5}
                    max={1.6}
                    step={0.05}
                    value={scaleZ}
                    onChange={(e) => onChangeProportions({ scaleZ: Number(e.target.value) })}
                    className="w-12 accent-amber-400"
                  />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: 'unlit', label: 'Sin sombreado' },
                  { id: 'flat', label: 'Sombreado simple' },
                  { id: 'directional', label: 'Direccional' },
                ] as const
              ).map((sm) => {
                const active = propShadingMode === sm.id;
                return (
                  <button
                    key={sm.id}
                    type="button"
                    onClick={() => onChangePropShadingMode(sm.id)}
                    className="py-1 px-1 rounded border text-[9px] font-semibold whitespace-nowrap cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--studio-accent)' : 'var(--studio-bg-elevated)',
                      borderColor: active ? 'var(--studio-accent)' : 'var(--studio-border)',
                      color: active ? 'var(--studio-accent-text)' : 'var(--studio-text-muted)',
                    }}
                  >
                    {sm.label}
                  </button>
                );
              })}
            </div>

            {propShadingMode === 'directional' && (
              <div className="grid grid-cols-2 gap-2 text-[9px] font-mono tabular-nums">
                <label className="flex items-center justify-between gap-1">
                  <span className="opacity-70">Ángulo Luz</span>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    step={5}
                    value={lightYawDeg}
                    onChange={(e) => onChangeLight({ lightYawDeg: Number(e.target.value) })}
                    className="w-16 accent-amber-400"
                  />
                </label>
                <label className="flex items-center justify-between gap-1">
                  <span className="opacity-70">Altura Luz</span>
                  <input
                    type="range"
                    min={-45}
                    max={85}
                    step={5}
                    value={lightPitchDeg}
                    onChange={(e) => onChangeLight({ lightPitchDeg: Number(e.target.value) })}
                    className="w-16 accent-amber-400"
                  />
                </label>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 3. Output & Stage Builder / Library Integration */}
      <div
        className="p-2 rounded-lg border flex flex-col gap-1.5"
        style={{
          backgroundColor: 'var(--studio-bg-card)',
          borderColor: 'var(--studio-border)',
        }}
      >
        <div className="flex items-center justify-between gap-1">
          <span className="text-[9.5px] font-bold">Exportar como Referencia / Asset</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setExportOutputMode('current_view')}
              className="px-1.5 py-0.5 rounded border text-[8.5px] font-semibold cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor:
                  exportOutputMode === 'current_view' ? 'var(--studio-bg-elevated)' : 'transparent',
                borderColor:
                  exportOutputMode === 'current_view' ? 'var(--studio-accent)' : 'var(--studio-border)',
                color:
                  exportOutputMode === 'current_view' ? 'var(--studio-text)' : 'var(--studio-text-muted)',
              }}
            >
              Ángulo 2.5D
            </button>
            <button
              type="button"
              onClick={() => setExportOutputMode('multi_sheet')}
              className="px-1.5 py-0.5 rounded border text-[8.5px] font-semibold cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor:
                  exportOutputMode === 'multi_sheet' ? 'var(--studio-bg-elevated)' : 'transparent',
                borderColor:
                  exportOutputMode === 'multi_sheet' ? 'var(--studio-accent)' : 'var(--studio-border)',
                color:
                  exportOutputMode === 'multi_sheet' ? 'var(--studio-text)' : 'var(--studio-text-muted)',
              }}
              title="Combina Frontal, Lateral y 3/4 en una hoja de referencia"
            >
              Hoja 3 Vistas
            </button>
          </div>
        </div>

        {/* Primary CTA: Save as Prop -> Biblioteca -> Props (Frontal, Lateral, 3/4) */}
        <button
          type="button"
          onClick={() => onSaveAsProp(multiViewBundle)}
          className="w-full py-1.5 px-3 rounded-lg font-bold text-[10.5px] flex items-center justify-center gap-1.5 cursor-pointer hover:brightness-110"
          style={{
            backgroundColor: 'var(--studio-accent)',
            color: 'var(--studio-accent-text)',
          }}
        >
          <Save className="w-3.5 h-3.5" />
          <span>Guardar como Prop (Frontal · Lateral · 3/4)</span>
        </button>

        {/* Stage Builder Direct Conversions */}
        <div className="grid grid-cols-2 gap-1">
          <button
            type="button"
            onClick={() => onSendToDecoration(perspGrid, voxelModel.name || 'Prop 2.5D')}
            className="py-1.5 px-2 rounded-lg border font-semibold text-[9.5px] flex items-center justify-center gap-1 cursor-pointer hover:bg-white/5 whitespace-nowrap"
            style={{
              backgroundColor: 'var(--studio-bg-elevated)',
              borderColor: 'var(--studio-border)',
              color: 'var(--studio-text)',
            }}
          >
            <Trees className="w-3 h-3 text-emerald-400 shrink-0" />
            <span>A Decoración</span>
          </button>

          <button
            type="button"
            onClick={() => onUseInModular(perspGrid, voxelModel.name || 'Prop 2.5D')}
            className="py-1.5 px-2 rounded-lg border font-semibold text-[9.5px] flex items-center justify-center gap-1 cursor-pointer hover:bg-white/5 whitespace-nowrap"
            style={{
              backgroundColor: 'var(--studio-bg-elevated)',
              borderColor: 'var(--studio-border)',
              color: 'var(--studio-text)',
            }}
          >
            <Grid className="w-3 h-3 text-sky-400 shrink-0" />
            <span>A Objeto Modular</span>
          </button>
        </div>

        {/* Canvas Layer Outputs */}
        <div className="grid grid-cols-2 gap-1">
          <button
            type="button"
            onClick={() =>
              onCommitPropToLayer(
                activeExportGrid,
                true,
                exportOutputMode === 'multi_sheet' ? 'Frontal+Lateral+3/4' : `${yawDeg}°`
              )
            }
            className="py-1.5 px-2 rounded-lg border font-semibold text-[9.5px] flex items-center justify-center gap-1 cursor-pointer hover:bg-white/5 whitespace-nowrap"
            style={{
              backgroundColor: 'color-mix(in srgb, #38bdf8 14%, var(--studio-bg-elevated))',
              borderColor: 'rgba(56, 189, 248, 0.5)',
              color: '#bae6fd',
            }}
          >
            <Eye className="w-3 h-3 shrink-0" />
            <span>Capa de Referencia</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onCommitPropToLayer(
                activeExportGrid,
                false,
                exportOutputMode === 'multi_sheet' ? 'Frontal+Lateral+3/4' : `${yawDeg}°`
              )
            }
            className="py-1.5 px-2 rounded-lg border font-semibold text-[9.5px] flex items-center justify-center gap-1 cursor-pointer hover:bg-white/5 whitespace-nowrap"
            style={{
              backgroundColor: 'var(--studio-bg-elevated)',
              borderColor: 'var(--studio-border-strong)',
              color: 'var(--studio-text)',
            }}
          >
            <Layers className="w-3 h-3 text-amber-400 shrink-0" />
            <span>Capa Editable</span>
          </button>
        </div>
      </div>
    </div>
  );
};
