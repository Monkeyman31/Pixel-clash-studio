import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Bookmark,
  BookmarkPlus,
  Copy,
  Crosshair,
  Download,
  Droplets,
  Eye,
  EyeOff,
  Film,
  Flame,
  FlaskConical,
  FolderHeart,
  GraduationCap,
  HelpCircle,
  ImagePlus,
  Layers,
  Mountain,
  Move,
  PackagePlus,
  Paintbrush,
  Palette,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Shapes,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Waves,
  Wind,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  AssetLibraryItem,
  EditableFxRecipe,
  FxAuraConfig,
  FxBaseGuideConfig,
  FxComponentLibraryCategory,
  FxComponentLibraryItem,
  FxDeformerConfig,
  FxDetailLevel,
  FxDirectionType,
  FxEditScopeMode,
  FxEffectType,
  FxExampleEntry,
  FxFluidConfig,
  FxFluidEmitterMode,
  FxFluidScalePreset,
  FxFluidType,
  FxFillMode,
  FxGeneratorConfig,
  FxLabModule,
  FxLayerOutputMode,
  FxLayerRole,
  FxLibraryPreset,
  FxManualToolId,
  FxMaterialComposerConfig,
  FxMaterialPresetId,
  FxMaterialProfile,
  FxMorphologyConfig,
  FxMovementConfig,
  FxOriginTag,
  FxPaletteHistoryEntry,
  FxParticleEmitterConfig,
  FxPresetPaletteId,
  FxRockCluster,
  FxRockPiece,
  FxRockPieceKind,
  FxShapeType,
  FxSmearConfig,
  FxStudioWorkspaceTab,
  FxVisualizerBackdrop,
  FxVisualStyle,
  LayerBlendMode,
  PerformanceMode,
  PixelFxRecipeOptions,
  SmartCanvasMode,
} from '../types';
import { SmartCanvasBar, SmartCanvasExtensionOverlay } from './SmartCanvasBar';
import {
  computeSmartExpansionTarget,
  fitSequenceToContent,
  measureSequenceBounds,
  resizePixelGridCentered,
} from '../utils/smartCanvasEngine';
import {
  DEFAULT_FX_GENERATOR_CONFIG,
  FX_DETAIL_LEVELS,
  FX_DIRECTIONS,
  FX_EFFECT_TYPES,
  FX_SHAPES,
  FX_VISUAL_STYLES,
  parseImportedFxPresetJson,
  serializeFxPresetJson,
  synthesizeFxFrames,
} from '../utils/fxGeneratorEngine';
import { validateAndCleanAiPixelGrid } from '../utils/projectContextAi';
import {
  animateStaticFxFrame,
  bakeAdaptiveFluidFrames,
  checkFluidNeedsExpansion,
  cloneFxGrid,
  combineFxTypesIntoModules,
  createBlankFxGrid,
  createFluidSimState,
  createRandomRockPiece,
  DEFAULT_FLUID_CONFIG,
  DEFAULT_FX_MATERIALS,
  DEFAULT_PARTICLE_CONFIG,
  DEFAULT_ROCK_CLUSTERS,
  DEFAULT_ROCK_PIECES,
  DEFAULT_SMEAR_CONFIG,
  deleteFxLibraryV2,
  FLUID_TYPE_PRESETS,
  FluidSimState,
  FX_LAB_MODULE_META_EXTENDED,
  FX_MODULAR_PRESETS,
  FX_ORIGIN_LABELS,
  FxRecentEntry,
  importImageFileToFxFrames,
  interpolateFxFrames,
  loadFxFavorites,
  loadFxLibraryV2,
  loadFxRecents,
  paintPixelBrushOnGrid,
  PARTICLE_TEMPLATES,
  recolorFxFrames,
  recordFxRecent,
  renderFluidStateToGrid,
  resizeFluidSimState,
  resizeFxGridNearest,
  resolveFxLibraryPrimaryCategory,
  ROCK_KIND_META,
  saveFxLibraryV2,
  splitGridIntoFxComponents,
  StaticFxAnimMode,
  stepFluidSimulation,
  synthesizeEnhancedLabFrames,
  synthesizeParticleFrames,
  synthesizeRocksFrames,
  synthesizeSmearFrames,
  toggleFxFavorite,
} from '../utils/fxLabSuiteEngine';
import {
  applyMorphologyAndDeformersToGrid,
  createEarthSpikesAttackPreset,
  DEFAULT_AURA_CONFIG,
  DEFAULT_FX_BASE_GUIDE,
  DEFAULT_FX_DEFORMERS,
  DEFAULT_FX_MORPHOLOGY,
  deleteFxComponentLibrary,
  FX_COMPONENT_EXPLORER,
  FX_COMPONENT_LIB_CATEGORIES,
  FX_LAYER_ROLES,
  isDeformersActive,
  isMorphologyActive,
  loadFxComponentLibrary,
  saveFxComponentLibrary,
  synthesizeAuraFrames,
  synthesizeFxBaseGuide,
} from '../utils/fxWorkshopEngine';
import { FxExamplesGalleryPanel } from './FxExamplesGalleryPanel';
import {
  createDefaultMaterialComposer,
  runMaterialFxPipelineOnGrid,
} from '../utils/fxMaterialEngine';
import {
  applyPaletteConservationToGrid,
  buildPaletteHistoryEntry,
  createDefaultPalettePolicy,
  extractSequencePalette,
  palettesEqual,
  resolveEffectiveFxPalette,
  StudioPaletteContext,
} from '../utils/fxPaletteEngine';
import {
  FxMaterialStudioPanel,
  FxPalettePolicyControls,
  FxSurfacesPanel,
} from './FxMaterialPanels';
import {
  FxBaseGuidePanel,
  FxGuidedAiPanel,
  GuidedAiFormState,
} from './FxWorkshopControlsPanels';
import { PixelFxLibraryPanel } from './PixelFxLibraryPanel';
import { FxExportPanel, FxPersonalLibraryPanel } from './FxExportAndLibraryPanels';
import { FxManualEditorToolbar } from './FxManualEditorToolbar';
import { FxComponentsPanel } from './FxComponentsPanel';
import { FxLightingPanel, FxPalettesPanel } from './FxLightingAndPalettePanels';
import { FxAnimationPanel } from './FxAnimationPanel';
import {
  FxDiscoverPanel,
  FxStructuredLibraryPanel,
  LibrarySubViewMode,
  QUICK_FX_STARTERS,
  QuickFxStarterId,
} from './FxDiscoverAndLibraryPanels';
import { FxShapePanel } from './FxShapePanel';
import { FxMovementPanel } from './FxMovementPanel';
import {
  applyMovementConfigToSequence,
  DEFAULT_FX_MOVEMENT,
  detectActiveMotionIndicators,
  isFxMovementConfigured,
} from '../utils/fxMovementEngine';
import {
  createEllipseSelectionMask,
  createLassoSelectionMask,
  createRectSelectionMask,
  extractFxGridQuickColors,
  fillFxGrid,
  FxManualSelection,
  FxTransformAction,
  moveFxGridSelection,
  transformFxGrid,
} from '../utils/fxManualToolsEngine';
import {
  bakePixelFxEffectToFrames,
  buildAssetLibraryItemFromFx,
  convertPixelFxEntryToRecipe,
  PIXELFX_CATALOG,
  type PixelFxCatalogEntry,
} from '../utils/pixelFxEngine';
import { getMergedPixelFxCatalog } from '../utils/pixelFxSyncEngine';
import { StudioSlider } from './StudioSlider';
import { getCachedPixelGridCanvas } from '../utils/renderCache';

export interface FxInjectionComponentLayer {
  name: string;
  blendMode: LayerBlendMode;
  opacity?: number;
  colorTag?: string;
  pixels: (string | null)[][];
}

export interface FxInjectionFrame {
  merged: (string | null)[][];
  components: FxInjectionComponentLayer[];
}

export interface FxInjectionPayload {
  name: string;
  layerMode: FxLayerOutputMode;
  singleBlendMode?: LayerBlendMode;
  animated: boolean;
  frames: FxInjectionFrame[];
  recipe: EditableFxRecipe;
}

interface FxStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'generator' | 'lab' | 'library' | FxStudioWorkspaceTab;
  initialRecipe?: EditableFxRecipe | null;
  canvasWidth: number;
  canvasHeight: number;
  activePaletteColors: string[];
  projectPaletteColors?: string[];
  characterPaletteColors?: string[];
  stagePaletteColors?: string[];
  activeCanvasGrid?: (string | null)[][] | null;
  activeCanvasLayerName?: string;
  personalAssets?: AssetLibraryItem[];
  projectName?: string;
  onSaveFxAssetToLibrary?: (item: AssetLibraryItem) => void;
  onUpdateFxAssetTags?: (id: string, tags: string[]) => void;
  onDeleteFxAssetFromLibrary?: (id: string) => void;
  onInsertAssetToProject?: (item: AssetLibraryItem) => void;
  onInjectResult: (payload: FxInjectionPayload) => void;
  onShowToast?: (msg: string) => void;
  performanceMode?: PerformanceMode;
}

const BLEND_OPTIONS: { value: LayerBlendMode; label: string }[] = [
  { value: 'normal', label: 'Normal (Sólido)' },
  { value: 'screen', label: 'Pantalla (Brillo)' },
  { value: 'color-dodge', label: 'Sobreexponer (Neón)' },
  { value: 'lighten', label: 'Aclarar' },
  { value: 'overlay', label: 'Superponer' },
  { value: 'multiply', label: 'Multiplicar' },
];

type FxCoreTabId =
  | 'discover'
  | 'library'
  | 'shape'
  | 'palettes'
  | 'materials'
  | 'components'
  | 'movement'
  | 'fluids'
  | 'particles'
  | 'lighting'
  | 'preview'
  | 'animation'
  | 'export';

const WORKSPACE_TABS: {
  id: FxCoreTabId;
  label: string;
  icon: React.ReactNode;
  accent?: string;
  group?: 'primary' | 'tools';
}[] = [
  { id: 'discover', label: 'Descubrir', icon: <Sparkles className="w-3.5 h-3.5" />, accent: 'text-cyan-300', group: 'primary' },
  { id: 'library', label: 'Biblioteca', icon: <FolderHeart className="w-3.5 h-3.5" />, group: 'primary' },
  { id: 'shape', label: 'Forma', icon: <Shapes className="w-3.5 h-3.5" />, accent: 'text-sky-300', group: 'primary' },
  { id: 'palettes', label: 'Paleta', icon: <Palette className="w-3.5 h-3.5" />, accent: 'text-emerald-300', group: 'primary' },
  { id: 'materials', label: 'Materiales', icon: <SlidersHorizontal className="w-3.5 h-3.5" />, accent: 'text-cyan-300', group: 'primary' },
  { id: 'components', label: 'Componentes', icon: <Layers className="w-3.5 h-3.5" />, accent: 'text-amber-300', group: 'primary' },
  { id: 'movement', label: 'Movimiento', icon: <Move className="w-3.5 h-3.5" />, accent: 'text-sky-300', group: 'primary' },
  { id: 'fluids', label: 'Fluidos', icon: <Droplets className="w-3.5 h-3.5" />, group: 'tools' },
  { id: 'particles', label: 'Partículas', icon: <Flame className="w-3.5 h-3.5" />, group: 'tools' },
  { id: 'lighting', label: 'Iluminación', icon: <Sun className="w-3.5 h-3.5" />, accent: 'text-amber-300', group: 'tools' },
  { id: 'preview', label: 'Preview', icon: <Eye className="w-3.5 h-3.5" />, accent: 'text-cyan-200', group: 'tools' },
  { id: 'animation', label: 'Animación', icon: <Film className="w-3.5 h-3.5" />, group: 'tools' },
  { id: 'export', label: 'Exportación', icon: <Download className="w-3.5 h-3.5" />, accent: 'text-emerald-300', group: 'tools' },
];

type ProceduralSourceTab =
  | 'pixelfx'
  | 'builder'
  | 'aura'
  | 'editor'
  | 'particles'
  | 'rocks'
  | 'smears'
  | 'fluids';

interface ManualEditorPrefs {
  paintTool: FxManualToolId;
  paintColor: string;
  paintSize: number;
  fillMode: FxFillMode;
  fillTolerance: number;
  previewZoomFit: boolean;
  previewZoomPct: number;
  floatingManualHudOpen: boolean;
}

const MANUAL_PREFS_STORAGE_KEY = 'pixelclash_fx_manual_prefs_v1';

