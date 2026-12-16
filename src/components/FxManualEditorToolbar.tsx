import React from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Circle,
  Eraser,
  Film,
  FlipHorizontal2,
  FlipVertical2,
  Lasso,
  Maximize2,
  Minimize2,
  Move,
  PaintBucket,
  Palette,
  Pencil,
  Pipette,
  Redo2,
  RotateCcw,
  RotateCw,
  Scaling,
  Square,
  Undo2,
  X,
} from 'lucide-react';
import { FxFillMode, FxManualToolId } from '../types';
import { FxManualSelection, FxTransformAction } from '../utils/fxManualToolsEngine';
import { StudioSlider } from './StudioSlider';

interface FxManualEditorToolbarProps {
  active: boolean;
  tool: FxManualToolId;
  paintColor: string;
  paintSize: number;
  fillMode: FxFillMode;
  fillTolerance: number;
  selection: FxManualSelection | null;
  quickSwatches: string[];
  canUndo: boolean;
  canRedo: boolean;
  safeFrameIdx: number;
  totalFrames: number;
  fxCanvasW: number;
  fxCanvasH: number;
  onToggleActive: () => void;
  onSelectTool: (tool: FxManualToolId) => void;
  onChangeColor: (color: string) => void;
  onChangeSize: (size: number) => void;
  onChangeFillMode: (mode: FxFillMode) => void;
  onChangeFillTolerance: (tol: number) => void;
  onClearSelection: () => void;
  onTransformAction: (action: FxTransformAction) => void;
  onUndo: () => void;
  onRedo: () => void;
  onAddBlankFrame: () => void;
  onDuplicateFrame: () => void;
  onInterpolateFrame: () => void;
  onClearFrame: () => void;
  onDeleteFrame: () => void;
  onReturnToLive: () => void;
}

const TOOL_BUTTONS: {
  id: FxManualToolId;
  label: string;
  icon: React.ReactNode;
}[] = [
  { id: 'pencil', label: 'Lápiz', icon: <Pencil className="w-3 h-3" /> },
  { id: 'eraser', label: 'Borrador', icon: <Eraser className="w-3 h-3" /> },
  { id: 'fill', label: 'Relleno', icon: <PaintBucket className="w-3 h-3" /> },
  { id: 'color', label: 'Selector color', icon: <Palette className="w-3 h-3" /> },
  { id: 'eyedropper', label: 'Cuentagotas', icon: <Pipette className="w-3 h-3" /> },
  { id: 'select_rect', label: 'Sel. Rect', icon: <Square className="w-3 h-3" /> },
  { id: 'select_ellipse', label: 'Sel. Elipse', icon: <Circle className="w-3 h-3" /> },
  { id: 'lasso', label: 'Lazo', icon: <Lasso className="w-3 h-3" /> },
  { id: 'move', label: 'Mover', icon: <Move className="w-3 h-3" /> },
  { id: 'transform', label: 'Transformar', icon: <Scaling className="w-3 h-3" /> },
];

const FILL_MODES: { id: FxFillMode; label: string; desc: string }[] = [
  { id: 'normal', label: 'Normal', desc: 'Relleno exacto en región contigua' },
  { id: 'tolerance', label: 'Por tolerancia', desc: 'Agrupa tonos similares cercanos' },
  { id: 'by_color', label: 'Por color', desc: 'Reemplaza un color en todo el lienzo' },
  { id: 'contiguous', label: 'Contiguo', desc: 'Respeta bordes cerrados con tolerancia suave' },
  { id: 'global', label: 'Global', desc: 'Aplica a todas las islas coincidentes' },
];

