import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Expand,
  Eye,
  Focus,
  Hand,
  LayoutTemplate,
  Minimize2,
  Palette,
  RefreshCw,
  RotateCcw,
  Save,
  Sliders,
  Sparkles,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  Frame,
  HudElementType,
  HudFormatPresetId,
  HudFrameArchitecture,
  HudLayoutPresetId,
  SmartCanvasMode,
  StyleOutlineKind,
  StyleShadingKind,
  StyleSourceMode,
  StudioGeneratedLayerCommitPayload,
  VisualStyleProfile,
} from '../types';
import {
  HUD_FORMAT_PRESETS,
  HUD_LAYOUT_PRESETS,
  HudCanvasWidgetId,
  analyzeExternalStyleReference,
  analyzeProjectVisualStyle,
  compositeHudWidgetsToLayers,
  createDefaultCustomStyleProfile,
  EXTERNAL_STYLE_PRESETS,
  generateInteractiveHudWidgets,
  generateStyledHudAssets,
} from '../utils/styleHudEngine';
import { measureBoxListBounds } from '../utils/smartCanvasEngine';
import { SmartCanvasBar, SmartCanvasExtensionOverlay } from './SmartCanvasBar';
import type { SaveAssetTriggerPayload } from './StageBuilderPanel';
import { StudioSlider } from './StudioSlider';
import { StudioTopLayerPortal } from './StudioTopLayer';

interface HudStyleStudioPanelProps {
  frames: Frame[];
  currentFrameIndex: number;
  canvasWidth: number;
  canvasHeight: number;
  onCommitStudioGeneratedLayers?: (payload: StudioGeneratedLayerCommitPayload) => void;
  onRequestSaveAsset?: (payload: SaveAssetTriggerPayload) => void;
  onNotify?: (msg: string) => void;
}

const HUD_ELEMENT_OPTIONS: { id: HudElementType; label: string; short: string }[] = [
  { id: 'life_bar', label: 'Barras de vida', short: 'Vida' },
  { id: 'power_bar', label: 'Barras de poder', short: 'Poder' },
  { id: 'portrait_frame', label: 'Retratos', short: 'Retrato' },
  { id: 'menu_panel', label: 'Menús', short: 'Menú' },
  { id: 'char_select', label: 'Pantallas de selección', short: 'Selección' },
];

const ARCH_OPTIONS: { id: HudFrameArchitecture; label: string }[] = [
  { id: 'arcade_bevel', label: 'Arcade Biselado' },
  { id: 'art_deco', label: 'Art Deco' },
  { id: 'shonen_slash', label: 'Slash Diagonal' },
  { id: 'tech_cyber', label: 'Tech / Ki' },
  { id: 'ornate_gold', label: 'Ornamental Oro' },
  { id: 'clean_flat', label: 'Plano Limpio' },
];

const SHADING_LABELS: Record<StyleShadingKind, string> = {
  flat: 'Plano',
  cel_2_tone: 'Cel 2 Tonos',
  multi_ramp: 'Multi-Rampa',
  dither_arcade: 'Dither Arcade',
};

const OUTLINE_LABELS: Record<StyleOutlineKind, string> = {
  none: 'Sin Outline',
  colored_1px: 'Color 1px',
  black_1px: 'Negro 1px',
  thick_2px: 'Grueso 2px',
};

