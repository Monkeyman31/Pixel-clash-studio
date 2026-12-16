import React from 'react';
import {
  Activity,
  Anchor,
  Compass,
  Lock,
  Move,
  RotateCcw,
  Sparkles,
  Unlock,
  Waves,
  Wind,
  Zap,
} from 'lucide-react';
import type { FxMovementConfig } from '../types';
import {
  DEFAULT_FX_MOVEMENT,
  FX_MOVEMENT_PRESETS,
  type FxMotionIndicators,
} from '../utils/fxMovementEngine';
import { StudioSlider } from './StudioSlider';

interface FxMovementPanelProps {
  config: FxMovementConfig;
  onChange: (next: FxMovementConfig) => void;
  motionIndicators: FxMotionIndicators;
  onClearSourceTurbulence?: () => void;
  hasSourceMotion?: boolean;
  onSyncSeed?: () => void;
}

export const FxMovementPanel: React.FC<FxMovementPanelProps> = ({
  config,
  onChange,
  motionIndicators,
  onClearSourceTurbulence,
  hasSourceMotion = false,
  onSyncSeed,
}) => {
  const locked = config.lockMovement;

  const update = <K extends keyof FxMovementConfig>(
    key: K,
    value: FxMovementConfig[K]
  ) => {
    onChange({
      ...config,
      [key]: value,
    });
  };

  return (
    <div className="space-y-3 pb-4">
      {/* Header & Master Lock */}
      <div
        className={`rounded-lg border p-3 transition-colors ${
          locked
            ? 'border-amber-400/50 bg-amber-950/20'
            : 'border-white/10 bg-[#181822]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Move className="h-4 w-4 text-sky-400" />
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-100">
                Control Explícito de Movimiento
              </h3>
              <p className="text-[11px] text-zinc-400">
                Universal para todos los efectos. Ningún desplazamiento oculto sin control directo.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {onSyncSeed && (
              <button
                type="button"
                onClick={onSyncSeed}
                className="inline-flex items-center gap-1 rounded border border-white/15 bg-white/5 px-2 py-1 text-[11px] font-medium text-zinc-200 hover:bg-white/10 whitespace-nowrap shrink-0"
                title="Cambiar semilla de aleatoriedad del movimiento"
              >
                <Sparkles className="h-3 w-3 text-sky-400" />
                Semilla #{config.seed}
              </button>
            )}
            <button
              type="button"
              onClick={() => onChange({ ...DEFAULT_FX_MOVEMENT })}
              className="inline-flex items-center gap-1 rounded border border-white/15 bg-white/5 px-2 py-1 text-[11px] font-medium text-zinc-200 hover:bg-white/10 whitespace-nowrap shrink-0"
              title="Restablecer todos los parámetros de movimiento"
            >
              <RotateCcw className="h-3 w-3" />
              Reiniciar
            </button>
          </div>
        </div>

        {/* Master Checkboxes */}
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label
            className={`flex cursor-pointer items-start gap-2.5 rounded border p-2.5 transition-colors ${
              locked
                ? 'border-amber-400/60 bg-amber-500/15 text-amber-100'
                : 'border-white/10 bg-black/25 text-zinc-200 hover:border-white/25'
            }`}
          >
            <input
              type="checkbox"
              checked={config.lockMovement}
              onChange={(e) => update('lockMovement', e.target.checked)}
              className="mt-0.5 h-3.5 w-3.5 accent-amber-400"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                {locked ? (
                  <Lock className="h-3.5 w-3.5 text-amber-300" />
                ) : (
                  <Unlock className="h-3.5 w-3.5 text-zinc-400" />
                )}
                <span>Bloquear Movimiento</span>
              </div>
              <p className="mt-0.5 text-[10px] leading-tight text-zinc-400">
                Impide flotar, oscilar, temblar, aplicar turbulencia o desplazarse entre fotogramas.
              </p>
            </div>
          </label>

          <label
            className={`flex cursor-pointer items-start gap-2.5 rounded border p-2.5 transition-colors ${
              config.stabilizeCenter
                ? 'border-emerald-400/50 bg-emerald-500/10 text-emerald-100'
                : 'border-white/10 bg-black/25 text-zinc-200 hover:border-white/25'
            }`}
          >
            <input
              type="checkbox"
              checked={config.stabilizeCenter || locked}
              disabled={locked}
              onChange={(e) => update('stabilizeCenter', e.target.checked)}
              className="mt-0.5 h-3.5 w-3.5 accent-emerald-400"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <Anchor className="h-3.5 w-3.5 text-emerald-400" />
                <span>Estabilizar Centro</span>
              </div>
              <p className="mt-0.5 text-[10px] leading-tight text-zinc-400">
                Ancla el centro de masa en todos los frames para anular subidas/bajadas automáticas.
              </p>
            </div>
          </label>
        </div>

        {/* Traceability & Active State Readout */}
        <div className="mt-2.5 rounded border border-white/10 bg-black/30 p-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              Estado Detectado en Previsualización
            </span>
            {hasSourceMotion && !locked && onClearSourceTurbulence && (
              <button
                type="button"
                onClick={onClearSourceTurbulence}
                className="rounded border border-rose-400/35 bg-rose-500/10 px-2 py-0.5 text-[10px] font-medium text-rose-200 hover:bg-rose-500/20 whitespace-nowrap shrink-0"
                title="Anular flujo, vibración y turbulencia en los deformadores y fluidos de origen"
              >
                Limpiar Movimiento de Origen
              </button>
            )}
          </div>

          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {motionIndicators.activeBadges.length === 0 ? (
              <span className="rounded border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] text-zinc-400">
                Sin movimiento adicional activo
              </span>
            ) : (
              motionIndicators.activeBadges.map((b) => (
                <span
                  key={b.key}
                  className={`rounded border px-2 py-0.5 text-[10px] font-medium ${
                    b.key === 'locked'
                      ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                      : b.key === 'stabilized'
                      ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                      : 'border-sky-400/40 bg-sky-500/15 text-sky-200'
                  }`}
                >
                  {b.label}
                </span>
              ))
            )}
          </div>

          {motionIndicators.sourceOrigins.length > 0 && (
            <div className="mt-1.5 text-[10px] text-zinc-400">
              Origen: {motionIndicators.sourceOrigins.join(' · ')}
            </div>
          )}
        </div>
      </div>

      {/* Presets */}
      <div className="rounded-lg border border-white/10 bg-[#181822] p-3">
        <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-300">
          Perfiles Rápidos de Movimiento
        </div>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {FX_MOVEMENT_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() =>
                onChange({
                  ...preset.config,
                  seed: config.seed,
                })
              }
              title={preset.description}
              className="rounded border border-white/10 bg-black/25 px-2 py-1.5 text-left transition-colors hover:border-sky-400/40 hover:bg-sky-500/10"
            >
              <div className="truncate text-[11px] font-medium text-zinc-100">
                {preset.name}
              </div>
              <div className="line-clamp-1 text-[9px] text-zinc-400">
                {preset.description}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* 1. Directional & Spatial Axes */}
      <div
        className={`rounded-lg border border-white/10 bg-[#181822] p-3 transition-opacity ${
          locked ? 'opacity-50 pointer-events-none' : ''
        }`}
      >
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Compass className="h-3.5 w-3.5 text-sky-400" />
            <span className="text-xs font-semibold text-zinc-100">
              Desplazamiento Direccional y Espacial
            </span>
          </div>
          <span className="text-[10px] text-zinc-400">0 = neutro</span>
        </div>

        <div className="space-y-2">
          <StudioSlider
            variant="compact"
            label="Movimiento Vertical"
            value={config.vertical}
            min={-100}
            max={100}
            step={1}
            unit="%"
            defaultValue={0}
            disabled={locked}
            onChange={(v) => update('vertical', v)}
          />
          <StudioSlider
            variant="compact"
            label="Movimiento Horizontal"
            value={config.horizontal}
            min={-100}
            max={100}
            step={1}
            unit="%"
            defaultValue={0}
            disabled={locked}
            onChange={(v) => update('horizontal', v)}
          />
          <StudioSlider
            variant="compact"
            label="Movimiento Radial"
            value={config.radial}
            min={-100}
            max={100}
            step={1}
            unit="%"
            defaultValue={0}
            disabled={locked}
            onChange={(v) => update('radial', v)}
          />
          <StudioSlider
            variant="compact"
            label="Movimiento Orbital"
            value={config.orbital}
            min={-100}
            max={100}
            step={1}
            unit="%"
            defaultValue={0}
            disabled={locked}
            onChange={(v) => update('orbital', v)}
          />
          <StudioSlider
            variant="compact"
            label="Movimiento Aleatorio"
            value={config.random}
            min={0}
            max={100}
            step={1}
            unit="%"
            defaultValue={0}
            disabled={locked}
            onChange={(v) => update('random', v)}
          />
        </div>
      </div>

      {/* 2. Oscilación */}
      <div
        className={`rounded-lg border p-3 transition-colors ${
          locked
            ? 'border-white/10 bg-[#181822] opacity-50 pointer-events-none'
            : config.oscillationEnabled
            ? 'border-sky-400/40 bg-sky-950/15'
            : 'border-white/10 bg-[#181822]'
        }`}
      >
        <label className="flex cursor-pointer items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={config.oscillationEnabled}
              disabled={locked}
              onChange={(e) => update('oscillationEnabled', e.target.checked)}
              className="h-3.5 w-3.5 accent-sky-400"
            />
            <Activity className="h-3.5 w-3.5 text-sky-400" />
            <span className="text-xs font-semibold text-zinc-100">
              Oscilación
            </span>
          </div>
          <span className="text-[10px] text-zinc-400">
            {config.oscillationEnabled ? 'Activa' : 'Inactiva'}
          </span>
        </label>

        {config.oscillationEnabled ? (
          <div className="mt-2.5 space-y-2 border-t border-white/10 pt-2.5">
            <StudioSlider
              variant="compact"
              label="Amplitud"
              value={config.oscillationAmplitude}
              min={0}
              max={100}
              step={1}
              unit="%"
              defaultValue={28}
              disabled={locked}
              onChange={(v) => update('oscillationAmplitude', v)}
            />
            <StudioSlider
              variant="compact"
              label="Frecuencia"
              value={config.oscillationFrequency}
              min={10}
              max={400}
              step={5}
              unit="%"
              defaultValue={100}
              disabled={locked}
              onChange={(v) => update('oscillationFrequency', v)}
            />
            <StudioSlider
              variant="compact"
              label="Intensidad"
              value={config.oscillationIntensity}
              min={0}
              max={100}
              step={1}
              unit="%"
              defaultValue={65}
              disabled={locked}
              onChange={(v) => update('oscillationIntensity', v)}
            />
          </div>
        ) : (
          <p className="mt-1.5 text-[10px] text-zinc-500">
            Activa la casilla Oscilación para controlar Amplitud, Frecuencia e Intensidad.
          </p>
        )}
      </div>

      {/* 3. Efecto Flotante */}
      <div
        className={`rounded-lg border p-3 transition-colors ${
          locked
            ? 'border-white/10 bg-[#181822] opacity-50 pointer-events-none'
            : config.floatEnabled
            ? 'border-cyan-400/40 bg-cyan-950/15'
            : 'border-white/10 bg-[#181822]'
        }`}
      >
        <label className="flex cursor-pointer items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={config.floatEnabled}
              disabled={locked}
              onChange={(e) => update('floatEnabled', e.target.checked)}
              className="h-3.5 w-3.5 accent-cyan-400"
            />
            <Waves className="h-3.5 w-3.5 text-cyan-400" />
            <span className="text-xs font-semibold text-zinc-100">
              Flotación
            </span>
          </div>
          <span className="text-[10px] text-zinc-400">
            {config.floatEnabled ? 'Activa' : 'Inactiva'}
          </span>
        </label>

        {config.floatEnabled ? (
          <div className="mt-2.5 space-y-2 border-t border-white/10 pt-2.5">
            <StudioSlider
              variant="compact"
              label="Altura"
              value={config.floatHeight}
              min={0}
              max={100}
              step={1}
              unit="%"
              defaultValue={28}
              disabled={locked}
              onChange={(v) => update('floatHeight', v)}
            />
            <StudioSlider
              variant="compact"
              label="Velocidad"
              value={config.floatSpeed}
              min={10}
              max={400}
              step={5}
              unit="%"
              defaultValue={100}
              disabled={locked}
              onChange={(v) => update('floatSpeed', v)}
            />
            <StudioSlider
              variant="compact"
              label="Ciclo"
              value={config.floatCycle}
              min={0}
              max={360}
              step={5}
              unit="°"
              defaultValue={0}
              disabled={locked}
              onChange={(v) => update('floatCycle', v)}
            />
          </div>
        ) : (
          <p className="mt-1.5 text-[10px] text-zinc-500">
            Activa Flotación para ajustar Altura, Velocidad y Ciclo de levitación.
          </p>
        )}
      </div>

      {/* 4. Temblor */}
      <div
        className={`rounded-lg border p-3 transition-colors ${
          locked
            ? 'border-white/10 bg-[#181822] opacity-50 pointer-events-none'
            : config.tremorEnabled
            ? 'border-amber-400/40 bg-amber-950/15'
            : 'border-white/10 bg-[#181822]'
        }`}
      >
        <label className="flex cursor-pointer items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={config.tremorEnabled}
              disabled={locked}
              onChange={(e) => update('tremorEnabled', e.target.checked)}
              className="h-3.5 w-3.5 accent-amber-400"
            />
            <Zap className="h-3.5 w-3.5 text-amber-400" />
            <span className="text-xs font-semibold text-zinc-100">
              Temblor
            </span>
          </div>
          <span className="text-[10px] text-zinc-400">
            {config.tremorEnabled ? 'Activo' : 'Inactivo'}
          </span>
        </label>

        {config.tremorEnabled ? (
          <div className="mt-2.5 space-y-2 border-t border-white/10 pt-2.5">
            <StudioSlider
              variant="compact"
              label="Fuerza"
              value={config.tremorStrength}
              min={0}
              max={100}
              step={1}
              unit="%"
              defaultValue={24}
              disabled={locked}
              onChange={(v) => update('tremorStrength', v)}
            />
            <StudioSlider
              variant="compact"
              label="Dirección (0° = Omni)"
              value={config.tremorDirectionDeg}
              min={0}
              max={360}
              step={5}
              unit="°"
              defaultValue={0}
              disabled={locked}
              onChange={(v) => update('tremorDirectionDeg', v)}
            />
            <StudioSlider
              variant="compact"
              label="Velocidad"
              value={config.tremorSpeed}
              min={10}
              max={400}
              step={5}
              unit="%"
              defaultValue={200}
              disabled={locked}
              onChange={(v) => update('tremorSpeed', v)}
            />
          </div>
        ) : (
          <p className="mt-1.5 text-[10px] text-zinc-500">
            Activa Temblor para ajustar Fuerza, Dirección y Velocidad de vibración.
          </p>
        )}
      </div>

      {/* 5. Turbulencia */}
      <div
        className={`rounded-lg border p-3 transition-colors ${
          locked
            ? 'border-white/10 bg-[#181822] opacity-50 pointer-events-none'
            : config.turbulenceEnabled
            ? 'border-violet-400/40 bg-violet-950/15'
            : 'border-white/10 bg-[#181822]'
        }`}
      >
        <label className="flex cursor-pointer items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={config.turbulenceEnabled}
              disabled={locked}
              onChange={(e) => update('turbulenceEnabled', e.target.checked)}
              className="h-3.5 w-3.5 accent-violet-400"
            />
            <Wind className="h-3.5 w-3.5 text-violet-400" />
            <span className="text-xs font-semibold text-zinc-100">
              Turbulencia
            </span>
          </div>
          <span className="text-[10px] text-zinc-400">
            {config.turbulenceEnabled ? 'Activa' : 'Inactiva'}
          </span>
        </label>

        {config.turbulenceEnabled ? (
          <div className="mt-2.5 space-y-2 border-t border-white/10 pt-2.5">
            <StudioSlider
              variant="compact"
              label="Intensidad"
              value={config.turbulenceIntensity}
              min={0}
              max={100}
              step={1}
              unit="%"
              defaultValue={32}
              disabled={locked}
              onChange={(v) => update('turbulenceIntensity', v)}
            />
            <StudioSlider
              variant="compact"
              label="Escala"
              value={config.turbulenceScale}
              min={10}
              max={200}
              step={5}
              unit="%"
              defaultValue={100}
              disabled={locked}
              onChange={(v) => update('turbulenceScale', v)}
            />
            <StudioSlider
              variant="compact"
              label="Influencia"
              value={config.turbulenceInfluence}
              min={0}
              max={100}
              step={1}
              unit="%"
              defaultValue={65}
              disabled={locked}
              onChange={(v) => update('turbulenceInfluence', v)}
            />
          </div>
        ) : (
          <p className="mt-1.5 text-[10px] text-zinc-500">
            Activa Turbulencia para controlar Intensidad, Escala e Influencia espacial.
          </p>
        )}
      </div>
    </div>
  );
};
