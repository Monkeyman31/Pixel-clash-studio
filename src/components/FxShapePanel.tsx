import React from 'react';
import { Eye, FlipHorizontal, RotateCcw, Shapes } from 'lucide-react';
import {
  FxBaseGuideConfig,
  FxDeformerConfig,
  FxEditScopeMode,
  FxMorphologyConfig,
} from '../types';
import { StudioSlider } from './StudioSlider';

interface FxShapePanelProps {
  morphology: FxMorphologyConfig;
  deformers: FxDeformerConfig;
  baseGuide: FxBaseGuideConfig;
  editScope: FxEditScopeMode;
  onChangeEditScope: (scope: FxEditScopeMode) => void;
  onChangeMorphology: (next: FxMorphologyConfig) => void;
  onChangeDeformers: (next: FxDeformerConfig) => void;
  onChangeBaseGuide: (next: FxBaseGuideConfig) => void;
  onResetShape: () => void;
  onOpenBaseGuideSection: () => void;
}

const SYMMETRY_OPTIONS: {
  id: NonNullable<FxMorphologyConfig['symmetryMode']>;
  label: string;
}[] = [
  { id: 'none', label: 'Sin simetría' },
  { id: 'horizontal', label: 'Horizontal (X)' },
  { id: 'vertical', label: 'Vertical (Y)' },
  { id: 'quad', label: 'Cuádruple (X + Y)' },
];

