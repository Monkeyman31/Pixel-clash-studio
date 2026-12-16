import React, { useEffect, useState } from 'react';
import { Expand, Infinity as InfinityIcon, Maximize2, Minimize2, Sparkles } from 'lucide-react';
import { SmartCanvasMetrics, SmartCanvasMode } from '../types';

interface SmartCanvasBarProps {
  title?: string;
  mode: SmartCanvasMode;
  onChangeMode: (mode: SmartCanvasMode) => void;
  width: number;
  height: number;
  onChangeDimensions: (nextW: number, nextH: number) => void;
  onFitToContent?: () => void;
  metrics: SmartCanvasMetrics;
  showExtensionOverlay: boolean;
  onToggleExtensionOverlay: () => void;
  minDim?: number;
  maxDim?: number;
  unitLabel?: string;
  compact?: boolean;
}

export const SmartCanvasBar: React.FC<SmartCanvasBarProps> = ({
  title = 'Lienzo Adaptable',
  mode,
  onChangeMode,
  width,
  height,
  onChangeDimensions,
  onFitToContent,
  metrics,
  showExtensionOverlay,
  onToggleExtensionOverlay,
  minDim = 8,
  maxDim = 1024,
  unitLabel = 'px',
  compact = false,
}) => {
  const [draftW, setDraftW] = useState(String(width));
  const [draftH, setDraftH] = useState(String(height));

  useEffect(() => {
    setDraftW(String(width));
  }, [width]);

  useEffect(() => {
    setDraftH(String(height));
  }, [height]);

  const commitDim = (wStr: string, hStr: string) => {
    const parsedW = parseInt(wStr, 10);
    const parsedH = parseInt(hStr, 10);
    const nw = Number.isFinite(parsedW) ? Math.max(minDim, Math.min(maxDim, parsedW)) : width;
    const nh = Number.isFinite(parsedH) ? Math.max(minDim, Math.min(maxDim, parsedH)) : height;
    onChangeDimensions(nw, nh);
  };

  const nearLimit =
    metrics.hasContent &&
    (metrics.touchesEdge.top || metrics.touchesEdge.right || metrics.touchesEdge.bottom || metrics.touchesEdge.left);

  return (
    <div
      className={`rounded-xl border ${
        nearLimit && mode === 'fixed'
          ? 'border-amber-500/45 bg-[#161b2a]'
          : mode === 'infinite'
          ? 'border-purple-500/45 bg-[#121726]'
          : mode === 'smart'
          ? 'border-cyan-500/40 bg-[#121726]'
          : 'border-[#26304a] bg-[#121726]'
      } ${compact ? 'p-2' : 'p-2.5'} flex flex-col gap-2`}
    >
      {/* Top Row: Title + Checkboxes (Lienzo Inteligente, Lienzo Infinito) + Fit & Limits */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold text-slate-100 whitespace-nowrap shrink-0 flex items-center gap-1.5">
            <Expand className="w-3.5 h-3.5 text-cyan-300" />
            <span>{title}</span>
          </span>

          {/* Mode 1: Smart Canvas Checkbox */}
          <label
            className={`flex items-center gap-1.5 px-2 py-0.5 rounded border text-[10px] font-semibold cursor-pointer whitespace-nowrap shrink-0 select-none ${
              mode === 'smart'
                ? 'bg-cyan-500/20 border-cyan-400 text-cyan-100'
                : 'bg-[#171d2e] border-[#293452] text-slate-300 hover:text-white'
            }`}
            title="Expande automáticamente el lienzo interno si el contenido toca o supera los bordes"
          >
            <input
              type="checkbox"
              checked={mode === 'smart'}
              onChange={(e) => onChangeMode(e.target.checked ? 'smart' : 'custom')}
              className="accent-cyan-400 cursor-pointer"
            />
            <Sparkles className="w-3 h-3 text-cyan-300" />
            <span>Lienzo Inteligente</span>
          </label>

          {/* Mode 1B: Adaptive Canvas Checkbox */}
          <label
            className={`flex items-center gap-1.5 px-2 py-0.5 rounded border text-[10px] font-semibold cursor-pointer whitespace-nowrap shrink-0 select-none ${
              mode === 'adaptive'
                ? 'bg-teal-500/20 border-teal-400 text-teal-100'
                : 'bg-[#171d2e] border-[#293452] text-slate-300 hover:text-white'
            }`}
            title="Crece si el efecto se expande y se reajusta si se reduce"
          >
            <input
              type="checkbox"
              checked={mode === 'adaptive'}
              onChange={(e) => onChangeMode(e.target.checked ? 'adaptive' : 'custom')}
              className="accent-teal-400 cursor-pointer"
            />
            <span>Lienzo Adaptativo</span>
          </label>

          {/* Mode 2: Infinite Canvas Checkbox */}
          <label
            className={`flex items-center gap-1.5 px-2 py-0.5 rounded border text-[10px] font-semibold cursor-pointer whitespace-nowrap shrink-0 select-none ${
              mode === 'infinite'
                ? 'bg-purple-500/20 border-purple-400 text-purple-100'
                : 'bg-[#171d2e] border-[#293452] text-slate-300 hover:text-white'
            }`}
            title="Espacio de trabajo sin límites artificiales con crecimiento libre"
          >
            <input
              type="checkbox"
              checked={mode === 'infinite'}
              onChange={(e) => onChangeMode(e.target.checked ? 'infinite' : 'custom')}
              className="accent-purple-400 cursor-pointer"
            />
            <InfinityIcon className="w-3 h-3 text-purple-300" />
            <span>Lienzo Infinito</span>
          </label>
        </div>

        {/* Right Controls: Custom W x H + Fit to Content + Extension Overlay Toggle */}
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Mode 3: Custom Width x Height */}
          <div className="flex items-center gap-1 bg-[#0d111b] border border-[#283350] rounded px-1.5 py-0.5">
            <span className="text-[10px] text-slate-400">An:</span>
            <input
              type="number"
              min={minDim}
              max={maxDim}
              value={draftW}
              onChange={(e) => {
                setDraftW(e.target.value);
                const val = parseInt(e.target.value, 10);
                if (Number.isFinite(val) && val >= minDim && val <= maxDim) {
                  if (mode === 'fixed') onChangeMode('custom');
                  onChangeDimensions(val, height);
                }
              }}
              onBlur={() => commitDim(draftW, draftH)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitDim(draftW, draftH);
              }}
              className="w-12 bg-transparent text-[11px] font-mono tabular-nums text-cyan-200 focus:outline-none text-right"
              title="Anchura del lienzo interno"
            />
            <span className="text-[10px] text-slate-500">×</span>
            <span className="text-[10px] text-slate-400">Al:</span>
            <input
              type="number"
              min={minDim}
              max={maxDim}
              value={draftH}
              onChange={(e) => {
                setDraftH(e.target.value);
                const val = parseInt(e.target.value, 10);
                if (Number.isFinite(val) && val >= minDim && val <= maxDim) {
                  if (mode === 'fixed') onChangeMode('custom');
                  onChangeDimensions(width, val);
                }
              }}
              onBlur={() => commitDim(draftW, draftH)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitDim(draftW, draftH);
              }}
              className="w-12 bg-transparent text-[11px] font-mono tabular-nums text-cyan-200 focus:outline-none text-right"
              title="Altura del lienzo interno"
            />
            <span className="text-[9px] text-slate-500">{unitLabel}</span>
          </div>

          <button
            type="button"
            onClick={() => onChangeDimensions(Math.min(maxDim, width + 16), Math.min(maxDim, height + 16))}
            className="px-1.5 py-0.5 rounded bg-[#182035] hover:bg-[#222d4a] border border-[#2c3858] text-[10px] font-semibold text-slate-200 cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1"
            title="Expandir margen del lienzo sin deformar el contenido"
          >
            <Maximize2 className="w-3 h-3 text-cyan-300" />
            <span>+Margen</span>
          </button>

          {onFitToContent && (
            <button
              type="button"
              onClick={onFitToContent}
              className="px-2 py-0.5 rounded bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/60 text-[10px] font-semibold text-emerald-100 cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1"
              title="Detectar el tamaño real de todos los elementos y ajustar el lienzo automáticamente"
            >
              <Minimize2 className="w-3 h-3" />
              <span>Ajustar al Contenido</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleExtensionOverlay}
            className={`px-2 py-0.5 rounded border text-[10px] font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
              showExtensionOverlay
                ? 'bg-sky-500/20 border-sky-400 text-sky-100'
                : 'bg-[#171d2e] border-[#293452] text-slate-400 hover:text-slate-200'
            }`}
            title="Mostrar zona utilizada, zona libre y límites actuales sobre la vista"
          >
            Límites
          </button>
        </div>
      </div>

      {/* Bottom Row: Numerical Telemetry (Contenido / Lienzo / Espacio libre) */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono tabular-nums pt-1 border-t border-[#1e263d]">
        <div className="flex flex-wrap items-center gap-3 text-slate-300">
          <span>
            Contenido:{' '}
            <strong className="text-slate-100">
              {metrics.hasContent ? `${metrics.contentW} × ${metrics.contentH}` : '0 × 0'} {unitLabel}
            </strong>
          </span>
          <span>
            Lienzo:{' '}
            <strong className="text-cyan-300">
              {metrics.canvasW} × {metrics.canvasH} {unitLabel}
            </strong>
          </span>
          <span>
            Espacio libre:{' '}
            <strong className={metrics.freePct < 15 ? 'text-amber-300' : 'text-emerald-300'}>
              {metrics.freePct}%
            </strong>
          </span>
        </div>

        <span className="text-[10px] text-slate-400">
          {mode === 'infinite'
            ? 'Modo Infinito activo · sin límite artificial'
            : mode === 'smart'
            ? 'Auto-expansión activa al acercarse a bordes'
            : nearLimit
            ? 'Contenido cerca del límite · activa Lienzo Inteligente o +Margen'
            : 'Tamaño personalizable sin pérdida de contenido'}
        </span>
      </div>
    </div>
  );
};

interface SmartCanvasExtensionOverlayProps {
  metrics: SmartCanvasMetrics;
  visible: boolean;
  mode: SmartCanvasMode;
}

/**
 * Pure visual overlay rendering Zona Utilizada (content bbox), Zona Libre, and Límites Actuales
 * inside any scaled canvas preview container.
 */
export const SmartCanvasExtensionOverlay: React.FC<SmartCanvasExtensionOverlayProps> = ({
  metrics,
  visible,
  mode,
}) => {
  if (!visible) return null;

  const cw = Math.max(1, metrics.canvasW);
  const ch = Math.max(1, metrics.canvasH);
  const leftPct = Math.max(0, Math.min(100, (metrics.contentX / cw) * 100));
  const topPct = Math.max(0, Math.min(100, (metrics.contentY / ch) * 100));
  const widthPct = Math.max(0, Math.min(100 - leftPct, (metrics.contentW / cw) * 100));
  const heightPct = Math.max(0, Math.min(100 - topPct, (metrics.contentH / ch) * 100));

  return (
    <div className="absolute inset-0 pointer-events-none select-none overflow-hidden">
      {/* Outer Current Canvas Boundary Frame */}
      <div
        className={`absolute inset-0 border ${
          mode === 'infinite'
            ? 'border-purple-400/75 border-dashed'
            : mode === 'smart'
            ? 'border-cyan-400/75 border-dashed'
            : 'border-amber-400/65 border-dashed'
        }`}
      />

      {/* Used Content Bounding Box */}
      {metrics.hasContent && (
        <div
          className="absolute border border-emerald-400/85 bg-emerald-400/5"
          style={{
            left: `${leftPct}%`,
            top: `${topPct}%`,
            width: `${widthPct}%`,
            height: `${heightPct}%`,
          }}
        >
          <span className="absolute -top-4 left-0 px-1 py-0 bg-[#090d16]/90 text-[8px] font-mono text-emerald-300 border border-emerald-500/40 whitespace-nowrap">
            Zona utilizada ({metrics.contentW}×{metrics.contentH})
          </span>
        </div>
      )}

      {/* Corner Free Space / Mode Tag */}
      <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-[#090d16]/85 border border-white/10 text-[8px] font-mono text-slate-300">
        Zona libre: {metrics.freePct}% · Límites {metrics.canvasW}×{metrics.canvasH}
      </span>
    </div>
  );
};
