import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  Camera,
  Check,
  Edit3,
  Film,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Sliders,
  Sparkles,
} from 'lucide-react';
import {
  DummiePose,
  GeneratedInbetweenFrame,
  InbetweenTimingConfig,
  Layer,
  PoseLibraryPresetId,
} from '../types';
import {
  POSE_PRESET_META,
  cloneDummiePose,
  createPresetDummiePose,
  transferPoseToSpriteGrid,
} from '../utils/dummie25dEngine';
import {
  DEFAULT_INBETWEEN_CONFIG,
  evaluateInbetweenCurve,
  generateInbetweenSequence,
  interpolateDummiePose,
} from '../utils/dummieInbetweenEngine';
import { pixelGridToDataUrl } from '../utils/dummieReferenceEngine';
import { rgbaBufferToPixelGrid } from '../utils/fileImporter';
import { getTiledStore } from '../utils/tiledImageEngine';
import { DummieMiniViewport } from './DummieMiniViewport';
import { StudioSlider } from './StudioSlider';

export interface InbetweensPanelProps {
  dummiePose: DummiePose;
  onChangeDummiePose: (next: DummiePose, commitHistory?: boolean) => void;
  poseA: DummiePose;
  poseB: DummiePose;
  onChangePoseA: (next: DummiePose) => void;
  onChangePoseB: (next: DummiePose) => void;
  layers: Layer[];
  currentLayerIndex: number;
  canvasWidth: number;
  canvasHeight: number;
  animationFps: number;
  onCommitInbetweenFrames: (
    framesData: { pose: DummiePose; durationMs: number; name: string; grid?: (string | null)[][] }[]
  ) => void;
  onStudioNotify?: (msg: string) => void;
}

const EDITABLE_BONE_KEYS = [
  { id: 'chest', label: 'Torso' },
  { id: 'head', label: 'Cabeza' },
  { id: 'arm_l', label: 'Brazo I' },
  { id: 'forearm_l', label: 'Anteb. I' },
  { id: 'arm_r', label: 'Brazo D' },
  { id: 'forearm_r', label: 'Anteb. D' },
  { id: 'thigh_l', label: 'Muslo I' },
  { id: 'calf_l', label: 'Pierna I' },
  { id: 'thigh_r', label: 'Muslo D' },
  { id: 'calf_r', label: 'Pierna D' },
];