export const HudStyleStudioPanel: React.FC<HudStyleStudioPanelProps> = ({
  frames,
  currentFrameIndex,
  canvasWidth,
  canvasHeight,
  onCommitStudioGeneratedLayers,
  onRequestSaveAsset,
  onNotify,
}) => {
  // Never assume active canvas style silently: user always chooses explicitly
  const [sourceMode, setSourceMode] = useState<StyleSourceMode | null>(null);
  const [activeStyle, setActiveStyle] = useState<VisualStyleProfile>(() =>
    createDefaultCustomStyleProfile()
  );
  const [isAnalyzingExternal, setIsAnalyzingExternal] = useState(false);
  const [hudElement, setHudElement] = useState<HudElementType>('life_bar');
  const [fillPct, setFillPct] = useState(82);
  const [mirrorVersus, setMirrorVersus] = useState(true);
  const [includeOrnaments, setIncludeOrnaments] = useState(true);
  const [labelText, setLabelText] = useState('P1');
  const [expandedModal, setExpandedModal] = useState(false);

  // Interactive HUD Composer Viewport state
  const [hudComposerMode, setHudComposerMode] = useState<'modular' | 'preset'>('modular');
  const [hudFormatPreset, setHudFormatPreset] = useState<HudFormatPresetId>('16_9_1280');
  const [customHudW, setCustomHudW] = useState<number>(1280);
  const [customHudH, setCustomHudH] = useState<number>(720);
  const [hudLayoutPreset, setHudLayoutPreset] = useState<HudLayoutPresetId>('kof');
  const [hudZoom, setHudZoom] = useState<number>(1);
  const [hudPan, setHudPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [hudPanMode, setHudPanMode] = useState<boolean>(false);
  const [showGuideCenter, setShowGuideCenter] = useState<boolean>(true);
  const [showGuideMargins, setShowGuideMargins] = useState<boolean>(true);
  const [showGuideSafeZones, setShowGuideSafeZones] = useState<boolean>(true);
  const [showGuidePlayableArea, setShowGuidePlayableArea] = useState<boolean>(true);
  const [selectedWidgetId, setSelectedWidgetId] = useState<HudCanvasWidgetId>('life_bar_p1');
  const [widgetOverrides, setWidgetOverrides] = useState<
    Partial<Record<HudCanvasWidgetId, { x: number; y: number; visible: boolean }>>
  >({});
  const [hudSmartMode, setHudSmartMode] = useState<SmartCanvasMode>('smart');
  const [hudShowBounds, setHudShowBounds] = useState<boolean>(false);

  const viewportRef = useRef<HTMLDivElement>(null);
  const [viewportBox, setViewportBox] = useState<{ w: number; h: number }>({ w: 280, h: 220 });

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 40 && rect.height > 40) {
        setViewportBox({ w: rect.width, h: rect.height });
      }
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [expandedModal]);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const onNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      const dir = e.deltaY < 0 ? 1.15 : 0.87;
      setHudZoom((z) => Math.max(0.5, Math.min(4, Number((z * dir).toFixed(2)))));
    };
    el.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => el.removeEventListener('wheel', onNativeWheel);
  }, [expandedModal]);

  const activeHudFormat = useMemo(() => {
    if (hudFormatPreset === 'custom') {
      return {
        id: 'custom' as HudFormatPresetId,
        aspect: 'custom' as const,
        label: `${customHudW}×${customHudH}`,
        width: Math.max(160, Math.min(4096, customHudW)),
        height: Math.max(120, Math.min(4096, customHudH)),
      };
    }
    return HUD_FORMAT_PRESETS.find((f) => f.id === hudFormatPreset) || HUD_FORMAT_PRESETS[3];
  }, [hudFormatPreset, customHudW, customHudH]);

  const hudW = activeHudFormat.width;
  const hudH = activeHudFormat.height;

  const fitScale = useMemo(() => {
    const availW = Math.max(120, viewportBox.w - 20);
    const availH = Math.max(100, viewportBox.h - 20);
    return Math.min(availW / hudW, availH / hudH);
  }, [viewportBox.w, viewportBox.h, hudW, hudH]);

  const effectiveScale = Math.max(0.04, fitScale * hudZoom);

  const hudDragRef = useRef<
    | {
        kind: 'pan';
        startClientX: number;
        startClientY: number;
        origPanX: number;
        origPanY: number;
      }
    | {
        kind: 'widget';
        widgetId: HudCanvasWidgetId;
        startClientX: number;
        startClientY: number;
        origX: number;
        origY: number;
        maxW: number;
        maxH: number;
        scaleAtStart: number;
      }
    | null
  >(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSelectMode = (mode: StyleSourceMode) => {
    setSourceMode(mode);
    if (mode === 'project') {
      const profile = analyzeProjectVisualStyle(frames, currentFrameIndex, canvasWidth, canvasHeight);
      setActiveStyle(profile);
      onNotify?.('Perfil visual detectado desde el proyecto.');
    } else if (mode === 'custom') {
      setActiveStyle(createDefaultCustomStyleProfile());
    } else if (mode === 'external' && activeStyle.sourceMode !== 'external') {
      setActiveStyle(EXTERNAL_STYLE_PRESETS[0].profile);
    }
  };

  const handleReanalyzeProject = () => {
    const profile = analyzeProjectVisualStyle(frames, currentFrameIndex, canvasWidth, canvasHeight);
    setSourceMode('project');
    setActiveStyle(profile);
    onNotify?.('Estilo del proyecto reanalizado.');
  };

  const handleExternalFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsAnalyzingExternal(true);
    try {
      const profile = await analyzeExternalStyleReference(file);
      setSourceMode('external');
      setActiveStyle(profile);
      onNotify?.(`Referencia "${file.name}" analizada (${profile.hudTraits.frameStyle}).`);
    } catch {
      onNotify?.('No se pudo analizar la imagen externa. Prueba PNG, WEBP, GIF o JPG.');
    } finally {
      setIsAnalyzingExternal(false);
    }
  };

  const handleSelectExternalPreset = (presetId: string) => {
    const found = EXTERNAL_STYLE_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setSourceMode('external');
    setActiveStyle({
      ...found.profile,
      hudTraits: { ...found.profile.hudTraits },
      palette: [...found.profile.palette],
    });
    onNotify?.(`Estilo aplicado: ${found.name}`);
  };

  const generatedHud = useMemo(() => {
    return generateStyledHudAssets(activeStyle, hudElement, canvasWidth, canvasHeight, {
      fillPct,
      mirrorVersus,
      labelText,
      includeOrnaments,
    });
  }, [activeStyle, hudElement, canvasWidth, canvasHeight, fillPct, mirrorVersus, labelText, includeOrnaments]);

  const modularWidgets = useMemo(
    () =>
      generateInteractiveHudWidgets(
        activeStyle,
        hudW,
        hudH,
        { fillPct, labelText, includeOrnaments },
        widgetOverrides,
        hudLayoutPreset
      ),
    [activeStyle, hudW, hudH, fillPct, labelText, includeOrnaments, widgetOverrides, hudLayoutPreset]
  );

  const modularComposite = useMemo(
    () =>
      compositeHudWidgetsToLayers(
        modularWidgets,
        hudW,
        hudH,
        canvasWidth,
        canvasHeight,
        activeStyle.name
      ),
    [modularWidgets, hudW, hudH, canvasWidth, canvasHeight, activeStyle.name]
  );

  const selectedWidget = useMemo(
    () => modularWidgets.find((w) => w.id === selectedWidgetId) || modularWidgets[0],
    [modularWidgets, selectedWidgetId]
  );

  const hudMetrics = useMemo(() => {
    if (hudComposerMode === 'modular') {
      return measureBoxListBounds(
        modularWidgets
          .filter((w) => w.visible)
          .map((w) => ({ x: w.x, y: w.y, width: w.width, height: w.height })),
        hudW,
        hudH,
        6
      );
    }
    return measureBoxListBounds(
      [{ x: 0, y: 0, width: canvasWidth, height: canvasHeight }],
      canvasWidth,
      canvasHeight,
      0
    );
  }, [hudComposerMode, modularWidgets, hudW, hudH, canvasWidth, canvasHeight]);

  const handleResizeHudWorkspace = (nextW: number, nextH: number) => {
    const cap = hudSmartMode === 'infinite' ? 4096 : 2560;
    const nw = Math.max(160, Math.min(cap, Math.round(nextW)));
    const nh = Math.max(120, Math.min(cap, Math.round(nextH)));
    setHudFormatPreset('custom');
    setCustomHudW(nw);
    setCustomHudH(nh);
  };

  const handleFitHudToContent = () => {
    const visible = modularWidgets.filter((w) => w.visible);
    if (visible.length === 0) return;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const w of visible) {
      if (w.x < minX) minX = w.x;
      if (w.y < minY) minY = w.y;
      if (w.x + w.width > maxX) maxX = w.x + w.width;
      if (w.y + w.height > maxY) maxY = w.y + w.height;
    }
    const pad = 16;
    const nextOverrides: Partial<Record<HudCanvasWidgetId, { x: number; y: number; visible: boolean }>> = {};
    for (const w of modularWidgets) {
      nextOverrides[w.id] = {
        x: Math.round(w.x - minX + pad),
        y: Math.round(w.y - minY + pad),
        visible: w.visible,
      };
    }
    const fitW = Math.max(160, Math.round(maxX - minX + pad * 2));
    const fitH = Math.max(120, Math.round(maxY - minY + pad * 2));
    setHudFormatPreset('custom');
    setCustomHudW(fitW);
    setCustomHudH(fitH);
    setWidgetOverrides(nextOverrides);
    setHudZoom(1);
    setHudPan({ x: 0, y: 0 });
    onNotify?.(`Lienzo HUD ajustado al contenido (${fitW}×${fitH}px).`);
  };

  const handleCommitHud = () => {
    if (!sourceMode) {
      onNotify?.('Selecciona primero qué estilo deseas utilizar.');
      return;
    }
    const payload =
      hudComposerMode === 'modular'
        ? modularComposite.commitPayload
        : generatedHud.commitPayload;
    onCommitStudioGeneratedLayers?.(payload);
    onNotify?.(`HUD "${payload.groupName}" generado en capas editables.`);
  };

  const handleSaveHudAsAsset = () => {
    if (!onRequestSaveAsset) return;
    const pixels =
      hudComposerMode === 'modular'
        ? modularComposite.compositeGrid
        : generatedHud.compositeGrid;
    const outW = pixels[0]?.length || canvasWidth;
    const outH = pixels.length || canvasHeight;
    onRequestSaveAsset({
      suggestedName: `HUD ${activeStyle.name} (${hudW}x${hudH})`,
      suggestedCategory: 'hud',
      suggestedTags: ['#HUD', '#Arcade', `#${activeStyle.hudTraits.frameStyle}`, `#${activeHudFormat.aspect}`],
      sourceKind: 'hud',
      width: outW,
      height: outH,
      pixels,
    });
  };

  const updateStyleField = <K extends keyof VisualStyleProfile>(key: K, val: VisualStyleProfile[K]) => {
    setActiveStyle((prev) => ({ ...prev, [key]: val }));
  };

  const renderBody = (isModal: boolean) => (
    <div className={isModal ? 'grid grid-cols-1 lg:grid-cols-2 gap-4' : 'space-y-3'}>
      {/* LEFT COLUMN: STYLE SELECTION & ANALYSIS */}
      <div className="space-y-3">
        {/* Explicit question */}
        <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-100">
              ¿Qué estilo desea utilizar?
            </span>
            {sourceMode && (
              <span className="text-[10px] font-mono text-emerald-400">
                {sourceMode === 'project'
                  ? 'Modo Proyecto'
                  : sourceMode === 'external'
                  ? 'Referencia Externa'
                  : 'Personalizado'}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-1.5">
            {(
              [
                {
                  id: 'project',
                  label: 'Detectar desde proyecto',
                  desc: 'Analiza personajes, paleta, resolución, sombras, outline y FX del lienzo.',
                },
                {
                  id: 'external',
                  label: 'Usar referencia externa',
                  desc: 'Sube PNG, WEBP, GIF o Screenshot, o elige presets clásicos.',
                },
                {
                  id: 'custom',
                  label: 'Personalizado',
                  desc: 'Define manualmente paleta, marco, sombreado y outline.',
                },
              ] as { id: StyleSourceMode; label: string; desc: string }[]
            ).map((opt) => {
              const selected = sourceMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSelectMode(opt.id)}
                  className={`flex items-start gap-2 rounded-md border px-2.5 py-2 text-left transition-colors ${
                    selected
                      ? 'border-emerald-500/70 bg-emerald-500/10 text-slate-100'
                      : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <span
                    className={`mt-0.5 h-3.5 w-3.5 shrink-0 rounded-full border flex items-center justify-center ${
                      selected ? 'border-emerald-400' : 'border-slate-600'
                    }`}
                  >
                    {selected && <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold leading-tight">{opt.label}</div>
                    <div className="text-[10px] text-slate-400 leading-snug mt-0.5">{opt.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* MODE 1: PROJECT */}
        {sourceMode === 'project' && (
          <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-200 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                Perfil Visual del Proyecto
              </span>
              <button
                type="button"
                onClick={handleReanalyzeProject}
                className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[10px] text-slate-200 hover:bg-slate-700"
              >
                <RefreshCw className="w-3 h-3" />
                Reanalizar
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[10px]">
              <div className="rounded bg-slate-950/70 px-2 py-1 border border-slate-800/80">
                <span className="text-slate-400 block">Resolución</span>
                <span className="text-slate-100 font-mono">{activeStyle.detectedResolution}</span>
              </div>
              <div className="rounded bg-slate-950/70 px-2 py-1 border border-slate-800/80">
                <span className="text-slate-400 block">Sombreado / Outline</span>
                <span className="text-slate-100">
                  {SHADING_LABELS[activeStyle.shadingKind]} · {OUTLINE_LABELS[activeStyle.outlineKind]}
                </span>
              </div>
            </div>
            <div className="text-[10px] text-slate-400">{activeStyle.characterScaleDesc}</div>
          </div>
        )}

        {/* MODE 2: EXTERNAL REFERENCE + PRESETS */}
        {sourceMode === 'external' && (
          <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-2.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-200">
                Referencia Externa & Presets
              </span>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isAnalyzingExternal}
                className="inline-flex items-center gap-1.5 rounded bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1 text-[10px] font-semibold text-white disabled:opacity-50"
              >
                <Upload className="w-3 h-3" />
                {isAnalyzingExternal ? 'Analizando...' : 'Subir PNG / WEBP / GIF / JPG'}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".png,.webp,.gif,.jpg,.jpeg,image/png,image/webp,image/gif,image/jpeg"
                onChange={handleExternalFileChange}
                className="hidden"
              />
            </div>

            {activeStyle.externalImageDataUrl && (
              <div className="flex items-center gap-2 rounded border border-slate-800 bg-slate-950/80 p-1.5">
                <img
                  src={activeStyle.externalImageDataUrl}
                  alt={activeStyle.externalImageName || 'Referencia'}
                  className="h-12 w-16 object-contain rounded bg-slate-900"
                  style={{ imageRendering: 'pixelated' }}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] font-semibold text-slate-100 truncate">
                    {activeStyle.externalImageName}
                  </div>
                  <div className="text-[10px] text-slate-400">{activeStyle.detectedResolution}</div>
                </div>
              </div>
            )}

            <div>
              <div className="text-[10px] font-semibold text-slate-400 mb-1">
                Presets de Referencia Clásica
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {EXTERNAL_STYLE_PRESETS.map((preset) => {
                  const isActive = activeStyle.presetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectExternalPreset(preset.id)}
                      className={`rounded border px-2 py-1.5 text-left transition-colors ${
                        isActive
                          ? 'border-amber-400/70 bg-amber-500/10 text-amber-100'
                          : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <div className="text-[10px] font-semibold truncate">{preset.name}</div>
                      <div className="text-[9px] text-slate-400 truncate">{preset.era}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Detected HUD Traits */}
            <div className="rounded border border-slate-800 bg-slate-950/70 p-2 space-y-1.5">
              <div className="text-[10px] font-semibold text-slate-300">
                Análisis HUD Detectado
              </div>
              <div className="grid grid-cols-3 gap-1 text-[10px]">
                {[
                  { key: 'Marcos', ok: activeStyle.hudTraits.hasFrames },
                  { key: 'Retratos', ok: activeStyle.hudTraits.hasPortraits },
                  { key: 'Medidores', ok: activeStyle.hudTraits.hasGauges },
                  { key: 'Temporizador', ok: activeStyle.hudTraits.hasTimer },
                  { key: 'Tipografías', ok: activeStyle.hudTraits.hasVisualTypography },
                  { key: 'Ornamentos', ok: activeStyle.hudTraits.hasOrnaments },
                ].map((item) => (
                  <div
                    key={item.key}
                    className={`flex items-center gap-1 rounded px-1.5 py-0.5 border ${
                      item.ok
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                        : 'border-slate-800 bg-slate-900/60 text-slate-500'
                    }`}
                  >
                    <CheckCircle2 className="w-2.5 h-2.5 shrink-0" />
                    <span className="truncate">{item.key}</span>
                  </div>
                ))}
              </div>
              <p className="text-[10px] text-slate-400 leading-snug">
                {activeStyle.hudTraits.summary}
              </p>
            </div>
          </div>
        )}

        {/* EDITABLE PALETTE & STYLE PARAMETERS (Always available once mode chosen) */}
        {sourceMode && (
          <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-200 flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5 text-amber-400" />
                Perfil Visual Activo
              </span>
              <span className="text-[10px] text-slate-400 truncate max-w-[140px]">
                {activeStyle.name}
              </span>
            </div>

            {/* Swatch strip */}
            <div className="flex flex-wrap gap-1">
              {activeStyle.palette.map((hex, i) => (
                <button
                  key={`${hex}-${i}`}
                  type="button"
                  onClick={() => updateStyleField('primaryColor', hex)}
                  title={`Usar ${hex} como primario`}
                  className="h-4 w-5 rounded border border-slate-700"
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>

            {/* Key color pickers */}
            <div className="grid grid-cols-3 gap-1.5 text-[10px]">
              {(
                [
                  ['primaryColor', 'Primario'],
                  ['secondaryColor', 'Secundario'],
                  ['accentColor', 'Acento'],
                  ['dangerColor', 'Daño'],
                  ['frameDarkColor', 'Marco Osc.'],
                  ['frameLightColor', 'Luz Marco'],
                ] as [keyof VisualStyleProfile, string][]
              ).map(([field, lbl]) => (
                <label
                  key={field}
                  className="flex items-center justify-between gap-1 rounded border border-slate-800 bg-slate-950/70 px-1.5 py-1"
                >
                  <span className="text-slate-400 truncate">{lbl}</span>
                  <input
                    type="color"
                    value={(activeStyle[field] as string) || '#ffffff'}
                    onChange={(e) => updateStyleField(field, e.target.value)}
                    className="h-4 w-5 cursor-pointer bg-transparent border-0 p-0"
                  />
                </label>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-1.5 text-[10px]">
              <label className="space-y-0.5">
                <span className="text-slate-400">Arquitectura de Marco</span>
                <select
                  value={activeStyle.hudTraits.frameStyle}
                  onChange={(e) =>
                    setActiveStyle((prev) => ({
                      ...prev,
                      hudTraits: {
                        ...prev.hudTraits,
                        frameStyle: e.target.value as HudFrameArchitecture,
                      },
                    }))
                  }
                  className="w-full rounded border border-slate-700 bg-slate-950 px-1.5 py-1 text-slate-100"
                >
                  {ARCH_OPTIONS.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-0.5">
                <span className="text-slate-400">Outline</span>
                <select
                  value={activeStyle.outlineKind}
                  onChange={(e) =>
                    updateStyleField('outlineKind', e.target.value as StyleOutlineKind)
                  }
                  className="w-full rounded border border-slate-700 bg-slate-950 px-1.5 py-1 text-slate-100"
                >
                  {(Object.keys(OUTLINE_LABELS) as StyleOutlineKind[]).map((k) => (
                    <option key={k} value={k}>
                      {OUTLINE_LABELS[k]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
        )}
      </div>

      {/* RIGHT COLUMN: INTERACTIVE HUD COMPOSER & PREVIEW */}
      <div className="space-y-3">
        <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-100 flex items-center gap-1.5">
              <LayoutTemplate className="w-3.5 h-3.5 text-sky-400" />
              Compositor HUD Interactivo
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setHudComposerMode('modular')}
                className={`px-2 py-0.5 rounded border text-[9.5px] font-semibold cursor-pointer ${
                  hudComposerMode === 'modular'
                    ? 'border-sky-500 bg-sky-500/20 text-sky-200'
                    : 'border-slate-700 bg-slate-950 text-slate-400'
                }`}
              >
                Libre
              </button>
              <button
                type="button"
                onClick={() => setHudComposerMode('preset')}
                className={`px-2 py-0.5 rounded border text-[9.5px] font-semibold cursor-pointer ${
                  hudComposerMode === 'preset'
                    ? 'border-sky-500 bg-sky-500/20 text-sky-200'
                    : 'border-slate-700 bg-slate-950 text-slate-400'
                }`}
              >
                Plantillas
              </button>
            </div>
          </div>

          {hudComposerMode === 'preset' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1">
              {HUD_ELEMENT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setHudElement(opt.id);
                    if (opt.id === 'life_bar') setLabelText('P1');
                    if (opt.id === 'power_bar') setLabelText('MAX');
                    if (opt.id === 'menu_panel') setLabelText('MENU');
                    if (opt.id === 'char_select') setLabelText('SELECT');
                    if (opt.id === 'portrait_frame') setLabelText('P1');
                  }}
                  className={`rounded border px-2 py-1.5 text-[10px] font-medium transition-colors cursor-pointer ${
                    hudElement === opt.id
                      ? 'border-sky-500/70 bg-sky-500/15 text-sky-200'
                      : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {/* Screen Format & Spatial Layout Controls */}
          {hudComposerMode === 'modular' && (
            <div className="rounded border border-slate-800 bg-slate-950/75 p-2 space-y-2 text-[10px]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-300">Formato de Pantalla HUD</span>
                <span className="font-mono tabular-nums text-sky-300">
                  {activeHudFormat.aspect === 'custom' ? 'Personalizado' : activeHudFormat.aspect} · {hudW}×{hudH}
                </span>
              </div>

              <div className="grid grid-cols-4 gap-1">
                {HUD_FORMAT_PRESETS.map((fmt) => {
                  const active = hudFormatPreset === fmt.id;
                  return (
                    <button
                      key={fmt.id}
                      type="button"
                      onClick={() => {
                        setHudFormatPreset(fmt.id);
                        setWidgetOverrides({});
                        setHudZoom(1);
                        setHudPan({ x: 0, y: 0 });
                      }}
                      className={`rounded border px-1.5 py-1 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-sky-500 bg-sky-500/20 text-sky-100'
                          : 'border-slate-800 bg-slate-900/80 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <div className="text-[8.5px] text-slate-400 font-mono">{fmt.aspect}</div>
                      <div className="text-[9.5px] font-mono tabular-nums font-semibold truncate">{fmt.label}</div>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setHudFormatPreset('custom');
                    setWidgetOverrides({});
                    setHudZoom(1);
                    setHudPan({ x: 0, y: 0 });
                  }}
                  className={`col-span-4 rounded border px-2 py-1 text-center font-medium cursor-pointer ${
                    hudFormatPreset === 'custom'
                      ? 'border-emerald-500 bg-emerald-500/20 text-emerald-100'
                      : 'border-slate-800 bg-slate-900/80 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  Personalizado (Ancho × Alto libre)
                </button>
              </div>

              {hudFormatPreset === 'custom' && (
                <div className="grid grid-cols-2 gap-1.5">
                  <label className="flex items-center justify-between gap-1 rounded border border-slate-800 bg-slate-900 px-2 py-1">
                    <span className="text-slate-400">Ancho</span>
                    <input
                      type="number"
                      min={160}
                      max={4096}
                      value={customHudW}
                      onChange={(e) => {
                        setCustomHudW(Math.max(160, Math.min(4096, Number(e.target.value) || 1280)));
                        setWidgetOverrides({});
                      }}
                      className="w-16 bg-transparent text-right font-mono tabular-nums text-slate-100 focus:outline-none"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-1 rounded border border-slate-800 bg-slate-900 px-2 py-1">
                    <span className="text-slate-400">Alto</span>
                    <input
                      type="number"
                      min={120}
                      max={4096}
                      value={customHudH}
                      onChange={(e) => {
                        setCustomHudH(Math.max(120, Math.min(4096, Number(e.target.value) || 720)));
                        setWidgetOverrides({});
                      }}
                      className="w-16 bg-transparent text-right font-mono tabular-nums text-slate-100 focus:outline-none"
                    />
                  </label>
                </div>
              )}

              {/* Spatial Layout Distribution Presets */}
              <div className="space-y-1 pt-1 border-t border-slate-800/80">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-300">Distribución Espacial (Layout)</span>
                  <span className="text-[9px] text-slate-400">Sin solapamientos</span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {HUD_LAYOUT_PRESETS.map((lp) => {
                    const active = hudLayoutPreset === lp.id;
                    return (
                      <button
                        key={lp.id}
                        type="button"
                        title={lp.summary}
                        onClick={() => {
                          setHudLayoutPreset(lp.id);
                          setWidgetOverrides({});
                        }}
                        className={`rounded border px-2 py-0.5 text-[9.5px] font-medium cursor-pointer ${
                          active
                            ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                            : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        {lp.name}
                      </button>
                    );
                  })}
                </div>
              </div>
              {/* Smart, Infinite & Customizable HUD Workspace Controls */}
              <SmartCanvasBar
                compact
                title="Lienzo HUD Adaptable"
                mode={hudSmartMode}
                onChangeMode={setHudSmartMode}
                width={hudW}
                height={hudH}
                onChangeDimensions={handleResizeHudWorkspace}
                onFitToContent={handleFitHudToContent}
                metrics={hudMetrics}
                showExtensionOverlay={hudShowBounds}
                onToggleExtensionOverlay={() => setHudShowBounds((v) => !v)}
                minDim={160}
                maxDim={hudSmartMode === 'infinite' ? 4096 : 2560}
                unitLabel="px"
              />
            </div>
          )}

          {/* Viewport Navigation Toolbar: Zoom, Pan, Fit, Guides */}
          <div className="flex flex-wrap items-center justify-between gap-1 rounded border border-slate-800 bg-slate-950/80 px-1.5 py-1 text-[9.5px]">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setHudZoom((z) => Math.max(0.5, Number((z / 1.25).toFixed(2))))}
                title="Alejar"
                className="p-1 rounded border border-slate-800 bg-slate-900 hover:bg-slate-800 cursor-pointer"
              >
                <ZoomOut className="w-3 h-3" />
              </button>
              <span className="font-mono tabular-nums px-1 text-slate-300">
                {Math.round(hudZoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setHudZoom((z) => Math.min(4, Number((z * 1.25).toFixed(2))))}
                title="Acercar"
                className="p-1 rounded border border-slate-800 bg-slate-900 hover:bg-slate-800 cursor-pointer"
              >
                <ZoomIn className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setHudZoom(1);
                  setHudPan({ x: 0, y: 0 });
                }}
                title="Ajustar vista al formato HUD"
                className="px-1.5 py-0.5 rounded border border-slate-800 bg-slate-900 hover:bg-slate-800 flex items-center gap-0.5 cursor-pointer"
              >
                <Focus className="w-3 h-3 text-sky-400" />
                <span>Ajustar</span>
              </button>
              <button
                type="button"
                onClick={() => setHudPanMode((v) => !v)}
                title="Activar paneo / arrastrar vista (o arrastra fondo)"
                className={`px-1.5 py-0.5 rounded border flex items-center gap-0.5 cursor-pointer ${
                  hudPanMode
                    ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                    : 'border-slate-800 bg-slate-900 text-slate-300'
                }`}
              >
                <Hand className="w-3 h-3" />
                <span>Paneo</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => setShowGuideCenter((v) => !v)}
                className={`px-1.5 py-0.5 rounded border cursor-pointer ${
                  showGuideCenter
                    ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-300'
                    : 'border-slate-800 text-slate-500'
                }`}
              >
                Centro
              </button>
              <button
                type="button"
                onClick={() => setShowGuideMargins((v) => !v)}
                className={`px-1.5 py-0.5 rounded border cursor-pointer ${
                  showGuideMargins
                    ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                    : 'border-slate-800 text-slate-500'
                }`}
              >
                Márgenes
              </button>
              <button
                type="button"
                onClick={() => setShowGuideSafeZones((v) => !v)}
                className={`px-1.5 py-0.5 rounded border cursor-pointer ${
                  showGuideSafeZones
                    ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                    : 'border-slate-800 text-slate-500'
                }`}
              >
                Segura
              </button>
              <button
                type="button"
                onClick={() => setShowGuidePlayableArea((v) => !v)}
                className={`px-1.5 py-0.5 rounded border cursor-pointer ${
                  showGuidePlayableArea
                    ? 'border-violet-500/60 bg-violet-500/15 text-violet-300'
                    : 'border-slate-800 text-slate-500'
                }`}
              >
                Jugable
              </button>
            </div>
          </div>

          {/* Spacious Interactive HUD Viewport (Auto-Fit + Pan + Zoom + Free Dragging) */}
          <div
            ref={(el) => {
              if (el && (isModal || !expandedModal)) {
                viewportRef.current = el;
              }
            }}
            onPointerDown={(e) => {
              if (hudPanMode || e.button === 1 || e.target === e.currentTarget) {
                e.preventDefault();
                hudDragRef.current = {
                  kind: 'pan',
                  startClientX: e.clientX,
                  startClientY: e.clientY,
                  origPanX: hudPan.x,
                  origPanY: hudPan.y,
                };
                e.currentTarget.setPointerCapture(e.pointerId);
              }
            }}
            onPointerMove={(e) => {
              const op = hudDragRef.current;
              if (!op) return;
              if (op.kind === 'pan') {
                setHudPan({
                  x: op.origPanX + (e.clientX - op.startClientX),
                  y: op.origPanY + (e.clientY - op.startClientY),
                });
              } else if (op.kind === 'widget') {
                const dx = Math.round((e.clientX - op.startClientX) / op.scaleAtStart);
                const dy = Math.round((e.clientY - op.startClientY) / op.scaleAtStart);
                const rawX = op.origX + dx;
                const rawY = op.origY + dy;
                const canAutoGrow = hudSmartMode === 'smart' || hudSmartMode === 'infinite';
                const cap = hudSmartMode === 'infinite' ? 4096 : 2560;
                let nextX = rawX;
                let nextY = rawY;
                if (canAutoGrow) {
                  nextX = Math.max(0, rawX);
                  nextY = Math.max(0, rawY);
                  const needW = nextX + op.maxW + 24;
                  const needH = nextY + op.maxH + 24;
                  if (needW > hudW || needH > hudH) {
                    setHudFormatPreset('custom');
                    if (needW > hudW) setCustomHudW(Math.min(cap, Math.max(hudW, needW)));
                    if (needH > hudH) setCustomHudH(Math.min(cap, Math.max(hudH, needH)));
                  }
                } else {
                  nextX = Math.max(0, Math.min(hudW - op.maxW, rawX));
                  nextY = Math.max(0, Math.min(hudH - op.maxH, rawY));
                }
                setWidgetOverrides((prev) => ({
                  ...prev,
                  [op.widgetId]: {
                    x: nextX,
                    y: nextY,
                    visible: prev[op.widgetId]?.visible ?? true,
                  },
                }));
              }
            }}
            onPointerUp={(e) => {
              if (hudDragRef.current) {
                hudDragRef.current = null;
                try {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                } catch {
                  // ignore
                }
              }
            }}
            className={`relative w-full overflow-hidden rounded-lg border border-slate-800 bg-[#080b13] flex items-center justify-center select-none touch-none ${
              isModal ? 'h-[320px]' : 'h-[220px]'
            } ${hudPanMode ? 'cursor-grab active:cursor-grabbing' : ''}`}
          >
            {/* Scaled Screen-Format Stage */}
            <div
              className="relative shrink-0 border border-slate-700/80 shadow-xl"
              style={{
                width: hudComposerMode === 'modular' ? hudW * effectiveScale : Math.min(viewportBox.w - 20, (viewportBox.h - 20) * (canvasWidth / Math.max(1, canvasHeight))),
                height: hudComposerMode === 'modular' ? hudH * effectiveScale : Math.min(viewportBox.h - 20, (viewportBox.w - 20) * (canvasHeight / Math.max(1, canvasWidth))),
                transform: `translate(${hudPan.x}px, ${hudPan.y}px)`,
                backgroundImage:
                  'linear-gradient(45deg, #161b2a 25%, transparent 25%), linear-gradient(-45deg, #161b2a 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #161b2a 75%), linear-gradient(-45deg, transparent 75%, #161b2a 75%)',
                backgroundSize: '12px 12px',
                backgroundPosition: '0 0, 0 6px, 6px -6px, -6px 0px',
                backgroundColor: '#0e1320',
              }}
            >
              {/* Visual Alignment Overlays */}
              {showGuideCenter && (
                <>
                  <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-cyan-400/55" />
                  <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-cyan-400/55" />
                </>
              )}
              {showGuideMargins && (
                <div
                  className="pointer-events-none absolute border border-dashed border-amber-400/55"
                  style={{ inset: '3.5%' }}
                />
              )}
              {showGuideSafeZones && (
                <div
                  className="pointer-events-none absolute border border-dotted border-emerald-400/55"
                  style={{ inset: '8%' }}
                />
              )}
              {showGuidePlayableArea && (
                <div
                  className="pointer-events-none absolute border border-violet-400/55 bg-violet-500/5"
                  style={{ left: '5%', right: '5%', top: '22%', bottom: '15%' }}
                >
                  <span className="absolute right-1 top-0.5 text-[8px] font-mono text-violet-300/80">
                    Área jugable
                  </span>
                </div>
              )}

              {/* Mode: Free Modular Draggable Widgets OR Preset Composite */}
              {hudComposerMode === 'modular' ? (
                modularWidgets.map((wid) => {
                  if (!wid.visible) return null;
                  const isSel = selectedWidget?.id === wid.id;
                  return (
                    <div
                      key={wid.id}
                      onPointerDown={(e) => {
                        if (hudPanMode) return;
                        e.stopPropagation();
                        e.preventDefault();
                        setSelectedWidgetId(wid.id);
                        hudDragRef.current = {
                          kind: 'widget',
                          widgetId: wid.id,
                          startClientX: e.clientX,
                          startClientY: e.clientY,
                          origX: wid.x,
                          origY: wid.y,
                          maxW: wid.width,
                          maxH: wid.height,
                          scaleAtStart: effectiveScale,
                        };
                      }}
                      title={`${wid.label} (${wid.x},${wid.y}) · Arrastra para reposicionar`}
                      className={`absolute cursor-move ${
                        isSel ? 'ring-1 ring-amber-400' : 'hover:ring-1 hover:ring-sky-400/70'
                      }`}
                      style={{
                        left: wid.x * effectiveScale,
                        top: wid.y * effectiveScale,
                        width: wid.width * effectiveScale,
                        height: wid.height * effectiveScale,
                      }}
                    >
                      <img
                        src={wid.dataUrl}
                        alt={wid.label}
                        className="w-full h-full object-fill pointer-events-none"
                        style={{ imageRendering: 'pixelated' }}
                      />
                    </div>
                  );
                })
              ) : generatedHud.previewDataUrl ? (
                <img
                  src={generatedHud.previewDataUrl}
                  alt="Previsualización HUD"
                  className="w-full h-full object-contain pointer-events-none"
                  style={{ imageRendering: 'pixelated' }}
                />
              ) : null}

              <SmartCanvasExtensionOverlay
                metrics={hudMetrics}
                visible={hudShowBounds}
                mode={hudSmartMode}
              />
            </div>
          </div>

          {/* Modular Elements Toggle + Coordinates Readout */}
          {hudComposerMode === 'modular' && (
            <div className="rounded border border-slate-800 bg-slate-950/75 p-2 space-y-1.5">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-semibold text-slate-300">
                  Elementos HUD Activos (Arrastrables)
                </span>
                <button
                  type="button"
                  onClick={() => setWidgetOverrides({})}
                  className="inline-flex items-center gap-1 text-[9.5px] text-amber-300 hover:text-amber-200 cursor-pointer"
                >
                  <RotateCcw className="w-2.5 h-2.5" />
                  Restablecer Layout
                </button>
              </div>
              <div className="flex flex-wrap gap-1">
                {modularWidgets.map((wid) => (
                  <button
                    key={wid.id}
                    type="button"
                    onClick={() => {
                      setSelectedWidgetId(wid.id);
                      setWidgetOverrides((prev) => ({
                        ...prev,
                        [wid.id]: {
                          x: prev[wid.id]?.x ?? wid.x,
                          y: prev[wid.id]?.y ?? wid.y,
                          visible: !wid.visible,
                        },
                      }));
                    }}
                    className={`px-1.5 py-0.5 rounded border text-[9px] font-medium cursor-pointer ${
                      wid.visible
                        ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200'
                        : 'border-slate-800 bg-slate-900 text-slate-500 line-through'
                    }`}
                  >
                    {wid.label}
                  </button>
                ))}
              </div>
              {selectedWidget && (
                <div className="text-[9.5px] font-mono tabular-nums text-slate-400 flex items-center justify-between pt-0.5">
                  <span>Seleccionado: {selectedWidget.label}</span>
                  <span>
                    X:{selectedWidget.x} · Y:{selectedWidget.y} · {selectedWidget.width}×{selectedWidget.height}px
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Parameters */}
          <div className="space-y-2">
            {(hudComposerMode === 'modular' || hudElement === 'life_bar' || hudElement === 'power_bar') && (
              <StudioSlider
                label="Nivel del Medidor"
                value={fillPct}
                min={10}
                max={100}
                unit="%"
                onChange={setFillPct}
              />
            )}

            <div className="grid grid-cols-2 gap-2 text-[10px]">
              <label className="space-y-0.5">
                <span className="text-slate-400">Texto Visual</span>
                <input
                  type="text"
                  value={labelText}
                  maxLength={10}
                  onChange={(e) => setLabelText(e.target.value)}
                  className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-slate-100 font-mono"
                />
              </label>

              <div className="flex flex-col justify-end gap-1">
                {hudComposerMode === 'preset' && hudElement === 'life_bar' && (
                  <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={mirrorVersus}
                      onChange={(e) => setMirrorVersus(e.target.checked)}
                      className="rounded border-slate-700"
                    />
                    Simetría Versus (P1 + P2)
                  </label>
                )}
                <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeOrnaments}
                    onChange={(e) => setIncludeOrnaments(e.target.checked)}
                    className="rounded border-slate-700"
                  />
                  Incluir Ornamentos
                </label>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={handleCommitHud}
              disabled={!sourceMode}
              className="flex items-center justify-center gap-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 px-3 py-2 text-[11px] font-semibold text-white transition-colors cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              {sourceMode ? 'Generar HUD en Capas' : 'Elige estilo arriba'}
            </button>

            {onRequestSaveAsset && (
              <button
                type="button"
                onClick={handleSaveHudAsAsset}
                className="flex items-center justify-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 hover:bg-slate-800 px-3 py-2 text-[11px] font-semibold text-slate-100 transition-colors cursor-pointer"
              >
                <Save className="w-3.5 h-3.5 text-emerald-400" />
                <span>Guardar HUD como Asset</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-2.5 text-slate-200">
      <div className="flex items-center justify-between gap-2 pb-1 border-b border-slate-800">
        <div className="flex items-center gap-1.5">
          <Sliders className="w-3.5 h-3.5 text-amber-400" />
          <span className="text-xs font-semibold text-slate-100">Estilo & Asistente HUD</span>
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

      {renderBody(false)}

      <StudioTopLayerPortal isOpen={expandedModal} tier="modal" ariaRole="dialog">
        <div className="w-full max-w-5xl max-h-[88vh] overflow-y-auto rounded-xl border border-slate-700 bg-slate-950 p-4 shadow-2xl space-y-3">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
            <div className="flex items-center gap-2">
              <LayoutTemplate className="w-4 h-4 text-amber-400" />
              <h3 className="text-sm font-bold text-slate-100">
                Sistema de Estilos y Generador HUD Editables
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
          {renderBody(true)}
        </div>
      </StudioTopLayerPortal>
    </div>
  );
};
