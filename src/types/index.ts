export type ToolType = 
  | 'pencil' 
  | 'eraser' 
  | 'bucket' 
  | 'eyedropper' 
  | 'line' 
  | 'vector_select'
  | 'direct_select'
  | 'rectangle' 
  | 'circle'
  | 'text'
  | 'dither' 
  | 'select' 
  | 'lasso'
  | 'magic_wand'
  | 'move'
  | 'canvas_edit'
  | 'smear'
  | 'hitbox'
  | 'hand'
  | 'zoom'
  | 'shading'
  | 'tile';

export type CanvasEditAnchor =
  | 'center'
  | 'top'
  | 'bottom'
  | 'left'
  | 'right'
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right';

export type CanvasEditOverflowMode = 'keep' | 'crop' | 'auto_expand';

export interface CanvasEditRect {
  /** Left offset in original canvas pixel coordinates (negative = expand left) */
  left: number;
  /** Top offset in original canvas pixel coordinates (negative = expand top) */
  top: number;
  /** Proposed canvas width in pixels (>= 1) */
  width: number;
  /** Proposed canvas height in pixels (>= 1) */
  height: number;
}

export interface CanvasEditConfig {
  anchor: CanvasEditAnchor;
  overflowMode: CanvasEditOverflowMode;
  snapToGrid: boolean;
  snapGridStep: number;
  snapToPixels: boolean;
  lockAspectRatio: boolean;
  symmetricGrowth: boolean;
  spritesheetMode: boolean;
  cellWidth: number;
  cellHeight: number;
}

export type MoveSubTool =
  | 'move_object'
  | 'move_layer'
  | 'move_selection'
  | 'move_reference'
  | 'direct_select';

export type SelectionSubTool =
  | 'general'
  | 'objects'
  | 'layers'
  | 'references'
  | 'vectors'
  | 'nodes';

export type LassoMode = 'free' | 'polygon' | 'magnetic';

export type BucketSubTool = 'solid' | 'gradient' | 'dither_gradient';

export type GradientType = 'linear' | 'radial' | 'angular' | 'reflected' | 'diamond';

export type GradientDitherAlgorithm = 'bayer' | 'ordered' | 'custom' | 'noise';

export type GradientPaletteMode = 'primary_secondary' | 'active_palette' | 'monochrome';

export interface GradientConfig {
  type: GradientType;
  ditherAlgorithm: GradientDitherAlgorithm;
  intensity: number; // 0..100
  scale: number; // 1..8
  contrast: number; // 0..100
  paletteMode: GradientPaletteMode;
  reverse: boolean;
  opacity: number; // 0.05..1
}

export type ShapeToolKind = 'rectangle' | 'ellipse' | 'polygon' | 'star' | 'arrow' | 'custom';

export type CustomShapePresetId =
  | 'heart'
  | 'shield'
  | 'bolt'
  | 'cloud'
  | 'speech'
  | 'cross'
  | 'diamond'
  | 'capsule';

export type EllipseArcType = 'full' | 'pie' | 'chord' | 'open';

export type ArrowHeadType = 'triangle' | 'stealth' | 'diamond' | 'double' | 'open';

export type ShapeRasterConfirmMode = 'keep_editable' | 'rasterize' | 'ask';

export type ShapeFillMode = 'none' | 'solid' | 'pattern' | 'dither' | 'gradient';

export type ShapePatternType = 'checker' | 'dots' | 'hlines' | 'vlines' | 'diagonal' | 'bricks';

export interface ShapeToolConfig {
  shapeKind: ShapeToolKind;
  roundedCorners: boolean;
  cornerRadius: number; // 0..24
  independentCorners?: boolean;
  cornerRadii?: [number, number, number, number]; // TL, TR, BR, BL
  bevel: number; // 0..12
  filled: boolean;
  fillMode: ShapeFillMode;
  strokeEnabled: boolean;
  strokeWidth: number; // 1..8
  innerStroke: boolean;
  innerStrokeWidth: number; // 1..4
  outerStroke: boolean;
  outerStrokeWidth: number; // 1..4
  antiAlias: boolean;
  pixelPerfect: boolean;
  pattern: ShapePatternType;
  useDither: boolean;
  useGradient: boolean;
  opacity?: number; // 0.05..1
  // Ellipse arc controls
  arcStartDeg?: number; // 0..360
  arcSweepPct?: number; // 5..100
  arcType?: EllipseArcType;
  // Polygon controls
  sides?: number; // 3..24
  innerRadiusRatio?: number; // 0.15..1
  vertexRoundness?: number; // 0..1
  // Star controls
  starPoints?: number; // 3..24
  starDepth?: number; // 0.15..0.95
  starSymmetry?: number; // -0.5..0.5
  // Arrow controls
  arrowShaftWidth?: number; // 0.1..0.9
  arrowHeadSize?: number; // 0.15..0.85
  arrowHeadType?: ArrowHeadType;
  arrowCurvature?: number; // -1..1
  // Custom preset
  customPreset?: CustomShapePresetId;
  // Parametric rasterization policy
  rasterPolicy?: ShapeRasterConfirmMode;
}

export interface ParametricShapeObject {
  id: string;
  name: string;
  kind: ShapeToolKind;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number; // degrees
  skewX: number; // degrees -60..60
  skewY: number; // degrees -60..60
  pivotX: number; // normalized 0..1
  pivotY: number; // normalized 0..1
  cornerOffsets?: [
    { dx: number; dy: number },
    { dx: number; dy: number },
    { dx: number; dy: number },
    { dx: number; dy: number }
  ];
  // Rectangle
  cornerRadius: number;
  independentCorners: boolean;
  cornerRadii: [number, number, number, number];
  bevel: number;
  // Ellipse
  arcStartDeg: number;
  arcSweepPct: number;
  arcType: EllipseArcType;
  // Polygon
  sides: number;
  innerRadiusRatio: number;
  vertexRoundness: number;
  // Star
  starPoints: number;
  starDepth: number;
  starSymmetry: number;
  // Arrow
  arrowShaftWidth: number;
  arrowHeadSize: number;
  arrowHeadType: ArrowHeadType;
  arrowCurvature: number;
  // Custom
  customPreset: CustomShapePresetId;
  // Styling
  fillColor: string;
  secondaryColor: string;
  strokeColor: string;
  filled: boolean;
  fillMode: ShapeFillMode;
  strokeEnabled: boolean;
  strokeWidth: number;
  innerStroke: boolean;
  innerStrokeWidth: number;
  outerStroke: boolean;
  outerStrokeWidth: number;
  opacity: number;
  antiAlias: boolean;
  pixelPerfect: boolean;
  pattern: ShapePatternType;
  useDither: boolean;
  useGradient: boolean;
  gradientType?: GradientType;
}

export type PencilBrushSubMode = 'pencil' | 'brush';

export interface EraserToolOptions {
  hardness: number; // 0..100
  opacity: number; // 0.05..1
  flow: number; // 0.05..1
  antiAlias: boolean;
  pixelPerfect: boolean;
  shape: BrushShape;
}

export interface BucketToolOptions {
  tolerance: number; // 0..255
  contiguous: boolean;
  allLayers: boolean;
  ignoreTransparency: boolean;
  expandPx: number; // 0..4
  globalFill: boolean;
}

export interface MagicWandOptions {
  tolerance: number; // 0..255
  contiguous: boolean;
  allLayers: boolean;
  continuousSelection: boolean;
  smooth: boolean;
}

export type SelectionBooleanMode = 'replace' | 'add' | 'subtract' | 'intersect';

export interface SelectionToolOptions {
  opMode: SelectionBooleanMode;
  fixedRatio: boolean;
  ratioW: number;
  ratioH: number;
  roundedCorners: boolean;
  cornerRadius: number;
  perfectCircle: boolean;
  smooth: boolean;
  rememberBooleanMode?: boolean;
}

export interface LiveSelectionPreview {
  opMode: SelectionBooleanMode;
  shape: 'rect' | 'ellipse' | 'lasso' | 'polygon';
  box?: { startX: number; startY: number; endX: number; endY: number };
  incomingMask: boolean[][];
  constrainRatio?: boolean;
  fromCenter?: boolean;
}

export interface MoveToolOptions {
  autoSelect: boolean;
  showControls: boolean;
  snapToGrid: boolean;
  snapToGuides: boolean;
}

export type OptionsBarDisplayMode = 'icon_text' | 'icon_only' | 'text_only';

export interface OptionsBarState {
  visible: boolean;
  displayMode: OptionsBarDisplayMode;
  collapsed: boolean;
  floating: boolean;
  floatX: number;
  floatY: number;
  floatWidth: number;
}

export interface ActiveFilterBarSession {
  filterId: string;
  name: string;
  intensity: number; // 0..100
  previewEnabled: boolean;
  beforeAfterSplit: boolean;
  splitPct: number; // 10..90
}

export type SelectionDisplayMode = 'marching_ants' | 'fill_only' | 'both' | 'outline_only';

export interface SelectionDisplayConfig {
  mode: SelectionDisplayMode;
  animationSpeed: number; // 0..100 (0 = static)
  borderColor: string;
  opacity: number; // 0.05..1
  thickness: number; // 1..4
}

export type ZoomToolMode = 'in' | 'out' | 'region';

export interface ZoomCommand {
  type: 'in' | 'out' | 'fit' | 'percent';
  percent?: number;
  nonce: number;
}

export type HitboxType =
  | 'hurtbox'
  | 'hitbox'
  | 'pushbox'
  | 'throwbox'
  | 'counterbox'
  | 'clashbox'
  | 'armorbox';

export type StageType = 'checkerboard' | 'training_grid' | 'dojo' | 'cyberpunk' | 'dark_arena';

export interface Hitbox {
  id: string;
  type: HitboxType;
  x: number;
  y: number;
  w: number;
  h: number;
  name?: string;
}

export interface LayerGroup {
  id: string;
  name: string; // Movement / Action / Folder name
  color: string;
  category?: 'Idle' | 'Movement' | 'Normal' | 'Special' | 'Reaction' | 'VFX';
  frameIndices: number[];
  parentGroupId?: string | null; // Nested folder support
  collapsed?: boolean;
  visible?: boolean;
  locked?: boolean;
  opacity?: number; // Group opacity multiplier (0..1)
  blendMode?: LayerBlendMode;
  playbackMode?: 'loop' | 'pingpong' | 'once';
  fps?: number;
  isReferenceGroup?: boolean; // Grupo dedicado de Capas de Referencia (no se exporta ni se fusiona)
}

export interface LayerAdjustmentConfig {
  hue: number; // -180 to 180
  saturation: number; // -100 to 100
  brightness: number; // -100 to 100
  contrast: number; // -100 to 100
  posterize: number; // 0 (off) or 2..16 levels
  invert: boolean;
  grayscale: boolean;
  sepia: boolean;
  tintColor: string;
  tintAmount: number; // 0 to 100
}

export type LayerType =
  | 'raster'
  | 'empty'
  | 'reference'
  | 'text'
  | 'vector'
  | 'adjustment'
  | 'smart'
  | 'ai'
  | 'animation'
  | 'temp';

export type LayerBlendMode =
  | 'normal'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'soft-light'
  | 'hard-light'
  | 'darken'
  | 'lighten'
  | 'color-dodge'
  | 'color-burn'
  | 'difference'
  | 'exclusion'
  | 'hue'
  | 'saturation'
  | 'color'
  | 'luminosity';

export type LayerMaskType = 'layer' | 'vector' | 'selection';

export interface LayerMask {
  type: LayerMaskType;
  pixels: number[][]; // 0..255 alpha mask per canvas pixel (255 = revealed, 0 = hidden)
  disabled?: boolean;
  inverted?: boolean;
  linked?: boolean;
  quickPreview?: boolean;
}

export type KeyframeEasing = 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out' | 'hold';

export interface LayerKeyframe {
  frameIndex: number;
  offsetX: number;
  offsetY: number;
  scale: number; // 0.25 .. 3.0
  opacity: number; // 0 .. 1
  easing: KeyframeEasing;
  note?: string;
}

export type TransformMode =
  | 'free'
  | 'scale'
  | 'rotate'
  | 'skew'
  | 'distort'
  | 'perspective'
  | 'warp';

export type TransformInterpolation = 'nearest' | 'bilinear' | 'bicubic' | 'auto';

export type TransformPivotPreset =
  | 'center'
  | 'top'
  | 'bottom'
  | 'left'
  | 'right'
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right'
  | 'custom';

export type TransformTargetScope = 'active_layer' | 'selected_layers' | 'group' | 'selection';
export type TransformFrameScope = 'current_frame' | 'selected_frames' | 'all_frames';

export interface TransformPoint {
  x: number;
  y: number;
}

export interface TransformSnapConfig {
  grid: boolean;
  pixel: boolean;
  guides: boolean;
  edges: boolean;
  objects: boolean;
}

export interface TransformParameters {
  mode: TransformMode;
  x: number;
  y: number;
  width: number;
  height: number;
  baseWidth: number;
  baseHeight: number;
  baseX: number;
  baseY: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
  skewX: number;
  skewY: number;
  pivotPreset: TransformPivotPreset;
  pivotX: number;
  pivotY: number;
  interpolation: TransformInterpolation;
  pixelPerfect: boolean;
  integerScale: boolean;
  pixelPerfectRotate: boolean;
  snapToGrid: boolean;
  antiAlias: boolean;
  nonDestructive: boolean;
  targetScope: TransformTargetScope;
  frameScope: TransformFrameScope;
  corners: [TransformPoint, TransformPoint, TransformPoint, TransformPoint];
  warpBulge: number;
  warpBendX: number;
  warpBendY: number;
  tileWrap: boolean;
  spritesheetStepX?: number;
  spritesheetStepY?: number;
  symmetryMode: 'none' | 'horizontal' | 'vertical' | 'radial';
}

