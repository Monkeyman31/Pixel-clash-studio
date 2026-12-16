import React, { useState } from 'react';
import {
  ArrowRight,
  CheckSquare,
  Layers,
  Mountain,
  Palette,
  Plus,
  RotateCcw,
  Sparkles,
  Square,
  Sun,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  FxDeformerConfig,
  FxMaterialBaseShape,
  FxMaterialComposerConfig,
  FxMaterialDirectionMode,
  FxMaterialPipelineStage,
  FxMaterialPresetId,
  FxMaterialProfile,
  FxMaterialStructureMode,
  FxIrregularityProfile,
  FxPaletteHistoryEntry,
  FxPaletteMode,
  FxPalettePolicyConfig,
  FxPaletteSource,
  FxSurfaceDistribution,
  FxSurfaceLayerConfig,
  FxSurfaceOverlayId,
  FxStudioWorkspaceTab,
  LayerBlendMode,
} from '../types';
import {
  createDefaultMaterialComposer,
  FX_BASE_SHAPES,
  FX_DIRECTION_MODES,
  FX_ENERGY_PRESETS,
  FX_IRREGULARITY_PROFILES,
  FX_MATERIAL_18_CATALOG,
  FX_MATERIAL_COMBO_PRESETS,
  FX_MATERIAL_STRUCTURE_MODES,
  SURFACE_DISTRIBUTION_OPTIONS,
} from '../utils/fxMaterialEngine';
import {
  buildPaletteHistoryEntry,
  createDefaultPalettePolicy,
  resolveEffectiveFxPalette,
  StudioPaletteContext,
} from '../utils/fxPaletteEngine';
import { StudioSlider } from './StudioSlider';

const BLEND_OPTIONS: { value: LayerBlendMode; label: string }[] = [
  { value: 'normal', label: 'Normal (Sólido)' },
  { value: 'screen', label: 'Pantalla (Brillo)' },
  { value: 'color-dodge', label: 'Sobreexponer (Glow)' },
  { value: 'lighten', label: 'Aclarar' },
  { value: 'overlay', label: 'Superponer' },
  { value: 'multiply', label: 'Multiplicar' },
];

const PIPELINE_STEPS: { id: FxMaterialPipelineStage; label: string }[] = [
  { id: 'base', label: 'Material Base' },
  { id: 'deformers', label: 'Deformadores' },
  { id: 'surfaces', label: 'Superficies' },
  { id: 'particles', label: 'Partículas' },
  { id: 'lighting', label: 'Iluminación' },
  { id: 'final', label: 'Resultado Final' },
];

const PALETTE_MODES: { id: FxPaletteMode; label: string; desc: string }[] = [
  { id: 'adapt', label: 'Adaptar a Paleta Actual', desc: 'Mantiene la identidad cromática con variaciones suaves de luz sin sobresaturar.' },
  { id: 'strict', label: 'Paleta Estricta', desc: 'Cero colores nuevos: fuerza 100% de píxeles a colores exactos de la paleta original.' },
  { id: 'custom', label: 'Paleta Personalizada', desc: 'Elige paleta del proyecto, personaje, escenario o lista manual.' },
  { id: 'free', label: 'Paleta Libre', desc: 'Cada modificador o superficie puede introducir sus propios colores libres.' },
];

const PALETTE_SOURCES: { id: FxPaletteSource; label: string }[] = [
  { id: 'project', label: 'Paleta del proyecto' },
  { id: 'character', label: 'Paleta de personaje' },
  { id: 'stage', label: 'Paleta de escenario' },
  { id: 'custom_list', label: 'Paleta personalizada' },
];

interface FxPalettePolicyControlsProps {
  policy?: FxPalettePolicyConfig;
  studioPalettes?: StudioPaletteContext;
  sourceGrid?: (string | null)[][] | null;
  materialPalette?: string[];
  onChangePolicy: (next: FxPalettePolicyConfig) => void;
  onRestoreOriginalPalette?: () => void;
  onSaveVariation?: (colors: string[]) => void;
  onSelectHistoryEntry?: (entry: FxPaletteHistoryEntry) => void;
  compact?: boolean;
}