export const FxManualEditorToolbar: React.FC<FxManualEditorToolbarProps> = ({
  active,
  tool,
  paintColor,
  paintSize,
  fillMode,
  fillTolerance,
  selection,
  quickSwatches,
  canUndo,
  canRedo,
  safeFrameIdx,
  totalFrames,
  onToggleActive,
  onSelectTool,
  onChangeColor,
  onChangeSize,
  onChangeFillMode,
  onChangeFillTolerance,
  onClearSelection,
  onTransformAction,
  onUndo,
  onRedo,
  onAddBlankFrame,
  onDuplicateFrame,
  onInterpolateFrame,
  onClearFrame,
  onDeleteFrame,
  onReturnToLive,
}) => {
  return (
    <div className="p-2.5 rounded-xl border border-[#242d45] bg-[#131826] flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-mono uppercase tracking-wider font-semibold text-amber-300 flex items-center gap-1">
          <Film className="w-3 h-3" />
          <span>Editor Manual FX ({safeFrameIdx + 1}/{totalFrames})</span>
        </span>
        <div className="flex items-center gap-1">
          {active && (
            <>
              <button
                type="button"
                disabled={!canUndo}
                onClick={onUndo}
                title="Deshacer edición manual"
                className="p-1 rounded bg-[#1b2236] border border-[#2d3855] text-slate-300 disabled:opacity-35 hover:text-white cursor-pointer"
              >
                <Undo2 className="w-3 h-3" />
              </button>
              <button
                type="button"
                disabled={!canRedo}
                onClick={onRedo}
                title="Rehacer edición manual"
                className="p-1 rounded bg-[#1b2236] border border-[#2d3855] text-slate-300 disabled:opacity-35 hover:text-white cursor-pointer"
              >
                <Redo2 className="w-3 h-3" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onToggleActive}
            title={
              active
                ? 'Cerrar editor manual manteniendo tus ediciones y herramientas'
                : 'Abrir editor manual de píxeles en el frame actual'
            }
            className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
              active
                ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                : 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/50 hover:bg-cyan-500/30'
            }`}
          >
            {active ? 'Cerrar Editor ✓' : 'Abrir Editor Manual'}
          </button>
        </div>
      </div>

      {/* 10 Core Drawing & Selection Tools (always accessible for 1-click manual editing) */}
      <div className="grid grid-cols-2 sm:grid-cols-2 gap-1">
        {TOOL_BUTTONS.map((btn) => {
          const isSel = active && tool === btn.id;
          return (
            <button
              key={btn.id}
              type="button"
              onClick={() => onSelectTool(btn.id)}
              className={`px-2 py-1 rounded text-[10px] flex items-center gap-1.5 border cursor-pointer transition-colors ${
                isSel
                  ? 'bg-cyan-400 text-slate-950 border-cyan-300 font-bold'
                  : 'bg-[#1a2135] border-[#28334f] text-slate-200 hover:bg-[#232c45]'
              }`}
            >
              {btn.icon}
              <span className="truncate">{btn.label}</span>
            </button>
          );
        })}
      </div>

      {active && (
        <>
          {/* Active Color, Quick Swatches & Brush Size */}
          <div className="p-2 rounded-lg border border-[#222b42] bg-[#0e1320] flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-1.5 text-[10px] text-slate-300 cursor-pointer">
                <input
                  type="color"
                  value={paintColor}
                  onChange={(e) => onChangeColor(e.target.value)}
                  className="w-6 h-6 rounded border border-[#2e3a57] bg-transparent cursor-pointer"
                  title="Color activo del Editor Manual FX"
                />
                <span className="font-mono uppercase">{paintColor}</span>
              </label>

              <div className="flex items-center gap-0.5">
                <span className="text-[9px] font-mono text-slate-400 mr-1">Tam:</span>
                {[1, 2, 3, 5].map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => onChangeSize(sz)}
                    className={`w-5 h-5 rounded text-[9px] font-mono cursor-pointer ${
                      paintSize === sz ? 'bg-amber-400 text-slate-950 font-bold' : 'bg-[#1c2336] text-slate-400'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </div>

            {quickSwatches.length > 0 && (
              <div className="flex items-center gap-1 flex-wrap pt-0.5">
                {quickSwatches.slice(0, 12).map((sw) => (
                  <button
                    key={sw}
                    type="button"
                    onClick={() => onChangeColor(sw)}
                    title={sw}
                    className={`w-4 h-4 rounded-xs border cursor-pointer ${
                      paintColor.toLowerCase() === sw.toLowerCase()
                        ? 'border-white scale-110'
                        : 'border-white/25'
                    }`}
                    style={{ backgroundColor: sw }}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Fill Sub-Panel when Relleno is active */}
          {tool === 'fill' && (
            <div className="p-2 rounded-lg border border-cyan-500/35 bg-cyan-500/10 flex flex-col gap-1.5">
              <div className="text-[10px] font-bold text-cyan-200">Modos de Relleno</div>
              <div className="flex flex-wrap gap-1">
                {FILL_MODES.map((fm) => (
                  <button
                    key={fm.id}
                    type="button"
                    title={fm.desc}
                    onClick={() => onChangeFillMode(fm.id)}
                    className={`px-1.5 py-0.5 rounded text-[10px] border cursor-pointer ${
                      fillMode === fm.id
                        ? 'bg-cyan-400 text-slate-950 border-cyan-300 font-bold'
                        : 'bg-[#151c2e] border-[#28334f] text-slate-300'
                    }`}
                  >
                    {fm.label}
                  </button>
                ))}
              </div>
              {fillMode !== 'normal' && (
                <StudioSlider
                  variant="compact"
                  label="Tolerancia"
                  value={fillTolerance}
                  min={0}
                  max={85}
                  step={1}
                  unit="%"
                  onChange={onChangeFillTolerance}
                />
              )}
            </div>
          )}

          {/* Selection Status Badge + Quick Deselect */}
          {selection?.active && (
            <div className="px-2 py-1 rounded-lg border border-sky-400/45 bg-sky-500/10 flex items-center justify-between text-[10px]">
              <span className="font-mono text-sky-200 tabular-nums">
                Selección {selection.kind}: {selection.bounds.maxX - selection.bounds.minX + 1}×
                {selection.bounds.maxY - selection.bounds.minY + 1}px
              </span>
              <button
                type="button"
                onClick={onClearSelection}
                className="px-1.5 py-0.5 rounded bg-sky-500/20 hover:bg-sky-500/35 text-sky-100 flex items-center gap-0.5 cursor-pointer"
              >
                <X className="w-2.5 h-2.5" /> Quitar
              </button>
            </div>
          )}

          {/* Transform & Nudge Panel when Transformar or Mover is active */}
          {(tool === 'transform' || tool === 'move') && (
            <div className="p-2 rounded-lg border border-purple-500/35 bg-purple-500/10 flex flex-col gap-1.5">
              <div className="text-[10px] font-bold text-purple-200">
                {selection?.active ? 'Transformar / Mover Selección' : 'Transformar / Mover Frame'}
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => onTransformAction('flip_h')}
                  className="px-1.5 py-1 rounded bg-[#1a2236] border border-[#2d3855] text-[10px] text-slate-200 flex items-center gap-1 cursor-pointer hover:border-purple-400"
                >
                  <FlipHorizontal2 className="w-3 h-3" /> Voltear H
                </button>
                <button
                  type="button"
                  onClick={() => onTransformAction('flip_v')}
                  className="px-1.5 py-1 rounded bg-[#1a2236] border border-[#2d3855] text-[10px] text-slate-200 flex items-center gap-1 cursor-pointer hover:border-purple-400"
                >
                  <FlipVertical2 className="w-3 h-3" /> Voltear V
                </button>
                <button
                  type="button"
                  onClick={() => onTransformAction('rotate_ccw')}
                  className="px-1.5 py-1 rounded bg-[#1a2236] border border-[#2d3855] text-[10px] text-slate-200 flex items-center gap-1 cursor-pointer hover:border-purple-400"
                >
                  <RotateCcw className="w-3 h-3" /> -90°
                </button>
                <button
                  type="button"
                  onClick={() => onTransformAction('rotate_cw')}
                  className="px-1.5 py-1 rounded bg-[#1a2236] border border-[#2d3855] text-[10px] text-slate-200 flex items-center gap-1 cursor-pointer hover:border-purple-400"
                >
                  <RotateCw className="w-3 h-3" /> +90°
                </button>
                <button
                  type="button"
                  onClick={() => onTransformAction('rotate_180')}
                  className="px-1.5 py-1 rounded bg-[#1a2236] border border-[#2d3855] text-[10px] text-slate-200 cursor-pointer hover:border-purple-400"
                >
                  180°
                </button>
                <button
                  type="button"
                  onClick={() => onTransformAction('scale_down')}
                  title="Reducir escala"
                  className="px-1.5 py-1 rounded bg-[#1a2236] border border-[#2d3855] text-[10px] text-slate-200 flex items-center gap-0.5 cursor-pointer hover:border-purple-400"
                >
                  <Minimize2 className="w-3 h-3" /> -Esc
                </button>
                <button
                  type="button"
                  onClick={() => onTransformAction('scale_up')}
                  title="Aumentar escala"
                  className="px-1.5 py-1 rounded bg-[#1a2236] border border-[#2d3855] text-[10px] text-slate-200 flex items-center gap-0.5 cursor-pointer hover:border-purple-400"
                >
                  <Maximize2 className="w-3 h-3" /> +Esc
                </button>
              </div>
              <div className="flex items-center gap-1 pt-0.5">
                <span className="text-[9px] font-mono text-slate-400 mr-1">Mover 1px:</span>
                <button type="button" onClick={() => onTransformAction('nudge_left')} className="p-1 rounded bg-[#1a2236] border border-[#2d3855] text-slate-200 cursor-pointer hover:border-cyan-400"><ArrowLeft className="w-3 h-3" /></button>
                <button type="button" onClick={() => onTransformAction('nudge_up')} className="p-1 rounded bg-[#1a2236] border border-[#2d3855] text-slate-200 cursor-pointer hover:border-cyan-400"><ArrowUp className="w-3 h-3" /></button>
                <button type="button" onClick={() => onTransformAction('nudge_down')} className="p-1 rounded bg-[#1a2236] border border-[#2d3855] text-slate-200 cursor-pointer hover:border-cyan-400"><ArrowDown className="w-3 h-3" /></button>
                <button type="button" onClick={() => onTransformAction('nudge_right')} className="p-1 rounded bg-[#1a2236] border border-[#2d3855] text-slate-200 cursor-pointer hover:border-cyan-400"><ArrowRight className="w-3 h-3" /></button>
              </div>
            </div>
          )}

          {/* Frame Sequence Edit Actions */}
          <div className="grid grid-cols-3 gap-1 text-[10px]">
            <button
              type="button"
              onClick={onAddBlankFrame}
              className="px-1.5 py-1 rounded bg-[#1b2236] hover:bg-[#252f49] border border-[#2d3855] text-slate-200 cursor-pointer"
            >
              + Frame Blanco
            </button>
            <button
              type="button"
              onClick={onDuplicateFrame}
              className="px-1.5 py-1 rounded bg-[#1b2236] hover:bg-[#252f49] border border-[#2d3855] text-slate-200 cursor-pointer"
            >
              Duplicar Frame
            </button>
            <button
              type="button"
              onClick={onInterpolateFrame}
              className="px-1.5 py-1 rounded bg-[#1b2236] hover:bg-[#252f49] border border-[#2d3855] text-cyan-200 cursor-pointer"
            >
              Interpolar →
            </button>
            <button
              type="button"
              onClick={onClearFrame}
              className="px-1.5 py-1 rounded bg-[#1b2236] hover:bg-[#252f49] border border-[#2d3855] text-slate-300 cursor-pointer"
            >
              Limpiar Frame
            </button>
            <button
              type="button"
              disabled={totalFrames <= 1}
              onClick={onDeleteFrame}
              className="px-1.5 py-1 rounded bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-200 disabled:opacity-40 cursor-pointer"
            >
              Borrar Frame
            </button>
            <button
              type="button"
              onClick={onReturnToLive}
              className="px-1.5 py-1 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-200 cursor-pointer"
            >
              Volver a Vivo
            </button>
          </div>
        </>
      )}
    </div>
  );
};