export type TransformActionId =
  | 'free'
  | 'scale'
  | 'rotate'
  | 'skew'
  | 'distort'
  | 'perspective'
  | 'warp'
  | 'flip_h'
  | 'flip_v'
  | 'rot_90_ccw'
  | 'rot_90_cw'
  | 'rot_180'
  | 'snap_grid'
  | 'center_canvas'
  | 'reset'
  | 'scale_2x_hq'
  | 'scale_3x_hq'
  | 'scale_4x_hq'
  | 'pp_rotate'
  | 'pp_resize'
  | 'sym_h'
  | 'sym_v'
  | 'sym_radial'
  | 'repeat'
  | 'tile_mode'
  | 'spritesheet_mode';

export type VectorCreationMode =
  | 'straight'
  | 'polyline'
  | 'bezier'
  | 'spline'
  | 'smooth'
  | 'freehand'
  | 'closed'
  | 'open';

export type VectorNodeType = 'corner' | 'smooth' | 'symmetric';

export type VectorStrokeProfile =
  | 'uniform'
  | 'tapered'
  | 'round'
  | 'square'
  | 'pixel_perfect'
  | 'calligraphic'
  | 'custom';

export type VectorCapStyle = 'butt' | 'square' | 'round';
export type VectorJoinStyle = 'miter' | 'round' | 'bevel';
export type VectorWidthMode = 'uniform' | 'variable' | 'per_node' | 'per_segment';
export type VectorSymmetryMode = 'none' | 'horizontal' | 'vertical' | 'radial' | 'custom';

export interface VectorSnapPrefs {
  grid: boolean;
  pixel: boolean;
  guides: boolean;
  nodes: boolean;
  objects: boolean;
}

export interface VectorDisplayPrefs {
  showNodes: boolean;
  showGuides: boolean;
  showTangents: boolean;
  showControlCurves: boolean;
  showThickness: boolean;
}

export interface VectorNode {
  id: string;
  x: number;
  y: number;
  inHandleX?: number;
  inHandleY?: number;
  outHandleX?: number;
  outHandleY?: number;
  nodeType: VectorNodeType;
  handlesBroken?: boolean;
  width?: number;
}

export interface VectorPath {
  id: string;
  name: string;
  mode: VectorCreationMode;
  closed: boolean;
  nodes: VectorNode[];
  color: string;
  widthMode: VectorWidthMode;
  strokeWidth: number;
  segmentWidths?: number[];
  profile: VectorStrokeProfile;
  customProfileStops?: number[];
  capStyle: VectorCapStyle;
  joinStyle: VectorJoinStyle;
  tension: number;
  smoothing: number;
  curveRadius: number;
  pixelPerfect: boolean;
  smartPixelCurve: boolean;
  penPressureEnabled: boolean;
  fillColor?: string | null;
}

export interface VectorToolConfig {
  mode: VectorCreationMode;
  widthMode: VectorWidthMode;
  strokeWidth: number;
  profile: VectorStrokeProfile;
  customProfileStops: number[];
  capStyle: VectorCapStyle;
  joinStyle: VectorJoinStyle;
  tension: number;
  smoothing: number;
  curveRadius: number;
  pixelPerfect: boolean;
  smartPixelCurve: boolean;
  penPressureEnabled: boolean;
  symmetryMode: VectorSymmetryMode;
  customSymmetryX: number;
  customSymmetryY: number;
  snap: VectorSnapPrefs;
  display: VectorDisplayPrefs;
  storeOnVectorLayer: boolean;
}

export type ReferenceLayerColorPreset =
  | 'original'
  | 'red'
  | 'blue'
  | 'green'
  | 'purple'
  | 'custom';

export type ReferenceLayerSourceKind =
  | 'png'
  | 'webp'
  | 'gif'
  | 'spritesheet'
  | 'sequence'
  | 'empty';

export interface LayerReferenceConfig {
  ghostMode: boolean;
  ghostOpacity: number; // 0.05..1
  colorizePreset: ReferenceLayerColorPreset;
  colorizeHex: string;
  colorizeStrength: number; // 0..1
  invertColors: boolean;
  scale: number; // 0.1..4.0
  rotation: number; // -180..180 deg
  offsetX: number;
  offsetY: number;
  lockEdit: boolean; // ☑ Bloquear edición
  lockMove: boolean; // ☑ Bloquear movimiento
  lockScale: boolean; // ☑ Bloquear escala
  onionSkinEnabled: boolean; // Papel Cebolla de Referencia (Frame anterior + actual + posterior)
  onionSkinPrevOpacity: number; // 0.05..0.85
  onionSkinNextOpacity: number; // 0.05..0.85
  sourceName?: string;
  sourceKind?: ReferenceLayerSourceKind;
}

export interface Layer {
  id: string;
  trackId?: string; // Stable project-wide layer track identifier across animation frames
  name: string;
  visible: boolean;
  locked: boolean;
  lockTransparency?: boolean;
  lockPixels?: boolean;
  lockPosition?: boolean;
  opacity: number;
  fillOpacity?: number; // 0 .. 1 independent Fill opacity (Photoshop Fill)
  blendMode?: LayerBlendMode;
  mask?: LayerMask | null;
  clippingMask?: boolean;
  pixels: (string | null)[][];
  groupId?: string | null;
  colorTag?: string; // Photoshop-style layer identification color
  layerType?: LayerType;
  referenceConfig?: LayerReferenceConfig;
  adjustment?: LayerAdjustmentConfig;
  smartSourceName?: string; // Preserved metadata for smart layers
  keyframes?: LayerKeyframe[]; // Per-layer hybrid After Effects keyframes
  nonDestructiveTransform?: Partial<TransformParameters> | null;
  transformSourcePixels?: (string | null)[][] | null;
  vectorPaths?: VectorPath[];
  parametricShapes?: ParametricShapeObject[];
  isGlobal?: boolean; // Global layer shared dynamically across all frames
  offCanvasPixels?: Record<string, string>; // Non-destructive off-canvas pixel cache ("x,y" -> color)
  parallaxSpeed?: number; // Stage work-mode horizontal parallax scroll multiplier (e.g. 0.2, 0.5, 1.0, 1.35)
  stagePlane?: string; // Semantic plane tag for Stage mode (e.g. 'sky', 'far', 'mid', 'near', 'ground', 'fg', 'fx')
  stageRole?: StageBuilderRole; // Modular Stage Builder role ('fondo' | 'tiles' | 'objetos' | 'decoracion' | 'parallax' | 'fx')
  tileMapData?: Record<string, string>; // "tileX,tileY" -> "tilesetId:tileId" metadata for autotiling & replace
  fxRecipe?: EditableFxRecipe | null; // Editable FX metadata so generated FX layers can be reopened and regenerated
  /** ID referencing an on-demand 256×256 sparse RGBA TiledLayerStore for large canvases/spritesheets */
  tiledStoreId?: string;
  /** Lightweight bump counter so React re-renders tiled viewport canvases without deep-cloning giant grids */
  tiledRevision?: number;
}

export interface ClipboardData {
  kind: 'layer' | 'selection';
  sourceName: string;
  sourceFrameIndex: number;
  originX: number;
  originY: number;
  width: number;
  height: number;
  pixels: (string | null)[][];
}

export type AssetCategory =
  | 'personajes'
  | 'npcs'
  | 'escenarios'
  | 'props'
  | 'tilesets'
  | 'fx'
  | 'particulas'
  | 'hud'
  | 'retratos'
  | 'armas'
  | 'audio'
  | 'musica'
  | 'voces'
  | 'animaciones'
  | 'personalizados';

export type AssetSourceKind =
  | 'selection'
  | 'layer'
  | 'group'
  | 'canvas'
  | 'fx'
  | 'frame'
  | 'animation'
  | 'tileset'
  | 'hud'
  | 'prop'
  | 'upload'
  | 'preset';

export type AssetOrigin = 'preset' | 'ai' | 'user';

export interface AssetMetadata {
  author: string;
  createdAt: string;
  palette: string[];
  resolution: string;
  sourceProject: string;
  durationSec?: number;
  mimeType?: string;
}

export interface AssetLibraryFrame {
  pixels: (string | null)[][];
  durationMs?: number;
}

export interface AssetLibraryItem {
  id: string;
  name: string;
  category: AssetCategory;
  origin: AssetOrigin;
  width: number;
  height: number;
  pixels: (string | null)[][];
  frames?: AssetLibraryFrame[]; // Multi-frame animation assets
  propViews?: PropMultiViewBundle; // Multi-angle previews (Frontal, Lateral, 3/4) for Props
  voxelModelSnapshot?: PropVoxelModel;
  assetSourceKind?: AssetSourceKind;
  createdAt: string;
  description?: string;
  folder?: string;
  tags?: string[];
  favorite?: boolean;
  mediaDataUrl?: string; // For audio (.wav/.mp3/.ogg) or reference high-res media
  metadata?: AssetMetadata;
}

export interface AssetBundle {
  id: string;
  name: string;
  description?: string;
  itemIds: string[];
  tags: string[];
  createdAt: string;
  color: string;
}

export type ReferenceBlendMode = 'normal' | 'multiply' | 'overlay' | 'screen' | 'difference';
export type ReferenceAnchorMode = 'canvas' | 'camera';

export interface ReferenceGroup {
  id: string;
  name: string;
  color: string;
  collapsed: boolean;
  visible: boolean;
}

export interface ReferenceItem {
  id: string;
  name: string;
  dataUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  groupId: string | null;
  visible: boolean;
  locked: boolean; // Non-editable by default (true)
  opacity: number; // 0..1
  blendMode: ReferenceBlendMode;
  scale: number; // 0.1..4.0
  rotation: number; // -180..180 deg
  flipX: boolean;
  flipY: boolean;
  x: number; // pixel or viewport offset
  y: number;
  anchor: ReferenceAnchorMode; // 'canvas' | 'camera'
  useAsAiGuide?: boolean;
  colorTag?: string;
  zOrder?: number;
  alwaysOnTop?: boolean;
  boardX?: number;
  boardY?: number;
  boardScale?: number;
  boardRotation?: number;
}

export interface PureRefConfig {
  enabled: boolean;
  alwaysOnTop: boolean;
  globalOpacity: number; // 0.1..1
  panX: number;
  panY: number;
  zoom: number;
}

export type UniversalSearchCategory =
  | 'Herramientas'
  | 'Paneles'
  | 'Animación'
  | 'Filtros y Ajustes'
  | 'Dithering'
  | 'Simetría'
  | 'Referencias'
  | 'Interfaz'
  | 'Atajos'
  | 'Ajustes';

export interface UniversalSearchItem {
  id: string;
  title: string;
  subtitle: string;
  category: UniversalSearchCategory;
  shortcut?: string;
  keywords?: string;
  onExecute: () => void;
}

export type FramePhase = 'startup' | 'active' | 'recovery' | 'neutral';

export interface TimelineEvent {
  id: string;
  type: 'sfx' | 'vfx' | 'camera' | 'hitbox' | 'custom';
  label: string;
}

export interface TimelineMarker {
  id: string;
  frameIndex: number;
  label: string;
  color: string;
}

export interface Frame {
  id: string;
  name: string;
  durationTicks: number; // in 60fps ticks
  durationMs?: number; // duration in milliseconds
  phase: FramePhase;
  layers: Layer[];
  hitboxes: Hitbox[];
  pivot?: { x: number; y: number };
  groupId?: string | null;
  colorLabel?: string; // Timeline frame label color
  note?: string; // Frame animator note
  events?: TimelineEvent[]; // Timeline triggers on this frame
  onHitAdvantage?: number; // Fighting game frame advantage override
  onBlockAdvantage?: number;
}

export interface AnimationClip {
  id: string;
  name: string;
  frameIndices: number[];
  loop: boolean;
  fps: number;
  playbackMode?: 'loop' | 'pingpong' | 'once';
}

export type ActionTag = LayerGroup;

export interface PalettePreset {
  id: string;
  name: string;
  description: string;
  colors: string[];
}

export interface SelectionArea {
  active: boolean;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  shape?: 'rect' | 'ellipse' | 'lasso' | 'polygon' | 'magic_wand';
  mask?: boolean[][];
  pixels?: (string | null)[][];
  isFloating?: boolean;
}

export type DummyBehaviorState =
  | 'idle'
  | 'walk'
  | 'jump'
  | 'block'
  | 'counter_hit'
  | 'guard_cancel';

export interface DummyOpponent {
  enabled: boolean;
  distance: number; // in pixels from center/P1
  showHurtbox: boolean;
  state?: DummyBehaviorState;
}

export interface GroundConfig {
  visible: boolean;
  groundY: number; // pixel row of ground line
  showShadow: boolean;
}

export interface CombatFxConfig {
  hitstop: boolean;
  screenShake: boolean;
}

export type CameraShakeDirection = 'both' | 'horizontal' | 'vertical';

export interface CameraShakeConfig {
  enabled: boolean;
  intensity: number; // 1..24 px
  durationMs: number; // 60..1200 ms
  frequencyHz: number; // 5..60 Hz
  direction: CameraShakeDirection;
}

