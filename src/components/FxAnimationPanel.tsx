import React, { useState } from 'react';
import { Activity, Film, Paintbrush, Pause, Play, Sparkles, Wand2, Wind } from 'lucide-react';
import {
  FxDeformerConfig,
  FxMorphologyConfig,
  FxSmearConfig,
  FxSmearMode,
} from '../types';
import { StaticFxAnimMode } from '../utils/fxLabSuiteEngine';
import { StudioSlider } from './StudioSlider';
import { FxMorphologyDeformersPanel } from './FxWorkshopControlsPanels';

interface FxAnimationPanelProps {
  isPlaying: boolean;
  previewFps: number;
  sequenceFrameCount: number;
  frameByFrameActive: boolean;
  hasEditableFrames: boolean;
  morphology: FxMorphologyConfig;
  deformers: FxDeformerConfig;
  smearConfig: FxSmearConfig;
  initialSubView?: 'timeline' | 'deformers' | 'smears';
  onTogglePlay: () => void;
  onChangeFps: (fps: number) => void;
  onChangeFrameCount: (count: number) => void;
  onOpenManualEditor: () => void;
  onReturnToLive: () => void;
  onInterpolateSequence: () => void;
  onAutoAnimateStatic: (mode: StaticFxAnimMode) => void;
  onChangeMorphology: (next: FxMorphologyConfig) => void;
  onChangeDeformers: (next: FxDeformerConfig) => void;
  onChangeSmearConfig: (next: FxSmearConfig) => void;
  onActivateSmearSource: (title?: string) => void;
}

