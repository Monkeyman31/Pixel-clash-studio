import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowDown,
  Film,
  Footprints,
  Grid,
  Layers,
  Pause,
  Play,
  Sliders,
  Sparkles,
  Upload,
  Wand2,
} from 'lucide-react';
import {
  DummiePose,
  Layer,
  MotionFrameAnalysis,
  MotionReferenceSourceMode,
  MotionTransferAdaptationMode,
  MotionTransferOptions,
  PoseLibraryPresetId,
} from '../types';
import {
  POSE_PRESET_META,
  cloneDummiePose,
  createPresetDummiePose,
  transferPoseToSpriteGrid,
} from '../utils/dummie25dEngine';
import {
  ImportedReferenceSession,
  adaptMotionSequenceToDummie,
  analyzeMotionSequence,
  importMotionReferenceFiles,
  pixelGridToDataUrl,
} from '../utils/dummieReferenceEngine';
import { rgbaBufferToPixelGrid } from '../utils/fileImporter';
import { getTiledStore } from '../utils/tiledImageEngine';
import { DummieMiniViewport } from './DummieMiniViewport';

export interface MotionTransferPanelProps {
  dummiePose: DummiePose;
  onChangeDummiePose: (next: DummiePose, commitHistory?: boolean) => void;
  refSession: ImportedReferenceSession | null;
  onChangeRefSession: (next: ImportedReferenceSession | null) => void;
  activeRefIndex: number;
  onChangeActiveRefIndex: (idx: number) => void;
  layers: Layer[];
  currentLayerIndex: number;
  canvasWidth: number;
  canvasHeight: number;
  onCommitMotionTransferFrames: (
    items: { pose: DummiePose; delayMs: number; name: string }[],
    options: MotionTransferOptions
  ) => void;
  onStudioNotify?: (msg: string) => void;
}

function resolveLayerPixelGrid(
  layer: Layer | undefined,
  canvasWidth: number,
  canvasHeight: number
): (string | null)[][] | null {
  if (!layer) return null;
  if (layer.tiledStoreId) {
    const store = getTiledStore(layer.tiledStoreId);
    if (store) {
      const rgba = store.sliceRegionToRgba(0, 0, canvasWidth, canvasHeight);
      const grid = rgbaBufferToPixelGrid(rgba, canvasWidth, canvasHeight).grid;
      if (grid.some((r) => r?.some(Boolean))) return grid;
    }
  }
  if (layer.pixels && layer.pixels.some((r) => r?.some(Boolean))) {
    return layer.pixels;
  }
  return null;
}

