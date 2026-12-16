import React, { useEffect, useState } from 'react';
import { Compass, Layers, PanelRightClose, X } from 'lucide-react';
import { ProjectWorkMode } from '../types';
import { WORK_MODES_REGISTRY } from '../utils/workModesEngine';

export type WorkModePanelSwitchDecision = 'keep' | 'replace';

interface WorkModeSwitchPanelsModalProps {
  isOpen: boolean;
  fromMode: ProjectWorkMode;
  targetMode: ProjectWorkMode;
  onConfirm: (decision: WorkModePanelSwitchDecision, rememberChoice: boolean) => void;
  onCancel: () => void;
}

export const WorkModeSwitchPanelsModal: React.FC<WorkModeSwitchPanelsModalProps> = ({
  isOpen,
  fromMode,
  targetMode,
  onConfirm,
  onCancel,
}) => {
  const [decision, setDecision] = useState<WorkModePanelSwitchDecision>('replace');
  const [rememberChoice, setRememberChoice] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    setDecision('replace');
    setRememberChoice(false);
  }, [isOpen, targetMode]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onCancel]);

  if (!isOpen) return null;

  const fromDef = WORK_MODES_REGISTRY[fromMode] || WORK_MODES_REGISTRY.fighter;
  const targetDef = WORK_MODES_REGISTRY[targetMode] || WORK_MODES_REGISTRY.fighter;

  return (
    <div
      className="fixed inset-0 z-[10110] flex items-center justify-center bg-black/75 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div
        className="w-full max-w-md rounded-lg border shadow-2xl overflow-hidden"
        style={{
          backgroundColor: 'var(--studio-bg-panel, #141224)',
          borderColor: 'var(--studio-border-strong, #332e54)',
          color: 'var(--studio-text, #f1f5f9)',
        }}
      >
        <div
          className="flex items-center justify-between px-5 py-3.5 border-b"
          style={{
            backgroundColor: 'var(--studio-bg-header, #100e1d)',
            borderColor: 'var(--studio-border, #262242)',
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Compass className="w-4 h-4 shrink-0" style={{ color: targetDef.accentColor }} />
            <h2 className="text-sm font-semibold truncate">Cambio de modo detectado.</h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1 rounded hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
            style={{ color: 'var(--studio-text-muted, #94a3b8)' }}
            title="Cancelar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span style={{ color: 'var(--studio-text-muted, #94a3b8)' }}>
              {fromDef.shortLabel} →{' '}
              <strong style={{ color: 'var(--studio-text, #f1f5f9)' }}>{targetDef.label}</strong>
            </span>
            <span
              className="px-2 py-0.5 rounded text-[10px] font-mono whitespace-nowrap shrink-0"
              style={{
                backgroundColor: `color-mix(in srgb, ${targetDef.accentColor} 20%, transparent)`,
                color: targetDef.accentColor,
                border: `1px solid color-mix(in srgb, ${targetDef.accentColor} 45%, transparent)`,
              }}
            >
              {targetDef.badge}
            </span>
          </div>

          <div className="text-sm font-semibold leading-snug">
            ¿Qué desea hacer con los paneles actuales?
          </div>

          <div className="space-y-2">
            <label
              className="flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer transition-colors"
              style={{
                backgroundColor:
                  decision === 'keep'
                    ? 'var(--studio-bg-selection, rgba(251, 191, 36, 0.12))'
                    : 'var(--studio-bg-bar, #0e0c1a)',
                borderColor:
                  decision === 'keep'
                    ? 'var(--studio-accent, #fbbf24)'
                    : 'var(--studio-border, #262242)',
              }}
            >
              <input
                type="radio"
                name="workmode-switch-panels"
                checked={decision === 'keep'}
                onChange={() => setDecision('keep')}
                className="mt-0.5 shrink-0 accent-amber-400"
              />
              <div className="min-w-0">
                <div className="text-xs font-semibold flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>Conservar paneles abiertos</span>
                </div>
                <div className="text-[11px] mt-0.5" style={{ color: 'var(--studio-text-muted, #94a3b8)' }}>
                  Mantiene intactos todos los paneles y ventanas que tienes abiertos actualmente.
                </div>
              </div>
            </label>

            <label
              className="flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer transition-colors"
              style={{
                backgroundColor:
                  decision === 'replace'
                    ? 'var(--studio-bg-selection, rgba(251, 191, 36, 0.12))'
                    : 'var(--studio-bg-bar, #0e0c1a)',
                borderColor:
                  decision === 'replace'
                    ? 'var(--studio-accent, #fbbf24)'
                    : 'var(--studio-border, #262242)',
              }}
            >
              <input
                type="radio"
                name="workmode-switch-panels"
                checked={decision === 'replace'}
                onChange={() => setDecision('replace')}
                className="mt-0.5 shrink-0 accent-amber-400"
              />
              <div className="min-w-0">
                <div className="text-xs font-semibold flex items-center gap-1.5">
                  <PanelRightClose className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>Cerrar paneles actuales y abrir paneles recomendados para el nuevo modo</span>
                </div>
                <div className="text-[11px] mt-0.5" style={{ color: 'var(--studio-text-muted, #94a3b8)' }}>
                  Organiza el espacio de trabajo automáticamente con las herramientas clave de {targetDef.label}.
                </div>
              </div>
            </label>
          </div>

          <label className="flex items-center gap-2 pt-1 text-xs cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberChoice}
              onChange={(e) => setRememberChoice(e.target.checked)}
              className="accent-amber-400 shrink-0"
            />
            <span>Recordar respuesta</span>
            <span className="text-[10px]" style={{ color: 'var(--studio-text-muted, #94a3b8)' }}>
              (Editable en Interfaz → Modos de Proyecto)
            </span>
          </label>
        </div>

        <div
          className="flex items-center justify-end gap-2 px-5 py-3 border-t"
          style={{
            backgroundColor: 'var(--studio-bg-header, #100e1d)',
            borderColor: 'var(--studio-border, #262242)',
          }}
        >
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-1.5 rounded text-xs font-medium border hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            style={{
              borderColor: 'var(--studio-border-strong, #332e54)',
              color: 'var(--studio-text, #e2e8f0)',
            }}
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => onConfirm(decision, rememberChoice)}
            className="px-4 py-1.5 rounded text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            style={{
              backgroundColor: 'var(--studio-accent, #fbbf24)',
              color: 'var(--studio-accent-text, #0f172a)',
            }}
          >
            Aceptar
          </button>
        </div>
      </div>
    </div>
  );
};