export const FxPalettePolicyControls: React.FC<FxPalettePolicyControlsProps> = ({
  policy,
  studioPalettes,
  sourceGrid,
  materialPalette,
  onChangePolicy,
  onRestoreOriginalPalette,
  onSaveVariation,
  onSelectHistoryEntry,
  compact = false,
}) => {
  const current = policy || createDefaultPalettePolicy();
  const resolved = resolveEffectiveFxPalette({
    policy: current,
    sourceGrid,
    materialPalette,
    studioPalettes,
  });

  const history = current.paletteHistory || [];

  const toggleMaintainPalette = () => {
    const nextVal = !current.conserveCurrentPalette;
    onChangePolicy({
      ...current,
      conserveCurrentPalette: nextVal,
      mode: nextVal && current.mode === 'free' ? 'adapt' : !nextVal && !current.inheritProjectPalette && current.mode !== 'custom' ? 'free' : current.mode,
    });
  };

  const toggleStrictCheckbox = () => {
    const isStrict = current.mode === 'strict' && current.conserveCurrentPalette;
    onChangePolicy({
      ...current,
      conserveCurrentPalette: true,
      mode: isStrict ? 'adapt' : 'strict',
    });
  };

  const toggleAdaptCheckbox = () => {
    const isAdapt = current.mode === 'adapt' && current.conserveCurrentPalette;
    onChangePolicy({
      ...current,
      conserveCurrentPalette: true,
      mode: isAdapt ? 'strict' : 'adapt',
    });
  };

  const toggleInherit = () => {
    const nextVal = !current.inheritProjectPalette;
    onChangePolicy({
      ...current,
      inheritProjectPalette: nextVal,
      mode: nextVal && current.mode === 'free' ? 'adapt' : !nextVal && !current.conserveCurrentPalette && current.mode === 'adapt' ? 'free' : current.mode,
    });
  };

  const handleModeChange = (mode: FxPaletteMode) => {
    onChangePolicy({
      ...current,
      mode,
      conserveCurrentPalette: mode === 'free' ? false : mode === 'custom' ? current.conserveCurrentPalette : true,
    });
  };

  const handleRestoreOriginal = () => {
    if (onRestoreOriginalPalette) {
      onRestoreOriginalPalette();
      return;
    }
    const origColors =
      current.originalPalette && current.originalPalette.length > 0
        ? current.originalPalette
        : resolved.palette;
    const origEntry = history.find((h) => h.kind === 'original');
    onChangePolicy({
      ...current,
      conserveCurrentPalette: true,
      inheritProjectPalette: false,
      mode: 'adapt',
      originalPalette: origColors,
      activeHistoryId: origEntry?.id,
    });
  };

  const handleSaveVariationClick = () => {
    const paletteToSave = resolved.palette.length > 0 ? resolved.palette : current.originalPalette || [];
    if (paletteToSave.length === 0) return;
    if (onSaveVariation) {
      onSaveVariation(paletteToSave);
      return;
    }
    const varCount = history.filter((h) => h.kind === 'variation').length + 1;
    const entry = buildPaletteHistoryEntry('variation', `Variación ${varCount}`, paletteToSave, current.mode);
    onChangePolicy({
      ...current,
      paletteHistory: [...history, entry].slice(-8),
      activeHistoryId: entry.id,
    });
  };

  const handleSelectHistory = (entry: FxPaletteHistoryEntry) => {
    if (onSelectHistoryEntry) {
      onSelectHistoryEntry(entry);
      return;
    }
    if (entry.kind === 'original') {
      handleRestoreOriginal();
      return;
    }
    onChangePolicy({
      ...current,
      conserveCurrentPalette: true,
      mode: 'custom',
      customSource: 'custom_list',
      customColors: entry.colors.slice(0, 12),
      activeHistoryId: entry.id,
    });
  };

  const updateCustomColor = (idx: number, hex: string) => {
    const next = [...current.customColors];
    next[idx] = hex;
    onChangePolicy({ ...current, mode: 'custom', customSource: 'custom_list', customColors: next });
  };

  const addCustomColor = () => {
    if (current.customColors.length >= 12) return;
    onChangePolicy({
      ...current,
      mode: 'custom',
      customSource: 'custom_list',
      customColors: [...current.customColors, '#38bdf8'],
    });
  };

  const removeCustomColor = (idx: number) => {
    if (current.customColors.length <= 2) return;
    onChangePolicy({
      ...current,
      customColors: current.customColors.filter((_, i) => i !== idx),
    });
  };

  if (compact) {
    return (
      <div className="px-3 py-2 border-b border-[#222a40] bg-[#101524] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-[11px] font-bold text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0">
            <Palette className="w-3.5 h-3.5 text-cyan-300" />
            <span>Paleta FX</span>
          </span>

          <label className="flex items-center gap-1.5 cursor-pointer text-[11px] text-slate-100 font-semibold whitespace-nowrap shrink-0">
            <input
              type="checkbox"
              checked={current.conserveCurrentPalette}
              onChange={toggleMaintainPalette}
              className="accent-cyan-400 cursor-pointer"
            />
            <span>Mantener Paleta Actual</span>
          </label>

          <label className="flex items-center gap-1.5 cursor-pointer text-[11px] text-slate-200 font-medium whitespace-nowrap shrink-0">
            <input
              type="checkbox"
              checked={current.mode === 'strict' && current.conserveCurrentPalette}
              onChange={toggleStrictCheckbox}
              className="accent-amber-400 cursor-pointer"
            />
            <span>Paleta Estricta</span>
          </label>

          <label className="flex items-center gap-1.5 cursor-pointer text-[11px] text-slate-200 font-medium whitespace-nowrap shrink-0">
            <input
              type="checkbox"
              checked={current.inheritProjectPalette}
              onChange={toggleInherit}
              className="accent-emerald-400 cursor-pointer"
            />
            <span>Heredar Paleta del Proyecto</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {PALETTE_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => handleModeChange(m.id)}
              title={m.desc}
              className={`px-2 py-1 rounded border text-[10px] font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                current.mode === m.id
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-100'
                  : 'bg-[#171d2f] border-[#293452] text-slate-300 hover:text-white'
              }`}
            >
              {m.label}
            </button>
          ))}

          <button
            type="button"
            onClick={handleRestoreOriginal}
            title="Restaurar los colores originales del efecto antes de los modificadores"
            className="px-2 py-1 rounded border border-amber-500/45 bg-amber-500/15 hover:bg-amber-500/25 text-[10px] font-semibold text-amber-100 flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Restaurar Paleta Original</span>
          </button>

          {current.mode === 'custom' && (
            <select
              value={current.customSource}
              onChange={(e) =>
                onChangePolicy({ ...current, mode: 'custom', customSource: e.target.value as FxPaletteSource })
              }
              className="h-6 px-2 rounded bg-[#171d2f] border border-cyan-500/45 text-[10px] text-cyan-100 font-semibold"
              title="Origen de la paleta personalizada"
            >
              {PALETTE_SOURCES.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          )}

          {resolved.active && resolved.palette.length > 0 && (
            <div className="flex items-center gap-1 pl-1.5 border-l border-[#293452]">
              <div className="flex items-center gap-0.5">
                {resolved.palette.slice(0, 8).map((hex) => (
                  <span
                    key={hex}
                    className="w-3 h-3 rounded-xs border border-white/20 shrink-0"
                    style={{ backgroundColor: hex }}
                    title={hex}
                  />
                ))}
              </div>
              <span className="text-[10px] text-slate-400 font-mono tabular-nums whitespace-nowrap shrink-0">
                {resolved.sourceLabel} ({resolved.palette.length})
              </span>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="p-3 rounded-xl border border-cyan-500/35 bg-[#121726] flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Palette className="w-4 h-4 text-cyan-300 shrink-0" />
          <div>
            <h4 className="text-xs font-bold text-slate-100">Conservación, Restauración e Historial de Paleta FX</h4>
            <p className="text-[10px] text-slate-400">
              Conserva luces, sombras y contraste originales al aplicar superficies, materiales, partículas o iluminación.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-slate-100 whitespace-nowrap shrink-0">
            <input
              type="checkbox"
              checked={current.conserveCurrentPalette}
              onChange={toggleMaintainPalette}
              className="accent-cyan-400 cursor-pointer"
            />
            <span>Mantener Paleta Actual</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-slate-100 whitespace-nowrap shrink-0">
            <input
              type="checkbox"
              checked={current.mode === 'strict' && current.conserveCurrentPalette}
              onChange={toggleStrictCheckbox}
              className="accent-amber-400 cursor-pointer"
            />
            <span>Paleta Estricta</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-slate-100 whitespace-nowrap shrink-0">
            <input
              type="checkbox"
              checked={current.mode === 'adapt' && current.conserveCurrentPalette}
              onChange={toggleAdaptCheckbox}
              className="accent-sky-400 cursor-pointer"
            />
            <span>Adaptar a Paleta Actual</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-slate-100 whitespace-nowrap shrink-0">
            <input
              type="checkbox"
              checked={current.inheritProjectPalette}
              onChange={toggleInherit}
              className="accent-emerald-400 cursor-pointer"
            />
            <span>Heredar Paleta del Proyecto</span>
          </label>
        </div>
      </div>

      {/* 4 Modes */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-1.5">
        {PALETTE_MODES.map((m) => {
          const active = current.mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => handleModeChange(m.id)}
              className={`p-2 rounded-lg border text-left cursor-pointer transition-colors ${
                active
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-100'
                  : 'bg-[#101421] border-[#26304a] text-slate-300 hover:bg-[#192136]'
              }`}
            >
              <div className="font-bold text-[11px] whitespace-nowrap shrink-0">{m.label}</div>
              <div className="text-[10px] text-slate-400 mt-0.5 leading-snug">{m.desc}</div>
            </button>
          );
        })}
      </div>

      {/* Custom Palette Source Selector & Manual Swatches */}
      {current.mode === 'custom' && (
        <div className="p-2.5 rounded-lg bg-[#101421] border border-[#26304a] flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] text-slate-400 font-semibold mr-1">Origen de paleta:</span>
            {PALETTE_SOURCES.map((src) => (
              <button
                key={src.id}
                type="button"
                onClick={() => onChangePolicy({ ...current, mode: 'custom', customSource: src.id })}
                className={`px-2 py-1 rounded border text-[10px] font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                  current.customSource === src.id
                    ? 'bg-amber-400/20 border-amber-400 text-amber-100'
                    : 'bg-[#171d2f] border-[#293452] text-slate-300 hover:text-white'
                }`}
              >
                {src.label}
              </button>
            ))}
          </div>

          {current.customSource === 'custom_list' && (
            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[#1e263d]">
              {current.customColors.map((hex, idx) => (
                <div key={idx} className="flex items-center gap-1 bg-[#161c2e] border border-[#2a3450] rounded px-1.5 py-1">
                  <input
                    type="color"
                    value={hex}
                    onChange={(e) => updateCustomColor(idx, e.target.value)}
                    className="w-5 h-5 cursor-pointer bg-transparent"
                  />
                  <span className="text-[10px] font-mono text-slate-300">{hex}</span>
                  {current.customColors.length > 2 && (
                    <button
                      type="button"
                      onClick={() => removeCustomColor(idx)}
                      className="text-slate-400 hover:text-rose-300 cursor-pointer"
                      title="Quitar color"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              ))}
              {current.customColors.length < 12 && (
                <button
                  type="button"
                  onClick={addCustomColor}
                  className="px-2 py-1 rounded border border-[#2d3957] bg-[#182035] hover:bg-[#222d4a] text-[10px] text-cyan-200 flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3 h-3" />
                  <span>Color</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Active Target Palette Preview + Restore Button */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#222c46]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[10px] text-slate-300 font-medium">
            Estado: <strong className="text-cyan-200">{resolved.sourceLabel}</strong>
          </span>
          <div className="flex flex-wrap items-center gap-1">
            {resolved.active && resolved.palette.length > 0 ? (
              <>
                {resolved.palette.slice(0, 14).map((hex) => (
                  <span
                    key={hex}
                    className="w-3.5 h-3.5 rounded-xs border border-white/20 shrink-0"
                    style={{ backgroundColor: hex }}
                    title={hex}
                  />
                ))}
                <span className="text-[10px] text-slate-400 font-mono tabular-nums ml-1">
                  {resolved.palette.length} colores
                </span>
              </>
            ) : (
              <span className="text-[10px] text-slate-400">Sin restricción cromática</span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleSaveVariationClick}
            className="px-2.5 py-1 rounded border border-[#2e3c61] bg-[#182035] hover:bg-[#222d4a] text-[10px] font-semibold text-cyan-200 flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            title="Guardar paleta actual como variación en el historial"
          >
            <Plus className="w-3 h-3" />
            <span>Guardar Variación</span>
          </button>
          <button
            type="button"
            onClick={handleRestoreOriginal}
            className="px-2.5 py-1 rounded border border-amber-500/45 bg-amber-500/15 hover:bg-amber-500/25 text-[10px] font-bold text-amber-100 flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            title="Restaurar inmediatamente la paleta original del efecto antes de los modificadores"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Restaurar Paleta Original</span>
          </button>
        </div>
      </div>

      {/* Historial de Paletas: Paleta Original -> Última Paleta -> Variaciones aplicadas */}
      <div className="pt-1.5 border-t border-[#1e263d] flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-bold text-slate-300">Historial de Paletas</span>
          <span className="text-[10px] text-slate-400 tabular-nums">
            Paleta Original · Última Paleta · Variaciones aplicadas ({history.length})
          </span>
        </div>
        {history.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {history.map((entry, idx) => {
              const isActive = current.activeHistoryId === entry.id;
              return (
                <React.Fragment key={entry.id}>
                  <button
                    type="button"
                    onClick={() => handleSelectHistory(entry)}
                    className={`px-2 py-1 rounded-md border text-[10px] flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                      isActive
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-100 font-semibold'
                        : 'bg-[#101421] border-[#26304a] text-slate-300 hover:bg-[#192136]'
                    }`}
                    title={`Aplicar ${entry.label} (${entry.colors.length} colores)`}
                  >
                    <span>{entry.label}</span>
                    <span className="flex items-center gap-0.5">
                      {entry.colors.slice(0, 4).map((hex) => (
                        <span
                          key={hex}
                          className="w-2.5 h-2.5 rounded-xs border border-white/15 shrink-0"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </span>
                  </button>
                  {idx < history.length - 1 && (
                    <ArrowRight className="w-3 h-3 text-slate-600 shrink-0" />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        ) : (
          <div className="text-[10px] text-slate-500">
            Paleta Original lista · Se registrarán automáticamente Última Paleta y Variaciones aplicadas al editar.
          </div>
        )}
      </div>
    </div>
  );
};

// =========================================================
// 1. MATERIALES FX PANEL (CONSTRUCTOR + 18 MATERIALES + ESTRUCTURA + ENERGÍA + AGREGADORES)
// =========================================================
interface FxMaterialStudioPanelProps {
  materials: FxMaterialProfile[];
  selectedMaterial: FxMaterialProfile;
  composer: FxMaterialComposerConfig;
  deformers: FxDeformerConfig;
  studioPalettes?: StudioPaletteContext;
  previewSourceGrid?: (string | null)[][] | null;
  onSelectMaterial: (id: FxMaterialPresetId) => void;
  onUpdateMaterial: (next: FxMaterialProfile) => void;
  onChangeComposer: (next: FxMaterialComposerConfig) => void;
  onChangeDeformers: (next: FxDeformerConfig) => void;
  onApplyPresetCombo: (composer: FxMaterialComposerConfig, material: FxMaterialProfile) => void;
  onRestoreOriginalPalette?: () => void;
  onSavePaletteVariation?: (colors: string[]) => void;
  onSelectPaletteHistoryEntry?: (entry: FxPaletteHistoryEntry) => void;
  onBakeMaterialToEditable: () => void;
  onSwitchTab: (tab: FxStudioWorkspaceTab) => void;
}

const CORE_11_MATERIAL_IDS = new Set<FxMaterialPresetId>([
  'stone',
  'metal',
  'crystal',
  'water',
  'ice',
  'lava',
  'plasma',
  'energy',
  'electricity',
  'smoke',
  'fog',
]);

export const FxMaterialStudioPanel: React.FC<FxMaterialStudioPanelProps> = ({
  materials,
  selectedMaterial,
  composer,
  deformers,
  studioPalettes,
  previewSourceGrid,
  onSelectMaterial,
  onUpdateMaterial,
  onChangeComposer,
  onChangeDeformers,
  onApplyPresetCombo,
  onRestoreOriginalPalette,
  onSavePaletteVariation,
  onSelectPaletteHistoryEntry,
  onBakeMaterialToEditable,
  onSwitchTab,
}) => {
  const [catFilter, setCatFilter] = useState<
    'Todos' | 'Principales (11)' | 'Sólido' | 'Elemental' | 'Energía' | 'Atmosférico' | 'Orgánico'
  >('Principales (11)');

  const filteredCatalog =
    catFilter === 'Todos'
      ? FX_MATERIAL_18_CATALOG
      : catFilter === 'Principales (11)'
      ? FX_MATERIAL_18_CATALOG.filter((c) => CORE_11_MATERIAL_IDS.has(c.id))
      : FX_MATERIAL_18_CATALOG.filter((c) => c.category === catFilter);

  const handleChooseMaterial = (id: FxMaterialPresetId) => {
    onSelectMaterial(id);
    const meta = FX_MATERIAL_18_CATALOG.find((c) => c.id === id);
    if (!meta) return;
    // Non-destructive: switching material keeps palettePolicy and Forma/morphology intact
    onChangeComposer({
      ...composer,
      enabled: true,
      materialId: id,
      baseShape: composer.constructorMode ? meta.recommendedShape : composer.baseShape,
      organicMode: meta.organicRecommended,
      structure: { ...meta.defaultStructure },
      energy: meta.energyKind
        ? {
            ...composer.energy,
            enabled: true,
            kind: meta.energyKind,
          }
        : { ...composer.energy, enabled: false },
    });
  };

  const updStruct = <K extends keyof FxMaterialComposerConfig['structure']>(
    k: K,
    v: FxMaterialComposerConfig['structure'][K]
  ) => {
    // Geometric structure modifiers (Número de placas, Irregularidad, Saliente, Profundidad, etc.)
    // ONLY adjust geometry — they must NEVER force base material recoloring!
    onChangeComposer({
      ...composer,
      enabled: true,
      structure: { ...composer.structure, [k]: v },
    });
  };

  const updSil = <K extends keyof FxMaterialComposerConfig['silhouette']>(k: K, v: number) => {
    onChangeComposer({
      ...composer,
      enabled: true,
      silhouette: { ...composer.silhouette, [k]: v },
    });
  };

  const activeSurfaceCount = composer.surfaces.filter((s) => s.enabled).length;
  const activeAggCount = composer.aggregators.filter((a) => a.enabled).length;

  return (
    <div className="flex flex-col gap-3.5">
      {/* TOP TOOLBAR: PIPELINE MODE & QUICK COMBOS */}
      <div className="p-3 rounded-xl border border-cyan-500/35 bg-[#121726] flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-cyan-300" />
            <div>
              <h3 className="text-xs font-bold text-slate-100">Sistema Parametrico Material FX (18 Materiales · 6 Capas)</h3>
              <p className="text-[10px] text-slate-400">
                Material Base · Superficie · Detalles Superficiales · Elementos Adicionales · Partículas · Iluminación
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onChangeComposer({ ...composer, enabled: !composer.enabled })}
              className={`px-2.5 py-1 rounded border text-[10px] font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                composer.enabled
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-100'
                  : 'bg-[#1a2135] border-[#2d3957] text-slate-400'
              }`}
            >
              Pipeline Material FX: {composer.enabled ? 'ACTIVO' : 'INACTIVO'}
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeComposer({
                  ...composer,
                  enabled: true,
                  constructorMode: !composer.constructorMode,
                })
              }
              className={`px-2.5 py-1 rounded border text-[10px] font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                composer.constructorMode
                  ? 'bg-amber-400/20 border-amber-400 text-amber-100'
                  : 'bg-[#1a2135] border-[#2d3957] text-slate-300'
              }`}
              title="Generar geometría directamente desde Material Base o aplicar material al FX activo de otra pestaña"
            >
              {composer.constructorMode ? 'Origen: Material Base' : 'Origen: FX Activo'}
            </button>
            <button
              type="button"
              onClick={onBakeMaterialToEditable}
              className="px-2.5 py-1 rounded bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-[10px] cursor-pointer whitespace-nowrap shrink-0"
              title="Fijar el resultado actual en fotogramas editables"
            >
              Hornear en Frames
            </button>
          </div>
        </div>

        {/* PIPELINE STEPPER */}
        <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-[#222c46]">
          {PIPELINE_STEPS.map((st, idx) => {
            const active = composer.activeStage === st.id;
            return (
              <React.Fragment key={st.id}>
                <button
                  type="button"
                  onClick={() => {
                    onChangeComposer({ ...composer, enabled: true, activeStage: st.id });
                    if (st.id === 'deformers') onSwitchTab('deformers');
                    else if (st.id === 'surfaces') onSwitchTab('surfaces');
                  }}
                  className={`px-2 py-1 rounded text-[10px] font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-cyan-500/25 border border-cyan-400 text-cyan-100'
                      : 'bg-[#181f32] border border-[#2a3553] text-slate-300 hover:text-white'
                  }`}
                >
                  {st.label}
                  {st.id === 'surfaces' && activeSurfaceCount > 0 ? ` (${activeSurfaceCount})` : ''}
                </button>
                {idx < PIPELINE_STEPS.length - 1 && <ArrowRight className="w-3 h-3 text-slate-600 shrink-0" />}
              </React.Fragment>
            );
          })}
        </div>

        {/* ONE-CLICK COMPOUND EFFECT EXAMPLES */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="text-[10px] text-slate-400 font-medium">Recetas compuestas:</span>
          {FX_MATERIAL_COMBO_PRESETS.map((combo) => (
            <button
              key={combo.id}
              type="button"
              onClick={() => {
                const { composer: nextC, material: nextM } = combo.build(composer);
                onApplyPresetCombo(nextC, nextM);
              }}
              title={combo.desc}
              className="px-2 py-0.5 rounded bg-[#182035] hover:bg-[#222d4a] border border-[#2e3c61] text-[10px] text-cyan-200 cursor-pointer whitespace-nowrap shrink-0"
            >
              {combo.name}
            </button>
          ))}
        </div>
      </div>

      {/* GLOBAL PALETTE CONSERVATION & PROJECT INHERITANCE */}
      <FxPalettePolicyControls
        policy={composer.palettePolicy}
        studioPalettes={studioPalettes}
        sourceGrid={composer.constructorMode ? null : previewSourceGrid}
        materialPalette={selectedMaterial.palette}
        onChangePolicy={(nextPolicy) =>
          onChangeComposer({ ...composer, palettePolicy: nextPolicy })
        }
        onRestoreOriginalPalette={onRestoreOriginalPalette}
        onSaveVariation={onSavePaletteVariation}
        onSelectHistoryEntry={onSelectPaletteHistoryEntry}
      />

      {/* SECTION 1: 18 MATERIAL TYPES + PALETTE */}
      <div className="p-3 rounded-xl border border-[#26304a] bg-[#151a2a] flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-100">Material Base (18 Materiales Editables)</span>
          <div className="flex flex-wrap items-center gap-1">
            {(['Todos', 'Principales (11)', 'Sólido', 'Elemental', 'Energía', 'Atmosférico', 'Orgánico'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCatFilter(cat)}
                className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                  catFilter === cat
                    ? 'bg-cyan-500/20 border border-cyan-400 text-cyan-100'
                    : 'bg-[#101421] border border-[#28324d] text-slate-400'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5">
          {filteredCatalog.map((entry) => {
            const matProfile = materials.find((m) => m.id === entry.id) || selectedMaterial;
            const isSelected = composer.materialId === entry.id || selectedMaterial.id === entry.id;
            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => handleChooseMaterial(entry.id)}
                className={`p-2 rounded-lg border text-left cursor-pointer transition-colors ${
                  isSelected
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-100'
                    : 'bg-[#101421] border-[#26304a] text-slate-300 hover:bg-[#192136]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-bold text-[11px] truncate">{entry.label}</span>
                  <span className="text-[9px] text-slate-400 shrink-0">{entry.category}</span>
                </div>
                <div className="flex items-center gap-1 mt-1.5">
                  {matProfile.palette.map((c, idx) => (
                    <span
                      key={idx}
                      className="h-2.5 flex-1 rounded-xs border border-white/10"
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </button>
            );
          })}
        </div>

        {/* Palette colors + outline + blend */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#232d47]">
          {(['Luz', 'Medio', 'Sombra', 'Profundo'] as const).map((lbl, idx) => (
            <label key={lbl} className="flex items-center gap-1 text-[11px]">
              <input
                type="color"
                value={selectedMaterial.palette[idx]}
                onChange={(e) => {
                  const pal: [string, string, string, string] = [...selectedMaterial.palette];
                  pal[idx] = e.target.value;
                  onUpdateMaterial({ ...selectedMaterial, palette: pal });
                }}
                className="w-5 h-5 cursor-pointer bg-transparent"
              />
              <span className="text-slate-300">{lbl}</span>
            </label>
          ))}

          <label className="flex items-center gap-1.5 cursor-pointer text-[11px] ml-2">
            <input
              type="checkbox"
              checked={selectedMaterial.useOutline}
              onChange={(e) => onUpdateMaterial({ ...selectedMaterial, useOutline: e.target.checked })}
              className="accent-cyan-400"
            />
            <span>Contorno 1px</span>
          </label>
          {selectedMaterial.useOutline && (
            <input
              type="color"
              value={selectedMaterial.outlineColor}
              onChange={(e) => onUpdateMaterial({ ...selectedMaterial, outlineColor: e.target.value })}
              className="w-5 h-5 cursor-pointer bg-transparent"
            />
          )}

          <select
            value={selectedMaterial.blendMode}
            onChange={(e) => onUpdateMaterial({ ...selectedMaterial, blendMode: e.target.value as LayerBlendMode })}
            className="h-7 px-2 rounded bg-[#101421] border border-[#2a3450] text-[11px] ml-auto"
          >
            {BLEND_OPTIONS.map((b) => (
              <option key={b.value} value={b.value}>
                {b.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* SECTION 2: SUPERFICIE & ESTRUCTURA (EXTENDED FROM ROCK GENERATOR) */}
      <div className="p-3 rounded-xl border border-[#26304a] bg-[#151a2a] flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-100">
            Superficie · {FX_MATERIAL_18_CATALOG.find((c) => c.id === composer.materialId)?.label || selectedMaterial.name}
          </span>
          <span className="text-[10px] text-slate-400 font-mono tabular-nums">
            {composer.structure.plateCount} placas/celdas
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <StudioSlider
            variant="compact"
            label="Número de placas"
            value={composer.structure.plateCount}
            min={2}
            max={28}
            step={1}
            onChange={(v) => updStruct('plateCount', v)}
          />
          <StudioSlider
            variant="compact"
            label="Saliente de los bloques"
            value={composer.structure.protrusion}
            min={0}
            max={100}
            step={1}
            unit="%"
            onChange={(v) => updStruct('protrusion', v)}
          />
          <StudioSlider
            variant="compact"
            label="Contraste de juntas"
            value={composer.structure.seamContrast}
            min={0}
            max={100}
            step={1}
            unit="%"
            onChange={(v) => updStruct('seamContrast', v)}
          />
          <StudioSlider
            variant="compact"
            label="Anchura de juntas"
            value={composer.structure.seamWidth}
            min={0}
            max={30}
            step={1}
            unit="px"
            onChange={(v) => updStruct('seamWidth', v)}
          />
          <StudioSlider
            variant="compact"
            label="Irregularidad"
            value={composer.structure.irregularity}
            min={0}
            max={100}
            step={1}
            unit="%"
            onChange={(v) => updStruct('irregularity', v)}
          />
          <StudioSlider
            variant="compact"
            label="Profundidad de separación"
            value={composer.structure.separationDepth}
            min={0}
            max={100}
            step={1}
            unit="%"
            onChange={(v) => updStruct('separationDepth', v)}
          />
          <StudioSlider
            variant="compact"
            label="Dithering Bayer"
            value={selectedMaterial.ditherStrength}
            min={0}
            max={100}
            step={1}
            unit="%"
            onChange={(v) => onUpdateMaterial({ ...selectedMaterial, ditherStrength: v })}
          />
          <StudioSlider
            variant="compact"
            label="Rugosidad"
            value={selectedMaterial.roughness}
            min={0}
            max={100}
            step={1}
            unit="%"
            onChange={(v) => onUpdateMaterial({ ...selectedMaterial, roughness: v })}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          <label className="flex flex-col gap-1">
            <span className="text-[10px] text-slate-400">Estructura de superficie</span>
            <select
              value={composer.structure.structureMode}
              onChange={(e) => updStruct('structureMode', e.target.value as FxMaterialStructureMode)}
              className="h-7 px-2 rounded bg-[#101421] border border-[#2a3450] text-[11px] text-slate-100"
            >
              {FX_MATERIAL_STRUCTURE_MODES.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[10px] text-slate-400">Perfil de irregularidad</span>
            <select
              value={composer.structure.irregularityProfile}
              onChange={(e) => updStruct('irregularityProfile', e.target.value as FxIrregularityProfile)}
              className="h-7 px-2 rounded bg-[#101421] border border-[#2a3450] text-[11px] text-slate-100"
            >
              {FX_IRREGULARITY_PROFILES.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* SECTION 3: SILUETA, ROTACIÓN 3D, MODO ORGÁNICO Y DIRECCIÓN */}
      <div className="p-3 rounded-xl border border-[#26304a] bg-[#151a2a] flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-100">Control de Silueta, Rotación 3D y Dirección</span>
          <div className="flex flex-wrap items-center gap-1.5">
            {composer.constructorMode && (
              <select
                value={composer.baseShape}
                onChange={(e) =>
                  onChangeComposer({ ...composer, enabled: true, baseShape: e.target.value as FxMaterialBaseShape })
                }
                className="h-7 px-2 rounded bg-[#101421] border border-[#2a3450] text-[11px] text-amber-200"
                title="Forma base generada desde el material"
              >
                {FX_BASE_SHAPES.map((s) => (
                  <option key={s.id} value={s.id}>
                    Forma: {s.label}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => onChangeComposer({ ...composer, enabled: true, organicMode: !composer.organicMode })}
              className={`px-2.5 py-1 rounded border text-[10px] font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                composer.organicMode
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-100'
                  : 'bg-[#101421] border-[#2a3450] text-slate-300'
              }`}
            >
              Modo Orgánico: {composer.organicMode ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>

        {/* Silhouette */}
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
          <StudioSlider variant="compact" label="Anchura Sup." value={composer.silhouette.topWidth} min={20} max={220} unit="%" onChange={(v) => updSil('topWidth', v)} />
          <StudioSlider variant="compact" label="Anchura Central" value={composer.silhouette.midWidth} min={20} max={220} unit="%" onChange={(v) => updSil('midWidth', v)} />
          <StudioSlider variant="compact" label="Anchura Inf." value={composer.silhouette.bottomWidth} min={20} max={220} unit="%" onChange={(v) => updSil('bottomWidth', v)} />
          <StudioSlider variant="compact" label="Altura" value={composer.silhouette.height} min={30} max={200} unit="%" onChange={(v) => updSil('height', v)} />
          <StudioSlider variant="compact" label="Espesor" value={composer.silhouette.thickness} min={30} max={200} unit="%" onChange={(v) => updSil('thickness', v)} />
        </div>

        {/* Densidad & Profundidad globales del Material FX */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-2 border-t border-[#222c46]">
          <div className="p-2 rounded-lg bg-[#101421] border border-[#242e47] flex flex-col gap-2">
            <span className="text-[11px] font-bold text-cyan-200">Densidad Global</span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <StudioSlider
                variant="compact"
                label="Cantidad"
                value={composer.densityControls?.amount ?? 100}
                min={20}
                max={150}
                unit="%"
                onChange={(v) =>
                  onChangeComposer({
                    ...composer,
                    enabled: true,
                    densityControls: {
                      amount: v,
                      coverage: composer.densityControls?.coverage ?? 100,
                      distributionSpread: composer.densityControls?.distributionSpread ?? 100,
                    },
                  })
                }
              />
              <StudioSlider
                variant="compact"
                label="Cobertura"
                value={composer.densityControls?.coverage ?? 100}
                min={20}
                max={150}
                unit="%"
                onChange={(v) =>
                  onChangeComposer({
                    ...composer,
                    enabled: true,
                    densityControls: {
                      amount: composer.densityControls?.amount ?? 100,
                      coverage: v,
                      distributionSpread: composer.densityControls?.distributionSpread ?? 100,
                    },
                  })
                }
              />
              <StudioSlider
                variant="compact"
                label="Distribución"
                value={composer.densityControls?.distributionSpread ?? 100}
                min={25}
                max={150}
                unit="%"
                onChange={(v) =>
                  onChangeComposer({
                    ...composer,
                    enabled: true,
                    densityControls: {
                      amount: composer.densityControls?.amount ?? 100,
                      coverage: composer.densityControls?.coverage ?? 100,
                      distributionSpread: v,
                    },
                  })
                }
              />
            </div>
          </div>

          <div className="p-2 rounded-lg bg-[#101421] border border-[#242e47] flex flex-col gap-2">
            <span className="text-[11px] font-bold text-amber-200">Profundidad Global</span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <StudioSlider
                variant="compact"
                label="Relieve"
                value={composer.depthControls?.relief ?? 100}
                min={20}
                max={150}
                unit="%"
                onChange={(v) =>
                  onChangeComposer({
                    ...composer,
                    enabled: true,
                    depthControls: {
                      relief: v,
                      visualVolume: composer.depthControls?.visualVolume ?? 100,
                      thickness: composer.depthControls?.thickness ?? 100,
                    },
                  })
                }
              />
              <StudioSlider
                variant="compact"
                label="Volumen visual"
                value={composer.depthControls?.visualVolume ?? 100}
                min={20}
                max={150}
                unit="%"
                onChange={(v) =>
                  onChangeComposer({
                    ...composer,
                    enabled: true,
                    depthControls: {
                      relief: composer.depthControls?.relief ?? 100,
                      visualVolume: v,
                      thickness: composer.depthControls?.thickness ?? 100,
                    },
                  })
                }
              />
              <StudioSlider
                variant="compact"
                label="Espesor"
                value={composer.depthControls?.thickness ?? 100}
                min={30}
                max={200}
                unit="%"
                onChange={(v) =>
                  onChangeComposer({
                    ...composer,
                    enabled: true,
                    depthControls: {
                      relief: composer.depthControls?.relief ?? 100,
                      visualVolume: composer.depthControls?.visualVolume ?? 100,
                      thickness: v,
                    },
                  })
                }
              />
            </div>
          </div>
        </div>

        {/* Rotación independiente: Material, Superficie, Detalles y Capas + 3D */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-1 border-t border-[#222c46]">
          <StudioSlider
            variant="compact"
            label="Rotar Material"
            value={composer.rotations?.materialDeg ?? 0}
            min={-180}
            max={180}
            unit="°"
            onChange={(v) =>
              onChangeComposer({
                ...composer,
                enabled: true,
                rotations: {
                  materialDeg: v,
                  surfaceDeg: composer.rotations?.surfaceDeg ?? 0,
                  detailsDeg: composer.rotations?.detailsDeg ?? 0,
                  layersDeg: composer.rotations?.layersDeg ?? 0,
                },
              })
            }
          />
          <StudioSlider
            variant="compact"
            label="Rotar Superficie"
            value={composer.rotations?.surfaceDeg ?? 0}
            min={-180}
            max={180}
            unit="°"
            onChange={(v) =>
              onChangeComposer({
                ...composer,
                enabled: true,
                rotations: {
                  materialDeg: composer.rotations?.materialDeg ?? 0,
                  surfaceDeg: v,
                  detailsDeg: composer.rotations?.detailsDeg ?? 0,
                  layersDeg: composer.rotations?.layersDeg ?? 0,
                },
              })
            }
          />
          <StudioSlider
            variant="compact"
            label="Rotar Detalles"
            value={composer.rotations?.detailsDeg ?? 0}
            min={-180}
            max={180}
            unit="°"
            onChange={(v) =>
              onChangeComposer({
                ...composer,
                enabled: true,
                rotations: {
                  materialDeg: composer.rotations?.materialDeg ?? 0,
                  surfaceDeg: composer.rotations?.surfaceDeg ?? 0,
                  detailsDeg: v,
                  layersDeg: composer.rotations?.layersDeg ?? 0,
                },
              })
            }
          />
          <StudioSlider
            variant="compact"
            label="Rotar Capas"
            value={composer.rotations?.layersDeg ?? 0}
            min={-180}
            max={180}
            unit="°"
            onChange={(v) =>
              onChangeComposer({
                ...composer,
                enabled: true,
                rotations: {
                  materialDeg: composer.rotations?.materialDeg ?? 0,
                  surfaceDeg: composer.rotations?.surfaceDeg ?? 0,
                  detailsDeg: composer.rotations?.detailsDeg ?? 0,
                  layersDeg: v,
                },
              })
            }
          />
        </div>

        {/* 3D Rotation + Direction */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 border-t border-[#222c46]">
          <StudioSlider
            variant="compact"
            label="Rotación X"
            value={deformers.rotX || composer.rotX}
            min={-180}
            max={180}
            unit="°"
            onChange={(v) => {
              onChangeComposer({ ...composer, enabled: true, rotX: v });
              onChangeDeformers({ ...deformers, enabled: true, rotX: v });
            }}
          />
          <StudioSlider
            variant="compact"
            label="Rotación Y"
            value={deformers.rotY || composer.rotY}
            min={-180}
            max={180}
            unit="°"
            onChange={(v) => {
              onChangeComposer({ ...composer, enabled: true, rotY: v });
              onChangeDeformers({ ...deformers, enabled: true, rotY: v });
            }}
          />
          <StudioSlider
            variant="compact"
            label="Rotación Z"
            value={deformers.rotZ || composer.rotZ}
            min={-180}
            max={180}
            unit="°"
            onChange={(v) => {
              onChangeComposer({ ...composer, enabled: true, rotZ: v });
              onChangeDeformers({ ...deformers, enabled: true, rotZ: v });
            }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-1">
            <span className="text-[10px] text-slate-400 mr-1">Dirección:</span>
            {FX_DIRECTION_MODES.map((dm) => (
              <button
                key={dm.id}
                type="button"
                onClick={() =>
                  onChangeComposer({
                    ...composer,
                    enabled: true,
                    directionMode: dm.id as FxMaterialDirectionMode,
                  })
                }
                className={`px-2 py-0.5 rounded border text-[10px] font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                  composer.directionMode === dm.id
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-100'
                    : 'bg-[#101421] border-[#2a3450] text-slate-400'
                }`}
              >
                {dm.label}
              </button>
            ))}
          </div>
          {composer.directionMode === 'free' && (
            <div className="w-44">
              <StudioSlider
                variant="compact"
                label="Ángulo Libre"
                value={composer.freeAngleDeg}
                min={0}
                max={360}
                unit="°"
                onChange={(v) => onChangeComposer({ ...composer, enabled: true, freeAngleDeg: v })}
              />
            </div>
          )}
        </div>
      </div>

      {/* SECTION 4: EFECTOS DE ENERGÍA (KI, CHAKRA, PLASMA, MANA, AURA, ELECTRICIDAD) */}
      <div className="p-3 rounded-xl border border-[#26304a] bg-[#151a2a] flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Zap className="w-3.5 h-3.5 text-amber-300" />
            <span className="text-xs font-bold text-slate-100">Efectos de Energía (Ki, Chakra, Plasma, Mana, Aura, Rayos)</span>
          </div>
          <button
            type="button"
            onClick={() =>
              onChangeComposer({
                ...composer,
                enabled: true,
                energy: { ...composer.energy, enabled: !composer.energy.enabled },
              })
            }
            className={`px-2.5 py-0.5 rounded border text-[10px] font-bold cursor-pointer whitespace-nowrap shrink-0 ${
              composer.energy.enabled
                ? 'bg-amber-500/20 border-amber-400 text-amber-100'
                : 'bg-[#101421] border-[#2a3450] text-slate-400'
            }`}
          >
            Energía: {composer.energy.enabled ? 'ON' : 'OFF'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {FX_ENERGY_PRESETS.map((ep) => (
            <button
              key={ep.id}
              type="button"
              onClick={() =>
                onChangeComposer({
                  ...composer,
                  enabled: true,
                  materialId: ep.materialId,
                  organicMode: ep.id !== 'electricity',
                  energy: { enabled: true, kind: ep.id, ...ep.defaults },
                })
              }
              className={`px-2.5 py-1 rounded border text-[10px] font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                composer.energy.enabled && composer.energy.kind === ep.id
                  ? 'bg-amber-400/20 border-amber-400 text-amber-100'
                  : 'bg-[#101421] border-[#2a3450] text-slate-300 hover:bg-[#192136]'
              }`}
            >
              {ep.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <StudioSlider
            variant="compact"
            label="Intensidad"
            value={composer.energy.intensity}
            min={0}
            max={150}
            unit="%"
            onChange={(v) => onChangeComposer({ ...composer, enabled: true, energy: { ...composer.energy, enabled: true, intensity: v } })}
          />
          <StudioSlider
            variant="compact"
            label="Vibración"
            value={composer.energy.vibration}
            min={0}
            max={100}
            unit="%"
            onChange={(v) => onChangeComposer({ ...composer, enabled: true, energy: { ...composer.energy, enabled: true, vibration: v } })}
          />
          <StudioSlider
            variant="compact"
            label="Turbulencia"
            value={composer.energy.turbulence}
            min={0}
            max={100}
            unit="%"
            onChange={(v) => onChangeComposer({ ...composer, enabled: true, energy: { ...composer.energy, enabled: true, turbulence: v } })}
          />
          <StudioSlider
            variant="compact"
            label="Velocidad"
            value={composer.energy.speed}
            min={10}
            max={250}
            unit="%"
            onChange={(v) => onChangeComposer({ ...composer, enabled: true, energy: { ...composer.energy, enabled: true, speed: v } })}
          />
          <StudioSlider
            variant="compact"
            label="Expansión"
            value={composer.energy.expansion}
            min={0}
            max={100}
            unit="%"
            onChange={(v) => onChangeComposer({ ...composer, enabled: true, energy: { ...composer.energy, enabled: true, expansion: v } })}
          />
          <StudioSlider
            variant="compact"
            label="Contracción"
            value={composer.energy.contraction}
            min={0}
            max={100}
            unit="%"
            onChange={(v) => onChangeComposer({ ...composer, enabled: true, energy: { ...composer.energy, enabled: true, contraction: v } })}
          />
        </div>
      </div>

      {/* SECTION 5: ELEMENTOS ADICIONALES (AGREGADORES), PARTÍCULAS E ILUMINACIÓN */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {/* Surface Aggregators */}
        <div className="p-3 rounded-xl border border-[#26304a] bg-[#151a2a] flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-100">
              Agregadores de Superficie ({activeAggCount} activos)
            </span>
            <button
              type="button"
              onClick={() => onSwitchTab('surfaces')}
              className="text-[10px] text-cyan-300 hover:underline cursor-pointer"
            >
              Ir a Superficies ({activeSurfaceCount})
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {composer.aggregators.map((agg) => (
              <div key={agg.id} className="flex items-center gap-1 bg-[#101421] border border-[#26304a] rounded px-2 py-1">
                <button
                  type="button"
                  onClick={() =>
                    onChangeComposer({
                      ...composer,
                      enabled: true,
                      aggregators: composer.aggregators.map((a) =>
                        a.id === agg.id ? { ...a, enabled: !a.enabled } : a
                      ),
                    })
                  }
                  className={`flex items-center gap-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                    agg.enabled ? 'text-cyan-200' : 'text-slate-400'
                  }`}
                >
                  {agg.enabled ? <CheckSquare className="w-3.5 h-3.5 text-cyan-400" /> : <Square className="w-3.5 h-3.5" />}
                  <span>{agg.label}</span>
                </button>
                {agg.enabled && (
                  <input
                    type="color"
                    value={agg.color}
                    onChange={(e) =>
                      onChangeComposer({
                        ...composer,
                        aggregators: composer.aggregators.map((a) =>
                          a.id === agg.id ? { ...a, color: e.target.value } : a
                        ),
                      })
                    }
                    className="w-4 h-4 cursor-pointer bg-transparent"
                  />
                )}
              </div>
            ))}
          </div>

          {/* Integrated Particles */}
          <div className="pt-2 border-t border-[#222c46] flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-200">Partículas del Material</span>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={composer.particles.color}
                  onChange={(e) =>
                    onChangeComposer({
                      ...composer,
                      enabled: true,
                      particles: { ...composer.particles, enabled: true, color: e.target.value },
                    })
                  }
                  className="w-4 h-4 cursor-pointer bg-transparent"
                />
                <button
                  type="button"
                  onClick={() =>
                    onChangeComposer({
                      ...composer,
                      enabled: true,
                      particles: { ...composer.particles, enabled: !composer.particles.enabled },
                    })
                  }
                  className={`px-2 py-0.5 rounded border text-[10px] font-bold cursor-pointer ${
                    composer.particles.enabled
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-100'
                      : 'bg-[#101421] border-[#2a3450] text-slate-400'
                  }`}
                >
                  {composer.particles.enabled ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <StudioSlider
                variant="compact"
                label="Cantidad"
                value={composer.particles.count}
                min={0}
                max={80}
                onChange={(v) =>
                  onChangeComposer({
                    ...composer,
                    enabled: true,
                    particles: { ...composer.particles, enabled: v > 0, count: v },
                  })
                }
              />
              <StudioSlider
                variant="compact"
                label="Velocidad"
                value={composer.particles.speed}
                min={10}
                max={200}
                unit="%"
                onChange={(v) =>
                  onChangeComposer({
                    ...composer,
                    enabled: true,
                    particles: { ...composer.particles, speed: v },
                  })
                }
              />
            </div>
          </div>
        </div>

        {/* Lighting */}
        <div className="p-3 rounded-xl border border-[#26304a] bg-[#151a2a] flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Sun className="w-3.5 h-3.5 text-amber-300" />
              <span className="text-xs font-bold text-slate-100">Iluminación y Atmósfera</span>
            </div>
            <button
              type="button"
              onClick={() =>
                onChangeComposer({
                  ...createDefaultMaterialComposer(),
                  constructorMode: composer.constructorMode,
                  palettePolicy: composer.palettePolicy,
                })
              }
              className="px-2 py-0.5 rounded border border-[#2d3957] bg-[#101421] text-[10px] text-slate-300 flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset Material</span>
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <StudioSlider
              variant="compact"
              label="Ángulo Luz"
              value={composer.lighting.keyLightDeg}
              min={0}
              max={360}
              unit="°"
              onChange={(v) =>
                onChangeComposer({ ...composer, enabled: true, lighting: { ...composer.lighting, keyLightDeg: v } })
              }
            />
            <StudioSlider
              variant="compact"
              label="Luz de Borde (Rim)"
              value={composer.lighting.rimLight}
              min={0}
              max={100}
              unit="%"
              onChange={(v) =>
                onChangeComposer({ ...composer, enabled: true, lighting: { ...composer.lighting, rimLight: v } })
              }
            />
            <StudioSlider
              variant="compact"
              label="Brillo / Glow"
              value={composer.lighting.glowIntensity}
              min={0}
              max={100}
              unit="%"
              onChange={(v) =>
                onChangeComposer({ ...composer, enabled: true, lighting: { ...composer.lighting, glowIntensity: v } })
              }
            />
            <StudioSlider
              variant="compact"
              label="Contraste"
              value={composer.lighting.contrast}
              min={50}
              max={180}
              unit="%"
              onChange={(v) =>
                onChangeComposer({ ...composer, enabled: true, lighting: { ...composer.lighting, contrast: v } })
              }
            />
            <StudioSlider
              variant="compact"
              label="Líneas de Viento"
              value={composer.lighting.windLines}
              min={0}
              max={100}
              unit="%"
              onChange={(v) =>
                onChangeComposer({ ...composer, enabled: true, lighting: { ...composer.lighting, windLines: v } })
              }
            />
            <StudioSlider
              variant="compact"
              label="Distorsión Ambiental"
              value={composer.lighting.ambientDistortion}
              min={0}
              max={100}
              unit="%"
              onChange={(v) =>
                onChangeComposer({ ...composer, enabled: true, lighting: { ...composer.lighting, ambientDistortion: v } })
              }
            />
          </div>
        </div>
      </div>
    </div>
  );
};

// =========================================================
// 2. SUPERFICIES PANEL (NEW WORKSPACE TAB)
// =========================================================
interface FxSurfacesPanelProps {
  composer: FxMaterialComposerConfig;
  selectedMaterial?: FxMaterialProfile;
  studioPalettes?: StudioPaletteContext;
  previewSourceGrid?: (string | null)[][] | null;
  onChangeComposer: (next: FxMaterialComposerConfig) => void;
  onRestoreOriginalPalette?: () => void;
  onSavePaletteVariation?: (colors: string[]) => void;
  onSelectPaletteHistoryEntry?: (entry: FxPaletteHistoryEntry) => void;
  onBackToMaterials: () => void;
}

export const FxSurfacesPanel: React.FC<FxSurfacesPanelProps> = ({
  composer,
  selectedMaterial,
  studioPalettes,
  previewSourceGrid,
  onChangeComposer,
  onRestoreOriginalPalette,
  onSavePaletteVariation,
  onSelectPaletteHistoryEntry,
  onBackToMaterials,
}) => {
  const [selectedSurfaceId, setSelectedSurfaceId] = useState<FxSurfaceOverlayId>('moss');

  const mainSurfaces = composer.surfaces.filter((s) => !s.isExtra);
  const extraSurfaces = composer.surfaces.filter((s) => s.isExtra);
  const selectedLayer = composer.surfaces.find((s) => s.id === selectedSurfaceId) || composer.surfaces[0];

  const toggleSurface = (id: FxSurfaceOverlayId) => {
    const target = composer.surfaces.find((s) => s.id === id);
    const nextEnabled = !(target?.enabled);
    setSelectedSurfaceId(id);
    onChangeComposer({
      ...composer,
      enabled: true,
      surfaces: composer.surfaces.map((s) => (s.id === id ? { ...s, enabled: nextEnabled } : s)),
    });
  };

  const updateLayer = <K extends keyof FxSurfaceLayerConfig>(k: K, v: FxSurfaceLayerConfig[K]) => {
    onChangeComposer({
      ...composer,
      enabled: true,
      surfaces: composer.surfaces.map((s) => (s.id === selectedLayer.id ? { ...s, [k]: v, enabled: true } : s)),
    });
  };

  const activeList = composer.surfaces.filter((s) => s.enabled);

  return (
    <div className="flex flex-col gap-3.5">
      {/* Header */}
      <div className="p-3 rounded-xl border border-emerald-500/35 bg-[#121726] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Mountain className="w-4 h-4 text-emerald-300" />
          <div>
            <h3 className="text-xs font-bold text-slate-100">Capas de Superficie Superpuestas</h3>
            <p className="text-[10px] text-slate-400">
              Combina superficies sobre cualquier material o efecto (Ej: Pilar de roca + Musgo + Cristales + Electricidad).
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              onChangeComposer({
                ...composer,
                surfaces: composer.surfaces.map((s) => ({ ...s, enabled: false })),
              })
            }
            className="px-2.5 py-1 rounded border border-[#2d3957] bg-[#181f32] hover:bg-[#222c46] text-[10px] text-slate-300 cursor-pointer whitespace-nowrap shrink-0"
          >
            Limpiar Superficies
          </button>
          <button
            type="button"
            onClick={onBackToMaterials}
            className="px-2.5 py-1 rounded bg-cyan-500/20 border border-cyan-400 text-[10px] font-semibold text-cyan-100 cursor-pointer whitespace-nowrap shrink-0"
          >
            Materiales FX
          </button>
        </div>
      </div>

      {/* Palette Policy in Superficies */}
      <FxPalettePolicyControls
        policy={composer.palettePolicy}
        studioPalettes={studioPalettes}
        sourceGrid={composer.constructorMode ? null : previewSourceGrid}
        materialPalette={selectedMaterial?.palette}
        onChangePolicy={(nextPolicy) =>
          onChangeComposer({ ...composer, palettePolicy: nextPolicy })
        }
        onRestoreOriginalPalette={onRestoreOriginalPalette}
        onSaveVariation={onSavePaletteVariation}
        onSelectHistoryEntry={onSelectPaletteHistoryEntry}
      />

      {/* Main 10 Surface Checkboxes */}
      <div className="p-3 rounded-xl border border-[#26304a] bg-[#151a2a] flex flex-col gap-2.5">
        <span className="text-[11px] font-bold text-slate-200">Superficies Principales</span>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {mainSurfaces.map((surf) => {
            const isSelected = selectedLayer.id === surf.id;
            return (
              <div
                key={surf.id}
                onClick={() => setSelectedSurfaceId(surf.id)}
                className={`p-2 rounded-lg border flex items-center justify-between gap-1.5 cursor-pointer transition-colors ${
                  isSelected
                    ? 'bg-emerald-500/15 border-emerald-400 text-emerald-100'
                    : surf.enabled
                    ? 'bg-[#1a243b] border-cyan-500/45 text-slate-100'
                    : 'bg-[#101421] border-[#26304a] text-slate-400 hover:bg-[#181f32]'
                }`}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleSurface(surf.id);
                  }}
                  className="flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer truncate"
                >
                  {surf.enabled ? (
                    <CheckSquare className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  ) : (
                    <Square className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  )}
                  <span className="truncate">{surf.label}</span>
                </button>
                <span
                  className="w-3 h-3 rounded-xs border border-white/15 shrink-0"
                  style={{ backgroundColor: surf.colorPrimary }}
                />
              </div>
            );
          })}
        </div>

        {/* Extra Detail Surfaces */}
        <div className="pt-2 border-t border-[#222c46] flex flex-col gap-2">
          <span className="text-[11px] font-bold text-slate-300">Superficies Extras y Detalles Superficiales</span>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {extraSurfaces.map((surf) => {
              const isSelected = selectedLayer.id === surf.id;
              return (
                <div
                  key={surf.id}
                  onClick={() => setSelectedSurfaceId(surf.id)}
                  className={`p-2 rounded-lg border flex items-center justify-between gap-1.5 cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-emerald-500/15 border-emerald-400 text-emerald-100'
                      : surf.enabled
                      ? 'bg-[#1a243b] border-cyan-500/45 text-slate-100'
                      : 'bg-[#101421] border-[#26304a] text-slate-400 hover:bg-[#181f32]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleSurface(surf.id);
                    }}
                    className="flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer truncate"
                  >
                    {surf.enabled ? (
                      <CheckSquare className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    ) : (
                      <Square className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    )}
                    <span className="truncate">{surf.label}</span>
                  </button>
                  <span
                    className="w-3 h-3 rounded-xs border border-white/15 shrink-0"
                    style={{ backgroundColor: surf.colorPrimary }}
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Selected Surface Inspector: Densidad, Escala, Intensidad, Distribución, Profundidad */}
      {selectedLayer && (
        <div className="p-3.5 rounded-xl border border-[#2a3654] bg-[#141928] flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5 text-emerald-300" />
              <span className="font-bold text-xs text-slate-100">
                Propiedades de Superficie: {selectedLayer.label}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-1 text-[11px]">
                <input
                  type="color"
                  value={selectedLayer.colorPrimary}
                  onChange={(e) => updateLayer('colorPrimary', e.target.value)}
                  className="w-5 h-5 cursor-pointer bg-transparent"
                />
                <span className="text-slate-300">Luz</span>
              </label>
              <label className="flex items-center gap-1 text-[11px]">
                <input
                  type="color"
                  value={selectedLayer.colorSecondary}
                  onChange={(e) => updateLayer('colorSecondary', e.target.value)}
                  className="w-5 h-5 cursor-pointer bg-transparent"
                />
                <span className="text-slate-300">Base</span>
              </label>
              <button
                type="button"
                onClick={() => toggleSurface(selectedLayer.id)}
                className={`px-2.5 py-1 rounded border text-[10px] font-bold cursor-pointer ${
                  selectedLayer.enabled
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-100'
                    : 'bg-[#101421] border-[#2a3450] text-slate-400'
                }`}
              >
                {selectedLayer.enabled ? 'Capa Activa' : 'Activar Capa'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <StudioSlider
              variant="compact"
              label="Densidad"
              value={selectedLayer.density}
              min={0}
              max={100}
              unit="%"
              onChange={(v) => updateLayer('density', v)}
            />
            <StudioSlider
              variant="compact"
              label="Escala"
              value={selectedLayer.scale}
              min={25}
              max={200}
              unit="%"
              onChange={(v) => updateLayer('scale', v)}
            />
            <StudioSlider
              variant="compact"
              label="Intensidad"
              value={selectedLayer.intensity}
              min={0}
              max={100}
              unit="%"
              onChange={(v) => updateLayer('intensity', v)}
            />
            <StudioSlider
              variant="compact"
              label="Profundidad"
              value={selectedLayer.depth}
              min={0}
              max={100}
              unit="%"
              onChange={(v) => updateLayer('depth', v)}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#222c46]">
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-[10px] text-slate-400 mr-1">Distribución:</span>
              {SURFACE_DISTRIBUTION_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateLayer('distribution', opt.id as FxSurfaceDistribution)}
                  className={`px-2 py-0.5 rounded border text-[10px] font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                    selectedLayer.distribution === opt.id
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-100'
                      : 'bg-[#101421] border-[#2a3450] text-slate-400'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <div className="text-[10px] text-slate-400">
              Activas: {activeList.length > 0 ? activeList.map((a) => a.label).join(' · ') : 'Ninguna'}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