export interface CameraKeyframe {
  frameIndex: number;
  x: number;
  y: number;
  zoom: number; // 0.5..2.5
  shakeTrigger?: boolean;
  easing: KeyframeEasing;
}

export type VectorRasterConfirmMode = 'keep' | 'rasterize' | 'ask';

export interface SmartDeleteCandidate {
  id: string;
  kind:
    | 'vector_nodes'
    | 'vector_path'
    | 'parametric_shape'
    | 'hitbox'
    | 'pixel_selection'
    | 'reference'
    | 'reference_group'
    | 'layer_single'
    | 'layers_multi'
    | 'layer_group'
    | 'frame_single'
    | 'frames_multi'
    | 'layer_keyframe'
    | 'camera_keyframe'
    | 'marker'
    | 'asset'
    | 'layer_mask'
    | 'adjustment_effect'
    | 'ai_element'
    | 'guide';
  label: string;
  detail: string;
  affectedCount: number;
  requiresConfirmation: boolean;
}

export type AiContextualMode = 'keep' | 'auto_detect' | 'custom' | 'adapt' | 'blend';

export type AiCoherenceLevel = 'low' | 'medium' | 'high' | 'max';

export type AiPoseFidelityLevel = 'low' | 'medium' | 'high' | 'exact';

export type AiReferenceMode = 'strict' | 'free';

export interface AiPreserveConstraints {
  pose: boolean;
  colors: boolean;
  silhouette: boolean;
  style: boolean;
  proportions: boolean;
  animation: boolean;
}

export interface AiPhaseOneAnalysis {
  detectedStyle: string;
  profileId: AiExternalProfileId;
  era: string;
  paletteCount: number;
  palette: string[];
  detectedPose: string;
  perspective: 'Lateral 2D' | '3/4' | 'Frontal' | 'Cenital / Mixta';
  outlinePx: number;
  shadingType: 'flat' | 'cel' | 'gradient_dither';
  lightDirection: 'top-left' | 'top-right' | 'top' | 'front' | 'rim';
  resolution: string;
  projectType: string;
  anatomyNotes: string;
  sourceLabel: string;
  analyzedByAi: boolean;
  analyzedAt: number;
  detectedCharacter?: string;
  fidelityLabel?: string;
}

export type AiWorkspaceSection =
  | 'personajes'
  | 'reconocimiento_referencias'
  | 'animaciones'
  | 'fx_lab'
  | 'escenarios'
  | 'hud_ui'
  | 'vista_3d_asistida'
  | 'asistente_iluminacion'
  | 'adaptacion_estilo'
  | 'proyecto_referencia'
  | 'diagnostico_ia'
  | 'biblioteca_ia'
  | 'configuracion_ia';

export type AiReferenceProjectId = 'kof' | 'sf_alpha' | 'guilty_gear' | 'custom_project';

export interface AiReferenceProjectProfile {
  id: AiReferenceProjectId;
  name: string;
  era: string;
  styleProfileId: AiExternalProfileId;
  outlinePx: number;
  shadingType: 'flat' | 'cel' | 'gradient_dither';
  palette: string[];
  spriteTraits: string;
  fxTraits: string;
  hudTraits: string;
  stageTraits: string;
  promptDirective: string;
}

export interface AiGenerationStatsSnapshot {
  totalGenerations: number;
  apiGenerations: number;
  localFallbacks: number;
  bySection: {
    personajes: number;
    poses: number;
    animaciones: number;
    fx: number;
    escenarios: number;
    hud: number;
  };
  totalOrphansRemoved: number;
  totalHolesFilled: number;
  totalAnatomicalFixes: number;
  totalQuantizedColors: number;
  poseLowFidelityCount: number;
  fxNoiseAlerts: number;
  styleChangesCount: number;
  lastUpdatedAt: number;
}

export interface AiDiagnosticAlert {
  id: string;
  severity: 'warning' | 'info' | 'ok';
  area: 'sprites' | 'poses' | 'fx' | 'hud' | 'estilo' | 'animaciones';
  title: string;
  detail: string;
  actionLabel?: string;
  actionSection?: AiWorkspaceSection;
}

export interface AiRecommendationsReport {
  generatedAt: number;
  problemsDetected: AiDiagnosticAlert[];
  improvableAreas: string[];
  futureFeatures: string[];
  stats: AiGenerationStatsSnapshot;
}

export interface AiSelfEvaluationAxis {
  key: 'sprites' | 'hud' | 'fx' | 'animaciones' | 'coherencia';
  label: string;
  score: number; // 0..100
  status: 'Optimo' | 'Mejorable' | 'Requiere atencion';
  observation: string;
}

export interface AiSelfEvaluationReport {
  evaluatedAt: number;
  evaluatedByAi: boolean;
  overallScore: number;
  axes: AiSelfEvaluationAxis[];
  summary: string;
  improvements: string[];
}

export type AiCharacterTaskMode =
  | 'create'
  | 'variation'
  | 'recolor'
  | 'outfit'
  | 'anatomy'
  | 'reference_adapt'
  | 'clean_sprite';

export type ReferenceBodyPartId =
  | 'head'
  | 'torso'
  | 'pelvis'
  | 'arm_l'
  | 'arm_r'
  | 'hand_l'
  | 'hand_r'
  | 'leg_l'
  | 'leg_r'
  | 'foot_l'
  | 'foot_r'
  | 'object';

export type ReferenceFlowMode = 'gif' | 'spritesheet' | 'single';

export interface SingleReferenceAnalysisSummary {
  poseLabel: string;
  perspectiveLabel: string;
  anatomyLabel: string;
  facingLabel: string;
  aspectRatioLabel: string;
  cogNote: string;
}

export type ReferenceSketchTool = 'circle' | 'box' | 'cylinder' | 'line';

export interface ReferenceBodyPartMarker {
  partId: ReferenceBodyPartId;
  label: string;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  w?: number;
  h?: number;
  manual: boolean;
  confidence: number;
}

export interface ReferenceRecognitionResult {
  sourceName: string;
  sourceType: 'image' | 'gif' | 'spritesheet';
  width: number;
  height: number;
  dataUrl: string;
  frameIndex: number;
  totalFrames: number;
  markers: ReferenceBodyPartMarker[];
  detectedByAi: boolean;
  notes: string;
}

export type Assisted25DTarget = 'layer' | 'composite';

export interface Assisted25DViewConfig {
  target: Assisted25DTarget;
  yawDeg: number; // -180..180
  pitchDeg: number; // -65..65
  rollDeg: number; // -180..180
  depthRelief: number; // 1..24
  perspective: number; // 0..100
  showWireGuides: boolean;
}

export type AssistedLightMode = 'top' | 'side' | 'rim' | 'bottom' | 'custom';
export type AssistedLightTarget = 'personaje' | 'objeto' | 'fx' | 'escenario';
export type AssistedLightVizMode = 'composite' | 'zones' | 'volume';

export interface AssistedLightConfig {
  mode: AssistedLightMode;
  target: AssistedLightTarget;
  vizMode: AssistedLightVizMode;
  lightX: number; // normalized -0.35..1.35
  lightY: number; // normalized -0.35..1.35
  lightZ: number; // 0.2..2.2
  intensity: number; // 0.1..2.0
  distanceFalloff: number; // 0..1
  relief: number; // 0.2..2.5
  color: string;
  ambientDarkness: number; // 0..0.9
}

export interface AiCharacterPreserveFlags {
  silhouette: boolean;
  proportions: boolean;
  posture: boolean;
  design: boolean;
  hair: boolean;
  outfit: boolean;
  accessories: boolean;
}

export type AiAnimationTaskMode =
  | 'generate'
  | 'fix'
  | 'cycle'
  | 'transition';

export type AiStageCategory =
  | 'fondos'
  | 'escenarios'
  | 'decoracion'
  | 'parallax'
  | 'tiles'
  | 'terreno'
  | 'mundo';

export type AiHudCategory =
  | 'barras_vida'
  | 'retratos'
  | 'temporizadores'
  | 'interfaces'
  | 'menus'
  | 'marcadores';

export interface AiCustomStyleConfig {
  name: string;
  description: string;
  outlinePx: number;
  shading: 'flat' | 'cel' | 'gradient_dither';
  palette: string[];
}

export interface AiQualityControlConfig {
  frameCount: number;
  detailLevel: 'low' | 'medium' | 'high' | 'ultra';
  smoothness: number; // 0..100
}

export type AiExternalProfileId =
  | 'nes'
  | 'gameboy'
  | 'snes'
  | 'sega_genesis'
  | 'cps1'
  | 'cps2'
  | 'snk_neogeo'
  | 'kof'
  | 'garou'
  | 'sf_alpha'
  | 'darkstalkers'
  | 'metal_slug'
  | 'guilty_gear'
  | 'blazblue'
  | 'skullgirls'
  | 'pixel_fantasy'
  | 'pixel_scifi'
  | 'pixel_cyberpunk'
  | 'pixel_rpg'
  | 'custom';

export interface ProjectContextAnalysis {
  visualStyle: string;
  detectedProfileId: AiExternalProfileId;
  era: string;
  activePalette: string[];
  resolution: string;
  uniqueColors: number;
  animationType: string;
  gameGenre: string;
  lineThickness: number;
  shadingType: 'flat' | 'cel' | 'gradient_dither';
  antiAliasLevel: 'none' | 'subtle' | 'heavy';
  lightDirection: 'top-left' | 'top-right' | 'top' | 'front' | 'rim';
  detailLevel: 'low' | 'medium' | 'high' | 'ultra';
  characterBounds?: { w: number; h: number } | null;
  detectedPose?: string;
  perspective?: 'Lateral 2D' | '3/4' | 'Frontal' | 'Cenital / Mixta';
}

export interface ProjectAiTrainingProfile {
  trainedAt: number;
  projectName: string;
  detectedProfileId: AiExternalProfileId;
  visualStyle: string;
  era: string;
  masterPalette: string[];
  uniqueColors: number;
  lineThickness: number;
  shadingType: 'flat' | 'cel' | 'gradient_dither';
  antiAliasLevel: 'none' | 'subtle' | 'heavy';
  lightDirection: 'top-left' | 'top-right' | 'top' | 'front' | 'rim';
  detailLevel: 'low' | 'medium' | 'high' | 'ultra';
  spriteLayerCount: number;
  stageLayerCount: number;
  hudLayerCount: number;
  fxLayerCount: number;
  activeReferenceCount: number;
  summary: string;
}

export interface AiPixelValidationStats {
  removedOrphans: number;
  filledHoles: number;
  prunedFragments: number;
  repairedEdges: number;
  quantizedColors: number;
  anatomicalFixes: number;
  totalPixelsAfter: number;
}

export interface AiExplanationReport {
  detectedStyle: string;
  targetStyleLabel: string;
  resolution: string;
  paletteCount: number;
  detectedPalette: string[];
  outlineThickness: number;
  shadingType: string;
  lightDirection: string;
  referenceUsed: string;
  referenceMode?: AiReferenceMode;
  coherenceLevel: AiCoherenceLevel;
  poseFidelity?: AiPoseFidelityLevel;
  detectedPose?: string;
  perspective?: string;
  detectedCharacter?: string;
  fidelityLabel?: string;
  appliedRestrictions: string[];
  decisionsTaken: string[];
  validationStats?: AiPixelValidationStats;
  generatedAt: number;
}

export type DitherPatternType =
  | 'checkered'
  | 'sparse'
  | 'dense'
  | 'horizontal'
  | 'bayer4'
  | 'diagonal'
  | 'custom';

export interface DitherConfig {
  enabled?: boolean;
  pattern: DitherPatternType;
  density: number; // 0..100
  scale?: number; // 1..8
  contrast?: number; // 0..100
  rotation: 0 | 90 | 180 | 270;
  randomness?: number; // 0..100
  blendMode?: 'replace' | 'mix' | 'secondary' | 'overlay';
  invert: boolean;
  smartLuminance: boolean;
  customMatrix?: number[][]; // 4x4 matrix of 0 | 1
}

export type BrushShape = 'square' | 'circle' | 'diamond' | 'slash_right' | 'slash_left' | 'spray';

export type BrushTextureType = 'none' | 'noise' | 'paper' | 'canvas' | 'dots' | 'crosshatch';

export interface BrushSettings {
  size: number;
  shape: BrushShape;
  spacing: number;
  hardness: number;
  opacity: number;
  flow?: number; // 0.05..1
  rotation?: number; // 0..360 deg
  texture?: BrushTextureType;
  textureStrength?: number; // 0..100
  airbrushMode?: boolean;
  smearEnabled?: boolean;
  smearStrength?: number; // 10..100
  celShadeEnabled?: boolean;
  celShadeMode?: 'darken' | 'lighten';
  celShadeIntensity?: number; // 5..60
  penPressureEnabled: boolean;
  pressureAffectsSize: boolean;
  pressureAffectsOpacity: boolean;
  pressureMinSize: number;
  pressureCurve: 'linear' | 'soft' | 'firm';
  taperEnds: boolean;
  jitterPosition: number;
  pixelPerfect: boolean;
  stabilizer: number;
}

