import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Compass,
  Expand,
  FolderHeart,
  Grid,
  Layers,
  LayoutGrid,
  Minimize2,
  Mountain,
  Package,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Ruler,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  GuidesConfig,
  GuidesModalTab,
  Layer,
  ModularBlockKind,
  ModularPlacedBlock,
  PerspectiveGuideType,
  StageBuilderRole,
  StageBuilderSectionId,
  StageGeneratedViewSnapshot,
  StageLibraryCategory,
  StageLibraryItem,
  StageObjectPresetId,
  StageParallaxConfig,
  StagePropPresetId,
  StudioGeneratedLayerCommitPayload,
  TileCategoryId,
  TilesetCollection,
  TileToolConfig,
  ToolType,
} from '../types';
import { createVanishingPointsForType } from '../utils/guidesEngine';
import {
  buildStageObject25DModel,
  buildStageProp25DModel,
  createStageLibraryEntry,
  extractTightBoundingGrid,
  generateObjectMultiViews,
  generatePropMultiViews,
  loadStageLibrary,
  MODULAR_BLOCK_META,
  MODULAR_BUILDING_PRESETS,
  PARALLAX_DEPTH_PLANES,
  renderModularBlueprintToGrid,
  renderStage25DViewToGrid,
  saveStageLibrary,
  STAGE_DECORATION_PRESETS,
  STAGE_OBJECT_PRESETS,
  STAGE_PROP_PRESETS,
  stampGridOntoCanvas,
} from '../utils/stageBuilderEngine';
import { gridToPreviewDataUrl } from '../utils/styleHudEngine';
import { generateCategoryTilePixels, TILE_CATEGORIES } from '../utils/tilesetEngine';
import { StudioSlider } from './StudioSlider';
import { StudioTopLayerPortal } from './StudioTopLayer';
import { TilesetEditorPanel } from './TilesetEditorPanel';

interface StageBuilderPanelProps {
  canvasWidth: number;
  canvasHeight: number;
  layers: Layer[];
  compositeGrid: (string | null)[][];
  guidesConfig?: GuidesConfig;
  onChangeGuidesConfig?: (next: GuidesConfig) => void;
  onOpenGuidesModal?: (tab?: GuidesModalTab) => void;
  stageParallaxConfig?: StageParallaxConfig;
  onChangeStageParallaxConfig?: (next: StageParallaxConfig) => void;
  onUpdateLayerParallaxSpeed?: (layerIndex: number, speed: number) => void;
  tilesets?: TilesetCollection[];
  onChangeTilesets?: (next: TilesetCollection[]) => void;
  tileToolConfig?: TileToolConfig;
  onChangeTileToolConfig?: (next: TileToolConfig) => void;
  onCaptureTileFromCanvas?: (tileSize: number) => (string | null)[][] | null;
  onSelectTool?: (tool: ToolType) => void;
  onAddStageRoleLayer?: (role: StageBuilderRole) => void;
  onCommitStudioGeneratedLayers?: (payload: StudioGeneratedLayerCommitPayload) => void;
  onNotify?: (msg: string) => void;
}

const STAGE_TABS: {
  id: StageBuilderSectionId;
  label: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'perspectiva', label: 'Perspectiva', icon: Compass },
  { id: 'tilesets', label: 'Tilesets', icon: LayoutGrid },
  { id: 'objetos', label: 'Objetos 2.5D', icon: Box },
  { id: 'prop_builder', label: 'Prop Builder', icon: Package },
  { id: 'modular', label: 'Modular', icon: Grid },
  { id: 'parallax', label: 'Parallax', icon: Mountain },
  { id: 'decoracion', label: 'Decoración', icon: Sparkles },
  { id: 'guias', label: 'Guías', icon: Ruler },
  { id: 'biblioteca', label: 'Biblioteca', icon: FolderHeart },
];

const QUICK_TILE_TYPES: { id: TileCategoryId; label: string }[] = [
  { id: 'suelo', label: 'Suelo' },
  { id: 'pared', label: 'Pared' },
  { id: 'escalera', label: 'Escalera' },
  { id: 'cielo', label: 'Cielo' },
  { id: 'nubes', label: 'Nubes' },
  { id: 'agua', label: 'Agua' },
  { id: 'vegetacion', label: 'Vegetación' },
  { id: 'interior', label: 'Interior' },
  { id: 'exterior', label: 'Exterior' },
];