export const FxAnimationPanel: React.FC<FxAnimationPanelProps> = ({
  isPlaying,
  previewFps,
  sequenceFrameCount,
  frameByFrameActive,
  hasEditableFrames,
  morphology,
  deformers,
  smearConfig,
  initialSubView = 'timeline',
  onTogglePlay,
  onChangeFps,
  onChangeFrameCount,
  onOpenManualEditor,
  onReturnToLive,
  onInterpolateSequence,
  onAutoAnimateStatic,
  onChangeMorphology,
  onChangeDeformers,
  onChangeSmearConfig,
  onActivateSmearSource,
}) => {
  const [subView, setSubView] = useState<'timeline' | 'deformers' | 'smears'>(initialSubView);
  const [autoMode, setAutoMode] = useState<StaticFxAnimMode>('pulse');

  return (
    <div className="flex flex-col gap-3.5">
      {/* Sub-mode Switcher */}
      <div className="p-2 rounded-xl border border-[#26304a] bg-[#121726] flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setSubView('timeline')}
          className={`px-3 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer ${
            subView === 'timeline'
              ? 'bg-cyan-400 text-slate-950'
              : 'bg-[#1a2236] text-slate-300 hover:bg-[#232d47]'
          }`}
        >
          <Film className="w-3.5 h-3.5" />
          <span>Secuencia & Editor Frame a Frame</span>
        </button>
        <button
          type="button"
          onClick={() => setSubView('deformers')}
          className={`px-3 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer ${
            subView === 'deformers'
              ? 'bg-cyan-400 text-slate-950'
              : 'bg-[#1a2236] text-slate-300 hover:bg-[#232d47]'
          }`}
        >
          <Activity className="w-3.5 h-3.5" />
          <span>Morfología & 9 Deformadores</span>
        </button>
        <button
          type="button"
          onClick={() => setSubView('smears')}
          className={`px-3 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer ${
            subView === 'smears'
              ? 'bg-cyan-400 text-slate-950'
              : 'bg-[#1a2236] text-slate-300 hover:bg-[#232d47]'
          }`}
        >
          <Wind className="w-3.5 h-3.5" />
          <span>Smears & Velocidad</span>
        </button>
      </div>

      {subView === 'timeline' && (
        <>
          {/* Playback + Frame Count + FPS */}
          <div className="p-3 rounded-xl border border-[#26304a] bg-[#151a2a] flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onTogglePlay}
                  className="px-3 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-[11px] flex items-center gap-1.5 cursor-pointer"
                >
                  {isPlaying && !frameByFrameActive ? (
                    <Pause className="w-3.5 h-3.5" />
                  ) : (
                    <Play className="w-3.5 h-3.5" />
                  )}
                  <span>{isPlaying && !frameByFrameActive ? 'Pausar Secuencia' : 'Reproducir'}</span>
                </button>
                <span className="text-[11px] font-mono text-slate-300">
                  {sequenceFrameCount} frames · {previewFps} FPS
                </span>
              </div>

              <div className="flex items-center gap-1">
                {[1, 4, 6, 8, 10, 12, 16].map((fc) => (
                  <button
                    key={fc}
                    type="button"
                    onClick={() => onChangeFrameCount(fc)}
                    className={`px-2 py-0.5 rounded text-[10px] font-mono cursor-pointer ${
                      sequenceFrameCount === fc
                        ? 'bg-amber-400 text-slate-950 font-bold'
                        : 'bg-[#101421] border border-[#2a3450] text-slate-300'
                    }`}
                  >
                    {fc}f
                  </button>
                ))}
              </div>
            </div>

            <StudioSlider
              variant="compact"
              label="Velocidad de Animación (FPS)"
              value={previewFps}
              min={2}
              max={24}
              step={1}
              unit="fps"
              onChange={onChangeFps}
            />
          </div>

          {/* Manual Pixel Editor & Auto-Animate Static */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-3 rounded-xl border border-amber-500/35 bg-[#171522] flex flex-col gap-2">
              <div className="font-bold text-xs text-amber-100 flex items-center gap-1.5">
                <Paintbrush className="w-3.5 h-3.5 text-amber-300" />
                <span>Edición Manual Frame a Frame (10 Herramientas)</span>
              </div>
              <p className="text-[10px] text-slate-400 leading-snug">
                Hornea cualquier efecto en fotogramas independientes para pintar píxeles, borrar, seleccionar, mover y transformar frame a frame.
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={onOpenManualEditor}
                  className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-[11px] cursor-pointer"
                >
                  {frameByFrameActive ? 'Editor Manual Activo' : 'Abrir Editor Manual'}
                </button>
                {hasEditableFrames && (
                  <>
                    <button
                      type="button"
                      onClick={onInterpolateSequence}
                      className="px-2.5 py-1.5 rounded-lg border border-cyan-400/50 bg-cyan-500/15 text-cyan-200 text-[11px] font-semibold cursor-pointer"
                    >
                      Interpolar Frames
                    </button>
                    <button
                      type="button"
                      onClick={onReturnToLive}
                      className="px-2.5 py-1.5 rounded-lg border border-[#2f3b5c] bg-[#192035] text-slate-300 text-[11px] cursor-pointer"
                    >
                      Volver a Vivo
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="p-3 rounded-xl border border-[#26304a] bg-[#151a2a] flex flex-col gap-2">
              <div className="font-bold text-xs text-cyan-200 flex items-center gap-1.5">
                <Wand2 className="w-3.5 h-3.5 text-cyan-300" />
                <span>Auto-Animar Efecto Estático</span>
              </div>
              <p className="text-[10px] text-slate-400 leading-snug">
                Convierte cualquier frame o sprite estático en una secuencia animada lista para editar o exportar.
              </p>
              <div className="flex items-center gap-2 pt-1">
                <select
                  value={autoMode}
                  onChange={(e) => setAutoMode(e.target.value as StaticFxAnimMode)}
                  className="h-8 px-2 rounded bg-[#101421] border border-[#2a3450] text-[11px] flex-1"
                >
                  <option value="pulse">Pulso energético</option>
                  <option value="expand">Expansión de impacto</option>
                  <option value="scroll_up">Flujo ascendente (llama/humo)</option>
                  <option value="jitter">Vibración eléctrica</option>
                  <option value="dissolve">Disolución progresiva</option>
                </select>
                <button
                  type="button"
                  onClick={() => onAutoAnimateStatic(autoMode)}
                  className="px-3 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Generar ({sequenceFrameCount}f)</span>
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {subView === 'deformers' && (
        <FxMorphologyDeformersPanel
          morphology={morphology}
          deformers={deformers}
          onChangeMorphology={onChangeMorphology}
          onChangeDeformers={onChangeDeformers}
        />
      )}

      {subView === 'smears' && (
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(
              [
                ['linear', 'Smear Lineal', 'Barrido recto de golpe o dash'],
                ['curved', 'Smear Curvo', 'Arco de espada o patada giratoria'],
                ['radial', 'Smear Radial', 'Líneas de impacto centrípetas'],
                ['multiple', 'Smear Múltiple', 'Trazos paralelos de alta velocidad'],
              ] as [FxSmearMode, string, string][]
            ).map(([m, title, sub]) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  onChangeSmearConfig({ ...smearConfig, mode: m });
                  onActivateSmearSource(title);
                }}
                className={`p-2.5 rounded-xl border text-left cursor-pointer ${
                  smearConfig.mode === m
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-100'
                    : 'bg-[#151a2a] border-[#26304a] text-slate-300 hover:bg-[#1a2135]'
                }`}
              >
                <div className="font-bold text-[11px]">{title}</div>
                <div className="text-[10px] text-slate-400 mt-0.5">{sub}</div>
              </button>
            ))}
          </div>

          <div className="p-3 rounded-xl border border-[#26304a] bg-[#151a2a] grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <StudioSlider variant="compact" label="Grosor" value={smearConfig.thickness} min={1} max={20} step={1} unit="px" onChange={(v) => onChangeSmearConfig({ ...smearConfig, thickness: v })} />
            <StudioSlider variant="compact" label="Longitud" value={smearConfig.length} min={15} max={100} step={1} unit="%" onChange={(v) => onChangeSmearConfig({ ...smearConfig, length: v })} />
            <StudioSlider variant="compact" label="Dirección" value={smearConfig.directionDeg} min={0} max={360} step={1} unit="°" onChange={(v) => onChangeSmearConfig({ ...smearConfig, directionDeg: v })} />
            <StudioSlider variant="compact" label="Curvatura" value={smearConfig.curvature} min={-100} max={100} step={1} unit="%" onChange={(v) => onChangeSmearConfig({ ...smearConfig, curvature: v })} />
            <StudioSlider variant="compact" label="Intensidad" value={smearConfig.intensity} min={10} max={100} step={1} unit="%" onChange={(v) => onChangeSmearConfig({ ...smearConfig, intensity: v })} />
            <StudioSlider variant="compact" label="Cantidad de trazos" value={smearConfig.strokeCount} min={1} max={12} step={1} onChange={(v) => onChangeSmearConfig({ ...smearConfig, strokeCount: v })} />
          </div>

          <div className="p-2.5 rounded-xl border border-[#26304a] bg-[#151a2a] flex flex-wrap items-center gap-4">
            {(['Núcleo', 'Estela', 'Borde'] as const).map((lbl, idx) => (
              <label key={lbl} className="flex items-center gap-1.5 text-[11px]">
                <input
                  type="color"
                  value={smearConfig.colors[idx]}
                  onChange={(e) => {
                    const next: [string, string, string] = [...smearConfig.colors];
                    next[idx] = e.target.value;
                    onChangeSmearConfig({ ...smearConfig, colors: next });
                  }}
                  className="w-5 h-5 cursor-pointer bg-transparent"
                />
                <span>{lbl}</span>
              </label>
            ))}
            <label className="flex items-center gap-1.5 ml-auto cursor-pointer text-[11px]">
              <input
                type="checkbox"
                checked={smearConfig.taper}
                onChange={(e) => onChangeSmearConfig({ ...smearConfig, taper: e.target.checked })}
                className="accent-cyan-400"
              />
              <span>Afinar puntas (Taper)</span>
            </label>
          </div>
        </div>
      )}
    </div>
  );
};