export interface ProjectState {
  name: string;
  width: number;
  height: number;
  dpi?: number;
  frames: Frame[];
  layerGroups?: LayerGroup[];
  activeGroupId?: string | null;
  isolateActiveGroup?: boolean;
  clips: AnimationClip[];
  actionTags: ActionTag[];
  activeClipId: string;
  activeActionTagId: string | null;
  currentFrameIndex: number;
  currentLayerIndex: number;
  primaryColor: string;
  primaryAlpha: number;
  secondaryColor: string;
  secondaryAlpha: number;
  activeTool: ToolType;
  brushSize: number;
  brushSettings?: BrushSettings;
  activePaletteColors?: string[];
  fps?: number;
  pixelPerfect: boolean;
  ditherPattern: 'checkered' | 'sparse' | 'dense' | 'horizontal';
  activeHitboxType: HitboxType;
  symmetryEnabled: boolean;
  symmetryAxis: number;
  showGrid: boolean;
  showHitboxes: boolean;
  showPivot: boolean;
  globalPivot: { x: number; y: number };
  stageType: StageType;
  stageOpacity: number;
  groundConfig: GroundConfig;
  dummyOpponent: DummyOpponent;
  combatFx: CombatFxConfig;
  cameraShake?: CameraShakeConfig;
  cameraKeyframes?: CameraKeyframe[];
  onionSkinEnabled: boolean;
  onionSkinPrev: number;
  onionSkinNext: number;
  onionSkinOpacity: number;
  onionSkinConfig?: OnionSkinConfig;
  playbackMode: 'loop' | 'pingpong' | 'once';
  timelineMarkers?: TimelineMarker[];
  references?: ReferenceItem[];
  referenceGroups?: ReferenceGroup[];
  guides?: CanvasGuide[];
  workMode?: ProjectWorkMode;
  excludeReferencesFromExport?: boolean;
}

export type OnionSkinDisplayMode =
  | 'ghost'
  | 'tinted_ghost'
  | 'silhouette'
  | 'outline'
  | 'volume'
  | 'base_color'
  | 'full';

export type OnionSkinColorMode =
  | 'original'
  | 'red'
  | 'blue'
  | 'green'
  | 'custom';

export type OnionSkinBlendMode =
  | 'normal'
  | 'multiply'
  | 'overlay'
  | 'screen'
  | 'difference'
  | 'lighter'
  | 'soft-light';

export type OnionSkinDetailLevel =
  | 'very_low'
  | 'low'
  | 'medium'
  | 'high'
  | 'full';

export type OnionSkinPresetId =
  | 'animator'
  | 'ghost_clean'
  | 'silhouette_classic'
  | 'kof_trail';

export interface OnionSkinDirectionConfig {
  count: number; // 0..20
  displayMode: OnionSkinDisplayMode;
  colorMode?: OnionSkinColorMode;
  color: string;
  opacity: number; // 0..1
  tintStrength?: number; // 0..1
}

export interface OnionSkinTrailConfig {
  enabled: boolean;
  framesCount: number; // 1..20
  opacity: number; // 0..1
  decay: number; // 0..1
  preserveOriginalColors: boolean;
  tintColor: string;
  blendMode: OnionSkinBlendMode;
  showDuringPlay: boolean;
}

export interface MotionPathConfig {
  enabled: boolean;
  trackHead: boolean;
  trackHands: boolean;
  trackFeet: boolean;
  trackCenterOfGravity: boolean;
  scope: 'onion_range' | 'all_frames';
}

export interface OnionSkinConfig {
  enabled: boolean;
  globalOpacity: number; // 0..1
  autoDistanceFalloff: boolean;
  blendMode: OnionSkinBlendMode;
  detailLevel: OnionSkinDetailLevel;
  prev: OnionSkinDirectionConfig;
  next: OnionSkinDirectionConfig;
  trail?: OnionSkinTrailConfig;
  motionPath: MotionPathConfig;
}

export const DEFAULT_ONION_SKIN_TRAIL_CONFIG: OnionSkinTrailConfig = {
  enabled: false,
  framesCount: 5,
  opacity: 0.55,
  decay: 0.45,
  preserveOriginalColors: true,
  tintColor: '#00d2ff',
  blendMode: 'normal',
  showDuringPlay: false,
};

export const DEFAULT_ONION_SKIN_CONFIG: OnionSkinConfig = {
  enabled: true,
  globalOpacity: 1.0,
  autoDistanceFalloff: true,
  blendMode: 'normal',
  detailLevel: 'full',
  prev: {
    count: 1,
    displayMode: 'ghost',
    colorMode: 'original',
    color: '#ef4444',
    opacity: 0.5,
    tintStrength: 0.55,
  },
  next: {
    count: 0,
    displayMode: 'ghost',
    colorMode: 'original',
    color: '#22c55e',
    opacity: 0.5,
    tintStrength: 0.55,
  },
  trail: { ...DEFAULT_ONION_SKIN_TRAIL_CONFIG },
  motionPath: {
    enabled: false,
    trackHead: true,
    trackHands: true,
    trackFeet: true,
    trackCenterOfGravity: true,
    scope: 'onion_range',
  },
};

// =========================================================
// SYSTEM 3: CUSTOM SHORTCUTS, PROFILES, COMMAND PALETTE & MACROS
// =========================================================
export type ShortcutCategory =
  | 'General'
  | 'Edición'
  | 'Capas'
  | 'Selección'
  | 'Transformación'
  | 'Animación'
  | 'Pixel Art'
  | 'Vectores'
  | 'Fighting Game';

export type ShortcutProfileId =
  | 'pixelclash'
  | 'photoshop'
  | 'aseprite'
  | 'krita'
  | 'blender'
  | 'clipstudio'
  | 'custom';

export interface ShortcutBinding {
  id: string;
  label: string;
  category: ShortcutCategory;
  location: string;
  primary: string;
  secondary?: string;
}

export interface MacroStep {
  id: string;
  actionId: string;
  label: string;
  payload?: Record<string, unknown>;
}

export interface RecordedMacro {
  id: string;
  name: string;
  createdAt: string;
  steps: MacroStep[];
  shortcut?: string;
}

// =========================================================
// SYSTEM 4: PRO EYEDROPPER, LOUPE & SMART PALETTE
// =========================================================
export type EyedropperSampleMode = 'point' | 'avg3' | 'avg5' | 'custom';
export type EyedropperLayerScope = 'current' | 'visible' | 'all';

export interface EyedropperConfig {
  loupeZoom: 4 | 8 | 16 | 32;
  sampleMode: EyedropperSampleMode;
  customSampleRadius: number;
  layerScope: EyedropperLayerScope;
  ignoreLocked: boolean;
  ignoreHidden: boolean;
  pixelArtMode: boolean;
  historyLimit: 10 | 20 | 50;
}

export interface SampledColorInfo {
  hex: string;
  r: number;
  g: number;
  b: number;
  alpha: number; // 0..1
  h: number; // 0..360
  s: number; // 0..100
  v: number; // 0..100
  hslL: number; // 0..100
  paletteIndex: number; // -1 if not in active palette
  shadesDarker: [string, string];
  shadesLighter: [string, string];
  paletteRelated: string[];
}

// =========================================================
// SYSTEM 5: ANÁLISIS DE REFERENCIAS & ETIQUETADO ANATÓMICO
// =========================================================
export type SketchPrimitiveType = 'box' | 'circle' | 'volume' | 'cylinder' | 'line' | 'freehand';
export type ReferenceManualTool =
  | 'point'
  | 'line'
  | 'box'
  | 'volume'
  | 'cylinder'
  | 'sketch'
  | 'tag';

export interface ReferenceSketchShape {
  id: string;
  type: SketchPrimitiveType;
  x1: number; // Normalized 0..1 inside reference frame
  y1: number;
  x2: number;
  y2: number;
  points?: { x: number; y: number }[]; // Used by Modo Boceto freehand strokes
  partHint?: string;
  color?: string;
}

export type ReferenceLandmarkId =
  | 'head'
  | 'neck'
  | 'chest'
  | 'pelvis'
  | 'shoulder_l'
  | 'elbow_l'
  | 'hand_l'
  | 'shoulder_r'
  | 'elbow_r'
  | 'hand_r'
  | 'hip_l'
  | 'knee_l'
  | 'foot_l'
  | 'hip_r'
  | 'knee_r'
  | 'foot_r'
  | 'tail_tip';

export type MotionReferenceSourceMode = 'single_frame' | 'gif' | 'spritesheet' | 'png_sequence';

export interface ReferenceAnalysisLayerFlags {
  anatomy: boolean;
  bodyMass: boolean;
  centerOfGravity: boolean;
  motionDirection: boolean;
  motionPoints: boolean;
  silhouette: boolean;
  perspective: boolean;
}

export type BodyMassShapeKind = 'prism' | 'box' | 'cylinder' | 'polygon';

export interface ReferenceBodyMassRegion {
  id: string;
  label: string;
  shapeKind: BodyMassShapeKind;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  angleDeg: number;
  massWeight: number;
  color: string;
  corners: { x: number; y: number }[];
  sideFaceCorners?: { x: number; y: number }[];
  topCapCorners?: { x: number; y: number }[];
  axisFrom?: { x: number; y: number };
  axisTo?: { x: number; y: number };
}

export type ReferenceTagRoleCategory =
  | 'head'
  | 'torso'
  | 'pelvis'
  | 'arm_front'
  | 'arm_back'
  | 'hand'
  | 'leg_front'
  | 'leg_back'
  | 'foot'
  | 'weapon'
  | 'tail'
  | 'cape'
  | 'object'
  | 'custom';

export interface ReferenceManualTag {
  id: string;
  label: string;
  category: ReferenceTagRoleCategory;
  x: number; // Normalized 0..1
  y: number;
  w?: number;
  h?: number;
  color: string;
  targetLandmarkId?: ReferenceLandmarkId;
  parentTagId?: string | null;
  attachedBoneId?: string;
}

export interface ReferenceReconstructedNode {
  id: string;
  label: string;
  role: string;
  parentId: string | null;
  x: number;
  y: number;
  boneId?: string;
  color: string;
}

export interface ReferenceFrameGroup {
  id: string;
  name: string;
  color: string;
  frameIds: string[];
}

export type SpritesheetCellStatus = 'keep' | 'ignore' | 'deleted';
export type SpritesheetSlicingMode = 'auto' | 'silhouette' | 'manual_boxes' | 'grid';

export interface SpritesheetDetectedRegion {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  pixelCount: number;
}

export interface SpritesheetCellConfig {
  id: string;
  orderIndex?: number;
  row: number;
  col: number;
  rowSpan: number;
  colSpan: number;
  x: number; // Pixel X on source spritesheet
  y: number; // Pixel Y on source spritesheet
  width: number; // Pixel width
  height: number; // Pixel height
  name: string;
  status: SpritesheetCellStatus;
  locked?: boolean;
  source?: 'grid' | 'auto' | 'silhouette' | 'manual';
  previewDataUrl?: string;
}

export interface SpritesheetManualGrid {
  colDividers: number[]; // Sorted pixel X positions from 0..imageWidth
  rowDividers: number[]; // Sorted pixel Y positions from 0..imageHeight
  cells: SpritesheetCellConfig[];
  slicingMode?: SpritesheetSlicingMode;
  detectedRegions?: SpritesheetDetectedRegion[];
}

export interface SpritesheetSnapConfig {
  snapToDetected: boolean;
  snapToTransparency: boolean;
  snapToGrid: boolean;
  gridStep: number;
}

export type ReferenceLayerGenerationMode = 'same_layer' | 'new_layer' | 'full_group';

export type ReferenceLayerSubKind =
  | 'silhouette'
  | 'center_of_gravity'
  | 'volumes'
  | 'joints'
  | 'notes';

export interface ReferenceAnalysisLayerCommitPayload {
  mode: ReferenceLayerGenerationMode;
  groupName: string;
  subLayers: {
    kind: ReferenceLayerSubKind;
    name: string;
    colorTag: string;
    grid: (string | null)[][];
    vectorPaths?: VectorPath[];
  }[];
  combineAsVector?: boolean;
}

export interface ReferenceAnalysisData {
  silhouetteBBox: { minX: number; minY: number; maxX: number; maxY: number };
  silhouetteMaskDataUrl?: string;
  silhouetteContour: { x: number; y: number }[];
  bodyMassRegions: ReferenceBodyMassRegion[];
  centerOfGravity: {
    x: number;
    y: number;
    groundY: number;
    footLeftX: number;
    footRightX: number;
    balanced: boolean;
    weightBias: number;
  };
  motionDirection: {
    originX: number;
    originY: number;
    dx: number;
    dy: number;
    angleDeg: number;
    magnitude: number;
    arcPoints?: { x: number; y: number }[];
    motionPoints?: { x: number; y: number; label: string; kind: 'origin' | 'key' | 'arc' | 'peak' }[];
  };
  perspectiveCue: {
    horizonY: number;
    shoulderTiltDeg: number;
    hipTiltDeg: number;
    estimatedYawDeg: number;
    estimatedPitchDeg: number;
    foreshorteningRatio: number;
  };
}

export interface MotionReferenceFrame {
  id: string;
  name?: string;
  index: number;
  delayMs: number;
  width: number;
  height: number;
  dataUrl: string;
  grid: (string | null)[][];
  landmarks: Partial<Record<ReferenceLandmarkId, { x: number; y: number }>>;
  sketchShapes: ReferenceSketchShape[];
  manualTags?: ReferenceManualTag[];
  reconstructedHierarchy?: ReferenceReconstructedNode[];
  trackedParts?: TrackedPartObservation[];
  trackingReport?: FrameTrackingReport;
  candidateSolutions?: ReferenceCandidateSolution[];
  selectedCandidateId?: 'A' | 'B' | 'C';
  groupId?: string | null;
  analysis?: ReferenceAnalysisData;
  confidence: number;
}