export const StageBuilderPanel: React.FC<StageBuilderPanelProps> = ({
  canvasWidth,
  canvasHeight,
  layers,
  compositeGrid,
  guidesConfig,
  onChangeGuidesConfig,
  onOpenGuidesModal,
  stageParallaxConfig,
  onChangeStageParallaxConfig,
  onUpdateLayerParallaxSpeed,
  tilesets,
  onChangeTilesets,
  tileToolConfig,
  onChangeTileToolConfig,
  onCaptureTileFromCanvas,
  onSelectTool,
  onAddStageRoleLayer,
  onCommitStudioGeneratedLayers,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<StageBuilderSectionId>('objetos');
  const [expandedModal, setExpandedModal] = useState(false);

  // 2.5D Object & Prop shared viewer controls
  const [objectPreset, setObjectPreset] = useState<StageObjectPresetId>('door');
  const [propPreset, setPropPreset] = useState<StagePropPresetId>('tree');
  const [capturedSpriteGrid, setCapturedSpriteGrid] = useState<(string | null)[][] | null>(null);
  const [yawDeg, setYawDeg] = useState(28);
  const [pitchDeg, setPitchDeg] = useState(14);
  const [rollDeg, setRollDeg] = useState(0);
  const [depthScale, setDepthScale] = useState(100);
  const [perspectiveAmt, setPerspectiveAmt] = useState(28);
  const [outputRes, setOutputRes] = useState<32 | 48 | 64>(48);
  const [stampAlign, setStampAlign] = useState<'center' | 'bottom_center'>('bottom_center');

  // Autotile 4-neighbor connection preview (N, E, S, W)
  const [autoNeighbors, setAutoNeighbors] = useState({ n: true, e: true, s: false, w: false });

  // Modular Composer state
  const [modCols] = useState(6);
  const [modRows] = useState(5);
  const [activeModBlock, setActiveModBlock] = useState<ModularBlockKind>('wall');
  const [modBlocks, setModBlocks] = useState<ModularPlacedBlock[]>(
    () => MODULAR_BUILDING_PRESETS[0].blocks
  );
  const [modName, setModName] = useState('Casa Arcade');

  // Persistent Stage Library
  const [libraryItems, setLibraryItems] = useState<StageLibraryItem[]>(() => loadStageLibrary());
  const [libraryFilter, setLibraryFilter] = useState<StageLibraryCategory | 'all'>('all');

  const dragViewerRef = useRef<{ startX: number; startY: number; baseYaw: number; basePitch: number } | null>(null);

  useEffect(() => {
    saveStageLibrary(libraryItems);
  }, [libraryItems]);

  const handleCaptureCanvasSprite = (targetTab: 'objetos' | 'prop_builder') => {
    const tight = extractTightBoundingGrid(compositeGrid, 48);
    if (!tight) {
      onNotify?.('El lienzo actual está vacío. Dibuja primero un objeto plano para proyectarlo.');
      return;
    }
    setCapturedSpriteGrid(tight);
    if (targetTab === 'objetos') setObjectPreset('canvas_sprite');
    onNotify?.('Dibujo capturado del lienzo y proyectado en volumen 2.5D.');
  };

  const active25DModel = useMemo(() => {
    if (activeTab === 'prop_builder') {
      return buildStageProp25DModel(propPreset, capturedSpriteGrid);
    }
    return buildStageObject25DModel(
      objectPreset,
      objectPreset === 'canvas_sprite' || objectPreset === 'door' || objectPreset === 'crate'
        ? capturedSpriteGrid
        : null
    );
  }, [activeTab, propPreset, objectPreset, capturedSpriteGrid]);

  const live25DGrid = useMemo(() => {
    return renderStage25DViewToGrid(
      active25DModel,
      yawDeg,
      pitchDeg,
      rollDeg,
      depthScale / 100,
      perspectiveAmt / 100,
      outputRes,
      outputRes
    );
  }, [active25DModel, yawDeg, pitchDeg, rollDeg, depthScale, perspectiveAmt, outputRes]);

  const live25DPreviewUrl = useMemo(
    () => gridToPreviewDataUrl(live25DGrid, 220),
    [live25DGrid]
  );

  const multiViews = useMemo<StageGeneratedViewSnapshot[]>(() => {
    if (activeTab === 'prop_builder') {
      return generatePropMultiViews(
        active25DModel,
        outputRes,
        pitchDeg,
        depthScale / 100,
        perspectiveAmt / 100
      );
    }
    return generateObjectMultiViews(
      active25DModel,
      outputRes,
      pitchDeg,
      depthScale / 100,
      perspectiveAmt / 100
    );
  }, [activeTab, active25DModel, outputRes, pitchDeg, depthScale, perspectiveAmt]);

  const commitGridToCanvas = (
    smallGrid: (string | null)[][],
    layerName: string,
    groupName: string,
    colorTag: string,
    stageRole: StageBuilderRole = 'objetos',
    parallaxSpeed: number = 0.85
  ) => {
    const placed = stampGridOntoCanvas(smallGrid, canvasWidth, canvasHeight, stampAlign);
    onCommitStudioGeneratedLayers?.({
      groupName,
      groupColor: colorTag,
      wrapInGroup: false,
      subLayers: [
        {
          name: layerName,
          grid: placed,
          colorTag,
          stageRole,
          parallaxSpeed,
        },
      ],
    });
    onNotify?.(`"${layerName}" insertado en capa editable.`);
  };

  const commitAllMultiViews = () => {
    const subLayers = multiViews.map((v, idx) => {
      // Spread horizontally across canvas width
      const canvasGrid = stampGridOntoCanvas(v.grid, canvasWidth, canvasHeight, 'center');
      const offsetShift = Math.round((idx - (multiViews.length - 1) / 2) * Math.min(28, outputRes * 0.7));
      const shifted = canvasGrid.map((row) => {
        const nextRow = new Array<string | null>(row.length).fill(null);
        for (let x = 0; x < row.length; x++) {
          const nx = x + offsetShift;
          if (nx >= 0 && nx < row.length && row[x]) nextRow[nx] = row[x];
        }
        return nextRow;
      });
      return {
        name: `${active25DModel.name} · ${v.label}`,
        grid: shifted,
        colorTag: idx === 0 ? '#10b981' : '#38bdf8',
        stageRole: 'objetos' as StageBuilderRole,
        parallaxSpeed: 0.85,
      };
    });

    onCommitStudioGeneratedLayers?.({
      groupName: `Vistas 2.5D · ${active25DModel.name}`,
      groupColor: '#14b8a6',
      wrapInGroup: true,
      subLayers,
    });
    onNotify?.(`${subLayers.length} vistas 2.5D enviadas a capas editables.`);
  };

  const saveGridToLibrary = (
    name: string,
    category: StageLibraryCategory,
    grid: (string | null)[][],
    tags?: string[]
  ) => {
    const entry = createStageLibraryEntry(name, category, grid, tags);
    setLibraryItems((prev) => [entry, ...prev]);
    onNotify?.(`"${name}" guardado en Biblioteca (${category}).`);
  };

  // Modular rendered grid
  const modularGrid = useMemo(
    () => renderModularBlueprintToGrid(modBlocks, modCols, modRows, 14),
    [modBlocks, modCols, modRows]
  );
  const modularPreviewUrl = useMemo(
    () => gridToPreviewDataUrl(modularGrid, 280),
    [modularGrid]
  );

  // Quick tile creator helper for the 9 tile categories
  const handleQuickAddTileType = (catId: TileCategoryId) => {
    if (!tilesets || !onChangeTilesets || !tileToolConfig || !onChangeTileToolConfig) {
      onNotify?.('No hay tileset activo cargado.');
      return;
    }
    const targetTileset =
      tilesets.find((t) => t.id === tileToolConfig.activeTilesetId) || tilesets[0];
    if (!targetTileset) return;
    const catMeta = TILE_CATEGORIES.find((c) => c.id === catId);
    const size = targetTileset.tileSize || tileToolConfig.tileSize || 16;
    const newId = `tile-${catId}-${Date.now()}`;
    const pixels = generateCategoryTilePixels(catId, size, Date.now() % 97);
    const newTile = {
      id: newId,
      name: `${catMeta?.label || catId} (${size}px)`,
      category: catId,
      groupId: targetTileset.groups[0]?.id || null,
      width: size,
      height: size,
      pixels,
      autotileSupported: true,
    };
    onChangeTilesets(
      tilesets.map((ts) =>
        ts.id === targetTileset.id ? { ...ts, tiles: [newTile, ...ts.tiles] } : ts
      )
    );
    onChangeTileToolConfig({ ...tileToolConfig, activeTileId: newId });
    onNotify?.(`Tile "${newTile.name}" creado en el tileset.`);
  };

  // Perspective type switcher
  const handleChangePerspectiveType = (type: PerspectiveGuideType) => {
    if (!guidesConfig || !onChangeGuidesConfig) return;
    const vps = createVanishingPointsForType(
      type,
      canvasWidth,
      canvasHeight,
      guidesConfig.perspective.horizonY
    );
    onChangeGuidesConfig({
      ...guidesConfig,
      perspective: {
        ...guidesConfig.perspective,
        enabled: true,
        type,
        vanishingPoints: vps,
      },
    });
  };

  // Interactive 2.5D Viewer block (shared between Objetos & Prop Builder)
  const render25DViewerSection = (isPropMode: boolean) => (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-slate-100">
          {isPropMode ? 'Prop Builder 2.5D' : 'Constructor de Objetos 2.5D'}
        </span>
        <button
          type="button"
          onClick={() => handleCaptureCanvasSprite(isPropMode ? 'prop_builder' : 'objetos')}
          className="inline-flex items-center gap-1 rounded bg-sky-600 hover:bg-sky-500 px-2 py-1 text-[10px] font-semibold text-white"
        >
          <Sparkles className="w-3 h-3" />
          Capturar Dibujo del Lienzo
        </button>
      </div>

      {/* Presets grid */}
      <div className="grid grid-cols-3 gap-1">
        {(isPropMode ? STAGE_PROP_PRESETS : STAGE_OBJECT_PRESETS).map((p) => {
          const active = isPropMode ? propPreset === p.id : objectPreset === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                if (isPropMode) {
                  setPropPreset(p.id as StagePropPresetId);
                  if (p.id !== 'door') setCapturedSpriteGrid(null);
                } else {
                  setObjectPreset(p.id as StageObjectPresetId);
                  if (p.id !== 'canvas_sprite') setCapturedSpriteGrid(null);
                }
              }}
              title={p.summary}
              className={`rounded border px-1.5 py-1 text-[10px] font-medium truncate transition-colors ${
                active
                  ? 'border-emerald-500/70 bg-emerald-500/15 text-emerald-200'
                  : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700'
              }`}
            >
              {p.label}
            </button>
          );
        })}
      </div>

      {/* Interactive Drag-to-Spin 2.5D Viewport */}
      <div
        onPointerDown={(e) => {
          (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
          dragViewerRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            baseYaw: yawDeg,
            basePitch: pitchDeg,
          };
        }}
        onPointerMove={(e) => {
          if (!dragViewerRef.current) return;
          const dx = e.clientX - dragViewerRef.current.startX;
          const dy = e.clientY - dragViewerRef.current.startY;
          setYawDeg(Math.max(-180, Math.min(180, Math.round(dragViewerRef.current.baseYaw + dx * 0.9))));
          setPitchDeg(Math.max(-45, Math.min(55, Math.round(dragViewerRef.current.basePitch + dy * 0.6))));
        }}
        onPointerUp={() => {
          dragViewerRef.current = null;
        }}
        className="relative rounded-lg border border-slate-700 bg-slate-950 p-2 flex flex-col items-center justify-center cursor-grab active:cursor-grabbing select-none"
      >
        <div className="w-full flex items-center justify-between text-[9px] text-slate-400 mb-1">
          <span>Visor 2.5D (arrastra para girar)</span>
          <span className="font-mono text-emerald-400">
            {yawDeg}° / {pitchDeg}°
          </span>
        </div>
        {live25DPreviewUrl && (
          <img
            src={live25DPreviewUrl}
            alt="Visor 2.5D"
            className="h-36 w-36 object-contain pointer-events-none"
            style={{ imageRendering: 'pixelated' }}
          />
        )}
        <div className="mt-1 flex items-center gap-1">
          {[
            { label: 'Frente', y: 0, p: 6 },
            { label: '3/4 Izq', y: -32, p: 14 },
            { label: '3/4 Der', y: 32, p: 14 },
            { label: 'Perfil', y: 86, p: 10 },
            { label: 'Atrás', y: 180, p: 10 },
          ].map((ang) => (
            <button
              key={ang.label}
              type="button"
              onClick={() => {
                setYawDeg(ang.y);
                setPitchDeg(ang.p);
                setRollDeg(0);
              }}
              className="rounded border border-slate-800 bg-slate-900 px-1.5 py-0.5 text-[9px] text-slate-300 hover:border-emerald-500/60"
            >
              {ang.label}
            </button>
          ))}
        </div>
      </div>

      {/* Rotation & Volume Sliders */}
      <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-2 space-y-1.5">
        <StudioSlider label="Girar (Yaw)" value={yawDeg} min={-180} max={180} unit="°" onChange={setYawDeg} />
        <StudioSlider label="Inclinar (Pitch)" value={pitchDeg} min={-45} max={55} unit="°" onChange={setPitchDeg} />
        <StudioSlider label="Rotar (Roll)" value={rollDeg} min={-35} max={35} unit="°" onChange={setRollDeg} />
        <StudioSlider label="Profundidad" value={depthScale} min={35} max={190} unit="%" onChange={setDepthScale} />
        <StudioSlider label="Perspectiva" value={perspectiveAmt} min={0} max={75} unit="%" onChange={setPerspectiveAmt} />
        <div className="flex items-center justify-between pt-1 text-[10px]">
          <span className="text-slate-400">Resolución salida</span>
          <div className="flex gap-1">
            {([32, 48, 64] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => setOutputRes(sz)}
                className={`rounded px-1.5 py-0.5 border font-mono ${
                  outputRes === sz
                    ? 'border-emerald-500 bg-emerald-500/20 text-emerald-200'
                    : 'border-slate-800 bg-slate-950 text-slate-400'
                }`}
              >
                {sz}px
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Action buttons for current 2.5D view */}
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() =>
            commitGridToCanvas(
              live25DGrid,
              `${active25DModel.name} (${yawDeg}°)`,
              active25DModel.name,
              isPropMode ? '#10b981' : '#14b8a6'
            )
          }
          className="flex items-center justify-center gap-1 rounded bg-emerald-600 hover:bg-emerald-500 px-2 py-1.5 text-[10px] font-semibold text-white"
        >
          <Layers className="w-3 h-3" />
          Insertar Vista Actual
        </button>
        <button
          type="button"
          onClick={() =>
            saveGridToLibrary(
              `${active25DModel.name} (${yawDeg}°)`,
              isPropMode ? 'props' : 'objetos',
              live25DGrid,
              ['2.5D', active25DModel.presetId]
            )
          }
          className="flex items-center justify-center gap-1 rounded border border-slate-700 bg-slate-900 hover:bg-slate-800 px-2 py-1.5 text-[10px] font-medium text-slate-200"
        >
          <Save className="w-3 h-3" />
          Guardar en Biblioteca
        </button>
      </div>

      {/* Automatic Multi-View Generation */}
      <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-2 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-semibold text-slate-200">
            Vistas Generadas Automáticamente ({multiViews.length})
          </span>
          <button
            type="button"
            onClick={commitAllMultiViews}
            className="text-[10px] text-sky-400 hover:text-sky-300 font-medium"
          >
            Enviar Todas a Capas
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
          {multiViews.map((vw) => (
            <div
              key={vw.id}
              className="rounded border border-slate-800 bg-slate-950/80 p-1.5 flex flex-col items-center gap-1"
            >
              <img
                src={vw.dataUrl}
                alt={vw.label}
                className="h-14 w-14 object-contain"
                style={{ imageRendering: 'pixelated' }}
              />
              <span className="text-[9px] text-slate-300 text-center leading-tight">
                {vw.label}
              </span>
              <button
                type="button"
                onClick={() =>
                  commitGridToCanvas(
                    vw.grid,
                    `${active25DModel.name} · ${vw.label}`,
                    active25DModel.name,
                    '#38bdf8'
                  )
                }
                className="w-full rounded bg-slate-800 hover:bg-slate-700 py-0.5 text-[9px] text-slate-200"
              >
                Usar
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  // =========================================================
  // TAB CONTENT RENDERER
  // =========================================================

  const renderActiveSection = () => {
    switch (activeTab) {
      case 'perspectiva': {
        const persp = guidesConfig?.perspective;
        return (
          <div className="space-y-3">
            <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-100">
                  Sistema de Perspectiva 2.5D
                </span>
                {onOpenGuidesModal && (
                  <button
                    type="button"
                    onClick={() => onOpenGuidesModal('perspective')}
                    className="text-[10px] text-sky-400 hover:text-sky-300 font-medium"
                  >
                    Editor Completo
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: '1point', label: '1 Punto de Fuga' },
                    { id: '2point', label: '2 Puntos de Fuga' },
                    { id: '3point', label: '3 Puntos de Fuga' },
                    { id: 'isometric', label: 'Isométrica' },
                  ] as { id: PerspectiveGuideType; label: string }[]
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => handleChangePerspectiveType(mode.id)}
                    className={`rounded border px-2 py-1.5 text-[10px] font-medium ${
                      persp?.enabled && persp.type === mode.id
                        ? 'border-emerald-500/70 bg-emerald-500/15 text-emerald-200'
                        : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>

              {persp && guidesConfig && onChangeGuidesConfig && (
                <div className="space-y-2 pt-1">
                  <StudioSlider
                    label="Altura Horizonte (Y)"
                    value={Math.round(persp.horizonY)}
                    min={0}
                    max={canvasHeight}
                    unit="px"
                    onChange={(val) =>
                      onChangeGuidesConfig({
                        ...guidesConfig,
                        perspective: { ...persp, horizonY: val },
                      })
                    }
                  />
                  <label className="flex items-center justify-between text-[10px] text-slate-300">
                    <span>Mostrar cuadrícula automática de suelo</span>
                    <input
                      type="checkbox"
                      checked={persp.floorGrid.enabled}
                      onChange={(e) =>
                        onChangeGuidesConfig({
                          ...guidesConfig,
                          perspective: {
                            ...persp,
                            enabled: true,
                            floorGrid: { ...persp.floorGrid, enabled: e.target.checked },
                          },
                        })
                      }
                    />
                  </label>
                  <label className="flex items-center justify-between text-[10px] text-slate-300">
                    <span>Ajustar trazos y líneas a perspectiva</span>
                    <input
                      type="checkbox"
                      checked={guidesConfig.snapToPerspective}
                      onChange={(e) =>
                        onChangeGuidesConfig({
                          ...guidesConfig,
                          snapToPerspective: e.target.checked,
                        })
                      }
                    />
                  </label>
                </div>
              )}
            </div>
          </div>
        );
      }

      case 'tilesets':
        return (
          <div className="space-y-3">
            {/* 9 Tile Types quick generator */}
            <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold text-slate-200">
                  Crear Tile por Tipo de Escenario
                </span>
                {onSelectTool && (
                  <button
                    type="button"
                    onClick={() => onSelectTool('tile')}
                    className="text-[10px] text-emerald-400 hover:text-emerald-300 font-medium"
                  >
                    Activar Brocha Tiles
                  </button>
                )}
              </div>
              <div className="grid grid-cols-3 gap-1">
                {QUICK_TILE_TYPES.map((qt) => (
                  <button
                    key={qt.id}
                    type="button"
                    onClick={() => handleQuickAddTileType(qt.id)}
                    className="rounded border border-slate-800 bg-slate-950/70 hover:border-emerald-500/60 px-1.5 py-1 text-[10px] text-slate-200 flex items-center justify-center gap-1"
                  >
                    <Plus className="w-2.5 h-2.5 text-emerald-400" />
                    {qt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Interactive Autotile Corner/Edge 4-bit Matrix */}
            <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-2 space-y-2">
              <div className="flex items-center justify-between text-[10px]">
                <span className="font-semibold text-slate-200">
                  Autotile (Esquinas, Bordes y Conexión Automática)
                </span>
                {tileToolConfig && onChangeTileToolConfig && (
                  <label className="flex items-center gap-1 text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tileToolConfig.autotile}
                      onChange={(e) =>
                        onChangeTileToolConfig({
                          ...tileToolConfig,
                          autotile: e.target.checked,
                        })
                      }
                    />
                    Activo
                  </label>
                )}
              </div>
              <div className="flex items-center gap-3">
                <div className="grid grid-cols-3 gap-1 w-24">
                  <div />
                  <button
                    type="button"
                    onClick={() => setAutoNeighbors((p) => ({ ...p, n: !p.n }))}
                    className={`rounded border text-[9px] py-0.5 ${
                      autoNeighbors.n
                        ? 'border-emerald-500 bg-emerald-500/20 text-emerald-200'
                        : 'border-slate-800 bg-slate-950 text-slate-500'
                    }`}
                  >
                    N
                  </button>
                  <div />
                  <button
                    type="button"
                    onClick={() => setAutoNeighbors((p) => ({ ...p, w: !p.w }))}
                    className={`rounded border text-[9px] py-0.5 ${
                      autoNeighbors.w
                        ? 'border-emerald-500 bg-emerald-500/20 text-emerald-200'
                        : 'border-slate-800 bg-slate-950 text-slate-500'
                    }`}
                  >
                    O
                  </button>
                  <div className="h-6 w-6 mx-auto rounded-sm bg-emerald-600/80 border border-emerald-300 flex items-center justify-center text-[8px] font-mono text-white">
                    {((autoNeighbors.n ? 1 : 0) +
                      (autoNeighbors.e ? 2 : 0) +
                      (autoNeighbors.s ? 4 : 0) +
                      (autoNeighbors.w ? 8 : 0))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setAutoNeighbors((p) => ({ ...p, e: !p.e }))}
                    className={`rounded border text-[9px] py-0.5 ${
                      autoNeighbors.e
                        ? 'border-emerald-500 bg-emerald-500/20 text-emerald-200'
                        : 'border-slate-800 bg-slate-950 text-slate-500'
                    }`}
                  >
                    E
                  </button>
                  <div />
                  <button
                    type="button"
                    onClick={() => setAutoNeighbors((p) => ({ ...p, s: !p.s }))}
                    className={`rounded border text-[9px] py-0.5 ${
                      autoNeighbors.s
                        ? 'border-emerald-500 bg-emerald-500/20 text-emerald-200'
                        : 'border-slate-800 bg-slate-950 text-slate-500'
                    }`}
                  >
                    S
                  </button>
                  <div />
                </div>
                <div className="flex-1 text-[10px] text-slate-400 leading-snug">
                  Máscara 4-bit N/E/S/O activa: las aristas sin vecino dibujan borde biselado automático al pintar con la herramienta Tiles.
                </div>
              </div>
            </div>

            {tilesets && onChangeTilesets && tileToolConfig && onChangeTileToolConfig && (
              <TilesetEditorPanel
                tilesets={tilesets}
                onChangeTilesets={onChangeTilesets}
                tileToolConfig={tileToolConfig}
                onChangeTileToolConfig={onChangeTileToolConfig}
                onSelectTool={onSelectTool}
                onCaptureTileFromCanvas={onCaptureTileFromCanvas}
                onNotify={onNotify}
              />
            )}
          </div>
        );

      case 'objetos':
        return render25DViewerSection(false);

      case 'prop_builder':
        return render25DViewerSection(true);

      case 'modular':
        return (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-100">
                Constructor Modular de Escenarios
              </span>
              <button
                type="button"
                onClick={() => setModBlocks([])}
                className="text-[10px] text-slate-400 hover:text-rose-400 inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                Vaciar
              </button>
            </div>

            {/* Starter Modular Presets */}
            <div className="grid grid-cols-3 gap-1">
              {MODULAR_BUILDING_PRESETS.map((pr) => (
                <button
                  key={pr.id}
                  type="button"
                  onClick={() => {
                    setModBlocks(pr.blocks.map((b) => ({ ...b })));
                    setModName(pr.name);
                  }}
                  className="rounded border border-slate-800 bg-slate-950/70 hover:border-sky-500/60 px-1.5 py-1 text-[10px] text-slate-200 truncate"
                >
                  {pr.name}
                </button>
              ))}
            </div>

            {/* Block Brush Palette */}
            <div className="flex flex-wrap gap-1">
              {MODULAR_BLOCK_META.map((bm) => (
                <button
                  key={bm.kind}
                  type="button"
                  onClick={() => setActiveModBlock(bm.kind)}
                  className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[10px] ${
                    activeModBlock === bm.kind
                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-200'
                      : 'border-slate-800 bg-slate-950 text-slate-300'
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-xs"
                    style={{ backgroundColor: bm.color }}
                  />
                  {bm.label}
                </button>
              ))}
            </div>

            {/* Interactive 6x5 Grid Composer */}
            <div className="rounded-lg border border-slate-800 bg-slate-950 p-2 space-y-2">
              <div className="grid grid-cols-6 gap-1">
                {Array.from({ length: modRows }).map((_, gy) =>
                  Array.from({ length: modCols }).map((__, gx) => {
                    const placed = modBlocks.find((b) => b.gx === gx && b.gy === gy);
                    const meta = placed
                      ? MODULAR_BLOCK_META.find((m) => m.kind === placed.kind)
                      : null;
                    return (
                      <button
                        key={`${gx}-${gy}`}
                        type="button"
                        onClick={() => {
                          setModBlocks((prev) => {
                            const exists = prev.find((b) => b.gx === gx && b.gy === gy);
                            if (exists && exists.kind === activeModBlock) {
                              return prev.filter((b) => !(b.gx === gx && b.gy === gy));
                            }
                            const filtered = prev.filter((b) => !(b.gx === gx && b.gy === gy));
                            return [
                              ...filtered,
                              { id: `mb-${gx}-${gy}-${Date.now()}`, gx, gy, kind: activeModBlock },
                            ];
                          });
                        }}
                        className="h-7 rounded border border-slate-800 text-[8px] font-medium flex items-center justify-center transition-colors"
                        style={{
                          backgroundColor: meta ? `${meta.color}44` : '#090d16',
                          borderColor: meta ? meta.color : undefined,
                        }}
                        title={`Celda ${gx + 1},${gy + 1} (clic para colocar o quitar)`}
                      >
                        <span className="truncate px-0.5 text-slate-100">
                          {meta ? meta.label.slice(0, 4) : '·'}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>

              {modularPreviewUrl && (
                <div className="flex justify-center pt-1">
                  <img
                    src={modularPreviewUrl}
                    alt="Preview Modular"
                    className="h-24 object-contain"
                    style={{ imageRendering: 'pixelated' }}
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() =>
                  commitGridToCanvas(
                    modularGrid,
                    `Modular · ${modName}`,
                    `Modular · ${modName}`,
                    '#6366f1',
                    'objetos',
                    0.85
                  )
                }
                className="flex items-center justify-center gap-1 rounded bg-emerald-600 hover:bg-emerald-500 px-2 py-1.5 text-[10px] font-semibold text-white"
              >
                <Layers className="w-3 h-3" />
                Insertar en Capas
              </button>
              <button
                type="button"
                onClick={() =>
                  saveGridToLibrary(modName, 'escenarios', modularGrid, ['modular', 'arquitectura'])
                }
                className="flex items-center justify-center gap-1 rounded border border-slate-700 bg-slate-900 hover:bg-slate-800 px-2 py-1.5 text-[10px] font-medium text-slate-200"
              >
                <Save className="w-3 h-3" />
                Guardar en Biblioteca
              </button>
            </div>
          </div>
        );

      case 'parallax':
        return (
          <div className="space-y-3">
            {stageParallaxConfig && onChangeStageParallaxConfig && (
              <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-100">
                    Sistema Parallax (5 Planos)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onChangeStageParallaxConfig({
                        ...stageParallaxConfig,
                        enabled: true,
                        autoScroll: !stageParallaxConfig.autoScroll,
                      })
                    }
                    className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-semibold ${
                      stageParallaxConfig.autoScroll
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-800 text-slate-200'
                    }`}
                  >
                    {stageParallaxConfig.autoScroll ? (
                      <>
                        <Pause className="w-2.5 h-2.5" /> Pausar
                      </>
                    ) : (
                      <>
                        <Play className="w-2.5 h-2.5" /> Scroll Vivo
                      </>
                    )}
                  </button>
                </div>

                <StudioSlider
                  label="Desplazamiento Cámara"
                  value={Math.round(stageParallaxConfig.scrollOffset)}
                  min={-250}
                  max={250}
                  unit="px"
                  onChange={(v) =>
                    onChangeStageParallaxConfig({
                      ...stageParallaxConfig,
                      enabled: true,
                      scrollOffset: v,
                    })
                  }
                />
              </div>
            )}

            {/* 5 Planes Selector */}
            <div className="space-y-1.5">
              {PARALLAX_DEPTH_PLANES.map((plane) => (
                <div
                  key={plane.id}
                  className="rounded-lg border border-slate-800 bg-slate-900/60 p-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: plane.accent }}
                      />
                      <span className="text-[11px] font-semibold text-slate-100">
                        {plane.label}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">
                        {plane.speed.toFixed(2)}×
                      </span>
                    </div>
                    <div className="text-[9px] text-slate-400 truncate mt-0.5">
                      {plane.description}
                    </div>
                  </div>
                  {onAddStageRoleLayer && (
                    <button
                      type="button"
                      onClick={() => {
                        onAddStageRoleLayer(
                          plane.id === 'muy_lejano' || plane.id === 'lejano'
                            ? 'fondo'
                            : plane.id === 'medio'
                            ? 'parallax'
                            : plane.id === 'cercano'
                            ? 'tiles'
                            : 'decoracion'
                        );
                        onNotify?.(`Plano "${plane.label}" añadido a capas.`);
                      }}
                      className="shrink-0 rounded border border-slate-700 bg-slate-800 hover:bg-slate-700 px-2 py-1 text-[10px] text-slate-100"
                    >
                      + Capa
                    </button>
                  )}
                </div>
              ))}
            </div>

            {/* Existing Layer Speed Tuning */}
            {onUpdateLayerParallaxSpeed && layers.length > 0 && (
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2 space-y-1.5">
                <div className="text-[10px] font-semibold text-slate-300">
                  Velocidad por Capa Actual
                </div>
                {layers.map((lyr, idx) => (
                  <div key={lyr.id} className="flex items-center justify-between gap-2 text-[10px]">
                    <span className="truncate text-slate-300 max-w-[110px]">{lyr.name}</span>
                    <input
                      type="range"
                      min={0}
                      max={160}
                      value={Math.round((lyr.parallaxSpeed ?? 1) * 100)}
                      onChange={(e) =>
                        onUpdateLayerParallaxSpeed(idx, Number(e.target.value) / 100)
                      }
                      className="w-24 accent-emerald-500"
                    />
                    <span className="font-mono text-slate-400 w-9 text-right">
                      {(lyr.parallaxSpeed ?? 1).toFixed(2)}×
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );

      case 'decoracion':
        return (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-100">
                Sellos de Decoración 2.5D
              </span>
              <div className="flex gap-1 text-[9px]">
                {(
                  [
                    { id: 'bottom_center', label: 'En Suelo' },
                    { id: 'center', label: 'Centro' },
                  ] as const
                ).map((al) => (
                  <button
                    key={al.id}
                    type="button"
                    onClick={() => setStampAlign(al.id)}
                    className={`rounded border px-1.5 py-0.5 ${
                      stampAlign === al.id
                        ? 'border-emerald-500 bg-emerald-500/20 text-emerald-200'
                        : 'border-slate-800 bg-slate-950 text-slate-400'
                    }`}
                  >
                    {al.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {STAGE_DECORATION_PRESETS.map((dec) => {
                const grid = dec.renderGrid(32);
                const url = gridToPreviewDataUrl(grid, 120);
                return (
                  <div
                    key={dec.id}
                    className="rounded-lg border border-slate-800 bg-slate-900/70 p-2 flex flex-col items-center gap-1.5"
                  >
                    <img
                      src={url}
                      alt={dec.name}
                      className="h-14 w-14 object-contain"
                      style={{ imageRendering: 'pixelated' }}
                    />
                    <div className="text-center">
                      <div className="text-[10px] font-semibold text-slate-100">{dec.name}</div>
                      <div className="text-[9px] text-slate-400">{dec.category}</div>
                    </div>
                    <div className="w-full grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          commitGridToCanvas(
                            grid,
                            `Deco · ${dec.name}`,
                            'Decoración Escenario',
                            '#f43f5e',
                            'decoracion',
                            1.1
                          )
                        }
                        className="rounded bg-emerald-600 hover:bg-emerald-500 py-1 text-[9px] font-semibold text-white"
                      >
                        Insertar
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          saveGridToLibrary(dec.name, 'componentes', grid, [dec.category])
                        }
                        className="rounded border border-slate-700 bg-slate-950 hover:bg-slate-800 py-1 text-[9px] text-slate-200"
                      >
                        Guardar
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );

      case 'guias':
        return (
          <div className="space-y-3">
            {stageParallaxConfig && onChangeStageParallaxConfig && (
              <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-100">
                    Guías de Escenario y Combate
                  </span>
                  {onOpenGuidesModal && (
                    <button
                      type="button"
                      onClick={() => onOpenGuidesModal('floor_stage')}
                      className="text-[10px] text-sky-400 hover:text-sky-300 font-medium"
                    >
                      Configurar Todo
                    </button>
                  )}
                </div>

                {(
                  [
                    ['horizon', 'Línea de Horizonte'],
                    ['playableArea', 'Área Jugable / Suelo'],
                    ['sideBounds', 'Límites Laterales'],
                    ['jumpHeight', 'Altura Máxima de Salto'],
                    ['cameraZone', 'Encuadre de Cámara'],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center justify-between rounded border border-slate-800/80 bg-slate-950/60 px-2 py-1.5 text-[10px] text-slate-200 cursor-pointer"
                  >
                    <span>{label}</span>
                    <input
                      type="checkbox"
                      checked={stageParallaxConfig.guides[key]}
                      onChange={(e) =>
                        onChangeStageParallaxConfig({
                          ...stageParallaxConfig,
                          guides: {
                            ...stageParallaxConfig.guides,
                            [key]: e.target.checked,
                          },
                        })
                      }
                    />
                  </label>
                ))}

                <StudioSlider
                  label="Horizonte (%)"
                  value={stageParallaxConfig.horizonPct}
                  min={15}
                  max={85}
                  unit="%"
                  onChange={(v) =>
                    onChangeStageParallaxConfig({ ...stageParallaxConfig, horizonPct: v })
                  }
                />
                <StudioSlider
                  label="Suelo Jugable (%)"
                  value={stageParallaxConfig.playableFloorPct}
                  min={55}
                  max={98}
                  unit="%"
                  onChange={(v) =>
                    onChangeStageParallaxConfig({ ...stageParallaxConfig, playableFloorPct: v })
                  }
                />
              </div>
            )}
          </div>
        );

      case 'biblioteca': {
        const filtered =
          libraryFilter === 'all'
            ? libraryItems
            : libraryItems.filter((it) => it.category === libraryFilter);
        return (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1">
              {(
                [
                  { id: 'all', label: 'Todos' },
                  { id: 'objetos', label: 'Objetos' },
                  { id: 'props', label: 'Props' },
                  { id: 'tiles', label: 'Tiles' },
                  { id: 'escenarios', label: 'Escenarios' },
                  { id: 'componentes', label: 'Componentes' },
                ] as { id: StageLibraryCategory | 'all'; label: string }[]
              ).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setLibraryFilter(cat.id)}
                  className={`rounded border px-2 py-0.5 text-[10px] ${
                    libraryFilter === cat.id
                      ? 'border-amber-500/70 bg-amber-500/15 text-amber-200'
                      : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {filtered.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-800 p-4 text-center text-[11px] text-slate-500">
                No hay elementos guardados en esta categoría todavía.
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {filtered.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-lg border border-slate-800 bg-slate-900/70 p-2 flex flex-col gap-1.5"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-semibold text-slate-100 truncate">
                        {item.name}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setLibraryItems((prev) => prev.filter((x) => x.id !== item.id))
                        }
                        className="text-slate-500 hover:text-rose-400"
                        title="Eliminar de biblioteca"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                    <img
                      src={item.dataUrl}
                      alt={item.name}
                      className="h-16 w-full object-contain rounded bg-slate-950 p-1"
                      style={{ imageRendering: 'pixelated' }}
                    />
                    <div className="flex items-center justify-between text-[9px] text-slate-400">
                      <span className="capitalize">{item.category}</span>
                      <span className="font-mono">
                        {item.width}×{item.height}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        commitGridToCanvas(
                          item.grid,
                          item.name,
                          `Biblioteca · ${item.category}`,
                          '#f59e0b'
                        )
                      }
                      className="w-full rounded bg-emerald-600 hover:bg-emerald-500 py-1 text-[10px] font-semibold text-white"
                    >
                      Insertar en Capa
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      }
    }
  };

  return (
    <div className="space-y-2.5 text-slate-200">
      <div className="flex items-center justify-between gap-2 pb-1 border-b border-slate-800">
        <div className="flex items-center gap-1.5">
          <Mountain className="w-3.5 h-3.5 text-emerald-400" />
          <span className="text-xs font-semibold text-slate-100">Stage & Prop Builder 2.5D</span>
        </div>
        <button
          type="button"
          onClick={() => setExpandedModal(true)}
          className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[10px] text-slate-200 hover:bg-slate-800"
        >
          <Expand className="w-3 h-3" />
          Vista Ampliada
        </button>
      </div>

      {/* Section tabs */}
      <div className="grid grid-cols-3 gap-1">
        {STAGE_TABS.map((tab) => {
          const Icon = tab.icon;
          const isAct = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center justify-center gap-1 rounded border px-1.5 py-1 text-[10px] font-medium transition-colors ${
                isAct
                  ? 'border-emerald-500/70 bg-emerald-500/15 text-emerald-200'
                  : 'border-slate-800 bg-slate-950/70 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="w-3 h-3 shrink-0" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {renderActiveSection()}

      <StudioTopLayerPortal isOpen={expandedModal} tier="modal" ariaRole="dialog">
        <div className="w-full max-w-5xl max-h-[88vh] overflow-y-auto rounded-xl border border-slate-700 bg-slate-950 p-4 shadow-2xl space-y-3">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
            <div className="flex items-center gap-2">
              <Mountain className="w-4 h-4 text-emerald-400" />
              <h3 className="text-sm font-bold text-slate-100">
                Stage Builder + Prop Builder 2.5D
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setExpandedModal(false)}
              className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-800"
            >
              <Minimize2 className="w-3.5 h-3.5" />
              Cerrar
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5 pb-1">
            {STAGE_TABS.map((tab) => {
              const Icon = tab.icon;
              const isAct = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-medium ${
                    isAct
                      ? 'border-emerald-500/70 bg-emerald-500/15 text-emerald-200'
                      : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {renderActiveSection()}
        </div>
      </StudioTopLayerPortal>
    </div>
  );
};
