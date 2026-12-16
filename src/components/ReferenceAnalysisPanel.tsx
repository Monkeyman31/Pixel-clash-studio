import React, { useEffect, useRef, useState } from 'react';
import {
  Film,
  Grid,
  Image as ImageIcon,
  Layers,
  Maximize2,
  Minimize2,
  RefreshCw,
  Scissors,
  Trash2,
  Upload,
} from 'lucide-react';
import { MotionReferenceSourceMode, ReferenceAnalysisLayerCommitPayload } from '../types';
import {
  ImportedReferenceSession,
  importMotionReferenceFiles,
} from '../utils/referenceAnalysisEngine';
import { ReferenceTimelineStrip } from './ReferenceTimelineStrip';
import { SpritesheetPrepEditor } from './SpritesheetPrepEditor';
import { StudioTopLayerPortal } from './StudioTopLayer';

export interface ReferenceAnalysisPanelProps {
  refSession: ImportedReferenceSession | null;
  onChangeRefSession: (next: ImportedReferenceSession | null) => void;
  activeRefIndex: number;
  onChangeActiveRefIndex: (idx: number) => void;
  canvasWidth?: number;
  canvasHeight?: number;
  onCommitAnalysisLayers?: (payload: ReferenceAnalysisLayerCommitPayload) => void;
  onSendToReferenceLayer?: (session: ImportedReferenceSession) => void;
  onStudioNotify?: (msg: string) => void;
}

const MODE_LABELS: Record<MotionReferenceSourceMode, string> = {
  single_frame: 'Imagen Única',
  spritesheet: 'Sprite Sheet',
  gif: 'GIF / WEBP Animado',
  png_sequence: 'Secuencia',
};