export const FxShapePanel: React.FC<FxShapePanelProps> = ({
  morphology,
  deformers,
  baseGuide,
  editScope,
  onChangeEditScope,
  onChangeMorphology,
  onChangeDeformers,
  onChangeBaseGuide,
  onResetShape,
  onOpenBaseGuideSection,
}) => {
  const updMorph = <K extends keyof FxMorphologyConfig>(k: K, v: FxMorphologyConfig[K]) => {
    onChangeMorphology({ ...morphology, enabled: true, [k]: v });
  };

  const updDef = <K extends keyof FxDeformerConfig>(k: K, v: FxDeformerConfig[K]) => {
    onChangeDeformers({ ...deformers, enabled: true, [k]: v });
  };

  return (
    <div className="flex flex-col gap-3.5">
      {/* Header + Reset */}
      <div className="p-3.5 rounded-xl border border-cyan-500/35 bg-[#121726] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Shapes className="w-4 h-4 text-cyan-300 shrink-0" />
          <div>
            <h3 className="text-xs font-bold text-slate-100">
              Forma y Morfología del Efecto (Escala, Volumen, Dirección, Simetría)
            </h3>
            <p className="text-[11px] text-slate-400">
              Controla la silueta base de forma independiente antes de elegir paleta o material.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onResetShape}
          className="px-2.5 py-1 rounded-lg border border-[#2d3957] bg-[#101421] hover:border-cyan-400 text-[11px] text-slate-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Restaurar Forma</span>
        </button>
      </div>

      {/* Explicit 3-way Non-Destructive Edit Scope Selector */}
      <div className="p-3 rounded-xl border border-amber-500/35 bg-[#161926] flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-amber-100">
            Modo de Modificación No Destructiva
          </span>
          <span className="text-[10px] text-slate-400">
            Separa color vs geometría sin alterar el resto del efecto
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
          {(
            [
              ['palette_only', 'Modificar sólo paleta', 'Conserva exactamente la silueta y geometría actuales'],
              ['morphology_only', 'Modificar sólo morfología', 'Mantiene los colores originales sin recolorear'],
              ['both', 'Modificar ambas', 'Aplica cambios de paleta y geometría simultáneamente'],
            ] as [FxEditScopeMode, string, string][]
          ).map(([id, title, desc]) => (
            <button
              key={id}
              type="button"
              onClick={() => onChangeEditScope(id)}
              className={`p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                editScope === id
                  ? 'bg-amber-400/20 border-amber-400 text-amber-100'
                  : 'bg-[#101421] border-[#26304a] text-slate-300 hover:border-amber-400/50'
              }`}
            >
              <div className="text-[11px] font-bold">{title}</div>
              <div className="text-[10px] text-slate-400 mt-0.5">{desc}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Core Shape Sliders: Altura, Anchura, Volumen, Dirección, Curvatura, Intensidad, Irregularidad, Expansión, Contracción */}
      <div className="p-3.5 rounded-xl border border-[#26304a] bg-[#151a2a] flex flex-col gap-3">
        <span className="text-xs font-bold text-slate-100">
          Parámetros Principales de Forma
        </span>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          <StudioSlider
            variant="compact"
            label="Altura"
            value={morphology.height}
            min={30}
            max={200}
            step={1}
            unit="%"
            onChange={(v) => updMorph('height', v)}
          />
          <StudioSlider
            variant="compact"
            label="Anchura"
            value={morphology.width}
            min={30}
            max={200}
            step={1}
            unit="%"
            onChange={(v) => updMorph('width', v)}
          />
          <StudioSlider
            variant="compact"
            label="Volumen"
            value={morphology.volume}
            min={0}
            max={100}
            step={1}
            unit="%"
            onChange={(v) => updMorph('volume', v)}
          />
          <StudioSlider
            variant="compact"
            label="Dirección"
            value={deformers.directionDeg}
            min={0}
            max={360}
            step={1}
            unit="°"
            onChange={(v) => updDef('directionDeg', v)}
          />
          <StudioSlider
            variant="compact"
            label="Curvatura"
            value={deformers.curvature}
            min={-100}
            max={100}
            step={1}
            unit="%"
            onChange={(v) => updDef('curvature', v)}
          />
          <StudioSlider
            variant="compact"
            label="Intensidad"
            value={deformers.intensity}
            min={20}
            max={150}
            step={1}
            unit="%"
            onChange={(v) => updDef('intensity', v)}
          />
          <StudioSlider
            variant="compact"
            label="Irregularidad"
            value={deformers.noise}
            min={0}
            max={100}
            step={1}
            unit="%"
            onChange={(v) => updDef('noise', v)}
          />
          <StudioSlider
            variant="compact"
            label="Expansión"
            value={deformers.expansion}
            min={0}
            max={100}
            step={1}
            unit="%"
            onChange={(v) => updDef('expansion', v)}
          />
          <StudioSlider
            variant="compact"
            label="Contracción"
            value={deformers.contraction}
            min={0}
            max={100}
            step={1}
            unit="%"
            onChange={(v) => updDef('contraction', v)}
          />
        </div>

        {/* Silhouette Zone Profile */}
        <div className="pt-2 border-t border-[#222c46] flex flex-col gap-2">
          <span className="text-[11px] font-bold text-slate-300">
            Perfil de Anchura por Zona (Superior · Centro · Inferior · Espesor)
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <StudioSlider
              variant="compact"
              label="Anchura Superior"
              value={morphology.topWidth}
              min={15}
              max={220}
              step={1}
              unit="%"
              onChange={(v) => updMorph('topWidth', v)}
            />
            <StudioSlider
              variant="compact"
              label="Anchura Central"
              value={morphology.midWidth}
              min={15}
              max={220}
              step={1}
              unit="%"
              onChange={(v) => updMorph('midWidth', v)}
            />
            <StudioSlider
              variant="compact"
              label="Anchura Inferior"
              value={morphology.bottomWidth}
              min={15}
              max={220}
              step={1}
              unit="%"
              onChange={(v) => updMorph('bottomWidth', v)}
            />
            <StudioSlider
              variant="compact"
              label="Espesor"
              value={morphology.thickness}
              min={20}
              max={200}
              step={1}
              unit="%"
              onChange={(v) => updMorph('thickness', v)}
            />
          </div>
        </div>
      </div>

      {/* Simetría + FX Base Guide Toggle */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="p-3 rounded-xl border border-[#26304a] bg-[#151a2a] flex flex-col gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-100">
            <FlipHorizontal className="w-3.5 h-3.5 text-cyan-300" />
            <span>Simetría</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {SYMMETRY_OPTIONS.map((opt) => {
              const active = (morphology.symmetryMode || 'none') === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updMorph('symmetryMode', opt.id)}
                  className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-cyan-400/20 border-cyan-400 text-cyan-100'
                      : 'bg-[#101421] border-[#26304a] text-slate-300 hover:border-cyan-400/50'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-3 rounded-xl border border-[#26304a] bg-[#151a2a] flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5 text-sky-300" />
              <span>Guía FX Base</span>
            </span>
            <button
              type="button"
              onClick={onOpenBaseGuideSection}
              className="text-[10px] text-cyan-300 hover:underline cursor-pointer whitespace-nowrap shrink-0"
            >
              Configurar Siluetas Base →
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => onChangeBaseGuide({ ...baseGuide, enabled: !baseGuide.enabled })}
              className={`px-3 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                baseGuide.enabled
                  ? 'bg-sky-500/20 border-sky-400 text-sky-100'
                  : 'bg-[#101421] border-[#26304a] text-slate-300'
              }`}
            >
              Guía Base: {baseGuide.enabled ? 'Activa' : 'Inactiva'}
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeBaseGuide({
                  ...baseGuide,
                  enabled: true,
                  showAsOverlay: !baseGuide.showAsOverlay,
                })
              }
              className={`px-3 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                baseGuide.showAsOverlay
                  ? 'bg-amber-400/20 border-amber-400 text-amber-100'
                  : 'bg-[#101421] border-[#26304a] text-slate-300'
              }`}
            >
              {baseGuide.showAsOverlay ? 'Modo: Contorno encima' : 'Modo: Silueta detrás'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