// =========================================================
// SYSTEM 6: SAFE NON-DESTRUCTIVE MULTI-FRAME AI & PASTE
// =========================================================
export type InsertFrameDestination =
  | 'current_frame'
  | 'all_frames'
  | 'range'
  | 'selected_frames'
  | 'global_layer';

export interface AiInsertConfig {
  destination: InsertFrameDestination;
  rangeStart: number;
  rangeEnd: number;
  selectedFrameIndices: number[];
  layerName: string;
  wrapInGroup: boolean;
  groupName?: string;
  groupColor?: string;
  insertAtBottom?: boolean;
  autoApplyAllFrames?: boolean;
}

export interface PasteOptionsConfig {
  mode: 'new_layer' | 'active_layer' | 'selected_group';
  positionMode: 'original' | 'center';
  keepName: boolean;
  destination: InsertFrameDestination;
  rangeStart: number;
  rangeEnd: number;
}

// =========================================================
// SYSTEM 7: ADVANCED SYMMETRY, TOOLBAR MODES & NEW PROJECT
// =========================================================
export type SymmetryMode =
  | 'none'
  | 'vertical'
  | 'horizontal'
  | 'quad'
  | 'octal'
  | 'radial'
  | 'double_mirror'
  | 'custom_angle'
  | 'point'
  | 'custom_line';

export interface SymmetryConfig {
  enabled: boolean;
  mode: SymmetryMode;
  axisX: number; // Canvas coordinate (can be .5 for even pixel seam)
  axisY: number; // Canvas coordinate (can be .5 for even pixel seam)
  radialPoints: number; // 2..32 (2,4,6,8,12,16 or custom)
  customAngleDeg: number; // -180..180 for custom_angle
  lineP1: { x: number; y: number };
  lineP2: { x: number; y: number };
  showAxes: boolean;
  showReplicaPoints: boolean;
  showAffectedArea: boolean;
}

export type ToolbarColumnsMode = 1 | 2 | 3 | 'auto';

export type NewProjectBackgroundMode = 'transparent' | 'solid';

export interface NewProjectConfig {
  name: string;
  width: number;
  height: number;
  dpi?: number;
  pixelScale?: number;
  category?: string;
  templateId?: string;
  backgroundMode: NewProjectBackgroundMode;
  backgroundColor: string;
  initialPaletteId?: string;
  enableGrid: boolean;
  enablePixelPerfect: boolean;
  createInitialLayer: boolean;
  createInitialGroup: boolean;
  enableAnimationMode: boolean;
  workMode?: ProjectWorkMode;
  fightingProfileId?: FightingGameProfileId;
  stagePresetId?: string;
}

export type RecentProjectFileFormat =
  | 'pcs'
  | 'json'
  | 'psd'
  | 'ase'
  | 'png'
  | 'jpg'
  | 'jpeg'
  | 'webp'
  | 'gif'
  | 'bmp'
  | 'tiff'
  | 'tga'
  | 'ico'
  | 'spritesheet';

export interface RecentProjectEntry {
  id: string;
  name: string;
  width: number;
  height: number;
  category: string;
  openedAt: string;
  modifiedAt?: string;
  modifiedTimestamp?: number;
  fileSize?: number;
  frameCount?: number;
  layerCount?: number;
  templateId?: string;
  backgroundMode?: NewProjectBackgroundMode;
  backgroundColor?: string;
  path?: string;
  diskPath?: string;
  sourceKind?: 'disk_path' | 'file_handle' | 'cached_blob' | 'project_snapshot';
  hasStoredContent?: boolean;
  pinned?: boolean;
  thumbnailDataUrl?: string;
  fileFormat?: RecentProjectFileFormat;
}

export type RulerUnit = 'px' | 'percent' | 'custom';

export type GuideOrientation = 'horizontal' | 'vertical';

export type GuidePresetKind = 'horizon' | 'hud' | 'character' | 'stage';

export type GuidesModalTab =
  | 'perspective'
  | 'floor_stage'
  | 'camera'
  | 'groups'
  | 'presets'
  | 'exact'
  | 'list';

export type PerspectiveGuideType =
  | '1point'
  | '2point'
  | '3point'
  | 'curvilinear'
  | 'isometric'
  | 'dimetric'
  | 'trimetric';

export type ScenarioGuidePresetId =
  | 'fighting'
  | 'beatemup'
  | 'platformer'
  | 'rpg'
  | 'visual_novel';

export interface VanishingPoint {
  id: string;
  label: string;
  /** Canvas pixel coordinates — may be negative or exceed canvas dimensions (outside canvas) */
  x: number;
  y: number;
  locked: boolean;
  visible: boolean;
  color?: string;
}

export interface AutoFloorGridConfig {
  enabled: boolean;
  /** Spacing in canvas pixels along ground baseline */
  spacing: number;
  /** Radial/column subdivisions (3..28) */
  density: number;
  color: string;
  opacity: number; // 0.1..1
  /** Floor plane bottom reference as fraction of canvas height (0.6..1.05) */
  floorYRatio: number;
  /** Horizontal receding depth subdivisions */
  depthRows: number;
}

export interface PerspectiveGuidesConfig {
  enabled: boolean;
  type: PerspectiveGuideType;
  vanishingPoints: VanishingPoint[];
  /** Horizon line Y in canvas pixels (can sit outside canvas) */
  horizonY: number;
  horizonLocked: boolean;
  showHorizon: boolean;
  showRays: boolean;
  rayDensity: number; // 4..32 rays per VP
  showConstructionGrid: boolean;
  color: string;
  thickness: number; // 1..4
  opacity: number; // 0.1..1
  /** Angles in degrees for isometric/dimetric/trimetric grids */
  isoAngleLeft: number;
  isoAngleRight: number;
  isoCellSize: number;
  floorGrid: AutoFloorGridConfig;
  activeScenarioPreset?: ScenarioGuidePresetId | null;
  configName?: string;
}

export interface CameraGuidesConfig {
  enabled: boolean;
  showVisibleArea: boolean;
  visibleAreaInsetPct: number;
  showSafeMargins: boolean;
  safeMarginPct: number;
  showCombatZone: boolean;
  combatZoneInsetXPct: number;
  combatZoneTopPct: number;
  combatZoneFloorPct: number;
  showScrollLimits: boolean;
  scrollLimitInsetPct: number;
  showCameraCenter: boolean;
  color: string;
  thickness: number;
  opacity: number;
}

export interface StageDepthGuidesConfig {
  enabled: boolean;
  autoShowInStageMode: boolean;
  showHorizon: boolean;
  horizonPct: number;
  showGroundPlane: boolean;
  groundPlanePct: number;
  showVisualDepth: boolean;
  showFarBackground: boolean;
  farBgPct: number;
  showMidBackground: boolean;
  midBgPct: number;
  showForeground: boolean;
  foregroundPct: number;
  color: string;
  thickness: number;
  opacity: number;
}

export interface GuideGroup {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  color: string;
  thickness: number;
  opacity: number;
}

export interface SavedPerspectiveConfiguration {
  id: string;
  name: string;
  category: string;
  description?: string;
  builtIn?: boolean;
  createdAt: string;
  perspective: PerspectiveGuidesConfig;
  cameraGuides?: CameraGuidesConfig;
  stageDepth?: StageDepthGuidesConfig;
}

export interface CanvasGuide {
  id: string;
  orientation: GuideOrientation;
  /** Position in canvas pixels (can be fractional or negative/outside canvas) */
  position: number;
  label?: string;
  color?: string;
  thickness?: number;
  opacity?: number;
  groupId?: string;
  locked?: boolean;
  visible?: boolean;
  preset?: GuidePresetKind;
}

export interface GuidesConfig {
  showRulers: boolean;
  showGuides: boolean;
  lockGuides: boolean;
  unit: RulerUnit;
  /** Pixels per 1 custom unit (e.g. 16 px = 1 tile) */
  customScale: number;
  /** Display suffix for custom units (e.g. 'tile', 'u', 'm') */
  customLabel: string;
  snapToGuides: boolean;
  snapToRulers: boolean;
  snapToGrid: boolean;
  /** Snap lines, shapes, vectors, selections & objects to active perspective rays/grids */
  snapToPerspective: boolean;
  /** Snap radius in canvas pixels */
  snapThresholdPx: number;
  /** Grid snap step in canvas pixels (e.g. 1, 4, 8, 16) */
  gridStep: number;
  /** Global default guide styling */
  defaultGuideColor: string;
  defaultGuideThickness: number;
  defaultGuideOpacity: number;
  /** Named guide groups (Escenario, Personajes, HUD, Cámara, etc.) */
  groups: GuideGroup[];
  activeGroupId: string;
  /** 7-Mode Perspective, Vanishing Points & Auto Floor Grid */
  perspective: PerspectiveGuidesConfig;
  /** Fighting/Stage Camera Guides */
  cameraGuides: CameraGuidesConfig;
  /** Stage Mode Depth Layers Guides */
  stageDepth: StageDepthGuidesConfig;
}

export type WheelNavigationMode = 'pan' | 'zoom';

// =========================================================
// SYSTEM 8: PROJECT WORK MODES, STAGE PARALLAX & TILESET STUDIO
// =========================================================
export type ProjectWorkMode =
  | 'fighter'
  | 'stage'
  | 'animation'
  | 'fx'
  | 'custom';

export type WorkModeVisualBehaviorPreset =
  | 'full_dynamic'
  | 'color_only'
  | 'functional_only'
  | 'conservative';

export type WorkModePanelSwitchBehavior = 'ask' | 'keep' | 'replace';

export interface WorkModeVisualPreferences {
  behaviorPreset: WorkModeVisualBehaviorPreset;
  changeColorsWithMode: boolean;
  changeVisualElementsWithMode: boolean;
  autoSwitchRecommendedPanels: boolean;
  showModeTips: boolean;
  showModeQuickActions: boolean;
  panelSwitchBehavior?: WorkModePanelSwitchBehavior;
  customModeColors: Record<ProjectWorkMode, string>;
}

export interface StageGuidesVisibility {
  horizon: boolean;
  playableArea: boolean;
  sideBounds: boolean;
  jumpHeight: boolean;
  cameraZone: boolean;
}

export interface StageParallaxConfig {
  enabled: boolean;
  scrollOffset: number; // horizontal camera offset in pixels
  autoScroll: boolean;
  autoScrollSpeed: number; // pixels per second
  horizonPct: number; // 0..100
  playableFloorPct: number; // 0..100
  jumpHeightPct: number; // 0..100
  guides: StageGuidesVisibility;
}

export interface TilesetWorkspaceConfig {
  tileSize: number; // 8, 16, 24, 32, 48, 64
  showBlockGrid: boolean;
  showRepeat3x3: boolean;
  showSeamChecker: boolean;
  showAutotilePreview: boolean;
}

// =========================================================
// SYSTEM 9: ADVANCED FX STUDIO GENERATOR & VISUAL FX LAB
// =========================================================
export type FxEffectType =
  | 'aura'
  | 'ki'
  | 'chakra'
  | 'mana'
  | 'energy'
  | 'electricity'
  | 'fire'
  | 'ice'
  | 'water'
  | 'smoke'
  | 'wind'
  | 'sand'
  | 'plasma'
  | 'magic'
  | 'darkness'
  | 'light'
  | 'blood_stylized'
  | 'dust'
  | 'shockwave'
  | 'impact'
  | 'smear_fx'
  | 'rocks_fx'
  | 'fragments_fx'
  | 'debris_fx'
  | 'earth'
  | 'explosion'
  | 'sparks'
  | 'custom';

export type FxDetailLevel =
  | 'very_simple'
  | 'simple'
  | 'medium'
  | 'high'
  | 'very_high'
  | 'professional';

export type FxVisualStyle =
  | 'pixel_retro'
  | 'snes'
  | 'neo_geo'
  | 'cps2'
  | 'kof'
  | 'sf_alpha'
  | 'guilty_gear'
  | 'anime'
  | 'pixel_fantasy'
  | 'pixel_scifi'
  | 'pixel_dark_fantasy'
  | 'custom';

export type FxShapeType =
  | 'circular'
  | 'linear'
  | 'conical'
  | 'radial'
  | 'spiral'
  | 'custom';

export type FxDirectionType =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'diagonal'
  | 'custom';

export interface FxModifiers {
  intensity: number; // 10..100
  scale: number; // 15..200 (%)
  brightness: number; // 20..150 (%)
  saturation: number; // 0..150 (%)
  opacity: number; // 10..100 (%)
  chaos: number; // 0..100
  visualSpeed: number; // 10..200 (%)
  density: number; // 10..100
  length: number; // 20..200 (%)
}

export type FxLayerOutputMode = 'single' | 'per_component';

export interface FxGeneratorConfig {
  effectType: FxEffectType;
  customTypeLabel?: string;
  detailLevel: FxDetailLevel;
  visualStyle: FxVisualStyle;
  customStyleLabel?: string;
  prompt?: string;
  modifiers: FxModifiers;
  shape: FxShapeType;
  direction: FxDirectionType;
  customAngleDeg: number; // 0..360
  layerMode: FxLayerOutputMode;
  animated: boolean;
  frameCount: number; // 4, 8, 12, 16, or custom 2..32
  seed: number;
  customPrimaryColor?: string;
  customSecondaryColor?: string;
  useCustomColors?: boolean;
}

