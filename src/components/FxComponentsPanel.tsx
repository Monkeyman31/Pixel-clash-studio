import React, { useState } from 'react';
import {
  Flame,
  Layers,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  Waves,
  Zap,
} from 'lucide-react';
import { FxAuraConfig, FxLabModule, FxLabModuleType, LayerBlendMode } from '../types';
import { StudioSlider } from './StudioSlider';
import { FxAuraEditorPanel } from './FxWorkshopControlsPanels';

export type FxIndependentComponentSlot =
  | 'nuclei'
  | 'waves'
  | 'rings'
  | 'fragments'
  | 'trails'
  | 'aura'
  | 'emissions'
  | 'glow'
  | 'distortion';

interface ComponentSlotTemplate {
  slot: FxIndependentComponentSlot;
  label: string;
  desc: string;
  moduleType: FxLabModuleType;
  defaultColors: [string, string, string];
  defaultBlend: LayerBlendMode;
}

export const INDEPENDENT_COMPONENT_SLOTS: ComponentSlotTemplate[] = [
  {
    slot: 'nuclei',
    label: 'Núcleos',
    desc: 'Centro de alta intensidad térmica o energética.',
    moduleType: 'fire_core',
    defaultColors: ['#ffffff', '#f97316', '#991b1b'],
    defaultBlend: 'screen',
  },
  {
    slot: 'waves',
    label: 'Ondas',
    desc: 'Ondas expansivas y ondas de suelo direccionales.',
    moduleType: 'waves',
    defaultColors: ['#fef08a', '#f59e0b', '#92400e'],
    defaultBlend: 'screen',
  },
  {
    slot: 'rings',
    label: 'Anillos',
    desc: 'Anillos de choque y halos concéntricos.',
    moduleType: 'waves',
    defaultColors: ['#ffffff', '#38bdf8', '#1d4ed8'],
    defaultBlend: 'screen',
  },
  {
    slot: 'fragments',
    label: 'Fragmentos',
    desc: 'Trozos sólidos, esquirlas y rocas proyectadas.',
    moduleType: 'fragments',
    defaultColors: ['#e2e8f0', '#94a3b8', '#334155'],
    defaultBlend: 'normal',
  },
  {
    slot: 'trails',
    label: 'Estelas',
    desc: 'Estelas de movimiento, smears y corrientes de viento.',
    moduleType: 'wind_streams',
    defaultColors: ['#f8fafc', '#38bdf8', '#1e40af'],
    defaultBlend: 'screen',
  },
  {
    slot: 'aura',
    label: 'Auras',
    desc: 'Envolvente energética ascendente alrededor del efecto.',
    moduleType: 'aura_shell',
    defaultColors: ['#ffffff', '#38bdf8', '#1d4ed8'],
    defaultBlend: 'screen',
  },
  {
    slot: 'emissions',
    label: 'Emisiones',
    desc: 'Chispas, motas y partículas emitidas de forma independiente.',
    moduleType: 'sparks',
    defaultColors: ['#fef9c3', '#fde047', '#ea580c'],
    defaultBlend: 'screen',
  },
  {
    slot: 'glow',
    label: 'Brillos',
    desc: 'Halos luminosos suaves o pulsantes.',
    moduleType: 'glow',
    defaultColors: ['#ffffff', '#67e8f9', '#0284c7'],
    defaultBlend: 'screen',
  },
  {
    slot: 'distortion',
    label: 'Distorsiones',
    desc: 'Ondulaciones térmicas, aire comprimido y presión.',
    moduleType: 'distortion',
    defaultColors: ['#e0f2fe', '#7dd3fc', '#0369a1'],
    defaultBlend: 'lighten',
  },
];

interface FxComponentsPanelProps {
  modules: FxLabModule[];
  selectedModuleId: string;
  overlayOverActiveFx: boolean;
  activeBaseSourceLabel: string;
  auraConfig: FxAuraConfig;
  initialSubView?: 'components' | 'aura';
  onSelectModule: (id: string) => void;
  onChangeModules: (next: FxLabModule[]) => void;
  onToggleOverlayMode: (enabled: boolean) => void;
  onUseStandaloneComponents: () => void;
  onChangeAuraConfig: (next: FxAuraConfig) => void;
  onActivateAuraSource: () => void;
}