function loadManualEditorPrefs(): ManualEditorPrefs {
  const defaults: ManualEditorPrefs = {
    paintTool: 'pencil',
    paintColor: '#fde047',
    paintSize: 1,
    fillMode: 'normal',
    fillTolerance: 18,
    previewZoomFit: true,
    previewZoomPct: 400,
    floatingManualHudOpen: true,
  };
  try {
    const raw = localStorage.getItem(MANUAL_PREFS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    const legacyPct =
      parsed.previewZoom === '4x' ? 400 : parsed.previewZoom === '2x' ? 200 : defaults.previewZoomPct;
    return {
      paintTool: parsed.paintTool || defaults.paintTool,
      paintColor: typeof parsed.paintColor === 'string' ? parsed.paintColor : defaults.paintColor,
      paintSize: typeof parsed.paintSize === 'number' ? parsed.paintSize : defaults.paintSize,
      fillMode: parsed.fillMode || defaults.fillMode,
      fillTolerance:
        typeof parsed.fillTolerance === 'number' ? parsed.fillTolerance : defaults.fillTolerance,
      previewZoomFit:
        typeof parsed.previewZoomFit === 'boolean'
          ? parsed.previewZoomFit
          : parsed.previewZoom === '2x' || parsed.previewZoom === '4x'
          ? false
          : defaults.previewZoomFit,
      previewZoomPct:
        typeof parsed.previewZoomPct === 'number'
          ? Math.max(25, Math.min(1600, parsed.previewZoomPct))
          : legacyPct,
      floatingManualHudOpen:
        typeof parsed.floatingManualHudOpen === 'boolean'
          ? parsed.floatingManualHudOpen
          : defaults.floatingManualHudOpen,
    };
  } catch {
    return defaults;
  }
}

function resolveTabAndSubViews(tab?: 'generator' | 'lab' | 'library' | FxStudioWorkspaceTab): {
  coreTab: FxCoreTabId;
  librarySub?: LibrarySubViewMode;
  materialsSub?: 'material' | 'surfaces';
  componentsSub?: 'components' | 'combiner' | 'aura' | 'base';
  particlesSub?: 'particles' | 'rocks';
  animationSub?: 'timeline' | 'deformers' | 'smears';
  exportSub?: 'export' | 'personal';
} {
  if (!tab || tab === 'discover') return { coreTab: 'discover' };
  if (tab === 'library') return { coreTab: 'library', librarySub: 'catalog' };
  if (tab === 'pixelfx') return { coreTab: 'library', librarySub: 'pixelfx' };
  if (tab === 'generator' || tab === 'editor') return { coreTab: 'library', librarySub: 'free' };
  if (tab === 'examples') return { coreTab: 'library', librarySub: 'examples' };
  if (tab === 'ai') return { coreTab: 'library', librarySub: 'ai' };
  if (tab === 'import') return { coreTab: 'library', librarySub: 'import' };
  if (tab === 'lab' || tab === 'builder') return { coreTab: 'components', componentsSub: 'combiner' };
  if (tab === 'base') return { coreTab: 'components', componentsSub: 'base' };
  if (tab === 'aura') return { coreTab: 'components', componentsSub: 'aura' };
  if (tab === 'surfaces') return { coreTab: 'materials', materialsSub: 'surfaces' };
  if (tab === 'rocks') return { coreTab: 'particles', particlesSub: 'rocks' };
  if (tab === 'deformers') return { coreTab: 'shape' };
  if (tab === 'smears') return { coreTab: 'animation', animationSub: 'smears' };
  if (tab === 'personal') return { coreTab: 'export', exportSub: 'personal' };
  if (
    tab === 'shape' ||
    tab === 'palettes' ||
    tab === 'materials' ||
    tab === 'components' ||
    tab === 'movement' ||
    tab === 'particles' ||
    tab === 'fluids' ||
    tab === 'preview' ||
    tab === 'animation' ||
    tab === 'lighting' ||
    tab === 'export'
  ) {
    return { coreTab: tab };
  }
  return { coreTab: 'discover' };
}

function mapInitialTab(
  tab?: 'generator' | 'lab' | 'library' | FxStudioWorkspaceTab
): FxCoreTabId {
  return resolveTabAndSubViews(tab).coreTab;
}

function guessComponentLibCategory(mod: FxLabModule): FxComponentLibraryCategory {
  if (mod.type === 'ground_spikes' || mod.layerRole === 'rocks') return 'rocks';
  if (mod.type === 'dust_cloud') return 'dust';
  if (mod.type === 'sparks' || mod.type === 'lightning') return 'sparks';
  if (mod.type === 'smoke') return 'smoke';
  if (mod.type === 'aura_shell' || mod.type === 'wind_streams') return 'auras';
  if (mod.type === 'waves' || mod.type === 'distortion') return 'waves';
  if (mod.type === 'smear') return 'smears';
  if (mod.type === 'fluid') return 'fluids';
  return 'fragments';
}

export const FxStudioModal: React.FC<FxStudioModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'discover',
  initialRecipe = null,
  canvasWidth,
  canvasHeight,
  activePaletteColors,
  projectPaletteColors,
  characterPaletteColors,
  stagePaletteColors,
  activeCanvasGrid = null,
  activeCanvasLayerName = 'Capa Actual',
  personalAssets = [],
  projectName = 'PixelClash Studio',
  onSaveFxAssetToLibrary,
  onUpdateFxAssetTags,
  onDeleteFxAssetFromLibrary,
  onInsertAssetToProject,
  onInjectResult,
  onShowToast,
  performanceMode = 'balanced',
}) => {
  const studioPalettes = useMemo<StudioPaletteContext>(
    () => ({
      projectPalette:
        projectPaletteColors && projectPaletteColors.length > 0
          ? projectPaletteColors
          : activePaletteColors,
      characterPalette:
        characterPaletteColors && characterPaletteColors.length > 0
          ? characterPaletteColors
          : activePaletteColors,
      stagePalette:
        stagePaletteColors && stagePaletteColors.length > 0
          ? stagePaletteColors
          : activePaletteColors,
    }),
    [projectPaletteColors, characterPaletteColors, stagePaletteColors, activePaletteColors]
  );
  const [initialManualPrefs] = useState<ManualEditorPrefs>(() => loadManualEditorPrefs());
  const [activeTab, setActiveTab] = useState<FxCoreTabId>(mapInitialTab(initialTab));
  const [librarySubView, setLibrarySubView] = useState<LibrarySubViewMode>('catalog');
  const [materialsSubView, setMaterialsSubView] = useState<'material' | 'surfaces'>('material');
  const [componentsSubView, setComponentsSubView] = useState<'components' | 'combiner' | 'aura' | 'base'>('components');
  const [particlesSubView, setParticlesSubView] = useState<'particles' | 'rocks'>('particles');
  const [animationSubView, setAnimationSubView] = useState<'timeline' | 'deformers' | 'smears'>('timeline');
  const [exportSubView, setExportSubView] = useState<'export' | 'personal'>('export');
  const [fxEditScope, setFxEditScope] = useState<FxEditScopeMode>('both');
  const [favorites, setFavorites] = useState<string[]>(() => loadFxFavorites());
  const [recents, setRecents] = useState<FxRecentEntry[]>(() => loadFxRecents());
  const [overlayComponentsOverActiveFx, setOverlayComponentsOverActiveFx] = useState<boolean>(false);
  const [lastProceduralSource, setLastProceduralSource] = useState<ProceduralSourceTab>('builder');
  const [effectName, setEffectName] = useState<string>('Explosión Modular FX');
  const [effectOrigin, setEffectOrigin] = useState<FxOriginTag>('manual');
  const [outputLayerMode, setOutputLayerMode] = useState<FxLayerOutputMode>('per_component');
  const [singleBlendMode, setSingleBlendMode] = useState<LayerBlendMode>('normal');
  const [sequenceFrameCount, setSequenceFrameCount] = useState<number>(8);

  const navigateWorkspace = useCallback(
    (target: 'generator' | 'lab' | 'library' | FxStudioWorkspaceTab) => {
      const resolved = resolveTabAndSubViews(target);
      setActiveTab(resolved.coreTab);
      if (resolved.librarySub) setLibrarySubView(resolved.librarySub);
      if (resolved.materialsSub) setMaterialsSubView(resolved.materialsSub);
      if (resolved.componentsSub) setComponentsSubView(resolved.componentsSub);
      if (resolved.particlesSub) setParticlesSubView(resolved.particlesSub);
      if (resolved.animationSub) setAnimationSubView(resolved.animationSub);
      if (resolved.exportSub) setExportSubView(resolved.exportSub);
    },
    []
  );

  // Learning mode + active anatomy note
  const [learningMode, setLearningMode] = useState<boolean>(false);
  const [activeLearningExample, setActiveLearningExample] = useState<FxExampleEntry | null>(null);

  // Visualizer controls (Dark / Light / Transparent Checkerboard / Custom Color) + Continuous Zoom & Pan
  const [backdropMode, setBackdropMode] = useState<FxVisualizerBackdrop>('dark');
  const [customBackdropColor, setCustomBackdropColor] = useState<string>('#1e293b');
  const [previewZoomFit, setPreviewZoomFit] = useState<boolean>(initialManualPrefs.previewZoomFit);
  const [previewZoomPct, setPreviewZoomPct] = useState<number>(initialManualPrefs.previewZoomPct);
  const [panMode, setPanMode] = useState<boolean>(false);
  const [panOffset, setPanOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const isPanningRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [previewFps, setPreviewFps] = useState<number>(10);
  const [previewFrameIdx, setPreviewFrameIdx] = useState<number>(0);

  // 1. Library & Reusable Components Library state
  const [libraryPresets, setLibraryPresets] = useState<FxLibraryPreset[]>(() => loadFxLibraryV2());
  const [librarySearch, setLibrarySearch] = useState<string>('');
  const [libraryOriginFilter, setLibraryOriginFilter] = useState<FxOriginTag | 'all'>('all');
  const [componentLibrary, setComponentLibrary] = useState<FxComponentLibraryItem[]>(() =>
    loadFxComponentLibrary()
  );
  const [componentLibFilter, setComponentLibFilter] = useState<'all' | FxComponentLibraryCategory>('all');

  // 2. Modular Builder & Combiner state
  const [labModules, setLabModules] = useState<FxLabModule[]>(() => FX_MODULAR_PRESETS[0].modules);
  const [selectedModuleId, setSelectedModuleId] = useState<string>(FX_MODULAR_PRESETS[0].modules[0]?.id || '');
  const [combineTypeA, setCombineTypeA] = useState<FxEffectType>('fire');
  const [combineTypeB, setCombineTypeB] = useState<FxEffectType>('electricity');
  const [combineIncludeSmoke, setCombineIncludeSmoke] = useState<boolean>(true);

  // 2B. FX Base Guide + Global Morphology + 9 Deformers + Specialized Aura state
  const [baseGuide, setBaseGuide] = useState<FxBaseGuideConfig>(DEFAULT_FX_BASE_GUIDE);
  const [morphology, setMorphology] = useState<FxMorphologyConfig>(DEFAULT_FX_MORPHOLOGY);
  const [deformers, setDeformers] = useState<FxDeformerConfig>(DEFAULT_FX_DEFORMERS);
  const [movementConfig, setMovementConfig] = useState<FxMovementConfig>(DEFAULT_FX_MOVEMENT);
  const [auraConfig, setAuraConfig] = useState<FxAuraConfig>(DEFAULT_AURA_CONFIG);

  // 3. Procedural Free FX Editor state (28 effect types)
  const [genConfig, setGenConfig] = useState<FxGeneratorConfig>(DEFAULT_FX_GENERATOR_CONFIG);

  // 4. Particles state (10 templates)
  const [particleConfig, setParticleConfig] = useState<FxParticleEmitterConfig>(DEFAULT_PARTICLE_CONFIG);

  // 5. Rocks, Debris, Earth Spikes & Clusters state
  const [rockPieces, setRockPieces] = useState<FxRockPiece[]>(DEFAULT_ROCK_PIECES);
  const [rockClusters, setRockClusters] = useState<FxRockCluster[]>(DEFAULT_ROCK_CLUSTERS);
  const [selectedPieceId, setSelectedPieceId] = useState<string>(DEFAULT_ROCK_PIECES[0]?.id || '');
  const [selectedClusterId, setSelectedClusterId] = useState<string>(DEFAULT_ROCK_CLUSTERS[0]?.id || '');
  const [earthSpikesParams, setEarthSpikesParams] = useState({
    spikeCount: 4,
    heightScale: 105,
    widthScale: 100,
    emergeSpeed: 72,
    curvature: 20,
  });

  // 6. Smears state
  const [smearConfig, setSmearConfig] = useState<FxSmearConfig>(DEFAULT_SMEAR_CONFIG);

  // 7. Real-Time Fluid Lab state
  const [fluidConfig, setFluidConfig] = useState<FxFluidConfig>(DEFAULT_FLUID_CONFIG);
  const [fluidLiveRunning, setFluidLiveRunning] = useState<boolean>(true);
  const [fluidLiveGrid, setFluidLiveGrid] = useState<(string | null)[][]>(() =>
    createBlankFxGrid(canvasWidth, canvasHeight)
  );
  const fluidSimRef = useRef<FluidSimState | null>(null);

  // 7B. PixelFX Engine Local state (244 procedural effects + automatic fallback)
  const [pixelFxConfig, setPixelFxConfig] = useState<PixelFxRecipeOptions>(() => {
    const first = PIXELFX_CATALOG.find((e) => e.id === 'explosions/big-explosion') || PIXELFX_CATALOG[0];
    return {
      effectId: first?.id || 'explosions/big-explosion',
      palette: first?.defaultPalette || ['#ffffff', '#fde047', '#f97316', '#334155'],
      seed: first?.defaultSeed || 1,
      lightStrength: 1,
      flip: false,
      angleDeg: 0,
      scalePct: 100,
      speedMultiplier: 1,
      engineMode: 'auto',
      autoExpandCanvas: true,
      tags: first?.tags || [],
      unifiedCategory: first?.unifiedCategory || 'explosiones',
    };
  });

  // 8. Materials FX & Superficies Composer state
  const [materials, setMaterials] = useState<FxMaterialProfile[]>(DEFAULT_FX_MATERIALS);
  const [selectedMaterialId, setSelectedMaterialId] = useState<string>(DEFAULT_FX_MATERIALS[0].id);
  const [materialComposer, setMaterialComposer] = useState<FxMaterialComposerConfig>(() =>
    createDefaultMaterialComposer()
  );

  // 9. External Import FX state
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importCols, setImportCols] = useState<number>(1);
  const [importRows, setImportRows] = useState<number>(1);
  const [importCropTop, setImportCropTop] = useState<number>(0);
  const [importCropRight, setImportCropRight] = useState<number>(0);
  const [importCropBottom, setImportCropBottom] = useState<number>(0);
  const [importCropLeft, setImportCropLeft] = useState<number>(0);
  const [importRecolorPalette, setImportRecolorPalette] = useState<[string, string, string, string]>([
    '#ffffff',
    '#fde047',
    '#f97316',
    '#450a0a',
  ]);
  const [importAnimMode, setImportAnimMode] = useState<StaticFxAnimMode>('pulse');

  // 10. Optional Guided AI FX Assistant state
  const [guidedAiForm, setGuidedAiForm] = useState<GuidedAiFormState>({
    effectType: 'ki',
    detailLevel: 'medium',
    visualStyle: 'cps2',
    resolution: canvasWidth,
    animated: true,
    frameCount: 8,
    particleAmount: 'medium',
    complexity: 'medium',
    prompt: '',
  });
  const [isAiBusy, setIsAiBusy] = useState<boolean>(false);
  const [aiStatusMsg, setAiStatusMsg] = useState<string | null>(null);

  // Frame-by-Frame & Manual FX Pixel Editor (used when editing pixels manually, baking fluids/PixelFX, loading layer, or importing)
  const [frameByFrameActive, setFrameByFrameActive] = useState<boolean>(false);
  const [editableFrames, setEditableFrames] = useState<(string | null)[][][] | null>(null);
  const [paintTool, setPaintTool] = useState<FxManualToolId>(initialManualPrefs.paintTool);
  const [paintColor, setPaintColor] = useState<string>(initialManualPrefs.paintColor);
  const [paintSize, setPaintSize] = useState<number>(initialManualPrefs.paintSize);
  const [fillMode, setFillMode] = useState<FxFillMode>(initialManualPrefs.fillMode);
  const [fillTolerance, setFillTolerance] = useState<number>(initialManualPrefs.fillTolerance);
  const [manualSelection, setManualSelection] = useState<FxManualSelection | null>(null);
  const [selectionDraft, setSelectionDraft] = useState<{
    kind: 'rect' | 'ellipse' | 'lasso';
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    points: { x: number; y: number }[];
  } | null>(null);
  const [floatingManualHudOpen, setFloatingManualHudOpen] = useState<boolean>(
    initialManualPrefs.floatingManualHudOpen
  );
  const [manualHistoryRev, setManualHistoryRev] = useState<number>(0);

  const isPaintingRef = useRef<boolean>(false);
  const lastPaintPtRef = useRef<{ x: number; y: number } | null>(null);
  const finishManualStrokeRef = useRef<() => void>(() => {});
  const manualUndoRef = useRef<(string | null)[][][][]>([]);
  const manualRedoRef = useRef<(string | null)[][][][]>([]);
  const moveDragRef = useRef<{
    startX: number;
    startY: number;
    snapshotGrid: (string | null)[][];
    snapshotSelection: FxManualSelection | null;
  } | null>(null);
  const manualColorInputRef = useRef<HTMLInputElement>(null);
  const manualStageScrollRef = useRef<HTMLDivElement>(null);
  const manualStageWheelRef = useRef<(e: WheelEvent) => void>(() => {});
  const manualScrollPosRef = useRef<{ left: number; top: number }>({ left: 0, top: 0 });

  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const importPresetInputRef = useRef<HTMLInputElement>(null);
  const importImageInputRef = useRef<HTMLInputElement>(null);

  // Adaptive Smart Canvas state for FX Lab (decoupled from project dimensions so giant FX/auras never clip)
  const [fxCanvasW, setFxCanvasW] = useState<number>(() => Math.max(16, canvasWidth));
  const [fxCanvasH, setFxCanvasH] = useState<number>(() => Math.max(16, canvasHeight));
  const [fxBaseScaleW, setFxBaseScaleW] = useState<number>(() => Math.max(16, canvasWidth));
  const [fxBaseScaleH, setFxBaseScaleH] = useState<number>(() => Math.max(16, canvasHeight));
  const [fxSmartMode, setFxSmartMode] = useState<SmartCanvasMode>('smart');
  const [fxShowBoundsOverlay, setFxShowBoundsOverlay] = useState<boolean>(false);

  const pixelFxCatalog = useMemo(() => getMergedPixelFxCatalog(), [isOpen]);

  // Persist manual editor tool preferences across close/reopen
  useEffect(() => {
    try {
      const next: ManualEditorPrefs = {
        paintTool,
        paintColor,
        paintSize,
        fillMode,
        fillTolerance,
        previewZoomFit,
        previewZoomPct,
        floatingManualHudOpen,
      };
      localStorage.setItem(MANUAL_PREFS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }, [paintTool, paintColor, paintSize, fillMode, fillTolerance, previewZoomFit, previewZoomPct, floatingManualHudOpen]);

  // Sync on open
  useEffect(() => {
    if (!isOpen) return;
    const resolved = resolveTabAndSubViews(initialTab);
    setActiveTab(resolved.coreTab);
    if (resolved.librarySub) setLibrarySubView(resolved.librarySub);
    if (resolved.materialsSub) setMaterialsSubView(resolved.materialsSub);
    if (resolved.componentsSub) setComponentsSubView(resolved.componentsSub);
    if (resolved.particlesSub) setParticlesSubView(resolved.particlesSub);
    if (resolved.animationSub) setAnimationSubView(resolved.animationSub);
    if (resolved.exportSub) setExportSubView(resolved.exportSub);

    if (initialTab === 'generator' || initialTab === 'editor') setLastProceduralSource('editor');
    else if (initialTab === 'pixelfx') setLastProceduralSource('pixelfx');
    else if (initialTab === 'aura') setLastProceduralSource('aura');
    else if (initialTab === 'particles') setLastProceduralSource('particles');
    else if (initialTab === 'rocks') setLastProceduralSource('rocks');
    else if (initialTab === 'smears') setLastProceduralSource('smears');
    else if (initialTab === 'fluids') setLastProceduralSource('fluids');
    else if (initialTab === 'lab' || initialTab === 'builder') setLastProceduralSource('builder');

    setLibraryPresets(loadFxLibraryV2());
    setComponentLibrary(loadFxComponentLibrary());
    setFavorites(loadFxFavorites());
    setRecents(loadFxRecents());
    setPreviewFrameIdx(0);
    setManualSelection(null);
    setSelectionDraft(null);
    setPanOffset({ x: 0, y: 0 });
    setPanMode(false);
    isPaintingRef.current = false;
    moveDragRef.current = null;
    const baseW = Math.max(16, canvasWidth);
    const baseH = Math.max(16, canvasHeight);
    setFxCanvasW(baseW);
    setFxCanvasH(baseH);
    setFxBaseScaleW(baseW);
    setFxBaseScaleH(baseH);
    setGuidedAiForm((prev) => ({ ...prev, resolution: canvasWidth }));
    setAiStatusMsg(null);
    if (initialRecipe) {
      loadRecipeIntoWorkspace(initialRecipe);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialTab, initialRecipe]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const target = e.target instanceof HTMLElement ? e.target : null;
        if (
          target?.isContentEditable ||
          ['INPUT', 'TEXTAREA', 'SELECT'].includes(target?.tagName || '')
        ) {
          target?.blur();
          return;
        }
        e.preventDefault();
        if (selectionDraft) {
          setSelectionDraft(null);
          isPaintingRef.current = false;
          return;
        }
        if (manualSelection?.active) {
          setManualSelection(null);
          return;
        }
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose, selectionDraft, manualSelection]);

  const loadRecipeIntoWorkspace = useCallback(
    (rec: EditableFxRecipe, stayOnCurrentTab: boolean = false) => {
      setEffectName(rec.name || 'Efecto FX');
      setEffectOrigin(rec.origin || 'preset');
      setPreviewFrameIdx(0);
      setManualSelection(null);
      setSelectionDraft(null);
      setOverlayComponentsOverActiveFx(false);
      setBaseGuide(rec.baseGuide ? { ...DEFAULT_FX_BASE_GUIDE, ...rec.baseGuide } : DEFAULT_FX_BASE_GUIDE);
      setMorphology(rec.morphology ? { ...DEFAULT_FX_MORPHOLOGY, ...rec.morphology } : DEFAULT_FX_MORPHOLOGY);
      setDeformers(rec.deformers ? { ...DEFAULT_FX_DEFORMERS, ...rec.deformers } : DEFAULT_FX_DEFORMERS);
      setMovementConfig(
        rec.movementConfig ? { ...DEFAULT_FX_MOVEMENT, ...rec.movementConfig } : DEFAULT_FX_MOVEMENT
      );
      const baseComposer = createDefaultMaterialComposer();
      setMaterialComposer(
        rec.materialComposer
          ? {
              ...baseComposer,
              ...rec.materialComposer,
              constructorMode: Boolean(rec.materialComposer.constructorMode),
              palettePolicy:
                rec.materialComposer.palettePolicy || rec.palettePolicy || createDefaultPalettePolicy(),
            }
          : {
              ...baseComposer,
              constructorMode: false,
              palettePolicy: rec.palettePolicy || createDefaultPalettePolicy(),
            }
      );
      if (rec.materialProfile) {
        setSelectedMaterialId(String(rec.materialProfile.id));
        setMaterials((prev) =>
          prev.some((m) => m.id === rec.materialProfile!.id)
            ? prev.map((m) => (m.id === rec.materialProfile!.id ? rec.materialProfile! : m))
            : [rec.materialProfile!, ...prev]
        );
      }

      if (rec.customFrames && rec.customFrames.length > 0) {
        const fw = Math.max(16, rec.customFrames[0]?.[0]?.length || canvasWidth);
        const fh = Math.max(16, rec.customFrames[0]?.length || canvasHeight);
        setFxCanvasW(fw);
        setFxCanvasH(fh);
        setFxBaseScaleW(fw);
        setFxBaseScaleH(fh);
        setEditableFrames(rec.customFrames.map((f) => resizeFxGridNearest(f, fw, fh)));
        setFrameByFrameActive(true);
        setFloatingManualHudOpen(true);
        setIsPlaying(false);
        setSequenceFrameCount(rec.customFrames.length);
        if (!stayOnCurrentTab) {
          if (rec.source === 'imported') {
            setLibrarySubView('import');
            setActiveTab('library');
          } else {
            setAnimationSubView('timeline');
            setActiveTab('animation');
          }
        }
        return;
      }

      setEditableFrames(null);
      setFrameByFrameActive(false);

      if (rec.source === 'aura' && rec.auraConfig) {
        setAuraConfig(rec.auraConfig);
        setSequenceFrameCount(rec.labFrameCount || 8);
        setOutputLayerMode(rec.labLayerMode || 'per_component');
        setSingleBlendMode(rec.auraConfig.showCoreEnergy ? 'screen' : 'normal');
        setLastProceduralSource('aura');
        if (!stayOnCurrentTab) {
          setComponentsSubView('aura');
          setActiveTab('components');
        }
      } else if (rec.source === 'lab' && rec.labModules) {
        setLabModules(rec.labModules.map((m) => ({ ...m })));
        setSelectedModuleId(rec.labModules[0]?.id || '');
        setSequenceFrameCount(rec.labFrameCount || 8);
        setOutputLayerMode(rec.labLayerMode || 'per_component');
        setSingleBlendMode('normal');
        setLastProceduralSource('builder');
        if (!stayOnCurrentTab) {
          setComponentsSubView('combiner');
          setActiveTab('components');
        }
      } else if (rec.source === 'particles' && rec.particleConfig) {
        setParticleConfig(rec.particleConfig);
        setSequenceFrameCount(rec.labFrameCount || 8);
        setSingleBlendMode('screen');
        setLastProceduralSource('particles');
        if (!stayOnCurrentTab) {
          setParticlesSubView('particles');
          setActiveTab('particles');
        }
      } else if (rec.source === 'rocks' && rec.rockPieces) {
        setRockPieces(rec.rockPieces.map((p) => ({ ...p })));
        setRockClusters((rec.rockClusters || DEFAULT_ROCK_CLUSTERS).map((c) => ({ ...c })));
        setSelectedPieceId(rec.rockPieces[0]?.id || '');
        setSelectedClusterId((rec.rockClusters || DEFAULT_ROCK_CLUSTERS)[0]?.id || '');
        setSequenceFrameCount(rec.labFrameCount || 6);
        setSingleBlendMode('normal');
        setLastProceduralSource('rocks');
        if (!stayOnCurrentTab) {
          setParticlesSubView('rocks');
          setActiveTab('particles');
        }
      } else if (rec.source === 'smears' && rec.smearConfig) {
        setSmearConfig(rec.smearConfig);
        setSequenceFrameCount(rec.labFrameCount || 6);
        setSingleBlendMode('screen');
        setLastProceduralSource('smears');
        if (!stayOnCurrentTab) {
          setAnimationSubView('smears');
          setActiveTab('animation');
        }
      } else if (rec.source === 'pixelfx' && rec.pixelFxConfig) {
        setPixelFxConfig(rec.pixelFxConfig);
        setSequenceFrameCount(rec.labFrameCount || 10);
        setOutputLayerMode(rec.labLayerMode || 'per_component');
        setSingleBlendMode('screen');
        setLastProceduralSource('pixelfx');
        if (!stayOnCurrentTab) {
          setLibrarySubView('pixelfx');
          setActiveTab('library');
        }
      } else if (rec.source === 'fluids' && rec.fluidConfig) {
        setFluidConfig(rec.fluidConfig);
        setSequenceFrameCount(rec.labFrameCount || 8);
        setSingleBlendMode('normal');
        setLastProceduralSource('fluids');
        if (!stayOnCurrentTab) setActiveTab('fluids');
      } else if (rec.generatorConfig) {
        setGenConfig(rec.generatorConfig);
        setSequenceFrameCount(rec.generatorConfig.frameCount || 8);
        setOutputLayerMode(rec.generatorConfig.layerMode || 'per_component');
        setSingleBlendMode(
          rec.generatorConfig.effectType === 'smoke' ||
            rec.generatorConfig.effectType === 'earth' ||
            rec.generatorConfig.effectType === 'rocks_fx' ||
            rec.generatorConfig.effectType === 'debris_fx'
            ? 'normal'
            : 'screen'
        );
        setLastProceduralSource('editor');
        if (!stayOnCurrentTab) {
          setLibrarySubView('free');
          setActiveTab('library');
        }
      }
      setRecents(
        recordFxRecent({
          id: `lib:${rec.id}`,
          name: rec.name || 'Efecto FX',
          source: rec.source === 'pixelfx' ? 'pixelfx' : 'local',
          category: String(rec.source || 'fx'),
        })
      );
    },
    [canvasWidth, canvasHeight]
  );

  const handleToggleFavoriteId = useCallback((favId: string) => {
    setFavorites(toggleFxFavorite(favId));
  }, []);

  const handleSelectPixelFxEntry = useCallback(
    (entry: PixelFxCatalogEntry, action: 'preview' | 'import' = 'preview') => {
      const rec = convertPixelFxEntryToRecipe(entry, {
        engineMode: pixelFxConfig.engineMode,
        autoExpandCanvas: pixelFxConfig.autoExpandCanvas ?? true,
        palettePolicy: materialComposer.palettePolicy,
      });
      setEditableFrames(null);
      setFrameByFrameActive(false);
      setManualSelection(null);
      setSelectionDraft(null);
      setPixelFxConfig(rec.pixelFxConfig!);
      setSequenceFrameCount(Math.min(24, Math.max(4, entry.frameCount)));
      setPreviewFps(Math.min(24, Math.max(8, entry.fps)));
      setPreviewFrameIdx(0);
      setEffectName(entry.name);
      setEffectOrigin('preset');
      setLastProceduralSource('pixelfx');
      setMaterialComposer((prev) => ({
        ...prev,
        constructorMode: false,
        restyleBaseMaterial: false,
        palettePolicy: {
          ...(prev.palettePolicy || createDefaultPalettePolicy()),
          originalPalette: entry.defaultPalette,
        },
      }));
      setRecents(
        recordFxRecent({
          id: `pfx:${entry.id}`,
          name: entry.name,
          source: 'pixelfx',
          category: entry.unifiedCategory,
        })
      );
      if (action === 'import') {
        onShowToast?.(`"${entry.name}" importado y desbloqueado para edición completa en FX Lab.`);
      }
    },
    [pixelFxConfig.engineMode, pixelFxConfig.autoExpandCanvas, materialComposer.palettePolicy, onShowToast]
  );

  const handleOpenAssetForEditing = useCallback(
    (asset: AssetLibraryItem) => {
      const assetFrames =
        asset.frames && asset.frames.length > 0
          ? asset.frames.map((f) => cloneFxGrid(f.pixels))
          : [cloneFxGrid(asset.pixels)];
      const fw = Math.max(16, assetFrames[0]?.[0]?.length || asset.width || fxCanvasW);
      const fh = Math.max(16, assetFrames[0]?.length || asset.height || fxCanvasH);
      setFxCanvasW(fw);
      setFxCanvasH(fh);
      setFxBaseScaleW(fw);
      setFxBaseScaleH(fh);
      setEditableFrames(assetFrames);
      setFrameByFrameActive(true);
      setFloatingManualHudOpen(true);
      setManualSelection(null);
      setSelectionDraft(null);
      setMaterialComposer((p) => ({
        ...p,
        constructorMode: false,
        restyleBaseMaterial: false,
      }));
      setIsPlaying(false);
      setSequenceFrameCount(assetFrames.length);
      setPreviewFrameIdx(0);
      setEffectName(asset.name);
      setEffectOrigin('modified');
      setRecents(
        recordFxRecent({
          id: `asset:${asset.id}`,
          name: asset.name,
          source: 'local',
          category: 'Proyecto',
        })
      );
      setAnimationSubView('timeline');
      setActiveTab('animation');
      onShowToast?.(`Asset "${asset.name}" abierto en el Editor Manual & Animación FX.`);
    },
    [fxCanvasW, fxCanvasH, onShowToast]
  );

  const handleOpenRecentEntry = useCallback(
    (recent: FxRecentEntry) => {
      if (recent.id.startsWith('pfx:')) {
        const pfxId = recent.id.slice(4);
        const found = pixelFxCatalog.find((e) => e.id === pfxId);
        if (found) {
          handleSelectPixelFxEntry(found, 'preview');
          setActiveTab('shape');
          return;
        }
      }
      if (recent.id.startsWith('lib:')) {
        const libId = recent.id.slice(4);
        const found = libraryPresets.find((p) => p.id === libId);
        if (found) {
          loadRecipeIntoWorkspace(found.recipe);
          return;
        }
      }
      if (recent.id.startsWith('asset:')) {
        const assetId = recent.id.slice(6);
        const found = personalAssets.find((a) => a.id === assetId);
        if (found) {
          handleOpenAssetForEditing(found);
          return;
        }
      }
      if (recent.id.startsWith('starter:')) {
        const sid = recent.id.slice(8) as QuickFxStarterId;
        const foundPfx = pixelFxCatalog.find((e) => e.id === sid);
        if (foundPfx) handleSelectPixelFxEntry(foundPfx, 'preview');
      }
    },
    [pixelFxCatalog, libraryPresets, personalAssets, handleSelectPixelFxEntry, loadRecipeIntoWorkspace, handleOpenAssetForEditing]
  );

  const handleQuickStart = useCallback(
    (starterId: QuickFxStarterId) => {
      setEditableFrames(null);
      setFrameByFrameActive(false);
      setManualSelection(null);
      setSelectionDraft(null);
      setOverlayComponentsOverActiveFx(false);
      setMaterialComposer((prev) => ({
        ...prev,
        constructorMode: false,
        restyleBaseMaterial: false,
      }));

      const starterLabel = QUICK_FX_STARTERS.find((s) => s.id === starterId)?.label || starterId;

      if (starterId === 'agua') {
        const waterPreset = FLUID_TYPE_PRESETS.find((f) => f.id === 'water') || FLUID_TYPE_PRESETS[0];
        setLastProceduralSource('fluids');
        setFluidLiveRunning(true);
        setFluidConfig((p) => ({
          ...p,
          fluidType: 'water',
          ...waterPreset.defaults,
        }));
        setEffectName('Fluido · Agua');
        setEffectOrigin('manual');
        setSingleBlendMode('normal');
        setActiveTab('fluids');
      } else if (starterId === 'aura') {
        setLastProceduralSource('aura');
        setAuraConfig({ ...DEFAULT_AURA_CONFIG });
        setSequenceFrameCount(8);
        setEffectName('Aura de Energía');
        setEffectOrigin('manual');
        setSingleBlendMode('screen');
        setComponentsSubView('aura');
        setActiveTab('components');
      } else {
        const pfxIdMap: Record<string, string> = {
          energia: 'energy/energy-orb',
          electricidad: 'electricity/lightning-arc',
          fuego: 'fire/flame-burst',
          hielo: 'ice/frost-blast',
          plasma: 'plasma/plasma-orb',
          explosion: 'explosions/big-explosion',
          impacto: 'impact/hit-spark',
          proyectil: 'projectiles/energy-bolt',
          humo: 'smoke/smoke-puff',
        };
        const wanted = pfxIdMap[starterId];
        const pfxMatch =
          pixelFxCatalog.find((e) => e.id === wanted) ||
          pixelFxCatalog.find((e) =>
            e.name.toLowerCase().includes(starterLabel.toLowerCase()) ||
            e.unifiedCategory.toLowerCase().includes(starterLabel.toLowerCase())
          );
        if (pfxMatch) {
          handleSelectPixelFxEntry(pfxMatch, 'preview');
          setActiveTab('shape');
        } else {
          const typeMap: Record<string, FxEffectType> = {
            energia: 'ki',
            electricidad: 'electricity',
            fuego: 'fire',
            hielo: 'ice',
            plasma: 'plasma',
            explosion: 'explosion',
            impacto: 'impact',
            proyectil: 'energy',
            humo: 'smoke',
          };
          const fxType = typeMap[starterId] || 'ki';
          const meta = FX_EFFECT_TYPES.find((t) => t.id === fxType);
          setLastProceduralSource('editor');
          setGenConfig((p) => ({
            ...p,
            effectType: fxType,
            shape: meta?.defaultShape || p.shape,
            direction: meta?.defaultDirection || p.direction,
          }));
          setEffectName(`FX · ${starterLabel}`);
          setEffectOrigin('manual');
          setActiveTab('shape');
        }
      }

      setRecents(
        recordFxRecent({
          id: `starter:${starterId}`,
          name: starterLabel,
          source: 'quick',
          category: 'Inicio rápido',
        })
      );
      onShowToast?.(`"${starterLabel}" cargado. Ajusta Forma, Paleta, Materiales o Componentes de forma independiente.`);
    },
    [pixelFxCatalog, handleSelectPixelFxEntry, onShowToast]
  );

  // =========================================================
  // REAL-TIME FLUID SIMULATION LOOP (CONTINUOUS + ADAPTIVE EXPANSION)
  // =========================================================
  // Non-destructive editing: navigating between Materiales, Componentes, Iluminación,
  // Paletas, Animación, Exportación, etc. keeps the current active effect intact!
  const effectiveSource: ProceduralSourceTab = lastProceduralSource;

  const fluidConfigRef = useRef<FxFluidConfig>(fluidConfig);
  fluidConfigRef.current = fluidConfig;

  const fluidInitKey = `${fluidConfig.fluidType}::${fluidConfig.emitterMode}::${fluidConfig.seed}`;
  const lastFluidInitKeyRef = useRef<string>('');

  // Create or smoothly resize live fluid simulation WITHOUT wiping live momentum on slider edits
  useEffect(() => {
    if (!isOpen || effectiveSource !== 'fluids' || editableFrames) return;
    if (!fluidSimRef.current || lastFluidInitKeyRef.current !== fluidInitKey) {
      lastFluidInitKeyRef.current = fluidInitKey;
      fluidSimRef.current = createFluidSimState(fluidConfigRef.current, fxCanvasW, fxCanvasH);
      setFluidLiveGrid(renderFluidStateToGrid(fluidSimRef.current, fluidConfigRef.current));
      return;
    }
    if (fluidSimRef.current.width !== fxCanvasW || fluidSimRef.current.height !== fxCanvasH) {
      resizeFluidSimState(fluidSimRef.current, fxCanvasW, fxCanvasH);
      setFluidLiveGrid(renderFluidStateToGrid(fluidSimRef.current, fluidConfigRef.current));
    }
  }, [isOpen, effectiveSource, fluidInitKey, fxCanvasW, fxCanvasH, editableFrames]);

  useEffect(() => {
    if (
      !isOpen ||
      effectiveSource !== 'fluids' ||
      !fluidLiveRunning ||
      movementConfig.lockMovement ||
      editableFrames
    ) {
      return;
    }
    const baseMs = Math.max(45, Math.round(1000 / Math.max(4, previewFps)));
    const intervalMs = performanceMode === 'performance' ? Math.max(140, baseMs * 2) : baseMs;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      const cfgNow = fluidConfigRef.current;
      if (!fluidSimRef.current) {
        fluidSimRef.current = createFluidSimState(cfgNow, fxCanvasW, fxCanvasH);
      }
      const adaptiveOn =
        fxSmartMode === 'smart' || fxSmartMode === 'adaptive' || fxSmartMode === 'infinite';
      stepFluidSimulation(fluidSimRef.current, cfgNow, adaptiveOn);

      if (adaptiveOn) {
        const growth = checkFluidNeedsExpansion(fluidSimRef.current, cfgNow);
        const cap = fxSmartMode === 'infinite' ? 320 : Math.min(256, Math.max(fxBaseScaleW + 144, 160));
        const curW = fluidSimRef.current.width;
        const curH = fluidSimRef.current.height;
        const nextW = growth.growX && curW < cap ? Math.min(cap, curW + 16) : curW;
        const nextH = growth.growY && curH < cap ? Math.min(cap, curH + 16) : curH;
        if (nextW !== curW || nextH !== curH) {
          resizeFluidSimState(fluidSimRef.current, nextW, nextH);
          setFxCanvasW(nextW);
          setFxCanvasH(nextH);
        }
      }

      setFluidLiveGrid(renderFluidStateToGrid(fluidSimRef.current, cfgNow));
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [
    isOpen,
    effectiveSource,
    fluidLiveRunning,
    movementConfig.lockMovement,
    previewFps,
    fxCanvasW,
    fxCanvasH,
    fxBaseScaleW,
    fxSmartMode,
    editableFrames,
    performanceMode,
  ]);

  // =========================================================
  // PROCEDURAL PREVIEW SYNTHESIS (LAZY + NON-CLIPPING HEADROOM)
  // =========================================================
  const smartHeadroomOn =
    fxSmartMode === 'smart' || fxSmartMode === 'adaptive' || fxSmartMode === 'infinite';

  const auraNeedsPad =
    effectiveSource === 'aura' &&
    smartHeadroomOn &&
    (auraConfig.height > 102 ||
      auraConfig.bottomWidth > 102 ||
      auraConfig.midWidth > 102 ||
      auraConfig.topWidth > 102);

  const synthW = smartHeadroomOn
    ? Math.max(fxCanvasW, auraNeedsPad ? Math.round(fxBaseScaleW * 1.45) : fxBaseScaleW)
    : fxBaseScaleW;
  const synthH = smartHeadroomOn
    ? Math.max(fxCanvasH, auraNeedsPad ? Math.round(fxBaseScaleH * 1.45) : fxBaseScaleH)
    : fxBaseScaleH;

  const builderSynth = useMemo(
    () =>
      isOpen && (effectiveSource === 'builder' || overlayComponentsOverActiveFx)
        ? synthesizeEnhancedLabFrames(labModules, sequenceFrameCount, synthW, synthH)
        : [],
    [isOpen, effectiveSource, overlayComponentsOverActiveFx, labModules, sequenceFrameCount, synthW, synthH]
  );

  const auraSynth = useMemo(
    () =>
      isOpen && effectiveSource === 'aura'
        ? synthesizeAuraFrames(auraConfig, sequenceFrameCount, synthW, synthH)
        : [],
    [isOpen, effectiveSource, auraConfig, sequenceFrameCount, synthW, synthH]
  );

  const editorSynth = useMemo(
    () =>
      isOpen && effectiveSource === 'editor'
        ? synthesizeFxFrames(
            { ...genConfig, frameCount: sequenceFrameCount, animated: sequenceFrameCount > 1 },
            synthW,
            synthH
          )
        : { frames: [], summary: '' },
    [isOpen, effectiveSource, genConfig, sequenceFrameCount, synthW, synthH]
  );

  const particleFrames = useMemo(
    () =>
      isOpen && effectiveSource === 'particles'
        ? synthesizeParticleFrames(particleConfig, sequenceFrameCount, synthW, synthH)
        : [],
    [isOpen, effectiveSource, particleConfig, sequenceFrameCount, synthW, synthH]
  );

  const rocksFrames = useMemo(
    () =>
      isOpen && effectiveSource === 'rocks'
        ? synthesizeRocksFrames(rockPieces, rockClusters, sequenceFrameCount, synthW, synthH)
        : [],
    [isOpen, effectiveSource, rockPieces, rockClusters, sequenceFrameCount, synthW, synthH]
  );

  const smearFrames = useMemo(
    () =>
      isOpen && effectiveSource === 'smears'
        ? synthesizeSmearFrames(smearConfig, sequenceFrameCount, synthW, synthH)
        : [],
    [isOpen, effectiveSource, smearConfig, sequenceFrameCount, synthW, synthH]
  );

  const pixelFxSynth = useMemo(
    () =>
      isOpen && effectiveSource === 'pixelfx'
        ? bakePixelFxEffectToFrames({
            effectId: pixelFxConfig.effectId,
            frameCount: sequenceFrameCount,
            targetWidth: fxBaseScaleW,
            targetHeight: fxBaseScaleH,
            scalePct: pixelFxConfig.scalePct ?? 100,
            seed: pixelFxConfig.seed,
            palette: pixelFxConfig.palette,
            lightStrength: pixelFxConfig.lightStrength ?? 1,
            flip: Boolean(pixelFxConfig.flip),
            angleDeg: pixelFxConfig.angleDeg ?? 0,
            speedMultiplier: pixelFxConfig.speedMultiplier ?? 1,
            autoExpandCanvas:
              (pixelFxConfig.autoExpandCanvas ?? true) || smartHeadroomOn,
            engineMode: pixelFxConfig.engineMode || 'auto',
            palettePolicy: materialComposer.palettePolicy,
            studioPalettes,
            fallbackActivePalette: activePaletteColors,
          })
        : null,
    [
      isOpen,
      effectiveSource,
      pixelFxConfig,
      sequenceFrameCount,
      fxBaseScaleW,
      fxBaseScaleH,
      smartHeadroomOn,
      materialComposer.palettePolicy,
      studioPalettes,
      activePaletteColors,
    ]
  );

  // Synchronize internal canvas dimensions with auto-expanded PixelFX or enlarged synth bounds
  useEffect(() => {
    if (!isOpen || editableFrames || !smartHeadroomOn) return;
    if (effectiveSource === 'pixelfx' && pixelFxSynth) {
      if (pixelFxSynth.width > fxCanvasW || pixelFxSynth.height > fxCanvasH) {
        setFxCanvasW(Math.max(fxCanvasW, pixelFxSynth.width));
        setFxCanvasH(Math.max(fxCanvasH, pixelFxSynth.height));
      }
      return;
    }
    if (synthW > fxCanvasW || synthH > fxCanvasH) {
      setFxCanvasW(Math.max(fxCanvasW, synthW));
      setFxCanvasH(Math.max(fxCanvasH, synthH));
    }
  }, [isOpen, editableFrames, smartHeadroomOn, effectiveSource, pixelFxSynth, synthW, synthH, fxCanvasW, fxCanvasH]);

  const baseGuideGrid = useMemo(() => {
    if (!isOpen || !baseGuide.enabled) return null;
    const raw = synthesizeFxBaseGuide(baseGuide, fxBaseScaleW, fxBaseScaleH);
    return fxCanvasW === fxBaseScaleW && fxCanvasH === fxBaseScaleH
      ? raw
      : resizePixelGridCentered(raw, fxCanvasW, fxCanvasH);
  }, [isOpen, baseGuide, fxBaseScaleW, fxBaseScaleH, fxCanvasW, fxCanvasH]);

  const morphActive = isMorphologyActive(morphology);
  const effectiveDeformers = useMemo<FxDeformerConfig>(
    () =>
      movementConfig.lockMovement
        ? {
            ...deformers,
            vibration: 0,
            flow: 0,
            turbulence: 0,
            wave: 0,
            distortion: 0,
            organicMode: false,
          }
        : deformers,
    [deformers, movementConfig.lockMovement]
  );
  const deformActive = isDeformersActive(effectiveDeformers);
  const effectiveComposer = useMemo<FxMaterialComposerConfig>(
    () =>
      movementConfig.lockMovement
        ? {
            ...materialComposer,
            organicMode: false,
            energy: {
              ...materialComposer.energy,
              vibration: 0,
              turbulence: 0,
            },
          }
        : materialComposer,
    [materialComposer, movementConfig.lockMovement]
  );

  const rawSequenceFrames: (string | null)[][][] = useMemo(() => {
    if (!isOpen) return [];
    let baseList: (string | null)[][][];
    if (editableFrames && editableFrames.length > 0) {
      baseList = editableFrames;
    } else if (effectiveSource === 'pixelfx' && pixelFxSynth) {
      baseList = pixelFxSynth.frames;
    } else if (effectiveSource === 'aura') baseList = auraSynth.map((f) => f.merged);
    else if (effectiveSource === 'builder') baseList = builderSynth.map((f) => f.merged);
    else if (effectiveSource === 'particles') baseList = particleFrames;
    else if (effectiveSource === 'rocks') baseList = rocksFrames;
    else if (effectiveSource === 'smears') baseList = smearFrames;
    else if (effectiveSource === 'fluids') baseList = [fluidLiveGrid];
    else baseList = editorSynth.frames.map((f) => f.merged);

    const normalized = baseList.map((g) => {
      const bw = g[0]?.length || fxCanvasW;
      const bh = g.length || fxCanvasH;
      return bw === fxCanvasW && bh === fxCanvasH
        ? g
        : resizePixelGridCentered(g, fxCanvasW, fxCanvasH);
    });

    // Non-destructive additive overlay of independent Componentes atop any active FX (including PixelFX)
    if (
      overlayComponentsOverActiveFx &&
      effectiveSource !== 'builder' &&
      !editableFrames &&
      builderSynth.length > 0
    ) {
      return normalized.map((baseGrid, idx) => {
        const compRaw = builderSynth[idx % builderSynth.length]?.merged;
        if (!compRaw) return baseGrid;
        const compResized =
          (compRaw[0]?.length || 0) === fxCanvasW && compRaw.length === fxCanvasH
            ? compRaw
            : resizePixelGridCentered(compRaw, fxCanvasW, fxCanvasH);
        const out = baseGrid.map((r) => [...r]);
        for (let y = 0; y < fxCanvasH; y++) {
          for (let x = 0; x < fxCanvasW; x++) {
            const px = compResized[y]?.[x];
            if (px) out[y][x] = px;
          }
        }
        return out;
      });
    }

    return normalized;
  }, [
    isOpen,
    editableFrames,
    effectiveSource,
    overlayComponentsOverActiveFx,
    pixelFxSynth,
    auraSynth,
    builderSynth,
    particleFrames,
    rocksFrames,
    smearFrames,
    fluidLiveGrid,
    editorSynth,
    fxCanvasW,
    fxCanvasH,
  ]);

  const selectedMaterial = useMemo(
    () =>
      materials.find((m) => m.id === selectedMaterialId) ||
      materials.find((m) => m.id === materialComposer.materialId) ||
      materials[0],
    [materials, selectedMaterialId, materialComposer.materialId]
  );

  const motionIndicators = useMemo(
    () =>
      detectActiveMotionIndicators({
        movementConfig,
        deformers,
        auraConfig,
        fluidConfig,
        genConfig,
        composer: materialComposer,
        effectiveSource,
      }),
    [movementConfig, deformers, auraConfig, fluidConfig, genConfig, materialComposer, effectiveSource]
  );

  const activeSequenceFrames: (string | null)[][][] = useMemo(() => {
    if (!isOpen) return [];
    const composerOn = materialComposer.enabled;
    const isFluidLive = effectiveSource === 'fluids' && !editableFrames;
    const palPolicy = materialComposer.palettePolicy;
    const conserveFrame = (
      grid: (string | null)[][],
      sourceForPalette: (string | null)[][]
    ): (string | null)[][] => {
      const resolved = resolveEffectiveFxPalette({
        policy: palPolicy,
        sourceGrid: sourceForPalette,
        materialPalette: selectedMaterial.palette,
        studioPalettes,
        fallbackActivePalette: activePaletteColors,
      });
      if (!resolved.active) return grid;
      return applyPaletteConservationToGrid(grid, resolved.palette, resolved.effectiveMode);
    };

    let baseProcessedFrames: (string | null)[][][];

    // Constructor Mode builds geometry from fxBaseScaleW x fxBaseScaleH, then pads to fxCanvasW x fxCanvasH
    // so smart canvas margins expand naturally without causing runaway feedback loops.
    if (composerOn && materialComposer.constructorMode && !editableFrames) {
      const count = Math.max(1, sequenceFrameCount);
      baseProcessedFrames = Array.from({ length: count }, (_, idx) => {
        const res = runMaterialFxPipelineOnGrid(
          null,
          effectiveComposer,
          selectedMaterial,
          morphology,
          effectiveDeformers,
          fxBaseScaleW,
          fxBaseScaleH,
          count === 1 ? 0.25 : idx / count,
          studioPalettes,
          activePaletteColors,
          fxEditScope
        );
        return fxCanvasW === fxBaseScaleW && fxCanvasH === fxBaseScaleH
          ? res
          : resizePixelGridCentered(res, fxCanvasW, fxCanvasH);
      });
    } else if (composerOn && !isFluidLive) {
      const total = Math.max(1, rawSequenceFrames.length);
      baseProcessedFrames = rawSequenceFrames.map((grid, idx) =>
        runMaterialFxPipelineOnGrid(
          grid,
          effectiveComposer,
          selectedMaterial,
          morphology,
          effectiveDeformers,
          fxCanvasW,
          fxCanvasH,
          total === 1 ? 0.25 : idx / total,
          studioPalettes,
          activePaletteColors,
          fxEditScope
        )
      );
    } else {
      const total = Math.max(1, rawSequenceFrames.length);
      const applyMorph = fxEditScope !== 'palette_only' && (morphActive || deformActive);
      const deformedFrames = !applyMorph
        ? rawSequenceFrames
        : rawSequenceFrames.map((grid, idx) =>
            applyMorphologyAndDeformersToGrid(grid, morphology, effectiveDeformers, idx / total)
          );

      const policyActive = Boolean(
        fxEditScope !== 'morphology_only' &&
          palPolicy &&
          (palPolicy.conserveCurrentPalette || palPolicy.inheritProjectPalette || palPolicy.mode !== 'free')
      );
      baseProcessedFrames = !policyActive
        ? deformedFrames
        : deformedFrames.map((grid, idx) => conserveFrame(grid, rawSequenceFrames[idx] || grid));
    }

    return applyMovementConfigToSequence(baseProcessedFrames, movementConfig);
  }, [
    isOpen,
    rawSequenceFrames,
    morphActive,
    deformActive,
    morphology,
    effectiveDeformers,
    movementConfig,
    materialComposer,
    effectiveComposer,
    selectedMaterial,
    studioPalettes,
    activePaletteColors,
    effectiveSource,
    editableFrames,
    sequenceFrameCount,
    fxBaseScaleW,
    fxBaseScaleH,
    fxCanvasW,
    fxCanvasH,
    fxEditScope,
  ]);

  const fxMetrics = useMemo(
    () => measureSequenceBounds(activeSequenceFrames, 2),
    [activeSequenceFrames]
  );

  const lastCapturedSourceKeyRef = useRef<string>('');
  const lastTrackedModKeyRef = useRef<string>('');

  // Automatically capture "Paleta Original" whenever opening modal or switching FX source
  useEffect(() => {
    if (!isOpen) {
      lastCapturedSourceKeyRef.current = '';
      lastTrackedModKeyRef.current = '';
      return;
    }
    const isCtor = materialComposer.constructorMode;
    const sourceKey = `${effectiveSource}::${isCtor ? selectedMaterial.id : 'fx'}::${editableFrames ? 'edit' : 'proc'}`;
    if (lastCapturedSourceKeyRef.current === sourceKey) return;

    const extracted = isCtor
      ? [...selectedMaterial.palette]
      : extractSequencePalette(rawSequenceFrames, 24);
    if (extracted.length === 0) return;

    lastCapturedSourceKeyRef.current = sourceKey;
    const origEntry = buildPaletteHistoryEntry('original', 'Paleta Original', extracted, 'adapt');
    lastTrackedModKeyRef.current = extracted.join(',');

    setMaterialComposer((prev) => {
      const curPol = prev.palettePolicy || createDefaultPalettePolicy();
      const existingVars = (curPol.paletteHistory || []).filter((h) => h.kind === 'variation');
      return {
        ...prev,
        palettePolicy: {
          ...curPol,
          originalPalette: extracted,
          paletteHistory: [origEntry, ...existingVars],
          activeHistoryId: origEntry.id,
        },
      };
    });
  }, [isOpen, effectiveSource, materialComposer.constructorMode, selectedMaterial.id, selectedMaterial.palette, rawSequenceFrames, editableFrames]);

  // Track "Paleta Modificada" automatically when modifiers / material palette change the rendered colors
  useEffect(() => {
    if (!isOpen || activeSequenceFrames.length === 0) return;
    const curPol = materialComposer.palettePolicy || createDefaultPalettePolicy();
    const orig = curPol.originalPalette || [];
    if (orig.length === 0) return;

    const currentPal = extractSequencePalette(activeSequenceFrames, 24);
    if (currentPal.length === 0) return;
    const modKey = currentPal.join(',');
    if (lastTrackedModKeyRef.current === modKey) return;
    lastTrackedModKeyRef.current = modKey;

    if (palettesEqual(currentPal, orig)) return;

    setMaterialComposer((prev) => {
      const pol = prev.palettePolicy || createDefaultPalettePolicy();
      const hist = pol.paletteHistory || [];
      const origEntry = hist.find((h) => h.kind === 'original');
      const vars = hist.filter((h) => h.kind === 'variation');
      const modEntry = buildPaletteHistoryEntry('modified', 'Última Paleta', currentPal, pol.mode);
      const nextHist = [...(origEntry ? [origEntry] : []), modEntry, ...vars].slice(0, 8);
      return {
        ...prev,
        palettePolicy: {
          ...pol,
          paletteHistory: nextHist,
          activeHistoryId: pol.mode === 'custom' ? pol.activeHistoryId : modEntry.id,
        },
      };
    });
  }, [isOpen, activeSequenceFrames, materialComposer.palettePolicy]);

  const handleRestoreOriginalPalette = useCallback(() => {
    const defaultMat = DEFAULT_FX_MATERIALS.find((m) => m.id === selectedMaterial.id);
    if (defaultMat) {
      setMaterials((prev) => prev.map((m) => (m.id === defaultMat.id ? { ...defaultMat } : m)));
    }
    setMaterialComposer((prev) => {
      const curPol = prev.palettePolicy || createDefaultPalettePolicy();
      const origColors =
        curPol.originalPalette && curPol.originalPalette.length > 0
          ? curPol.originalPalette
          : defaultMat?.palette || selectedMaterial.palette;
      const hist = curPol.paletteHistory || [];
      const origEntry =
        hist.find((h) => h.kind === 'original') ||
        buildPaletteHistoryEntry('original', 'Paleta Original', origColors, 'adapt');
      const vars = hist.filter((h) => h.kind === 'variation');
      const hasEnabledSurfaces = prev.surfaces.some((s) => s.enabled);
      const restoredMode = hasEnabledSurfaces ? 'strict' : 'adapt';
      lastTrackedModKeyRef.current = origColors.join(',');
      return {
        ...prev,
        restyleBaseMaterial: prev.constructorMode ? prev.restyleBaseMaterial : false,
        palettePolicy: {
          ...curPol,
          conserveCurrentPalette: true,
          inheritProjectPalette: false,
          mode: restoredMode,
          originalPalette: origColors,
          paletteHistory: [origEntry, ...vars],
          activeHistoryId: origEntry.id,
        },
      };
    });
    onShowToast?.('Paleta original del efecto restaurada.');
  }, [selectedMaterial, onShowToast]);

  const handleSavePaletteVariation = useCallback(
    (colors: string[]) => {
      if (!colors || colors.length === 0) return;
      const curPol = materialComposer.palettePolicy || createDefaultPalettePolicy();
      const hist = curPol.paletteHistory || [];
      const varCount = hist.filter((h) => h.kind === 'variation').length + 1;
      const entry = buildPaletteHistoryEntry('variation', `Variación ${varCount}`, colors, curPol.mode);
      setMaterialComposer((prev) => {
        const prevPol = prev.palettePolicy || createDefaultPalettePolicy();
        const prevHist = prevPol.paletteHistory || [];
        return {
          ...prev,
          palettePolicy: {
            ...prevPol,
            paletteHistory: [...prevHist, entry].slice(-8),
            activeHistoryId: entry.id,
          },
        };
      });
      onShowToast?.(`Variación ${varCount} guardada en el historial de paletas.`);
    },
    [materialComposer.palettePolicy, onShowToast]
  );

  const handleSelectPaletteHistoryEntry = useCallback(
    (entry: FxPaletteHistoryEntry) => {
      if (entry.kind === 'original') {
        handleRestoreOriginalPalette();
        return;
      }
      setMaterialComposer((prev) => {
        const curPol = prev.palettePolicy || createDefaultPalettePolicy();
        return {
          ...prev,
          palettePolicy: {
            ...curPol,
            conserveCurrentPalette: true,
            inheritProjectPalette: false,
            mode: 'custom',
            customSource: 'custom_list',
            customColors: entry.colors.slice(0, 12),
            activeHistoryId: entry.id,
          },
        };
      });
      onShowToast?.(`Historial aplicado: ${entry.label} (${entry.colors.length} colores).`);
    },
    [handleRestoreOriginalPalette, onShowToast]
  );

  const handleResizeFxWorkspace = useCallback(
    (nextW: number, nextH: number, keepBaseScale: boolean = false) => {
      const cap = fxSmartMode === 'infinite' ? 768 : 512;
      const cw = Math.max(16, Math.min(cap, Math.round(nextW)));
      const ch = Math.max(16, Math.min(cap, Math.round(nextH)));
      setFxCanvasW(cw);
      setFxCanvasH(ch);
      if (!keepBaseScale) {
        setFxBaseScaleW((prev) => (cw < prev ? cw : cw > prev && !editableFrames ? cw : prev));
        setFxBaseScaleH((prev) => (ch < prev ? ch : ch > prev && !editableFrames ? ch : prev));
      }
      if (editableFrames && editableFrames.length > 0) {
        setEditableFrames(editableFrames.map((f) => resizePixelGridCentered(f, cw, ch)));
      }
    },
    [fxSmartMode, editableFrames]
  );

  const handleFitFxToContent = useCallback(() => {
    if (editableFrames && editableFrames.length > 0) {
      const fitted = fitSequenceToContent(editableFrames, 4, 16);
      setEditableFrames(fitted.frames);
      setFxCanvasW(fitted.width);
      setFxCanvasH(fitted.height);
      setFxBaseScaleW(fitted.width);
      setFxBaseScaleH(fitted.height);
      onShowToast?.(`Lienzo FX ajustado al contenido (${fitted.width}×${fitted.height}px).`);
      return;
    }
    if (!fxMetrics.hasContent) return;
    const fitW = Math.max(16, fxMetrics.contentW + 8);
    const fitH = Math.max(16, fxMetrics.contentH + 8);
    setFxCanvasW(fitW);
    setFxCanvasH(fitH);
    setFxBaseScaleW((prev) => Math.min(prev, fitW));
    setFxBaseScaleH((prev) => Math.min(prev, fitH));
    onShowToast?.(`Lienzo FX ajustado al contenido (${fitW}×${fitH}px).`);
  }, [editableFrames, fxMetrics, onShowToast]);

  // Automatic Smart / Adaptive / Infinite Canvas Expansion when FX content touches workspace boundaries
  useEffect(() => {
    if (!isOpen) return;
    if (fxSmartMode !== 'smart' && fxSmartMode !== 'adaptive' && fxSmartMode !== 'infinite') return;
    if (effectiveSource === 'fluids' && !editableFrames) return;
    const maxCap = fxSmartMode === 'infinite' ? 512 : Math.min(384, fxBaseScaleW + 160);
    const next = computeSmartExpansionTarget(fxMetrics, fxSmartMode, 16, maxCap);
    if (!next) return;
    setFxCanvasW(next.width);
    setFxCanvasH(next.height);
    setManualSelection(null);
    if (editableFrames && editableFrames.length > 0) {
      setEditableFrames(editableFrames.map((f) => resizePixelGridCentered(f, next.width, next.height)));
    }
  }, [isOpen, fxSmartMode, fxMetrics, effectiveSource, editableFrames, fxBaseScaleW]);

  const totalPreviewFrames = Math.max(1, activeSequenceFrames.length);
  const safeFrameIdx = Math.min(previewFrameIdx, totalPreviewFrames - 1);
  const currentPreviewGrid = !isOpen
    ? []
    : effectiveSource === 'fluids' && !editableFrames
    ? activeSequenceFrames[0] || fluidLiveGrid
    : activeSequenceFrames[safeFrameIdx] || createBlankFxGrid(fxCanvasW, fxCanvasH);

  // Playback timer for non-live sequences
  useEffect(() => {
    if (!isOpen || !isPlaying || totalPreviewFrames <= 1) return;
    if (effectiveSource === 'fluids' && !editableFrames) return;
    if (frameByFrameActive) return; // Pause playback automatically while painting frame-by-frame
    const baseMs = Math.max(40, Math.round(1000 / Math.max(1, previewFps)));
    const ms = performanceMode === 'performance' ? Math.max(140, baseMs * 1.8) : baseMs;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      setPreviewFrameIdx((prev) => (prev + 1) % totalPreviewFrames);
    }, ms);
    return () => window.clearInterval(id);
  }, [isOpen, isPlaying, totalPreviewFrames, previewFps, effectiveSource, editableFrames, frameByFrameActive, performanceMode]);

  const effectivePreviewScale = useMemo(() => {
    if (previewZoomFit) {
      const targetBox = activeTab === 'preview' ? 420 : 256;
      return Math.max(1, Math.min(12, Math.floor(targetBox / Math.max(fxCanvasW, fxCanvasH))));
    }
    return Math.max(0.25, Math.min(16, previewZoomPct / 100));
  }, [previewZoomFit, previewZoomPct, fxCanvasW, fxCanvasH, activeTab]);

  // Render preview canvas with chosen backdrop (Dark / Light / Checkerboard / Custom Color) + Optional FX Base Guide
  useEffect(() => {
    if (!isOpen) return;
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const scale = Math.max(1, Math.min(8, Math.ceil(effectivePreviewScale)));
    canvas.width = fxCanvasW * scale;
    canvas.height = fxCanvasH * scale;
    ctx.imageSmoothingEnabled = false;

    if (backdropMode === 'dark') {
      ctx.fillStyle = '#090d16';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    } else if (backdropMode === 'light') {
      ctx.fillStyle = '#eef2f7';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    } else if (backdropMode === 'custom') {
      ctx.fillStyle = customBackdropColor;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    } else {
      // Transparent checkerboard
      const tile = Math.max(6, scale * 2);
      for (let y = 0; y < canvas.height; y += tile) {
        for (let x = 0; x < canvas.width; x += tile) {
          ctx.fillStyle = ((x / tile + y / tile) & 1) === 0 ? '#2b3344' : '#1b202d';
          ctx.fillRect(x, y, tile, tile);
        }
      }
    }

    // Draw solid base guide behind effect when solid (cached single drawImage)
    if (baseGuideGrid && !baseGuide.showAsOverlay) {
      ctx.save();
      ctx.globalAlpha = 0.45;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(
        getCachedPixelGridCanvas(baseGuideGrid, fxCanvasW, fxCanvasH),
        0,
        0,
        fxCanvasW * scale,
        fxCanvasH * scale
      );
      ctx.restore();
    }

    // Draw effect pixels (cached single drawImage)
    if (currentPreviewGrid && currentPreviewGrid.length > 0) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(
        getCachedPixelGridCanvas(currentPreviewGrid, fxCanvasW, fxCanvasH),
        0,
        0,
        fxCanvasW * scale,
        fxCanvasH * scale
      );
    }

    // Draw hollow guide outline above effect when overlay mode enabled
    if (baseGuideGrid && baseGuide.showAsOverlay) {
      ctx.save();
      ctx.globalAlpha = 0.65;
      for (let y = 0; y < fxCanvasH; y++) {
        const row = baseGuideGrid[y];
        if (!row) continue;
        for (let x = 0; x < fxCanvasW; x++) {
          const c = row[x];
          if (c) {
            ctx.fillStyle = c;
            ctx.fillRect(x * scale, y * scale, scale, scale);
          }
        }
      }
      ctx.restore();
    }

    // Draw manual selection mask highlight & live drag draft
    if (frameByFrameActive && manualSelection?.active) {
      ctx.save();
      ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
      for (let y = manualSelection.bounds.minY; y <= manualSelection.bounds.maxY; y++) {
        for (let x = manualSelection.bounds.minX; x <= manualSelection.bounds.maxX; x++) {
          if (manualSelection.mask[y]?.[x]) {
            ctx.fillRect(x * scale, y * scale, scale, scale);
          }
        }
      }
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      const { minX, minY, maxX, maxY } = manualSelection.bounds;
      ctx.strokeRect(
        minX * scale + 0.5,
        minY * scale + 0.5,
        (maxX - minX + 1) * scale - 1,
        (maxY - minY + 1) * scale - 1
      );
      ctx.restore();
    }

    if (frameByFrameActive && selectionDraft) {
      ctx.save();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      if (selectionDraft.kind === 'lasso' && selectionDraft.points.length > 1) {
        ctx.beginPath();
        selectionDraft.points.forEach((pt, idx) => {
          const sx = (pt.x + 0.5) * scale;
          const sy = (pt.y + 0.5) * scale;
          if (idx === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        });
        ctx.stroke();
      } else {
        const x0 = Math.min(selectionDraft.x0, selectionDraft.x1) * scale;
        const y0 = Math.min(selectionDraft.y0, selectionDraft.y1) * scale;
        const rw = (Math.abs(selectionDraft.x1 - selectionDraft.x0) + 1) * scale;
        const rh = (Math.abs(selectionDraft.y1 - selectionDraft.y0) + 1) * scale;
        if (selectionDraft.kind === 'ellipse') {
          ctx.beginPath();
          ctx.ellipse(x0 + rw / 2, y0 + rh / 2, Math.max(1, rw / 2), Math.max(1, rh / 2), 0, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.strokeRect(x0 + 0.5, y0 + 0.5, Math.max(1, rw - 1), Math.max(1, rh - 1));
        }
      }
      ctx.restore();
    }
  }, [
    isOpen,
    currentPreviewGrid,
    baseGuideGrid,
    baseGuide.showAsOverlay,
    fxCanvasW,
    fxCanvasH,
    backdropMode,
    customBackdropColor,
    effectivePreviewScale,
    frameByFrameActive,
    manualSelection,
    selectionDraft,
  ]);

  // =========================================================
  // FRAME-BY-FRAME & MANUAL FX PIXEL EDITING HANDLERS
  // =========================================================
  const pushManualUndoSnapshot = useCallback((framesToSave: (string | null)[][][]) => {
    manualUndoRef.current = [...manualUndoRef.current.slice(-24), framesToSave.map((f) => cloneFxGrid(f))];
    manualRedoRef.current = [];
    setManualHistoryRev((r) => r + 1);
  }, []);

  const restoreManualScroll = useCallback(() => {
    window.requestAnimationFrame(() => {
      const el = manualStageScrollRef.current;
      if (!el) return;
      el.scrollLeft = manualScrollPosRef.current.left;
      el.scrollTop = manualScrollPosRef.current.top;
    });
  }, []);

  const ensureEditableFrames = useCallback((): (string | null)[][][] => {
    if (editableFrames && editableFrames.length > 0) {
      setFrameByFrameActive(true);
      setFloatingManualHudOpen(true);
      setIsPlaying(false);
      restoreManualScroll();
      return editableFrames;
    }
    let baked: (string | null)[][][];
    if (effectiveSource === 'fluids') {
      const fluidRes = bakeAdaptiveFluidFrames(
        fluidConfig,
        sequenceFrameCount,
        fxCanvasW,
        fxCanvasH,
        fxSmartMode !== 'fixed',
        fxSmartMode === 'infinite' ? 320 : 256
      );
      baked = fluidRes.frames;
      if (fluidRes.width !== fxCanvasW || fluidRes.height !== fxCanvasH) {
        setFxCanvasW(fluidRes.width);
        setFxCanvasH(fluidRes.height);
      }
    } else {
      baked = activeSequenceFrames.map((f) => cloneFxGrid(f));
    }
    if (!baked || baked.length === 0) {
      baked = [createBlankFxGrid(fxCanvasW, fxCanvasH)];
    }
    setEditableFrames(baked);
    setFrameByFrameActive(true);
    setFloatingManualHudOpen(true);
    setIsPlaying(false);
    restoreManualScroll();
    return baked;
  }, [
    editableFrames,
    effectiveSource,
    fluidConfig,
    sequenceFrameCount,
    fxCanvasW,
    fxCanvasH,
    fxSmartMode,
    activeSequenceFrames,
    restoreManualScroll,
  ]);

  // Guaranteed unconditional entry into the manual pixel editor (works every single time after closing)
  const openManualEditorNow = useCallback(() => {
    isPaintingRef.current = false;
    moveDragRef.current = null;
    isPanningRef.current = null;
    setSelectionDraft(null);
    setPanMode(false);
    ensureEditableFrames();
    setFrameByFrameActive(true);
    setFloatingManualHudOpen(true);
    setIsPlaying(false);
    setFluidLiveRunning(false);
  }, [ensureEditableFrames]);

  const closeManualEditorCleanly = useCallback(() => {
    isPaintingRef.current = false;
    moveDragRef.current = null;
    setSelectionDraft(null);
    setFrameByFrameActive(false);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleGlobalPointerUp = () => {
      finishManualStrokeRef.current();
      isPanningRef.current = null;
    };
    window.addEventListener('pointerup', handleGlobalPointerUp);
    window.addEventListener('pointercancel', handleGlobalPointerUp);

    const stageEl = manualStageScrollRef.current;
    const handleStageWheel = (e: WheelEvent) => {
      manualStageWheelRef.current(e);
    };
    stageEl?.addEventListener('wheel', handleStageWheel, { passive: false });

    return () => {
      window.removeEventListener('pointerup', handleGlobalPointerUp);
      window.removeEventListener('pointercancel', handleGlobalPointerUp);
      stageEl?.removeEventListener('wheel', handleStageWheel);
    };
  }, [isOpen]);

  const handleManualUndo = useCallback(() => {
    const prev = manualUndoRef.current.pop();
    if (!prev) return;
    if (editableFrames) {
      manualRedoRef.current.push(editableFrames.map((f) => cloneFxGrid(f)));
    }
    setEditableFrames(prev);
    setSequenceFrameCount(prev.length);
    setManualHistoryRev((r) => r + 1);
  }, [editableFrames]);

  const handleManualRedo = useCallback(() => {
    const next = manualRedoRef.current.pop();
    if (!next) return;
    if (editableFrames) {
      manualUndoRef.current.push(editableFrames.map((f) => cloneFxGrid(f)));
    }
    setEditableFrames(next);
    setSequenceFrameCount(next.length);
    setManualHistoryRev((r) => r + 1);
  }, [editableFrames]);

  const handleManualTransform = useCallback(
    (action: FxTransformAction) => {
      const list = ensureEditableFrames();
      const targetIdx = Math.min(safeFrameIdx, list.length - 1);
      pushManualUndoSnapshot(list);
      const res = transformFxGrid(list[targetIdx], action, manualSelection);
      setEditableFrames(list.map((g, i) => (i === targetIdx ? res.grid : g)));
      setManualSelection(res.selection);
      setEffectOrigin((prev) => (prev === 'preset' ? 'modified' : prev));
    },
    [ensureEditableFrames, safeFrameIdx, pushManualUndoSnapshot, manualSelection]
  );

  const getCanvasPixelCoords = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>, clampToBounds: boolean = false): { x: number; y: number } | null => {
      const canvas = previewCanvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      const rawX = Math.floor(((e.clientX - rect.left) / Math.max(1, rect.width)) * fxCanvasW);
      const rawY = Math.floor(((e.clientY - rect.top) / Math.max(1, rect.height)) * fxCanvasH);
      if (clampToBounds) {
        return {
          x: Math.max(0, Math.min(fxCanvasW - 1, rawX)),
          y: Math.max(0, Math.min(fxCanvasH - 1, rawY)),
        };
      }
      if (rawX < 0 || rawX >= fxCanvasW || rawY < 0 || rawY >= fxCanvasH) return null;
      return { x: rawX, y: rawY };
    },
    [fxCanvasW, fxCanvasH]
  );

  const handleManualPointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!frameByFrameActive) return;
      const pt = getCanvasPixelCoords(e);
      if (!pt) return;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore pointer capture issues
      }
      const baseFrames = ensureEditableFrames();
      const idx = Math.min(safeFrameIdx, baseFrames.length - 1);

      if (paintTool === 'color') {
        manualColorInputRef.current?.click();
        return;
      }
      if (paintTool === 'eyedropper') {
        const picked = baseFrames[idx]?.[pt.y]?.[pt.x];
        if (picked) {
          setPaintColor(picked);
          setPaintTool('pencil');
        }
        return;
      }
      if (paintTool === 'fill') {
        pushManualUndoSnapshot(baseFrames);
        const filled = fillFxGrid(
          baseFrames[idx],
          pt.x,
          pt.y,
          paintColor,
          fillMode,
          fillTolerance,
          manualSelection
        );
        setEditableFrames(baseFrames.map((g, i) => (i === idx ? filled : g)));
        setEffectOrigin((prev) => (prev === 'preset' ? 'modified' : prev));
        return;
      }
      if (paintTool === 'select_rect' || paintTool === 'select_ellipse' || paintTool === 'lasso') {
        isPaintingRef.current = true;
        const kind =
          paintTool === 'select_ellipse'
            ? 'ellipse'
            : paintTool === 'lasso'
            ? 'lasso'
            : 'rect';
        setSelectionDraft({
          kind,
          x0: pt.x,
          y0: pt.y,
          x1: pt.x,
          y1: pt.y,
          points: [{ x: pt.x, y: pt.y }],
        });
        return;
      }
      if (paintTool === 'move' || paintTool === 'transform') {
        pushManualUndoSnapshot(baseFrames);
        isPaintingRef.current = true;
        moveDragRef.current = {
          startX: pt.x,
          startY: pt.y,
          snapshotGrid: cloneFxGrid(baseFrames[idx]),
          snapshotSelection: manualSelection,
        };
        return;
      }

      // pencil or eraser
      pushManualUndoSnapshot(baseFrames);
      isPaintingRef.current = true;
      lastPaintPtRef.current = pt;
      const nextColor = paintTool === 'eraser' ? null : paintColor;
      const paintGrid = cloneFxGrid(baseFrames[idx]);
      const painted = paintPixelBrushOnGrid(paintGrid, pt.x, pt.y, paintSize, nextColor);
      if (manualSelection?.active) {
        for (let y = 0; y < fxCanvasH; y++) {
          for (let x = 0; x < fxCanvasW; x++) {
            if (!manualSelection.mask[y]?.[x]) {
              painted[y][x] = baseFrames[idx][y]?.[x] ?? null;
            }
          }
        }
      }
      setEditableFrames(baseFrames.map((g, i) => (i === idx ? painted : g)));
      setEffectOrigin((prev) => (prev === 'preset' ? 'modified' : prev));
    },
    [
      frameByFrameActive,
      getCanvasPixelCoords,
      ensureEditableFrames,
      safeFrameIdx,
      paintTool,
      pushManualUndoSnapshot,
      paintColor,
      fillMode,
      fillTolerance,
      manualSelection,
      paintSize,
      fxCanvasH,
      fxCanvasW,
    ]
  );

  const handleManualPointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!frameByFrameActive || !isPaintingRef.current) return;
      const clamped = Boolean(selectionDraft || ((paintTool === 'move' || paintTool === 'transform') && moveDragRef.current));
      const pt = getCanvasPixelCoords(e, clamped);
      if (!pt) return;

      if (selectionDraft) {
        setSelectionDraft((prev) =>
          prev
            ? {
                ...prev,
                x1: pt.x,
                y1: pt.y,
                points:
                  prev.kind === 'lasso'
                    ? [...prev.points, { x: pt.x, y: pt.y }]
                    : prev.points,
              }
            : null
        );
        return;
      }

      if ((paintTool === 'move' || paintTool === 'transform') && moveDragRef.current) {
        const dx = pt.x - moveDragRef.current.startX;
        const dy = pt.y - moveDragRef.current.startY;
        const moved = moveFxGridSelection(
          moveDragRef.current.snapshotGrid,
          dx,
          dy,
          moveDragRef.current.snapshotSelection
        );
        setEditableFrames((prev) => {
          if (!prev || prev.length === 0) return prev;
          const idx = Math.min(safeFrameIdx, prev.length - 1);
          return prev.map((g, i) => (i === idx ? moved.grid : g));
        });
        setManualSelection(moved.selection);
        return;
      }

      if (paintTool === 'pencil' || paintTool === 'eraser') {
        const nextColor = paintTool === 'eraser' ? null : paintColor;
        const prevPt = lastPaintPtRef.current || pt;
        lastPaintPtRef.current = pt;
        setEditableFrames((prev) => {
          if (!prev || prev.length === 0) return prev;
          const idx = Math.min(safeFrameIdx, prev.length - 1);
          let working = cloneFxGrid(prev[idx]);
          let x0 = prevPt.x;
          let y0 = prevPt.y;
          const x1 = pt.x;
          const y1 = pt.y;
          const dx = Math.abs(x1 - x0);
          const dy = Math.abs(y1 - y0);
          const sx = x0 < x1 ? 1 : -1;
          const sy = y0 < y1 ? 1 : -1;
          let err = dx - dy;
          while (true) {
            working = paintPixelBrushOnGrid(working, x0, y0, paintSize, nextColor);
            if (x0 === x1 && y0 === y1) break;
            const e2 = 2 * err;
            if (e2 > -dy) {
              err -= dy;
              x0 += sx;
            }
            if (e2 < dx) {
              err += dx;
              y0 += sy;
            }
          }
          if (manualSelection?.active) {
            for (let y = 0; y < fxCanvasH; y++) {
              for (let x = 0; x < fxCanvasW; x++) {
                if (!manualSelection.mask[y]?.[x]) {
                  working[y][x] = prev[idx][y]?.[x] ?? null;
                }
              }
            }
          }
          return prev.map((g, i) => (i === idx ? working : g));
        });
      }
    },
    [
      frameByFrameActive,
      getCanvasPixelCoords,
      selectionDraft,
      paintTool,
      safeFrameIdx,
      paintColor,
      paintSize,
      manualSelection,
      fxCanvasH,
      fxCanvasW,
    ]
  );

  const finishManualPointerStroke = useCallback(() => {
    isPaintingRef.current = false;
    lastPaintPtRef.current = null;
    moveDragRef.current = null;
    if (selectionDraft) {
      let finalized: FxManualSelection | null = null;
      if (selectionDraft.kind === 'rect') {
        finalized = createRectSelectionMask(
          fxCanvasW,
          fxCanvasH,
          selectionDraft.x0,
          selectionDraft.y0,
          selectionDraft.x1,
          selectionDraft.y1
        );
      } else if (selectionDraft.kind === 'ellipse') {
        finalized = createEllipseSelectionMask(
          fxCanvasW,
          fxCanvasH,
          selectionDraft.x0,
          selectionDraft.y0,
          selectionDraft.x1,
          selectionDraft.y1
        );
      } else {
        finalized = createLassoSelectionMask(fxCanvasW, fxCanvasH, selectionDraft.points);
      }
      setManualSelection(finalized);
      setSelectionDraft(null);
    }
  }, [selectionDraft, fxCanvasW, fxCanvasH]);
  finishManualStrokeRef.current = finishManualPointerStroke;
  manualStageWheelRef.current = (e: WheelEvent) => {
    if (e.ctrlKey || activeTab === 'preview' || !panMode) {
      e.preventDefault();
      const curPct = Math.round(effectivePreviewScale * 100);
      const step =
        e.deltaY < 0
          ? Math.max(15, Math.round(curPct * 0.15))
          : -Math.max(15, Math.round(curPct * 0.15));
      setPreviewZoomFit(false);
      setPreviewZoomPct(Math.max(25, Math.min(1600, curPct + step)));
    }
  };

  const handleLoadActiveCanvasLayer = () => {
    if (!activeCanvasGrid) return;
    const srcW = Math.max(16, activeCanvasGrid[0]?.length || fxCanvasW);
    const srcH = Math.max(16, activeCanvasGrid.length || fxCanvasH);
    const targetW = Math.max(fxCanvasW, srcW);
    const targetH = Math.max(fxCanvasH, srcH);
    setFxCanvasW(targetW);
    setFxCanvasH(targetH);
    setFxBaseScaleW(targetW);
    setFxBaseScaleH(targetH);
    const resized = resizeFxGridNearest(activeCanvasGrid, targetW, targetH);
    setEditableFrames([resized]);
    setFrameByFrameActive(true);
    setFloatingManualHudOpen(true);
    setManualSelection(null);
    setIsPlaying(false);
    setPreviewFrameIdx(0);
    setEffectName(`FX · ${activeCanvasLayerName}`);
    setEffectOrigin('modified');
    setSingleBlendMode('normal');
    setMaterialComposer((p) => ({ ...p, constructorMode: false, restyleBaseMaterial: false }));
    setAnimationSubView('timeline');
    setActiveTab('animation');
    onShowToast?.(`Capa "${activeCanvasLayerName}" cargada en FX Lab para edición.`);
  };

  // =========================================================
  // MATERIALS BAKE TO EDITABLE FRAMES
  // =========================================================
  const handleBakeMaterialToEditable = () => {
    const baked = activeSequenceFrames.map((f) => cloneFxGrid(f));
    setEditableFrames(baked);
    setFrameByFrameActive(true);
    setFloatingManualHudOpen(true);
    setIsPlaying(false);
    restoreManualScroll();
    setSingleBlendMode(selectedMaterial.blendMode);
    setEffectOrigin('modified');
    onShowToast?.(`Material "${selectedMaterial.name}" horneado en ${baked.length} fotogramas editables.`);
  };

  // =========================================================
  // EXTERNAL IMAGE / SPRITESHEET IMPORT HANDLERS
  // =========================================================
  const handleRunExternalImport = async (fileOverride?: File) => {
    const targetFile = fileOverride || importFile;
    if (!targetFile) return;
    try {
      const frames = await importImageFileToFxFrames(targetFile, {
        cols: importCols,
        rows: importRows,
        cropTop: importCropTop,
        cropRight: importCropRight,
        cropBottom: importCropBottom,
        cropLeft: importCropLeft,
        targetW: fxCanvasW,
        targetH: fxCanvasH,
      });
      setEditableFrames(frames);
      setSequenceFrameCount(frames.length);
      setPreviewFrameIdx(0);
      setFrameByFrameActive(true);
      setIsPlaying(frames.length > 1);
      setEffectName(targetFile.name.replace(/\.[^.]+$/, ''));
      setEffectOrigin('imported');
      setSingleBlendMode('normal');
      onShowToast?.(`Importado "${targetFile.name}" (${frames.length} frames editables en FX Lab).`);
    } catch (err: any) {
      onShowToast?.(err?.message || 'Error al importar imagen externa.');
    }
  };

  // =========================================================
  // OPTIONAL GUIDED AI FX ASSISTANT (MODULAR RECIPE OR PIXEL FRAMES)
  // =========================================================
  const handleGenerateAiModularRecipe = async () => {
    setIsAiBusy(true);
    setAiStatusMsg(null);
    try {
      const res = await fetch('/api/ai/vfx-recipe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: guidedAiForm.prompt.trim() || `${guidedAiForm.effectType} modular fx`,
          effectType: guidedAiForm.effectType,
          detailLevel: guidedAiForm.detailLevel,
          visualStyle: guidedAiForm.visualStyle,
          resolution: guidedAiForm.resolution,
          animated: guidedAiForm.animated,
          frameCount: guidedAiForm.animated ? guidedAiForm.frameCount : 1,
          particleAmount: guidedAiForm.particleAmount,
          complexity: guidedAiForm.complexity,
          palette: activePaletteColors.slice(0, 10),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Servicio IA no disponible en el servidor.');
      }

      if (!Array.isArray(data.modules) || data.modules.length === 0) {
        throw new Error('La IA no devolvió módulos válidos.');
      }

      const parsedModules: FxLabModule[] = data.modules.map((m: Partial<FxLabModule>, idx: number) => ({
        id: `ai-mod-${Date.now()}-${idx}`,
        name: m.name || `Capa IA ${idx + 1}`,
        type: m.type || 'glow',
        layerRole: m.layerRole || 'base',
        enabled: true,
        blendMode: m.blendMode || 'screen',
        colorCore: m.colorCore || '#ffffff',
        colorMid: m.colorMid || '#38bdf8',
        colorEdge: m.colorEdge || '#1d4ed8',
        scale: Number(m.scale) || 100,
        density: Number(m.density) || 70,
        intensity: Number(m.intensity) || 85,
        speed: Number(m.speed) || 105,
        opacity: Number(m.opacity) || 95,
        chaos: Number(m.chaos) || 40,
        angleDeg: Number(m.angleDeg) || 270,
        offsetX: Number(m.offsetX) || 0,
        offsetY: Number(m.offsetY) || 0,
        seed: Number(m.seed) || 1500 + idx * 131,
      }));

      setEditableFrames(null);
      setFrameByFrameActive(false);
      setLabModules(parsedModules);
      setSelectedModuleId(parsedModules[0].id);
      setSequenceFrameCount(guidedAiForm.animated ? guidedAiForm.frameCount : 1);
      if (data.morphology && typeof data.morphology === 'object') {
        setMorphology({ ...DEFAULT_FX_MORPHOLOGY, ...data.morphology });
      }
      if (data.deformers && typeof data.deformers === 'object') {
        setDeformers({ ...DEFAULT_FX_DEFORMERS, ...data.deformers });
      }
      setEffectName(data.name || `Receta IA · ${guidedAiForm.effectType}`);
      setEffectOrigin('ai');
      setLastProceduralSource('builder');
      setComponentsSubView('combiner');
      setActiveTab('components');
      setAiStatusMsg(
        `Receta Modular construida (${parsedModules.length} capas editables${data.summary ? `: ${data.summary}` : ''}).`
      );
      onShowToast?.(`Receta IA lista con ${parsedModules.length} capas en Componentes FX.`);
    } catch (err: any) {
      setAiStatusMsg(
        `IA opcional no disponible (${err?.message || 'sin clave en servidor'}). Todas las herramientas manuales y modulares siguen 100% activas.`
      );
    } finally {
      setIsAiBusy(false);
    }
  };

  const handleRunOptionalAiAssist = async (
    assistAction:
      | 'generate'
      | 'variations'
      | 'clean'
      | 'add_detail'
      | 'simplify'
      | 'adapt_style'
      | 'recolor'
      | 'animate'
  ) => {
    setIsAiBusy(true);
    setAiStatusMsg(null);
    try {
      const targetSize = Math.max(16, Math.min(128, guidedAiForm.resolution || canvasWidth));
      const srcPixels: { x: number; y: number; color: string }[] = [];
      if (assistAction !== 'generate' || baseGuideGrid) {
        const src = assistAction === 'generate' && baseGuideGrid ? baseGuideGrid : currentPreviewGrid;
        for (let y = 0; y < src.length; y++) {
          for (let x = 0; x < (src[y]?.length || 0); x++) {
            const c = src[y][x];
            if (c) srcPixels.push({ x, y, color: c });
          }
        }
      }

      const res = await fetch('/api/ai/vfx-generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: guidedAiForm.prompt.trim() || `${guidedAiForm.effectType} pixel art vfx`,
          width: targetSize,
          height: targetSize,
          palette: activePaletteColors.slice(0, 12),
          effectType: guidedAiForm.effectType,
          detailLevel: guidedAiForm.detailLevel,
          visualStyle: guidedAiForm.visualStyle,
          modifiers: genConfig.modifiers,
          shape: genConfig.shape,
          direction: genConfig.direction,
          customAngleDeg: genConfig.customAngleDeg,
          frameCount: guidedAiForm.animated ? Math.max(1, Math.min(12, guidedAiForm.frameCount)) : 1,
          animated: guidedAiForm.animated,
          particleAmount: guidedAiForm.particleAmount,
          complexity: guidedAiForm.complexity === 'hybrid' ? 'complex' : guidedAiForm.complexity,
          assistAction,
          sourcePixels: srcPixels.slice(0, 220),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Servicio IA no disponible en el servidor.');
      }

      const rawFrames: { x: number; y: number; color: string }[][] =
        Array.isArray(data.frames) && data.frames.length > 0
          ? data.frames
          : Array.isArray(data.pixels)
          ? [data.pixels]
          : [];
      if (rawFrames.length === 0) {
        throw new Error('La IA no devolvió píxeles válidos.');
      }

      const parsedGrids = rawFrames.map((pts) => {
        const g = createBlankFxGrid(targetSize, targetSize);
        for (const p of pts) {
          const x = Math.round(Number(p.x));
          const y = Math.round(Number(p.y));
          if (x >= 0 && x < targetSize && y >= 0 && y < targetSize && typeof p.color === 'string') {
            g[y][x] = p.color;
          }
        }
        const resized = resizeFxGridNearest(g, canvasWidth, canvasHeight);
        return validateAndCleanAiPixelGrid(resized, 'vfx', {
          targetPalette: activePaletteColors,
          coherenceLevel: 'high',
        }).grid;
      });

      setEditableFrames(parsedGrids);
      setSequenceFrameCount(parsedGrids.length);
      setPreviewFrameIdx(0);
      setFrameByFrameActive(true);
      setEffectName(data.name || `${effectName} (IA)`);
      setEffectOrigin('ai');
      setAiStatusMsg(`Asistente IA completado (${parsedGrids.length} frames listos para edición manual).`);
      onShowToast?.(`IA FX completado: ${parsedGrids.length} frames editables.`);
    } catch (err: any) {
      setAiStatusMsg(
        `IA opcional no disponible (${err?.message || 'sin clave en servidor'}). Todas las herramientas de FX Lab siguen 100% activas sin IA.`
      );
    } finally {
      setIsAiBusy(false);
    }
  };

  // =========================================================
  // BUILD CURRENT RECIPE + SAVE TO LIBRARY + INJECT TO CANVAS
  // =========================================================
  const buildCurrentRecipe = (): EditableFxRecipe => {
    const id = `fx-${Date.now()}`;
    const sharedModifiers = {
      baseGuide: baseGuide.enabled ? baseGuide : undefined,
      morphology: morphActive ? morphology : undefined,
      deformers: isDeformersActive(deformers) ? deformers : undefined,
      movementConfig: isFxMovementConfigured(movementConfig) ? movementConfig : undefined,
      materialProfile: materialComposer.enabled ? selectedMaterial : undefined,
      materialComposer: materialComposer.enabled ? materialComposer : undefined,
      palettePolicy: materialComposer.palettePolicy,
    };

    if (editableFrames && editableFrames.length > 0) {
      return {
        id,
        name: effectName.trim() || 'Efecto Editado FX',
        source: effectOrigin === 'imported' ? 'imported' : 'manual',
        origin: effectOrigin,
        createdAt: new Date().toISOString(),
        generatorConfig: genConfig,
        labFrameCount: editableFrames.length,
        labAnimated: editableFrames.length > 1,
        labLayerMode: outputLayerMode,
        customFrames: editableFrames,
        ...sharedModifiers,
      };
    }
    if (effectiveSource === 'aura') {
      return {
        id,
        name: effectName.trim() || 'Aura Personalizada FX',
        source: 'aura',
        origin: effectOrigin,
        createdAt: new Date().toISOString(),
        auraConfig,
        labAnimated: sequenceFrameCount > 1,
        labFrameCount: sequenceFrameCount,
        labLayerMode: outputLayerMode,
        ...sharedModifiers,
      };
    }
    if (effectiveSource === 'builder') {
      return {
        id,
        name: effectName.trim() || 'Efecto Modular FX',
        source: 'lab',
        origin: effectOrigin,
        createdAt: new Date().toISOString(),
        labModules,
        labAnimated: sequenceFrameCount > 1,
        labFrameCount: sequenceFrameCount,
        labLayerMode: outputLayerMode,
        ...sharedModifiers,
      };
    }
    if (effectiveSource === 'particles') {
      return {
        id,
        name: effectName.trim() || 'Partículas FX',
        source: 'particles',
        origin: effectOrigin,
        createdAt: new Date().toISOString(),
        particleConfig,
        labAnimated: sequenceFrameCount > 1,
        labFrameCount: sequenceFrameCount,
        ...sharedModifiers,
      };
    }
    if (effectiveSource === 'rocks') {
      return {
        id,
        name: effectName.trim() || 'Rocas y Púas FX',
        source: 'rocks',
        origin: effectOrigin,
        createdAt: new Date().toISOString(),
        rockPieces,
        rockClusters,
        labAnimated: sequenceFrameCount > 1,
        labFrameCount: sequenceFrameCount,
        ...sharedModifiers,
      };
    }
    if (effectiveSource === 'smears') {
      return {
        id,
        name: effectName.trim() || 'Smear FX',
        source: 'smears',
        origin: effectOrigin,
        createdAt: new Date().toISOString(),
        smearConfig,
        labAnimated: sequenceFrameCount > 1,
        labFrameCount: sequenceFrameCount,
        ...sharedModifiers,
      };
    }
    if (effectiveSource === 'pixelfx') {
      return {
        id,
        name: effectName.trim() || 'PixelFX',
        source: 'pixelfx',
        origin: effectOrigin,
        createdAt: new Date().toISOString(),
        pixelFxConfig,
        labAnimated: sequenceFrameCount > 1,
        labFrameCount: sequenceFrameCount,
        labLayerMode: outputLayerMode,
        ...sharedModifiers,
      };
    }
    if (effectiveSource === 'fluids') {
      return {
        id,
        name: effectName.trim() || 'Fluido FX',
        source: 'fluids',
        origin: effectOrigin,
        createdAt: new Date().toISOString(),
        fluidConfig,
        labAnimated: sequenceFrameCount > 1,
        labFrameCount: sequenceFrameCount,
        ...sharedModifiers,
      };
    }
    return {
      id,
      name: effectName.trim() || 'Efecto Procedural FX',
      source: 'generator',
      origin: effectOrigin,
      createdAt: new Date().toISOString(),
      generatorConfig: { ...genConfig, frameCount: sequenceFrameCount, layerMode: outputLayerMode },
      ...sharedModifiers,
    };
  };

  const handleSaveToLibrary = () => {
    const rec = buildCurrentRecipe();
    const category: FxLibraryPreset['category'] =
      rec.source === 'pixelfx'
        ? 'pixelfx'
        : rec.source === 'lab'
        ? 'lab'
        : rec.source === 'aura'
        ? 'aura'
        : rec.source === 'particles'
        ? 'particles'
        : rec.source === 'rocks'
        ? 'rocks'
        : rec.source === 'smears'
        ? 'smears'
        : rec.source === 'fluids'
        ? 'fluids'
        : rec.source === 'imported'
        ? 'imported'
        : rec.source === 'manual'
        ? 'manual'
        : genConfig.effectType;

    const primaryCategory = resolveFxLibraryPrimaryCategory({
      id: rec.id,
      name: rec.name,
      category,
      createdAt: rec.createdAt,
      tags: rec.pixelFxConfig?.tags,
      recipe: rec,
    });

    const updated = saveFxLibraryV2({
      id: rec.id,
      name: rec.name,
      category,
      primaryCategory,
      origin: rec.origin || effectOrigin,
      createdAt: rec.createdAt,
      tags: rec.pixelFxConfig?.tags,
      recipe: rec,
    });
    setLibraryPresets(updated);
    onShowToast?.(`"${rec.name}" guardado en Biblioteca FX (${FX_ORIGIN_LABELS[rec.origin || effectOrigin].label}).`);
  };

  const handleApplyToCanvas = () => {
    const rec = buildCurrentRecipe();
    let payloadFrames: FxInjectionFrame[] = [];
    const applyDeform = (
      grid: (string | null)[][],
      idx: number,
      total: number,
      paletteSourceGrid?: (string | null)[][]
    ) => {
      if (materialComposer.enabled) {
        return runMaterialFxPipelineOnGrid(
          grid,
          effectiveComposer,
          selectedMaterial,
          morphology,
          effectiveDeformers,
          fxCanvasW,
          fxCanvasH,
          total <= 1 ? 0.25 : idx / total,
          studioPalettes,
          activePaletteColors,
          fxEditScope
        );
      }
      const deformed =
        fxEditScope !== 'palette_only' && (morphActive || deformActive)
          ? applyMorphologyAndDeformersToGrid(grid, morphology, effectiveDeformers, idx / Math.max(1, total))
          : grid;
      if (fxEditScope === 'morphology_only') return deformed;
      const resolved = resolveEffectiveFxPalette({
        policy: materialComposer.palettePolicy,
        sourceGrid: paletteSourceGrid || grid,
        materialPalette: selectedMaterial.palette,
        studioPalettes,
        fallbackActivePalette: activePaletteColors,
      });
      return resolved.active
        ? applyPaletteConservationToGrid(deformed, resolved.palette, resolved.effectiveMode)
        : deformed;
    };

    const fitToProject = (g: (string | null)[][]): (string | null)[][] => {
      const gh = g.length;
      const gw = g[0]?.length || 0;
      if (gw === canvasWidth && gh === canvasHeight) return g;
      return gw > canvasWidth * 1.4 || gh > canvasHeight * 1.4
        ? resizeFxGridNearest(g, canvasWidth, canvasHeight)
        : resizePixelGridCentered(g, canvasWidth, canvasHeight);
    };

    if (materialComposer.enabled && materialComposer.constructorMode && !editableFrames) {
      payloadFrames = activeSequenceFrames.map((sculpted) => {
        const finalGrid = fitToProject(sculpted);
        return {
          merged: finalGrid,
          components: outputLayerMode === 'per_component' ? splitGridIntoFxComponents(finalGrid) : [],
        };
      });
    } else if (editableFrames && editableFrames.length > 0) {
      payloadFrames = editableFrames.map((grid, i) => {
        const sculpted = fitToProject(applyDeform(grid, i, editableFrames.length, grid));
        return {
          merged: sculpted,
          components: outputLayerMode === 'per_component' ? splitGridIntoFxComponents(sculpted) : [],
        };
      });
    } else if (effectiveSource === 'aura') {
      payloadFrames = auraSynth.map((f, i) => ({
        merged: fitToProject(applyDeform(f.merged, i, auraSynth.length, f.merged)),
        components: f.components.map((l) => ({
          name: l.name,
          blendMode: l.blendMode,
          opacity: 1,
          colorTag: l.colorTag || '#f59e0b',
          pixels: fitToProject(applyDeform(l.pixels, i, auraSynth.length, f.merged)),
        })),
      }));
    } else if (effectiveSource === 'builder') {
      payloadFrames = builderSynth.map((f, i) => ({
        merged: fitToProject(applyDeform(f.merged, i, builderSynth.length, f.merged)),
        components: f.byModule.map((m) => ({
          name: m.name,
          blendMode: m.blendMode,
          opacity: 1,
          colorTag: '#22d3ee',
          pixels: fitToProject(applyDeform(m.pixels, i, builderSynth.length, f.merged)),
        })),
      }));
    } else if (effectiveSource === 'fluids') {
      const fluidRes = bakeAdaptiveFluidFrames(
        movementConfig.lockMovement
          ? { ...fluidConfig, turbulence: 0, ripple: 0, chaos: 0, gravity: 0 }
          : fluidConfig,
        sequenceFrameCount,
        fxCanvasW,
        fxCanvasH,
        fxSmartMode !== 'fixed',
        fxSmartMode === 'infinite' ? 320 : 256
      );
      const baked = fluidRes.frames;
      payloadFrames = baked.map((grid, i) => {
        const sculpted = fitToProject(applyDeform(grid, i, baked.length, grid));
        return {
          merged: sculpted,
          components: outputLayerMode === 'per_component' ? splitGridIntoFxComponents(sculpted) : [],
        };
      });
    } else if (effectiveSource === 'pixelfx' && pixelFxSynth) {
      payloadFrames = pixelFxSynth.frames.map((grid, i) => {
        const comps = pixelFxSynth.componentsByFrame[i] || [];
        const baseCombined =
          overlayComponentsOverActiveFx && rawSequenceFrames[i] ? rawSequenceFrames[i] : grid;
        const sculpted = fitToProject(applyDeform(baseCombined, i, pixelFxSynth.frames.length, baseCombined));
        const overlayComps: FxInjectionComponentLayer[] =
          overlayComponentsOverActiveFx && builderSynth[i % Math.max(1, builderSynth.length)]
            ? builderSynth[i % builderSynth.length].byModule.map((m) => ({
                name: m.name,
                blendMode: m.blendMode,
                opacity: 1,
                colorTag: '#22d3ee',
                pixels: fitToProject(applyDeform(m.pixels, i, pixelFxSynth.frames.length, baseCombined)),
              }))
            : [];
        const mappedPixelComps: FxInjectionComponentLayer[] =
          comps.length > 0
            ? comps.map((c) => ({
                ...c,
                pixels: fitToProject(applyDeform(c.pixels, i, pixelFxSynth.frames.length, grid)),
              }))
            : outputLayerMode === 'per_component'
            ? splitGridIntoFxComponents(sculpted)
            : [];
        return {
          merged: sculpted,
          components: [...mappedPixelComps, ...overlayComps],
        };
      });
    } else if (effectiveSource === 'particles' || effectiveSource === 'rocks' || effectiveSource === 'smears') {
      payloadFrames = activeSequenceFrames.map((grid) => {
        const finalGrid = fitToProject(grid);
        return {
          merged: finalGrid,
          components: outputLayerMode === 'per_component' ? splitGridIntoFxComponents(finalGrid) : [],
        };
      });
    } else {
      payloadFrames = editorSynth.frames.map((f, i) => ({
        merged: fitToProject(applyDeform(f.merged, i, editorSynth.frames.length, f.merged)),
        components: [
          { name: 'Humo', blendMode: 'normal' as LayerBlendMode, colorTag: '#64748b', pixels: fitToProject(applyDeform(f.smoke, i, editorSynth.frames.length, f.merged)) },
          { name: 'Base', blendMode: 'normal' as LayerBlendMode, colorTag: '#f97316', pixels: fitToProject(applyDeform(f.base, i, editorSynth.frames.length, f.merged)) },
          { name: 'Brillo', blendMode: 'screen' as LayerBlendMode, colorTag: '#38bdf8', pixels: fitToProject(applyDeform(f.glow, i, editorSynth.frames.length, f.merged)) },
          { name: 'Chispas', blendMode: 'screen' as LayerBlendMode, colorTag: '#fde047', pixels: fitToProject(applyDeform(f.sparks, i, editorSynth.frames.length, f.merged)) },
        ].filter((c) => c.pixels.some((row) => row.some(Boolean))),
      }));
    }

    const alreadyMovedInBranch =
      (materialComposer.enabled && materialComposer.constructorMode && !editableFrames) ||
      (!editableFrames &&
        (effectiveSource === 'particles' ||
          effectiveSource === 'rocks' ||
          effectiveSource === 'smears'));

    if (!alreadyMovedInBranch && isFxMovementConfigured(movementConfig) && payloadFrames.length > 0) {
      const refMerged = payloadFrames.map((pf) => pf.merged);
      const movedMerged = applyMovementConfigToSequence(refMerged, movementConfig);

      const compOrder: string[] = [];
      const compMeta = new Map<string, Omit<FxInjectionComponentLayer, 'pixels'>>();
      payloadFrames.forEach((pf) => {
        pf.components.forEach((comp) => {
          if (!compMeta.has(comp.name)) {
            compOrder.push(comp.name);
            compMeta.set(comp.name, {
              name: comp.name,
              blendMode: comp.blendMode,
              opacity: comp.opacity,
              colorTag: comp.colorTag,
            });
          }
        });
      });

      const movedCompMap = new Map<string, (string | null)[][][]>();
      compOrder.forEach((name) => {
        const seq = payloadFrames.map(
          (pf) =>
            pf.components.find((c) => c.name === name)?.pixels ||
            createBlankFxGrid(canvasWidth, canvasHeight)
        );
        movedCompMap.set(name, applyMovementConfigToSequence(seq, movementConfig, 0, refMerged));
      });

      payloadFrames = payloadFrames.map((pf, idx) => ({
        merged: movedMerged[idx] || pf.merged,
        components: pf.components.map((comp) => ({
          ...comp,
          pixels: movedCompMap.get(comp.name)?.[idx] || comp.pixels,
        })),
      }));
    }

    // Optionally include FX Base Guide layer in export
    if (baseGuide.enabled && baseGuide.includeInExport && baseGuideGrid) {
      const projGuide = fitToProject(baseGuideGrid);
      payloadFrames = payloadFrames.map((pf) => {
        const mergedWithBase = cloneFxGrid(pf.merged);
        for (let y = 0; y < canvasHeight; y++) {
          for (let x = 0; x < canvasWidth; x++) {
            if (!mergedWithBase[y][x] && projGuide[y]?.[x]) {
              mergedWithBase[y][x] = projGuide[y][x];
            }
          }
        }
        return {
          merged: mergedWithBase,
          components: [
            {
              name: 'FX Base',
              blendMode: 'normal',
              opacity: 0.85,
              colorTag: baseGuide.guideColor,
              pixels: cloneFxGrid(projGuide),
            },
            ...pf.components,
          ],
        };
      });
    }

    onInjectResult({
      name: rec.name,
      layerMode: outputLayerMode,
      singleBlendMode,
      animated: payloadFrames.length > 1,
      frames: payloadFrames,
      recipe: rec,
    });
  };

  const handleExportPresetJson = (preset: FxLibraryPreset) => {
    const json = serializeFxPresetJson(preset.recipe);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${preset.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.pxfx.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleImportPresetJsonFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const rec = parseImportedFxPresetJson(String(reader.result || ''));
      if (!rec) {
        onShowToast?.('Archivo .pxfx.json inválido.');
        return;
      }
      const next = saveFxLibraryV2({
        id: rec.id,
        name: rec.name,
        category: 'imported',
        origin: 'imported',
        createdAt: rec.createdAt,
        recipe: { ...rec, origin: 'imported' },
      });
      setLibraryPresets(next);
      loadRecipeIntoWorkspace(rec);
      onShowToast?.(`Preset "${rec.name}" importado en Biblioteca FX.`);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const selectedModule = useMemo(
    () => labModules.find((m) => m.id === selectedModuleId) || labModules[0] || null,
    [labModules, selectedModuleId]
  );

  const selectedPiece = useMemo(
    () => rockPieces.find((p) => p.id === selectedPieceId) || rockPieces[0] || null,
    [rockPieces, selectedPieceId]
  );

  const selectedCluster = useMemo(
    () => rockClusters.find((c) => c.id === selectedClusterId) || rockClusters[0] || null,
    [rockClusters, selectedClusterId]
  );

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black/80 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[1340px] h-[94vh] rounded-2xl border border-[#2a3450] bg-[#10131e] text-slate-100 shadow-2xl flex flex-col overflow-hidden">
        {/* ===================================================== */}
        {/* HEADER                                                */}
        {/* ===================================================== */}
        <div className="px-4 py-2.5 border-b border-[#232b42] bg-[#141827] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 flex items-center justify-center shrink-0">
              <FlaskConical className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold tracking-tight truncate">
                  FX Lab · Constructor Modular de Efectos 2D
                </h2>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0 whitespace-nowrap">
                  100% Manual + IA Opcional
                </span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 shrink-0 tabular-nums whitespace-nowrap">
                  {canvasWidth}×{canvasHeight}px
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate">
                12 Secciones Modulares · Motor PixelFX Local ({pixelFxCatalog.length} efectos) · Edición No Destructiva
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => navigateWorkspace('examples')}
              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'library' && librarySubView === 'examples'
                  ? 'border-amber-400 bg-amber-400/20 text-amber-100'
                  : 'border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-200'
              }`}
              title="Explorar 25 ejemplos interactivos, Fighting Game FX y tutoriales rápidos"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">¿Qué puedo crear?</span>
            </button>
            <button
              type="button"
              onClick={() => setLearningMode((v) => !v)}
              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                learningMode
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                  : 'border-[#2c3856] bg-[#181f33] hover:bg-[#222c47] text-slate-300'
              }`}
              title="Activa explicaciones en vivo de capas, forma y anatomía de efectos"
            >
              <GraduationCap className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Aprendizaje: {learningMode ? 'ON' : 'OFF'}</span>
            </button>
            {activeCanvasGrid && (
              <button
                type="button"
                onClick={handleLoadActiveCanvasLayer}
                className="px-2.5 py-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 text-sky-200 text-[11px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                title="Cargar los píxeles de la capa actual del lienzo dentro de FX Lab para editarlos"
              >
                <Upload className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">Cargar Capa</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* ===================================================== */}
        {/* WORKSPACE TABS (12 MODULAR NON-DESTRUCTIVE SECTIONS)  */}
        {/* ===================================================== */}
        <div className="px-3 pt-2 pb-0 border-b border-[#222a40] bg-[#121624] flex items-center gap-1 overflow-x-auto shrink-0">
          {WORKSPACE_TABS.map((tab, idx) => {
            const active = activeTab === tab.id;
            const prevGroup = idx > 0 ? WORKSPACE_TABS[idx - 1].group : tab.group;
            const needsDivider = idx > 0 && prevGroup === 'primary' && tab.group === 'tools';
            const showActiveDot =
              (tab.id === 'library' && (effectiveSource === 'pixelfx' || effectiveSource === 'editor')) ||
              (tab.id === 'shape' && (morphActive || deformActive)) ||
              (tab.id === 'palettes' &&
                Boolean(
                  materialComposer.palettePolicy?.conserveCurrentPalette &&
                    materialComposer.palettePolicy.mode !== 'free'
                )) ||
              (tab.id === 'materials' && materialComposer.enabled) ||
              (tab.id === 'components' && (overlayComponentsOverActiveFx || baseGuide.enabled)) ||
              (tab.id === 'movement' && isFxMovementConfigured(movementConfig)) ||
              (tab.id === 'animation' && frameByFrameActive);
            return (
              <React.Fragment key={tab.id}>
                {needsDivider && (
                  <span className="h-4 w-px bg-[#27324e] mx-1 shrink-0" aria-hidden="true" />
                )}
                <button
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-t-lg border-b-2 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'border-cyan-400 text-cyan-200 bg-[#1a2135]'
                      : `border-transparent ${tab.accent || 'text-slate-400'} hover:text-slate-100 hover:bg-white/5`
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                  {showActiveDot && (
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" title="Modificador activo" />
                  )}
                </button>
              </React.Fragment>
            );
          })}
        </div>

        {/* GLOBAL PALETTE CONSERVATION & PROJECT INHERITANCE QUICK BAR */}
        <FxPalettePolicyControls
          compact
          policy={materialComposer.palettePolicy}
          studioPalettes={studioPalettes}
          sourceGrid={materialComposer.constructorMode ? null : rawSequenceFrames[safeFrameIdx] || null}
          materialPalette={selectedMaterial.palette}
          onChangePolicy={(nextPolicy) =>
            setMaterialComposer((prev) => ({ ...prev, palettePolicy: nextPolicy }))
          }
          onRestoreOriginalPalette={handleRestoreOriginalPalette}
          onSaveVariation={handleSavePaletteVariation}
          onSelectHistoryEntry={handleSelectPaletteHistoryEntry}
        />

        {/* ===================================================== */}
        {/* MAIN 2-PANE BODY: LEFT VISUALIZER + RIGHT WORKSPACE   */}
        {/* ===================================================== */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          {/* LEFT: DEDICATED FX PREVIEW STAGE + CONTINUOUS ZOOM/PAN + ANIMACIÓN TIMELINE */}
          <div
            className={`w-full ${
              activeTab === 'preview' ? 'lg:w-[580px] xl:w-[680px]' : 'lg:w-[390px] xl:w-[420px]'
            } min-h-0 border-b lg:border-b-0 lg:border-r border-[#222a40] bg-[#0d1019] p-3 flex flex-col gap-2.5 shrink-0 overflow-y-auto transition-all`}
          >
            {/* Preview Top Controls: Always-accessible Editor Manual + Backdrop */}
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 font-semibold whitespace-nowrap">
                  Preview
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (frameByFrameActive) closeManualEditorCleanly();
                    else openManualEditorNow();
                  }}
                  className={`px-2 py-0.5 rounded text-[10px] font-bold flex items-center gap-1 border cursor-pointer whitespace-nowrap shrink-0 ${
                    frameByFrameActive
                      ? 'bg-amber-400 border-amber-300 text-slate-950'
                      : 'bg-[#171c2b] border-amber-500/45 text-amber-200 hover:bg-amber-400/20'
                  }`}
                  title="Abre o cierra al instante el Editor Manual píxel a píxel"
                >
                  <Paintbrush className="w-3 h-3" />
                  <span>{frameByFrameActive ? 'Cerrar Editor Manual' : 'Editor Manual'}</span>
                </button>
              </div>
              <div className="flex items-center gap-1">
                {(
                  [
                    ['dark', 'Oscuro'],
                    ['light', 'Claro'],
                    ['checker', 'Transp.'],
                    ['custom', 'Color'],
                  ] as [FxVisualizerBackdrop, string][]
                ).map(([mode, lbl]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setBackdropMode(mode)}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono border cursor-pointer whitespace-nowrap ${
                      backdropMode === mode
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200 font-bold'
                        : 'bg-[#171c2b] border-[#283148] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
                {backdropMode === 'custom' && (
                  <input
                    type="color"
                    value={/^#[0-9a-f]{6}$/i.test(customBackdropColor) ? customBackdropColor.toLowerCase() : '#111827'}
                    onChange={(e) => setCustomBackdropColor(e.target.value)}
                    title="Color personalizado de fondo del visualizador"
                    className="w-5 h-5 rounded border border-[#2c3650] bg-transparent cursor-pointer"
                  />
                )}
              </div>
            </div>

            {/* Canvas Stage with Continuous Zoom (25%-1600%), Pointer Pan & Floating Manual HUD */}
            <div
              ref={manualStageScrollRef}
              onScroll={(e) => {
                manualScrollPosRef.current = {
                  left: e.currentTarget.scrollLeft,
                  top: e.currentTarget.scrollTop,
                };
              }}
              onPointerDown={(e) => {
                if (e.button === 1 || panMode || e.shiftKey) {
                  e.preventDefault();
                  isPanningRef.current = {
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: panOffset.x,
                    origY: panOffset.y,
                  };
                }
              }}
              onPointerMove={(e) => {
                if (isPanningRef.current) {
                  setPanOffset({
                    x: isPanningRef.current.origX + (e.clientX - isPanningRef.current.startX),
                    y: isPanningRef.current.origY + (e.clientY - isPanningRef.current.startY),
                  });
                }
              }}
              onPointerUp={() => {
                isPanningRef.current = null;
                finishManualPointerStroke();
              }}
              onPointerLeave={() => {
                isPanningRef.current = null;
              }}
              className={`relative rounded-xl border border-[#29334d] bg-[#080b12] flex items-center justify-center ${
                activeTab === 'preview' ? 'min-h-[380px]' : 'min-h-[256px]'
              } p-2 overflow-hidden select-none`}
            >
              <input
                ref={manualColorInputRef}
                type="color"
                value={/^#[0-9a-f]{6}$/i.test(paintColor) ? paintColor.toLowerCase() : '#fbbf24'}
                onChange={(e) => setPaintColor(e.target.value)}
                className="sr-only"
                aria-label="Selector de color manual FX"
              />
              <div
                className="relative inline-block"
                style={{
                  transform: `translate(${panOffset.x}px, ${panOffset.y}px)`,
                }}
              >
                <canvas
                  ref={previewCanvasRef}
                  onPointerDown={(e) => {
                    if (e.button === 1 || panMode || e.shiftKey) return;
                    handleManualPointerDown(e);
                  }}
                  onPointerMove={(e) => {
                    if (isPanningRef.current) return;
                    handleManualPointerMove(e);
                  }}
                  onPointerUp={(e) => {
                    try {
                      e.currentTarget.releasePointerCapture(e.pointerId);
                    } catch {
                      // ignore
                    }
                    finishManualPointerStroke();
                  }}
                  onPointerCancel={(e) => {
                    try {
                      e.currentTarget.releasePointerCapture(e.pointerId);
                    } catch {
                      // ignore
                    }
                    finishManualPointerStroke();
                  }}
                  style={{
                    width: `${Math.max(16, Math.round(fxCanvasW * effectivePreviewScale))}px`,
                    height: `${Math.max(16, Math.round(fxCanvasH * effectivePreviewScale))}px`,
                  }}
                  className={`pixel-canvas rounded border border-white/10 shadow-lg block ${
                    panMode
                      ? 'cursor-grab active:cursor-grabbing'
                      : frameByFrameActive
                      ? 'cursor-crosshair'
                      : ''
                  }`}
                />
                <SmartCanvasExtensionOverlay
                  metrics={fxMetrics}
                  visible={fxShowBoundsOverlay}
                  mode={fxSmartMode}
                />
              </div>

              {/* Quick Contextual Floating Bar when Manual Editor is active */}
              {frameByFrameActive && (
                <div className="absolute bottom-2 left-2 z-10 flex items-center gap-1 bg-black/80 backdrop-blur-xs border border-amber-400/40 rounded-lg px-1.5 py-1 shadow-lg max-w-[62%] overflow-x-auto">
                  <button
                    type="button"
                    onClick={() => setFloatingManualHudOpen((v) => !v)}
                    title={floatingManualHudOpen ? 'Contraer barra flotante' : 'Expandir barra flotante'}
                    className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 font-bold text-[9px] cursor-pointer shrink-0"
                  >
                    {floatingManualHudOpen ? 'FX Tools' : 'FX +'}
                  </button>
                  {floatingManualHudOpen && (
                    <>
                      {(
                        [
                          ['pencil', 'Lápiz'],
                          ['eraser', 'Borr.'],
                          ['fill', 'Rell.'],
                          ['eyedropper', 'Got.'],
                          ['select_rect', 'Rect'],
                          ['lasso', 'Lazo'],
                          ['move', 'Mov.'],
                          ['transform', 'Transf.'],
                        ] as [FxManualToolId, string][]
                      ).map(([tid, shortLbl]) => (
                        <button
                          key={tid}
                          type="button"
                          onClick={() => setPaintTool(tid)}
                          className={`px-1.5 py-0.5 rounded text-[9px] font-mono cursor-pointer shrink-0 ${
                            paintTool === tid
                              ? 'bg-cyan-400 text-slate-950 font-bold'
                              : 'text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          {shortLbl}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => manualColorInputRef.current?.click()}
                        title={`Color actual: ${paintColor}`}
                        className="w-4 h-4 rounded-xs border border-white/50 cursor-pointer shrink-0"
                        style={{ backgroundColor: paintColor }}
                      />
                    </>
                  )}
                </div>
              )}

              {/* Active modifiers quick status */}
              <div className="absolute top-2 left-2 flex flex-wrap items-center gap-1">
                {editableFrames && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-500/25 border border-amber-400/50 text-amber-200 text-[9px] font-mono font-bold pointer-events-none">
                    {frameByFrameActive ? 'Edición Manual' : 'Frames Editables'}
                  </span>
                )}
                {effectiveSource === 'fluids' && !editableFrames && (
                  <span className="px-1.5 py-0.5 rounded bg-cyan-500/25 border border-cyan-400/50 text-cyan-200 text-[9px] font-mono font-bold pointer-events-none">
                    Fluido en Vivo
                  </span>
                )}
                {baseGuide.enabled && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('shape')}
                    className="px-1.5 py-0.5 rounded bg-sky-500/25 border border-sky-400/60 text-sky-100 text-[9px] font-mono font-bold cursor-pointer"
                  >
                    FX Base ON
                  </button>
                )}
                {morphActive && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('shape')}
                    className="px-1.5 py-0.5 rounded bg-cyan-500/25 border border-cyan-400/60 text-cyan-100 text-[9px] font-mono font-bold cursor-pointer"
                  >
                    Forma ON
                  </button>
                )}
                {deformActive && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('shape')}
                    className="px-1.5 py-0.5 rounded bg-purple-500/25 border border-purple-400/60 text-purple-100 text-[9px] font-mono font-bold cursor-pointer"
                  >
                    Deform. ON
                  </button>
                )}
                {motionIndicators.activeBadges.map((badge) => (
                  <button
                    key={badge.key}
                    type="button"
                    onClick={() => setActiveTab('movement')}
                    title="Abrir controles explícitos de Movimiento"
                    className={`px-1.5 py-0.5 rounded border text-[9px] font-mono font-bold cursor-pointer ${
                      badge.key === 'locked'
                        ? 'bg-amber-500/25 border-amber-400/70 text-amber-100'
                        : badge.key === 'stabilized'
                        ? 'bg-emerald-500/25 border-emerald-400/60 text-emerald-100'
                        : 'bg-sky-500/25 border-sky-400/60 text-sky-100'
                    }`}
                  >
                    {badge.label}
                  </button>
                ))}
              </div>

              {/* Continuous Zoom + Pan overlay */}
              <div className="absolute bottom-2 right-2 flex items-center gap-0.5 bg-black/75 rounded-md p-0.5 border border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    const next = Math.max(25, Math.round(effectivePreviewScale * 100) - 50);
                    setPreviewZoomFit(false);
                    setPreviewZoomPct(next);
                  }}
                  title="Alejar"
                  className="p-0.5 rounded text-slate-300 hover:text-white cursor-pointer"
                >
                  <ZoomOut className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewZoomFit(true)}
                  className={`px-1.5 py-0.5 rounded text-[9px] font-mono cursor-pointer whitespace-nowrap ${
                    previewZoomFit ? 'bg-cyan-400 text-slate-950 font-bold' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Ajustar
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('preview')}
                  className="px-1.5 py-0.5 rounded text-[9px] font-mono text-cyan-200 tabular-nums cursor-pointer"
                  title="Abrir controles de Zoom y Vista"
                >
                  {Math.round(effectivePreviewScale * 100)}%
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = Math.min(1600, Math.round(effectivePreviewScale * 100) + 50);
                    setPreviewZoomFit(false);
                    setPreviewZoomPct(next);
                  }}
                  title="Acercar"
                  className="p-0.5 rounded text-slate-300 hover:text-white cursor-pointer"
                >
                  <ZoomIn className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setPanMode((v) => !v)}
                  title="Mover / Paneo en la vista previa (o mantén Shift/botón central)"
                  className={`p-0.5 rounded cursor-pointer ${
                    panMode ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Move className="w-3 h-3" />
                </button>
                {(panOffset.x !== 0 || panOffset.y !== 0) && (
                  <button
                    type="button"
                    onClick={() => setPanOffset({ x: 0, y: 0 })}
                    title="Centrar vista"
                    className="p-0.5 rounded text-sky-300 hover:text-white cursor-pointer"
                  >
                    <Crosshair className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>

            {/* Animación Strip directly beneath Preview (Timeline + Frames + Velocidad FPS) */}
            <div className="p-2.5 rounded-xl border border-[#222a40] bg-[#131826] flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {effectiveSource === 'fluids' && !editableFrames ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setFluidLiveRunning((v) => !v)}
                        className="px-2.5 py-1 rounded-md bg-cyan-400 text-slate-950 font-bold text-[11px] flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        {fluidLiveRunning ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                        <span>{fluidLiveRunning ? 'Pausar' : 'Simular'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          fluidSimRef.current = createFluidSimState(fluidConfig, fxCanvasW, fxCanvasH);
                          setFluidLiveGrid(renderFluidStateToGrid(fluidSimRef.current, fluidConfig));
                        }}
                        className="px-2 py-1 rounded-md border border-[#2c3650] bg-[#1a2033] text-slate-200 text-[11px] flex items-center gap-1 cursor-pointer hover:bg-[#232b42] whitespace-nowrap"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reiniciar</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          if (frameByFrameActive) closeManualEditorCleanly();
                          setIsPlaying((v) => !v);
                        }}
                        className="px-2.5 py-1 rounded-md bg-cyan-400 text-slate-950 font-bold text-[11px] flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        {isPlaying && !frameByFrameActive ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                        <span>{isPlaying && !frameByFrameActive ? 'Pausa' : 'Reproducir'}</span>
                      </button>
                      <span className="text-[11px] font-mono text-slate-300 tabular-nums">
                        F{safeFrameIdx + 1}/{totalPreviewFrames}
                      </span>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <span className="text-[10px] font-mono text-slate-400">Frames:</span>
                  {[1, 4, 6, 8, 12].map((fc) => (
                    <button
                      key={fc}
                      type="button"
                      onClick={() => {
                        setSequenceFrameCount(fc);
                        setGenConfig((p) => ({ ...p, frameCount: fc, animated: fc > 1 }));
                      }}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono cursor-pointer tabular-nums ${
                        sequenceFrameCount === fc
                          ? 'bg-amber-400 text-slate-950 font-bold'
                          : 'bg-[#1a2033] text-slate-400 hover:text-white'
                      }`}
                    >
                      {fc}
                    </button>
                  ))}
                </div>
              </div>

              <StudioSlider
                variant="compact"
                label="Velocidad FPS"
                value={previewFps}
                min={2}
                max={24}
                step={1}
                unit="fps"
                onChange={setPreviewFps}
              />

              {/* Interactive Timeline Track */}
              <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                <span className="text-[9px] font-mono text-slate-500 uppercase mr-1 shrink-0">Timeline:</span>
                {activeSequenceFrames.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      setPreviewFrameIdx(idx);
                    }}
                    className={`min-w-[26px] h-6 px-1.5 rounded text-[10px] font-mono tabular-nums shrink-0 border cursor-pointer flex items-center justify-center ${
                      safeFrameIdx === idx
                        ? 'bg-cyan-400/25 border-cyan-400 text-cyan-100 font-bold'
                        : 'bg-[#171c2b] border-[#263048] text-slate-400 hover:text-slate-100 hover:border-slate-500'
                    }`}
                    title={`Frame ${idx + 1}`}
                  >
                    {idx + 1}
                  </button>
                ))}
              </div>
            </div>

            {/* Smart & Adaptive Canvas Bar */}
            <SmartCanvasBar
              title="Lienzo Interno FX Lab"
              mode={fxSmartMode}
              onChangeMode={setFxSmartMode}
              width={fxCanvasW}
              height={fxCanvasH}
              onChangeDimensions={(nw, nh) => handleResizeFxWorkspace(nw, nh, false)}
              onFitToContent={handleFitFxToContent}
              metrics={fxMetrics}
              showExtensionOverlay={fxShowBoundsOverlay}
              onToggleExtensionOverlay={() => setFxShowBoundsOverlay((v) => !v)}
              minDim={16}
              maxDim={fxSmartMode === 'infinite' ? 768 : 512}
              compact
            />

            {/* Full Manual FX Editor Toolbar (opens cleanly at any moment) */}
            <FxManualEditorToolbar
              active={frameByFrameActive}
              tool={paintTool}
              paintColor={paintColor}
              paintSize={paintSize}
              fillMode={fillMode}
              fillTolerance={fillTolerance}
              selection={manualSelection}
              quickSwatches={useMemo(
                () => {
                  void manualHistoryRev;
                  return extractFxGridQuickColors(currentPreviewGrid, 12);
                },
                [currentPreviewGrid, manualHistoryRev]
              )}
              canUndo={manualUndoRef.current.length > 0}
              canRedo={manualRedoRef.current.length > 0}
              safeFrameIdx={safeFrameIdx}
              totalFrames={totalPreviewFrames}
              fxCanvasW={fxCanvasW}
              fxCanvasH={fxCanvasH}
              onToggleActive={() => {
                if (!frameByFrameActive) {
                  openManualEditorNow();
                } else {
                  closeManualEditorCleanly();
                }
              }}
              onSelectTool={(t) => {
                if (!frameByFrameActive) {
                  openManualEditorNow();
                }
                setPaintTool(t);
                if (t === 'color') manualColorInputRef.current?.click();
              }}
              onChangeColor={setPaintColor}
              onChangeSize={setPaintSize}
              onChangeFillMode={setFillMode}
              onChangeFillTolerance={setFillTolerance}
              onClearSelection={() => setManualSelection(null)}
              onTransformAction={handleManualTransform}
              onUndo={handleManualUndo}
              onRedo={handleManualRedo}
              onAddBlankFrame={() => {
                const list = ensureEditableFrames();
                pushManualUndoSnapshot(list);
                const next = [...list];
                next.splice(safeFrameIdx + 1, 0, createBlankFxGrid(fxCanvasW, fxCanvasH));
                setEditableFrames(next);
                setSequenceFrameCount(next.length);
                setPreviewFrameIdx(safeFrameIdx + 1);
              }}
              onDuplicateFrame={() => {
                const list = ensureEditableFrames();
                pushManualUndoSnapshot(list);
                const next = [...list];
                next.splice(safeFrameIdx + 1, 0, cloneFxGrid(list[safeFrameIdx]));
                setEditableFrames(next);
                setSequenceFrameCount(next.length);
                setPreviewFrameIdx(safeFrameIdx + 1);
              }}
              onInterpolateFrame={() => {
                const list = ensureEditableFrames();
                if (list.length < 2) return;
                pushManualUndoSnapshot(list);
                const nextIdx = (safeFrameIdx + 1) % list.length;
                const mid = interpolateFxFrames(list[safeFrameIdx], list[nextIdx]);
                const next = [...list];
                next.splice(safeFrameIdx + 1, 0, mid);
                setEditableFrames(next);
                setSequenceFrameCount(next.length);
                setPreviewFrameIdx(safeFrameIdx + 1);
              }}
              onClearFrame={() => {
                const list = ensureEditableFrames();
                pushManualUndoSnapshot(list);
                setEditableFrames(
                  list.map((g, i) => (i === safeFrameIdx ? createBlankFxGrid(fxCanvasW, fxCanvasH) : g))
                );
              }}
              onDeleteFrame={() => {
                const list = ensureEditableFrames();
                if (list.length <= 1) return;
                pushManualUndoSnapshot(list);
                const next = list.filter((_, i) => i !== safeFrameIdx);
                setEditableFrames(next);
                setSequenceFrameCount(next.length);
                setPreviewFrameIdx(Math.max(0, safeFrameIdx - 1));
              }}
              onReturnToLive={() => {
                setManualSelection(null);
                setSelectionDraft(null);
                setEditableFrames(null);
                setFrameByFrameActive(false);
                setIsPlaying(true);
              }}
            />

            {/* Active Learning Mode Guide Banner */}
            {learningMode && (
              <div className="p-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 flex flex-col gap-1.5 text-[10px]">
                <div className="flex items-center justify-between text-emerald-200 font-bold">
                  <span className="flex items-center gap-1">
                    <GraduationCap className="w-3.5 h-3.5" />
                    <span>Modo Aprendizaje Activo</span>
                  </span>
                  <span className="font-mono text-[9px] text-emerald-300/80 uppercase">
                    Fuente: {effectiveSource}
                  </span>
                </div>
                {activeLearningExample ? (
                  <div className="text-slate-200 space-y-1">
                    <div className="font-semibold text-amber-200">{activeLearningExample.name}</div>
                    <p className="text-slate-300 leading-snug">{activeLearningExample.howBuilt}</p>
                    <div className="text-[9px] text-cyan-200">
                      <strong>Qué ajustar primero:</strong> {activeLearningExample.keyParamsToTweak.join(' · ')}
                    </div>
                  </div>
                ) : (
                  <p className="text-slate-300 leading-snug">
                    Combina capas en <strong>Componentes</strong>, ajusta la silueta en <strong>Forma</strong> o cambia <strong>Paleta</strong> y <strong>Materiales</strong> sin destruir tu efecto base.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* ===================================================== */}
          {/* RIGHT: 12-SECTION MODULAR WORKSPACE CONTENT           */}
          {/* ===================================================== */}
          <div className="flex-1 min-w-0 min-h-0 overflow-y-auto p-4 flex flex-col gap-4 text-xs">

            {/* --------------------------------------------------- */}
            {/* TAB: DESCUBRIR (INICIO RÁPIDO + RECIENTES + NUEVOS) */}
            {/* --------------------------------------------------- */}
            {activeTab === 'discover' && (
              <FxDiscoverPanel
                pixelFxCatalog={pixelFxCatalog}
                libraryPresets={libraryPresets}
                personalAssets={personalAssets}
                favorites={favorites}
                recents={recents}
                onQuickStart={handleQuickStart}
                onOpenPixelFx={(entry) => {
                  handleSelectPixelFxEntry(entry, 'preview');
                  setActiveTab('shape');
                }}
                onOpenPreset={(preset) => loadRecipeIntoWorkspace(preset.recipe)}
                onOpenRecent={handleOpenRecentEntry}
                onOpenAsset={handleOpenAssetForEditing}
                onToggleFavorite={handleToggleFavoriteId}
                onGoToSection={(t) => navigateWorkspace(t)}
              />
            )}

            {/* --------------------------------------------------- */}
            {/* TAB: FORMA (SILUETA, ESCALA, SIMETRÍA, ÁMBITO FX)   */}
            {/* --------------------------------------------------- */}
            {activeTab === 'shape' && (
              <FxShapePanel
                morphology={morphology}
                deformers={deformers}
                baseGuide={baseGuide}
                editScope={fxEditScope}
                onChangeEditScope={setFxEditScope}
                onChangeMorphology={setMorphology}
                onChangeDeformers={setDeformers}
                onChangeBaseGuide={setBaseGuide}
                onResetShape={() => {
                  setMorphology({ ...DEFAULT_FX_MORPHOLOGY });
                  setDeformers({ ...DEFAULT_FX_DEFORMERS });
                  onShowToast?.('Forma y deformadores restaurados.');
                }}
                onOpenBaseGuideSection={() => {
                  setComponentsSubView('base');
                  setActiveTab('components');
                }}
              />
            )}

            {/* --------------------------------------------------- */}
            {/* TAB: PREVIEW (ZOOM CONTINUO, PANEO, EDITOR MANUAL)  */}
            {/* --------------------------------------------------- */}
            {activeTab === 'preview' && (
              <div className="flex flex-col gap-3.5">
                <div className="p-3.5 rounded-xl border border-cyan-500/35 bg-[#121726] flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
                      <Eye className="w-4 h-4 text-cyan-300" />
                      <span>Vista Previa, Zoom Continuo y Paneo</span>
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      El escenario izquierdo se amplía automáticamente. Haz zoom con la rueda del ratón o desplaza la vista con Paneo / Shift+arrastrar.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!frameByFrameActive) {
                        openManualEditorNow();
                        onShowToast?.('Editor Manual abierto y listo para dibujar píxel a píxel.');
                      } else {
                        closeManualEditorCleanly();
                      }
                    }}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                      frameByFrameActive
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-amber-400/20 border border-amber-400/60 text-amber-100 hover:bg-amber-400 hover:text-slate-950'
                    }`}
                  >
                    <Paintbrush className="w-3.5 h-3.5" />
                    <span>{frameByFrameActive ? 'Cerrar Editor Manual' : 'Abrir Editor Manual'}</span>
                  </button>
                </div>

                {/* Continuous Zoom & Presets */}
                <div className="p-3.5 rounded-xl border border-[#26304a] bg-[#151a2a] flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-100">Control de Zoom Continuo</span>
                    <span className="text-[11px] font-mono text-cyan-300 tabular-nums">
                      {previewZoomFit ? `Auto (${Math.round(effectivePreviewScale * 100)}%)` : `${previewZoomPct}%`}
                    </span>
                  </div>
                  <StudioSlider
                    variant="compact"
                    label="Zoom (%)"
                    value={previewZoomFit ? Math.round(effectivePreviewScale * 100) : previewZoomPct}
                    min={25}
                    max={1600}
                    step={25}
                    unit="%"
                    onChange={(v) => {
                      setPreviewZoomFit(false);
                      setPreviewZoomPct(v);
                    }}
                  />
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPreviewZoomFit(true)}
                      className={`px-2.5 py-1 rounded-md text-[11px] border cursor-pointer whitespace-nowrap ${
                        previewZoomFit
                          ? 'bg-cyan-400 text-slate-950 border-cyan-300 font-bold'
                          : 'bg-[#101421] border-[#26304a] text-slate-300 hover:border-cyan-400/50'
                      }`}
                    >
                      Ajustar
                    </button>
                    {[100, 200, 400, 800, 1200, 1600].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => {
                          setPreviewZoomFit(false);
                          setPreviewZoomPct(pct);
                        }}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-mono border cursor-pointer tabular-nums ${
                          !previewZoomFit && previewZoomPct === pct
                            ? 'bg-cyan-400 text-slate-950 border-cyan-300 font-bold'
                            : 'bg-[#101421] border-[#26304a] text-slate-300 hover:border-cyan-400/50'
                        }`}
                      >
                        {pct / 100}x
                      </button>
                    ))}
                  </div>
                </div>

                {/* Panning & Canvas Alignment */}
                <div className="p-3.5 rounded-xl border border-[#26304a] bg-[#151a2a] grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-bold text-slate-100">Desplazamiento / Paneo</span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPanMode((v) => !v)}
                        className={`px-3 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                          panMode
                            ? 'bg-amber-400 text-slate-950 border-amber-300'
                            : 'bg-[#101421] border-[#26304a] text-slate-200 hover:border-cyan-400/60'
                        }`}
                      >
                        <Move className="w-3.5 h-3.5" />
                        <span>{panMode ? 'Paneo Activo (Arrastra)' : 'Activar Paneo'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPanOffset({ x: 0, y: 0 })}
                        className="px-3 py-1.5 rounded-lg border border-[#26304a] bg-[#101421] hover:border-cyan-400 text-[11px] text-slate-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Crosshair className="w-3.5 h-3.5 text-sky-300" />
                        <span>Centrar Vista</span>
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-bold text-slate-100">Lienzo Activo ({fxCanvasW}×{fxCanvasH}px)</span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleFitFxToContent}
                        className="px-3 py-1.5 rounded-lg border border-[#26304a] bg-[#101421] hover:border-emerald-400 text-[11px] text-emerald-200 font-semibold cursor-pointer whitespace-nowrap"
                      >
                        Ajustar Lienzo al Contenido
                      </button>
                      <button
                        type="button"
                        onClick={() => handleResizeFxWorkspace(canvasWidth, canvasHeight, false)}
                        className="px-3 py-1.5 rounded-lg border border-[#26304a] bg-[#101421] hover:border-cyan-400 text-[11px] text-slate-200 cursor-pointer whitespace-nowrap"
                      >
                        Restaurar {canvasWidth}×{canvasHeight}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Movement Detection Readout in Preview */}
                <div className="p-3.5 rounded-xl border border-[#26304a] bg-[#151a2a] flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-100">
                      Estado de Movimiento del Efecto
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setMovementConfig((prev) => ({
                            ...prev,
                            lockMovement: !prev.lockMovement,
                          }))
                        }
                        className={`px-2.5 py-1 rounded border text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                          movementConfig.lockMovement
                            ? 'bg-amber-400 text-slate-950 border-amber-300'
                            : 'bg-[#101421] border-[#26304a] text-slate-200 hover:border-amber-400/60'
                        }`}
                      >
                        {movementConfig.lockMovement ? 'Movimiento Bloqueado' : 'Bloquear Movimiento'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('movement')}
                        className="px-2.5 py-1 rounded border border-sky-400/50 bg-sky-500/15 hover:bg-sky-500/25 text-[11px] font-semibold text-sky-200 cursor-pointer whitespace-nowrap"
                      >
                        Abrir Movimiento
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { label: 'Flotación', active: motionIndicators.hasFloat },
                      { label: 'Oscilación', active: motionIndicators.hasOscillation },
                      { label: 'Temblor', active: motionIndicators.hasTremor },
                      { label: 'Turbulencia', active: motionIndicators.hasTurbulence },
                      { label: 'Centro Estabilizado', active: motionIndicators.stabilized },
                    ].map((item) => (
                      <span
                        key={item.label}
                        className={`px-2 py-0.5 rounded border text-[10px] font-medium ${
                          motionIndicators.locked
                            ? 'border-amber-400/30 bg-amber-950/20 text-amber-200/70'
                            : item.active
                            ? 'border-sky-400/50 bg-sky-500/15 text-sky-100'
                            : 'border-white/10 bg-black/25 text-slate-500'
                        }`}
                      >
                        {item.label}: {motionIndicators.locked ? 'Bloqueado' : item.active ? 'Activo' : 'Inactivo'}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* --------------------------------------------------- */}
            {/* TAB EXPORT: MULTI-FORMATO & BIBLIOTECA PERSONAL     */}
            {/* --------------------------------------------------- */}
            {activeTab === 'export' && (
              <div className="flex flex-col gap-3.5">
                <div className="p-2 rounded-xl border border-[#26304a] bg-[#121726] flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setExportSubView('export')}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                      exportSubView === 'export'
                        ? 'bg-emerald-400 text-slate-950'
                        : 'bg-[#1a2236] text-slate-300 hover:bg-[#232d47]'
                    }`}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Exportación (PNG / GIF / Sheet / JSON)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setExportSubView('personal')}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                      exportSubView === 'personal'
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-[#1a2236] text-slate-300 hover:bg-[#232d47]'
                    }`}
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                    <span>Biblioteca Personal ({personalAssets.length})</span>
                  </button>
                </div>

                {exportSubView === 'export' ? (
                  <FxExportPanel
                    effectName={effectName}
                    frames={activeSequenceFrames}
                    currentGrid={currentPreviewGrid}
                    fps={previewFps}
                    palette={extractSequencePalette(activeSequenceFrames, 24)}
                    recipe={buildCurrentRecipe()}
                    projectName={projectName}
                    onSaveToPersonalLibrary={(asset) => {
                      onSaveFxAssetToLibrary?.(asset);
                    }}
                    onShowToast={onShowToast}
                  />
                ) : (
                  <FxPersonalLibraryPanel
                    personalAssets={personalAssets}
                    localRecipes={libraryPresets}
                    onCreateNewFromCurrent={() => {
                      const asset = buildAssetLibraryItemFromFx({
                        name: effectName.trim() || 'Efecto Personal FX',
                        frames: activeSequenceFrames.length > 0 ? activeSequenceFrames : [currentPreviewGrid],
                        fps: previewFps,
                        tags: pixelFxConfig.tags || ['fx'],
                        folder: 'FX',
                        sourceProject: projectName,
                        origin: effectOrigin === 'ai' ? 'ai' : 'user',
                      });
                      onSaveFxAssetToLibrary?.(asset);
                      onShowToast?.(`Asset FX "${asset.name}" guardado en Biblioteca Personal.`);
                    }}
                    onEditAssetInFxLab={handleOpenAssetForEditing}
                    onEditRecipeInFxLab={(recipe) => loadRecipeIntoWorkspace(recipe)}
                    onInsertAssetToProject={
                      onInsertAssetToProject
                        ? (asset) => {
                            onInsertAssetToProject(asset);
                            onShowToast?.(`Asset "${asset.name}" insertado en el proyecto.`);
                          }
                        : undefined
                    }
                    onDuplicateAsset={
                      onSaveFxAssetToLibrary
                        ? (asset) => {
                            onSaveFxAssetToLibrary({
                              ...asset,
                              id: `asset-fx-copy-${Date.now()}`,
                              name: `${asset.name} (Copia)`,
                              createdAt: new Date().toISOString(),
                            });
                            onShowToast?.(`Asset "${asset.name}" duplicado.`);
                          }
                        : undefined
                    }
                    onUpdateAssetTags={onUpdateFxAssetTags}
                    onDeleteAsset={onDeleteFxAssetFromLibrary}
                    onDeleteRecipe={(id) => setLibraryPresets(deleteFxLibraryV2(id))}
                    onShowToast={onShowToast}
                  />
                )}
              </div>
            )}

            {/* --------------------------------------------------- */}
            {/* TAB: COMPONENTES INDEPENDIENTES, COMBINADOR & BASE  */}
            {/* --------------------------------------------------- */}
            {activeTab === 'components' && (
              <div className="flex flex-col gap-3.5">
                <div className="p-2 rounded-xl border border-[#26304a] bg-[#121726] flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      ['components', 'Componentes Independientes', <Layers key="c" className="w-3.5 h-3.5" />],
                      ['combiner', 'Combinador Híbrido (A + B + C)', <Sparkles key="m" className="w-3.5 h-3.5" />],
                      ['aura', 'Editor de Aura', <Flame key="a" className="w-3.5 h-3.5" />],
                      ['base', 'Guías FX Base', <Shapes key="b" className="w-3.5 h-3.5" />],
                    ] as const
                  ).map(([subId, lbl, ic]) => (
                    <button
                      key={subId}
                      type="button"
                      onClick={() => setComponentsSubView(subId)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer ${
                        componentsSubView === subId
                          ? 'bg-cyan-400 text-slate-950'
                          : 'bg-[#1a2236] text-slate-300 hover:bg-[#232d47]'
                      }`}
                    >
                      {ic}
                      <span>{lbl}</span>
                    </button>
                  ))}
                </div>

                {(componentsSubView === 'components' || componentsSubView === 'aura') && (
                  <FxComponentsPanel
                    key={componentsSubView}
                    modules={labModules}
                    selectedModuleId={selectedModuleId}
                    overlayOverActiveFx={overlayComponentsOverActiveFx}
                    activeBaseSourceLabel={
                      effectiveSource === 'pixelfx'
                        ? 'PixelFX'
                        : effectiveSource === 'fluids'
                        ? 'Fluido'
                        : effectiveSource === 'particles'
                        ? 'Partículas'
                        : 'Efecto Activo'
                    }
                    auraConfig={auraConfig}
                    initialSubView={componentsSubView === 'aura' ? 'aura' : 'components'}
                    onSelectModule={setSelectedModuleId}
                    onChangeModules={(next) => {
                      setLabModules(next);
                      if (effectiveSource === 'builder') {
                        setEditableFrames(null);
                        setFrameByFrameActive(false);
                      } else {
                        setOverlayComponentsOverActiveFx(true);
                      }
                    }}
                    onToggleOverlayMode={(enabled) => setOverlayComponentsOverActiveFx(enabled)}
                    onUseStandaloneComponents={() => {
                      setEditableFrames(null);
                      setFrameByFrameActive(false);
                      setOverlayComponentsOverActiveFx(false);
                      setLastProceduralSource('builder');
                    }}
                    onChangeAuraConfig={(next) => {
                      setEditableFrames(null);
                      setFrameByFrameActive(false);
                      setAuraConfig(next);
                      setLastProceduralSource('aura');
                      setEffectOrigin('manual');
                    }}
                    onActivateAuraSource={() => {
                      setEditableFrames(null);
                      setFrameByFrameActive(false);
                      setLastProceduralSource('aura');
                    }}
                  />
                )}

                {componentsSubView === 'base' && (
                  <FxBaseGuidePanel
                    baseGuide={baseGuide}
                    onChange={setBaseGuide}
                    onDrawOverBase={() => {
                      setBaseGuide((prev) => ({ ...prev, enabled: true, showAsOverlay: true }));
                      if (!editableFrames) {
                        setEditableFrames(
                          Array.from({ length: Math.max(1, sequenceFrameCount) }, () =>
                            createBlankFxGrid(fxCanvasW, fxCanvasH)
                          )
                        );
                      }
                      setFrameByFrameActive(true);
                      setFloatingManualHudOpen(true);
                      setIsPlaying(false);
                      restoreManualScroll();
                      onShowToast?.('Guía FX Base activa: dibuja directamente sobre el visualizador con el lápiz.');
                    }}
                    onBakeBaseToFrame={() => {
                      const baked = synthesizeFxBaseGuide({ ...baseGuide, enabled: true }, fxCanvasW, fxCanvasH);
                      setEditableFrames([baked]);
                      setSequenceFrameCount(1);
                      setPreviewFrameIdx(0);
                      setFrameByFrameActive(true);
                      setFloatingManualHudOpen(true);
                      setIsPlaying(false);
                      restoreManualScroll();
                      onShowToast?.('Silueta FX Base horneada a frame editable píxel a píxel.');
                    }}
                    onAddParticlesOverBase={() => {
                      setBaseGuide((prev) => ({ ...prev, enabled: true }));
                      setLastProceduralSource('builder');
                      setComponentsSubView('combiner');
                      onShowToast?.('FX Base mantenida como guía visual dentro de Combinador de Capas.');
                    }}
                    onSendBaseToAi={() => {
                      setBaseGuide((prev) => ({ ...prev, enabled: true }));
                      navigateWorkspace('ai');
                      onShowToast?.('Guía FX Base conectada como referencia para el Asistente IA.');
                    }}
                  />
                )}

                {componentsSubView === 'combiner' && (
                  <>
                    {/* Visual Formula Bar (A + B + C = Efecto) */}
                    <div className="p-2.5 rounded-xl border border-cyan-500/35 bg-[#10182a] flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-mono uppercase font-bold text-cyan-300 mr-1">
                        Combinador Modular:
                      </span>
                      {labModules
                        .filter((m) => m.enabled)
                        .map((m, idx, arr) => {
                          const roleInfo = FX_LAYER_ROLES.find((r) => r.id === (m.layerRole || 'base'));
                          return (
                            <React.Fragment key={m.id}>
                              <button
                                type="button"
                                onClick={() => setSelectedModuleId(m.id)}
                                className={`px-2 py-0.5 rounded border text-[10px] font-semibold flex items-center gap-1 cursor-pointer ${
                                  selectedModule?.id === m.id
                                    ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                                    : 'border-[#2c3857] bg-[#162038] text-slate-200'
                                }`}
                              >
                                <span
                                  className="w-2 h-2 rounded-full"
                                  style={{ backgroundColor: roleInfo?.color || '#22d3ee' }}
                                />
                                <span>{m.name}</span>
                              </button>
                              {idx < arr.length - 1 && <span className="text-amber-300 font-bold text-xs">+</span>}
                            </React.Fragment>
                          );
                        })}
                      <span className="text-emerald-300 font-bold text-xs mx-1">=</span>
                      <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 text-[10px] font-bold">
                        {effectName || 'Efecto Personalizado'}
                      </span>
                    </div>

                    {/* Explorador de 16 Componentes (1-Click Add to Current Effect) */}
                    <div className="p-3 rounded-xl border border-[#25304a] bg-[#141929] flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-mono uppercase tracking-wider text-cyan-300 font-semibold">
                          Explorador de Componentes FX (16 Categorías · Clic para añadir capa independiente)
                        </span>
                        <button
                          type="button"
                          onClick={() => navigateWorkspace('deformers')}
                          className="text-[10px] text-purple-300 hover:text-purple-200 font-semibold cursor-pointer"
                        >
                          Esculpir Morfología / Deformadores →
                        </button>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-1.5">
                        {FX_COMPONENT_EXPLORER.map((comp) => (
                          <button
                            key={comp.id}
                            type="button"
                            onClick={() => {
                              const nextMod = comp.createModule();
                              setEditableFrames(null);
                              setFrameByFrameActive(false);
                              setLabModules((prev) => [...prev, nextMod]);
                              setSelectedModuleId(nextMod.id);
                              setEffectOrigin('manual');
                              if (effectiveSource !== 'builder') {
                                setOverlayComponentsOverActiveFx(true);
                              }
                            }}
                            title={comp.desc}
                            className="px-2 py-1.5 rounded-lg border border-[#293450] bg-[#171e32] hover:border-cyan-400/70 hover:bg-[#1e2842] text-left transition-colors cursor-pointer flex items-center gap-1.5"
                          >
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: comp.accent }}
                            />
                            <span className="text-[10px] font-semibold text-slate-200 truncate">{comp.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Effect Combiner (e.g. Fuego + Electricidad + Humo) */}
                    <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/5 flex flex-wrap items-center gap-2">
                      <span className="text-[10px] font-mono uppercase font-bold text-amber-300">
                        Combinador Híbrido (A + B + Humo):
                      </span>
                      <select
                        value={combineTypeA}
                        onChange={(e) => setCombineTypeA(e.target.value as FxEffectType)}
                        className="h-7 px-2 rounded bg-[#161c2d] border border-[#2c3650] text-[11px]"
                      >
                        {FX_EFFECT_TYPES.map((e) => (
                          <option key={e.id} value={e.id}>{e.label}</option>
                        ))}
                      </select>
                      <span className="text-amber-300 font-bold">+</span>
                      <select
                        value={combineTypeB}
                        onChange={(e) => setCombineTypeB(e.target.value as FxEffectType)}
                        className="h-7 px-2 rounded bg-[#161c2d] border border-[#2c3650] text-[11px]"
                      >
                        {FX_EFFECT_TYPES.map((e) => (
                          <option key={e.id} value={e.id}>{e.label}</option>
                        ))}
                      </select>
                      <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer ml-1">
                        <input
                          type="checkbox"
                          checked={combineIncludeSmoke}
                          onChange={(e) => setCombineIncludeSmoke(e.target.checked)}
                          className="accent-amber-400"
                        />
                        <span>+ Humo</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          const nextMods = combineFxTypesIntoModules(combineTypeA, combineTypeB, combineIncludeSmoke);
                          setEditableFrames(null);
                          setFrameByFrameActive(false);
                          setOverlayComponentsOverActiveFx(false);
                          setLabModules(nextMods);
                          setSelectedModuleId(nextMods[0]?.id || '');
                          setLastProceduralSource('builder');
                          const la = FX_EFFECT_TYPES.find((x) => x.id === combineTypeA)?.label || combineTypeA;
                          const lb = FX_EFFECT_TYPES.find((x) => x.id === combineTypeB)?.label || combineTypeB;
                          setEffectName(`${la} + ${lb}${combineIncludeSmoke ? ' + Humo' : ''}`);
                          setEffectOrigin('manual');
                        }}
                        className="ml-auto px-3 py-1 rounded-md bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-[11px] cursor-pointer"
                      >
                        Combinar Capas
                      </button>
                    </div>

                    {/* Active FX Layers Stack + Selected Module Inspector */}
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                      <div className="md:col-span-5 flex flex-col gap-1.5">
                        <span className="text-[10px] font-mono uppercase text-slate-400">
                          Sistema de Capas FX ({labModules.length})
                        </span>
                        {labModules.map((mod) => {
                          const sel = selectedModule?.id === mod.id;
                          const roleMeta = FX_LAYER_ROLES.find((r) => r.id === (mod.layerRole || 'base'));
                          return (
                            <div
                              key={mod.id}
                              onClick={() => setSelectedModuleId(mod.id)}
                              className={`px-2.5 py-2 rounded-lg border flex items-center justify-between gap-2 cursor-pointer ${
                                sel
                                  ? 'bg-cyan-500/15 border-cyan-400 text-cyan-100'
                                  : 'bg-[#151a2a] border-[#26304a] text-slate-300 hover:bg-[#1a2135]'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setLabModules((prev) =>
                                      prev.map((m) => (m.id === mod.id ? { ...m, enabled: !m.enabled } : m))
                                    );
                                  }}
                                  className="text-slate-400 hover:text-white cursor-pointer"
                                >
                                  {mod.enabled ? <Eye className="w-3.5 h-3.5 text-emerald-400" /> : <EyeOff className="w-3.5 h-3.5" />}
                                </button>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-semibold text-[11px] truncate">{mod.name}</span>
                                    <span
                                      className="px-1 py-0.2 rounded text-[8px] font-mono border shrink-0"
                                      style={{
                                        color: roleMeta?.color || '#22d3ee',
                                        borderColor: `${roleMeta?.color || '#22d3ee'}55`,
                                        backgroundColor: `${roleMeta?.color || '#22d3ee'}18`,
                                      }}
                                    >
                                      {roleMeta?.label || 'Base'}
                                    </span>
                                  </div>
                                  <div className="text-[9px] font-mono text-slate-400">{mod.type} · {mod.blendMode}</div>
                                </div>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const dup = { ...mod, id: `mod-dup-${Date.now()}`, name: `${mod.name} II`, seed: mod.seed + 77 };
                                    setLabModules((prev) => [...prev, dup]);
                                    setSelectedModuleId(dup.id);
                                  }}
                                  title="Duplicar capa FX"
                                  className="p-1 rounded hover:bg-white/10 text-slate-400 cursor-pointer"
                                >
                                  <Copy className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={labModules.length <= 1}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setLabModules((prev) => prev.filter((m) => m.id !== mod.id));
                                  }}
                                  title="Eliminar capa FX"
                                  className="p-1 rounded hover:bg-rose-500/20 text-rose-300 disabled:opacity-30 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          );
                        })}

                        <div className="pt-1 flex flex-wrap gap-1">
                          {FX_LAB_MODULE_META_EXTENDED.slice(0, 8).map((meta) => (
                            <button
                              key={meta.type}
                              type="button"
                              onClick={() => {
                                const newMod: FxLabModule = {
                                  id: `mod-${meta.type}-${Date.now()}`,
                                  name: meta.label,
                                  type: meta.type,
                                  layerRole: 'base',
                                  enabled: true,
                                  blendMode: meta.defaultBlend,
                                  colorCore: meta.defaultColors[0],
                                  colorMid: meta.defaultColors[1],
                                  colorEdge: meta.defaultColors[2],
                                  scale: 100,
                                  density: 70,
                                  intensity: 85,
                                  speed: 100,
                                  opacity: 95,
                                  chaos: 40,
                                  angleDeg: 270,
                                  offsetX: 0,
                                  offsetY: 0,
                                  seed: Math.floor(Math.random() * 99999),
                                };
                                setEditableFrames(null);
                                setLabModules((prev) => [...prev, newMod]);
                                setSelectedModuleId(newMod.id);
                              }}
                              className="px-1.5 py-0.5 rounded border border-[#2a3552] bg-[#151b2d] hover:border-cyan-400 text-[9px] text-slate-300 flex items-center gap-0.5 cursor-pointer"
                            >
                              <Plus className="w-2.5 h-2.5 text-cyan-400" />
                              <span>{meta.label}</span>
                            </button>
                          ))}
                        </div>
                      </div>

                      {selectedModule && (
                        <div className="md:col-span-7 p-3 rounded-xl border border-[#26304a] bg-[#151a2a] flex flex-col gap-2.5">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <label className="flex flex-col gap-1">
                              <span className="text-[10px] text-slate-400">Nombre capa FX</span>
                              <input
                                type="text"
                                value={selectedModule.name}
                                onChange={(e) =>
                                  setLabModules((prev) =>
                                    prev.map((m) => (m.id === selectedModule.id ? { ...m, name: e.target.value } : m))
                                  )
                                }
                                className="h-7 px-2 rounded bg-[#101421] border border-[#2a3450] text-xs"
                              />
                            </label>
                            <label className="flex flex-col gap-1">
                              <span className="text-[10px] text-slate-400">Rol de Capa FX</span>
                              <select
                                value={selectedModule.layerRole || 'base'}
                                onChange={(e) =>
                                  setLabModules((prev) =>
                                    prev.map((m) =>
                                      m.id === selectedModule.id ? { ...m, layerRole: e.target.value as FxLayerRole } : m
                                    )
                                  )
                                }
                                className="h-7 px-2 rounded bg-[#101421] border border-[#2a3450] text-xs"
                              >
                                {FX_LAYER_ROLES.map((r) => (
                                  <option key={r.id} value={r.id}>{r.label}</option>
                                ))}
                              </select>
                            </label>
                            <label className="flex flex-col gap-1">
                              <span className="text-[10px] text-slate-400">Modo de fusión</span>
                              <select
                                value={selectedModule.blendMode}
                                onChange={(e) =>
                                  setLabModules((prev) =>
                                    prev.map((m) =>
                                      m.id === selectedModule.id ? { ...m, blendMode: e.target.value as LayerBlendMode } : m
                                    )
                                  )
                                }
                                className="h-7 px-2 rounded bg-[#101421] border border-[#2a3450] text-xs"
                              >
                                {BLEND_OPTIONS.map((b) => (
                                  <option key={b.value} value={b.value}>{b.label}</option>
                                ))}
                              </select>
                            </label>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-3">
                              <span className="text-[10px] text-slate-400">Colores:</span>
                              {(
                                [
                                  ['colorCore', 'Núcleo'],
                                  ['colorMid', 'Medio'],
                                  ['colorEdge', 'Borde'],
                                ] as const
                              ).map(([k, lbl]) => (
                                <label key={k} className="flex items-center gap-1 text-[10px]">
                                  <input
                                    type="color"
                                    value={selectedModule[k]}
                                    onChange={(e) =>
                                      setLabModules((prev) =>
                                        prev.map((m) => (m.id === selectedModule.id ? { ...m, [k]: e.target.value } : m))
                                      )
                                    }
                                    className="w-5 h-5 rounded cursor-pointer bg-transparent"
                                  />
                                  <span>{lbl}</span>
                                </label>
                              ))}
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                const saved = saveFxComponentLibrary({
                                  id: `clib-${Date.now()}`,
                                  name: selectedModule.name,
                                  category: guessComponentLibCategory(selectedModule),
                                  description: `Guardado desde ${effectName}`,
                                  module: { ...selectedModule },
                                  createdAt: new Date().toISOString(),
                                });
                                setComponentLibrary(saved);
                                onShowToast?.(`Componente "${selectedModule.name}" guardado en Biblioteca Reutilizable.`);
                              }}
                              className="px-2 py-1 rounded border border-emerald-500/45 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                            >
                              <PackagePlus className="w-3 h-3" />
                              <span>Guardar Componente</span>
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {(
                              [
                                ['scale', 'Escala', 15, 200, '%'],
                                ['density', 'Densidad', 10, 100, '%'],
                                ['intensity', 'Intensidad', 10, 100, '%'],
                                ['speed', 'Velocidad', 10, 200, '%'],
                                ['chaos', 'Caos', 0, 100, '%'],
                                ['angleDeg', 'Dirección', 0, 360, '°'],
                                ['offsetX', 'Posición X', -40, 40, '%'],
                                ['offsetY', 'Posición Y', -40, 40, '%'],
                              ] as const
                            ).map(([field, lbl, min, max, unit]) => (
                              <StudioSlider
                                key={field}
                                variant="compact"
                                label={lbl}
                                value={selectedModule[field]}
                                min={min}
                                max={max}
                                step={1}
                                unit={unit}
                                onChange={(v) =>
                                  setLabModules((prev) =>
                                    prev.map((m) => (m.id === selectedModule.id ? { ...m, [field]: v } : m))
                                  )
                                }
                              />
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Biblioteca de Componentes Reutilizables (9 Categorías) */}
                    <div className="p-3 rounded-xl border border-[#263250] bg-[#121726] flex flex-col gap-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-300 font-semibold">
                          Biblioteca de Componentes Reutilizables ({componentLibrary.length})
                        </span>
                        <div className="flex flex-wrap items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setComponentLibFilter('all')}
                            className={`px-1.5 py-0.5 rounded text-[9px] font-mono border cursor-pointer ${
                              componentLibFilter === 'all'
                                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-100 font-bold'
                                : 'bg-[#171e32] border-[#293554] text-slate-400'
                            }`}
                          >
                            Todos
                          </button>
                          {FX_COMPONENT_LIB_CATEGORIES.map((cat) => (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => setComponentLibFilter(cat.id)}
                              className={`px-1.5 py-0.5 rounded text-[9px] font-mono border cursor-pointer ${
                                componentLibFilter === cat.id
                                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-100 font-bold'
                                  : 'bg-[#171e32] border-[#293554] text-slate-400 hover:text-slate-200'
                              }`}
                            >
                              {cat.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-1.5 max-h-36 overflow-y-auto pr-1">
                        {componentLibrary
                          .filter((it) => componentLibFilter === 'all' || it.category === componentLibFilter)
                          .map((item) => (
                            <div
                              key={item.id}
                              className="px-2 py-1.5 rounded-lg border border-[#26314c] bg-[#161c2e] flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="text-[11px] font-bold text-slate-100 truncate">{item.name}</div>
                                <div className="text-[9px] text-slate-400 truncate">{item.description}</div>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const inserted: FxLabModule = {
                                      ...item.module,
                                      id: `mod-lib-${Date.now()}`,
                                      seed: Math.floor(Math.random() * 99999),
                                    };
                                    setEditableFrames(null);
                                    setFrameByFrameActive(false);
                                    setLabModules((prev) => [...prev, inserted]);
                                    setSelectedModuleId(inserted.id);
                                    onShowToast?.(`Componente "${item.name}" insertado en el efecto actual.`);
                                  }}
                                  className="px-2 py-0.5 rounded bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-cyan-100 text-[10px] font-bold cursor-pointer"
                                >
                                  + Insertar
                                </button>
                                {!item.id.startsWith('clib-default-') && (
                                  <button
                                    type="button"
                                    onClick={() => setComponentLibrary(deleteFxComponentLibrary(item.id))}
                                    className="p-1 rounded hover:bg-rose-500/20 text-rose-300 cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                      </div>
                    </div>

                    {/* 1-Click Modular Archetypes */}
                    <div className="p-3 rounded-xl border border-[#25304a] bg-[#141929] flex flex-col gap-2">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 font-semibold">
                        Recetas Modulares Rápidas
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {FX_MODULAR_PRESETS.map((mp) => (
                          <button
                            key={mp.id}
                            type="button"
                            onClick={() => {
                              setEditableFrames(null);
                              setFrameByFrameActive(false);
                              setOverlayComponentsOverActiveFx(false);
                              setLabModules(mp.modules.map((m) => ({ ...m })));
                              setSelectedModuleId(mp.modules[0]?.id || '');
                              setLastProceduralSource('builder');
                              setEffectName(mp.name);
                              setEffectOrigin('manual');
                            }}
                            className="p-2 rounded-lg border border-[#293450] bg-[#181f33] hover:border-cyan-400/60 text-left cursor-pointer"
                          >
                            <div className="font-bold text-[11px] text-slate-100">{mp.name}</div>
                            <div className="text-[10px] text-slate-400 truncate">{mp.tagline}</div>
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* --------------------------------------------------- */}
            {/* TAB: ILUMINACIÓN & ATMÓSFERA FX                     */}
            {/* --------------------------------------------------- */}
            {activeTab === 'lighting' && (
              <FxLightingPanel
                composer={materialComposer}
                isPixelFxActive={effectiveSource === 'pixelfx' && !editableFrames}
                pixelFxConfig={pixelFxConfig}
                onChangeComposer={setMaterialComposer}
                onChangePixelFxLight={(lightStrength) =>
                  setPixelFxConfig((prev) => ({ ...prev, lightStrength }))
                }
              />
            )}

            {/* --------------------------------------------------- */}
            {/* TAB: MOTOR CENTRAL DE PALETAS FX                    */}
            {/* --------------------------------------------------- */}
            {activeTab === 'palettes' && (
              <FxPalettesPanel
                policy={materialComposer.palettePolicy}
                studioPalettes={studioPalettes}
                sourceGrid={materialComposer.constructorMode ? null : rawSequenceFrames[safeFrameIdx] || null}
                selectedMaterial={selectedMaterial}
                currentSequenceColors={extractSequencePalette(activeSequenceFrames, 24)}
                onChangePolicy={(nextPolicy) =>
                  setMaterialComposer((prev) => ({ ...prev, palettePolicy: nextPolicy }))
                }
                onRestoreOriginalPalette={handleRestoreOriginalPalette}
                onSaveVariation={handleSavePaletteVariation}
                onSelectHistoryEntry={handleSelectPaletteHistoryEntry}
                onReplaceActiveColorsWithSwatchList={(colors, presetId) => {
                  setMaterialComposer((prev) => ({
                    ...prev,
                    palettePolicy: {
                      ...(prev.palettePolicy || createDefaultPalettePolicy()),
                      conserveCurrentPalette: true,
                      mode: 'custom',
                      customSource: 'custom_list',
                      customColors: colors.slice(0, 12),
                      selectedPresetId: (presetId || 'personalizada') as FxPresetPaletteId,
                    },
                  }));
                  onShowToast?.(`Fijados ${Math.min(12, colors.length)} colores en la paleta activa.`);
                }}
              />
            )}

            {/* --------------------------------------------------- */}
            {/* TAB: ANIMACIÓN, EDITOR MANUAL, DEFORMADORES, SMEARS */}
            {/* --------------------------------------------------- */}
            {activeTab === 'animation' && (
              <FxAnimationPanel
                isPlaying={isPlaying}
                previewFps={previewFps}
                sequenceFrameCount={sequenceFrameCount}
                frameByFrameActive={frameByFrameActive}
                hasEditableFrames={Boolean(editableFrames && editableFrames.length > 0)}
                morphology={morphology}
                deformers={deformers}
                smearConfig={smearConfig}
                initialSubView={animationSubView}
                onTogglePlay={() => {
                  if (frameByFrameActive) closeManualEditorCleanly();
                  setIsPlaying((v) => !v);
                }}
                onChangeFps={setPreviewFps}
                onChangeFrameCount={(fc) => {
                  setSequenceFrameCount(fc);
                  setGenConfig((p) => ({ ...p, frameCount: fc, animated: fc > 1 }));
                }}
                onOpenManualEditor={() => {
                  openManualEditorNow();
                  onShowToast?.('Editor Manual frame a frame abierto con las 10 herramientas listas.');
                }}
                onReturnToLive={() => {
                  setManualSelection(null);
                  setSelectionDraft(null);
                  setEditableFrames(null);
                  setFrameByFrameActive(false);
                  setIsPlaying(true);
                }}
                onInterpolateSequence={() => {
                  const list = ensureEditableFrames();
                  if (list.length < 2) return;
                  pushManualUndoSnapshot(list);
                  const nextIdx = (safeFrameIdx + 1) % list.length;
                  const mid = interpolateFxFrames(list[safeFrameIdx], list[nextIdx]);
                  const next = [...list];
                  next.splice(safeFrameIdx + 1, 0, mid);
                  setEditableFrames(next);
                  setSequenceFrameCount(next.length);
                  setPreviewFrameIdx(safeFrameIdx + 1);
                  onShowToast?.('Frame interpolado insertado en la secuencia.');
                }}
                onAutoAnimateStatic={(mode) => {
                  const animated = animateStaticFxFrame(currentPreviewGrid, sequenceFrameCount, mode);
                  setEditableFrames(animated);
                  setFrameByFrameActive(false);
                  setIsPlaying(true);
                  setEffectOrigin('modified');
                  onShowToast?.(`Secuencia animada (${animated.length} frames) generada.`);
                }}
                onChangeMorphology={setMorphology}
                onChangeDeformers={setDeformers}
                onChangeSmearConfig={(next) => {
                  setEditableFrames(null);
                  setFrameByFrameActive(false);
                  setSmearConfig(next);
                  setLastProceduralSource('smears');
                }}
                onActivateSmearSource={(title) => {
                  setEditableFrames(null);
                  setFrameByFrameActive(false);
                  setLastProceduralSource('smears');
                  if (title) setEffectName(title);
                  setEffectOrigin('manual');
                }}
              />
            )}
            {/* --------------------------------------------------- */}
            {/* TAB: BIBLIOTECA ESTRUCTURADA (5 GRUPOS + SUBVISTAS) */}
            {/* --------------------------------------------------- */}
            {activeTab === 'library' && (
              <>
                <input
                  ref={importPresetInputRef}
                  type="file"
                  accept=".json,.pxfx.json"
                  className="hidden"
                  onChange={handleImportPresetJsonFile}
                />
                <FxStructuredLibraryPanel
                  subView={librarySubView}
                  onChangeSubView={setLibrarySubView}
                  pixelFxCatalog={pixelFxCatalog}
                  libraryPresets={libraryPresets}
                  personalAssets={personalAssets}
                  favorites={favorites}
                  recents={recents}
                  search={librarySearch}
                  onChangeSearch={setLibrarySearch}
                  originFilter={libraryOriginFilter}
                  onChangeOriginFilter={setLibraryOriginFilter}
                  onOpenPixelFx={(entry) => {
                    handleSelectPixelFxEntry(entry, 'preview');
                    setActiveTab('shape');
                  }}
                  onOpenPreset={(preset) => loadRecipeIntoWorkspace(preset.recipe)}
                  onDuplicatePreset={(preset) => {
                    const dupId = `fx-dup-${Date.now()}`;
                    const next = saveFxLibraryV2({
                      ...preset,
                      id: dupId,
                      name: `${preset.name} (Copia)`,
                      origin: 'modified',
                      createdAt: new Date().toISOString(),
                      recipe: { ...preset.recipe, id: dupId, name: `${preset.name} (Copia)`, origin: 'modified' },
                    });
                    setLibraryPresets(next);
                  }}
                  onExportPreset={handleExportPresetJson}
                  onDeletePreset={(id) => setLibraryPresets(deleteFxLibraryV2(id))}
                  onOpenAsset={handleOpenAssetForEditing}
                  onOpenRecent={handleOpenRecentEntry}
                  onToggleFavorite={handleToggleFavoriteId}
                  onTriggerImportJson={() => importPresetInputRef.current?.click()}
                  subViewContent={
                    <>
                      {librarySubView === 'pixelfx' && (
                        <PixelFxLibraryPanel
                          selectedConfig={pixelFxConfig}
                          isPixelFxActive={effectiveSource === 'pixelfx' && !editableFrames}
                          engineUsed={pixelFxSynth?.engineUsed || 'pixelfx'}
                          fallbackReason={pixelFxSynth?.fallbackReason}
                          onSelectEffect={handleSelectPixelFxEntry}
                          onChangeConfig={(nextCfg) => {
                            setEditableFrames(null);
                            setFrameByFrameActive(false);
                            setPixelFxConfig(nextCfg);
                            setLastProceduralSource('pixelfx');
                          }}
                          onBakeToEditable={() => {
                            const baked = ensureEditableFrames();
                            onShowToast?.(`Efecto PixelFX horneado a ${baked.length} frames editables píxel a píxel.`);
                          }}
                          onOpenInMaterials={() => {
                            setLastProceduralSource('pixelfx');
                            setActiveTab('materials');
                          }}
                          onSaveAsOwnAsset={() => {
                            const asset = buildAssetLibraryItemFromFx({
                              name: effectName.trim() || 'PixelFX Propio',
                              frames: activeSequenceFrames.length > 0 ? activeSequenceFrames : [currentPreviewGrid],
                              fps: previewFps,
                              tags: pixelFxConfig.tags || ['pixelfx', 'fx'],
                              folder: 'FX',
                              sourceProject: projectName,
                              origin: effectOrigin === 'ai' ? 'ai' : 'user',
                            });
                            onSaveFxAssetToLibrary?.(asset);
                            onShowToast?.(`"${asset.name}" guardado como Asset Propio en Biblioteca Personal.`);
                          }}
                        />
                      )}

                      {librarySubView === 'examples' && (
                        <FxExamplesGalleryPanel
                          learningMode={learningMode}
                          onToggleLearningMode={() => setLearningMode((v) => !v)}
                          onSelectPreviewExample={(recipe) => {
                            loadRecipeIntoWorkspace(recipe, true);
                          }}
                          onOpenExample={(example, duplicateMode) => {
                            setActiveLearningExample(example);
                            const clonedRecipe: EditableFxRecipe = duplicateMode
                              ? {
                                  ...example.recipe,
                                  id: `fx-copy-${Date.now()}`,
                                  name: `${example.name} (Mi Versión)`,
                                  origin: 'modified',
                                }
                              : example.recipe;
                            loadRecipeIntoWorkspace(clonedRecipe, false);
                            onShowToast?.(
                              duplicateMode
                                ? `Duplicado "${example.name}" listo para modificar.`
                                : `Ejemplo "${example.name}" abierto en modo editable.`
                            );
                          }}
                        />
                      )}

                      {librarySubView === 'import' && (
                        <div className="flex flex-col gap-3.5">
                          <div className="p-3.5 rounded-xl border border-[#2a3654] bg-[#151a2a] flex flex-col gap-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <div className="font-bold text-slate-100">Importar FX Externos (PNG, WEBP, GIF, Sprite Sheets)</div>
                                <div className="text-[10px] text-slate-400">
                                  Recorta, divide en frames, recolorea, anima y edita frame a frame dentro de FX Lab.
                                </div>
                              </div>
                              <input
                                ref={importImageInputRef}
                                type="file"
                                accept="image/png,image/webp,image/gif,image/jpeg"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (!f) return;
                                  setImportFile(f);
                                  handleRunExternalImport(f);
                                  e.target.value = '';
                                }}
                              />
                              <button
                                type="button"
                                onClick={() => importImageInputRef.current?.click()}
                                className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-[11px] flex items-center gap-1.5 cursor-pointer"
                              >
                                <ImagePlus className="w-3.5 h-3.5" />
                                <span>Seleccionar Imagen / Sprite Sheet</span>
                              </button>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                              <label className="flex flex-col gap-1">
                                <span className="text-[10px] text-slate-400">Columnas</span>
                                <input type="number" min={1} max={32} value={importCols} onChange={(e) => setImportCols(Math.max(1, Number(e.target.value) || 1))} className="h-7 px-2 rounded bg-[#101421] border border-[#2a3450] font-mono text-xs" />
                              </label>
                              <label className="flex flex-col gap-1">
                                <span className="text-[10px] text-slate-400">Filas</span>
                                <input type="number" min={1} max={32} value={importRows} onChange={(e) => setImportRows(Math.max(1, Number(e.target.value) || 1))} className="h-7 px-2 rounded bg-[#101421] border border-[#2a3450] font-mono text-xs" />
                              </label>
                              <label className="flex flex-col gap-1">
                                <span className="text-[10px] text-slate-400">Recorte Sup</span>
                                <input type="number" min={0} value={importCropTop} onChange={(e) => setImportCropTop(Math.max(0, Number(e.target.value) || 0))} className="h-7 px-2 rounded bg-[#101421] border border-[#2a3450] font-mono text-xs" />
                              </label>
                              <label className="flex flex-col gap-1">
                                <span className="text-[10px] text-slate-400">Recorte Der</span>
                                <input type="number" min={0} value={importCropRight} onChange={(e) => setImportCropRight(Math.max(0, Number(e.target.value) || 0))} className="h-7 px-2 rounded bg-[#101421] border border-[#2a3450] font-mono text-xs" />
                              </label>
                              <label className="flex flex-col gap-1">
                                <span className="text-[10px] text-slate-400">Recorte Inf</span>
                                <input type="number" min={0} value={importCropBottom} onChange={(e) => setImportCropBottom(Math.max(0, Number(e.target.value) || 0))} className="h-7 px-2 rounded bg-[#101421] border border-[#2a3450] font-mono text-xs" />
                              </label>
                              <label className="flex flex-col gap-1">
                                <span className="text-[10px] text-slate-400">Recorte Izq</span>
                                <input type="number" min={0} value={importCropLeft} onChange={(e) => setImportCropLeft(Math.max(0, Number(e.target.value) || 0))} className="h-7 px-2 rounded bg-[#101421] border border-[#2a3450] font-mono text-xs" />
                              </label>
                            </div>

                            {importFile && (
                              <div className="flex items-center justify-between gap-2 text-[11px] bg-[#101421] px-2.5 py-1.5 rounded-lg border border-[#26304a]">
                                <span className="truncate text-emerald-300 font-mono">{importFile.name}</span>
                                <button
                                  type="button"
                                  onClick={() => handleRunExternalImport()}
                                  className="px-2.5 py-1 rounded bg-cyan-500/20 border border-cyan-400/50 text-cyan-200 font-semibold cursor-pointer"
                                >
                                  Re-cortar y Extraer Frames
                                </button>
                              </div>
                            )}
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div className="p-3 rounded-xl border border-[#26304a] bg-[#151a2a] flex flex-col gap-2.5">
                              <span className="font-bold text-[11px] text-slate-200">Recolorear FX Importado</span>
                              <div className="flex items-center gap-2">
                                {importRecolorPalette.map((c, idx) => (
                                  <input
                                    key={idx}
                                    type="color"
                                    value={c}
                                    onChange={(e) => {
                                      const next: [string, string, string, string] = [...importRecolorPalette];
                                      next[idx] = e.target.value;
                                      setImportRecolorPalette(next);
                                    }}
                                    className="w-7 h-7 rounded cursor-pointer bg-transparent"
                                  />
                                ))}
                                <button
                                  type="button"
                                  onClick={() => {
                                    const base = ensureEditableFrames();
                                    setEditableFrames(recolorFxFrames(base, importRecolorPalette));
                                    setEffectOrigin('modified');
                                    onShowToast?.('Paleta de recoloreo aplicada a todos los frames.');
                                  }}
                                  className="ml-auto px-3 py-1 rounded-md bg-amber-400 text-slate-950 font-bold text-[11px] cursor-pointer"
                                >
                                  Aplicar Color
                                </button>
                              </div>
                            </div>

                            <div className="p-3 rounded-xl border border-[#26304a] bg-[#151a2a] flex flex-col gap-2.5">
                              <span className="font-bold text-[11px] text-slate-200">Animar Efecto Estático</span>
                              <div className="flex items-center gap-2">
                                <select
                                  value={importAnimMode}
                                  onChange={(e) => setImportAnimMode(e.target.value as StaticFxAnimMode)}
                                  className="h-7 px-2 rounded bg-[#101421] border border-[#2a3450] text-[11px] flex-1"
                                >
                                  <option value="pulse">Pulso energético</option>
                                  <option value="expand">Expansión de impacto</option>
                                  <option value="scroll_up">Flujo ascendente (llama/humo)</option>
                                  <option value="jitter">Vibración eléctrica</option>
                                  <option value="dissolve">Disolución progresiva</option>
                                </select>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const animated = animateStaticFxFrame(currentPreviewGrid, sequenceFrameCount, importAnimMode);
                                    setEditableFrames(animated);
                                    setFrameByFrameActive(false);
                                    setIsPlaying(true);
                                    setEffectOrigin('modified');
                                    onShowToast?.(`Secuencia animada de ${animated.length} frames generada.`);
                                  }}
                                  className="px-3 py-1 rounded-md bg-cyan-400 text-slate-950 font-bold text-[11px] cursor-pointer"
                                >
                                  Animar ({sequenceFrameCount}f)
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}

                      {librarySubView === 'ai' && (
                        <FxGuidedAiPanel
                          form={guidedAiForm}
                          canvasWidth={canvasWidth}
                          isBusy={isAiBusy}
                          statusMsg={aiStatusMsg}
                          onChangeForm={(next) => {
                            setGuidedAiForm(next);
                            setGenConfig((p) => ({
                              ...p,
                              effectType: next.effectType,
                              detailLevel: next.detailLevel,
                              visualStyle: next.visualStyle,
                            }));
                          }}
                          onGenerateModularRecipe={handleGenerateAiModularRecipe}
                          onRunPixelAssist={handleRunOptionalAiAssist}
                        />
                      )}

                      {librarySubView === 'free' && (
                        <div className="flex flex-col gap-3.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-slate-200 flex items-center gap-1.5">
                              <Flame className="w-3.5 h-3.5 text-amber-400" />
                              <span>Sistema de Efectos Libres ({FX_EFFECT_TYPES.length} tipos · Sin IA)</span>
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setLastProceduralSource('editor');
                                  setGenConfig((p) => ({ ...p, seed: Math.floor(Math.random() * 99999) }));
                                }}
                                className="px-2.5 py-1 rounded-md bg-[#1a2236] border border-[#2d3855] hover:border-cyan-400 text-[11px] flex items-center gap-1 cursor-pointer"
                              >
                                <Shuffle className="w-3 h-3 text-cyan-400" /> Nueva Semilla
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  openManualEditorNow();
                                  onShowToast?.('Convertido a frames editables para dibujo manual píxel a píxel.');
                                }}
                                className="px-2.5 py-1 rounded-md bg-amber-400/15 border border-amber-400/40 text-amber-200 hover:bg-amber-400/25 text-[11px] flex items-center gap-1 cursor-pointer"
                              >
                                <Paintbrush className="w-3 h-3" /> Editar Píxel a Píxel
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                            {FX_EFFECT_TYPES.map((ef) => (
                              <button
                                key={ef.id}
                                type="button"
                                onClick={() => {
                                  setEditableFrames(null);
                                  setFrameByFrameActive(false);
                                  setLastProceduralSource('editor');
                                  setGenConfig((p) => ({
                                    ...p,
                                    effectType: ef.id,
                                    shape: ef.defaultShape,
                                    direction: ef.defaultDirection,
                                  }));
                                  setEffectName(`FX ${ef.label}`);
                                  setEffectOrigin('manual');
                                }}
                                className={`px-2 py-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                                  genConfig.effectType === ef.id
                                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-100 font-bold'
                                    : 'bg-[#151a2a] border-[#26304a] text-slate-300 hover:bg-[#1b2236]'
                                }`}
                              >
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                                    style={{ backgroundColor: ef.colors[1] }}
                                  />
                                  <span className="truncate text-[11px]">{ef.label}</span>
                                </div>
                              </button>
                            ))}
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            <label className="flex flex-col gap-1">
                              <span className="text-[10px] text-slate-400">Estilo Visual</span>
                              <select
                                value={genConfig.visualStyle}
                                onChange={(e) => {
                                  setLastProceduralSource('editor');
                                  setGenConfig((p) => ({ ...p, visualStyle: e.target.value as FxVisualStyle }));
                                }}
                                className="h-7 px-2 rounded bg-[#161c2d] border border-[#2c3650] text-[11px]"
                              >
                                {FX_VISUAL_STYLES.map((s) => (
                                  <option key={s.id} value={s.id}>{s.label}</option>
                                ))}
                              </select>
                            </label>
                            <label className="flex flex-col gap-1">
                              <span className="text-[10px] text-slate-400">Nivel de Detalle</span>
                              <select
                                value={genConfig.detailLevel}
                                onChange={(e) => {
                                  setLastProceduralSource('editor');
                                  setGenConfig((p) => ({ ...p, detailLevel: e.target.value as FxDetailLevel }));
                                }}
                                className="h-7 px-2 rounded bg-[#161c2d] border border-[#2c3650] text-[11px]"
                              >
                                {FX_DETAIL_LEVELS.map((d) => (
                                  <option key={d.id} value={d.id}>{d.label}</option>
                                ))}
                              </select>
                            </label>
                            <label className="flex flex-col gap-1">
                              <span className="text-[10px] text-slate-400">Forma Geométrica</span>
                              <select
                                value={genConfig.shape}
                                onChange={(e) => {
                                  setLastProceduralSource('editor');
                                  setGenConfig((p) => ({ ...p, shape: e.target.value as FxShapeType }));
                                }}
                                className="h-7 px-2 rounded bg-[#161c2d] border border-[#2c3650] text-[11px]"
                              >
                                {FX_SHAPES.map((s) => (
                                  <option key={s.id} value={s.id}>{s.label}</option>
                                ))}
                              </select>
                            </label>
                            <label className="flex flex-col gap-1">
                              <span className="text-[10px] text-slate-400">Dirección</span>
                              <select
                                value={genConfig.direction}
                                onChange={(e) => {
                                  setLastProceduralSource('editor');
                                  setGenConfig((p) => ({ ...p, direction: e.target.value as FxDirectionType }));
                                }}
                                className="h-7 px-2 rounded bg-[#161c2d] border border-[#2c3650] text-[11px]"
                              >
                                {FX_DIRECTIONS.map((d) => (
                                  <option key={d.id} value={d.id}>{d.label}</option>
                                ))}
                              </select>
                            </label>
                          </div>

                          <div className="p-2.5 rounded-xl border border-[#26304a] bg-[#151a2a] flex flex-wrap items-center gap-3">
                            <label className="flex items-center gap-1.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(genConfig.useCustomColors)}
                                onChange={(e) => setGenConfig((p) => ({ ...p, useCustomColors: e.target.checked }))}
                                className="accent-cyan-400"
                              />
                              <span className="text-[11px]">Usar colores personalizados</span>
                            </label>
                            {genConfig.useCustomColors && (
                              <>
                                <label className="flex items-center gap-1 text-[10px]">
                                  <input
                                    type="color"
                                    value={genConfig.customPrimaryColor || '#f97316'}
                                    onChange={(e) => setGenConfig((p) => ({ ...p, customPrimaryColor: e.target.value }))}
                                    className="w-5 h-5 cursor-pointer bg-transparent"
                                  />
                                  <span>Primario</span>
                                </label>
                                <label className="flex items-center gap-1 text-[10px]">
                                  <input
                                    type="color"
                                    value={genConfig.customSecondaryColor || '#fde047'}
                                    onChange={(e) => setGenConfig((p) => ({ ...p, customSecondaryColor: e.target.value }))}
                                    className="w-5 h-5 cursor-pointer bg-transparent"
                                  />
                                  <span>Secundario</span>
                                </label>
                              </>
                            )}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3 rounded-xl border border-[#26304a] bg-[#151a2a]">
                            {(
                              [
                                ['intensity', 'Intensidad', 10, 100, '%'],
                                ['scale', 'Escala', 20, 190, '%'],
                                ['density', 'Densidad', 10, 100, '%'],
                                ['brightness', 'Brillo', 40, 150, '%'],
                                ['saturation', 'Saturación', 0, 150, '%'],
                                ['opacity', 'Opacidad', 20, 100, '%'],
                                ['chaos', 'Caos', 0, 100, '%'],
                                ['visualSpeed', 'Velocidad', 20, 200, '%'],
                                ['length', 'Longitud', 30, 200, '%'],
                              ] as const
                            ).map(([k, lbl, min, max, unit]) => (
                              <StudioSlider
                                key={k}
                                variant="compact"
                                label={lbl}
                                value={genConfig.modifiers[k]}
                                min={min}
                                max={max}
                                step={1}
                                unit={unit}
                                onChange={(v) => {
                                  setLastProceduralSource('editor');
                                  setGenConfig((p) => ({ ...p, modifiers: { ...p.modifiers, [k]: v } }));
                                }}
                              />
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  }
                />
              </>
            )}

            {/* --------------------------------------------------- */}
            {/* TAB: PARTÍCULAS + ROCAS, PÚAS Y CÚMULOS             */}
            {/* --------------------------------------------------- */}
            {activeTab === 'particles' && (
              <div className="flex flex-col gap-3.5">
                <div className="p-2 rounded-xl border border-[#26304a] bg-[#121726] flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setParticlesSubView('particles')}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer ${
                      particlesSubView === 'particles'
                        ? 'bg-cyan-400 text-slate-950'
                        : 'bg-[#1a2236] text-slate-300 hover:bg-[#232d47]'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Emisor de Partículas (10 Plantillas)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setParticlesSubView('rocks')}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer ${
                      particlesSubView === 'rocks'
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-[#1a2236] text-slate-300 hover:bg-[#232d47]'
                    }`}
                  >
                    <Mountain className="w-3.5 h-3.5" />
                    <span>Rocas, Púas de Tierra & Cúmulos</span>
                  </button>
                </div>

                {particlesSubView === 'particles' && (
                  <>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-100">Plantillas de Partículas Pixel Art (10 tipos)</span>
                  <div className="flex items-center gap-1.5">
                    {effectiveSource !== 'particles' && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditableFrames(null);
                          setFrameByFrameActive(false);
                          setLastProceduralSource('particles');
                        }}
                        className="px-2.5 py-1 rounded-md bg-cyan-400 text-slate-950 font-bold text-[11px] cursor-pointer"
                      >
                        Activar en Lienzo
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setLastProceduralSource('particles');
                        setParticleConfig((p) => ({ ...p, seed: Math.floor(Math.random() * 99999) }));
                      }}
                      className="px-2.5 py-1 rounded-md bg-[#1a2236] border border-[#2d3855] hover:border-cyan-400 text-[11px] flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3 text-cyan-400" /> Emitir Nueva Semilla
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLastProceduralSource('particles');
                        setParticleConfig((p) => ({ ...p, count: Math.min(120, p.count + 16) }));
                      }}
                      className="px-2.5 py-1 rounded-md bg-cyan-500/15 border border-cyan-500/40 text-cyan-200 text-[11px] flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" /> Duplicar Emisión
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                  {PARTICLE_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => {
                        setEditableFrames(null);
                        setFrameByFrameActive(false);
                        setLastProceduralSource('particles');
                        setParticleConfig((p) => ({
                          ...p,
                          template: tpl.id,
                          ...tpl.defaults,
                        }));
                        setEffectName(`Partículas · ${tpl.label}`);
                        setEffectOrigin('manual');
                      }}
                      className={`p-2 rounded-lg border text-left cursor-pointer ${
                        particleConfig.template === tpl.id
                          ? 'bg-cyan-500/20 border-cyan-400 text-cyan-100'
                          : 'bg-[#151a2a] border-[#26304a] text-slate-300 hover:bg-[#1a2135]'
                      }`}
                    >
                      <div className="font-bold text-[11px]">{tpl.label}</div>
                      <div className="text-[9px] text-slate-400 truncate mt-0.5">{tpl.desc}</div>
                    </button>
                  ))}
                </div>

                <div className="p-3 rounded-xl border border-[#26304a] bg-[#151a2a] grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <StudioSlider variant="compact" label="Cantidad" value={particleConfig.count} min={4} max={120} step={1} onChange={(v) => setParticleConfig((p) => ({ ...p, count: v }))} />
                  <StudioSlider variant="compact" label="Tamaño" value={particleConfig.size} min={1} max={10} step={1} unit="px" onChange={(v) => setParticleConfig((p) => ({ ...p, size: v }))} />
                  <StudioSlider variant="compact" label="Variación tamaño" value={particleConfig.sizeVariance} min={0} max={100} step={1} unit="%" onChange={(v) => setParticleConfig((p) => ({ ...p, sizeVariance: v }))} />
                  <StudioSlider variant="compact" label="Velocidad" value={particleConfig.speed} min={5} max={200} step={1} unit="%" onChange={(v) => setParticleConfig((p) => ({ ...p, speed: v }))} />
                  <StudioSlider variant="compact" label="Dirección" value={particleConfig.directionDeg} min={0} max={360} step={1} unit="°" onChange={(v) => setParticleConfig((p) => ({ ...p, directionDeg: v }))} />
                  <StudioSlider variant="compact" label="Dispersión" value={particleConfig.spreadDeg} min={5} max={360} step={1} unit="°" onChange={(v) => setParticleConfig((p) => ({ ...p, spreadDeg: v }))} />
                  <StudioSlider variant="compact" label="Gravedad" value={particleConfig.gravity} min={-100} max={100} step={1} onChange={(v) => setParticleConfig((p) => ({ ...p, gravity: v }))} />
                  <StudioSlider variant="compact" label="Tiempo de vida" value={particleConfig.lifetime} min={20} max={100} step={1} unit="%" onChange={(v) => setParticleConfig((p) => ({ ...p, lifetime: v }))} />
                  <StudioSlider variant="compact" label="Origen X" value={particleConfig.originX} min={0} max={100} step={1} unit="%" onChange={(v) => setParticleConfig((p) => ({ ...p, originX: v }))} />
                  <StudioSlider variant="compact" label="Origen Y" value={particleConfig.originY} min={0} max={100} step={1} unit="%" onChange={(v) => setParticleConfig((p) => ({ ...p, originY: v }))} />
                </div>

                <div className="p-2.5 rounded-xl border border-[#26304a] bg-[#151a2a] flex items-center gap-4">
                  <span className="text-[11px] text-slate-400">Paleta de partículas:</span>
                  {(['Inicio', 'Medio', 'Final'] as const).map((lbl, idx) => (
                    <label key={lbl} className="flex items-center gap-1.5 text-[11px]">
                      <input
                        type="color"
                        value={particleConfig.colors[idx]}
                        onChange={(e) => {
                          const next: [string, string, string] = [...particleConfig.colors];
                          next[idx] = e.target.value;
                          setParticleConfig((p) => ({ ...p, colors: next }));
                        }}
                        className="w-5 h-5 cursor-pointer bg-transparent"
                      />
                      <span>{lbl}</span>
                    </label>
                  ))}
                </div>
                  </>
                )}

                {particlesSubView === 'rocks' && (
                  <>
                {/* Ataque de Púas de Tierra Generator Card */}
                <div className="p-3 rounded-xl border border-amber-500/40 bg-[#171522] flex flex-col gap-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Mountain className="w-4 h-4 text-amber-300 shrink-0" />
                      <div>
                        <div className="text-xs font-bold text-amber-100">
                          Generador: Ataque de Púas de Tierra (Suelo → Púas → Pilares → Rocas → Fragmentos)
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Genera la secuencia completa y luego edita cada púa, pilar, grieta o fragmento individualmente.
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const preset = createEarthSpikesAttackPreset(earthSpikesParams);
                        setEditableFrames(null);
                        setFrameByFrameActive(false);
                        setRockPieces(preset.pieces);
                        setRockClusters(preset.clusters);
                        setSelectedPieceId(preset.pieces[1]?.id || preset.pieces[0]?.id || '');
                        setSelectedClusterId(preset.clusters[0]?.id || '');
                        setEffectName('Ataque de Púas de Tierra');
                        setEffectOrigin('manual');
                        setLastProceduralSource('rocks');
                        onShowToast?.(`Generadas ${preset.pieces.length} piezas editables (suelo, púas, pilares y fragmentos).`);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-[11px] cursor-pointer"
                    >
                      Generar Ataque de Púas de Tierra
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    <StudioSlider
                      variant="compact"
                      label="Cantidad Púas"
                      value={earthSpikesParams.spikeCount}
                      min={2}
                      max={8}
                      step={1}
                      onChange={(v) => setEarthSpikesParams((p) => ({ ...p, spikeCount: v }))}
                    />
                    <StudioSlider
                      variant="compact"
                      label="Altura"
                      value={earthSpikesParams.heightScale}
                      min={50}
                      max={170}
                      step={5}
                      unit="%"
                      onChange={(v) => setEarthSpikesParams((p) => ({ ...p, heightScale: v }))}
                    />
                    <StudioSlider
                      variant="compact"
                      label="Anchura"
                      value={earthSpikesParams.widthScale}
                      min={50}
                      max={170}
                      step={5}
                      unit="%"
                      onChange={(v) => setEarthSpikesParams((p) => ({ ...p, widthScale: v }))}
                    />
                    <StudioSlider
                      variant="compact"
                      label="Vel. Aparición"
                      value={earthSpikesParams.emergeSpeed}
                      min={20}
                      max={100}
                      step={1}
                      unit="%"
                      onChange={(v) => setEarthSpikesParams((p) => ({ ...p, emergeSpeed: v }))}
                    />
                    <StudioSlider
                      variant="compact"
                      label="Curvatura"
                      value={earthSpikesParams.curvature}
                      min={0}
                      max={60}
                      step={1}
                      unit="°"
                      onChange={(v) => setEarthSpikesParams((p) => ({ ...p, curvature: v }))}
                    />
                  </div>
                </div>

                {/* Add piece bar */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-mono text-slate-400">Crear elemento:</span>
                  {ROCK_KIND_META.map((rk) => (
                    <button
                      key={rk.id}
                      type="button"
                      onClick={() => {
                        const np = createRandomRockPiece(rk.id, selectedCluster?.id || null, Date.now() + rockPieces.length * 37);
                        setEditableFrames(null);
                        setRockPieces((prev) => [...prev, np]);
                        setSelectedPieceId(np.id);
                      }}
                      className="px-2 py-1 rounded-md border border-[#2a3552] bg-[#161c2e] hover:border-amber-400 text-[10px] flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3 text-amber-400" />
                      <span>{rk.label}</span>
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                  {/* Pieces List */}
                  <div className="md:col-span-5 flex flex-col gap-2">
                    <span className="text-[10px] font-mono uppercase text-slate-400">
                      Piezas Individuales ({rockPieces.length})
                    </span>
                    <div className="flex flex-col gap-1 max-h-48 overflow-y-auto pr-1">
                      {rockPieces.map((piece) => (
                        <div
                          key={piece.id}
                          onClick={() => setSelectedPieceId(piece.id)}
                          className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 cursor-pointer ${
                            selectedPiece?.id === piece.id
                              ? 'bg-amber-400/15 border-amber-400 text-amber-100'
                              : 'bg-[#151a2a] border-[#26304a] text-slate-300 hover:bg-[#1a2135]'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-3 h-3 rounded-xs border border-white/20 shrink-0"
                              style={{ backgroundColor: piece.colorPrimary }}
                            />
                            <span className="truncate text-[11px] font-semibold">{piece.name}</span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                const dup: FxRockPiece = {
                                  ...piece,
                                  id: `rp-dup-${Date.now()}`,
                                  name: `${piece.name} II`,
                                  x: Math.min(88, piece.x + 8),
                                  y: Math.min(88, piece.y + 6),
                                  seed: piece.seed + 53,
                                };
                                setRockPieces((prev) => [...prev, dup]);
                                setSelectedPieceId(dup.id);
                              }}
                              className="p-1 rounded hover:bg-white/10 text-slate-400 cursor-pointer"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={rockPieces.length <= 1}
                              onClick={(e) => {
                                e.stopPropagation();
                                setRockPieces((prev) => prev.filter((p) => p.id !== piece.id));
                              }}
                              className="p-1 rounded hover:bg-rose-500/20 text-rose-300 disabled:opacity-30 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Clusters Section */}
                    <div className="p-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/5 flex flex-col gap-2 mt-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-mono uppercase font-bold text-emerald-300">
                          Cúmulos / Clusters ({rockClusters.length})
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const nc: FxRockCluster = {
                              id: `cluster-${Date.now()}`,
                              name: `Cúmulo ${rockClusters.length + 1}`,
                              offsetX: 0,
                              offsetY: 0,
                              scale: 100,
                              rotationDeg: 0,
                              burstSpeed: 40,
                              gravity: 45,
                            };
                            setRockClusters((prev) => [...prev, nc]);
                            setSelectedClusterId(nc.id);
                          }}
                          className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-200 text-[10px] cursor-pointer"
                        >
                          + Cúmulo
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-1">
                        {rockClusters.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => setSelectedClusterId(c.id)}
                            className={`px-2 py-0.5 rounded text-[10px] border cursor-pointer ${
                              selectedCluster?.id === c.id
                                ? 'bg-emerald-400 text-slate-950 font-bold border-emerald-300'
                                : 'bg-[#161d2e] border-[#2a3652] text-slate-300'
                            }`}
                          >
                            {c.name}
                          </button>
                        ))}
                      </div>

                      {selectedCluster && (
                        <div className="flex flex-col gap-1.5">
                          <StudioSlider variant="compact" label="Mover X" value={selectedCluster.offsetX} min={-45} max={45} step={1} unit="%" onChange={(v) => setRockClusters((prev) => prev.map((c) => (c.id === selectedCluster.id ? { ...c, offsetX: v } : c)))} />
                          <StudioSlider variant="compact" label="Mover Y" value={selectedCluster.offsetY} min={-45} max={45} step={1} unit="%" onChange={(v) => setRockClusters((prev) => prev.map((c) => (c.id === selectedCluster.id ? { ...c, offsetY: v } : c)))} />
                          <StudioSlider variant="compact" label="Escala Cúmulo" value={selectedCluster.scale} min={35} max={180} step={1} unit="%" onChange={(v) => setRockClusters((prev) => prev.map((c) => (c.id === selectedCluster.id ? { ...c, scale: v } : c)))} />
                          <StudioSlider variant="compact" label="Rotación Cúmulo" value={selectedCluster.rotationDeg} min={-180} max={180} step={1} unit="°" onChange={(v) => setRockClusters((prev) => prev.map((c) => (c.id === selectedCluster.id ? { ...c, rotationDeg: v } : c)))} />
                          <StudioSlider variant="compact" label="Expansión / Estallido" value={selectedCluster.burstSpeed} min={0} max={100} step={1} unit="%" onChange={(v) => setRockClusters((prev) => prev.map((c) => (c.id === selectedCluster.id ? { ...c, burstSpeed: v } : c)))} />
                          <StudioSlider variant="compact" label="Gravedad Cúmulo" value={selectedCluster.gravity} min={-40} max={100} step={1} onChange={(v) => setRockClusters((prev) => prev.map((c) => (c.id === selectedCluster.id ? { ...c, gravity: v } : c)))} />
                          <label className="flex items-center gap-1.5 text-[10px] text-emerald-200 pt-0.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(selectedCluster.emergeMode)}
                              onChange={(e) =>
                                setRockClusters((prev) =>
                                  prev.map((c) => (c.id === selectedCluster.id ? { ...c, emergeMode: e.target.checked } : c))
                                )
                              }
                              className="accent-emerald-400"
                            />
                            <span>Modo Emergente desde el Suelo (Púas / Pilares)</span>
                          </label>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Selected Piece Inspector */}
                  {selectedPiece && (
                    <div className="md:col-span-7 p-3 rounded-xl border border-[#26304a] bg-[#151a2a] flex flex-col gap-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-amber-200">Inspector de Pieza: {selectedPiece.name}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setRockPieces((prev) =>
                              prev.map((p) =>
                                p.id === selectedPiece.id
                                  ? { ...p, seed: Math.floor(Math.random() * 99999), rotationDeg: Math.floor(Math.random() * 360) }
                                  : p
                              )
                            )
                          }
                          className="px-2 py-0.5 rounded bg-[#1d2439] border border-[#2f3b5c] text-[10px] flex items-center gap-1 cursor-pointer"
                        >
                          <Shuffle className="w-3 h-3 text-amber-400" /> Variación Aleatoria
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <label className="flex flex-col gap-1">
                          <span className="text-[10px] text-slate-400">Tipo de pieza</span>
                          <select
                            value={selectedPiece.kind}
                            onChange={(e) => {
                              const k = e.target.value as FxRockPieceKind;
                              const meta = ROCK_KIND_META.find((r) => r.id === k);
                              setRockPieces((prev) =>
                                prev.map((p) =>
                                  p.id === selectedPiece.id
                                    ? {
                                        ...p,
                                        kind: k,
                                        colorPrimary: meta?.colors[0] || p.colorPrimary,
                                        colorHighlight: meta?.colors[1] || p.colorHighlight,
                                        colorShadow: meta?.colors[2] || p.colorShadow,
                                      }
                                    : p
                                )
                              );
                            }}
                            className="h-7 px-2 rounded bg-[#101421] border border-[#2a3450] text-[11px]"
                          >
                            {ROCK_KIND_META.map((r) => (
                              <option key={r.id} value={r.id}>{r.label}</option>
                            ))}
                          </select>
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-[10px] text-slate-400">Cúmulo asignado</span>
                          <select
                            value={selectedPiece.clusterId || ''}
                            onChange={(e) =>
                              setRockPieces((prev) =>
                                prev.map((p) =>
                                  p.id === selectedPiece.id ? { ...p, clusterId: e.target.value || null } : p
                                )
                              )
                            }
                            className="h-7 px-2 rounded bg-[#101421] border border-[#2a3450] text-[11px]"
                          >
                            <option value="">Independiente (sin cúmulo)</option>
                            {rockClusters.map((c) => (
                              <option key={c.id} value={c.id}>{c.name}</option>
                            ))}
                          </select>
                        </label>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <StudioSlider variant="compact" label="Posición X" value={selectedPiece.x} min={5} max={95} step={1} unit="%" onChange={(v) => setRockPieces((prev) => prev.map((p) => (p.id === selectedPiece.id ? { ...p, x: v } : p)))} />
                        <StudioSlider variant="compact" label="Posición Y" value={selectedPiece.y} min={5} max={95} step={1} unit="%" onChange={(v) => setRockPieces((prev) => prev.map((p) => (p.id === selectedPiece.id ? { ...p, y: v } : p)))} />
                        <StudioSlider variant="compact" label="Tamaño" value={selectedPiece.size} min={3} max={28} step={1} unit="px" onChange={(v) => setRockPieces((prev) => prev.map((p) => (p.id === selectedPiece.id ? { ...p, size: v } : p)))} />
                        <StudioSlider variant="compact" label="Proporción" value={Math.round(selectedPiece.aspect * 100)} min={45} max={210} step={5} unit="%" onChange={(v) => setRockPieces((prev) => prev.map((p) => (p.id === selectedPiece.id ? { ...p, aspect: v / 100 } : p)))} />
                        <StudioSlider variant="compact" label="Rotación" value={selectedPiece.rotationDeg} min={0} max={360} step={1} unit="°" onChange={(v) => setRockPieces((prev) => prev.map((p) => (p.id === selectedPiece.id ? { ...p, rotationDeg: v } : p)))} />
                        <StudioSlider variant="compact" label="Deformación / Grietas" value={selectedPiece.deform} min={0} max={100} step={1} unit="%" onChange={(v) => setRockPieces((prev) => prev.map((p) => (p.id === selectedPiece.id ? { ...p, deform: v } : p)))} />
                        <StudioSlider variant="compact" label="Curvatura Púa/Pilar" value={selectedPiece.curvature ?? 0} min={-60} max={60} step={1} unit="°" onChange={(v) => setRockPieces((prev) => prev.map((p) => (p.id === selectedPiece.id ? { ...p, curvature: v } : p)))} />
                        <StudioSlider variant="compact" label="Retardo Aparición" value={Math.round((selectedPiece.emergeOrder ?? 0) * 100)} min={0} max={100} step={5} unit="%" onChange={(v) => setRockPieces((prev) => prev.map((p) => (p.id === selectedPiece.id ? { ...p, emergeOrder: v / 100 } : p)))} />
                      </div>

                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        {(
                          [
                            ['colorHighlight', 'Luz'],
                            ['colorPrimary', 'Base'],
                            ['colorShadow', 'Sombra'],
                          ] as const
                        ).map(([k, lbl]) => (
                          <label key={k} className="flex items-center gap-1 text-[10px]">
                            <input
                              type="color"
                              value={selectedPiece[k]}
                              onChange={(e) =>
                                setRockPieces((prev) =>
                                  prev.map((p) => (p.id === selectedPiece.id ? { ...p, [k]: e.target.value } : p))
                                )
                              }
                              className="w-5 h-5 cursor-pointer bg-transparent"
                            />
                            <span>{lbl}</span>
                          </label>
                        ))}
                        <label className="flex items-center gap-1.5 text-[11px] ml-auto cursor-pointer">
                          <input
                            type="checkbox"
                            checked={selectedPiece.outline}
                            onChange={(e) =>
                              setRockPieces((prev) =>
                                prev.map((p) => (p.id === selectedPiece.id ? { ...p, outline: e.target.checked } : p))
                              )
                            }
                            className="accent-amber-400"
                          />
                          <span>Contorno Pixel Art</span>
                        </label>
                      </div>
                    </div>
                  )}
                </div>
                  </>
                )}
              </div>
            )}

            {/* --------------------------------------------------- */}
            {/* TAB: MOVIMIENTO EXPLÍCITO (UNIVERSAL)               */}
            {/* --------------------------------------------------- */}
            {activeTab === 'movement' && (
              <FxMovementPanel
                config={movementConfig}
                onChange={setMovementConfig}
                motionIndicators={motionIndicators}
                hasSourceMotion={motionIndicators.sourceOrigins.length > 0}
                onClearSourceTurbulence={() => {
                  setDeformers((prev) => ({
                    ...prev,
                    vibration: 0,
                    flow: 0,
                    turbulence: 0,
                    wave: 0,
                    distortion: 0,
                    organicMode: false,
                  }));
                  setFluidConfig((prev) => ({
                    ...prev,
                    turbulence: 0,
                    gravity: 0,
                    chaos: 0,
                    ripple: 0,
                  }));
                  setAuraConfig((prev) => ({
                    ...prev,
                    turbulence: 0,
                    components: {
                      ...prev.components,
                      ambientDistortion: {
                        ...prev.components.ambientDistortion,
                        enabled: false,
                      },
                    },
                  }));
                  setMaterialComposer((prev) => ({
                    ...prev,
                    energy: {
                      ...prev.energy,
                      vibration: 0,
                      turbulence: 0,
                    },
                  }));
                  onShowToast?.('Movimiento automático de origen limpiado. Ahora tienes control total.');
                }}
                onSyncSeed={() =>
                  setMovementConfig((prev) => ({
                    ...prev,
                    seed: (prev.seed * 73 + 19) % 9999,
                  }))
                }
              />
            )}

            {/* --------------------------------------------------- */}
            {/* TAB: FLUIDOS 2D CONTINUOS (8 TIPOS + LIENZO ADAPT)  */}
            {/* --------------------------------------------------- */}
            {activeTab === 'fluids' && (
              <div className="flex flex-col gap-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-cyan-200 flex items-center gap-1.5">
                      <Waves className="w-4 h-4 text-cyan-400" />
                      <span>Sistema de Fluidos 2D Continuos (Física Real + Tensión Superficial + Lienzo Adaptable)</span>
                    </span>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      {fxSmartMode === 'smart' || fxSmartMode === 'adaptive' || fxSmartMode === 'infinite'
                        ? `Lienzo adaptable activo (${fxCanvasW}×${fxCanvasH}px) · Respeta paleta actual`
                        : 'Modo lienzo fijo · Activa Inteligente/Adaptable abajo para expansión automática'}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(effectiveSource !== 'fluids' || editableFrames) && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditableFrames(null);
                          setFrameByFrameActive(false);
                          setLastProceduralSource('fluids');
                          setFluidLiveRunning(true);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-[11px] cursor-pointer"
                      >
                        Activar Simulación en Lienzo
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const res = bakeAdaptiveFluidFrames(
                          fluidConfig,
                          sequenceFrameCount,
                          fxCanvasW,
                          fxCanvasH,
                          fxSmartMode !== 'fixed',
                          fxSmartMode === 'infinite' ? 320 : 256
                        );
                        setEditableFrames(res.frames);
                        if (res.width !== fxCanvasW || res.height !== fxCanvasH) {
                          setFxCanvasW(res.width);
                          setFxCanvasH(res.height);
                        }
                        setFrameByFrameActive(true);
                        setFloatingManualHudOpen(true);
                        setIsPlaying(false);
                        setPreviewFrameIdx(0);
                        restoreManualScroll();
                        setEffectOrigin('manual');
                        onShowToast?.(`Fluido horneado a ${res.frames.length} frames (${res.width}×${res.height}px) editables.`);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-[11px] cursor-pointer"
                    >
                      Hornear (Adaptativo) a {sequenceFrameCount} Frames
                    </button>
                  </div>
                </div>

                {/* Native Smart / Adaptive / Infinite Canvas Controls inside Fluidos */}
                <SmartCanvasBar
                  title="Lienzo Adaptable de Fluidos"
                  mode={fxSmartMode}
                  onChangeMode={setFxSmartMode}
                  width={fxCanvasW}
                  height={fxCanvasH}
                  onChangeDimensions={(nw, nh) => handleResizeFxWorkspace(nw, nh, false)}
                  onFitToContent={handleFitFxToContent}
                  metrics={fxMetrics}
                  showExtensionOverlay={fxShowBoundsOverlay}
                  onToggleExtensionOverlay={() => setFxShowBoundsOverlay((v) => !v)}
                  minDim={16}
                  maxDim={fxSmartMode === 'infinite' ? 768 : 512}
                  compact
                />

                {/* 3 Fluid Scale Presets */}
                <div className="p-2.5 rounded-xl border border-[#26304a] bg-[#121726] flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-200">Escala del Fluido:</span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        ['small_drop', 'Gota pequeña', { density: 38, pressure: 32, speed: 65, expansion: 34 }],
                        ['medium_stream', 'Chorro mediano', { density: 64, pressure: 58, speed: 100, expansion: 58 }],
                        ['massive_torrent', 'Torrente masivo', { density: 92, pressure: 88, speed: 145, expansion: 85 }],
                      ] as const
                    ).map(([presetId, label, tuning]) => {
                      const activeScale = (fluidConfig.scalePreset || 'medium_stream') === presetId;
                      return (
                        <button
                          key={presetId}
                          type="button"
                          onClick={() => {
                            setEditableFrames(null);
                            setFrameByFrameActive(false);
                            setLastProceduralSource('fluids');
                            setFluidLiveRunning(true);
                            setFluidConfig((p) => ({
                              ...p,
                              scalePreset: presetId as FxFluidScalePreset,
                              ...tuning,
                            }));
                          }}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                            activeScale
                              ? 'bg-cyan-400 text-slate-950 border-cyan-300 font-bold'
                              : 'bg-[#151a2a] border-[#26304a] text-slate-300 hover:border-cyan-400/50'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Featured & Custom Fluid Types */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5">
                  {FLUID_TYPE_PRESETS.map((fp) => (
                    <button
                      key={fp.id}
                      type="button"
                      onClick={() => {
                        setEditableFrames(null);
                        setFrameByFrameActive(false);
                        setLastProceduralSource('fluids');
                        setFluidLiveRunning(true);
                        setFluidConfig((p) => {
                          const conservePal = Boolean(materialComposer.palettePolicy?.conserveCurrentPalette);
                          const nextDefaults = { ...fp.defaults };
                          if (conservePal && fp.id !== 'custom') {
                            delete nextDefaults.colors;
                          }
                          return {
                            ...p,
                            fluidType: fp.id as FxFluidType,
                            ...nextDefaults,
                          };
                        });
                        setEffectName(`Fluido · ${fp.label}`);
                        setEffectOrigin('manual');
                        setSingleBlendMode(
                          fp.id === 'liquid_energy' || fp.id === 'plasma' ? 'screen' : 'normal'
                        );
                      }}
                      className={`p-2 rounded-lg border text-left cursor-pointer ${
                        fluidConfig.fluidType === fp.id
                          ? 'bg-cyan-500/20 border-cyan-400 text-cyan-100'
                          : 'bg-[#151a2a] border-[#26304a] text-slate-300 hover:bg-[#1a2135]'
                      }`}
                    >
                      <div className="font-bold text-[11px]">{fp.label}</div>
                      <div className="text-[9px] text-slate-400 truncate">{fp.desc}</div>
                    </button>
                  ))}
                </div>

                {/* Emitter Modes */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-mono text-slate-400">Modo de Emisor:</span>
                  {(
                    [
                      ['splash', 'Salpicadura'],
                      ['stream', 'Chorro'],
                      ['wave', 'Ola'],
                      ['geyser', 'Géiser'],
                      ['pool', 'Estanque'],
                    ] as [FxFluidEmitterMode, string][]
                  ).map(([em, lbl]) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => {
                        setEditableFrames(null);
                        setLastProceduralSource('fluids');
                        setFluidConfig((p) => ({ ...p, emitterMode: em }));
                      }}
                      className={`px-2.5 py-1 rounded-md text-[11px] border cursor-pointer ${
                        fluidConfig.emitterMode === em
                          ? 'bg-amber-400 text-slate-950 font-bold border-amber-300'
                          : 'bg-[#151a2a] border-[#26304a] text-slate-300'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                {/* Continuous 2D Physics Parameters (Densidad, Peso, Viscosidad, Tensión, Turbulencia, Velocidad, Presión, Caos...) */}
                <div className="p-3 rounded-xl border border-[#26304a] bg-[#151a2a] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  <StudioSlider variant="compact" label="Densidad" value={fluidConfig.density} min={15} max={100} step={1} unit="%" onChange={(v) => setFluidConfig((p) => ({ ...p, density: v }))} />
                  <StudioSlider variant="compact" label="Peso (Gravedad)" value={fluidConfig.gravity ?? 50} min={-100} max={100} step={1} onChange={(v) => setFluidConfig((p) => ({ ...p, gravity: v }))} />
                  <StudioSlider variant="compact" label="Viscosidad" value={fluidConfig.viscosity} min={5} max={100} step={1} unit="%" onChange={(v) => setFluidConfig((p) => ({ ...p, viscosity: v }))} />
                  <StudioSlider variant="compact" label="Tensión superficial" value={fluidConfig.surfaceTension ?? 60} min={0} max={100} step={1} unit="%" onChange={(v) => setFluidConfig((p) => ({ ...p, surfaceTension: v }))} />
                  <StudioSlider variant="compact" label="Turbulencia" value={fluidConfig.turbulence} min={0} max={100} step={1} unit="%" onChange={(v) => setFluidConfig((p) => ({ ...p, turbulence: v }))} />
                  <StudioSlider variant="compact" label="Velocidad" value={fluidConfig.speed} min={10} max={200} step={1} unit="%" onChange={(v) => setFluidConfig((p) => ({ ...p, speed: v }))} />
                  <StudioSlider variant="compact" label="Presión" value={fluidConfig.pressure} min={10} max={100} step={1} unit="%" onChange={(v) => setFluidConfig((p) => ({ ...p, pressure: v }))} />
                  <StudioSlider variant="compact" label="Caos" value={fluidConfig.chaos ?? 32} min={0} max={100} step={1} unit="%" onChange={(v) => setFluidConfig((p) => ({ ...p, chaos: v }))} />
                  <StudioSlider variant="compact" label="Direccionalidad" value={fluidConfig.directionDeg} min={0} max={360} step={1} unit="°" onChange={(v) => setFluidConfig((p) => ({ ...p, directionDeg: v }))} />
                  <StudioSlider variant="compact" label="Inercia" value={fluidConfig.inertia ?? 68} min={0} max={100} step={1} unit="%" onChange={(v) => setFluidConfig((p) => ({ ...p, inertia: v }))} />
                  <StudioSlider variant="compact" label="Expansión" value={fluidConfig.expansion ?? 58} min={0} max={100} step={1} unit="%" onChange={(v) => setFluidConfig((p) => ({ ...p, expansion: v }))} />
                  <StudioSlider variant="compact" label="Contracción" value={fluidConfig.contraction ?? 38} min={0} max={100} step={1} unit="%" onChange={(v) => setFluidConfig((p) => ({ ...p, contraction: v }))} />
                  <StudioSlider variant="compact" label="Espuma" value={fluidConfig.foam} min={0} max={100} step={1} unit="%" onChange={(v) => setFluidConfig((p) => ({ ...p, foam: v }))} />
                  <StudioSlider variant="compact" label="Ondulación" value={fluidConfig.ripple} min={0} max={100} step={1} unit="%" onChange={(v) => setFluidConfig((p) => ({ ...p, ripple: v }))} />
                </div>

                {/* 4 Fluid Colors */}
                <div className="p-2.5 rounded-xl border border-[#26304a] bg-[#151a2a] flex flex-wrap items-center gap-3">
                  <span className="text-[11px] text-slate-400">Paleta del Fluido:</span>
                  {(['Espuma', 'Brillo', 'Cuerpo', 'Profundo'] as const).map((lbl, idx) => (
                    <label key={lbl} className="flex items-center gap-1.5 text-[11px]">
                      <input
                        type="color"
                        value={fluidConfig.colors[idx]}
                        onChange={(e) => {
                          const next: [string, string, string, string] = [...fluidConfig.colors];
                          next[idx] = e.target.value;
                          setFluidConfig((p) => ({ ...p, colors: next }));
                        }}
                        className="w-5 h-5 cursor-pointer bg-transparent"
                      />
                      <span>{lbl}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {/* --------------------------------------------------- */}
            {/* TAB: MATERIALES FX + SUPERFICIES (SUB-VISTA)        */}
            {/* --------------------------------------------------- */}
            {activeTab === 'materials' && (
              <div className="flex flex-col gap-3">
                <div className="p-2 rounded-xl border border-[#26304a] bg-[#121726] flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setMaterialsSubView('material')}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer ${
                      materialsSubView === 'material'
                        ? 'bg-cyan-400 text-slate-950'
                        : 'bg-[#1a2236] text-slate-300 hover:bg-[#232d47]'
                    }`}
                  >
                    <Palette className="w-3.5 h-3.5" />
                    <span>Materiales (18 tipos) & Estructura</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMaterialsSubView('surfaces')}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer ${
                      materialsSubView === 'surfaces'
                        ? 'bg-emerald-400 text-slate-950'
                        : 'bg-[#1a2236] text-slate-300 hover:bg-[#232d47]'
                    }`}
                  >
                    <Mountain className="w-3.5 h-3.5" />
                    <span>Superficies ({materialComposer.surfaces.filter((s) => s.enabled).length} activas)</span>
                  </button>
                </div>

                {materialsSubView === 'material' ? (
                  <FxMaterialStudioPanel
                    materials={materials}
                    selectedMaterial={selectedMaterial}
                    composer={materialComposer}
                    deformers={deformers}
                    studioPalettes={studioPalettes}
                    previewSourceGrid={rawSequenceFrames[safeFrameIdx] || null}
                    onSelectMaterial={(id: FxMaterialPresetId) => {
                      setSelectedMaterialId(id);
                      const found = materials.find((m) => m.id === id);
                      if (found) setSingleBlendMode(found.blendMode);
                    }}
                    onUpdateMaterial={(nextMat) =>
                      setMaterials((prev) => prev.map((m) => (m.id === nextMat.id ? nextMat : m)))
                    }
                    onChangeComposer={setMaterialComposer}
                    onChangeDeformers={setDeformers}
                    onApplyPresetCombo={(nextComposer, nextMat) => {
                      setEditableFrames(null);
                      setFrameByFrameActive(false);
                      setSelectedMaterialId(String(nextMat.id));
                      setMaterials((prev) => prev.map((m) => (m.id === nextMat.id ? nextMat : m)));
                      setMaterialComposer({
                        ...nextComposer,
                        palettePolicy: materialComposer.palettePolicy || nextComposer.palettePolicy,
                      });
                      setSingleBlendMode(nextMat.blendMode);
                      onShowToast?.(`Receta Material FX "${nextMat.name}" cargada en tiempo real.`);
                    }}
                    onRestoreOriginalPalette={handleRestoreOriginalPalette}
                    onSavePaletteVariation={handleSavePaletteVariation}
                    onSelectPaletteHistoryEntry={handleSelectPaletteHistoryEntry}
                    onBakeMaterialToEditable={handleBakeMaterialToEditable}
                    onSwitchTab={(t) => navigateWorkspace(t)}
                  />
                ) : (
                  <FxSurfacesPanel
                    composer={materialComposer}
                    selectedMaterial={selectedMaterial}
                    studioPalettes={studioPalettes}
                    previewSourceGrid={rawSequenceFrames[safeFrameIdx] || null}
                    onChangeComposer={setMaterialComposer}
                    onRestoreOriginalPalette={handleRestoreOriginalPalette}
                    onSavePaletteVariation={handleSavePaletteVariation}
                    onSelectPaletteHistoryEntry={handleSelectPaletteHistoryEntry}
                    onBackToMaterials={() => setMaterialsSubView('material')}
                  />
                )}
              </div>
            )}
          </div>
        </div>

        {/* ===================================================== */}
        {/* FOOTER: NAME, OUTPUT MODE, SAVE TO LIBRARY, APPLY     */}
        {/* ===================================================== */}
        <div className="px-4 py-2.5 border-t border-[#232b42] bg-[#141827] flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={effectName}
              onChange={(e) => setEffectName(e.target.value)}
              placeholder="Nombre del efecto..."
              className="h-8 px-2.5 rounded-lg bg-[#0f1320] border border-[#2b3654] text-xs font-semibold text-slate-100 w-48 outline-none focus:border-cyan-400"
            />
            <select
              value={outputLayerMode}
              onChange={(e) => setOutputLayerMode(e.target.value as FxLayerOutputMode)}
              className="h-8 px-2 rounded-lg bg-[#0f1320] border border-[#2b3654] text-[11px] text-slate-200"
              title="Modo de inserción en capas del proyecto"
            >
              <option value="per_component">Capas por componente</option>
              <option value="single">Capa única combinada</option>
            </select>
            {outputLayerMode === 'single' && (
              <select
                value={singleBlendMode}
                onChange={(e) => setSingleBlendMode(e.target.value as LayerBlendMode)}
                className="h-8 px-2 rounded-lg bg-[#0f1320] border border-[#2b3654] text-[11px] text-slate-200"
                title="Modo de fusión para capa única"
              >
                {BLEND_OPTIONS.map((b) => (
                  <option key={b.value} value={b.value}>{b.label}</option>
                ))}
              </select>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onSaveFxAssetToLibrary && (
              <button
                type="button"
                onClick={() => {
                  const asset = buildAssetLibraryItemFromFx({
                    name: effectName.trim() || 'Efecto Propio FX',
                    frames: activeSequenceFrames.length > 0 ? activeSequenceFrames : [currentPreviewGrid],
                    fps: previewFps,
                    tags: pixelFxConfig.tags || ['fx'],
                    folder: 'FX',
                    sourceProject: projectName,
                    origin: effectOrigin === 'ai' ? 'ai' : 'user',
                  });
                  onSaveFxAssetToLibrary(asset);
                  onShowToast?.(`Asset propio "${asset.name}" guardado en Biblioteca Personal.`);
                }}
                className="px-3 py-1.5 rounded-lg border border-emerald-500/45 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                title="Guardar efecto editado como Asset Propio en tu Biblioteca Personal"
              >
                <PackagePlus className="w-3.5 h-3.5" />
                <span>Guardar como Asset</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleSaveToLibrary}
              className="px-3 py-1.5 rounded-lg border border-[#2f3b5c] bg-[#1b2236] hover:bg-[#242e48] text-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <BookmarkPlus className="w-3.5 h-3.5 text-amber-400" />
              <span>Guardar en Biblioteca FX</span>
            </button>

            <button
              type="button"
              onClick={handleApplyToCanvas}
              className="px-4 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-lg cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Aplicar al Lienzo</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
