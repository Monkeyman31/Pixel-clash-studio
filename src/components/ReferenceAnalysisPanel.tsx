import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Box,
  Compass,
  Crosshair,
  Eye,
  Film,
  FolderPlus,
  GitBranch,
  Grid,
  Image as ImageIcon,
  Layers,
  Maximize2,
  Minimize2,
  Minus,
  MousePointer,
  Pencil,
  Plus,
  RefreshCw,
  Scan,
  Sparkles,
  Tag,
  Trash2,
  Undo2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import {
  DummiePose,
  DummieSketchShape,
  LocalRecognitionMemory,
  MotionReferenceFrame,
  MotionReferenceSourceMode,
  PoseCandidateSolution,
  ReferenceAnalysisLayerCommitPayload,
  ReferenceAnalysisLayerFlags,
  ReferenceLandmarkId,
  ReferenceLayerGenerationMode,
  ReferenceLayerSubKind,
  ReferenceManualTag,
  ReferenceManualTool,
  ReferenceTagRoleCategory,
  TrackedPartObservation,
} from '../types';
import {
  ImportedReferenceSession,
  analyzeReferenceFrameLandmarks,
  buildDummiePoseFromReference,
  buildReferenceAnalysisLayerCommitPayload,
  computeReferenceAnalysisData,
  importMotionReferenceFiles,
  refreshSessionAnalysis,
  trainStructureFromManualTags,
} from '../utils/dummieReferenceEngine';
import {
  buildFrameTrackingReport,
  clearLocalRecognitionMemory,
  detectDetailedFrameParts,
  generateCandidateSolutions,
  loadLocalRecognitionMemory,
  propagatePartsAcrossSequence,
  recordUserPartCorrection,
  sampleLocalPixelSignature,
} from '../utils/dummieTrackingEngine';
import { DummieMiniViewport } from './DummieMiniViewport';
import { ReferenceTimelineStrip } from './ReferenceTimelineStrip';
import { SpritesheetPrepEditor } from './SpritesheetPrepEditor';
import { StudioTopLayerPortal } from './StudioTopLayer';

export interface ReferenceAnalysisPanelProps {
  dummiePose: DummiePose;
  onChangeDummiePose: (next: DummiePose, commitHistory?: boolean) => void;
  refSession: ImportedReferenceSession | null;
  onChangeRefSession: (next: ImportedReferenceSession | null) => void;
  activeRefIndex: number;
  onChangeActiveRefIndex: (idx: number) => void;
  canvasWidth?: number;
  canvasHeight?: number;
  onCommitAnalysisLayers?: (payload: ReferenceAnalysisLayerCommitPayload) => void;
  onSendToMotionTransfer?: () => void;
  onSendPoseToInbetween?: (slot: 'A' | 'B', pose: DummiePose) => void;
  onStudioNotify?: (msg: string) => void;
}

const ANATOMICAL_LANDMARK_META: {
  id: ReferenceLandmarkId;
  label: string;
  partLabel: string;
  color: string;
}[] = [
  { id: 'head', label: 'Cabeza', partLabel: 'Cabeza', color: '#facc15' },
  { id: 'neck', label: 'Cuello', partLabel: 'Cuello', color: '#fde047' },
  { id: 'chest', label: 'Torso', partLabel: 'Torso', color: '#4ade80' },
  { id: 'pelvis', label: 'Pelvis', partLabel: 'Pelvis', color: '#15803d' },
  { id: 'shoulder_l', label: 'Hombro I', partLabel: 'Hombros', color: '#fca5a5' },
  { id: 'elbow_l', label: 'Codo I', partLabel: 'Codos', color: '#ef4444' },
  { id: 'hand_l', label: 'Muñeca I', partLabel: 'Muñecas', color: '#b91c1c' },
  { id: 'shoulder_r', label: 'Hombro D', partLabel: 'Hombros', color: '#fdba74' },
  { id: 'elbow_r', label: 'Codo D', partLabel: 'Codos', color: '#f97316' },
  { id: 'hand_r', label: 'Muñeca D', partLabel: 'Muñecas', color: '#c2410c' },
  { id: 'hip_l', label: 'Muslo I', partLabel: 'Muslos', color: '#93c5fd' },
  { id: 'knee_l', label: 'Rodilla I', partLabel: 'Rodillas', color: '#3b82f6' },
  { id: 'foot_l', label: 'Tobillo I', partLabel: 'Tobillos', color: '#1d4ed8' },
  { id: 'hip_r', label: 'Muslo D', partLabel: 'Muslos', color: '#67e8f9' },
  { id: 'knee_r', label: 'Rodilla D', partLabel: 'Rodillas', color: '#06b6d4' },
  { id: 'foot_r', label: 'Tobillo D', partLabel: 'Tobillos', color: '#0e7490' },
];

const SKELETON_LINKS: [ReferenceLandmarkId, ReferenceLandmarkId][] = [
  ['pelvis', 'chest'],
  ['chest', 'neck'],
  ['neck', 'head'],
  ['chest', 'shoulder_l'],
  ['shoulder_l', 'elbow_l'],
  ['elbow_l', 'hand_l'],
  ['chest', 'shoulder_r'],
  ['shoulder_r', 'elbow_r'],
  ['elbow_r', 'hand_r'],
  ['pelvis', 'hip_l'],
  ['hip_l', 'knee_l'],
  ['knee_l', 'foot_l'],
  ['pelvis', 'hip_r'],
  ['hip_r', 'knee_r'],
  ['knee_r', 'foot_r'],
];

const DEFAULT_ANALYSIS_LAYERS: ReferenceAnalysisLayerFlags = {
  anatomy: true,
  bodyMass: true,
  centerOfGravity: true,
  motionDirection: true,
  motionPoints: true,
  silhouette: false,
  perspective: false,
};

const TAG_PRESETS: {
  label: string;
  category: ReferenceTagRoleCategory;
  color: string;
  attachedBoneId?: string;
}[] = [
  { label: 'Cabeza', category: 'head', color: '#facc15' },
  { label: 'Brazo Delantero', category: 'arm_front', color: '#fb923c' },
  { label: 'Brazo Trasero', category: 'arm_back', color: '#ef4444' },
  { label: 'Mano', category: 'hand', color: '#fca5a5' },
  { label: 'Pierna Trasera', category: 'leg_back', color: '#3b82f6' },
  { label: 'Pierna Delantera', category: 'leg_front', color: '#06b6d4' },
  { label: 'Pie', category: 'foot', color: '#38bdf8' },
  { label: 'Arma', category: 'weapon', color: '#f43f5e', attachedBoneId: 'hand_r' },
  { label: 'Cola', category: 'tail', color: '#a855f7', attachedBoneId: 'pelvis' },
  { label: 'Capa', category: 'cape', color: '#c084fc', attachedBoneId: 'chest' },
  { label: 'Objeto', category: 'object', color: '#22d3ee', attachedBoneId: 'hand_r' },
];

const LAYER_OUTPUT_OPTIONS: { kind: ReferenceLayerSubKind; label: string }[] = [
  { kind: 'silhouette', label: 'Silueta' },
  { kind: 'center_of_gravity', label: 'Centro de Gravedad' },
  { kind: 'volumes', label: 'Volúmenes' },
  { kind: 'joints', label: 'Articulaciones' },
  { kind: 'notes', label: 'Notas' },
];

