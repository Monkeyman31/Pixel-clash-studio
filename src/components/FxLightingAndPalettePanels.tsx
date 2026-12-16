import React, { useMemo, useState } from 'react';
import { BookmarkPlus, Palette, Plus, RotateCcw, Sun, Trash2, Wind } from 'lucide-react';
import {
  FxCustomPaletteEntry,
  FxMaterialComposerConfig,
  FxMaterialProfile,
  FxPaletteHistoryEntry,
  FxPalettePolicyConfig,
  FxPresetPaletteId,
  PixelFxRecipeOptions,
} from '../types';
import {
  createDefaultPalettePolicy,
  deletePersonalFxPalette,
  FX_PRESET_PALETTES,
  loadPersonalFxPalettes,
  savePersonalFxPalette,
  StudioPaletteContext,
} from '../utils/fxPaletteEngine';
import { FxPalettePolicyControls } from './FxMaterialPanels';
import { StudioSlider } from './StudioSlider';

interface FxLightingPanelProps {
  composer: FxMaterialComposerConfig;
  isPixelFxActive: boolean;
  pixelFxConfig: PixelFxRecipeOptions;
  onChangeComposer: (next: FxMaterialComposerConfig) => void;
  onChangePixelFxLight: (lightStrength: number) => void;
}

export const FxLightingPanel: React.FC<FxLightingPanelProps> = ({
  composer,
  isPixelFxActive,
  pixelFxConfig,
  onChangeComposer,
  onChangePixelFxLight,
}) => {
  const l = composer.lighting;

  const applyLightPatch = (patch: Partial<FxMaterialComposerConfig['lighting']>) => {
    onChangeComposer({
      ...composer,
      enabled: true,
      restyleBaseMaterial: composer.constructorMode ? composer.restyleBaseMaterial : false,
      lighting: { ...composer.lighting, ...patch },
    });
  };

  return (
    <div className="flex flex-col gap-3.5">
      <div className="p-3 rounded-xl border border-amber-500/35 bg-[#151824] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sun className="w-4 h-4 text-amber-300" />
          <div>
            <div className="text-xs font-bold text-amber-100">
              Iluminación, Brillo, Emisión y Color Adicional
            </div>
            <div className="text-[10px] text-slate-400">
              Ajusta brillo, glow, emisión y color adicional respetando la paleta principal del efecto.
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() =>
            applyLightPatch({
              keyLightDeg: 315,
              rimLight: 28,
              glowIntensity: 35,
              emission: 30,
              contrast: 105,
              windLines: 0,
              ambientDistortion: 0,
              tintStrength: 0,
            })
          }
          className="px-2.5 py-1 rounded-lg border border-[#2d3957] bg-[#101421] text-[10px] text-slate-200 flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3 h-3" /> Reset Iluminación
        </button>
      </div>

      {/* Quick Presets */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {[
          {
            label: 'Luz Estándar',
            patch: { keyLightDeg: 315, rimLight: 24, glowIntensity: 28, emission: 24, contrast: 104, windLines: 0, ambientDistortion: 0, tintStrength: 0 },
          },
          {
            label: 'Neón / Energía',
            patch: { keyLightDeg: 270, rimLight: 58, glowIntensity: 84, emission: 72, contrast: 112, windLines: 20, ambientDistortion: 18 },
          },
          {
            label: 'Contraluz Rim',
            patch: { keyLightDeg: 135, rimLight: 78, glowIntensity: 48, emission: 42, contrast: 115, windLines: 0, ambientDistortion: 0 },
          },
          {
            label: 'Viento y Presión',
            patch: { keyLightDeg: 290, rimLight: 40, glowIntensity: 55, emission: 36, contrast: 110, windLines: 65, ambientDistortion: 55 },
          },
        ].map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => applyLightPatch(preset.patch)}
            className="p-2 rounded-lg border border-[#26304a] bg-[#151a2a] hover:border-amber-400 text-left text-[11px] font-semibold text-slate-200 cursor-pointer"
          >
            {preset.label}
          </button>
        ))}
      </div>

      {/* Main Lighting Sliders */}
      <div className="p-3 rounded-xl border border-[#26304a] bg-[#151a2a] grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <StudioSlider
          variant="compact"
          label="Brillo / Glow"
          value={l.glowIntensity}
          min={0}
          max={100}
          step={1}
          unit="%"
          onChange={(v) => applyLightPatch({ glowIntensity: v })}
        />
        <StudioSlider
          variant="compact"
          label="Emisión"
          value={l.emission ?? 30}
          min={0}
          max={100}
          step={1}
          unit="%"
          onChange={(v) => applyLightPatch({ emission: v })}
        />
        <StudioSlider
          variant="compact"
          label="Ángulo de Luz Clave"
          value={l.keyLightDeg}
          min={0}
          max={360}
          step={1}
          unit="°"
          onChange={(v) => applyLightPatch({ keyLightDeg: v })}
        />
        <StudioSlider
          variant="compact"
          label="Luz de Borde (Rim)"
          value={l.rimLight}
          min={0}
          max={100}
          step={1}
          unit="%"
          onChange={(v) => applyLightPatch({ rimLight: v })}
        />
        <StudioSlider
          variant="compact"
          label="Contraste"
          value={l.contrast}
          min={60}
          max={160}
          step={1}
          unit="%"
          onChange={(v) => applyLightPatch({ contrast: v })}
        />
        <StudioSlider
          variant="compact"
          label="Líneas de Viento"
          value={l.windLines}
          min={0}
          max={100}
          step={1}
          unit="%"
          onChange={(v) => applyLightPatch({ windLines: v })}
        />
        <StudioSlider
          variant="compact"
          label="Distorsión Ambiental"
          value={l.ambientDistortion}
          min={0}
          max={100}
          step={1}
          unit="%"
          onChange={(v) => applyLightPatch({ ambientDistortion: v })}
        />
        <div className="p-2 rounded-lg border border-[#26304a] bg-[#101421] flex items-center gap-2.5">
          <label className="flex items-center gap-1.5 text-[11px] text-slate-200 shrink-0 cursor-pointer">
            <input
              type="color"
              value={l.tintColor || '#38bdf8'}
              onChange={(e) => applyLightPatch({ tintColor: e.target.value, tintStrength: l.tintStrength || 35 })}
              className="w-6 h-6 rounded cursor-pointer bg-transparent"
            />
            <span>Color adicional</span>
          </label>
          <div className="flex-1 min-w-0">
            <StudioSlider
              variant="compact"
              label="Tinte"
              value={l.tintStrength ?? 0}
              min={0}
              max={100}
              step={1}
              unit="%"
              onChange={(v) => applyLightPatch({ tintStrength: v })}
            />
          </div>
        </div>
      </div>

      {isPixelFxActive && (
        <div className="p-3 rounded-xl border border-cyan-500/35 bg-cyan-500/10 flex flex-col gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-cyan-200">
            <Wind className="w-3.5 h-3.5" />
            <span>Intensidad Lumínica Nativa de PixelFX</span>
          </div>
          <StudioSlider
            variant="compact"
            label="Fuerza de Luz PixelFX"
            value={Math.round((pixelFxConfig.lightStrength ?? 1) * 100)}
            min={0}
            max={200}
            step={5}
            unit="%"
            onChange={(v) => onChangePixelFxLight(v / 100)}
          />
        </div>
      )}
    </div>
  );
};