export type FxOriginTag = 'preset' | 'manual' | 'imported' | 'ai' | 'modified';

export type FxVisualizerBackdrop = 'dark' | 'light' | 'checker' | 'custom';

export type FxEditScopeMode = 'palette_only' | 'morphology_only' | 'both';

export type FxStudioWorkspaceTab =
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
  | 'export'
  // Legacy & sub-tab IDs routed seamlessly to modular sections/sub-modes
  | 'pixelfx'
  | 'builder'
  | 'personal'
  | 'examples'
  | 'base'
  | 'aura'
  | 'deformers'
  | 'editor'
  | 'rocks'
  | 'smears'
  | 'surfaces'
  | 'import'
  | 'ai';

// FX Base guide silhouettes
export type FxBaseGuideType =
  | 'empty_silhouette'
  | 'solid_silhouette'
  | 'radial_shape'
  | 'linear_shape'
  | 'explosion_base'
  | 'aura_base'
  | 'projectile_base'
  | 'column_base'
  | 'wave_base'
  | 'rock_base'
  | 'fragment_base'
  | 'cloud_base';

export interface FxBaseGuideConfig {
  enabled: boolean;
  type: FxBaseGuideType;
  showAsOverlay: boolean;
  includeInExport: boolean;
  guideColor: string;
  scale: number; // 25..180%
  thickness: number; // 1..8 px
  rotationDeg: number; // 0..360
  seed: number;
}

// Morphology Editor (Global + Independent Top/Mid/Bottom & Height profiles)
export interface FxMorphologyConfig {
  enabled: boolean;
  width: number; // 30..200 (%)
  height: number; // 30..200 (%)
  length: number; // 30..200 (%)
  volume: number; // 0..100 (dilate/fatten silhouette)
  thickness: number; // 20..200 (%)
  intensity: number; // 20..150 (%)
  // Independent control (especially useful for auras, flames, columns, energy beams)
  topWidth: number; // 15..220 (%)
  midWidth: number; // 15..220 (%)
  bottomWidth: number; // 15..220 (%)
  topHeight: number; // 20..200 (%)
  bottomHeight: number; // 20..200 (%)
  overallHeight: number; // 30..200 (%)
  symmetryMode?: 'none' | 'horizontal' | 'vertical' | 'quad';
}

export type FxMaterialDirectionMode = 'vertical' | 'horizontal' | 'radial' | 'spiral' | 'free';

// Deformers + Physical Wear/Erosion + 3D Rotation + Organic/Direction + Visual Velocity
export interface FxDeformerConfig {
  enabled: boolean;
  wave: number; // 0..100 (Ondulación)
  curvature: number; // -100..100 (Curvatura)
  twist: number; // -100..100 (Torcedura / Torsión)
  rupture: number; // 0..100 (Ruptura / Fractura)
  noise: number; // 0..100 (Ruido)
  turbulence: number; // 0..100 (Turbulencia)
  distortion: number; // 0..100 (Distorsión)
  erosion: number; // 0..100 (Erosión)
  wear: number; // 0..100 (Desgaste)
  vortex: number; // -100..100 (Vórtice)
  expansion: number; // 0..100 (Expansión)
  contraction: number; // 0..100 (Contracción)
  vibration: number; // 0..100 (Vibración)
  // 3D Rotation (pseudo-3D perspective & orientation)
  rotX: number; // -180..180 deg
  rotY: number; // -180..180 deg
  rotZ: number; // -180..180 deg
  // Organic Mode & Direction Control
  organicMode: boolean;
  directionMode: FxMaterialDirectionMode;
  // Visual Velocity
  visualSpeed: number; // 10..250 (%)
  agitation: number; // 0..100
  intensity: number; // 0..150 (%)
  directionDeg: number; // 0..360
  flow: number; // 0..100
  seed: number;
}

// Specialized Aura Editor (supports energy-less pure wind/dust/rocks/fragments auras!)
export type FxAuraType = 'ki' | 'chakra' | 'spiritual' | 'elemental' | 'custom';

export interface FxAuraComponentToggle {
  enabled: boolean;
  intensity: number; // 10..100
  color: string;
}

export interface FxAuraConfig {
  auraType: FxAuraType;
  showCoreEnergy: boolean; // Can be FALSE for "Aura sin energía visible"
  coreStyle: 'flames' | 'spiral' | 'pillar' | 'mist' | 'rays';
  colorCore: string;
  colorMid: string;
  colorEdge: string;
  topWidth: number; // 20..200 (%)
  midWidth: number; // 20..200 (%)
  bottomWidth: number; // 20..200 (%)
  height: number; // 40..180 (%)
  turbulence: number; // 0..100
  speed: number; // 20..200 (%)
  components: {
    wind: FxAuraComponentToggle;
    rocks: FxAuraComponentToggle;
    sparks: FxAuraComponentToggle;
    smoke: FxAuraComponentToggle;
    particles: FxAuraComponentToggle;
    fragments: FxAuraComponentToggle;
    waves: FxAuraComponentToggle;
    ambientDistortion: FxAuraComponentToggle;
  };
  seed: number;
}

export type FxLayerRole =
  | 'base'
  | 'particles'
  | 'rocks'
  | 'smoke'
  | 'sparks'
  | 'distortion'
  | 'glow'
  | 'extras';

export type FxComponentExplorerCategory =
  | 'energy'
  | 'aura'
  | 'rocks'
  | 'debris'
  | 'smoke'
  | 'electricity'
  | 'water'
  | 'lava'
  | 'air'
  | 'dust'
  | 'sparks'
  | 'particles'
  | 'smears'
  | 'waves'
  | 'distortion'
  | 'custom';

export type FxComponentLibraryCategory =
  | 'rocks'
  | 'dust'
  | 'sparks'
  | 'smoke'
  | 'auras'
  | 'waves'
  | 'smears'
  | 'fluids'
  | 'fragments';

export interface FxComponentLibraryItem {
  id: string;
  name: string;
  category: FxComponentLibraryCategory;
  description: string;
  module: FxLabModule;
  createdAt: string;
}

export type FxParticleTemplateId =
  | 'sparks'
  | 'ash'
  | 'rocks'
  | 'fragments'
  | 'metal_shards'
  | 'leaves'
  | 'sand'
  | 'crystals'
  | 'energy'
  | 'smoke';

export interface FxParticleEmitterConfig {
  enabled: boolean;
  template: FxParticleTemplateId;
  count: number; // 4..120
  size: number; // 1..10 px
  sizeVariance: number; // 0..100%
  speed: number; // 5..200
  directionDeg: number; // 0..360
  spreadDeg: number; // 0..360
  gravity: number; // -100..100
  lifetime: number; // 20..100%
  originX: number; // 0..100%
  originY: number; // 0..100%
  colors: [string, string, string];
  seed: number;
}

export type FxRockPieceKind =
  | 'rock'
  | 'debris'
  | 'ground_chunk'
  | 'brick'
  | 'block'
  | 'crystal_chunk'
  | 'spike'
  | 'pillar'
  | 'fragment'
  | 'ground_crack';

export interface FxRockPiece {
  id: string;
  name: string;
  kind: FxRockPieceKind;
  x: number; // 0..100 (%)
  y: number; // 0..100 (%)
  size: number; // 3..34 px
  aspect: number; // 0.3..2.6
  rotationDeg: number; // 0..360
  deform: number; // 0..100
  colorPrimary: string;
  colorHighlight: string;
  colorShadow: string;
  outline: boolean;
  clusterId: string | null;
  emergeOrder?: number; // 0..1 stagger order for emerging spikes/pillars
  curvature?: number; // -60..60 bend for spikes/pillars
  seed: number;
}

export interface FxRockCluster {
  id: string;
  name: string;
  offsetX: number; // -50..50 (%)
  offsetY: number; // -50..50 (%)
  scale: number; // 30..200 (%)
  rotationDeg: number; // -180..180
  burstSpeed: number; // 0..100
  gravity: number; // -50..100
  emergeMode?: boolean; // Rise from ground upward cleanly
}

export type FxSmearMode = 'linear' | 'curved' | 'radial' | 'multiple';

export interface FxSmearConfig {
  enabled: boolean;
  mode: FxSmearMode;
  thickness: number; // 1..20 px
  length: number; // 15..100%
  directionDeg: number; // 0..360
  curvature: number; // -100..100
  intensity: number; // 10..100
  strokeCount: number; // 1..12
  taper: boolean;
  colors: [string, string, string];
  seed: number;
}

export type FxFluidType =
  | 'water'
  | 'lava'
  | 'plasma'
  | 'blood'
  | 'liquid_energy'
  | 'mud'
  | 'acid'
  | 'dense_smoke'
  | 'custom';

export type FxFluidEmitterMode = 'splash' | 'stream' | 'wave' | 'geyser' | 'pool';

export type FxFluidScalePreset = 'small_drop' | 'medium_stream' | 'massive_torrent';

export interface FxFluidConfig {
  fluidType: FxFluidType;
  emitterMode: FxFluidEmitterMode;
  scalePreset?: FxFluidScalePreset;
  density: number; // 15..100
  viscosity: number; // 5..100
  surfaceTension?: number; // 0..100
  gravity?: number; // -100..100 (Peso)
  chaos?: number; // 0..100 (Caos)
  pressure: number; // 10..100
  turbulence: number; // 0..100
  speed: number; // 10..200
  directionDeg: number; // 0..360
  inertia: number; // 0..100
  expansion: number; // 0..100
  contraction: number; // 0..100
  foam: number; // 0..100
  ripple: number; // 0..100
  colors: [string, string, string, string]; // foam/core, light, body, deep
  seed: number;
}

export type PixelFxSyncMode = 'auto' | 'manual' | 'offline';

export interface PixelFxSyncStatus {
  mode: PixelFxSyncMode;
  lastCheckedAt: string | null;
  latestRemoteVersion: string | null;
  localVersion: string;
  remoteCatalogCount: number;
  newEffectsCount: number;
  state: 'idle' | 'checking' | 'up_to_date' | 'updated' | 'offline' | 'error';
  message: string;
}

export type FxManualToolId =
  | 'pencil'
  | 'eraser'
  | 'fill'
  | 'color'
  | 'eyedropper'
  | 'select_rect'
  | 'select_ellipse'
  | 'lasso'
  | 'move'
  | 'transform';

export type FxFillMode = 'normal' | 'tolerance' | 'by_color' | 'contiguous' | 'global';

export type FxMaterialPresetId =
  | 'stone'
  | 'crystal'
  | 'metal'
  | 'earth'
  | 'sand'
  | 'ice'
  | 'water'
  | 'lava'
  | 'fire'
  | 'plasma'
  | 'energy'
  | 'electricity'
  | 'chakra'
  | 'ki'
  | 'smoke'
  | 'fog'
  | 'vegetation'
  | 'custom';

export type FxMaterialStructureMode =
  | 'plates_bevel'
  | 'smooth_grad'
  | 'crystalline'
  | 'fibrous'
  | 'cellular'
  | 'fluid_bands';

export type FxIrregularityProfile = 'rounded' | 'jagged' | 'fractured' | 'organic';

export interface FxMaterialStructureParams {
  plateCount: number; // 2..28 (Número de placas / celdas)
  protrusion: number; // 0..100 (Saliente de los bloques / relieve)
  seamContrast: number; // 0..100 (Contraste de juntas / grietas)
  seamWidth: number; // 0..30 (Anchura de juntas)
  irregularity: number; // 0..100 (Irregularidad)
  separationDepth: number; // 0..100 (Profundidad de separación)
  structureMode: FxMaterialStructureMode;
  irregularityProfile: FxIrregularityProfile;
}

export type SmartCanvasMode = 'fixed' | 'smart' | 'adaptive' | 'infinite' | 'custom';

export interface SmartCanvasMetrics {
  contentX: number;
  contentY: number;
  contentW: number;
  contentH: number;
  canvasW: number;
  canvasH: number;
  freePct: number;
  hasContent: boolean;
  touchesEdge: {
    top: boolean;
    right: boolean;
    bottom: boolean;
    left: boolean;
  };
}

export type FxSurfaceOverlayId =
  | 'moss'
  | 'cracks'
  | 'crystals'
  | 'lava'
  | 'water'
  | 'snow'
  | 'ice'
  | 'plates'
  | 'energy'
  | 'electricity'
  | 'plasma'
  | 'custom'
  | 'grass'
  | 'mushrooms'
  | 'surface_fire'
  | 'frost'
  | 'surface_smoke';

export type FxSurfaceDistribution = 'uniform' | 'top' | 'bottom' | 'edges' | 'crevices' | 'clusters';

export interface FxSurfaceLayerConfig {
  id: FxSurfaceOverlayId;
  label: string;
  isExtra?: boolean;
  enabled: boolean;
  density: number; // 0..100
  scale: number; // 25..200 (%)
  intensity: number; // 0..100
  distribution: FxSurfaceDistribution;
  depth: number; // 0..100
  colorPrimary: string;
  colorSecondary: string;
  seed: number;
}

export type FxSurfaceAggregatorId =
  | 'rocks'
  | 'dust'
  | 'sparks'
  | 'ice'
  | 'moss'
  | 'lava'
  | 'fragments';

export interface FxSurfaceAggregatorItem {
  id: FxSurfaceAggregatorId;
  label: string;
  enabled: boolean;
  density: number; // 0..100
  scale: number; // 25..200
  speed: number; // 10..200
  color: string;
}