export const ReferenceAnalysisPanel: React.FC<ReferenceAnalysisPanelProps> = ({
  dummiePose,
  onChangeDummiePose,
  refSession,
  onChangeRefSession,
  activeRefIndex,
  onChangeActiveRefIndex,
  canvasWidth = 64,
  canvasHeight = 64,
  onCommitAnalysisLayers,
  onSendToMotionTransfer,
  onSendPoseToInbetween,
  onStudioNotify,
}) => {
  const [inputMode, setInputMode] = useState<MotionReferenceSourceMode>('single_frame');
  const [workspaceTab, setWorkspaceTab] = useState<'analysis' | 'prep'>('analysis');
  const [expandedStudioModal, setExpandedStudioModal] = useState<boolean>(false);
  const [showDummiePreliminary, setShowDummiePreliminary] = useState<boolean>(true);

  const [manualTool, setManualTool] = useState<ReferenceManualTool>('point');
  const [activePlaceLandmarkId, setActivePlaceLandmarkId] =
    useState<ReferenceLandmarkId>('hand_r');
  const [analysisLayers, setAnalysisLayers] =
    useState<ReferenceAnalysisLayerFlags>(DEFAULT_ANALYSIS_LAYERS);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);

  // Manual Tagging State ("Etiquetar Parte")
  const [tagLabelInput, setTagLabelInput] = useState<string>('Arma');
  const [tagCategory, setTagCategory] = useState<ReferenceTagRoleCategory>('weapon');
  const [tagColor, setTagColor] = useState<string>('#f43f5e');
  const [tagBoneId, setTagBoneId] = useState<string>('hand_r');

  // Layer Generation Options (Opción A, B, C)
  const [selectedEmitKinds, setSelectedEmitKinds] = useState<ReferenceLayerSubKind[]>([
    'silhouette',
    'center_of_gravity',
    'volumes',
    'joints',
    'notes',
  ]);
  const [emitIncludeVectors, setEmitIncludeVectors] = useState<boolean>(false);

  // Intelligent Multi-Frame Tracking & Local Learning State
  const [learningMemory, setLearningMemory] = useState<LocalRecognitionMemory>(() =>
    loadLocalRecognitionMemory()
  );
  const [showTrackedPins, setShowTrackedPins] = useState<boolean>(true);
  const [selectedTrackedPartId, setSelectedTrackedPartId] = useState<string | null>(null);
  const [attemptSeed, setAttemptSeed] = useState<number>(0);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<
    | { kind: 'landmark'; landmarkId: ReferenceLandmarkId }
    | { kind: 'tag'; tagId: string }
    | { kind: 'tracked_part'; partId: string; autoX: number; autoY: number }
    | { kind: 'shape'; shapeId: string; x1: number; y1: number; freehand?: boolean }
    | null
  >(null);

  useEffect(() => {
    if (!playing || !refSession || refSession.frames.length <= 1) return;
    const cur = refSession.frames[activeRefIndex] || refSession.frames[0];
    const delay = Math.max(45, Math.min(800, cur?.delayMs || 100));
    const t = window.setTimeout(() => {
      onChangeActiveRefIndex((activeRefIndex + 1) % refSession.frames.length);
    }, delay);
    return () => window.clearTimeout(t);
  }, [playing, refSession, activeRefIndex, onChangeActiveRefIndex]);

  const activeFrame: MotionReferenceFrame | null = useMemo(() => {
    if (!refSession || refSession.frames.length === 0) return null;
    return refSession.frames[Math.min(activeRefIndex, refSession.frames.length - 1)] || null;
  }, [refSession, activeRefIndex]);

  const activeAnalysis = useMemo(() => {
    if (!activeFrame) return null;
    if (activeFrame.analysis) return activeFrame.analysis;
    const prev = activeRefIndex > 0 && refSession ? refSession.frames[activeRefIndex - 1] : null;
    const next =
      refSession && activeRefIndex < refSession.frames.length - 1
        ? refSession.frames[activeRefIndex + 1]
        : null;
    return computeReferenceAnalysisData(
      activeFrame.grid,
      activeFrame.landmarks,
      prev,
      next,
      refSession?.frames
    );
  }, [activeFrame, activeRefIndex, refSession]);

  // Live Preliminary Dummie Preview computed from current reference frame
  const preliminaryPose = useMemo(() => {
    if (!activeFrame) return dummiePose;
    return activeFrame.pose || buildDummiePoseFromReference(activeFrame, dummiePose);
  }, [activeFrame, dummiePose]);

  const triggerImportForMode = (mode: MotionReferenceSourceMode) => {
    setInputMode(mode);
    fileInputRef.current?.click();
  };

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setLoading(true);
    try {
      const files = Array.from(fileList);
      const effectiveMode = files.length > 1 ? 'png_sequence' : inputMode;
      const session = await importMotionReferenceFiles(files, effectiveMode);

      // Run initial detailed body part detection on Frame 1 using local learning memory
      if (session.frames.length > 0) {
        const f0 = session.frames[0];
        const det = detectDetailedFrameParts(f0, learningMemory, 0);
        const cands = generateCandidateSolutions(
          { ...f0, landmarks: det.landmarks, trackedParts: det.parts, trackingReport: det.report },
          null,
          session.frames[1] || null,
          learningMemory,
          0,
          dummiePose
        );
        session.frames[0] = {
          ...f0,
          landmarks: det.landmarks,
          trackedParts: det.parts,
          trackingReport: det.report,
          candidateSolutions: cands,
          selectedCandidateId: 'A',
          pose: cands[0]?.pose || f0.pose,
        };
      }

      onChangeRefSession(session);
      onChangeActiveRefIndex(0);
      setPlaying(false);
      setWorkspaceTab(session.mode === 'spritesheet' ? 'prep' : 'analysis');
      onStudioNotify?.(
        session.mode === 'spritesheet'
          ? `Spritesheet cargado (${session.frames.length} frames detectados). Ajusta o dibuja cajas individuales, bloquea los correctos o usa Detectar por Silueta.`
          : `Referencia cargada en Vista de Análisis: ${session.sourceName} (${session.frames.length} frame${
              session.frames.length === 1 ? '' : 's'
            }).`
      );
    } catch (err) {
      onStudioNotify?.(
        err instanceof Error ? err.message : 'No se pudo cargar la referencia visual.'
      );
    } finally {
      setLoading(false);
    }
  };

  const updateActiveFrame = (updater: (fr: MotionReferenceFrame) => MotionReferenceFrame) => {
    if (!refSession) return;
    const nextFrames = refSession.frames.map((fr, idx) =>
      idx === activeRefIndex ? updater(fr) : fr
    );
    const refreshed = refreshSessionAnalysis(nextFrames);
    onChangeRefSession({ ...refSession, frames: refreshed });
  };

  const runIntelligentDetectionOnActiveFrame = (nextSeed: number, notifyLabel?: string) => {
    if (!activeFrame || !refSession) return;
    setAttemptSeed(nextSeed);
    const prev = activeRefIndex > 0 ? refSession.frames[activeRefIndex - 1] : null;
    const next =
      activeRefIndex < refSession.frames.length - 1 ? refSession.frames[activeRefIndex + 1] : null;
    const det = detectDetailedFrameParts(activeFrame, learningMemory, nextSeed);
    const updatedFr: MotionReferenceFrame = {
      ...activeFrame,
      landmarks: det.landmarks,
      trackedParts: det.parts,
      trackingReport: det.report,
      confidence: det.report.overallConfidence,
    };
    const candidates = generateCandidateSolutions(
      updatedFr,
      prev,
      next,
      learningMemory,
      nextSeed,
      dummiePose
    );
    updatedFr.candidateSolutions = candidates;
    updatedFr.selectedCandidateId = 'A';
    updatedFr.pose = candidates[0]?.pose || buildDummiePoseFromReference(updatedFr, dummiePose);

    const nextFrames = refSession.frames.map((fr, idx) =>
      idx === activeRefIndex ? updatedFr : fr
    );
    onChangeRefSession({ ...refSession, frames: refreshSessionAnalysis(nextFrames) });
    if (updatedFr.pose) {
      onChangeDummiePose(updatedFr.pose, true);
    }
    onStudioNotify?.(
      notifyLabel ||
        `Partes detectadas (${det.report.hitsCount} aciertos · ${det.report.doubtsCount} dudas · ${det.report.errorsCount} errores).`
    );
  };

  const handlePropagateToSequence = () => {
    if (!activeFrame || !refSession) return;
    const baseParts =
      activeFrame.trackedParts && activeFrame.trackedParts.length > 0
        ? activeFrame.trackedParts
        : detectDetailedFrameParts(activeFrame, learningMemory, attemptSeed).parts;

    const propagated = propagatePartsAcrossSequence(
      refSession.frames,
      activeRefIndex,
      baseParts,
      learningMemory
    );
    onChangeRefSession({ ...refSession, frames: propagated });
    if (propagated[activeRefIndex]?.pose) {
      onChangeDummiePose(propagated[activeRefIndex].pose!, true);
    }
    const totalDoubts = propagated.reduce((s, f) => s + (f.trackingReport?.doubtsCount || 0), 0);
    const totalErrors = propagated.reduce((s, f) => s + (f.trackingReport?.errorsCount || 0), 0);
    onStudioNotify?.(
      `Identidad y partes propagadas a ${propagated.length} frames (${totalDoubts} dudas, ${totalErrors} errores probables).`
    );
  };

  const handleApplyCandidateSolution = (cand: PoseCandidateSolution) => {
    if (!activeFrame || !refSession) return;
    updateActiveFrame((fr) => ({
      ...fr,
      landmarks: cand.landmarks,
      pose: cand.pose,
      selectedCandidateId: cand.id,
      confidence: cand.confidence,
    }));
    onChangeDummiePose(cand.pose, true);
    onStudioNotify?.(`${cand.title} aplicada al frame y al Dummie.`);
  };

  const handleAutoAnalyzeFrame = () => {
    if (!activeFrame) return;
    runIntelligentDetectionOnActiveFrame(0);
  };

  const handleTrainStructureFromTags = () => {
    if (!activeFrame || !refSession) return;
    const prev = activeRefIndex > 0 ? refSession.frames[activeRefIndex - 1] : null;
    const next =
      activeRefIndex < refSession.frames.length - 1 ? refSession.frames[activeRefIndex + 1] : null;
    const result = trainStructureFromManualTags(
      activeFrame,
      dummiePose,
      prev,
      next,
      refSession.frames
    );
    const det = detectDetailedFrameParts(result.updatedFrame, learningMemory, attemptSeed);
    const nextFrames = refSession.frames.map((fr, idx) =>
      idx === activeRefIndex
        ? {
            ...result.updatedFrame,
            trackedParts: det.parts,
            trackingReport: det.report,
          }
        : fr
    );
    onChangeRefSession({ ...refSession, frames: nextFrames });
    onChangeDummiePose(result.pose, true);
    onStudioNotify?.(
      `Estructura corporal y jerarquía reconstruidas (${result.hierarchy.length} nodos conectados).`
    );
  };

  const handleGenerateCompatibleDummie = () => {
    if (!activeFrame) return;
    const generated = buildDummiePoseFromReference(activeFrame, dummiePose);
    updateActiveFrame((fr) => ({ ...fr, pose: generated }));
    onChangeDummiePose(generated, true);
    onStudioNotify?.(
      `Dummie 2.5D generado desde Vista de Análisis (#${activeFrame.index + 1}). Totalmente editable.`
    );
  };

  const handleGenerateAllSequenceDummies = () => {
    if (!refSession) return;
    const updatedFrames = refSession.frames.map((fr) => ({
      ...fr,
      pose: buildDummiePoseFromReference(fr, dummiePose),
    }));
    onChangeRefSession({ ...refSession, frames: updatedFrames });
    if (updatedFrames[activeRefIndex]?.pose) {
      onChangeDummiePose(updatedFrames[activeRefIndex].pose!, true);
    }
    onStudioNotify?.(
      `Esqueletos Dummie reconstruidos para los ${updatedFrames.length} fotogramas.`
    );
  };

  const handleEmitLayersToProject = (mode: ReferenceLayerGenerationMode) => {
    if (!activeFrame || !activeAnalysis) return;
    if (!onCommitAnalysisLayers) {
      onStudioNotify?.('Conecta el lienzo principal para generar capas de análisis.');
      return;
    }
    const kinds: ReferenceLayerSubKind[] =
      selectedEmitKinds.length > 0
        ? selectedEmitKinds
        : ['silhouette', 'center_of_gravity', 'volumes', 'joints', 'notes'];
    const payload = buildReferenceAnalysisLayerCommitPayload(
      activeFrame,
      activeAnalysis,
      canvasWidth,
      canvasHeight,
      mode,
      kinds,
      emitIncludeVectors,
      'Análisis Referencia'
    );
    onCommitAnalysisLayers(payload);
  };

  const getNormPoint = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return { x: 0.5, y: 0.5 };
    return {
      x: Math.max(0.01, Math.min(0.99, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0.01, Math.min(0.99, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activeFrame) return;
    const pt = getNormPoint(e);

    if (manualTool === 'tag') {
      e.currentTarget.setPointerCapture(e.pointerId);
      const newTag: ReferenceManualTag = {
        id: `tag-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        label: tagLabelInput.trim() || 'Parte',
        category: tagCategory,
        x: pt.x,
        y: pt.y,
        color: tagColor,
        attachedBoneId: tagBoneId,
      };
      dragStateRef.current = { kind: 'tag', tagId: newTag.id };
      updateActiveFrame((fr) => ({
        ...fr,
        manualTags: [...(fr.manualTags || []), newTag],
      }));
      return;
    }

    if (manualTool === 'point') {
      e.currentTarget.setPointerCapture(e.pointerId);
      dragStateRef.current = { kind: 'landmark', landmarkId: activePlaceLandmarkId };
      updateActiveFrame((fr) => ({
        ...fr,
        landmarks: {
          ...fr.landmarks,
          [activePlaceLandmarkId]: pt,
        },
      }));
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    const id = `ref-mk-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const colorMap: Record<Exclude<ReferenceManualTool, 'point' | 'tag'>, string> = {
      line: '#f97316',
      box: '#4ade80',
      volume: '#facc15',
      cylinder: '#38bdf8',
      sketch: '#ec4899',
    };
    const shapeType: DummieSketchShape['type'] =
      manualTool === 'sketch'
        ? 'freehand'
        : manualTool === 'volume'
        ? 'volume'
        : manualTool;

    const newShape: DummieSketchShape = {
      id,
      type: shapeType,
      x1: pt.x,
      y1: pt.y,
      x2: pt.x,
      y2: pt.y,
      points: manualTool === 'sketch' ? [pt] : undefined,
      color: colorMap[manualTool],
    };
    dragStateRef.current = {
      kind: 'shape',
      shapeId: id,
      x1: pt.x,
      y1: pt.y,
      freehand: manualTool === 'sketch',
    };
    updateActiveFrame((fr) => ({
      ...fr,
      sketchShapes: [...fr.sketchShapes, newShape],
    }));
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragStateRef.current;
    if (!d || !activeFrame) return;
    const pt = getNormPoint(e);
    if (d.kind === 'landmark') {
      updateActiveFrame((fr) => ({
        ...fr,
        landmarks: { ...fr.landmarks, [d.landmarkId]: pt },
      }));
    } else if (d.kind === 'tracked_part') {
      updateActiveFrame((fr) => {
        const nextParts: TrackedPartObservation[] = (fr.trackedParts || []).map((tp) => {
          if (tp.partId !== d.partId) return tp;
          const sig = sampleLocalPixelSignature(fr.grid, pt.x, pt.y, 0.058);
          return {
            ...tp,
            x: Number(pt.x.toFixed(3)),
            y: Number(pt.y.toFixed(3)),
            dominantRgb: sig.dominantRgb,
            pixelMass: sig.pixelMass,
            aspectRatio: sig.aspectRatio,
            confidence: 0.96,
            status: 'acierto' as const,
            manuallyPinned: true,
          };
        });
        const moved = nextParts.find((p) => p.partId === d.partId);
        const nextLm =
          moved?.mappedLandmark
            ? { ...fr.landmarks, [moved.mappedLandmark]: pt }
            : fr.landmarks;
        const updatedFr: MotionReferenceFrame = {
          ...fr,
          landmarks: nextLm,
          trackedParts: nextParts,
          trackingReport: buildFrameTrackingReport(fr.id, fr.index, nextParts),
        };
        updatedFr.pose = buildDummiePoseFromReference(updatedFr, dummiePose);
        return updatedFr;
      });
    } else if (d.kind === 'tag') {
      updateActiveFrame((fr) => ({
        ...fr,
        manualTags: (fr.manualTags || []).map((t) =>
          t.id === d.tagId ? { ...t, x: pt.x, y: pt.y } : t
        ),
      }));
    } else if (d.kind === 'shape') {
      updateActiveFrame((fr) => ({
        ...fr,
        sketchShapes: fr.sketchShapes.map((s) => {
          if (s.id !== d.shapeId) return s;
          if (d.freehand) {
            return {
              ...s,
              x2: pt.x,
              y2: pt.y,
              points: [...(s.points || []), pt],
            };
          }
          return { ...s, x2: pt.x, y2: pt.y };
        }),
      }));
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragStateRef.current;
    if (!d) return;
    dragStateRef.current = null;

    // Local Learning: record persistent part correction when user repositions a tracked part pin
    if (d.kind === 'tracked_part' && activeFrame) {
      const part = (activeFrame.trackedParts || []).find((p) => p.partId === d.partId);
      if (part) {
        const nextMem = recordUserPartCorrection(
          learningMemory,
          activeFrame.grid,
          part.partId,
          part.label,
          part.x,
          part.y,
          d.autoX,
          d.autoY
        );
        setLearningMemory(nextMem);
        if (activeFrame.pose) {
          onChangeDummiePose(activeFrame.pose, true);
        }
        onStudioNotify?.(
          `Corrección aprendida para "${part.label}" (${nextMem.totalCorrections} en memoria local).`
        );
      }
    }

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const panelInputBg: React.CSSProperties = {
    backgroundColor: 'var(--studio-bg-card)',
    borderColor: 'var(--studio-border)',
    color: 'var(--studio-text)',
  };

  const renderAnalysisViewport = (expanded: boolean) => {
    if (!activeFrame) return null;
    const ptsAttr = (pts?: { x: number; y: number }[]) =>
      pts ? pts.map((p) => `${(p.x * 100).toFixed(1)},${(p.y * 100).toFixed(1)}`).join(' ') : '';

    return (
      <div
        className={`grid ${
          showDummiePreliminary ? (expanded ? 'grid-cols-3' : 'grid-cols-1') : 'grid-cols-1'
        } gap-2`}
      >
        {/* Dedicated Vista de Análisis Canvas */}
        <div
          className={`${
            showDummiePreliminary && expanded ? 'col-span-2' : 'col-span-1'
          } rounded-lg border overflow-hidden flex flex-col`}
          style={{
            backgroundColor: '#090d16',
            borderColor: 'var(--studio-border-strong)',
          }}
        >
          <div className="px-2 py-1 border-b border-slate-800/80 flex items-center justify-between text-[9px] bg-slate-950/70">
            <span className="font-semibold text-sky-300">
              Vista de Análisis · {activeFrame.name || `Frame ${activeFrame.index + 1}`}
            </span>
            <span className="font-mono tabular-nums text-slate-400">
              Detección {Math.round(activeFrame.confidence * 100)}%
              {analysisLayers.perspective && activeAnalysis
                ? ` · Yaw ${activeAnalysis.perspectiveCue.estimatedYawDeg}°`
                : ''}
            </span>
          </div>

          <div
            ref={canvasRef}
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
            className={`relative w-full ${
              expanded ? 'h-96' : 'h-56'
            } flex items-center justify-center overflow-hidden touch-none`}
            style={{ cursor: manualTool === 'point' ? 'default' : 'crosshair' }}
          >
            {/* Reference Raster (preserved intact, never modified directly) */}
            <img
              src={activeFrame.dataUrl}
              alt={`Referencia ${activeFrame.index + 1}`}
              draggable={false}
              className="w-full h-full object-contain pointer-events-none select-none"
              style={{
                imageRendering: 'pixelated',
                opacity: analysisLayers.silhouette ? 0.45 : 0.92,
              }}
            />

            {/* Layer: Silueta */}
            {analysisLayers.silhouette && activeAnalysis?.silhouetteMaskDataUrl && (
              <img
                src={activeAnalysis.silhouetteMaskDataUrl}
                alt="Silueta"
                draggable={false}
                className="absolute inset-0 w-full h-full object-contain pointer-events-none select-none"
                style={{ imageRendering: 'pixelated' }}
              />
            )}

            {/* Geometric SVG Overlay Layers */}
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full pointer-events-none"
            >
              {/* Perspectiva */}
              {analysisLayers.perspective && activeAnalysis && (
                <g opacity={0.88}>
                  <line
                    x1={0}
                    y1={activeAnalysis.perspectiveCue.horizonY * 100}
                    x2={100}
                    y2={activeAnalysis.perspectiveCue.horizonY * 100}
                    stroke="#38bdf8"
                    strokeWidth={0.45}
                    strokeDasharray="2 1.5"
                  />
                  <rect
                    x={activeAnalysis.silhouetteBBox.minX * 100}
                    y={activeAnalysis.silhouetteBBox.minY * 100}
                    width={Math.max(
                      4,
                      (activeAnalysis.silhouetteBBox.maxX - activeAnalysis.silhouetteBBox.minX) * 100
                    )}
                    height={Math.max(
                      4,
                      (activeAnalysis.silhouetteBBox.maxY - activeAnalysis.silhouetteBBox.minY) * 100
                    )}
                    fill="none"
                    stroke="rgba(56,189,248,0.45)"
                    strokeWidth={0.4}
                    strokeDasharray="1.5 1.5"
                  />
                  {activeFrame.landmarks.shoulder_l && activeFrame.landmarks.shoulder_r && (
                    <line
                      x1={activeFrame.landmarks.shoulder_l.x * 100}
                      y1={activeFrame.landmarks.shoulder_l.y * 100}
                      x2={activeFrame.landmarks.shoulder_r.x * 100}
                      y2={activeFrame.landmarks.shoulder_r.y * 100}
                      stroke="#fbbf24"
                      strokeWidth={0.75}
                    />
                  )}
                  {activeFrame.landmarks.hip_l && activeFrame.landmarks.hip_r && (
                    <line
                      x1={activeFrame.landmarks.hip_l.x * 100}
                      y1={activeFrame.landmarks.hip_l.y * 100}
                      x2={activeFrame.landmarks.hip_r.x * 100}
                      y2={activeFrame.landmarks.hip_r.y * 100}
                      stroke="#fbbf24"
                      strokeWidth={0.75}
                    />
                  )}
                </g>
              )}

              {/* Reconstructed Geometric Masa Corporal (Prisms, Polygons, Boxes, Simplified Cylinders) */}
              {analysisLayers.bodyMass &&
                activeAnalysis?.bodyMassRegions.map((reg) => (
                  <g key={reg.id}>
                    {reg.sideFaceCorners && reg.sideFaceCorners.length >= 3 && (
                      <polygon
                        points={ptsAttr(reg.sideFaceCorners)}
                        fill={reg.color}
                        fillOpacity={0.28}
                        stroke={reg.color}
                        strokeWidth={0.45}
                      />
                    )}
                    {reg.topCapCorners && reg.topCapCorners.length >= 3 && (
                      <polygon
                        points={ptsAttr(reg.topCapCorners)}
                        fill={reg.color}
                        fillOpacity={0.14}
                        stroke={reg.color}
                        strokeWidth={0.42}
                      />
                    )}
                    {reg.corners && reg.corners.length >= 3 && (
                      <polygon
                        points={ptsAttr(reg.corners)}
                        fill={reg.color}
                        fillOpacity={0.2}
                        stroke={reg.color}
                        strokeWidth={0.62}
                        strokeLinejoin="miter"
                      />
                    )}
                    {reg.axisFrom && reg.axisTo && (
                      <line
                        x1={reg.axisFrom.x * 100}
                        y1={reg.axisFrom.y * 100}
                        x2={reg.axisTo.x * 100}
                        y2={reg.axisTo.y * 100}
                        stroke={reg.color}
                        strokeWidth={0.45}
                        strokeDasharray="1.2 1"
                        opacity={0.85}
                      />
                    )}
                  </g>
                ))}

              {/* Puntos de Movimiento & Dirección */}
              {(analysisLayers.motionPoints || analysisLayers.motionDirection) && activeAnalysis && (
                <g>
                  {activeAnalysis.motionDirection.arcPoints &&
                    activeAnalysis.motionDirection.arcPoints.length > 1 && (
                      <polyline
                        fill="none"
                        stroke="#c084fc"
                        strokeWidth={0.7}
                        strokeDasharray="1.6 1"
                        points={ptsAttr(activeAnalysis.motionDirection.arcPoints)}
                      />
                    )}
                  {(() => {
                    const ox = activeAnalysis.motionDirection.originX * 100;
                    const oy = activeAnalysis.motionDirection.originY * 100;
                    const tx = Math.max(
                      4,
                      Math.min(96, ox + activeAnalysis.motionDirection.dx * 100 * 0.9)
                    );
                    const ty = Math.max(
                      4,
                      Math.min(96, oy + activeAnalysis.motionDirection.dy * 100 * 0.9)
                    );
                    return (
                      <g>
                        <line
                          x1={ox}
                          y1={oy}
                          x2={tx}
                          y2={ty}
                          stroke="#e879f9"
                          strokeWidth={1.05}
                          strokeLinecap="round"
                        />
                        <circle cx={tx} cy={ty} r={1.5} fill="#e879f9" />
                      </g>
                    );
                  })()}
                  {analysisLayers.motionPoints &&
                    activeAnalysis.motionDirection.motionPoints?.map((mp, idx) => (
                      <g key={`mp-${idx}`}>
                        <polygon
                          points={`${mp.x * 100},${mp.y * 100 - 1.6} ${mp.x * 100 + 1.6},${
                            mp.y * 100
                          } ${mp.x * 100},${mp.y * 100 + 1.6} ${mp.x * 100 - 1.6},${mp.y * 100}`}
                          fill={mp.kind === 'key' ? '#e879f9' : '#38bdf8'}
                          stroke="#090d16"
                          strokeWidth={0.35}
                        />
                      </g>
                    ))}
                </g>
              )}

              {/* Centro de Gravedad */}
              {analysisLayers.centerOfGravity && activeAnalysis && (
                <g>
                  <line
                    x1={activeAnalysis.centerOfGravity.x * 100}
                    y1={activeAnalysis.centerOfGravity.y * 100}
                    x2={activeAnalysis.centerOfGravity.x * 100}
                    y2={activeAnalysis.centerOfGravity.groundY * 100}
                    stroke="#fbbf24"
                    strokeWidth={0.65}
                    strokeDasharray="1.5 1.2"
                  />
                  <line
                    x1={activeAnalysis.centerOfGravity.footLeftX * 100}
                    y1={activeAnalysis.centerOfGravity.groundY * 100}
                    x2={activeAnalysis.centerOfGravity.footRightX * 100}
                    y2={activeAnalysis.centerOfGravity.groundY * 100}
                    stroke={activeAnalysis.centerOfGravity.balanced ? '#34d399' : '#f43f5e'}
                    strokeWidth={1.1}
                  />
                  <circle
                    cx={activeAnalysis.centerOfGravity.x * 100}
                    cy={activeAnalysis.centerOfGravity.y * 100}
                    r={2.1}
                    fill="#fbbf24"
                    stroke="#090d16"
                    strokeWidth={0.55}
                  />
                </g>
              )}

              {/* Manual Shapes & Modo Boceto */}
              {activeFrame.sketchShapes.map((sk) => {
                const x1 = sk.x1 * 100;
                const y1 = sk.y1 * 100;
                const x2 = sk.x2 * 100;
                const y2 = sk.y2 * 100;
                const col = sk.color || '#38bdf8';
                if (sk.type === 'freehand' && sk.points && sk.points.length > 1) {
                  return (
                    <polyline
                      key={sk.id}
                      fill="none"
                      stroke={col}
                      strokeWidth={1.1}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={ptsAttr(sk.points)}
                    />
                  );
                }
                if (sk.type === 'circle' || sk.type === 'volume') {
                  return (
                    <ellipse
                      key={sk.id}
                      cx={(x1 + x2) * 0.5}
                      cy={(y1 + y2) * 0.5}
                      rx={Math.max(1.8, Math.abs(x2 - x1) * 0.5)}
                      ry={Math.max(1.8, Math.abs(y2 - y1) * 0.5)}
                      fill={sk.type === 'volume' ? col : 'none'}
                      fillOpacity={sk.type === 'volume' ? 0.2 : 0}
                      stroke={col}
                      strokeWidth={0.95}
                    />
                  );
                }
                if (sk.type === 'box') {
                  return (
                    <rect
                      key={sk.id}
                      x={Math.min(x1, x2)}
                      y={Math.min(y1, y2)}
                      width={Math.max(2, Math.abs(x2 - x1))}
                      height={Math.max(2, Math.abs(y2 - y1))}
                      fill="none"
                      stroke={col}
                      strokeWidth={0.95}
                    />
                  );
                }
                return (
                  <line
                    key={sk.id}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={col}
                    strokeWidth={sk.type === 'cylinder' ? 2.6 : 1.05}
                    strokeLinecap="round"
                    opacity={sk.type === 'cylinder' ? 0.65 : 0.95}
                  />
                );
              })}

              {/* Anatomía Links */}
              {analysisLayers.anatomy &&
                SKELETON_LINKS.map(([a, b]) => {
                  const pa = activeFrame.landmarks[a];
                  const pb = activeFrame.landmarks[b];
                  if (!pa || !pb) return null;
                  return (
                    <line
                      key={`${a}-${b}`}
                      x1={pa.x * 100}
                      y1={pa.y * 100}
                      x2={pb.x * 100}
                      y2={pb.y * 100}
                      stroke="rgba(255,255,255,0.78)"
                      strokeWidth={0.75}
                    />
                  );
                })}
            </svg>

            {/* Draggable Joint Pins */}
            {analysisLayers.anatomy &&
              ANATOMICAL_LANDMARK_META.map((lmMeta) => {
                const pt = activeFrame.landmarks[lmMeta.id];
                if (!pt) return null;
                const isActivePlace =
                  manualTool === 'point' && activePlaceLandmarkId === lmMeta.id;
                return (
                  <div
                    key={lmMeta.id}
                    title={`${lmMeta.label} (${lmMeta.partLabel})`}
                    onPointerDown={(e) => {
                      if (manualTool !== 'point') return;
                      e.stopPropagation();
                      setActivePlaceLandmarkId(lmMeta.id);
                      canvasRef.current?.setPointerCapture(e.pointerId);
                      dragStateRef.current = { kind: 'landmark', landmarkId: lmMeta.id };
                    }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border shadow cursor-grab active:cursor-grabbing"
                    style={{
                      left: `${pt.x * 100}%`,
                      top: `${pt.y * 100}%`,
                      width: isActivePlace ? 12 : 9,
                      height: isActivePlace ? 12 : 9,
                      backgroundColor: lmMeta.color,
                      borderColor: isActivePlace ? '#ffffff' : '#090d16',
                      pointerEvents: manualTool === 'point' ? 'auto' : 'none',
                    }}
                  />
                );
              })}

            {/* Draggable Tracked Persistent-Identity Part Pins (Aciertos / Dudas / Errores) */}
            {showTrackedPins &&
              (activeFrame.trackedParts || []).map((tp) => {
                const statusBorder =
                  tp.status === 'acierto'
                    ? '#22c55e'
                    : tp.status === 'duda'
                    ? '#f59e0b'
                    : '#f43f5e';
                const isSel = selectedTrackedPartId === tp.partId;
                return (
                  <div
                    key={`tp-${tp.partId}`}
                    title={`${tp.label} · ${Math.round(tp.confidence * 100)}% (${tp.status}) · Arrastrar para corregir y enseñar`}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setSelectedTrackedPartId(tp.partId);
                      canvasRef.current?.setPointerCapture(e.pointerId);
                      dragStateRef.current = {
                        kind: 'tracked_part',
                        partId: tp.partId,
                        autoX: tp.x,
                        autoY: tp.y,
                      };
                    }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 cursor-grab active:cursor-grabbing group"
                    style={{
                      left: `${tp.x * 100}%`,
                      top: `${tp.y * 100}%`,
                      zIndex: isSel ? 30 : 20,
                    }}
                  >
                    <div
                      className="rounded-full border-2 shadow"
                      style={{
                        width: isSel ? 13 : 10,
                        height: isSel ? 13 : 10,
                        backgroundColor: tp.color,
                        borderColor: statusBorder,
                        boxShadow: isSel ? `0 0 0 2px #ffffff` : undefined,
                      }}
                    />
                    {isSel && (
                      <span
                        className="absolute left-3 -top-2 px-1 py-0.2 rounded text-[7.5px] font-bold whitespace-nowrap border pointer-events-none"
                        style={{
                          backgroundColor: 'rgba(9,13,22,0.92)',
                          borderColor: statusBorder,
                          color: '#f8fafc',
                        }}
                      >
                        {tp.label} ({Math.round(tp.confidence * 100)}%)
                      </span>
                    )}
                  </div>
                );
              })}

            {/* Draggable Manual Part Tags ("Etiquetar Parte") */}
            {(activeFrame.manualTags || []).map((tag) => (
              <div
                key={tag.id}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  canvasRef.current?.setPointerCapture(e.pointerId);
                  dragStateRef.current = { kind: 'tag', tagId: tag.id };
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 px-1 py-0.5 rounded border text-[8px] font-bold shadow cursor-grab active:cursor-grabbing whitespace-nowrap"
                style={{
                  left: `${tag.x * 100}%`,
                  top: `${tag.y * 100}%`,
                  backgroundColor: 'rgba(9,13,22,0.88)',
                  borderColor: tag.color,
                  color: tag.color,
                }}
              >
                {tag.label}
              </div>
            ))}
          </div>
        </div>

        {/* Preliminary Dummie Preview (Separate from Original Reference) */}
        {showDummiePreliminary && (
          <div
            className="rounded-lg border overflow-hidden flex flex-col"
            style={{
              backgroundColor: 'var(--studio-bg-panel)',
              borderColor: 'var(--studio-border)',
            }}
          >
            <div className="px-2 py-1 border-b border-slate-800/60 flex items-center justify-between text-[9px]">
              <span className="font-semibold text-emerald-400">Dummie Preliminar</span>
              <span className="text-[8.5px] opacity-70">
                {preliminaryPose.customLimbs.length > 0
                  ? `+${preliminaryPose.customLimbs.length} partes`
                  : '2.5D'}
              </span>
            </div>
            <div className="p-1 flex items-center justify-center flex-1">
              <DummieMiniViewport
                pose={preliminaryPose}
                height={expanded ? 340 : 120}
                label="Estructura reconstruida en tiempo real"
              />
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderWorkspaceContent = (expanded: boolean) => (
    <div className="flex flex-col gap-2 text-[11px] select-none" style={{ color: 'var(--studio-text)' }}>
      {/* Import Header */}
      <div
        className="p-2 rounded-lg border flex flex-col gap-1.5"
        style={{
          backgroundColor: 'var(--studio-bg-panel)',
          borderColor: 'var(--studio-border)',
        }}
      >
        <div className="flex items-center justify-between gap-1">
          <span
            className="text-[10px] font-bold flex items-center gap-1"
            style={{ color: 'var(--studio-accent)' }}
          >
            <Scan className="w-3.5 h-3.5" />
            <span>Análisis y Preparación de Referencias</span>
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setExpandedStudioModal((v) => !v)}
              title={expanded ? 'Volver al panel lateral' : 'Abrir Vista Estudio Ampliada'}
              className="px-1.5 py-0.5 rounded border text-[9px] flex items-center gap-1 cursor-pointer"
              style={panelInputBg}
            >
              {expanded ? (
                <>
                  <Minimize2 className="w-3 h-3" />
                  <span>Reducir</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3 h-3" />
                  <span>Vista Ampliada</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* 4 Input Modes */}
        <div className="grid grid-cols-4 gap-1">
          {(
            [
              { id: 'single_frame', label: 'Imagen', sub: '1 pose', icon: ImageIcon, col: 'text-sky-400' },
              { id: 'spritesheet', label: 'Sheet', sub: 'Divisor', icon: Grid, col: 'text-amber-400' },
              { id: 'gif', label: 'GIF/WebP', sub: 'Timeline', icon: Film, col: 'text-emerald-400' },
              { id: 'png_sequence', label: 'Secuencia', sub: 'Frames', icon: Layers, col: 'text-violet-400' },
            ] as const
          ).map((m) => {
            const Icon = m.icon;
            const isSelected = (refSession?.mode || inputMode) === m.id;
            return (
              <button
                key={m.id}
                type="button"
                disabled={loading}
                onClick={() => triggerImportForMode(m.id)}
                className="p-1 rounded border flex flex-col items-center justify-center gap-0.5 cursor-pointer hover:opacity-90"
                style={{
                  backgroundColor: isSelected
                    ? 'color-mix(in srgb, var(--studio-accent) 16%, var(--studio-bg-card))'
                    : 'var(--studio-bg-card)',
                  borderColor: isSelected ? 'var(--studio-accent)' : 'var(--studio-border)',
                }}
              >
                <Icon className={`w-3 h-3 ${m.col}`} />
                <span className="text-[9px] font-semibold leading-tight">{m.label}</span>
                <span className="text-[8px] opacity-65 leading-none">{m.sub}</span>
              </button>
            );
          })}
        </div>

        {refSession && (
          <div className="flex items-center justify-between gap-1 pt-0.5">
            <div className="grid grid-cols-2 gap-1 flex-1">
              <button
                type="button"
                onClick={() => setWorkspaceTab('analysis')}
                className="py-1 px-2 rounded border text-[9.5px] font-semibold cursor-pointer"
                style={{
                  backgroundColor:
                    workspaceTab === 'analysis' ? 'var(--studio-accent)' : 'var(--studio-bg-card)',
                  borderColor:
                    workspaceTab === 'analysis' ? 'var(--studio-accent)' : 'var(--studio-border)',
                  color:
                    workspaceTab === 'analysis'
                      ? 'var(--studio-accent-text)'
                      : 'var(--studio-text)',
                }}
              >
                Vista de Análisis
              </button>
              <button
                type="button"
                onClick={() => setWorkspaceTab('prep')}
                className="py-1 px-2 rounded border text-[9.5px] font-semibold cursor-pointer"
                style={{
                  backgroundColor:
                    workspaceTab === 'prep' ? 'var(--studio-accent)' : 'var(--studio-bg-card)',
                  borderColor:
                    workspaceTab === 'prep' ? 'var(--studio-accent)' : 'var(--studio-border)',
                  color:
                    workspaceTab === 'prep' ? 'var(--studio-accent-text)' : 'var(--studio-text)',
                }}
              >
                Preparar {refSession.mode === 'spritesheet' ? 'Spritesheet' : 'Frames'}
              </button>
            </div>
          </div>
        )}
      </div>

      {refSession && activeFrame ? (
        <>
          {/* WORKSPACE TAB: PREPARATION (SPRITESHEET MANUAL SLICER + REFERENCE TIMELINE) */}
          {workspaceTab === 'prep' && (
            <div className="flex flex-col gap-2">
              {refSession.rawImage && (
                <SpritesheetPrepEditor
                  session={refSession}
                  onChangeSession={onChangeRefSession}
                  onConfirmSprites={() => {
                    onChangeActiveRefIndex(0);
                    setWorkspaceTab('analysis');
                  }}
                  onNotify={onStudioNotify}
                  expanded={expanded}
                />
              )}
              <div
                className="rounded-lg border overflow-hidden"
                style={{
                  backgroundColor: 'var(--studio-bg-panel)',
                  borderColor: 'var(--studio-border)',
                }}
              >
                <div className="px-2 py-1 text-[9.5px] font-semibold border-b border-slate-800/60">
                  Timeline Propia de Referencia (Orden, Duplicado, Inserción y Grupos)
                </div>
                <ReferenceTimelineStrip
                  session={refSession}
                  activeIndex={activeRefIndex}
                  onSelectIndex={onChangeActiveRefIndex}
                  onChangeSession={onChangeRefSession}
                  playing={playing}
                  onTogglePlay={() => setPlaying((p) => !p)}
                  onNotify={onStudioNotify}
                />
              </div>
            </div>
          )}

          {/* WORKSPACE TAB: DEDICATED ANALYSIS VIEW */}
          {workspaceTab === 'analysis' && (
            <div className={expanded ? 'grid grid-cols-12 gap-3 items-start' : 'flex flex-col gap-2'}>
              {/* Left / Main Viewport Column */}
              <div className={expanded ? 'col-span-7 flex flex-col gap-2' : 'flex flex-col gap-2'}>
                {/* Manual Tools + Modo Etiquetado Toolbar */}
                <div
                  className="p-1.5 rounded-lg border flex flex-col gap-1.5"
                  style={{
                    backgroundColor: 'var(--studio-bg-panel)',
                    borderColor: 'var(--studio-border)',
                  }}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[9.5px] font-semibold opacity-85">
                      Herramientas Manuales, Boceto y Etiquetado
                    </span>
                    <div className="flex items-center gap-1">
                      <label className="flex items-center gap-1 text-[8.5px] cursor-pointer mr-1">
                        <input
                          type="checkbox"
                          checked={showDummiePreliminary}
                          onChange={(e) => setShowDummiePreliminary(e.target.checked)}
                        />
                        <span>Dummie Preliminar</span>
                      </label>
                      {activeFrame.sketchShapes.length > 0 && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              updateActiveFrame((fr) => ({
                                ...fr,
                                sketchShapes: fr.sketchShapes.slice(0, -1),
                              }))
                            }
                            title="Deshacer último trazo"
                            className="p-0.5 rounded border cursor-pointer"
                            style={panelInputBg}
                          >
                            <Undo2 className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => updateActiveFrame((fr) => ({ ...fr, sketchShapes: [] }))}
                            title="Limpiar trazos"
                            className="p-0.5 rounded border text-rose-400 cursor-pointer"
                            style={panelInputBg}
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-7 gap-0.5">
                    {(
                      [
                        { id: 'point', label: 'Punto', icon: MousePointer },
                        { id: 'line', label: 'Línea', icon: Minus },
                        { id: 'box', label: 'Caja', icon: Box },
                        { id: 'volume', label: 'Volum.', icon: Crosshair },
                        { id: 'cylinder', label: 'Cilind.', icon: Activity },
                        { id: 'sketch', label: 'Boceto', icon: Pencil },
                        { id: 'tag', label: 'Etiquetar', icon: Tag },
                      ] as const
                    ).map((tool) => {
                      const Icon = tool.icon;
                      const active = manualTool === tool.id;
                      return (
                        <button
                          key={tool.id}
                          type="button"
                          onClick={() => setManualTool(tool.id)}
                          className="py-1 px-0.5 rounded border text-[8.5px] flex flex-col items-center justify-center gap-0.5 cursor-pointer"
                          style={{
                            backgroundColor: active
                              ? 'var(--studio-accent)'
                              : 'var(--studio-bg-card)',
                            borderColor: active ? 'var(--studio-accent)' : 'var(--studio-border)',
                            color: active
                              ? 'var(--studio-accent-text)'
                              : 'var(--studio-text-muted)',
                          }}
                        >
                          <Icon className="w-3 h-3" />
                          <span className="truncate">{tool.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {manualTool === 'point' && (
                    <div className="flex items-center justify-between gap-1.5 text-[9px]">
                      <span className="opacity-75 shrink-0">Articulación:</span>
                      <select
                        value={activePlaceLandmarkId}
                        onChange={(e) =>
                          setActivePlaceLandmarkId(e.target.value as ReferenceLandmarkId)
                        }
                        className="flex-1 rounded px-1.5 py-0.5 border text-[9.5px]"
                        style={panelInputBg}
                      >
                        {ANATOMICAL_LANDMARK_META.map((lm) => (
                          <option key={lm.id} value={lm.id}>
                            {lm.label} ({lm.partLabel})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {manualTool === 'tag' && (
                    <div className="flex flex-col gap-1.5 pt-0.5 text-[9px]">
                      <div className="flex flex-wrap gap-1">
                        {TAG_PRESETS.map((tp) => (
                          <button
                            key={tp.label}
                            type="button"
                            onClick={() => {
                              setTagLabelInput(tp.label);
                              setTagCategory(tp.category);
                              setTagColor(tp.color);
                              setTagBoneId(tp.attachedBoneId || 'hand_r');
                            }}
                            className="px-1.5 py-0.5 rounded border cursor-pointer text-[8.5px]"
                            style={{
                              backgroundColor:
                                tagLabelInput === tp.label
                                  ? `${tp.color}28`
                                  : 'var(--studio-bg-card)',
                              borderColor:
                                tagLabelInput === tp.label ? tp.color : 'var(--studio-border)',
                            }}
                          >
                            {tp.label}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          value={tagLabelInput}
                          onChange={(e) => setTagLabelInput(e.target.value)}
                          placeholder="Etiqueta personalizada (ej. Arma, Cola)"
                          className="flex-1 rounded px-1.5 py-0.5 border text-[9.5px]"
                          style={panelInputBg}
                        />
                        <select
                          value={tagBoneId}
                          onChange={(e) => setTagBoneId(e.target.value)}
                          className="rounded px-1 py-0.5 border text-[9px]"
                          style={panelInputBg}
                        >
                          <option value="hand_r">→ Mano D</option>
                          <option value="hand_l">→ Mano I</option>
                          <option value="chest">→ Torso</option>
                          <option value="pelvis">→ Pelvis</option>
                          <option value="head">→ Cabeza</option>
                        </select>
                      </div>
                      <span className="text-[8.5px] opacity-70">
                        Haz clic en la imagen para etiquetar "{tagLabelInput || 'Parte'}" y luego pulsa Reconstruir Estructura.
                      </span>
                    </div>
                  )}
                </div>

                {/* Separated Vista de Análisis + Preliminary Dummie */}
                {renderAnalysisViewport(expanded)}

                {/* Dedicated Reference Timeline Strip */}
                {(refSession.frames.length > 1 || refSession.mode === 'gif' || refSession.mode === 'png_sequence') && (
                  <div
                    className="rounded-lg border overflow-hidden"
                    style={{
                      backgroundColor: 'var(--studio-bg-panel)',
                      borderColor: 'var(--studio-border)',
                    }}
                  >
                    <ReferenceTimelineStrip
                      session={refSession}
                      activeIndex={activeRefIndex}
                      onSelectIndex={onChangeActiveRefIndex}
                      onChangeSession={onChangeRefSession}
                      playing={playing}
                      onTogglePlay={() => setPlaying((p) => !p)}
                      onNotify={onStudioNotify}
                    />
                  </div>
                )}
              </div>

              {/* Right / Controls Column */}
              <div className={expanded ? 'col-span-5 flex flex-col gap-2' : 'flex flex-col gap-2'}>
                {/* Superposiciones Individuales */}
                <div
                  className="p-2 rounded-lg border flex flex-col gap-1.5"
                  style={{
                    backgroundColor: 'var(--studio-bg-panel)',
                    borderColor: 'var(--studio-border)',
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold flex items-center gap-1">
                      <Eye className="w-3 h-3" style={{ color: 'var(--studio-accent)' }} />
                      <span>Superposiciones de Análisis</span>
                    </span>
                    {activeAnalysis && (
                      <span className="text-[8.5px] font-mono opacity-75">
                        {activeAnalysis.centerOfGravity.balanced ? 'Equilibrado' : 'En impulso'}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-1 text-[9.5px]">
                    {(
                      [
                        ['anatomy', 'Anatomía'],
                        ['bodyMass', 'Masa Corporal'],
                        ['centerOfGravity', 'Centro de Gravedad'],
                        ['silhouette', 'Silueta'],
                        ['perspective', 'Perspectiva'],
                        ['motionPoints', 'Puntos de Movimiento'],
                      ] as [keyof ReferenceAnalysisLayerFlags, string][]
                    ).map(([key, label]) => (
                      <label
                        key={key}
                        className="flex items-center gap-1.5 px-1.5 py-1 rounded border cursor-pointer"
                        style={panelInputBg}
                      >
                        <input
                          type="checkbox"
                          checked={analysisLayers[key]}
                          onChange={(e) =>
                            setAnalysisLayers((prev) => ({
                              ...prev,
                              [key]: e.target.checked,
                              ...(key === 'motionPoints' ? { motionDirection: e.target.checked } : {}),
                            }))
                          }
                        />
                        <span className="truncate">{label}</span>
                      </label>
                    ))}
                  </div>

                  {analysisLayers.perspective && activeAnalysis && (
                    <div className="text-[8.5px] font-mono tabular-nums opacity-80 grid grid-cols-3 gap-1 pt-0.5">
                      <span>Hombros: {activeAnalysis.perspectiveCue.shoulderTiltDeg}°</span>
                      <span>Cadera: {activeAnalysis.perspectiveCue.hipTiltDeg}°</span>
                      <span>Escorzo: {activeAnalysis.perspectiveCue.foreshorteningRatio}x</span>
                    </div>
                  )}
                </div>

                {/* Etiquetado Manual y Entrenamiento de Estructura */}
                <div
                  className="p-2 rounded-lg border flex flex-col gap-1.5"
                  style={{
                    backgroundColor: 'var(--studio-bg-panel)',
                    borderColor: 'var(--studio-border)',
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold flex items-center gap-1">
                      <GitBranch className="w-3 h-3 text-amber-400" />
                      <span>Etiquetado y Entrenamiento ({(activeFrame.manualTags || []).length})</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setManualTool('tag')}
                      className="px-1.5 py-0.5 rounded border text-[8.5px] flex items-center gap-1 cursor-pointer"
                      style={panelInputBg}
                    >
                      <Plus className="w-2.5 h-2.5" />
                      <span>Etiquetar Parte</span>
                    </button>
                  </div>

                  {(activeFrame.manualTags || []).length > 0 && (
                    <div className="flex flex-col gap-1 max-h-24 overflow-y-auto">
                      {(activeFrame.manualTags || []).map((t) => (
                        <div
                          key={t.id}
                          className="flex items-center justify-between gap-1 px-1.5 py-0.5 rounded border text-[9px]"
                          style={panelInputBg}
                        >
                          <span className="font-semibold truncate" style={{ color: t.color }}>
                            {t.label}
                          </span>
                          <span className="text-[8px] opacity-65 font-mono">
                            {t.attachedBoneId || t.category}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateActiveFrame((fr) => ({
                                ...fr,
                                manualTags: (fr.manualTags || []).filter((x) => x.id !== t.id),
                              }))
                            }
                            className="text-rose-400 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleTrainStructureFromTags}
                    className="w-full py-1.5 px-2 rounded border text-[9.5px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
                    style={{
                      backgroundColor: 'color-mix(in srgb, #f59e0b 18%, var(--studio-bg-card))',
                      borderColor: 'rgba(245,158,11,0.45)',
                      color: '#fcd34d',
                    }}
                  >
                    <GitBranch className="w-3 h-3" />
                    <span>Entrenar y Reconstruir Estructura Corporal</span>
                  </button>

                  {activeFrame.reconstructedHierarchy && activeFrame.reconstructedHierarchy.length > 0 && (
                    <div className="text-[8.5px] font-mono opacity-85 bg-slate-950/40 rounded p-1.5 border border-slate-800/70 max-h-24 overflow-y-auto">
                      {activeFrame.reconstructedHierarchy.map((node) => (
                        <div key={node.id} className="truncate">
                          {node.parentId ? '├─ ' : '● '}
                          <span style={{ color: node.color }}>{node.label}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Capas de Generación en el Lienzo (Opción A, B, C - 100% Editables) */}
                <div
                  className="p-2 rounded-lg border flex flex-col gap-1.5"
                  style={{
                    backgroundColor: 'var(--studio-bg-panel)',
                    borderColor: 'var(--studio-border)',
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold flex items-center gap-1">
                      <Layers className="w-3 h-3 text-sky-400" />
                      <span>Capas de Generación (Editables)</span>
                    </span>
                    <label className="flex items-center gap-1 text-[8.5px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={emitIncludeVectors}
                        onChange={(e) => setEmitIncludeVectors(e.target.checked)}
                      />
                      <span>+ Vectores</span>
                    </label>
                  </div>

                  <div className="flex flex-wrap gap-1 text-[8.5px]">
                    {LAYER_OUTPUT_OPTIONS.map((opt) => {
                      const active = selectedEmitKinds.includes(opt.kind);
                      return (
                        <button
                          key={opt.kind}
                          type="button"
                          onClick={() =>
                            setSelectedEmitKinds((prev) =>
                              prev.includes(opt.kind)
                                ? prev.filter((k) => k !== opt.kind)
                                : [...prev, opt.kind]
                            )
                          }
                          className="px-1.5 py-0.5 rounded border cursor-pointer"
                          style={{
                            backgroundColor: active
                              ? 'color-mix(in srgb, var(--studio-accent) 20%, var(--studio-bg-card))'
                              : 'var(--studio-bg-card)',
                            borderColor: active ? 'var(--studio-accent)' : 'var(--studio-border)',
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-3 gap-1 text-[9px]">
                    <button
                      type="button"
                      onClick={() => handleEmitLayersToProject('same_layer')}
                      className="py-1 px-1 rounded border font-medium cursor-pointer"
                      style={panelInputBg}
                      title="Aplica las guías analizadas directamente sobre la capa actual"
                    >
                      Misma Capa
                    </button>
                    <button
                      type="button"
                      onClick={() => handleEmitLayersToProject('new_layer')}
                      className="py-1 px-1 rounded border font-medium cursor-pointer"
                      style={panelInputBg}
                      title="Crea una capa nueva combinada con los elementos seleccionados"
                    >
                      Capa Nueva
                    </button>
                    <button
                      type="button"
                      onClick={() => handleEmitLayersToProject('full_group')}
                      className="py-1 px-1 rounded border font-semibold text-sky-300 flex items-center justify-center gap-0.5 cursor-pointer"
                      style={panelInputBg}
                      title="Crea el grupo completo Análisis Referencia con 5 capas editables"
                    >
                      <FolderPlus className="w-3 h-3" />
                      <span>Grupo</span>
                    </button>
                  </div>
                </div>

                {/* Inteligencia Avanzada de Reconocimiento, Tracking y Aprendizaje Local */}
                <div
                  className="p-2 rounded-lg border flex flex-col gap-1.5"
                  style={{
                    backgroundColor: 'var(--studio-bg-panel)',
                    borderColor: 'var(--studio-border)',
                  }}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-semibold flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-sky-400" />
                      <span>Reconocimiento Persistente y Tracking</span>
                    </span>
                    <label className="flex items-center gap-1 text-[8.5px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showTrackedPins}
                        onChange={(e) => setShowTrackedPins(e.target.checked)}
                      />
                      <span>Pines Partes</span>
                    </label>
                  </div>

                  {/* Action Buttons: Detectar Partes + Propagar a Secuencia */}
                  <div className="grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      onClick={() => runIntelligentDetectionOnActiveFrame(0)}
                      className="py-1 px-1.5 rounded border text-[9.5px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
                      style={panelInputBg}
                    >
                      <Scan className="w-3 h-3 text-sky-400" />
                      <span>Detectar Partes</span>
                    </button>
                    <button
                      type="button"
                      disabled={refSession.frames.length <= 1}
                      onClick={handlePropagateToSequence}
                      title="Marca manualmente solo en este frame si hay dudas y propaga la identidad exacta al resto"
                      className="py-1 px-1.5 rounded text-[9.5px] font-semibold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-45"
                      style={{
                        backgroundColor: 'var(--studio-accent)',
                        color: 'var(--studio-accent-text)',
                      }}
                    >
                      <GitBranch className="w-3 h-3" />
                      <span>Propagar ({refSession.frames.length}f)</span>
                    </button>
                  </div>

                  {/* Revisión de Resultados: Aciertos / Dudas / Errores Probables */}
                  {activeFrame.trackingReport && (
                    <div
                      className="p-1.5 rounded border flex flex-col gap-1"
                      style={{
                        backgroundColor: 'rgba(9,13,22,0.45)',
                        borderColor: 'var(--studio-border)',
                      }}
                    >
                      <div className="grid grid-cols-3 gap-1 text-center text-[8.5px] font-mono">
                        <div className="px-1 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                          Aciertos: {activeFrame.trackingReport.hitsCount}
                        </div>
                        <div className="px-1 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                          Dudas: {activeFrame.trackingReport.doubtsCount}
                        </div>
                        <div className="px-1 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30">
                          Errores: {activeFrame.trackingReport.errorsCount}
                        </div>
                      </div>

                      {/* Clickable Detailed Tracked Parts List */}
                      <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto pt-0.5">
                        {(activeFrame.trackedParts || []).map((tp) => {
                          const statusColor =
                            tp.status === 'acierto'
                              ? '#22c55e'
                              : tp.status === 'duda'
                              ? '#f59e0b'
                              : '#f43f5e';
                          const isSel = selectedTrackedPartId === tp.partId;
                          return (
                            <button
                              key={tp.partId}
                              type="button"
                              onClick={() => setSelectedTrackedPartId(isSel ? null : tp.partId)}
                              title={`Confianza: ${Math.round(tp.confidence * 100)}% (${tp.status})`}
                              className="px-1.5 py-0.5 rounded border text-[8px] font-medium flex items-center gap-1 cursor-pointer"
                              style={{
                                backgroundColor: isSel
                                  ? 'color-mix(in srgb, var(--studio-accent) 20%, var(--studio-bg-card))'
                                  : 'var(--studio-bg-card)',
                                borderColor: isSel ? '#ffffff' : statusColor,
                                color: 'var(--studio-text)',
                              }}
                            >
                              <span
                                className="w-1.5 h-1.5 rounded-full shrink-0"
                                style={{ backgroundColor: statusColor }}
                              />
                              <span className="truncate">{tp.label}</span>
                              {tp.manuallyPinned && <span className="text-sky-400">★</span>}
                            </button>
                          );
                        })}
                      </div>

                      {/* Frames with doubts/errors navigator when sequence has multiple frames */}
                      {refSession.frames.length > 1 && (
                        <div className="flex items-center gap-1 flex-wrap pt-0.5 border-t border-slate-800/70">
                          <span className="text-[8px] opacity-70">Frames:</span>
                          {refSession.frames.map((fr, idx) => {
                            const err = fr.trackingReport?.errorsCount || 0;
                            const dbt = fr.trackingReport?.doubtsCount || 0;
                            const col = err > 0 ? '#f43f5e' : dbt > 0 ? '#f59e0b' : '#22c55e';
                            return (
                              <button
                                key={fr.id}
                                type="button"
                                onClick={() => onChangeActiveRefIndex(idx)}
                                className="px-1 py-0.2 rounded text-[8px] font-mono border cursor-pointer"
                                style={{
                                  backgroundColor:
                                    idx === activeRefIndex ? 'var(--studio-accent)' : 'transparent',
                                  borderColor: col,
                                  color:
                                    idx === activeRefIndex ? 'var(--studio-accent-text)' : col,
                                }}
                              >
                                F{idx + 1}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Reintentos & Variantes + Múltiples Soluciones (Opción A / B / C) */}
                  <div className="grid grid-cols-3 gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        runIntelligentDetectionOnActiveFrame(
                          attemptSeed + 1,
                          `Otro intento #${attemptSeed + 2} generado (Opciones A / B / C actualizadas).`
                        )
                      }
                      className="py-1 px-1 rounded border text-[8.5px] font-medium cursor-pointer"
                      style={panelInputBg}
                    >
                      Otro Intento
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        runIntelligentDetectionOnActiveFrame(
                          attemptSeed + 2,
                          `Variante alternativa #${attemptSeed + 3} generada.`
                        )
                      }
                      className="py-1 px-1 rounded border text-[8.5px] font-medium cursor-pointer"
                      style={panelInputBg}
                    >
                      Generar Variante
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        runIntelligentDetectionOnActiveFrame(0, 'Frame reanalizado con memoria local.')
                      }
                      className="py-1 px-1 rounded border text-[8.5px] font-medium flex items-center justify-center gap-0.5 cursor-pointer"
                      style={panelInputBg}
                    >
                      <RefreshCw className="w-2.5 h-2.5" />
                      <span>Reanalizar</span>
                    </button>
                  </div>

                  {activeFrame.candidateSolutions && activeFrame.candidateSolutions.length > 0 && (
                    <div className="flex flex-col gap-1">
                      <div className="text-[8.5px] opacity-75">
                        Múltiples Soluciones (elige la mejor interpretación):
                      </div>
                      {activeFrame.candidateSolutions.map((cand) => {
                        const selected = (activeFrame.selectedCandidateId || 'A') === cand.id;
                        return (
                          <button
                            key={cand.id}
                            type="button"
                            onClick={() => handleApplyCandidateSolution(cand)}
                            className="p-1.5 rounded border text-left flex items-center justify-between gap-2 cursor-pointer transition-colors"
                            style={{
                              backgroundColor: selected
                                ? 'color-mix(in srgb, var(--studio-accent) 18%, var(--studio-bg-card))'
                                : 'var(--studio-bg-card)',
                              borderColor: selected ? 'var(--studio-accent)' : 'var(--studio-border)',
                            }}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="text-[9px] font-bold truncate">{cand.title}</div>
                              <div className="text-[8px] opacity-70 truncate">{cand.strategy}</div>
                            </div>
                            <span className="text-[8.5px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-slate-900/70 shrink-0">
                              {Math.round(cand.confidence * 100)}%
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Local Learning Memory Footer */}
                  <div className="flex items-center justify-between pt-0.5 border-t border-slate-800/70 text-[8.5px]">
                    <span className="opacity-75">
                      Aprendizaje Local:{' '}
                      <strong className="text-emerald-400">
                        {learningMemory.totalCorrections} correcciones
                      </strong>
                    </span>
                    {learningMemory.totalCorrections > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setLearningMemory(clearLocalRecognitionMemory());
                          onStudioNotify?.('Memoria de aprendizaje local limpiada.');
                        }}
                        className="text-rose-400 hover:underline cursor-pointer"
                      >
                        Reiniciar memoria
                      </button>
                    )}
                  </div>
                </div>

                {/* Skeleton Generation & Downstream Pipeline Actions */}
                <div className="flex flex-col gap-1">
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={handleAutoAnalyzeFrame}
                      className="py-1.5 px-2 rounded border text-[10px] font-medium flex items-center justify-center gap-1 cursor-pointer"
                      style={panelInputBg}
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Re-detectar</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleGenerateCompatibleDummie}
                      className="py-1.5 px-2 rounded text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                      style={{
                        backgroundColor: 'var(--studio-accent)',
                        color: 'var(--studio-accent-text)',
                      }}
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Generar Dummie</span>
                    </button>
                  </div>

                  {refSession.frames.length > 1 && (
                    <button
                      type="button"
                      onClick={handleGenerateAllSequenceDummies}
                      className="w-full py-1 px-2 rounded border text-[9.5px] font-semibold flex items-center justify-center gap-1 cursor-pointer hover:opacity-90"
                      style={panelInputBg}
                    >
                      <Compass className="w-3 h-3" style={{ color: 'var(--studio-accent)' }} />
                      <span>Generar Esqueletos Secuencia ({refSession.frames.length}f)</span>
                    </button>
                  )}

                  <div className="grid grid-cols-3 gap-1">
                    {onSendToMotionTransfer && (
                      <button
                        type="button"
                        onClick={() => {
                          handleGenerateAllSequenceDummies();
                          onSendToMotionTransfer();
                        }}
                        className="py-1 px-1 rounded border text-[9px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
                        style={panelInputBg}
                      >
                        <Wand2 className="w-2.5 h-2.5 text-emerald-400" />
                        <span className="truncate">A Transferencia</span>
                      </button>
                    )}
                    {onSendPoseToInbetween && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            const p = buildDummiePoseFromReference(activeFrame, dummiePose);
                            onSendPoseToInbetween('A', p);
                          }}
                          className="py-1 px-1 rounded border text-[9px] font-semibold cursor-pointer"
                          style={panelInputBg}
                        >
                          Enviar a Pose A
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const p = buildDummiePoseFromReference(activeFrame, dummiePose);
                            onSendPoseToInbetween('B', p);
                          }}
                          className="py-1 px-1 rounded border text-[9px] font-semibold cursor-pointer"
                          style={panelInputBg}
                        >
                          Enviar a Pose B
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      ) : (
        <div
          onClick={() => triggerImportForMode('single_frame')}
          className="p-4 rounded-lg border-2 border-dashed flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer hover:opacity-90"
          style={{
            backgroundColor: 'var(--studio-bg-panel)',
            borderColor: 'var(--studio-border-strong)',
          }}
        >
          <Upload className="w-5 h-5" style={{ color: 'var(--studio-accent)' }} />
          <span className="text-[10.5px] font-semibold">
            Cargar Referencia para Preparar y Analizar
          </span>
          <span className="text-[9px] opacity-75 leading-relaxed">
            Separa GIFs y Spritesheets visualmente, analiza anatomía, masas geométricas, centro de gravedad, etiqueta partes y genera capas editables o estructuras Dummie.
          </span>
        </div>
      )}
    </div>
  );

  return (
    <div data-help-id="panel.ref_analysis">
      <input
        ref={fileInputRef}
        type="file"
        multiple={inputMode === 'png_sequence'}
        accept=".png,.webp,.gif,.jpg,.jpeg,image/png,image/webp,image/gif,image/jpeg"
        className="hidden"
        onChange={(e) => {
          void handleFilesSelected(e.target.files);
          e.target.value = '';
        }}
      />

      {renderWorkspaceContent(false)}

      {/* Expanded Studio View Modal */}
      <StudioTopLayerPortal isOpen={expandedStudioModal} tier="modal" ariaRole="dialog">
        <div className="fixed inset-0 bg-slate-950/80 flex items-center justify-center p-4">
          <div
            className="w-full max-w-5xl max-h-[90vh] rounded-xl border shadow-2xl flex flex-col overflow-hidden"
            style={{
              backgroundColor: 'var(--studio-bg-panel)',
              borderColor: 'var(--studio-border-strong)',
              color: 'var(--studio-text)',
            }}
          >
            <div className="px-4 py-2.5 border-b border-slate-800 flex items-center justify-between">
              <span className="text-xs font-bold flex items-center gap-1.5">
                <Scan className="w-4 h-4" style={{ color: 'var(--studio-accent)' }} />
                <span>Estudio de Análisis y Preparación de Referencias</span>
              </span>
              <button
                type="button"
                onClick={() => setExpandedStudioModal(false)}
                className="p-1 rounded border hover:opacity-80 cursor-pointer"
                style={panelInputBg}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 overflow-y-auto flex-1">{renderWorkspaceContent(true)}</div>
          </div>
        </div>
      </StudioTopLayerPortal>
    </div>
  );
};