export const MotionTransferPanel: React.FC<MotionTransferPanelProps> = ({
  dummiePose,
  onChangeDummiePose,
  refSession,
  onChangeRefSession,
  activeRefIndex,
  onChangeActiveRefIndex,
  layers,
  currentLayerIndex,
  canvasWidth,
  canvasHeight,
  onCommitMotionTransferFrames,
  onStudioNotify,
}) => {
  const [targetLayerIdx, setTargetLayerIdx] = useState<number>(currentLayerIndex);
  const [basePosePreset, setBasePosePreset] = useState<PoseLibraryPresetId>('idle');
  const [adaptationMode, setAdaptationMode] = useState<MotionTransferAdaptationMode>('adapted');
  const [preserveContacts, setPreserveContacts] = useState<boolean>(true);
  const [preserveTiming, setPreserveTiming] = useState<boolean>(true);
  const [preserveRootDisplacement, setPreserveRootDisplacement] = useState<boolean>(true);
  const [pixelCleanOutlines, setPixelCleanOutlines] = useState<boolean>(true);
  const [depthAwareOcclusion, setDepthAwareOcclusion] = useState<boolean>(true);
  const [layerNamePrefix, setLayerNamePrefix] = useState<string>('Mov');
  const [playing, setPlaying] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [sourceHint, setSourceHint] = useState<MotionReferenceSourceMode | undefined>(undefined);
  const [customOverrides, setCustomOverrides] = useState<Record<number, DummiePose>>({});

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (currentLayerIdxValid(currentLayerIndex, layers)) {
      setTargetLayerIdx(currentLayerIndex);
    }
  }, [currentLayerIndex, layers]);

  function currentLayerIdxValid(idx: number, arr: Layer[]) {
    return idx >= 0 && idx < arr.length;
  }

  // Clear per-frame overrides when a brand new reference session loads
  useEffect(() => {
    setCustomOverrides({});
  }, [refSession?.sourceName, refSession?.frames.length]);

  const targetLayer = layers[targetLayerIdx] || layers[currentLayerIndex];
  const characterGrid = useMemo(
    () => resolveLayerPixelGrid(targetLayer, canvasWidth, canvasHeight),
    [targetLayer, canvasWidth, canvasHeight]
  );
  const hasCharacterPixels = Boolean(characterGrid);

  const sourceRestPose = useMemo(
    () => createPresetDummiePose(basePosePreset, dummiePose.display),
    [basePosePreset, dummiePose.display]
  );

  // Motion Analysis (poses clave, tiempo, desplazamiento, CoG, contactos suelo, velocidad)
  const motionAnalysis: MotionFrameAnalysis[] = useMemo(() => {
    if (!refSession || refSession.frames.length === 0) return [];
    return analyzeMotionSequence(refSession.frames);
  }, [refSession]);

  // Intermediary: Movimiento -> Dummie
  const adaptedDummiePoses: DummiePose[] = useMemo(() => {
    if (!refSession || refSession.frames.length === 0) return [];
    const baseSeq = adaptMotionSequenceToDummie(
      refSession.frames,
      motionAnalysis,
      adaptationMode,
      sourceRestPose,
      {
        adaptationMode,
        preserveContacts,
        preserveTiming,
        preserveRootDisplacement,
        layerNamePrefix,
      }
    );
    return baseSeq.map((p, idx) => customOverrides[idx] || p);
  }, [
    refSession,
    motionAnalysis,
    adaptationMode,
    sourceRestPose,
    preserveContacts,
    preserveTiming,
    preserveRootDisplacement,
    layerNamePrefix,
    customOverrides,
  ]);

  // Playback loop across preview stages
  useEffect(() => {
    if (!playing || !refSession || refSession.frames.length <= 1) return;
    const curFrame = refSession.frames[activeRefIndex] || refSession.frames[0];
    const delay = preserveTiming ? Math.max(40, Math.min(800, curFrame?.delayMs || 100)) : 90;
    const t = window.setTimeout(() => {
      onChangeActiveRefIndex((activeRefIndex + 1) % refSession.frames.length);
    }, delay);
    return () => window.clearTimeout(t);
  }, [playing, refSession, activeRefIndex, preserveTiming, onChangeActiveRefIndex]);

  const safeIdx = refSession
    ? Math.max(0, Math.min(activeRefIndex, refSession.frames.length - 1))
    : 0;
  const activeRefFrame = refSession?.frames[safeIdx] || null;
  const activeAdaptedPose = adaptedDummiePoses[safeIdx] || null;
  const activeAnalysisMeta = motionAnalysis[safeIdx] || null;

  // Stage 3 Live Preview: Dummie adaptado -> Personaje seleccionado
  const finalPreviewDataUrl = useMemo(() => {
    if (!characterGrid || !activeAdaptedPose) return '';
    const transferred = transferPoseToSpriteGrid(
      characterGrid,
      sourceRestPose,
      activeAdaptedPose,
      {
        cleanOutlines: pixelCleanOutlines,
        depthAware: depthAwareOcclusion,
      }
    );
    return pixelGridToDataUrl(transferred);
  }, [
    characterGrid,
    sourceRestPose,
    activeAdaptedPose,
    pixelCleanOutlines,
    depthAwareOcclusion,
  ]);

  const handleImportSource = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setLoading(true);
    try {
      const files = Array.from(fileList);
      const session = await importMotionReferenceFiles(
        files,
        files.length > 1 ? 'png_sequence' : sourceHint
      );
      onChangeRefSession(session);
      onChangeActiveRefIndex(0);
      setPlaying(false);
      onStudioNotify?.(
        `Animación fuente lista: ${session.sourceName} (${session.frames.length} frames).`
      );
    } catch (err) {
      onStudioNotify?.(
        err instanceof Error ? err.message : 'No se pudo cargar la animación fuente.'
      );
    } finally {
      setLoading(false);
      setSourceHint(undefined);
    }
  };

  const handleExecuteTransfer = () => {
    if (!refSession || adaptedDummiePoses.length === 0) return;
    if (!hasCharacterPixels) {
      onStudioNotify?.('Selecciona una capa con un personaje dibujado.');
      return;
    }

    const opts: MotionTransferOptions = {
      adaptationMode,
      sourcePose: sourceRestPose,
      targetLayerIndex: targetLayerIdx,
      preserveContacts,
      preserveTiming,
      preserveRootDisplacement,
      pixelCleanOutlines,
      depthAwareOcclusion,
      layerNamePrefix,
    };

    const items = adaptedDummiePoses.map((pose, idx) => ({
      pose,
      delayMs: preserveTiming ? refSession.frames[idx]?.delayMs || 100 : 100,
      name: `${layerNamePrefix || 'Mov'} #${idx + 1}`,
    }));

    onCommitMotionTransferFrames(items, opts);
  };

  const keyPoseCount = motionAnalysis.filter((m) => m.isKeyPose).length;
  const totalDurationMs = motionAnalysis.reduce((acc, m) => acc + m.delayMs, 0);

  const panelInputBg = {
    backgroundColor: 'var(--studio-bg-card)',
    borderColor: 'var(--studio-border)',
    color: 'var(--studio-text)',
  };

  return (
    <div
      data-help-id="panel.motion_transfer"
      className="flex flex-col gap-2 text-[11px] select-none"
      style={{ color: 'var(--studio-text)' }}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple={sourceHint === 'png_sequence'}
        accept=".gif,.webp,.png,.jpg,.jpeg,image/gif,image/webp,image/png,image/jpeg"
        className="hidden"
        onChange={(e) => {
          void handleImportSource(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Input Animation Source */}
      <div
        className="p-2 rounded-lg border flex flex-col gap-1.5"
        style={{
          backgroundColor: 'var(--studio-bg-panel)',
          borderColor: 'var(--studio-border)',
        }}
      >
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-bold flex items-center gap-1" style={{ color: 'var(--studio-accent)' }}>
            <Wand2 className="w-3.5 h-3.5" />
            <span>Transferencia de Movimiento</span>
          </span>
          <span className="text-[8.5px] font-mono opacity-75">
            Mov → Dummie → Personaje
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1">
          <button
            type="button"
            disabled={loading}
            onClick={() => {
              setSourceHint('gif');
              fileInputRef.current?.click();
            }}
            className="py-1 px-1 rounded border text-[9px] flex items-center justify-center gap-1 cursor-pointer"
            style={panelInputBg}
          >
            <Film className="w-3 h-3 text-emerald-400" />
            <span>GIF / WebP</span>
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => {
              setSourceHint('spritesheet');
              fileInputRef.current?.click();
            }}
            className="py-1 px-1 rounded border text-[9px] flex items-center justify-center gap-1 cursor-pointer"
            style={panelInputBg}
          >
            <Grid className="w-3 h-3 text-amber-400" />
            <span>Sprite Sheet</span>
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => {
              setSourceHint('png_sequence');
              fileInputRef.current?.click();
            }}
            className="py-1 px-1 rounded border text-[9px] flex items-center justify-center gap-1 cursor-pointer"
            style={panelInputBg}
          >
            <Layers className="w-3 h-3 text-sky-400" />
            <span>Secuencia PNG</span>
          </button>
        </div>

        {/* Target Character Selector (Reuses existing selected character, never generates new) */}
        <div className="grid grid-cols-2 gap-1.5 pt-1 border-t" style={{ borderColor: 'var(--studio-border)' }}>
          <label className="flex flex-col gap-0.5 text-[9px]">
            <span className="opacity-75">Personaje seleccionado</span>
            <select
              value={targetLayerIdx}
              onChange={(e) => setTargetLayerIdx(Number(e.target.value))}
              className="rounded px-1.5 py-0.5 border text-[9.5px]"
              style={panelInputBg}
            >
              {layers.map((lyr, idx) => (
                <option key={lyr.id} value={idx}>
                  {lyr.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-0.5 text-[9px]">
            <span className="opacity-75">Pose base origen</span>
            <select
              value={basePosePreset}
              onChange={(e) => setBasePosePreset(e.target.value as PoseLibraryPresetId)}
              className="rounded px-1.5 py-0.5 border text-[9.5px]"
              style={panelInputBg}
            >
              {POSE_PRESET_META.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {refSession && activeRefFrame && activeAdaptedPose ? (
        <>
          {/* Adaptation Mode: Libre | Adaptada | Exacta */}
          <div
            className="p-2 rounded-lg border flex flex-col gap-1.5"
            style={{
              backgroundColor: 'var(--studio-bg-panel)',
              borderColor: 'var(--studio-border)',
            }}
          >
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-semibold flex items-center gap-1">
                <Sliders className="w-3 h-3" style={{ color: 'var(--studio-accent)' }} />
                <span>Modo de Adaptación</span>
              </span>
              <span className="text-[8.5px] opacity-75">
                {adaptationMode === 'exact'
                  ? 'Fiel en poses, arcos y timing'
                  : adaptationMode === 'adapted'
                  ? 'Equilibrio arcos + estabilidad'
                  : 'Suave y expresivo'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: 'free', label: 'Libre' },
                  { id: 'adapted', label: 'Adaptada' },
                  { id: 'exact', label: 'Exacta' },
                ] as { id: MotionTransferAdaptationMode; label: string }[]
              ).map((m) => {
                const active = adaptationMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setAdaptationMode(m.id)}
                    className="py-1 px-1.5 rounded border text-[10px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--studio-accent)' : 'var(--studio-bg-card)',
                      borderColor: active ? 'var(--studio-accent)' : 'var(--studio-border)',
                      color: active ? 'var(--studio-accent-text)' : 'var(--studio-text-muted)',
                    }}
                  >
                    <span>{active ? '●' : '○'}</span>
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-1 text-[9px]">
              <label className="flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={preserveTiming}
                  onChange={(e) => setPreserveTiming(e.target.checked)}
                />
                <span>Conservar tiempo (ms)</span>
              </label>
              <label className="flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={preserveContacts}
                  onChange={(e) => setPreserveContacts(e.target.checked)}
                />
                <span>Contactos con suelo</span>
              </label>
              <label className="flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={preserveRootDisplacement}
                  onChange={(e) => setPreserveRootDisplacement(e.target.checked)}
                />
                <span>Desplazamiento raíz</span>
              </label>
              <label className="flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pixelCleanOutlines}
                  onChange={(e) => setPixelCleanOutlines(e.target.checked)}
                />
                <span>Contornos pixel limpios</span>
              </label>
            </div>
          </div>

          {/* Motion Analysis Readout */}
          {activeAnalysisMeta && (
            <div
              className="p-2 rounded-lg border flex flex-col gap-1.5"
              style={{
                backgroundColor: 'var(--studio-bg-panel)',
                borderColor: 'var(--studio-border)',
              }}
            >
              <div className="flex items-center justify-between text-[9.5px]">
                <span className="font-semibold flex items-center gap-1">
                  <Activity className="w-3 h-3 text-emerald-400" />
                  <span>Análisis de Movimiento</span>
                </span>
                <span className="font-mono opacity-80">
                  {keyPoseCount} claves · {totalDurationMs}ms
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1 text-[8.5px] font-mono">
                <div className="px-1.5 py-1 rounded border" style={panelInputBg}>
                  <div className="opacity-65">Tiempo</div>
                  <div>
                    {activeAnalysisMeta.timeMs}ms ({activeAnalysisMeta.delayMs}ms)
                  </div>
                </div>
                <div className="px-1.5 py-1 rounded border" style={panelInputBg}>
                  <div className="opacity-65">Desplazam.</div>
                  <div>
                    {activeAnalysisMeta.displacementDx >= 0 ? '+' : ''}
                    {activeAnalysisMeta.displacementDx}, {activeAnalysisMeta.displacementDy >= 0 ? '+' : ''}
                    {activeAnalysisMeta.displacementDy}
                  </div>
                </div>
                <div className="px-1.5 py-1 rounded border" style={panelInputBg}>
                  <div className="opacity-65">Velocidad</div>
                  <div>{activeAnalysisMeta.velocity} u/s</div>
                </div>
              </div>

              <div className="flex items-center justify-between text-[8.5px] px-1.5 py-1 rounded border font-mono" style={panelInputBg}>
                <span>
                  CoG ({activeAnalysisMeta.cogX}, {activeAnalysisMeta.cogY})
                </span>
                <span className="flex items-center gap-1">
                  <Footprints className="w-2.5 h-2.5 text-amber-400" />
                  <span>
                    I:{activeAnalysisMeta.groundContactLeft ? 'Suelo' : 'Aire'} · D:
                    {activeAnalysisMeta.groundContactRight ? 'Suelo' : 'Aire'}
                  </span>
                </span>
              </div>

              {activeAnalysisMeta.isKeyPose && (
                <div className="text-[8.5px] px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/40 text-amber-200 font-semibold text-center">
                  Pose Clave #{safeIdx + 1}: {activeAnalysisMeta.keyPoseReason || 'Clave'}
                </div>
              )}

              {/* Scrubber & Keypose Timeline Bar */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPlaying((p) => !p)}
                  className="px-1.5 py-0.5 rounded border text-[9px] flex items-center gap-1 cursor-pointer shrink-0"
                  style={panelInputBg}
                >
                  {playing ? <Pause className="w-2.5 h-2.5" /> : <Play className="w-2.5 h-2.5" />}
                  <span>{playing ? 'Pausa' : 'Play'}</span>
                </button>
                <div className="flex-1 flex items-center gap-0.5 overflow-x-auto">
                  {motionAnalysis.map((m) => (
                    <button
                      key={m.frameIndex}
                      type="button"
                      onClick={() => onChangeActiveRefIndex(m.frameIndex)}
                      title={`Frame #${m.frameIndex + 1}${m.isKeyPose ? ` · ${m.keyPoseReason}` : ''}`}
                      className="flex-1 min-w-[14px] h-4 rounded-sm border text-[8px] font-mono flex items-center justify-center cursor-pointer"
                      style={{
                        backgroundColor:
                          m.frameIndex === safeIdx
                            ? 'var(--studio-accent)'
                            : m.isKeyPose
                            ? 'rgba(251,191,36,0.22)'
                            : 'var(--studio-bg-card)',
                        borderColor:
                          m.frameIndex === safeIdx
                            ? 'var(--studio-accent)'
                            : m.isKeyPose
                            ? 'rgba(251,191,36,0.55)'
                            : 'var(--studio-border)',
                        color:
                          m.frameIndex === safeIdx
                            ? 'var(--studio-accent-text)'
                            : 'var(--studio-text)',
                      }}
                    >
                      {m.frameIndex + 1}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 3-Stage Vertical Visual Pipeline Preview: Referencia ↓ Dummie adaptado ↓ Resultado final */}
          <div
            className="p-2 rounded-lg border flex flex-col items-center gap-1.5"
            style={{
              backgroundColor: 'var(--studio-bg-panel)',
              borderColor: 'var(--studio-border-strong)',
            }}
          >
            <span className="text-[9.5px] font-semibold self-start">
              Previsualización del Flujo (Frame #{safeIdx + 1})
            </span>

            {/* Stage 1: Referencia */}
            <div className="w-full flex items-center gap-2 p-1.5 rounded border" style={panelInputBg}>
              <div className="w-16 h-16 rounded border overflow-hidden bg-[#090d16] shrink-0 flex items-center justify-center" style={{ borderColor: 'var(--studio-border)' }}>
                <img
                  src={activeRefFrame.dataUrl}
                  alt="Referencia"
                  className="w-full h-full object-contain"
                  style={{ imageRendering: 'pixelated' }}
                />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[9.5px] font-bold text-sky-300">1. Referencia</div>
                <div className="text-[8.5px] opacity-75 truncate">{refSession.sourceName}</div>
                <div className="text-[8px] font-mono opacity-65">
                  Confianza {Math.round(activeRefFrame.confidence * 100)}%
                </div>
              </div>
            </div>

            <ArrowDown className="w-3.5 h-3.5 opacity-65" />

            {/* Stage 2: Dummie Adaptado (Editable Intermediary) */}
            <div className="w-full flex items-center gap-2 p-1.5 rounded border" style={panelInputBg}>
              <DummieMiniViewport pose={activeAdaptedPose} width={64} height={64} />
              <div className="flex-1 min-w-0 flex flex-col gap-1">
                <div className="text-[9.5px] font-bold text-amber-300">2. Dummie adaptado</div>
                <div className="flex items-center gap-1 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      onChangeDummiePose(cloneDummiePose(activeAdaptedPose), true);
                      onStudioNotify?.(
                        `Dummie del frame #${safeIdx + 1} cargado en el editor 2.5D para ajustes.`
                      );
                    }}
                    className="px-1.5 py-0.5 rounded border text-[8.5px] cursor-pointer hover:opacity-90"
                    style={panelInputBg}
                  >
                    Editar en Dummie
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomOverrides((prev) => ({
                        ...prev,
                        [safeIdx]: cloneDummiePose(dummiePose),
                      }));
                      onStudioNotify?.(`Pose actual del Dummie aplicada al frame #${safeIdx + 1}.`);
                    }}
                    className="px-1.5 py-0.5 rounded border text-[8.5px] cursor-pointer hover:opacity-90"
                    style={panelInputBg}
                  >
                    Tomar Pose Dummie
                  </button>
                </div>
              </div>
            </div>

            <ArrowDown className="w-3.5 h-3.5 opacity-65" />

            {/* Stage 3: Resultado Final (Personaje Existente Re-posado) */}
            <div className="w-full flex items-center gap-2 p-1.5 rounded border" style={panelInputBg}>
              <div className="w-16 h-16 rounded border overflow-hidden canvas-checkerboard shrink-0 flex items-center justify-center" style={{ borderColor: 'var(--studio-border)' }}>
                {finalPreviewDataUrl ? (
                  <img
                    src={finalPreviewDataUrl}
                    alt="Resultado final"
                    className="w-full h-full object-contain"
                    style={{ imageRendering: 'pixelated' }}
                  />
                ) : (
                  <span className="text-[8px] opacity-55 text-center px-1">Sin píxeles</span>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[9.5px] font-bold text-emerald-300">3. Resultado final</div>
                <div className="text-[8.5px] opacity-80 truncate">
                  Personaje: {targetLayer?.name || 'Capa Activa'}
                </div>
                <div className="text-[8px] opacity-65">
                  Reutiliza tu sprite y paleta exacta.
                </div>
              </div>
            </div>
          </div>

          {/* Non-destructive Frame Generation Button */}
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-1.5 text-[9px]">
              <span className="opacity-75 shrink-0">Prefijo:</span>
              <input
                type="text"
                value={layerNamePrefix}
                onChange={(e) => setLayerNamePrefix(e.target.value)}
                className="flex-1 rounded px-1.5 py-0.5 border text-[9.5px]"
                style={panelInputBg}
              />
            </div>

            <button
              type="button"
              disabled={!hasCharacterPixels}
              onClick={handleExecuteTransfer}
              className="w-full py-2 px-2 rounded font-bold text-[10.5px] flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer"
              style={{
                backgroundColor: 'var(--studio-accent)',
                color: 'var(--studio-accent-text)',
              }}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                Generar {refSession.frames.length} Frames Nuevos (Sin Sobrescribir)
              </span>
            </button>

            {!hasCharacterPixels && (
              <div className="text-[9px] text-amber-300 text-center">
                El personaje seleccionado no tiene píxeles dibujados en esta capa.
              </div>
            )}
          </div>
        </>
      ) : (
        <div
          onClick={() => {
            setSourceHint('gif');
            fileInputRef.current?.click();
          }}
          className="p-4 rounded-lg border-2 border-dashed flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer hover:opacity-90"
          style={{
            backgroundColor: 'var(--studio-bg-panel)',
            borderColor: 'var(--studio-border-strong)',
          }}
        >
          <Upload className="w-5 h-5" style={{ color: 'var(--studio-accent)' }} />
          <span className="text-[10.5px] font-semibold">
            Cargar Animación Fuente
          </span>
          <span className="text-[9px] opacity-75 leading-relaxed">
            Carga un GIF, WEBP animado, Sprite Sheet o Secuencia PNG (o analiza primero en Análisis de Referencias). El movimiento pasará por el Dummie hacia tu personaje sin sobrescribir originales.
          </span>
        </div>
      )}
    </div>
  );
};