interface FxPalettesPanelProps {
  policy?: FxPalettePolicyConfig;
  studioPalettes: StudioPaletteContext;
  sourceGrid: (string | null)[][] | null;
  selectedMaterial: FxMaterialProfile;
  currentSequenceColors: string[];
  onChangePolicy: (next: FxPalettePolicyConfig) => void;
  onRestoreOriginalPalette: () => void;
  onSaveVariation: (colors: string[]) => void;
  onSelectHistoryEntry: (entry: FxPaletteHistoryEntry) => void;
  onReplaceActiveColorsWithSwatchList: (colors: string[], presetId?: FxPresetPaletteId) => void;
}

export const FxPalettesPanel: React.FC<FxPalettesPanelProps> = ({
  policy,
  studioPalettes,
  sourceGrid,
  selectedMaterial,
  currentSequenceColors,
  onChangePolicy,
  onRestoreOriginalPalette,
  onSaveVariation,
  onSelectHistoryEntry,
  onReplaceActiveColorsWithSwatchList,
}) => {
  const [presetGroupFilter, setPresetGroupFilter] = useState<
    'Todos' | 'Clásico / Consolas' | 'Arcade / Fighting' | 'Elemental / Anime'
  >('Todos');
  const [personalPalettes, setPersonalPalettes] = useState<FxCustomPaletteEntry[]>(() =>
    loadPersonalFxPalettes()
  );
  const [newPaletteName, setNewPaletteName] = useState<string>('');

  const curPolicy = policy || createDefaultPalettePolicy();
  const visiblePresets = useMemo(
    () =>
      presetGroupFilter === 'Todos'
        ? FX_PRESET_PALETTES
        : FX_PRESET_PALETTES.filter((p) => p.group === presetGroupFilter),
    [presetGroupFilter]
  );

  const handleApplyPreset = (presetId: FxPresetPaletteId, colors: string[]) => {
    onChangePolicy({
      ...curPolicy,
      conserveCurrentPalette: true,
      inheritProjectPalette: false,
      mode: curPolicy.mode === 'strict' ? 'strict' : 'custom',
      customSource: 'custom_list',
      selectedPresetId: presetId,
      customColors: colors.slice(0, 12),
    });
    if (curPolicy.mode === 'strict') {
      onReplaceActiveColorsWithSwatchList(colors.slice(0, 12), presetId);
    }
  };

  const handleSavePersonalPalette = (e?: React.FormEvent) => {
    e?.preventDefault();
    const colorsToSave =
      curPolicy.mode === 'custom' && curPolicy.customColors.length > 0
        ? curPolicy.customColors
        : currentSequenceColors.length > 0
        ? currentSequenceColors
        : selectedMaterial.palette;
    if (colorsToSave.length === 0) return;
    const next = savePersonalFxPalette({
      id: `ppal-${Date.now()}`,
      name: newPaletteName.trim() || `Mi Paleta (${personalPalettes.length + 1})`,
      colors: colorsToSave.slice(0, 12),
      presetId: 'personalizada',
      createdAt: new Date().toISOString(),
    });
    setPersonalPalettes(next);
    setNewPaletteName('');
  };

  return (
    <div className="flex flex-col gap-3.5">
      <div className="p-3 rounded-xl border border-emerald-500/35 bg-[#121922] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Palette className="w-4 h-4 text-emerald-300" />
          <div>
            <div className="text-xs font-bold text-emerald-100">
              Sistema de Paletas FX (Paso 1 · Antes de Materiales)
            </div>
            <div className="text-[10px] text-slate-400">
              Define y protege la paleta de tu efecto antes de aplicar materiales, superficies, componentes o PixelFX.
            </div>
          </div>
        </div>
      </div>

      {/* Main Conservation, Strict, Adapt, Restore Controls */}
      <FxPalettePolicyControls
        policy={policy}
        studioPalettes={studioPalettes}
        sourceGrid={sourceGrid}
        materialPalette={selectedMaterial.palette}
        onChangePolicy={onChangePolicy}
        onRestoreOriginalPalette={onRestoreOriginalPalette}
        onSaveVariation={onSaveVariation}
        onSelectHistoryEntry={onSelectHistoryEntry}
      />

      {/* 18 Prebuilt Preset Palettes + Personalizada */}
      <div className="p-3 rounded-xl border border-[#26304a] bg-[#151a2a] flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-100">
            Paletas Preestablecidas ({FX_PRESET_PALETTES.length} Estilos + Personalizada)
          </span>
          <div className="flex flex-wrap items-center gap-1">
            {(['Todos', 'Clásico / Consolas', 'Arcade / Fighting', 'Elemental / Anime'] as const).map((grp) => (
              <button
                key={grp}
                type="button"
                onClick={() => setPresetGroupFilter(grp)}
                className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                  presetGroupFilter === grp
                    ? 'bg-emerald-500/20 border border-emerald-400 text-emerald-100'
                    : 'bg-[#101421] border border-[#28324d] text-slate-400 hover:text-slate-100'
                }`}
              >
                {grp}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-1.5">
          {visiblePresets.map((preset) => {
            const active =
              curPolicy.mode === 'custom' &&
              curPolicy.customSource === 'custom_list' &&
              curPolicy.selectedPresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleApplyPreset(preset.id, preset.colors)}
                title={preset.desc}
                className={`p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-100'
                    : 'bg-[#101421] border-[#26304a] text-slate-300 hover:border-cyan-500/50'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-bold text-[11px] truncate">{preset.label}</span>
                  <span className="text-[9px] text-slate-500 font-mono tabular-nums shrink-0">
                    {preset.colors.length}c
                  </span>
                </div>
                <div className="flex items-center gap-0.5 mt-1.5">
                  {preset.colors.slice(0, 8).map((c, idx) => (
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

          <button
            type="button"
            onClick={() =>
              onChangePolicy({
                ...curPolicy,
                conserveCurrentPalette: true,
                mode: 'custom',
                customSource: 'custom_list',
                selectedPresetId: 'personalizada',
              })
            }
            className={`p-2 rounded-lg border text-left transition-colors cursor-pointer ${
              curPolicy.selectedPresetId === 'personalizada' && curPolicy.mode === 'custom'
                ? 'bg-amber-400/20 border-amber-400 text-amber-100'
                : 'bg-[#101421] border-[#26304a] text-slate-300 hover:border-amber-400/60'
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="font-bold text-[11px]">Personalizada</span>
              <Plus className="w-3 h-3 text-amber-300 shrink-0" />
            </div>
            <div className="text-[9px] text-slate-400 mt-1 truncate">
              Edita y combina tus propios colores manualmente
            </div>
          </button>
        </div>
      </div>

      {/* Personal Saved Palettes Library */}
      <div className="p-3 rounded-xl border border-[#26304a] bg-[#151a2a] flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-xs font-bold text-slate-100">
              Biblioteca Personal de Paletas ({personalPalettes.length})
            </span>
            <p className="text-[10px] text-slate-400">
              Guarda paletas personalizadas para reutilizarlas entre efectos, materiales y PixelFX.
            </p>
          </div>
          <form onSubmit={handleSavePersonalPalette} className="flex items-center gap-1.5">
            <input
              type="text"
              value={newPaletteName}
              onChange={(e) => setNewPaletteName(e.target.value)}
              placeholder="Nombre de nueva paleta..."
              className="h-7 px-2.5 rounded-lg bg-[#0d111b] border border-[#2a3450] text-[11px] text-slate-100 w-44 outline-none focus:border-emerald-400"
            />
            <button
              type="submit"
              className="px-2.5 h-7 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-[10px] flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <BookmarkPlus className="w-3 h-3" />
              <span>Guardar Paleta Actual</span>
            </button>
          </form>
        </div>

        {personalPalettes.length === 0 ? (
          <div className="text-[10px] text-slate-500 py-2">
            Todavía no tienes paletas personales guardadas. Ajusta los colores y pulsa &quot;Guardar Paleta Actual&quot;.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {personalPalettes.map((entry) => (
              <div
                key={entry.id}
                className="p-2 rounded-lg border border-[#26314d] bg-[#101421] flex flex-col gap-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[11px] text-slate-100 truncate">{entry.name}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleApplyPreset('personalizada', entry.colors)}
                      className="px-2 py-0.5 rounded bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-cyan-100 text-[10px] font-semibold cursor-pointer"
                    >
                      Aplicar
                    </button>
                    <button
                      type="button"
                      onClick={() => setPersonalPalettes(deletePersonalFxPalette(entry.id))}
                      title="Eliminar paleta guardada"
                      className="p-1 rounded hover:bg-rose-500/20 text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-0.5">
                  {entry.colors.slice(0, 10).map((hex, i) => (
                    <span
                      key={`${hex}-${i}`}
                      className="h-2.5 flex-1 rounded-xs border border-white/10"
                      style={{ backgroundColor: hex }}
                      title={hex}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Active Swatch Inspector */}
      <div className="p-3 rounded-xl border border-[#26304a] bg-[#151a2a] flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold text-slate-200">
            Colores Activos en la Secuencia ({currentSequenceColors.length})
          </span>
          {currentSequenceColors.length > 0 && (
            <button
              type="button"
              onClick={() => onReplaceActiveColorsWithSwatchList(currentSequenceColors, 'personalizada')}
              className="px-2 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/40 text-[10px] text-cyan-200 cursor-pointer whitespace-nowrap shrink-0"
            >
              Fijar como Paleta Personalizada
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {currentSequenceColors.length === 0 ? (
            <span className="text-[10px] text-slate-500">Sin píxeles visibles todavía.</span>
          ) : (
            currentSequenceColors.map((hex) => (
              <div
                key={hex}
                className="flex items-center gap-1 px-1.5 py-0.5 rounded border border-[#2c3856] bg-[#101421] text-[10px] font-mono text-slate-300"
              >
                <span
                  className="w-3 h-3 rounded-xs border border-white/20"
                  style={{ backgroundColor: hex }}
                />
                <span>{hex}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