export const FxComponentsPanel: React.FC<FxComponentsPanelProps> = ({
  modules,
  selectedModuleId,
  overlayOverActiveFx,
  activeBaseSourceLabel,
  auraConfig,
  initialSubView = 'components',
  onSelectModule,
  onChangeModules,
  onToggleOverlayMode,
  onUseStandaloneComponents,
  onChangeAuraConfig,
  onActivateAuraSource,
}) => {
  const [subView, setSubView] = useState<'components' | 'aura'>(initialSubView);
  const selected = modules.find((m) => m.id === selectedModuleId) || modules[0] || null;

  const updateSelected = (patch: Partial<FxLabModule>) => {
    if (!selected) return;
    onChangeModules(modules.map((m) => (m.id === selected.id ? { ...m, ...patch } : m)));
  };

  const findMatchingModule = (tpl: ComponentSlotTemplate) =>
    modules.find(
      (m) =>
        m.id.includes(`comp-${tpl.slot}-`) ||
        m.name.toLowerCase() === tpl.label.toLowerCase() ||
        (tpl.slot !== 'waves' && tpl.slot !== 'rings' && m.type === tpl.moduleType)
    );

  const handleAddOrFocusComponent = (tpl: ComponentSlotTemplate) => {
    const existing = findMatchingModule(tpl);
    if (existing) {
      onChangeModules(
        modules.map((m) => (m.id === existing.id ? { ...m, enabled: true } : m))
      );
      onSelectModule(existing.id);
      return;
    }
    const created: FxLabModule = {
      id: `comp-${tpl.slot}-${Date.now()}`,
      name: tpl.label,
      type: tpl.moduleType,
      layerRole:
        tpl.slot === 'fragments'
          ? 'particles'
          : tpl.slot === 'aura' || tpl.slot === 'glow'
          ? 'glow'
          : tpl.slot === 'distortion' || tpl.slot === 'waves' || tpl.slot === 'rings'
          ? 'distortion'
          : tpl.slot === 'nuclei'
          ? 'base'
          : 'extras',
      enabled: true,
      blendMode: tpl.defaultBlend,
      colorCore: tpl.defaultColors[0],
      colorMid: tpl.defaultColors[1],
      colorEdge: tpl.defaultColors[2],
      scale: 100,
      density: 65,
      intensity: 85,
      speed: 105,
      opacity: 95,
      chaos: 38,
      dispersion: 40,
      amplitude: 100,
      widthPct: 100,
      shapeVariant: tpl.slot === 'rings' ? 'ring' : 'auto',
      angleDeg: 270,
      offsetX: 0,
      offsetY: 0,
      seed: Math.floor(Math.random() * 9000) + 100,
    };
    onChangeModules([...modules, created]);
    onSelectModule(created.id);
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Sub-mode Header */}
      <div className="p-2.5 rounded-xl border border-cyan-500/35 bg-[#121726] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSubView('components')}
            className={`px-3 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer ${
              subView === 'components'
                ? 'bg-cyan-400 text-slate-950'
                : 'bg-[#1a2236] text-slate-300 hover:bg-[#232d47]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Componentes FX ({modules.filter((m) => m.enabled).length}/{modules.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView('aura')}
            className={`px-3 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer ${
              subView === 'aura'
                ? 'bg-amber-400 text-slate-950'
                : 'bg-[#1a2236] text-slate-300 hover:bg-[#232d47]'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            <span>Editor de Aura Independiente</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label
            className="flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-200 cursor-pointer"
            title="Combina los componentes habilitados encima del efecto actual (incluyendo PixelFX) sin reemplazarlo"
          >
            <input
              type="checkbox"
              checked={overlayOverActiveFx}
              onChange={(e) => onToggleOverlayMode(e.target.checked)}
              className="accent-emerald-400"
            />
            <span>Superponer sobre {activeBaseSourceLabel}</span>
          </label>
          <button
            type="button"
            onClick={onUseStandaloneComponents}
            className="px-2.5 py-1 rounded-lg border border-[#2f3b5c] bg-[#192035] hover:bg-[#222c48] text-cyan-200 text-[11px] font-semibold cursor-pointer"
            title="Mostrar solo estos componentes como efecto principal"
          >
            Usar Solo Componentes
          </button>
        </div>
      </div>

      {subView === 'aura' ? (
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-amber-500/35 bg-amber-500/10 text-[11px] text-amber-100">
            <span>Editor especializado de Auras (energía, viento, rocas, polvo y ondas en el suelo).</span>
            <button
              type="button"
              onClick={onActivateAuraSource}
              className="px-2.5 py-1 rounded bg-amber-400 text-slate-950 font-bold text-[10px] cursor-pointer shrink-0"
            >
              Previsualizar Aura Pura
            </button>
          </div>
          <FxAuraEditorPanel
            auraConfig={auraConfig}
            onChange={(next) => {
              onChangeAuraConfig(next);
            }}
          />
        </div>
      ) : (
        <>
          {/* Quick 8 Component Types Palette */}
          <div className="p-2.5 rounded-xl border border-[#26304a] bg-[#151a2a] flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                Añadir o Seleccionar Componente Independiente (sin fusión automática)
              </span>
              {selected && (
                <span className="text-[10px] px-2 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/35 text-cyan-200 font-semibold">
                  Editando solo: {selected.name}
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {INDEPENDENT_COMPONENT_SLOTS.map((tpl) => {
                const match = findMatchingModule(tpl);
                const activeMatch = Boolean(match && match.enabled);
                return (
                  <button
                    key={tpl.slot}
                    type="button"
                    onClick={() => handleAddOrFocusComponent(tpl)}
                    className={`p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                      activeMatch
                        ? 'border-cyan-400 bg-cyan-500/15 text-cyan-100'
                        : 'border-[#26304a] bg-[#101421] text-slate-300 hover:border-cyan-500/50'
                    }`}
                    title={tpl.desc}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-bold truncate">{tpl.label}</span>
                      <Plus className="w-3 h-3 shrink-0 opacity-75" />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            {/* Active Stack */}
            <div className="md:col-span-4 flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase text-slate-400">
                  Capas de Componentes ({modules.length})
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onChangeModules(
                      modules.map((m) => ({ ...m, seed: Math.floor(Math.random() * 9999) + 10 }))
                    )
                  }
                  className="text-[10px] text-cyan-300 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" /> Semillas
                </button>
              </div>
              <div className="flex flex-col gap-1 max-h-80 overflow-y-auto pr-0.5">
                {modules.map((mod) => (
                  <div
                    key={mod.id}
                    onClick={() => onSelectModule(mod.id)}
                    className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 cursor-pointer ${
                      selected?.id === mod.id
                        ? 'border-cyan-400 bg-cyan-500/15 text-cyan-100'
                        : 'border-[#26304a] bg-[#151a2a] text-slate-300 hover:bg-[#1a2135]'
                    }`}
                  >
                    <label
                      className="flex items-center gap-2 min-w-0 cursor-pointer flex-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="checkbox"
                        checked={mod.enabled}
                        onChange={(e) => {
                          onChangeModules(
                            modules.map((m) =>
                              m.id === mod.id ? { ...m, enabled: e.target.checked } : m
                            )
                          );
                        }}
                        className="accent-cyan-400 shrink-0"
                      />
                      <span
                        className="truncate text-[11px] font-semibold"
                        onClick={() => onSelectModule(mod.id)}
                      >
                        {mod.name}
                      </span>
                    </label>
                    <div className="flex items-center gap-1 shrink-0">
                      <span
                        className="w-2.5 h-2.5 rounded-xs border border-white/20"
                        style={{ backgroundColor: mod.colorMid }}
                      />
                      <button
                        type="button"
                        disabled={modules.length <= 1}
                        onClick={(e) => {
                          e.stopPropagation();
                          const remaining = modules.filter((m) => m.id !== mod.id);
                          onChangeModules(remaining);
                          if (selected?.id === mod.id && remaining[0]) {
                            onSelectModule(remaining[0].id);
                          }
                        }}
                        className="p-0.5 rounded hover:bg-rose-500/20 text-rose-300 disabled:opacity-25 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Individual Component Parameter Inspector */}
            {selected && (
              <div className="md:col-span-8 p-3 rounded-xl border border-[#26304a] bg-[#151a2a] flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-cyan-300" />
                    <input
                      type="text"
                      value={selected.name}
                      onChange={(e) => updateSelected({ name: e.target.value })}
                      className="bg-[#101421] border border-[#2a3450] rounded px-2 py-0.5 text-xs font-bold text-slate-100 w-44 outline-none focus:border-cyan-400"
                    />
                  </div>

                  <div className="flex items-center gap-1.5">
                    <select
                      value={selected.shapeVariant || 'auto'}
                      onChange={(e) =>
                        updateSelected({
                          shapeVariant: e.target.value as FxLabModule['shapeVariant'],
                        })
                      }
                      className="h-7 px-2 rounded bg-[#101421] border border-[#2a3450] text-[10px]"
                      title="Forma geométrica del componente"
                    >
                      <option value="auto">Forma: Estándar</option>
                      <option value="sharp">Forma: Afilada / Picos</option>
                      <option value="organic">Forma: Orgánica</option>
                      <option value="ring">Forma: Anillo / Radial</option>
                      <option value="spiral">Forma: Espiral</option>
                    </select>
                    <select
                      value={selected.blendMode}
                      onChange={(e) =>
                        updateSelected({ blendMode: e.target.value as LayerBlendMode })
                      }
                      className="h-7 px-2 rounded bg-[#101421] border border-[#2a3450] text-[10px]"
                    >
                      <option value="screen">Pantalla (Brillo)</option>
                      <option value="normal">Normal (Sólido)</option>
                      <option value="lighten">Aclarar</option>
                      <option value="overlay">Superponer</option>
                    </select>
                  </div>
                </div>

                {/* Forma / Movimiento / Tamaño / Amplitud / Anchura / Velocidad / Cantidad / Dispersión */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <StudioSlider
                    variant="compact"
                    label="Tamaño"
                    value={selected.scale}
                    min={15}
                    max={200}
                    step={1}
                    unit="%"
                    onChange={(v) => updateSelected({ scale: v })}
                  />
                  <StudioSlider
                    variant="compact"
                    label="Amplitud"
                    value={selected.amplitude ?? 100}
                    min={20}
                    max={200}
                    step={1}
                    unit="%"
                    onChange={(v) => updateSelected({ amplitude: v })}
                  />
                  <StudioSlider
                    variant="compact"
                    label="Anchura"
                    value={selected.widthPct ?? 100}
                    min={25}
                    max={200}
                    step={1}
                    unit="%"
                    onChange={(v) => updateSelected({ widthPct: v })}
                  />
                  <StudioSlider
                    variant="compact"
                    label="Velocidad"
                    value={selected.speed}
                    min={10}
                    max={200}
                    step={1}
                    unit="%"
                    onChange={(v) => updateSelected({ speed: v })}
                  />
                  <StudioSlider
                    variant="compact"
                    label="Cantidad / Densidad"
                    value={selected.density}
                    min={10}
                    max={100}
                    step={1}
                    unit="%"
                    onChange={(v) => updateSelected({ density: v })}
                  />
                  <StudioSlider
                    variant="compact"
                    label="Dispersión"
                    value={selected.dispersion ?? selected.chaos}
                    min={0}
                    max={100}
                    step={1}
                    unit="%"
                    onChange={(v) => updateSelected({ dispersion: v, chaos: v })}
                  />
                  <StudioSlider
                    variant="compact"
                    label="Movimiento (Ángulo)"
                    value={selected.angleDeg}
                    min={0}
                    max={360}
                    step={1}
                    unit="°"
                    onChange={(v) => updateSelected({ angleDeg: v })}
                  />
                  <StudioSlider
                    variant="compact"
                    label="Intensidad"
                    value={selected.intensity}
                    min={10}
                    max={100}
                    step={1}
                    unit="%"
                    onChange={(v) => updateSelected({ intensity: v })}
                  />
                  <StudioSlider
                    variant="compact"
                    label="Posición X"
                    value={selected.offsetX}
                    min={-50}
                    max={50}
                    step={1}
                    unit="%"
                    onChange={(v) => updateSelected({ offsetX: v })}
                  />
                  <StudioSlider
                    variant="compact"
                    label="Posición Y"
                    value={selected.offsetY}
                    min={-50}
                    max={50}
                    step={1}
                    unit="%"
                    onChange={(v) => updateSelected({ offsetY: v })}
                  />
                </div>

                {/* Colors & Quick Reset */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#232c45]">
                  <div className="flex items-center gap-3">
                    {(
                      [
                        ['colorCore', 'Núcleo'],
                        ['colorMid', 'Medio'],
                        ['colorEdge', 'Borde'],
                      ] as const
                    ).map(([k, lbl]) => (
                      <label key={k} className="flex items-center gap-1.5 text-[11px]">
                        <input
                          type="color"
                          value={selected[k]}
                          onChange={(e) => updateSelected({ [k]: e.target.value })}
                          className="w-5 h-5 cursor-pointer bg-transparent"
                        />
                        <span>{lbl}</span>
                      </label>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateSelected({
                        scale: 100,
                        amplitude: 100,
                        widthPct: 100,
                        dispersion: 35,
                        chaos: 35,
                        offsetX: 0,
                        offsetY: 0,
                        shapeVariant: 'auto',
                      })
                    }
                    className="px-2 py-1 rounded border border-[#2c3856] bg-[#101421] text-[10px] text-slate-300 flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" /> Reset Componente
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