export interface FxMaterialLightingConfig {
  keyLightDeg: number; // 0..360
  rimLight: number; // 0..100
  glowIntensity: number; // 0..100
  emission?: number; // 0..100 (Emisión lumínica del núcleo)
  contrast: number; // 50..180 (%)
  ambientDistortion: number; // 0..100
  windLines: number; // 0..100
  tintColor?: string; // Color adicional de iluminación
  tintStrength?: number; // 0..100 (%)
}

export type FxMaterialBaseShape =
  | 'pillar'
  | 'block'
  | 'sphere'
  | 'flame'
  | 'aura'
  | 'bolt'
  | 'cloud'
  | 'crystal_cluster';

export type FxEnergyEffectKind = 'ki' | 'chakra' | 'plasma' | 'mana' | 'aura' | 'electricity';

export interface FxMaterialEnergyParams {
  enabled: boolean;
  kind: FxEnergyEffectKind;
  intensity: number; // 0..150
  vibration: number; // 0..100
  turbulence: number; // 0..100
  speed: number; // 10..250
  expansion: number; // 0..100
  contraction: number; // 0..100
}

export type FxMaterialPipelineStage =
  | 'base'
  | 'deformers'
  | 'surfaces'
  | 'particles'
  | 'lighting'
  | 'final';

export interface FxMaterialProfile {
  id: FxMaterialPresetId | string;
  name: string;
  baseType: FxMaterialPresetId;
  palette: [string, string, string, string]; // highlight, mid, shadow, deep/outline
  ditherStrength: number; // 0..100
  useOutline: boolean;
  outlineColor: string;
  glowIntensity: number; // 0..100
  roughness: number; // 0..100
  blendMode: LayerBlendMode;
}

export interface FxMaterialComposerConfig {
  enabled: boolean;
  constructorMode: boolean; // True = generate from materialBaseShape; False = shade & enrich current active FX source
  activeStage: FxMaterialPipelineStage;
  materialId: FxMaterialPresetId;
  baseShape: FxMaterialBaseShape;
  structure: FxMaterialStructureParams;
  // Silhouette controls synced cleanly with material composition
  silhouette: {
    topWidth: number; // 20..220
    midWidth: number; // 20..220
    bottomWidth: number; // 20..220
    height: number; // 30..200
    thickness: number; // 30..200
  };
  rotX: number; // -180..180
  rotY: number; // -180..180
  rotZ: number; // -180..180
  densityControls?: {
    amount: number; // 0..150
    coverage: number; // 0..150
    distributionSpread: number; // 0..150
  };
  depthControls?: {
    relief: number; // 0..150
    visualVolume: number; // 0..150
    thickness: number; // 30..200
  };
  rotations?: {
    materialDeg: number; // -180..180
    surfaceDeg: number; // -180..180
    detailsDeg: number; // -180..180
    layersDeg: number; // -180..180
  };
  organicMode: boolean;
  directionMode: FxMaterialDirectionMode;
  freeAngleDeg: number; // 0..360
  energy: FxMaterialEnergyParams;
  surfaces: FxSurfaceLayerConfig[];
  aggregators: FxSurfaceAggregatorItem[];
  particles: {
    enabled: boolean;
    count: number; // 0..80
    size: number; // 1..6
    speed: number; // 10..200
    color: string;
  };
  lighting: FxMaterialLightingConfig;
  restyleBaseMaterial?: boolean;
  palettePolicy?: FxPalettePolicyConfig;
  seed: number;
}

export type FxPaletteMode = 'free' | 'adapt' | 'strict' | 'custom';

export type FxPaletteSource = 'project' | 'character' | 'stage' | 'custom_list';

export interface FxPaletteHistoryEntry {
  id: string;
  kind: 'original' | 'modified' | 'variation';
  label: string;
  colors: string[];
  mode: FxPaletteMode;
  createdAt: number;
}

export type FxPresetPaletteId =
  | 'pixel_art_clasico'
  | 'nes'
  | 'game_boy'
  | 'snes'
  | 'genesis'
  | 'cps1'
  | 'cps2'
  | 'neo_geo'
  | 'metal_slug'
  | 'kof'
  | 'garou'
  | 'darkstalkers'
  | 'guilty_gear'
  | 'anime'
  | 'fuego'
  | 'agua'
  | 'electricidad'
  | 'plasma'
  | 'hielo'
  | 'personalizada';

export interface FxCustomPaletteEntry {
  id: string;
  name: string;
  colors: string[];
  presetId?: FxPresetPaletteId;
  createdAt: string;
}

export interface FxPalettePolicyConfig {
  conserveCurrentPalette: boolean;
  inheritProjectPalette: boolean;
  mode: FxPaletteMode;
  customSource: FxPaletteSource;
  customColors: string[];
  selectedPresetId?: FxPresetPaletteId;
  originalPalette?: string[];
  paletteHistory?: FxPaletteHistoryEntry[];
  activeHistoryId?: string;
}

export type FxLabModuleType =
  | 'particles'
  | 'glow'
  | 'lightning'
  | 'smoke'
  | 'sparks'
  | 'waves'
  | 'fire_core'
  | 'fragments'
  | 'smear'
  | 'fluid'
  | 'aura_shell'
  | 'wind_streams'
  | 'distortion'
  | 'ground_spikes'
  | 'dust_cloud';

export interface FxLabModule {
  id: string;
  name: string;
  type: FxLabModuleType;
  layerRole?: FxLayerRole;
  enabled: boolean;
  blendMode: LayerBlendMode;
  colorCore: string;
  colorMid: string;
  colorEdge: string;
  scale: number; // 15..200
  density: number; // 10..100
  intensity: number; // 10..100
  speed: number; // 10..200
  opacity: number; // 10..100
  chaos: number; // 0..100
  angleDeg: number; // 0..360
  offsetX: number; // -50..50 (%)
  offsetY: number; // -50..50 (%)
  seed: number;
  amplitude?: number; // 15..200 (%)
  widthPct?: number; // 20..200 (%)
  dispersion?: number; // 0..100 (%)
  shapeVariant?: 'auto' | 'sharp' | 'organic' | 'ring' | 'spiral';
}

export type PixelFxUnifiedCategory =
  | 'explosiones'
  | 'impactos'
  | 'fuego'
  | 'hielo'
  | 'electricidad'
  | 'plasma'
  | 'energia'
  | 'chakra'
  | 'auras'
  | 'humo'
  | 'agua'
  | 'viento'
  | 'naturaleza'
  | 'magia'
  | 'proyectiles'
  | 'personalizados';

export type PixelFxEngineMode = 'auto' | 'pixelfx' | 'fallback';

export interface PixelFxRecipeOptions {
  effectId: string;
  palette?: string[];
  seed?: number;
  lightStrength?: number;
  flip?: boolean;
  angleDeg?: number;
  scalePct?: number;
  speedMultiplier?: number;
  engineMode?: PixelFxEngineMode;
  autoExpandCanvas?: boolean;
  tags?: string[];
  unifiedCategory?: PixelFxUnifiedCategory;
}

export interface EditableFxRecipe {
  id: string;
  name: string;
  source:
    | 'generator'
    | 'lab'
    | 'aura'
    | 'particles'
    | 'rocks'
    | 'smears'
    | 'fluids'
    | 'pixelfx'
    | 'imported'
    | 'manual';
  origin?: FxOriginTag;
  createdAt: string;
  generatorConfig?: FxGeneratorConfig;
  labModules?: FxLabModule[];
  labAnimated?: boolean;
  labFrameCount?: number;
  labLayerMode?: FxLayerOutputMode;
  auraConfig?: FxAuraConfig;
  baseGuide?: FxBaseGuideConfig;
  morphology?: FxMorphologyConfig;
  deformers?: FxDeformerConfig;
  particleConfig?: FxParticleEmitterConfig;
  rockPieces?: FxRockPiece[];
  rockClusters?: FxRockCluster[];
  smearConfig?: FxSmearConfig;
  fluidConfig?: FxFluidConfig;
  pixelFxConfig?: PixelFxRecipeOptions;
  materialProfile?: FxMaterialProfile;
  materialComposer?: FxMaterialComposerConfig;
  palettePolicy?: FxPalettePolicyConfig;
  movementConfig?: FxMovementConfig;
  customFrames?: (string | null)[][][];
}

export interface FxMovementConfig {
  // Master toggles
  lockMovement: boolean; // Freezes all floating, oscillation, tremor, turbulence, and displacement
  stabilizeCenter: boolean; // Anchors centroid across frames to cancel unintended native bounding drift

  // Directional & spatial axes (-100..100 for signed, 0..100 for random)
  vertical: number;
  horizontal: number;
  radial: number;
  orbital: number;
  random: number;

  // Oscillation
  oscillationEnabled: boolean;
  oscillationAmplitude: number; // 0..100 (px amplitude factor)
  oscillationFrequency: number; // 10..400 (%)
  oscillationIntensity: number; // 0..100 (%)

  // Float
  floatEnabled: boolean;
  floatHeight: number; // 0..100
  floatSpeed: number; // 10..400 (%)
  floatCycle: number; // 0..360 (phase offset deg)

  // Tremor
  tremorEnabled: boolean;
  tremorStrength: number; // 0..100
  tremorDirectionDeg: number; // 0..360 (0 = omni/isotropic, >0 = biased angle)
  tremorSpeed: number; // 10..400 (%)

  // Turbulence
  turbulenceEnabled: boolean;
  turbulenceIntensity: number; // 0..100
  turbulenceScale: number; // 10..200 (%)
  turbulenceInfluence: number; // 0..100 (%)

  seed: number;
}

export type FxLibraryPrimaryCategory =
  | 'impactos'
  | 'explosiones'
  | 'energia'
  | 'auras'
  | 'proyectiles'
  | 'humo'
  | 'fluidos'
  | 'electricidad'
  | 'fuego'
  | 'hielo'
  | 'personalizados';

export interface FxLibraryPreset {
  id: string;
  name: string;
  category:
    | FxEffectType
    | 'lab'
    | 'aura'
    | 'particles'
    | 'rocks'
    | 'smears'
    | 'fluids'
    | 'pixelfx'
    | 'imported'
    | 'manual';
  primaryCategory?: FxLibraryPrimaryCategory;
  subcategory?: string;
  origin?: FxOriginTag;
  createdAt: string;
  tags?: string[];
  recipe: EditableFxRecipe;
}

export type FxExampleCategory = 'auras' | 'attacks' | 'fighting';

export interface FxExampleEntry {
  id: string;
  name: string;
  category: FxExampleCategory;
  shortDesc: string;
  inspiration?: string;
  howBuilt: string;
  componentsUsed: string[];
  layersUsed: string[];
  particlesSummary: string;
  modifiersUsed: string[];
  keyParamsToTweak: string[];
  generationMethod: string;
  recipe: EditableFxRecipe;
}

// =========================================================
// SYSTEM 10: PERFORMANCE MODE, SAVE-AS FORMATS & CLIPBOARD
// =========================================================
export type PerformanceMode = 'quality' | 'balanced' | 'performance';

export type SaveAsFormatId =
  | 'pcs'
  | 'animation'
  | 'png'
  | 'jpg'
  | 'webp'
  | 'gif'
  | 'spritesheet'
  | 'ase'
  | 'psd'
  | 'json';

export type ClipboardPasteDestination =
  | 'new_layer'
  | 'selected_group'
  | 'current_frame'
  | 'all_frames'
  | 'reference_canvas'
  | 'reference_panel'
  | 'asset_library'
  | 'new_document';

export type ClipboardFitMode = 'original' | 'fit' | 'fill';

// =========================================================
// SYSTEM 11: PIXEL-EXACT IMPORT, INTERPOLATION & STARTUP FLOW
// =========================================================
export type InterpolationMode = 'nearest' | 'bilinear' | 'bicubic';

export type ResolutionMismatchAction =
  | 'original_size'
  | 'fit_canvas'
  | 'center_no_resize'
  | 'new_document';

export type StartupMascotMode = 'builtin' | 'custom_gif_webp' | 'custom_spritesheet';

export interface StartupPreferences {
  showHomeScreen: boolean;
  showSplashAnimation: boolean;
  showSplashTips: boolean;
  splashMinDurationMs: number;
  startMaximized?: boolean;
  mascotMode: StartupMascotMode;
  mascotCustomName?: string;
  mascotSheetCols?: number;
  mascotSheetRows?: number;
  mascotSheetFps?: number;
}

// =========================================================
// SYSTEM 12: STAGE BUILDER, TILES TOOL, TILESETS & FIGHTING PROFILES
// =========================================================
export type StageBuilderRole =
  | 'fondo'
  | 'tiles'
  | 'objetos'
  | 'decoracion'
  | 'parallax'
  | 'fx';

export type TileCategoryId =
  | 'suelo'
  | 'pared'
  | 'techo'
  | 'escalera'
  | 'cesped'
  | 'tierra'
  | 'roca'
  | 'arena'
  | 'agua'
  | 'lava'
  | 'cielo'
  | 'nubes'
  | 'vegetacion'
  | 'interior'
  | 'exterior'
  | 'edificios'
  | 'decoracion'
  | 'personalizado';

export type TileToolMode = 'draw' | 'place' | 'replace' | 'erase' | 'select';

export type TilePaintPatternMode = 'single' | 'multi' | 'area' | 'repeat' | 'smart_fill';

