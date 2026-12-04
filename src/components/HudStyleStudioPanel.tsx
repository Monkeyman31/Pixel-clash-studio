import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Expand,
  Eye,
  Layers,
  LayoutTemplate,
  Minimize2,
  Palette,
  RefreshCw,
  Sliders,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  Frame,
  HudElementType,
  HudFrameArchitecture,
  StyleOutlineKind,
  StyleShadingKind,
  StyleSourceMode,
  StudioGeneratedLayerCommitPayload,
  VisualStyleProfile,
} from '../types';
import {
  analyzeExternalStyleReference,
  analyzeProjectVisualStyle,
  createDefaultCustomStyleProfile,
  EXTERNAL_STYLE_PRESETS,
  generateStyledHudAssets,
} from '../utils/styleHudEngine';
import { StudioSlider } from './StudioSlider';
import { StudioTopLayerPortal } from './StudioTopLayer';

interface HudStyleStudioPanelProps {
  frames: Frame[];
  currentFrameIndex: number;
  canvasWidth: number;
  canvasHeight: number;
  onCommitStudioGeneratedLayers?: (payload: StudioGeneratedLayerCommitPayload) => void;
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

  const handleCommitHud = () => {
    if (!sourceMode) {
      onNotify?.('Selecciona primero qué estilo deseas utilizar.');
      return;
    }
    onCommitStudioGeneratedLayers?.(generatedHud.commitPayload);
    onNotify?.(`HUD "${generatedHud.commitPayload.groupName}" generado en capas editables.`);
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

      {/* RIGHT COLUMN: HUD GENERATION BASED ON STYLE */}
      <div className="space-y-3">
        <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-100 flex items-center gap-1.5">
              <LayoutTemplate className="w-3.5 h-3.5 text-sky-400" />
              Generación HUD por Estilo
            </span>
            <span className="text-[10px] text-slate-400 font-mono">
              {canvasWidth}×{canvasHeight}
            </span>
          </div>

          {/* Element selector */}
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
                className={`rounded border px-2 py-1.5 text-[10px] font-medium transition-colors ${
                  hudElement === opt.id
                    ? 'border-sky-500/70 bg-sky-500/15 text-sky-200'
                    : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Live HUD preview */}
          <div className="rounded border border-slate-800 bg-slate-950 p-2 flex flex-col items-center justify-center">
            {generatedHud.previewDataUrl ? (
              <img
                src={generatedHud.previewDataUrl}
                alt="Previsualización HUD"
                className="max-h-44 w-full object-contain rounded"
                style={{ imageRendering: 'pixelated' }}
              />
            ) : (
              <div className="h-28 flex items-center justify-center text-[11px] text-slate-500">
                Sin previsualización
              </div>
            )}
          </div>

          {/* Parameters */}
          <div className="space-y-2">
            {(hudElement === 'life_bar' || hudElement === 'power_bar') && (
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
                {hudElement === 'life_bar' && (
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

          {/* Sublayers list */}
          <div className="rounded border border-slate-800 bg-slate-950/70 p-2 space-y-1">
            <div className="text-[10px] font-semibold text-slate-300 flex items-center gap-1">
              <Layers className="w-3 h-3 text-emerald-400" />
              Capas editables que se generarán ({generatedHud.subLayers.length})
            </div>
            <div className="flex flex-wrap gap-1">
              {generatedHud.subLayers.map((sl) => (
                <span
                  key={sl.name}
                  className="inline-flex items-center gap-1 rounded border border-slate-800 bg-slate-900 px-1.5 py-0.5 text-[9px] text-slate-300"
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: sl.colorTag || '#38bdf8' }}
                  />
                  {sl.name}
                </span>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={handleCommitHud}
            disabled={!sourceMode}
            className="w-full flex items-center justify-center gap-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 px-3 py-2 text-xs font-semibold text-white transition-colors"
          >
            <Eye className="w-3.5 h-3.5" />
            {sourceMode
              ? `Generar ${HUD_ELEMENT_OPTIONS.find((o) => o.id === hudElement)?.label} en Capas`
              : 'Elige primero el estilo arriba'}
          </button>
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