export const InbetweensPanel: React.FC<InbetweensPanelProps> = ({
  dummiePose,
  onChangeDummiePose,
  poseA,
  poseB,
  onChangePoseA,
  onChangePoseB,
  layers,
  currentLayerIndex,
  canvasWidth,
  canvasHeight,
  animationFps,
  onCommitInbetweenFrames,
  onStudioNotify,
}) => {
  const [config, setConfig] = useState<InbetweenTimingConfig>(DEFAULT_INBETWEEN_CONFIG);
  const [customCountMode, setCustomCountMode] = useState<boolean>(false);
  const [generatedFrames, setGeneratedFrames] = useState<GeneratedInbetweenFrame[]>([]);
  const [selectedFrameIndex, setSelectedFrameIndex] = useState<number>(0);
  const [editingBoneId, setEditingBoneId] = useState<string>('chest');
  const [playing, setPlaying] = useState<boolean>(false);
  const [playStep, setPlayStep] = useState<number>(0); // 0=A, 1..N=generated, N+1=B

  const activeLayer = layers[currentLayerIndex];
  const characterGrid = useMemo(() => {
    if (!activeLayer) return null;
    if (activeLayer.tiledStoreId) {
      const store = getTiledStore(activeLayer.tiledStoreId);
      if (store) {
        const rgba = store.sliceRegionToRgba(0, 0, canvasWidth, canvasHeight);
        const grid = rgbaBufferToPixelGrid(rgba, canvasWidth, canvasHeight).grid;
        if (grid.some((r) => r?.some(Boolean))) return grid;
      }
    }
    if (activeLayer.pixels && activeLayer.pixels.some((r) => r?.some(Boolean))) {
      return activeLayer.pixels;
    }
    return null;
  }, [activeLayer, canvasWidth, canvasHeight]);

  // Auto-generate initial frames whenever A, B, or config changes, preserving manual edits on matching indices
  useEffect(() => {
    setGeneratedFrames((prev) => {
      const fresh = generateInbetweenSequence(
        poseA,
        poseB,
        config,
        animationFps,
        characterGrid,
        poseA
      );
      return fresh.map((item, idx) => {
        const existing = prev[idx];
        if (existing && existing.manuallyEdited) {
          return {
            ...existing,
            index: item.index,
          };
        }
        return item;
      });
    });
  }, [poseA, poseB, config, animationFps, characterGrid]);

  // Playback across Pose A -> Frames generados -> Pose B
  const totalSteps = generatedFrames.length + 2;
  useEffect(() => {
    if (!playing || totalSteps < 2) return;
    const stepMs =
      playStep > 0 && playStep <= generatedFrames.length
        ? generatedFrames[playStep - 1]?.durationMs || 90
        : Math.max(50, Math.round(1000 / Math.max(1, animationFps) / Math.max(0.25, config.speed)));
    const t = window.setTimeout(() => {
      setPlayStep((s) => (s + 1) % totalSteps);
    }, stepMs);
    return () => window.clearTimeout(t);
  }, [playing, playStep, totalSteps, generatedFrames, animationFps, config.speed]);

  const safeSelIdx = Math.max(0, Math.min(selectedFrameIndex, Math.max(0, generatedFrames.length - 1)));
  const selectedGenFrame = generatedFrames[safeSelIdx] || null;

  const activePlaybackPose = useMemo(() => {
    if (playStep === 0) return poseA;
    if (playStep >= generatedFrames.length + 1) return poseB;
    return generatedFrames[playStep - 1]?.pose || poseA;
  }, [playStep, poseA, poseB, generatedFrames]);

  const handleRegenerateAll = () => {
    const fresh = generateInbetweenSequence(
      poseA,
      poseB,
      config,
      animationFps,
      characterGrid,
      poseA
    );
    setGeneratedFrames(fresh);
    setSelectedFrameIndex(0);
    onStudioNotify?.(`${fresh.length} frames intermedios regenerados.`);
  };

  const updateGeneratedFramePose = (
    idx: number,
    updater: (pose: DummiePose, frame: GeneratedInbetweenFrame) => DummiePose,
    durationMsOverride?: number
  ) => {
    setGeneratedFrames((prev) =>
      prev.map((fr, i) => {
        if (i !== idx) return fr;
        const nextPose = updater(cloneDummiePose(fr.pose), fr);
        const nextGrid =
          config.applyToCharacter && characterGrid
            ? transferPoseToSpriteGrid(characterGrid, poseA, nextPose, {
                cleanOutlines: true,
                depthAware: true,
              })
            : fr.previewGrid;
        return {
          ...fr,
          pose: nextPose,
          durationMs: durationMsOverride ?? fr.durationMs,
          manuallyEdited: true,
          previewGrid: nextGrid,
        };
      })
    );
  };

  const handleResetSingleFrame = (idx: number) => {
    const target = generatedFrames[idx];
    if (!target) return;
    const tEased = evaluateInbetweenCurve(target.tLinear, config);
    const freshPose = interpolateDummiePose(
      poseA,
      poseB,
      tEased,
      config.weight,
      `Inbetween #${target.index}`
    );
    const freshGrid =
      config.applyToCharacter && characterGrid
        ? transferPoseToSpriteGrid(characterGrid, poseA, freshPose, {
            cleanOutlines: true,
            depthAware: true,
          })
        : undefined;
    setGeneratedFrames((prev) =>
      prev.map((fr, i) =>
        i === idx
          ? { ...fr, tEased, pose: freshPose, previewGrid: freshGrid, manuallyEdited: false }
          : fr
      )
    );
  };

  const handleCommitToTimeline = () => {
    if (generatedFrames.length === 0) return;
    onCommitInbetweenFrames(
      generatedFrames.map((fr) => ({
        pose: fr.pose,
        durationMs: fr.durationMs,
        name: `Inbetween #${fr.index}`,
        grid: fr.previewGrid,
      }))
    );
  };

  const curveSvgPath = useMemo(() => {
    const pts: string[] = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      const yVal = evaluateInbetweenCurve(t, config);
      const x = 6 + t * 88;
      const y = 34 - Math.max(-0.15, Math.min(1.25, yVal)) * 26;
      pts.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`);
    }
    return pts.join(' ');
  }, [config]);

  const selectedBone = selectedGenFrame?.pose.bones[editingBoneId] || null;

  const panelInputBg = {
    backgroundColor: 'var(--studio-bg-card)',
    borderColor: 'var(--studio-border)',
    color: 'var(--studio-text)',
  };

  return (
    <div
      data-help-id="panel.inbetweens"
      className="flex flex-col gap-2 text-[11px] select-none"
      style={{ color: 'var(--studio-text)' }}
    >
      {/* Header */}
      <div
        className="p-2 rounded-lg border flex items-center justify-between gap-1"
        style={{
          backgroundColor: 'var(--studio-bg-panel)',
          borderColor: 'var(--studio-border)',
        }}
      >
        <span className="text-[10px] font-bold flex items-center gap-1" style={{ color: 'var(--studio-accent)' }}>
          <Film className="w-3.5 h-3.5" />
          <span>Inbetweens Pro</span>
        </span>
        <span className="text-[8.5px] font-mono opacity-75">
          {generatedFrames.length} intermedios · Editable
        </span>
      </div>

      {/* ENTRADAS: Pose A y Pose B */}
      <div
        className="p-2 rounded-lg border flex flex-col gap-1.5"
        style={{
          backgroundColor: 'var(--studio-bg-panel)',
          borderColor: 'var(--studio-border)',
        }}
      >
        <div className="flex items-center justify-between text-[9.5px]">
          <span className="font-semibold">Entradas (Pose A ↔ Pose B)</span>
          <button
            type="button"
            onClick={() => {
              const aCopy = cloneDummiePose(poseA);
              const bCopy = cloneDummiePose(poseB);
              onChangePoseA(bCopy);
              onChangePoseB(aCopy);
            }}
            title="Intercambiar Pose A y Pose B"
            className="px-1.5 py-0.5 rounded border text-[8.5px] flex items-center gap-1 cursor-pointer"
            style={panelInputBg}
          >
            <ArrowLeftRight className="w-2.5 h-2.5" />
            <span>Invertir</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {/* Pose A Card */}
          <div className="p-1.5 rounded border flex flex-col items-center gap-1" style={panelInputBg}>
            <div className="text-[9px] font-bold text-sky-300 self-start">Pose A</div>
            <DummieMiniViewport pose={poseA} width={78} height={74} />
            <div className="w-full flex flex-col gap-0.5">
              <button
                type="button"
                onClick={() => {
                  onChangePoseA(cloneDummiePose(dummiePose));
                  onStudioNotify?.('Pose A capturada desde el Dummie actual.');
                }}
                className="w-full py-0.5 px-1 rounded border text-[8.5px] flex items-center justify-center gap-1 cursor-pointer hover:opacity-90"
                style={{
                  backgroundColor: 'var(--studio-bg-elevated)',
                  borderColor: 'var(--studio-border)',
                }}
              >
                <Camera className="w-2.5 h-2.5 text-sky-400" />
                <span>Capturar Dummie</span>
              </button>
              <select
                value={poseA.presetId || 'custom'}
                onChange={(e) => {
                  const pid = e.target.value;
                  if (pid !== 'custom') {
                    onChangePoseA(createPresetDummiePose(pid as PoseLibraryPresetId, dummiePose.display));
                  }
                }}
                className="w-full rounded px-1 py-0.5 border text-[8.5px]"
                style={panelInputBg}
              >
                <option value="custom">Personalizada ({poseA.name})</option>
                {POSE_PRESET_META.map((m) => (
                  <option key={m.id} value={m.id}>
                    Preset: {m.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Pose B Card */}
          <div className="p-1.5 rounded border flex flex-col items-center gap-1" style={panelInputBg}>
            <div className="text-[9px] font-bold text-emerald-300 self-start">Pose B</div>
            <DummieMiniViewport pose={poseB} width={78} height={74} />
            <div className="w-full flex flex-col gap-0.5">
              <button
                type="button"
                onClick={() => {
                  onChangePoseB(cloneDummiePose(dummiePose));
                  onStudioNotify?.('Pose B capturada desde el Dummie actual.');
                }}
                className="w-full py-0.5 px-1 rounded border text-[8.5px] flex items-center justify-center gap-1 cursor-pointer hover:opacity-90"
                style={{
                  backgroundColor: 'var(--studio-bg-elevated)',
                  borderColor: 'var(--studio-border)',
                }}
              >
                <Camera className="w-2.5 h-2.5 text-emerald-400" />
                <span>Capturar Dummie</span>
              </button>
              <select
                value={poseB.presetId || 'custom'}
                onChange={(e) => {
                  const pid = e.target.value;
                  if (pid !== 'custom') {
                    onChangePoseB(createPresetDummiePose(pid as PoseLibraryPresetId, dummiePose.display));
                  }
                }}
                className="w-full rounded px-1 py-0.5 border text-[8.5px]"
                style={panelInputBg}
              >
                <option value="custom">Personalizada ({poseB.name})</option>
                {POSE_PRESET_META.map((m) => (
                  <option key={m.id} value={m.id}>
                    Preset: {m.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* GENERAR: 1 / 2 / 4 / Personalizado + CONTROLES */}
      <div
        className="p-2 rounded-lg border flex flex-col gap-1.5"
        style={{
          backgroundColor: 'var(--studio-bg-panel)',
          borderColor: 'var(--studio-border)',
        }}
      >
        <div className="flex items-center justify-between text-[9.5px]">
          <span className="font-semibold flex items-center gap-1">
            <Sliders className="w-3 h-3" style={{ color: 'var(--studio-accent)' }} />
            <span>Generar Cantidad</span>
          </span>
          <button
            type="button"
            onClick={handleRegenerateAll}
            title="Regenerar todos los frames desde la curva"
            className="px-1.5 py-0.5 rounded border text-[8.5px] flex items-center gap-1 cursor-pointer"
            style={panelInputBg}
          >
            <RefreshCw className="w-2.5 h-2.5" />
            <span>Recalcular</span>
          </button>
        </div>

        <div className="grid grid-cols-4 gap-1">
          {[1, 2, 4].map((cnt) => {
            const active = !customCountMode && config.count === cnt;
            return (
              <button
                key={cnt}
                type="button"
                onClick={() => {
                  setCustomCountMode(false);
                  setConfig((c) => ({ ...c, count: cnt }));
                }}
                className="py-1 rounded border text-[9.5px] font-semibold cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--studio-accent)' : 'var(--studio-bg-card)',
                  borderColor: active ? 'var(--studio-accent)' : 'var(--studio-border)',
                  color: active ? 'var(--studio-accent-text)' : 'var(--studio-text-muted)',
                }}
              >
                {cnt} {cnt === 1 ? 'frame' : 'frames'}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setCustomCountMode(true)}
            className="py-1 rounded border text-[9px] font-semibold cursor-pointer"
            style={{
              backgroundColor: customCountMode ? 'var(--studio-accent)' : 'var(--studio-bg-card)',
              borderColor: customCountMode ? 'var(--studio-accent)' : 'var(--studio-border)',
              color: customCountMode ? 'var(--studio-accent-text)' : 'var(--studio-text-muted)',
            }}
          >
            Person.
          </button>
        </div>

        {customCountMode && (
          <div className="flex items-center justify-between gap-2 text-[9.5px]">
            <span className="opacity-75">Frames personalizados (1–24):</span>
            <input
              type="number"
              min={1}
              max={24}
              value={config.count}
              onChange={(e) =>
                setConfig((c) => ({
                  ...c,
                  count: Math.max(1, Math.min(24, Number(e.target.value) || 1)),
                }))
              }
              className="w-16 rounded px-1.5 py-0.5 border text-[10px] font-mono tabular-nums"
              style={panelInputBg}
            />
          </div>
        )}

        {/* Timing Curve SVG Preview */}
        <div className="rounded border bg-[#090d16] px-1.5 py-1 flex items-center gap-2" style={{ borderColor: 'var(--studio-border)' }}>
          <svg viewBox="0 0 100 40" className="w-28 h-10 shrink-0">
            <line x1={6} y1={34} x2={94} y2={34} stroke="rgba(148,163,184,0.25)" strokeWidth={0.6} />
            <line x1={6} y1={8} x2={94} y2={8} stroke="rgba(148,163,184,0.25)" strokeWidth={0.6} strokeDasharray="2 2" />
            <path d={curveSvgPath} fill="none" stroke="#38bdf8" strokeWidth={1.6} />
            {generatedFrames.map((fr) => {
              const cx = 6 + fr.tLinear * 88;
              const cy = 34 - Math.max(-0.15, Math.min(1.25, fr.tEased)) * 26;
              return (
                <circle
                  key={fr.id}
                  cx={cx}
                  cy={cy}
                  r={fr.index === selectedGenFrame?.index ? 2.4 : 1.7}
                  fill={fr.manuallyEdited ? '#fbbf24' : '#34d399'}
                />
              );
            })}
          </svg>
          <div className="flex-1 text-[8.5px] opacity-80 leading-tight">
            Curva física de espaciado ({generatedFrames.length} muestras entre A y B)
          </div>
        </div>

        {/* 5 Motion Controls: Velocidad, Aceleración, Desaceleración, Rebote, Peso */}
        <div className="flex flex-col gap-1">
          <StudioSlider
            variant="compact"
            label="Velocidad"
            value={Math.round(config.speed * 100)}
            min={25}
            max={250}
            step={5}
            defaultValue={100}
            unit="%"
            onChange={(v) => setConfig((c) => ({ ...c, speed: v / 100 }))}
          />
          <StudioSlider
            variant="compact"
            label="Aceleración"
            value={Math.round(config.acceleration * 100)}
            min={0}
            max={100}
            step={1}
            defaultValue={35}
            unit="%"
            onChange={(v) => setConfig((c) => ({ ...c, acceleration: v / 100 }))}
          />
          <StudioSlider
            variant="compact"
            label="Desaceleración"
            value={Math.round(config.deceleration * 100)}
            min={0}
            max={100}
            step={1}
            defaultValue={45}
            unit="%"
            onChange={(v) => setConfig((c) => ({ ...c, deceleration: v / 100 }))}
          />
          <StudioSlider
            variant="compact"
            label="Rebote"
            value={Math.round(config.bounce * 100)}
            min={0}
            max={100}
            step={1}
            defaultValue={15}
            unit="%"
            onChange={(v) => setConfig((c) => ({ ...c, bounce: v / 100 }))}
          />
          <StudioSlider
            variant="compact"
            label="Peso"
            value={Math.round(config.weight * 100)}
            min={0}
            max={100}
            step={1}
            defaultValue={30}
            unit="%"
            onChange={(v) => setConfig((c) => ({ ...c, weight: v / 100 }))}
          />
        </div>

        <label className="flex items-center gap-1.5 text-[9.5px] cursor-pointer pt-0.5">
          <input
            type="checkbox"
            checked={config.applyToCharacter}
            onChange={(e) => setConfig((c) => ({ ...c, applyToCharacter: e.target.checked }))}
          />
          <span>Adaptar también al personaje activo ({activeLayer?.name || 'Capa'})</span>
        </label>
      </div>

      {/* VISUALIZACIÓN: Pose A ↓ Frames generados ↓ Pose B */}
      <div
        className="p-2 rounded-lg border flex flex-col gap-1.5"
        style={{
          backgroundColor: 'var(--studio-bg-panel)',
          borderColor: 'var(--studio-border-strong)',
        }}
      >
        <div className="flex items-center justify-between">
          <span className="text-[9.5px] font-semibold">
            Visualización: Pose A ↓ Frames ↓ Pose B
          </span>
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            className="px-1.5 py-0.5 rounded border text-[9px] flex items-center gap-1 cursor-pointer"
            style={panelInputBg}
          >
            {playing ? <Pause className="w-2.5 h-2.5" /> : <Play className="w-2.5 h-2.5" />}
            <span>{playing ? 'Pausa' : 'Reproducir'}</span>
          </button>
        </div>

        {/* Live Animated Preview Stage */}
        <div className="flex items-center gap-2 p-1.5 rounded border" style={panelInputBg}>
          <DummieMiniViewport
            pose={activePlaybackPose}
            width={74}
            height={74}
            label={
              playStep === 0
                ? 'Pose A'
                : playStep >= generatedFrames.length + 1
                ? 'Pose B'
                : `#${playStep}`
            }
          />
          <div className="flex-1 flex flex-col items-center gap-1 text-[9px]">
            <div className="w-full px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-400/35 text-center font-semibold text-sky-200">
              Pose A ({poseA.name})
            </div>
            <ArrowDown className="w-3 h-3 opacity-60" />
            <div className="w-full px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/35 text-center font-semibold text-amber-200">
              {generatedFrames.length} Frames Generados (Editables)
            </div>
            <ArrowDown className="w-3 h-3 opacity-60" />
            <div className="w-full px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/35 text-center font-semibold text-emerald-200">
              Pose B ({poseB.name})
            </div>
          </div>
        </div>

        {/* Interactive Strip of Generated Intermediate Frames (Unlocked & Editable) */}
        <div className="flex items-center gap-1 overflow-x-auto pb-1">
          {generatedFrames.map((fr, idx) => {
            const isSel = idx === safeSelIdx;
            const spriteThumb = fr.previewGrid ? pixelGridToDataUrl(fr.previewGrid) : '';
            return (
              <button
                key={fr.id}
                type="button"
                onClick={() => {
                  setSelectedFrameIndex(idx);
                  setPlaying(false);
                  setPlayStep(idx + 1);
                }}
                className="shrink-0 p-1 rounded border flex flex-col items-center gap-0.5 cursor-pointer relative"
                style={{
                  backgroundColor: isSel
                    ? 'color-mix(in srgb, var(--studio-accent) 18%, var(--studio-bg-card))'
                    : 'var(--studio-bg-card)',
                  borderColor: isSel ? 'var(--studio-accent)' : 'var(--studio-border)',
                }}
              >
                <div className="flex items-center gap-0.5">
                  <DummieMiniViewport pose={fr.pose} width={48} height={48} />
                  {spriteThumb && (
                    <img
                      src={spriteThumb}
                      alt={`Sprite #${fr.index}`}
                      className="w-10 h-12 object-contain rounded border canvas-checkerboard"
                      style={{ imageRendering: 'pixelated', borderColor: 'var(--studio-border)' }}
                    />
                  )}
                </div>
                <span className="text-[8px] font-mono">
                  #{fr.index} · {fr.durationMs}ms{fr.manuallyEdited ? ' ✎' : ''}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* EDICIÓN LIBRE DE CADA FRAME (No bloquear resultados) */}
      {selectedGenFrame && (
        <div
          className="p-2 rounded-lg border flex flex-col gap-1.5"
          style={{
            backgroundColor: 'var(--studio-bg-panel)',
            borderColor: 'var(--studio-border)',
          }}
        >
          <div className="flex items-center justify-between text-[9.5px]">
            <span className="font-semibold flex items-center gap-1">
              <Edit3 className="w-3 h-3 text-amber-400" />
              <span>Editar Frame #{selectedGenFrame.index} (Desbloqueado)</span>
            </span>
            <button
              type="button"
              onClick={() => handleResetSingleFrame(safeSelIdx)}
              title="Restaurar este frame a la curva automática"
              className="px-1.5 py-0.5 rounded border text-[8.5px] flex items-center gap-1 cursor-pointer"
              style={panelInputBg}
            >
              <RotateCcw className="w-2.5 h-2.5" />
              <span>Reset</span>
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                onChangeDummiePose(cloneDummiePose(selectedGenFrame.pose), true);
                onStudioNotify?.(
                  `Frame #${selectedGenFrame.index} abierto en Dummie 2.5D para edición libre.`
                );
              }}
              className="flex-1 py-1 px-1.5 rounded border text-[9px] font-medium cursor-pointer"
              style={panelInputBg}
            >
              Abrir en Visor Dummie
            </button>
            <button
              type="button"
              onClick={() => {
                updateGeneratedFramePose(safeSelIdx, () => cloneDummiePose(dummiePose));
                onStudioNotify?.(
                  `Cambios del Dummie guardados en Inbetween #${selectedGenFrame.index}.`
                );
              }}
              className="flex-1 py-1 px-1.5 rounded border text-[9px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--studio-accent) 18%, var(--studio-bg-card))',
                borderColor: 'var(--studio-accent)',
                color: 'var(--studio-text)',
              }}
            >
              <Check className="w-2.5 h-2.5" />
              <span>Guardar Dummie Aquí</span>
            </button>
          </div>

          {/* Direct Inline Bone & Timing Adjustment for Selected Intermediate Frame */}
          <div className="grid grid-cols-2 gap-1 text-[9px]">
            <label className="flex flex-col gap-0.5">
              <span className="opacity-70">Articulación</span>
              <select
                value={editingBoneId}
                onChange={(e) => setEditingBoneId(e.target.value)}
                className="rounded px-1 py-0.5 border text-[9.5px]"
                style={panelInputBg}
              >
                {EDITABLE_BONE_KEYS.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="opacity-70">Duración (ms)</span>
              <input
                type="number"
                min={20}
                max={2000}
                value={selectedGenFrame.durationMs}
                onChange={(e) =>
                  updateGeneratedFramePose(
                    safeSelIdx,
                    (p) => p,
                    Math.max(20, Math.min(2000, Number(e.target.value) || 80))
                  )
                }
                className="rounded px-1.5 py-0.5 border text-[9.5px] font-mono tabular-nums"
                style={panelInputBg}
              />
            </label>
          </div>

          {selectedBone && (
            <div className="flex flex-col gap-1">
              <StudioSlider
                variant="compact"
                label="Giro 2D"
                value={selectedBone.rz}
                min={-180}
                max={180}
                step={1}
                defaultValue={0}
                unit="°"
                onChange={(v) =>
                  updateGeneratedFramePose(safeSelIdx, (p) => {
                    if (p.bones[editingBoneId]) p.bones[editingBoneId].rz = v;
                    return p;
                  })
                }
              />
              <StudioSlider
                variant="compact"
                label="Inclinación"
                value={selectedBone.rx}
                min={-145}
                max={145}
                step={1}
                defaultValue={0}
                unit="°"
                onChange={(v) =>
                  updateGeneratedFramePose(safeSelIdx, (p) => {
                    if (p.bones[editingBoneId]) p.bones[editingBoneId].rx = v;
                    return p;
                  })
                }
              />
              <StudioSlider
                variant="compact"
                label="Altura Raíz"
                value={Math.round(selectedGenFrame.pose.rootOffsetY * 100)}
                min={-40}
                max={40}
                step={1}
                defaultValue={0}
                onChange={(v) =>
                  updateGeneratedFramePose(safeSelIdx, (p) => ({
                    ...p,
                    rootOffsetY: Number((v / 100).toFixed(2)),
                  }))
                }
              />
            </div>
          )}
        </div>
      )}

      {/* Commit to Timeline (Non-destructive new frames) */}
      <button
        type="button"
        disabled={generatedFrames.length === 0}
        onClick={handleCommitToTimeline}
        className="w-full py-2 px-2 rounded font-bold text-[10.5px] flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer"
        style={{
          backgroundColor: 'var(--studio-accent)',
          color: 'var(--studio-accent-text)',
        }}
      >
        <Sparkles className="w-3.5 h-3.5" />
        <span>
          Insertar {generatedFrames.length} Frames Editables en Timeline
        </span>
      </button>
    </div>
  );
};