export interface TileItem {
  id: string;
  name: string;
  category: TileCategoryId;
  groupId?: string | null;
  width: number;
  height: number;
  pixels: (string | null)[][];
  autotileSupported?: boolean;
  tags?: string[];
}

export interface TileGroup {
  id: string;
  name: string;
  color: string;
  collapsed?: boolean;
}

export interface TilesetCollection {
  id: string;
  name: string;
  tileSize: number;
  description?: string;
  createdAt: string;
  groups: TileGroup[];
  tiles: TileItem[];
}

export interface TileToolConfig {
  mode: TileToolMode;
  paintMode: TilePaintPatternMode;
  autotile: boolean;
  continuousDraw: boolean;
  autoRepeat: boolean;
  tileSize: number; // 8, 16, 24, 32, 48, 64
  activeTilesetId: string;
  activeTileId: string;
  multiTileIds?: string[];
  multiCols?: number;
}

export type FightingGameProfileId =
  | 'custom'
  | 'kof'
  | 'sfa'
  | 'darkstalkers'
  | 'garou'
  | 'guilty_gear'
  | 'blazblue'
  | 'mvc'
  | 'skullgirls'
  | 'dbfz';

// =========================================================
// SYSTEM 13: STYLE PROFILE & HUD ASSISTANT + STAGE/PROP BUILDER
// =========================================================
export type StyleSourceMode = 'project' | 'external' | 'custom';

export type ExternalStylePresetId =
  | 'kof_2002'
  | 'sf_alpha'
  | 'garou'
  | 'skullgirls'
  | 'guilty_gear'
  | 'dbfz';

export type StyleShadingKind = 'flat' | 'cel_2_tone' | 'multi_ramp' | 'dither_arcade';
export type StyleOutlineKind = 'none' | 'colored_1px' | 'black_1px' | 'thick_2px';
export type HudFrameArchitecture =
  | 'arcade_bevel'
  | 'art_deco'
  | 'tech_cyber'
  | 'shonen_slash'
  | 'clean_flat'
  | 'ornate_gold';

export interface ExternalHudDetectedTraits {
  hasFrames: boolean;
  hasPortraits: boolean;
  hasGauges: boolean;
  hasTimer: boolean;
  hasVisualTypography: boolean;
  hasOrnaments: boolean;
  frameStyle: HudFrameArchitecture;
  summary: string;
}

export interface VisualStyleProfile {
  id: string;
  name: string;
  sourceMode: StyleSourceMode;
  presetId?: ExternalStylePresetId;
  externalImageName?: string;
  externalImageDataUrl?: string;
  detectedResolution: string;
  characterScaleDesc: string;
  palette: string[]; // Dominant ordered hex colors
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  dangerColor: string;
  frameDarkColor: string;
  frameLightColor: string;
  shadingKind: StyleShadingKind;
  outlineKind: StyleOutlineKind;
  fxIntensity: 'low' | 'medium' | 'high';
  hudTraits: ExternalHudDetectedTraits;
}

export type HudElementType =
  | 'life_bar'
  | 'power_bar'
  | 'portrait_frame'
  | 'menu_panel'
  | 'char_select';

export interface StudioGeneratedLayerSpec {
  name: string;
  grid: (string | null)[][];
  colorTag?: string;
  blendMode?: LayerBlendMode;
  parallaxSpeed?: number;
  stagePlane?: string;
  stageRole?: StageBuilderRole;
  opacity?: number;
}

export interface StudioGeneratedLayerCommitPayload {
  groupName: string;
  groupColor?: string;
  wrapInGroup: boolean;
  subLayers: StudioGeneratedLayerSpec[];
}

export type HudFormatPresetId =
  | '4_3_640'
  | '4_3_800'
  | '4_3_1024'
  | '16_9_1280'
  | '16_9_1600'
  | '16_9_1920'
  | '21_9_2560'
  | '21_9_3440'
  | 'custom';

export type HudLayoutPresetId =
  | 'kof'
  | 'street_fighter'
  | 'garou'
  | 'guilty_gear'
  | 'darkstalkers';

export type StageBuilderSectionId =
  | 'prop_builder'
  | 'tilesets'
  | 'modular'
  | 'parallax'
  | 'decoracion';

export type PropOrthoViewId = 'front' | 'back' | 'right' | 'left' | 'top' | 'bottom';

export type PropCameraPresetId =
  | 'front'
  | 'back'
  | 'right'
  | 'left'
  | 'top'
  | 'bottom'
  | 'three_quarter_left'
  | 'three_quarter_right'
  | 'three_quarter_back_left'
  | 'three_quarter_back_right'
  | 'free';

export type PropViewCubeTargetId = Exclude<PropCameraPresetId, 'free'>;

export type PropEditTool = 'paint' | 'extrude' | 'erase' | 'eyedropper';

export type PropVolumeProfileId = 'flat' | 'bevel' | 'rounded' | 'symmetric';

export interface PropMultiViewBundle {
  front: (string | null)[][];
  side: (string | null)[][];
  threeQuarter: (string | null)[][];
  back?: (string | null)[][];
  top?: (string | null)[][];
}

export interface PropVoxelModel {
  id: string;
  name: string;
  presetId: StagePropPresetId | 'custom' | 'canvas_sprite';
  size: number; // Max dimension (backward compatible cubic baseline)
  sizeX?: number; // Internal Prop Builder workspace width
  sizeY?: number; // Internal Prop Builder workspace height
  sizeZ?: number; // Internal Prop Builder workspace depth
  voxels: (string | null)[][][];
  outlineColor: string;
  volumeProfile?: PropVolumeProfileId;
  volumeThickness?: number;
}

export type PropShadingMode = 'unlit' | 'flat' | 'directional';

export interface Prop25DRenderOptions {
  pixelPerfect?: boolean;
  visualSmoothing?: boolean;
  shadingMode?: PropShadingMode;
  lightYawDeg?: number;
  lightPitchDeg?: number;
  showOutline?: boolean;
  showFloorGrid?: boolean;
  zoom?: number;
}

export type FightingControlActionId =
  | 'moveLeft'
  | 'moveRight'
  | 'jump'
  | 'crouch'
  | 'guard'
  | 'lightAttack'
  | 'mediumAttack'
  | 'heavyAttack'
  | 'special'
  | 'hyper'
  | 'dash';

export type FightingAnimSlotCategory = 'base' | 'attacks' | 'specials';

export type FightingAnimSlotId =
  | 'idle'
  | 'walk'
  | 'run'
  | 'jump'
  | 'crouch'
  | 'guard'
  | 'taking_damage'
  | 'intro'
  | 'win'
  | 'lose'
  | 'normal_1'
  | 'normal_2'
  | 'normal_3'
  | 'normal_4'
  | 'normal_5'
  | 'normal_6'
  | 'normal_7'
  | 'normal_8'
  | 'normal_9'
  | 'normal_10'
  | 'normal_11'
  | 'normal_12'
  | 'normal_13'
  | 'normal_14'
  | 'ground_1'
  | 'ground_2'
  | 'ground_3'
  | 'ground_4'
  | 'ground_5'
  | 'ground_6'
  | 'air_1'
  | 'air_2'
  | 'air_3'
  | 'air_4'
  | 'air_5'
  | 'air_6'
  | 'crouch_hit_1'
  | 'crouch_hit_2'
  | 'special_1'
  | 'special_2'
  | 'special_3'
  | 'special_4'
  | 'projectile_1'
  | 'hyper_1';

export interface FightingCustomInputBinding {
  id: string;
  label: string;
  key: string;
  slotId: FightingAnimSlotId;
}

export interface FightingControlBindings {
  moveLeft: string;
  moveRight: string;
  jump: string;
  crouch: string;
  guard: string;
  lightAttack: string;
  mediumAttack: string;
  heavyAttack: string;
  special: string;
  hyper: string;
  dash: string;
  customInputs: FightingCustomInputBinding[];
}

export interface FightingResolvedAnimMapping {
  slotId: FightingAnimSlotId;
  slotLabel: string;
  category: FightingAnimSlotCategory;
  subGroupLabel: string;
  assignedSourceName: string | null;
  assignedGroupId: string | null;
  assignedType: 'auto_group' | 'manual_override' | 'unassigned';
  frameIndices: number[];
}

export type FightingJumpDirection = 'vertical' | 'forward' | 'backward';
export type FightingMovementPresetId = 'kof' | 'street_fighter' | 'guilty_gear' | 'darkstalkers' | 'custom';

export interface FightingMovementConfig {
  walkSpeed: number;
  runSpeed: number;
  backDashSpeed: number;
  jumpHeight: number;
  airSpeed: number;
  forwardJumpSpeed: number;
  backwardJumpSpeed: number;
  gravity: number;
  enableForwardDash: boolean;
  enableBackDash: boolean;
  enableAirDash: boolean;
  enableDoubleJump: boolean;
  enableShortHop: boolean;
  enableSuperJump: boolean;
  enableFastFall: boolean;
  showTrajectoryPreview: boolean;
}

export type StageObjectPresetId =
  | 'barrel'
  | 'tree'
  | 'door'
  | 'bench'
  | 'window'
  | 'crate'
  | 'column'
  | 'canvas_sprite';
export type StagePropPresetId =
  | 'crate'
  | 'barrel'
  | 'tree'
  | 'rock'
  | 'vehicle'
  | 'lamp'
  | 'table'
  | 'door'
  | 'bench'
  | 'column'
  | 'empty';

export interface Stage25DBoxPart {
  id: string;
  label: string;
  cx: number; // Relative -1..1
  cy: number; // Relative -1..1
  cz: number; // Relative -1..1
  w: number;
  h: number;
  d: number;
  color: string;
  shadeColor: string;
  topColor: string;
  useFrontTexture?: boolean;
}

export interface Stage25DModel {
  id: string;
  name: string;
  kind: 'object' | 'prop';
  presetId: string;
  parts: Stage25DBoxPart[];
  frontTextureGrid?: (string | null)[][];
  outlineColor: string;
}

export interface StageGeneratedViewSnapshot {
  id: string;
  label: string;
  yawDeg: number;
  pitchDeg: number;
  rollDeg: number;
  grid: (string | null)[][];
  dataUrl: string;
}

export type ModularBlockKind =
  | 'door'
  | 'window'
  | 'column'
  | 'roof'
  | 'stairs'
  | 'floor'
  | 'wall'
  | 'custom';

export interface ModularPlacedBlock {
  id: string;
  gx: number;
  gy: number;
  kind: ModularBlockKind;
  colorHex?: string;
  customLabel?: string;
  customPixels?: (string | null)[][];
  sourceType?: 'tile' | 'library' | 'prop_builder';
}

export interface StageDecorationInstance {
  id: string;
  name: string;
  sourceLabel: string;
  pixels: (string | null)[][];
  x: number;
  y: number;
  scale: number;
  rotationDeg: number;
  flipX: boolean;
  flipY: boolean;
}

export interface ParallaxPlaneCustomElement {
  id: string;
  planeId: 'muy_lejano' | 'lejano' | 'medio' | 'cercano' | 'primer_plano';
  name: string;
  sourceKind: string;
  pixels: (string | null)[][];
  offsetX: number;
  offsetY: number;
}

export type StageLibraryCategory = 'objetos' | 'props' | 'tiles' | 'escenarios' | 'componentes';

export interface StageLibraryItem {
  id: string;
  name: string;
  category: StageLibraryCategory;
  width: number;
  height: number;
  grid: (string | null)[][];
  dataUrl: string;
  createdAt: string;
  tags?: string[];
}

// =========================================================
// SYSTEM 14: INTELLIGENT MULTI-FRAME TRACKING
// =========================================================
export type TrackedBodyPartId =
  | 'head'
  | 'neck'
  | 'torso'
  | 'pelvis'
  | 'arm_front'
  | 'arm_back'
  | 'forearm_front'
  | 'forearm_back'
  | 'hand_front'
  | 'hand_back'
  | 'thigh_front'
  | 'thigh_back'
  | 'calf_front'
  | 'calf_back'
  | 'foot_front'
  | 'foot_back'
  | 'tail'
  | 'wings'
  | 'custom';

export type TrackingPartStatus = 'acierto' | 'duda' | 'error';

export interface TrackedPartObservation {
  partId: TrackedBodyPartId | string;
  persistentRole: string;
  label: string;
  x: number; // Normalized 0..1
  y: number; // Normalized 0..1
  radius: number;
  dominantRgb: [number, number, number];
  pixelMass: number;
  aspectRatio: number;
  confidence: number; // 0..1
  status: TrackingPartStatus;
  manuallyPinned?: boolean;
  mappedLandmark?: ReferenceLandmarkId;
  color: string;
}

export interface FrameTrackingReport {
  frameId: string;
  frameIndex: number;
  hitsCount: number;
  doubtsCount: number;
  errorsCount: number;
  overallConfidence: number;
  summary: string;
}

export interface ReferenceCandidateSolution {
  id: 'A' | 'B' | 'C';
  title: string;
  strategy: string;
  confidence: number;
  landmarks: Partial<Record<ReferenceLandmarkId, { x: number; y: number }>>;
  previewNote: string;
}

export interface LearnedPartCorrection {
  partId: string;
  label: string;
  avgOffsetX: number;
  avgOffsetY: number;
  learnedRgb: [number, number, number];
  correctionCount: number;
  lastUpdated: number;
}

export interface LocalRecognitionMemory {
  corrections: Record<string, LearnedPartCorrection>;
  totalCorrections: number;
}