export const ReferenceAnalysisPanel: React.FC<ReferenceAnalysisPanelProps> = ({
  refSession,
  onChangeRefSession,
  activeRefIndex,
  onChangeActiveRefIndex,
  onSendToReferenceLayer,
  onStudioNotify,
}) => {
  const [importMode, setImportMode] = useState<MotionReferenceSourceMode>('single_frame');
  const [viewMode, setViewMode] = useState<'prep' | 'preview'>('preview');
  const [isPlayingRef, setIsPlayingRef] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isExpandedModal, setIsExpandedModal] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingImportModeRef = useRef<MotionReferenceSourceMode>(importMode);

  const activeFrame =
    refSession && refSession.frames.length > 0
      ? refSession.frames[Math.max(0, Math.min(activeRefIndex, refSession.frames.length - 1))]
      : null;

  // Timeline playback loop for GIF / Sequence / Extracted Spritesheet
  useEffect(() => {
    if (!isPlayingRef || !refSession || refSession.frames.length <= 1) return;
    const cur = refSession.frames[activeRefIndex] || refSession.frames[0];
    const delay = Math.max(40, cur?.delayMs || 100);
    const timer = window.setTimeout(() => {
      onChangeActiveRefIndex((activeRefIndex + 1) % refSession.frames.length);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [isPlayingRef, refSession, activeRefIndex, onChangeActiveRefIndex]);

  const triggerFilePicker = (mode: MotionReferenceSourceMode) => {
    pendingImportModeRef.current = mode;
    setImportMode(mode);
    if (fileInputRef.current) {
      fileInputRef.current.multiple = mode === 'png_sequence';
      fileInputRef.current.click();
    }
  };

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setIsLoading(true);
    try {
      const session = await importMotionReferenceFiles(Array.from(files), pendingImportModeRef.current);
      onChangeRefSession(session);
      onChangeActiveRefIndex(0);
      setIsPlayingRef(false);

      if (session.mode === 'spritesheet') {
        setViewMode('prep');
        onStudioNotify?.(
          'Spritesheet cargado. Ajusta los fotogramas y pulsa Confirmar para crear la Capa de Referencia.'
        );
      } else {
        setViewMode('preview');
        // Direct automatic creation of Capa de Referencia / Capa de Referencia Animada
        onSendToReferenceLayer?.(session);
      }
    } catch (err) {
      onStudioNotify?.(
        err instanceof Error ? err.message : 'No se pudo cargar la referencia visual.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const panelCard: React.CSSProperties = {
    backgroundColor: 'var(--studio-bg-card)',
    borderColor: 'var(--studio-border)',
  };

  const renderPanelContent = (expanded: boolean) => (
    <div className="flex flex-col gap-2 text-[10px]">
      {/* Header Strip */}
      <div className="flex items-center justify-between gap-2 pb-1 border-b" style={{ borderColor: 'var(--studio-border)' }}>
        <div className="flex flex-col">
          <span className="text-[11px] font-bold" style={{ color: 'var(--studio-text)' }}>
            Importador de Referencias
          </span>
          <span className="text-[9px] opacity-70">
            GIF, Spritesheet, Imagen o Secuencia directo a Capa de Referencia
          </span>
        </div>
        <div className="flex items-center gap-1">
          {refSession && (
            <button
              type="button"
              onClick={() => {
                setIsPlayingRef(false);
                onChangeRefSession(null);
                onChangeActiveRefIndex(0);
              }}
              title="Limpiar referencia cargada"
              className="p-1 rounded border text-rose-400 hover:bg-rose-500/15 cursor-pointer"
              style={panelCard}
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsExpandedModal((v) => !v)}
            title={expanded ? 'Contraer' : 'Abrir ventana amplia'}
            className="p-1 rounded border hover:bg-white/5 cursor-pointer"
            style={panelCard}
          >
            {expanded ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
          </button>
        </div>
      </div>

      {/* 4 Direct Import Mode Triggers */}
      <div className="grid grid-cols-4 gap-1">
        {(
          [
            { mode: 'single_frame', label: 'Imagen', Icon: ImageIcon, tip: 'PNG/JPG/WEBP → Capa de Referencia' },
            { mode: 'spritesheet', label: 'Sheet', Icon: Grid, tip: 'Spritesheet → Recortar y enviar' },
            { mode: 'gif', label: 'GIF/Anim', Icon: Film, tip: 'GIF/WEBP → Capa de Referencia Animada' },
            { mode: 'png_sequence', label: 'Secuencia', Icon: Layers, tip: 'Varios archivos → Capa Animada' },
          ] as const
        ).map((item) => {
          const isActive = refSession?.mode === item.mode || (!refSession && importMode === item.mode);
          const Icon = item.Icon;
          return (
            <button
              key={item.mode}
              type="button"
              disabled={isLoading}
              onClick={() => triggerFilePicker(item.mode)}
              title={item.tip}
              className="py-1.5 px-1 rounded border flex flex-col items-center justify-center gap-0.5 font-semibold transition-colors cursor-pointer"
              style={{
                backgroundColor: isActive
                  ? 'color-mix(in srgb, var(--studio-accent) 20%, var(--studio-bg-card))'
                  : 'var(--studio-bg-card)',
                borderColor: isActive ? 'var(--studio-accent)' : 'var(--studio-border)',
                color: isActive ? 'var(--studio-text)' : 'var(--studio-text-muted)',
              }}
            >
              <Icon className="w-3.5 h-3.5" style={{ color: isActive ? 'var(--studio-accent)' : undefined }} />
              <span className="text-[9px]">{item.label}</span>
            </button>
          );
        })}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        multiple={importMode === 'png_sequence'}
        accept="image/png,image/webp,image/jpeg,image/jpg,image/gif"
        className="hidden"
        onChange={(e) => {
          handleFilesSelected(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Empty Drop/Load State */}
      {!refSession && (
        <button
          type="button"
          onClick={() => triggerFilePicker(importMode)}
          className="p-4 rounded-lg border border-dashed flex flex-col items-center justify-center gap-1.5 text-center hover:brightness-110 cursor-pointer"
          style={{
            borderColor: 'var(--studio-border-strong)',
            backgroundColor: 'var(--studio-bg-card)',
          }}
        >
          <Upload className="w-5 h-5 opacity-75" style={{ color: 'var(--studio-accent)' }} />
          <span className="font-semibold text-[11px]" style={{ color: 'var(--studio-text)' }}>
            {isLoading ? 'Procesando archivo...' : `Importar ${MODE_LABELS[importMode]}`}
          </span>
          <span className="text-[9px] opacity-70 max-w-[240px]">
            Al importar una imagen, GIF o secuencia se genera automáticamente su Capa de Referencia debajo de tu capa de dibujo.
          </span>
        </button>
      )}

      {/* Loaded Session: Mode Switch (Corte Sheet vs Vista Secuencia) */}
      {refSession && (
        <>
          {refSession.mode === 'spritesheet' && (refSession.rawImageDataUrl || refSession.rawImage) && (
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => setViewMode('prep')}
                className="py-1 px-2 rounded border font-semibold flex items-center justify-center gap-1 cursor-pointer"
                style={{
                  backgroundColor:
                    viewMode === 'prep' ? 'var(--studio-accent)' : 'var(--studio-bg-card)',
                  borderColor:
                    viewMode === 'prep' ? 'var(--studio-accent)' : 'var(--studio-border)',
                  color:
                    viewMode === 'prep' ? 'var(--studio-accent-text)' : 'var(--studio-text)',
                }}
              >
                <Scissors className="w-3 h-3" />
                <span>Recortar Spritesheet</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('preview')}
                className="py-1 px-2 rounded border font-semibold flex items-center justify-center gap-1 cursor-pointer"
                style={{
                  backgroundColor:
                    viewMode === 'preview' ? 'var(--studio-accent)' : 'var(--studio-bg-card)',
                  borderColor:
                    viewMode === 'preview' ? 'var(--studio-accent)' : 'var(--studio-border)',
                  color:
                    viewMode === 'preview' ? 'var(--studio-accent-text)' : 'var(--studio-text)',
                }}
              >
                <Film className="w-3 h-3" />
                <span>Secuencia ({refSession.frames.length})</span>
              </button>
            </div>
          )}

          {/* Spritesheet Slicer */}
          {viewMode === 'prep' &&
            refSession.mode === 'spritesheet' &&
            (refSession.rawImageDataUrl || refSession.rawImage) && (
              <SpritesheetPrepEditor
                session={refSession}
                onChangeSession={onChangeRefSession}
                onConfirmSprites={(updated) => {
                  const finalSession = updated || refSession;
                  onChangeRefSession(finalSession);
                  onChangeActiveRefIndex(0);
                  setViewMode('preview');
                  onSendToReferenceLayer?.(finalSession);
                }}
                onNotify={onStudioNotify}
              />
            )}

          {/* Clean Visual Reference Preview + Timeline Strip */}
          {(viewMode === 'preview' || refSession.mode !== 'spritesheet') && activeFrame && (
            <div className="flex flex-col gap-2">
              <div
                className={`rounded-lg border flex flex-col items-center justify-center relative overflow-hidden ${
                  expanded ? 'h-[300px]' : 'h-[175px]'
                }`}
                style={{
                  borderColor: 'var(--studio-border)',
                  backgroundImage:
                    'linear-gradient(45deg, #1b2030 25%, transparent 25%), linear-gradient(-45deg, #1b2030 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #1b2030 75%), linear-gradient(-45deg, transparent 75%, #1b2030 75%)',
                  backgroundSize: '12px 12px',
                  backgroundPosition: '0 0, 0 6px, 6px -6px, -6px 0px',
                  backgroundColor: '#121622',
                }}
              >
                <img
                  src={activeFrame.dataUrl}
                  alt={activeFrame.name || `Frame ${activeRefIndex + 1}`}
                  className="max-w-full max-h-full object-contain select-none p-2"
                  style={{ imageRendering: 'pixelated' }}
                />
                <div
                  className="absolute bottom-1 left-1.5 right-1.5 flex items-center justify-between px-1.5 py-0.5 rounded text-[8.5px] font-mono tabular-nums"
                  style={{ backgroundColor: 'rgba(10, 14, 24, 0.85)', color: '#cbd5e1' }}
                >
                  <span className="truncate">{MODE_LABELS[refSession.mode]} · {refSession.sourceName}</span>
                  <span className="shrink-0 ml-2">
                    {activeFrame.width}×{activeFrame.height}px · {activeRefIndex + 1}/{refSession.frames.length}
                  </span>
                </div>
              </div>

              <ReferenceTimelineStrip
                session={refSession}
                activeIndex={activeRefIndex}
                onSelectIndex={onChangeActiveRefIndex}
                onChangeSession={onChangeRefSession}
                playing={isPlayingRef}
                onTogglePlay={() => setIsPlayingRef((v) => !v)}
                onNotify={onStudioNotify}
              />

              {/* Re-sync to Reference Layer button (after editing frame order/duration) */}
              {onSendToReferenceLayer && (
                <button
                  type="button"
                  onClick={() => onSendToReferenceLayer(refSession)}
                  className="w-full py-1.5 px-2.5 rounded-lg font-bold text-[10.5px] flex items-center justify-center gap-1.5 cursor-pointer hover:brightness-110"
                  style={{
                    backgroundColor: 'var(--studio-accent)',
                    color: 'var(--studio-accent-text)',
                  }}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>
                    {refSession.frames.length > 1
                      ? `Actualizar Capa de Referencia Animada (${refSession.frames.length} frames)`
                      : 'Enviar / Actualizar Capa de Referencia'}
                  </span>
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );

  return (
    <>
      {renderPanelContent(false)}

      {isExpandedModal && (
        <StudioTopLayerPortal isOpen={isExpandedModal} tier="modal" ariaRole="dialog">
          <div
            className="fixed inset-0 z-[140] flex items-center justify-center p-4"
            style={{ backgroundColor: 'rgba(5, 8, 16, 0.78)' }}
            onClick={() => setIsExpandedModal(false)}
          >
            <div
              className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border p-3.5 shadow-2xl"
              style={{
                backgroundColor: 'var(--studio-bg-panel)',
                borderColor: 'var(--studio-border-strong)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {renderPanelContent(true)}
            </div>
          </div>
        </StudioTopLayerPortal>
      )}
    </>
  );
};
