import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Accessibility,
  Activity,
  ArrowLeft,
  ArrowRight,
  Box,
  Bookmark,
  Camera,
  ChevronDown,
  ChevronRight,
  Circle,
  Crosshair,
  Download,
  Eye,
  Film,
  Focus,
  FolderOpen,
  Grid,
  Layers,
  Lock,
  Maximize2,
  Minus,
  MousePointer,
  Palette,
  Pencil,
  Play,
  Pause,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Scan,
  Share2,
  Sliders,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
  Wand2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  DummieAnchorMode,
  DummieBodyProportions,
  DummieBoneState,
  DummieColorGroup,
  DummieDisplayMode,
  DummiePose,
  DummiePoseTransferOptions,
  DummieProportionPresetId,
  DummieSavedCameraView,
  DummieSavedPoseEntry,
  DummieViewPreset,
  Layer,
  MotionTransferOptions,
  PoseLibraryPresetId,
  ReferenceAnalysisLayerCommitPayload,
} from '../types';
import {
  DEFAULT_BODY_PROPORTIONS,
  DUMMIE_CAMERA_PRESETS,
  DUMMIE_COLOR_GROUP_META,
  DUMMIE_PROPORTION_PRESETS,
  POSE_PRESET_META,
  VIEW_PRESET_ANGLES,
  applyGlobalVolumeModifiers,
  applyProportionPresetToPose,
  applyViewPresetToPose,
  clamp25DCameraAngles,
  cloneDummiePose,
  createPresetDummiePose,
  getEffectiveDisplayMode,
  getGroupSpanishLabel,
  loadSavedCameraViews,
  loadSavedDummiePoses,
  parsePoseFromImportText,
  projectDummie25D,
  saveSavedCameraViews,
  saveSavedDummiePoses,
  serializePoseToShareCode,
  solveBoneDragUpdate,
} from '../utils/dummie25dEngine';
import { ImportedReferenceSession } from '../utils/dummieReferenceEngine';
import { DummieSvgRenderer } from './DummieSvgRenderer';
import { InbetweensPanel } from './InbetweensPanel';
import { MotionTransferPanel } from './MotionTransferPanel';
import { ReferenceAnalysisPanel } from './ReferenceAnalysisPanel';
import { StudioSlider } from './StudioSlider';

interface DummieStudioPanelProps {
  pose: DummiePose;
  onChangePose: (next: DummiePose, commitHistory?: boolean) => void;
  onTransferPoseToCharacter: (
    targetPoses: DummiePose[],
    options: DummiePoseTransferOptions
  ) => void;
  onStudioNotify?: (msg: string) => void;
  activeLayerName?: string;
  hasActiveCharacterPixels?: boolean;
  // Shared Reference Analysis, Motion Transfer & Inbetweens state
  layers?: Layer[];
  currentLayerIndex?: number;
  canvasWidth?: number;
  canvasHeight?: number;
  animationFps?: number;
  sharedRefSession?: ImportedReferenceSession | null;
  onChangeSharedRefSession?: (next: ImportedReferenceSession | null) => void;
  sharedActiveRefIndex?: number;
  onChangeSharedActiveRefIndex?: (idx: number) => void;
  sharedPoseA?: DummiePose;
  sharedPoseB?: DummiePose;
  onChangeSharedPoseA?: (next: DummiePose) => void;
  onChangeSharedPoseB?: (next: DummiePose) => void;
  onCommitMotionTransferFrames?: (
    items: { pose: DummiePose; delayMs: number; name: string }[],
    options: MotionTransferOptions
  ) => void;
  onCommitInbetweenFrames?: (
    framesData: { pose: DummiePose; durationMs: number; name: string; grid?: (string | null)[][] }[]
  ) => void;
  onCommitAnalysisLayers?: (payload: ReferenceAnalysisLayerCommitPayload) => void;
}

type DummiePanelTab = 'pose' | 'library' | 'reference' | 'transfer' | 'inbetweens';

export const DummieStudioPanel: React.FC<DummieStudioPanelProps> = ({
  pose,
  onChangePose,
  onTransferPoseToCharacter,
  onStudioNotify,
  activeLayerName = 'Capa Activa',
  hasActiveCharacterPixels = true,
  layers = [],
  currentLayerIndex = 0,
  canvasWidth = 64,
  canvasHeight = 64,
  animationFps = 12,
  sharedRefSession,
  onChangeSharedRefSession,
  sharedActiveRefIndex,
  onChangeSharedActiveRefIndex,
  sharedPoseA,
  sharedPoseB,
  onChangeSharedPoseA,
  onChangeSharedPoseB,
  onCommitMotionTransferFrames,
  onCommitInbetweenFrames,
  onCommitAnalysisLayers,
}) => {
  const [activeTab, setActiveTab] = useState<DummiePanelTab>('pose');
  const [selectedBoneId, setSelectedBoneId] = useState<string>('chest');
  const [hoveredBoneId, setHoveredBoneId] = useState<string | null>(null);

  // Camera, Proportions & Display collapsible sections + saved camera views
  const [cameraSectionOpen, setCameraSectionOpen] = useState<boolean>(true);
  const [proportionsSectionOpen, setProportionsSectionOpen] = useState<boolean>(true);
  const [displaySectionOpen, setDisplaySectionOpen] = useState<boolean>(true);
  const [stageDragMode, setStageDragMode] = useState<'rotate' | 'stretch' | 'volume'>('rotate');
  const [savedCameraViews, setSavedCameraViews] = useState<DummieSavedCameraView[]>(() =>
    loadSavedCameraViews()
  );

  // Viewport auto-fit ResizeObserver + explicit zoom/pan controls
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 280, h: 250 });
  const [viewZoom, setViewZoom] = useState<number>(1);
  const [viewPan, setViewPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // Custom limbs modal/inline creator
  const [customLimbLabel, setCustomLimbLabel] = useState<string>('Capa / Arma');
  const [customLimbParent, setCustomLimbParent] = useState<string>('hand_r');
  const [customLimbShape, setCustomLimbShape] = useState<'box' | 'cylinder' | 'sphere'>('cylinder');

  // Saved poses + Import/Share state
  const [savedPoses, setSavedPoses] = useState<DummieSavedPoseEntry[]>(() => loadSavedDummiePoses());
  const [savePoseName, setSavePoseName] = useState<string>('Mi Pose');
  const [importCodeInput, setImportCodeInput] = useState<string>('');
  const [showImportBox, setShowImportBox] = useState<boolean>(false);

  // Shared or local fallback Reference & Inbetween states
  const [localRefSession, setLocalRefSession] = useState<ImportedReferenceSession | null>(null);
  const [localRefIndex, setLocalRefIndex] = useState<number>(0);
  const [localPoseA, setLocalPoseA] = useState<DummiePose>(() => createPresetDummiePose('idle'));
  const [localPoseB, setLocalPoseB] = useState<DummiePose>(() => createPresetDummiePose('attack'));

  const effectiveRefSession = sharedRefSession !== undefined ? sharedRefSession : localRefSession;
  const setEffectiveRefSession = onChangeSharedRefSession || setLocalRefSession;
  const effectiveRefIndex = sharedActiveRefIndex !== undefined ? sharedActiveRefIndex : localRefIndex;
  const setEffectiveRefIndex = onChangeSharedActiveRefIndex || setLocalRefIndex;
  const effectivePoseA = sharedPoseA || localPoseA;
  const setEffectivePoseA = onChangeSharedPoseA || setLocalPoseA;
  const effectivePoseB = sharedPoseB || localPoseB;
  const setEffectivePoseB = onChangeSharedPoseB || setLocalPoseB;

  // Drag interactions on 2.5D Viewport
  const dragRef = useRef<{
    kind: 'orbit' | 'pan' | 'bone';
    boneId?: string;
    role?: 'body' | 'end_handle' | 'volume_handle';
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    startYaw: number;
    startPitch: number;
    startPanX: number;
    startPanY: number;
    shiftDepthMode: boolean;
  } | null>(null);

  const poseJsonInputRef = useRef<HTMLInputElement | null>(null);

  // Observe panel viewport container so Dummie NEVER clips against borders
  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const cr = entry.contentRect;
        if (cr.width > 40 && cr.height > 40) {
          setStageSize({ w: Math.round(cr.width), h: Math.round(cr.height) });
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Non-passive wheel zoom over Dummie viewport (respects Bloquear Cámara)
  const cameraLocked = Boolean(pose.display.cameraLocked);
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (cameraLocked) return;
      const delta = e.deltaY < 0 ? 0.12 : -0.12;
      setViewZoom((z) => Math.max(0.45, Math.min(2.6, Number((z + delta).toFixed(2)))));
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [cameraLocked, activeTab]);

  const projection = useMemo(() => projectDummie25D(pose), [pose]);

  // Guaranteed non-clipping auto-fit mapping from normalized 2.5D coordinates -> SVG viewport pixels
  const viewportTransform = useMemo(() => {
    const padX = Math.max(16, stageSize.w * 0.08);
    const padY = Math.max(16, stageSize.h * 0.08);
    const availW = Math.max(40, stageSize.w - padX * 2);
    const availH = Math.max(40, stageSize.h - padY * 2);
    const fitScale = Math.min(
      availW / Math.max(0.25, projection.bounds.width),
      availH / Math.max(0.25, projection.bounds.height)
    );
    const unitScalePx = fitScale * viewZoom;
    const centerScreenX = stageSize.w * 0.5 + viewPan.x;
    const centerScreenY = stageSize.h * 0.5 + viewPan.y;
    const bx = projection.bounds.centerX;
    const by = projection.bounds.centerY;

    const toScreen = (x: number, y: number) => ({
      x: centerScreenX + (x - bx) * unitScalePx,
      y: centerScreenY + (y - by) * unitScalePx,
    });

    return { unitScalePx, toScreen };
  }, [stageSize, projection.bounds, viewZoom, viewPan]);

  const selectedBone: DummieBoneState | null = useMemo(() => {
    return (
      pose.bones[selectedBoneId] ||
      pose.customLimbs.find((c) => c.id === selectedBoneId) ||
      pose.bones.chest ||
      null
    );
  }, [pose, selectedBoneId]);

  const updateSelectedBone = useCallback(
    (patch: Partial<DummieBoneState>, commit = false) => {
      if (!selectedBone) return;
      const next = cloneDummiePose(pose);
      const isCustom = next.customLimbs.some((c) => c.id === selectedBone.id);
      if (isCustom) {
        next.customLimbs = next.customLimbs.map((c) =>
          c.id === selectedBone.id ? { ...c, ...patch } : c
        );
      } else if (next.bones[selectedBone.id]) {
        next.bones[selectedBone.id] = { ...next.bones[selectedBone.id], ...patch };
        // Mirror symmetry if enabled
        const mirrorId = next.bones[selectedBone.id].mirrorId;
        if (next.display.autoSymmetry && mirrorId && next.bones[mirrorId]) {
          const mPatch: Partial<DummieBoneState> = {};
          if (patch.rz !== undefined) mPatch.rz = -patch.rz;
          if (patch.ry !== undefined) mPatch.ry = -patch.ry;
          if (patch.rx !== undefined) mPatch.rx = patch.rx;
          if (patch.foreshorten !== undefined) mPatch.foreshorten = patch.foreshorten;
          if (patch.scaleLength !== undefined) mPatch.scaleLength = patch.scaleLength;
          if (patch.scaleWidth !== undefined) mPatch.scaleWidth = patch.scaleWidth;
          if (patch.deformSkew !== undefined) mPatch.deformSkew = -patch.deformSkew;
          if (patch.anchorMode !== undefined) mPatch.anchorMode = patch.anchorMode;
          next.bones[mirrorId] = { ...next.bones[mirrorId], ...mPatch };
        }
      }
      next.presetId = 'custom';
      next.updatedAt = Date.now();
      onChangePose(next, commit);
    },
    [pose, selectedBone, onChangePose]
  );

  // Pointer handlers for 2.5D Dummie Stage
  const handleStagePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const wantsPan = e.button === 1 || e.altKey;
    if (cameraLocked) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      kind: wantsPan ? 'pan' : 'orbit',
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      startYaw: pose.display.cameraYawDeg,
      startPitch: pose.display.cameraPitchDeg,
      startPanX: viewPan.x,
      startPanY: viewPan.y,
      shiftDepthMode: e.shiftKey,
    };
  };

  const handleBonePointerDown = (
    e: React.PointerEvent<SVGElement>,
    boneId: string,
    role: 'body' | 'end_handle' | 'volume_handle'
  ) => {
    setSelectedBoneId(boneId);
    stageRef.current?.querySelector('svg')?.setPointerCapture(e.pointerId);
    dragRef.current = {
      kind: 'bone',
      boneId,
      role,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      startYaw: pose.display.cameraYawDeg,
      startPitch: pose.display.cameraPitchDeg,
      startPanX: viewPan.x,
      startPanY: viewPan.y,
      shiftDepthMode: e.shiftKey,
    };
  };

  const handleStagePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = e.clientX - d.lastX;
    const dy = e.clientY - d.lastY;
    d.lastX = e.clientX;
    d.lastY = e.clientY;

    if (d.kind === 'pan') {
      if (cameraLocked) return;
      setViewPan({
        x: d.startPanX + (e.clientX - d.startX),
        y: d.startPanY + (e.clientY - d.startY),
      });
      return;
    }

    if (d.kind === 'orbit') {
      if (cameraLocked) return;
      const clamped = clamp25DCameraAngles(
        d.startYaw + (e.clientX - d.startX) * 0.65,
        d.startPitch + (e.clientY - d.startY) * 0.45,
        pose.display.cameraRollDeg ?? 0
      );
      onChangePose(
        {
          ...pose,
          display: {
            ...pose.display,
            viewPreset: 'custom',
            cameraYawDeg: clamped.yaw,
            cameraPitchDeg: clamped.pitch,
          },
        },
        false
      );
      return;
    }

    if (d.kind === 'bone' && d.boneId) {
      const worldDx = dx / Math.max(20, viewportTransform.unitScalePx);
      const worldDy = dy / Math.max(20, viewportTransform.unitScalePx);
      const mode: 'rotate_chain' | 'depth_foreshorten' | 'stretch_scale' | 'volume_width' =
        e.shiftKey || d.shiftDepthMode
          ? 'depth_foreshorten'
          : d.role === 'volume_handle' || stageDragMode === 'volume'
          ? 'volume_width'
          : stageDragMode === 'stretch' || (d.role === 'end_handle' && (e.ctrlKey || e.metaKey))
          ? 'stretch_scale'
          : 'rotate_chain';
      const updated = solveBoneDragUpdate(pose, d.boneId, worldDx, worldDy, mode);
      onChangePose(updated, false);
    }
  };

  const handleStagePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragRef.current) return;
    const wasBoneOrOrbit = dragRef.current.kind === 'bone' || dragRef.current.kind === 'orbit';
    dragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (wasBoneOrOrbit) {
      onChangePose({ ...pose, updatedAt: Date.now() }, true);
    }
  };

  const handleFitView = () => {
    if (cameraLocked) return;
    setViewZoom(1);
    setViewPan({ x: 0, y: 0 });
  };

  const handleCenterDummie = () => {
    if (cameraLocked) return;
    setViewPan({ x: 0, y: 0 });
    onChangePose({ ...pose, rootOffsetX: 0, rootOffsetY: 0, updatedAt: Date.now() }, true);
  };

  const handleResetCameraView = () => {
    if (cameraLocked) return;
    setViewZoom(1);
    setViewPan({ x: 0, y: 0 });
    onChangePose(applyViewPresetToPose(pose, 'three_quarter_front'), true);
    onStudioNotify?.('Vista de cámara 2.5D restablecida (3/4 Frente).');
  };

  const handleSaveCameraView = () => {
    const view: DummieSavedCameraView = {
      id: `cam-${Date.now()}`,
      name: `Vista ${savedCameraViews.length + 1} (${pose.display.cameraYawDeg}°/${pose.display.cameraPitchDeg}°)`,
      preset: pose.display.viewPreset,
      yaw: pose.display.cameraYawDeg,
      pitch: pose.display.cameraPitchDeg,
      roll: pose.display.cameraRollDeg ?? 0,
      zoom: viewZoom,
      panX: viewPan.x,
      panY: viewPan.y,
      createdAt: Date.now(),
    };
    const next = [view, ...savedCameraViews].slice(0, 24);
    setSavedCameraViews(next);
    saveSavedCameraViews(next);
    onStudioNotify?.(`Vista guardada: ${view.name}`);
  };

  const handleRestoreCameraView = (view?: DummieSavedCameraView) => {
    if (cameraLocked) return;
    const target = view || savedCameraViews[0];
    if (!target) {
      onStudioNotify?.('No hay ninguna vista guardada todavía.');
      return;
    }
    const clamped = clamp25DCameraAngles(target.yaw, target.pitch, target.roll);
    setViewZoom(target.zoom || 1);
    setViewPan({ x: target.panX || 0, y: target.panY || 0 });
    onChangePose(
      {
        ...pose,
        display: {
          ...pose.display,
          viewPreset: target.preset || 'custom',
          cameraYawDeg: clamped.yaw,
          cameraPitchDeg: clamped.pitch,
          cameraRollDeg: clamped.roll,
        },
        updatedAt: Date.now(),
      },
      true
    );
    onStudioNotify?.(`Vista recuperada: ${target.name}`);
  };

  const handleSetDisplayMode = (mode: DummieDisplayMode) => {
    onChangePose(
      {
        ...pose,
        display: {
          ...pose.display,
          displayMode: mode,
          silhouetteMode: mode === 'silhouette',
        },
        updatedAt: Date.now(),
      },
      true
    );
  };

  const handleSetCustomGroupColor = (group: DummieColorGroup, hex: string) => {
    onChangePose(
      {
        ...pose,
        display: {
          ...pose.display,
          displayMode: 'custom',
          silhouetteMode: false,
          customGroupColors: {
            ...(pose.display.customGroupColors || {}),
            [group]: hex,
          },
        },
        updatedAt: Date.now(),
      },
      false
    );
  };

  const handleSetCustomBoneColor = (boneId: string, hex: string) => {
    onChangePose(
      {
        ...pose,
        display: {
          ...pose.display,
          displayMode: 'custom',
          silhouetteMode: false,
          customBoneColors: {
            ...(pose.display.customBoneColors || {}),
            [boneId]: hex,
          },
        },
        updatedAt: Date.now(),
      },
      false
    );
  };

  const hoveredBone = hoveredBoneId
    ? pose.bones[hoveredBoneId] || pose.customLimbs.find((c) => c.id === hoveredBoneId) || null
    : null;
  const effectiveDisplayMode = getEffectiveDisplayMode(pose.display);

  const handleApplyPreset = (presetId: PoseLibraryPresetId) => {
    const next = createPresetDummiePose(
      presetId,
      pose.display,
      pose.optionalFeatures,
      pose.customLimbs
    );
    onChangePose(next, true);
    onStudioNotify?.(`Pose aplicada: ${next.name}`);
  };

  const handleSaveCurrentPose = () => {
    const cleanName = savePoseName.trim() || `Pose ${savedPoses.length + 1}`;
    const entry: DummieSavedPoseEntry = {
      id: `saved-pose-${Date.now()}`,
      name: cleanName,
      createdAt: Date.now(),
      pose: cloneDummiePose({ ...pose, name: cleanName }),
    };
    const nextList = [entry, ...savedPoses].slice(0, 60);
    setSavedPoses(nextList);
    saveSavedDummiePoses(nextList);
    onStudioNotify?.(`Pose "${cleanName}" guardada en biblioteca local.`);
  };

  const handleExportPoseJson = () => {
    const blob = new Blob([JSON.stringify(pose, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(pose.name || 'dummie_pose').toLowerCase().replace(/[^a-z0-9_-]+/g, '_')}.pcs_pose.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onStudioNotify?.('Pose exportada en formato JSON.');
  };

  const handleSharePoseCode = async () => {
    const code = serializePoseToShareCode(pose);
    try {
      await navigator.clipboard.writeText(code);
      onStudioNotify?.('Código de pose copiado al portapapeles.');
    } catch {
      setImportCodeInput(code);
      setShowImportBox(true);
      onStudioNotify?.('Código generado abajo para copiar manualmente.');
    }
  };

  const handleImportCodeSubmit = () => {
    const parsed = parsePoseFromImportText(importCodeInput);
    if (!parsed) {
      onStudioNotify?.('El código o JSON de pose no es válido.');
      return;
    }
    onChangePose(parsed, true);
    setImportCodeInput('');
    setShowImportBox(false);
    onStudioNotify?.(`Pose "${parsed.name}" importada.`);
  };

  const handleAddCustomLimb = () => {
    const id = `custom_${Date.now()}`;
    const newLimb: DummieBoneState = {
      id,
      label: customLimbLabel.trim() || 'Extremidad Extra',
      parentId: customLimbParent,
      group: 'extra',
      shape: customLimbShape,
      rx: 0,
      ry: 0,
      rz: 18,
      length: 0.14,
      radius: 0.025,
      widthRatio: customLimbShape === 'box' ? 1.4 : 1,
      depthOffset: 0.06,
      foreshorten: 1,
      anchorMode: 'total',
      optionalKind: 'custom',
    };
    const next = cloneDummiePose(pose);
    next.customLimbs.push(newLimb);
    next.updatedAt = Date.now();
    onChangePose(next, true);
    setSelectedBoneId(id);
    onStudioNotify?.(`Extremidad "${newLimb.label}" añadida.`);
  };

  const handleRemoveCustomLimb = (id: string) => {
    const next = cloneDummiePose(pose);
    next.customLimbs = next.customLimbs.filter((c) => c.id !== id);
    onChangePose(next, true);
    if (selectedBoneId === id) setSelectedBoneId('chest');
  };

  const panelInputBg: React.CSSProperties = {
    backgroundColor: 'var(--studio-bg-input)',
    borderColor: 'var(--studio-border)',
    color: 'var(--studio-text)',
  };

  return (
    <div
      data-help-id="panel.dummie"
      className="flex flex-col gap-2 text-[11px] select-none"
      style={{ color: 'var(--studio-text)' }}
    >
      <input
        ref={poseJsonInputRef}
        type="file"
        accept=".json,.pcs_pose.json,application/json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          void f.text().then((txt) => {
            const parsed = parsePoseFromImportText(txt);
            if (parsed) {
              onChangePose(parsed, true);
              onStudioNotify?.(`Pose "${parsed.name}" importada desde archivo.`);
            } else {
              onStudioNotify?.('Archivo de pose JSON inválido.');
            }
          });
          e.target.value = '';
        }}
      />

      {/* Top Section Navigation Tabs */}
      <div
        className="grid grid-cols-5 gap-0.5 p-1 rounded-lg border"
        style={{
          backgroundColor: 'var(--studio-bg-bar)',
          borderColor: 'var(--studio-border)',
        }}
      >
        {(
          [
            { id: 'pose', label: 'Pose', icon: Accessibility },
            { id: 'library', label: 'Poses', icon: Layers },
            { id: 'reference', label: 'Análisis', icon: Scan },
            { id: 'transfer', label: 'Motion', icon: Wand2 },
            { id: 'inbetweens', label: 'Inbetw', icon: Film },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className="flex items-center justify-center gap-0.5 py-1 px-0.5 rounded text-[9.5px] font-medium transition-colors cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: active ? 'var(--studio-accent)' : 'transparent',
                color: active ? 'var(--studio-accent-text)' : 'var(--studio-text-muted)',
              }}
            >
              <Icon className="w-2.5 h-2.5 shrink-0" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ========================================================= */}
      {/* INTERACTIVE 2.5D DUMMIE STAGE (BOUNDARY-SAFE & AUTO-FIT)   */}
      {/* Shown on Pose & Library tabs                              */}
      {/* ========================================================= */}
      {(activeTab === 'pose' || activeTab === 'library') && (
        <div
          className="rounded-lg border overflow-hidden flex flex-col"
          style={{
            backgroundColor: 'var(--studio-bg-canvas)',
            borderColor: 'var(--studio-border-strong)',
          }}
        >
          {/* Compact Top Stage Controls: Quick View Presets + Display Modes + Gravity + Canvas Overlay */}
          <div
            className="flex items-center justify-between gap-1 px-2 py-1 border-b flex-wrap"
            style={{
              backgroundColor: 'var(--studio-bg-bar)',
              borderColor: 'var(--studio-border)',
            }}
          >
            <div className="flex items-center gap-0.5">
              {(
                [
                  { id: 'three_quarter_front', short: '3/4' },
                  { id: 'front', short: 'Frente' },
                  { id: 'profile', short: 'Perfil' },
                  { id: 'back', short: 'Espalda' },
                ] as { id: DummieViewPreset; short: string }[]
              ).map((vp) => {
                const active =
                  pose.display.viewPreset === vp.id ||
                  (vp.id === 'three_quarter_front' && pose.display.viewPreset === 'three_quarter') ||
                  (vp.id === 'profile' && pose.display.viewPreset === 'side');
                return (
                  <button
                    key={vp.id}
                    type="button"
                    disabled={cameraLocked}
                    onClick={() => onChangePose(applyViewPresetToPose(pose, vp.id), true)}
                    title={
                      cameraLocked
                        ? 'Cámara bloqueada'
                        : `Vista ${VIEW_PRESET_ANGLES[vp.id].label}`
                    }
                    className="px-1.5 py-0.5 rounded text-[9px] font-mono border cursor-pointer disabled:opacity-45"
                    style={{
                      backgroundColor: active ? 'var(--studio-accent)' : 'var(--studio-bg-card)',
                      borderColor: active ? 'var(--studio-accent)' : 'var(--studio-border)',
                      color: active ? 'var(--studio-accent-text)' : 'var(--studio-text-muted)',
                    }}
                  >
                    {vp.short}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  handleSetDisplayMode(
                    effectiveDisplayMode === 'silhouette' ? 'anatomical' : 'silhouette'
                  )
                }
                title="Vista Silueta (comprobación de lectura y forma)"
                className="px-1.5 py-0.5 rounded text-[9px] font-medium border flex items-center gap-1 cursor-pointer"
                style={{
                  backgroundColor:
                    effectiveDisplayMode === 'silhouette'
                      ? 'var(--studio-accent)'
                      : 'var(--studio-bg-card)',
                  borderColor:
                    effectiveDisplayMode === 'silhouette'
                      ? 'var(--studio-accent)'
                      : 'var(--studio-border)',
                  color:
                    effectiveDisplayMode === 'silhouette'
                      ? 'var(--studio-accent-text)'
                      : 'var(--studio-text-muted)',
                }}
              >
                <Eye className="w-3 h-3" />
                <span>Silueta</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  handleSetDisplayMode(effectiveDisplayMode === 'xray' ? 'anatomical' : 'xray')
                }
                title="Modo Rayos X (esqueleto interno visible)"
                className="px-1.5 py-0.5 rounded text-[9px] font-medium border flex items-center gap-1 cursor-pointer"
                style={{
                  backgroundColor:
                    effectiveDisplayMode === 'xray'
                      ? 'color-mix(in srgb, #38bdf8 24%, var(--studio-bg-card))'
                      : 'var(--studio-bg-card)',
                  borderColor: effectiveDisplayMode === 'xray' ? '#38bdf8' : 'var(--studio-border)',
                  color: effectiveDisplayMode === 'xray' ? '#7dd3fc' : 'var(--studio-text-muted)',
                }}
              >
                <Scan className="w-3 h-3" />
                <span>Rayos X</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onChangePose(
                    {
                      ...pose,
                      display: {
                        ...pose.display,
                        showCenterOfGravity: !pose.display.showCenterOfGravity,
                      },
                    },
                    false
                  )
                }
                title="Centro de Gravedad, plomada y dirección de fuerza"
                className="px-1.5 py-0.5 rounded text-[9px] font-medium border flex items-center gap-1 cursor-pointer"
                style={{
                  backgroundColor: pose.display.showCenterOfGravity
                    ? 'color-mix(in srgb, #10b981 20%, var(--studio-bg-card))'
                    : 'var(--studio-bg-card)',
                  borderColor: pose.display.showCenterOfGravity
                    ? '#10b981'
                    : 'var(--studio-border)',
                  color: pose.display.showCenterOfGravity
                    ? '#34d399'
                    : 'var(--studio-text-muted)',
                }}
              >
                <Crosshair className="w-3 h-3" />
                <span>CdG</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onChangePose(
                    {
                      ...pose,
                      display: { ...pose.display, overlayOnCanvas: !pose.display.overlayOnCanvas },
                    },
                    false
                  )
                }
                title="Proyectar Dummie 2.5D sobre el lienzo principal"
                className="px-1.5 py-0.5 rounded text-[9px] font-medium border flex items-center gap-1 cursor-pointer"
                style={{
                  backgroundColor: pose.display.overlayOnCanvas
                    ? 'color-mix(in srgb, #38bdf8 22%, var(--studio-bg-card))'
                    : 'var(--studio-bg-card)',
                  borderColor: pose.display.overlayOnCanvas ? '#38bdf8' : 'var(--studio-border)',
                  color: pose.display.overlayOnCanvas ? '#38bdf8' : 'var(--studio-text-muted)',
                }}
              >
                <Maximize2 className="w-3 h-3" />
                <span>Lienzo</span>
              </button>
            </div>
          </div>

          {/* Direct Preview Manipulation Mode Bar (Rotar / Estirar Extremo / Volumen) */}
          <div
            className="flex items-center justify-between gap-1 px-2 py-1 border-b text-[9px]"
            style={{
              backgroundColor: 'var(--studio-bg-panel)',
              borderColor: 'var(--studio-border)',
            }}
          >
            <span className="opacity-70 shrink-0">Arrastre en Vista:</span>
            <div className="grid grid-cols-3 gap-0.5 flex-1 max-w-[210px]">
              {(
                [
                  { id: 'rotate', label: 'Rotar' },
                  { id: 'stretch', label: 'Alargar' },
                  { id: 'volume', label: 'Volumen' },
                ] as const
              ).map((dm) => {
                const active = stageDragMode === dm.id;
                return (
                  <button
                    key={dm.id}
                    type="button"
                    onClick={() => setStageDragMode(dm.id)}
                    title="El rombo dorado lateral ajusta volumen siempre; este selector cambia el arrastre de pieza/extremo"
                    className="py-0.5 px-1 rounded border text-[9px] font-medium cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--studio-accent)' : 'var(--studio-bg-card)',
                      borderColor: active ? 'var(--studio-accent)' : 'var(--studio-border)',
                      color: active ? 'var(--studio-accent-text)' : 'var(--studio-text-muted)',
                    }}
                  >
                    {dm.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Boundary-Safe Auto-Fit SVG Stage */}
          <div
            ref={stageRef}
            onMouseDown={(e) => {
              if (e.button === 1) e.preventDefault();
            }}
            onDoubleClick={() => handleCenterDummie()}
            title={
              cameraLocked
                ? 'Cámara bloqueada · Puedes arrastrar piezas del Dummie directamente'
                : 'Rueda: Zoom · Botón central: Mover vista · Doble clic: Centrar Dummie'
            }
            className="relative w-full overflow-hidden"
            style={{
              height: activeTab === 'pose' ? 248 : 204,
              minHeight: 165,
              background:
                effectiveDisplayMode === 'silhouette'
                  ? 'radial-gradient(circle at 50% 45%, #334155 0%, #0f172a 100%)'
                  : effectiveDisplayMode === 'xray'
                  ? 'radial-gradient(circle at 50% 42%, #081526 0%, #030712 100%)'
                  : 'radial-gradient(circle at 50% 42%, rgba(30,41,59,0.55) 0%, rgba(9,13,22,0.95) 100%)',
            }}
          >
            <svg
              width={stageSize.w}
              height={stageSize.h}
              viewBox={`0 0 ${stageSize.w} ${stageSize.h}`}
              className={`block touch-none ${
                cameraLocked ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
              }`}
              onPointerDown={handleStagePointerDown}
              onPointerMove={handleStagePointerMove}
              onPointerUp={handleStagePointerUp}
              onPointerLeave={() => setHoveredBoneId(null)}
            >
              <DummieSvgRenderer
                pose={pose}
                projection={projection}
                toScreen={viewportTransform.toScreen}
                unitScalePx={viewportTransform.unitScalePx}
                selectedBoneId={selectedBoneId}
                hoveredBoneId={hoveredBoneId}
                interactive
                onBonePointerDown={handleBonePointerDown}
                onBonePointerEnter={(id) => setHoveredBoneId(id)}
                onBonePointerLeave={(id) => setHoveredBoneId((prev) => (prev === id ? null : prev))}
              />
            </svg>

            {/* Bottom Stage HUD: Zoom+, Zoom-, Ajustar, Centrar & Orbit Readout */}
            <div className="absolute bottom-1.5 left-1.5 right-1.5 flex items-center justify-between pointer-events-none">
              <div
                className="flex items-center gap-0.5 px-1 py-0.5 rounded border pointer-events-auto"
                style={{
                  backgroundColor: 'rgba(12, 16, 27, 0.85)',
                  borderColor: 'var(--studio-border-strong)',
                }}
              >
                <button
                  type="button"
                  disabled={cameraLocked}
                  onClick={() => setViewZoom((z) => Math.min(2.6, Number((z + 0.15).toFixed(2))))}
                  title="Zoom +"
                  className="p-1 rounded hover:bg-white/10 text-slate-200 cursor-pointer disabled:opacity-40"
                >
                  <ZoomIn className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  disabled={cameraLocked}
                  onClick={() => setViewZoom((z) => Math.max(0.45, Number((z - 0.15).toFixed(2))))}
                  title="Zoom -"
                  className="p-1 rounded hover:bg-white/10 text-slate-200 cursor-pointer disabled:opacity-40"
                >
                  <ZoomOut className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  disabled={cameraLocked}
                  onClick={handleFitView}
                  title="Ajustar a ventana"
                  className="px-1.5 py-0.5 rounded hover:bg-white/10 text-[9px] font-mono text-sky-300 cursor-pointer disabled:opacity-40"
                >
                  Ajustar
                </button>
                <button
                  type="button"
                  disabled={cameraLocked}
                  onClick={handleCenterDummie}
                  title="Centrar Dummie (o Doble Clic)"
                  className="px-1.5 py-0.5 rounded hover:bg-white/10 text-[9px] font-mono text-emerald-300 flex items-center gap-0.5 cursor-pointer disabled:opacity-40"
                >
                  <Focus className="w-2.5 h-2.5" />
                  <span>Centrar</span>
                </button>
              </div>

              <div
                className="px-1.5 py-0.5 rounded border text-[9px] font-mono tabular-nums flex items-center gap-1"
                style={{
                  backgroundColor: 'rgba(12, 16, 27, 0.82)',
                  borderColor: cameraLocked ? '#f59e0b' : 'var(--studio-border)',
                  color: cameraLocked ? '#fbbf24' : 'var(--studio-text-muted)',
                }}
              >
                {cameraLocked && <Lock className="w-2.5 h-2.5" />}
                <span>
                  {Math.round(viewZoom * 100)}% · H{pose.display.cameraYawDeg}° V{pose.display.cameraPitchDeg}° I{pose.display.cameraRollDeg ?? 0}°
                </span>
              </div>
            </div>

            {/* Balance Status Tag (Top Left) */}
            {pose.display.showCenterOfGravity && (
              <div
                className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded border text-[9px] font-mono tabular-nums pointer-events-none"
                style={{
                  backgroundColor: 'rgba(12, 16, 27, 0.8)',
                  borderColor: projection.centerOfGravity.isBalanced
                    ? 'rgba(52,211,153,0.45)'
                    : 'rgba(251,113,133,0.55)',
                  color: projection.centerOfGravity.isBalanced ? '#34d399' : '#fda4af',
                }}
              >
                {projection.centerOfGravity.isBalanced ? 'Equilibrio OK' : 'Desbalanceado'} · Peso{' '}
                {Math.round(projection.centerOfGravity.weightBias * 100)}%
              </div>
            )}

            {/* Bone Hover Highlight Tooltip Readout (Top Right) */}
            {hoveredBone && (
              <div
                className="absolute top-1.5 right-1.5 px-2 py-0.5 rounded border text-[9px] pointer-events-none flex items-center gap-1.5 shadow"
                style={{
                  backgroundColor: 'rgba(9, 13, 24, 0.9)',
                  borderColor: '#38bdf8',
                  color: '#e0f2fe',
                }}
              >
                <span
                  className="w-2 h-2 rounded-xs shrink-0"
                  style={{
                    backgroundColor: projection.bones[hoveredBone.id]?.color.base || '#38bdf8',
                  }}
                />
                <span className="font-semibold">{hoveredBone.label}</span>
                <span className="opacity-70">· {getGroupSpanishLabel(hoveredBone.group)}</span>
              </div>
            )}
          </div>

          {/* Canvas Overlay Micro Controls (only when Proyectar en Lienzo is ON) */}
          {pose.display.overlayOnCanvas && (
            <div
              className="px-2 py-1.5 border-t grid grid-cols-2 gap-2 text-[9px]"
              style={{
                backgroundColor: 'var(--studio-bg-bar)',
                borderColor: 'var(--studio-border)',
              }}
            >
              <div>
                <div className="flex justify-between mb-0.5 opacity-80">
                  <span>Opacidad Lienzo</span>
                  <span className="font-mono tabular-nums">
                    {Math.round(pose.display.overlayOpacity * 100)}%
                  </span>
                </div>
                <StudioSlider
                  variant="compact"
                  value={Math.round(pose.display.overlayOpacity * 100)}
                  min={10}
                  max={100}
                  step={5}
                  defaultValue={65}
                  unit="%"
                  onChange={(v) =>
                    onChangePose(
                      { ...pose, display: { ...pose.display, overlayOpacity: v / 100 } },
                      false
                    )
                  }
                />
              </div>
              <div>
                <div className="flex justify-between mb-0.5 opacity-80">
                  <span>Escala en Lienzo</span>
                  <span className="font-mono tabular-nums">
                    {Math.round(pose.display.canvasScale * 100)}%
                  </span>
                </div>
                <StudioSlider
                  variant="compact"
                  value={Math.round(pose.display.canvasScale * 100)}
                  min={30}
                  max={180}
                  step={5}
                  defaultValue={85}
                  unit="%"
                  onChange={(v) =>
                    onChangePose(
                      { ...pose, display: { ...pose.display, canvasScale: v / 100 } },
                      false
                    )
                  }
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* EXPANDED 2.5D CAMERA CONTROLS (▼ Cámara)                   */}
      {/* ========================================================= */}
      {activeTab === 'pose' && (
        <div
          className="rounded-lg border overflow-hidden"
          style={{
            backgroundColor: 'var(--studio-bg-panel)',
            borderColor: 'var(--studio-border)',
          }}
        >
          <button
            type="button"
            onClick={() => setCameraSectionOpen((v) => !v)}
            className="w-full px-2 py-1.5 flex items-center justify-between gap-2 text-left cursor-pointer"
            style={{ backgroundColor: 'var(--studio-bg-bar)' }}
          >
            <div className="flex items-center gap-1.5">
              {cameraSectionOpen ? (
                <ChevronDown className="w-3.5 h-3.5 opacity-75" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 opacity-75" />
              )}
              <Camera className="w-3.5 h-3.5 text-sky-400" />
              <span className="font-semibold text-[10px]">Cámara 2.5D</span>
            </div>
            <span className="text-[9px] font-mono tabular-nums opacity-75">
              {VIEW_PRESET_ANGLES[pose.display.viewPreset]?.label || 'Personalizada'}
              {cameraLocked ? ' · Bloq.' : ''}
            </span>
          </button>

          {cameraSectionOpen && (
            <div className="p-2 flex flex-col gap-2 border-t" style={{ borderColor: 'var(--studio-border)' }}>
              {/* Lock Camera Checkbox + Quick Camera Actions */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <label className="flex items-center gap-1.5 text-[10px] font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cameraLocked}
                    onChange={(e) =>
                      onChangePose(
                        {
                          ...pose,
                          display: { ...pose.display, cameraLocked: e.target.checked },
                          updatedAt: Date.now(),
                        },
                        true
                      )
                    }
                  />
                  <span>Bloquear Cámara</span>
                </label>

                <div className="text-[9px] opacity-70">
                  Rueda: Zoom · Central: Paneo · 2×Clic: Centrar
                </div>
              </div>

              {/* 4 Camera Action Buttons */}
              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  disabled={cameraLocked}
                  onClick={handleCenterDummie}
                  className="py-1 px-1.5 rounded border text-[10px] flex items-center justify-center gap-1 cursor-pointer disabled:opacity-45"
                  style={panelInputBg}
                >
                  <Focus className="w-3 h-3 text-emerald-400" />
                  <span>Centrar vista</span>
                </button>
                <button
                  type="button"
                  disabled={cameraLocked}
                  onClick={handleResetCameraView}
                  className="py-1 px-1.5 rounded border text-[10px] flex items-center justify-center gap-1 cursor-pointer disabled:opacity-45"
                  style={panelInputBg}
                >
                  <RotateCcw className="w-3 h-3 text-amber-400" />
                  <span>Restablecer vista</span>
                </button>
                <button
                  type="button"
                  onClick={handleSaveCameraView}
                  className="py-1 px-1.5 rounded border text-[10px] flex items-center justify-center gap-1 cursor-pointer"
                  style={panelInputBg}
                >
                  <Bookmark className="w-3 h-3 text-sky-400" />
                  <span>Guardar vista</span>
                </button>
                <button
                  type="button"
                  disabled={cameraLocked || savedCameraViews.length === 0}
                  onClick={() => handleRestoreCameraView()}
                  className="py-1 px-1.5 rounded border text-[10px] flex items-center justify-center gap-1 cursor-pointer disabled:opacity-45"
                  style={panelInputBg}
                >
                  <RefreshCw className="w-3 h-3 text-violet-400" />
                  <span>Recuperar vista</span>
                </button>
              </div>

              {/* 7 Camera Presets */}
              <div>
                <div className="text-[9px] opacity-70 mb-1">Presets de Cámara (2.5D)</div>
                <div className="grid grid-cols-4 gap-1">
                  {DUMMIE_CAMERA_PRESETS.map((cp) => {
                    const active =
                      pose.display.viewPreset === cp.id ||
                      (cp.id === 'three_quarter_front' && pose.display.viewPreset === 'three_quarter') ||
                      (cp.id === 'profile' && pose.display.viewPreset === 'side');
                    return (
                      <button
                        key={cp.id}
                        type="button"
                        disabled={cameraLocked}
                        onClick={() => onChangePose(applyViewPresetToPose(pose, cp.id), true)}
                        className="py-1 px-1 rounded border text-[9px] font-medium truncate cursor-pointer disabled:opacity-45"
                        style={{
                          backgroundColor: active ? 'var(--studio-accent)' : 'var(--studio-bg-card)',
                          borderColor: active ? 'var(--studio-accent)' : 'var(--studio-border)',
                          color: active ? 'var(--studio-accent-text)' : 'var(--studio-text-muted)',
                        }}
                      >
                        {cp.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Bounded 2.5D Camera Rotation Sliders */}
              <div
                className={`flex flex-col gap-1.5 pt-1 border-t ${
                  cameraLocked ? 'opacity-50 pointer-events-none' : ''
                }`}
                style={{ borderColor: 'var(--studio-border)' }}
              >
                <div>
                  <div className="flex justify-between text-[10px] mb-0.5">
                    <span>Rotación Horizontal (2.5D)</span>
                    <span className="font-mono tabular-nums">{pose.display.cameraYawDeg}°</span>
                  </div>
                  <StudioSlider
                    variant="compact"
                    value={pose.display.cameraYawDeg}
                    min={-180}
                    max={180}
                    step={1}
                    defaultValue={28}
                    unit="°"
                    onChange={(v) => {
                      const c = clamp25DCameraAngles(
                        v,
                        pose.display.cameraPitchDeg,
                        pose.display.cameraRollDeg ?? 0
                      );
                      onChangePose(
                        {
                          ...pose,
                          display: { ...pose.display, viewPreset: 'custom', cameraYawDeg: c.yaw },
                        },
                        false
                      );
                    }}
                  />
                </div>

                <div>
                  <div className="flex justify-between text-[10px] mb-0.5">
                    <span>Rotación Vertical (Límite 2.5D)</span>
                    <span className="font-mono tabular-nums">{pose.display.cameraPitchDeg}°</span>
                  </div>
                  <StudioSlider
                    variant="compact"
                    value={pose.display.cameraPitchDeg}
                    min={-68}
                    max={68}
                    step={1}
                    defaultValue={8}
                    unit="°"
                    onChange={(v) => {
                      const c = clamp25DCameraAngles(
                        pose.display.cameraYawDeg,
                        v,
                        pose.display.cameraRollDeg ?? 0
                      );
                      onChangePose(
                        {
                          ...pose,
                          display: { ...pose.display, viewPreset: 'custom', cameraPitchDeg: c.pitch },
                        },
                        false
                      );
                    }}
                  />
                </div>

                <div>
                  <div className="flex justify-between text-[10px] mb-0.5">
                    <span>Inclinación (Horizonte)</span>
                    <span className="font-mono tabular-nums">{pose.display.cameraRollDeg ?? 0}°</span>
                  </div>
                  <StudioSlider
                    variant="compact"
                    value={pose.display.cameraRollDeg ?? 0}
                    min={-45}
                    max={45}
                    step={1}
                    defaultValue={0}
                    unit="°"
                    onChange={(v) => {
                      const c = clamp25DCameraAngles(
                        pose.display.cameraYawDeg,
                        pose.display.cameraPitchDeg,
                        v
                      );
                      onChangePose(
                        {
                          ...pose,
                          display: { ...pose.display, viewPreset: 'custom', cameraRollDeg: c.roll },
                        },
                        false
                      );
                    }}
                  />
                </div>
              </div>

              {/* Saved Camera Views Quick Slots */}
              {savedCameraViews.length > 0 && (
                <div className="pt-1 border-t flex flex-col gap-1" style={{ borderColor: 'var(--studio-border)' }}>
                  <div className="text-[9px] opacity-70">Vistas Guardadas ({savedCameraViews.length})</div>
                  <div className="flex flex-col gap-1 max-h-24 overflow-y-auto">
                    {savedCameraViews.map((sv) => (
                      <div
                        key={sv.id}
                        className="flex items-center justify-between gap-1 px-1.5 py-0.5 rounded border text-[9px]"
                        style={panelInputBg}
                      >
                        <button
                          type="button"
                          disabled={cameraLocked}
                          onClick={() => handleRestoreCameraView(sv)}
                          className="flex-1 text-left truncate hover:underline cursor-pointer disabled:opacity-45"
                        >
                          {sv.name}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next = savedCameraViews.filter((item) => item.id !== sv.id);
                            setSavedCameraViews(next);
                            saveSavedCameraViews(next);
                          }}
                          className="text-rose-400 hover:text-rose-300 cursor-pointer"
                          title="Eliminar vista guardada"
                        >
                          <Trash2 className="w-2.5 h-2.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 1: POSE 2.5D RIG INSPECTOR (ROTATION / DEPTH / ANCHOR) */}
      {/* ========================================================= */}
      {activeTab === 'pose' && selectedBone && (
        <div className="flex flex-col gap-2">
          {/* Selected Piece Header + Group Color Swatch + Lock & Reset */}
          <div
            className="p-2 rounded-lg border flex flex-col gap-2"
            style={{
              backgroundColor: 'var(--studio-bg-panel)',
              borderColor: 'var(--studio-border)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className="w-3 h-3 rounded-xs border shrink-0"
                  style={{
                    backgroundColor: projection.bones[selectedBone.id]?.color.base || '#38bdf8',
                    borderColor: '#ffffff55',
                  }}
                />
                <select
                  value={selectedBone.id}
                  onChange={(e) => setSelectedBoneId(e.target.value)}
                  className="rounded px-1.5 py-0.5 text-[11px] font-semibold border outline-none cursor-pointer truncate"
                  style={panelInputBg}
                >
                  {Object.values(pose.bones).map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.label}
                    </option>
                  ))}
                  {pose.customLimbs.map((c) => (
                    <option key={c.id} value={c.id}>
                      [Extra] {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => updateSelectedBone({ locked: !selectedBone.locked }, true)}
                  title={selectedBone.locked ? 'Desbloquear articulación' : 'Bloquear articulación'}
                  className="p-1 rounded border cursor-pointer"
                  style={{
                    backgroundColor: selectedBone.locked ? 'rgba(245,158,11,0.2)' : 'var(--studio-bg-card)',
                    borderColor: selectedBone.locked ? '#f59e0b' : 'var(--studio-border)',
                    color: selectedBone.locked ? '#fbbf24' : 'var(--studio-text-muted)',
                  }}
                >
                  {selectedBone.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateSelectedBone(
                      {
                        rx: 0,
                        ry: 0,
                        rz: 0,
                        depthOffset: 0,
                        foreshorten: 1,
                        scaleLength: 1,
                        scaleWidth: 1,
                        deformSkew: 0,
                        freeOffsetX: 0,
                        freeOffsetY: 0,
                      },
                      true
                    )
                  }
                  title="Reiniciar rotación, profundidad y deformación de esta pieza"
                  className="p-1 rounded border cursor-pointer"
                  style={panelInputBg}
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              </div>
            </div>

            {/* Anchor Modes: Total / Parcial / Libre */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] opacity-75 shrink-0">Anclaje:</span>
              <div className="grid grid-cols-3 gap-1 flex-1">
                {(
                  [
                    { id: 'total', label: 'Total' },
                    { id: 'partial', label: 'Parcial' },
                    { id: 'free', label: 'Libre' },
                  ] as { id: DummieAnchorMode; label: string }[]
                ).map((am) => {
                  const active = selectedBone.anchorMode === am.id;
                  return (
                    <button
                      key={am.id}
                      type="button"
                      onClick={() => updateSelectedBone({ anchorMode: am.id }, true)}
                      className="py-0.5 rounded text-[10px] border cursor-pointer"
                      style={{
                        backgroundColor: active ? 'var(--studio-accent)' : 'var(--studio-bg-card)',
                        borderColor: active ? 'var(--studio-accent)' : 'var(--studio-border)',
                        color: active ? 'var(--studio-accent-text)' : 'var(--studio-text-muted)',
                      }}
                    >
                      {am.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Simplified 2.5D X / Y / Z Rotation Sliders + Numeric Inputs */}
            <div className="grid grid-cols-1 gap-1.5 pt-1 border-t" style={{ borderColor: 'var(--studio-border)' }}>
              <div>
                <div className="flex items-center justify-between text-[10px] mb-0.5">
                  <span>Rotación Z (Plano)</span>
                  <div className="flex items-center gap-0.5">
                    <input
                      type="number"
                      min={-180}
                      max={180}
                      value={selectedBone.rz}
                      onChange={(e) =>
                        updateSelectedBone(
                          { rz: Math.max(-180, Math.min(180, Number(e.target.value) || 0)) },
                          true
                        )
                      }
                      className="w-12 text-right font-mono tabular-nums text-[9.5px] px-1 py-0.2 rounded border outline-none"
                      style={panelInputBg}
                    />
                    <span className="text-[9px] opacity-65">°</span>
                  </div>
                </div>
                <StudioSlider
                  variant="compact"
                  value={selectedBone.rz}
                  min={-180}
                  max={180}
                  step={1}
                  defaultValue={0}
                  unit="°"
                  onChange={(v) => updateSelectedBone({ rz: v }, false)}
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-[10px] mb-0.5">
                  <span>Rotación X (Hacia / Lejos cámara)</span>
                  <div className="flex items-center gap-0.5">
                    <input
                      type="number"
                      min={-135}
                      max={135}
                      value={selectedBone.rx}
                      onChange={(e) =>
                        updateSelectedBone(
                          { rx: Math.max(-135, Math.min(135, Number(e.target.value) || 0)) },
                          true
                        )
                      }
                      className="w-12 text-right font-mono tabular-nums text-[9.5px] px-1 py-0.2 rounded border outline-none"
                      style={panelInputBg}
                    />
                    <span className="text-[9px] opacity-65">°</span>
                  </div>
                </div>
                <StudioSlider
                  variant="compact"
                  value={selectedBone.rx}
                  min={-135}
                  max={135}
                  step={1}
                  defaultValue={0}
                  unit="°"
                  onChange={(v) => updateSelectedBone({ rx: v }, false)}
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-[10px] mb-0.5">
                  <span>Rotación Y (Giro / Torsión)</span>
                  <div className="flex items-center gap-0.5">
                    <input
                      type="number"
                      min={-135}
                      max={135}
                      value={selectedBone.ry}
                      onChange={(e) =>
                        updateSelectedBone(
                          { ry: Math.max(-135, Math.min(135, Number(e.target.value) || 0)) },
                          true
                        )
                      }
                      className="w-12 text-right font-mono tabular-nums text-[9.5px] px-1 py-0.2 rounded border outline-none"
                      style={panelInputBg}
                    />
                    <span className="text-[9px] opacity-65">°</span>
                  </div>
                </div>
                <StudioSlider
                  variant="compact"
                  value={selectedBone.ry}
                  min={-135}
                  max={135}
                  step={1}
                  defaultValue={0}
                  unit="°"
                  onChange={(v) => updateSelectedBone({ ry: v }, false)}
                />
              </div>
            </div>

            {/* Individual Segment Scale / Width / Deform (Alargar, Acortar, Ensanchar, Estrechar, Deformar) */}
            <div className="grid grid-cols-1 gap-1.5 pt-1 border-t" style={{ borderColor: 'var(--studio-border)' }}>
              <div className="text-[9.5px] font-semibold opacity-80">
                Deformación y Escala Individual
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className="flex items-center justify-between text-[9.5px] mb-0.5">
                    <span>Longitud</span>
                    <input
                      type="number"
                      min={35}
                      max={240}
                      value={Math.round((selectedBone.scaleLength ?? 1) * 100)}
                      onChange={(e) =>
                        updateSelectedBone(
                          {
                            scaleLength: Math.max(
                              0.35,
                              Math.min(2.4, (Number(e.target.value) || 100) / 100)
                            ),
                          },
                          true
                        )
                      }
                      className="w-12 text-right font-mono tabular-nums text-[9px] px-1 rounded border outline-none"
                      style={panelInputBg}
                    />
                  </div>
                  <StudioSlider
                    variant="compact"
                    value={Math.round((selectedBone.scaleLength ?? 1) * 100)}
                    min={35}
                    max={240}
                    step={5}
                    defaultValue={100}
                    unit="%"
                    onChange={(v) => updateSelectedBone({ scaleLength: v / 100 }, false)}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-[9.5px] mb-0.5">
                    <span>Volumen / Ancho</span>
                    <input
                      type="number"
                      min={35}
                      max={240}
                      value={Math.round((selectedBone.scaleWidth ?? 1) * 100)}
                      onChange={(e) =>
                        updateSelectedBone(
                          {
                            scaleWidth: Math.max(
                              0.35,
                              Math.min(2.4, (Number(e.target.value) || 100) / 100)
                            ),
                          },
                          true
                        )
                      }
                      className="w-12 text-right font-mono tabular-nums text-[9px] px-1 rounded border outline-none"
                      style={panelInputBg}
                    />
                  </div>
                  <StudioSlider
                    variant="compact"
                    value={Math.round((selectedBone.scaleWidth ?? 1) * 100)}
                    min={35}
                    max={240}
                    step={5}
                    defaultValue={100}
                    unit="%"
                    onChange={(v) => updateSelectedBone({ scaleWidth: v / 100 }, false)}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-[9.5px] mb-0.5">
                  <span>Deformación / Sesgo (Conicidad)</span>
                  <input
                    type="number"
                    min={-45}
                    max={45}
                    value={selectedBone.deformSkew ?? 0}
                    onChange={(e) =>
                      updateSelectedBone(
                        {
                          deformSkew: Math.max(-45, Math.min(45, Number(e.target.value) || 0)),
                        },
                        true
                      )
                    }
                    className="w-12 text-right font-mono tabular-nums text-[9px] px-1 rounded border outline-none"
                    style={panelInputBg}
                  />
                </div>
                <StudioSlider
                  variant="compact"
                  value={selectedBone.deformSkew ?? 0}
                  min={-45}
                  max={45}
                  step={1}
                  defaultValue={0}
                  unit="°"
                  onChange={(v) => updateSelectedBone({ deformSkew: v }, false)}
                />
              </div>
            </div>

            {/* Depth (Adelante / Atrás) & Foreshortening (Escorzo) */}
            <div className="grid grid-cols-2 gap-2 pt-1 border-t" style={{ borderColor: 'var(--studio-border)' }}>
              <div>
                <div className="flex items-center justify-between text-[10px] mb-0.5">
                  <span>Profundidad</span>
                  <span className="font-mono tabular-nums">
                    {selectedBone.depthOffset >= 0 ? `+${selectedBone.depthOffset.toFixed(2)}` : selectedBone.depthOffset.toFixed(2)}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    title="Enviar Atrás"
                    onClick={() =>
                      updateSelectedBone(
                        { depthOffset: Math.max(-1.5, Number((selectedBone.depthOffset - 0.15).toFixed(2))) },
                        true
                      )
                    }
                    className="p-0.5 rounded border cursor-pointer"
                    style={panelInputBg}
                  >
                    <Minus className="w-2.5 h-2.5" />
                  </button>
                  <div className="flex-1">
                    <StudioSlider
                      variant="compact"
                      value={Math.round(selectedBone.depthOffset * 100)}
                      min={-150}
                      max={150}
                      step={5}
                      defaultValue={0}
                      onChange={(v) => updateSelectedBone({ depthOffset: v / 100 }, false)}
                    />
                  </div>
                  <button
                    type="button"
                    title="Traer Adelante"
                    onClick={() =>
                      updateSelectedBone(
                        { depthOffset: Math.min(1.5, Number((selectedBone.depthOffset + 0.15).toFixed(2))) },
                        true
                      )
                    }
                    className="p-0.5 rounded border cursor-pointer"
                    style={panelInputBg}
                  >
                    <Plus className="w-2.5 h-2.5" />
                  </button>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-[10px] mb-0.5">
                  <span>Escorzo</span>
                  <span className="font-mono tabular-nums">
                    {Math.round((selectedBone.foreshorten ?? 1) * 100)}%
                  </span>
                </div>
                <StudioSlider
                  variant="compact"
                  value={Math.round((selectedBone.foreshorten ?? 1) * 100)}
                  min={40}
                  max={140}
                  step={2}
                  defaultValue={100}
                  unit="%"
                  onChange={(v) => updateSelectedBone({ foreshorten: v / 100 }, false)}
                />
              </div>
            </div>
          </div>

          {/* Style & Proportion Presets + Global Adaptable Volume */}
          <div
            className="rounded-lg border overflow-hidden"
            style={{
              backgroundColor: 'var(--studio-bg-panel)',
              borderColor: 'var(--studio-border)',
            }}
          >
            <button
              type="button"
              onClick={() => setProportionsSectionOpen((v) => !v)}
              className="w-full px-2 py-1.5 flex items-center justify-between gap-2 text-left cursor-pointer"
              style={{ backgroundColor: 'var(--studio-bg-bar)' }}
            >
              <div className="flex items-center gap-1.5">
                {proportionsSectionOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 opacity-75" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 opacity-75" />
                )}
                <Sliders className="w-3.5 h-3.5 text-emerald-400" />
                <span className="font-semibold text-[10px]">Proporciones, Volumen y Estilo</span>
              </div>
              <span className="text-[9px] font-mono opacity-75">
                {DUMMIE_PROPORTION_PRESETS.find(
                  (p) => p.id === (pose.proportions?.presetId || 'adult_human')
                )?.label || 'Humano adulto'}
              </span>
            </button>

            {proportionsSectionOpen && (
              <div className="p-2 flex flex-col gap-2 border-t" style={{ borderColor: 'var(--studio-border)' }}>
                <div>
                  <div className="flex items-center justify-between text-[9px] opacity-75 mb-1">
                    <span>Presets de Proporción y Estilo (sin reconstruir)</span>
                    <button
                      type="button"
                      onClick={() =>
                        onChangePose(applyProportionPresetToPose(pose, 'adult_human'), true)
                      }
                      className="underline hover:opacity-100 cursor-pointer"
                    >
                      Restablecer
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {DUMMIE_PROPORTION_PRESETS.map((pr) => {
                      const active = (pose.proportions?.presetId || 'adult_human') === pr.id;
                      return (
                        <button
                          key={pr.id}
                          type="button"
                          onClick={() => {
                            const updated = applyProportionPresetToPose(pose, pr.id);
                            onChangePose(updated, true);
                            onStudioNotify?.(`Estilo corporal "${pr.label}" aplicado al Dummie.`);
                          }}
                          className="py-1 px-1 rounded border text-[9px] font-medium truncate cursor-pointer"
                          style={{
                            backgroundColor: active ? 'var(--studio-accent)' : 'var(--studio-bg-card)',
                            borderColor: active ? 'var(--studio-accent)' : 'var(--studio-border)',
                            color: active ? 'var(--studio-accent-text)' : 'var(--studio-text-muted)',
                          }}
                        >
                          {pr.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Global Volumen Adaptable Sliders */}
                <div
                  className="pt-1.5 border-t grid grid-cols-2 gap-x-2 gap-y-1.5"
                  style={{ borderColor: 'var(--studio-border)' }}
                >
                  {(
                    [
                      { key: 'torsoWidth', label: 'Anchura Torso', min: 50, max: 190 },
                      { key: 'pelvisWidth', label: 'Anchura Pelvis', min: 50, max: 190 },
                      { key: 'legLength', label: 'Long. Piernas', min: 45, max: 185 },
                      { key: 'armLength', label: 'Long. Brazos', min: 45, max: 185 },
                      { key: 'headScale', label: 'Tam. Cabeza', min: 50, max: 210 },
                      { key: 'handScale', label: 'Tam. Manos', min: 50, max: 210 },
                      { key: 'footScale', label: 'Tam. Pies', min: 50, max: 210 },
                    ] as const
                  ).map((item) => {
                    const props = pose.proportions || DEFAULT_BODY_PROPORTIONS;
                    const curPct = Math.round((props[item.key] ?? 1) * 100);
                    const applyVal = (nextPct: number, commit: boolean) => {
                      const clamped = Math.max(item.min, Math.min(item.max, nextPct)) / 100;
                      const nextProps: DummieBodyProportions = {
                        ...props,
                        presetId: 'custom' as DummieProportionPresetId,
                        [item.key]: Number(clamped.toFixed(2)),
                      };
                      onChangePose(applyGlobalVolumeModifiers(pose, nextProps), commit);
                    };
                    return (
                      <div key={item.key}>
                        <div className="flex items-center justify-between text-[9px] mb-0.5">
                          <span className="truncate">{item.label}</span>
                          <input
                            type="number"
                            min={item.min}
                            max={item.max}
                            value={curPct}
                            onChange={(e) => applyVal(Number(e.target.value) || 100, true)}
                            className="w-11 text-right font-mono tabular-nums text-[8.5px] px-1 rounded border outline-none"
                            style={panelInputBg}
                          />
                        </div>
                        <StudioSlider
                          variant="compact"
                          value={curPct}
                          min={item.min}
                          max={item.max}
                          step={2}
                          defaultValue={100}
                          unit="%"
                          onChange={(v) => applyVal(v, false)}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Display Modes & Custom Part Colors */}
          <div
            className="rounded-lg border overflow-hidden"
            style={{
              backgroundColor: 'var(--studio-bg-panel)',
              borderColor: 'var(--studio-border)',
            }}
          >
            <button
              type="button"
              onClick={() => setDisplaySectionOpen((v) => !v)}
              className="w-full px-2 py-1.5 flex items-center justify-between gap-2 text-left cursor-pointer"
              style={{ backgroundColor: 'var(--studio-bg-bar)' }}
            >
              <div className="flex items-center gap-1.5">
                {displaySectionOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 opacity-75" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 opacity-75" />
                )}
                <Palette className="w-3.5 h-3.5 text-amber-400" />
                <span className="font-semibold text-[10px]">Visualización y Colores</span>
              </div>
              <span className="text-[9px] font-mono opacity-75">
                {effectiveDisplayMode === 'anatomical'
                  ? 'Anatómico'
                  : effectiveDisplayMode === 'monochrome'
                  ? 'Monocromático'
                  : effectiveDisplayMode === 'custom'
                  ? 'Personalizado'
                  : effectiveDisplayMode === 'silhouette'
                  ? 'Silueta'
                  : 'Rayos X'}
              </span>
            </button>

            {displaySectionOpen && (
              <div className="p-2 flex flex-col gap-2 border-t" style={{ borderColor: 'var(--studio-border)' }}>
                {/* 5 Display Modes */}
                <div>
                  <div className="text-[9px] opacity-70 mb-1">Modos de Visualización</div>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: 'anatomical', label: 'Colores Anatómicos' },
                        { id: 'monochrome', label: 'Monocromático' },
                        { id: 'custom', label: 'Personalizado' },
                        { id: 'silhouette', label: 'Silueta' },
                        { id: 'xray', label: 'Rayos X' },
                      ] as { id: DummieDisplayMode; label: string }[]
                    ).map((dm) => {
                      const active = effectiveDisplayMode === dm.id;
                      return (
                        <button
                          key={dm.id}
                          type="button"
                          onClick={() => handleSetDisplayMode(dm.id)}
                          className="py-1 px-1.5 rounded border text-[9px] font-medium truncate cursor-pointer"
                          style={{
                            backgroundColor: active ? 'var(--studio-accent)' : 'var(--studio-bg-card)',
                            borderColor: active ? 'var(--studio-accent)' : 'var(--studio-border)',
                            color: active ? 'var(--studio-accent-text)' : 'var(--studio-text-muted)',
                          }}
                        >
                          {dm.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Part Color Customization (Groups + Active Bone) */}
                <div className="pt-1 border-t flex flex-col gap-1.5" style={{ borderColor: 'var(--studio-border)' }}>
                  <div className="flex items-center justify-between">
                    <span className="text-[9px] opacity-75">Personalización de Partes</span>
                    <button
                      type="button"
                      onClick={() =>
                        onChangePose(
                          {
                            ...pose,
                            display: {
                              ...pose.display,
                              customGroupColors: {},
                              customBoneColors: {},
                            },
                            updatedAt: Date.now(),
                          },
                          true
                        )
                      }
                      className="text-[9px] underline opacity-75 hover:opacity-100 cursor-pointer"
                    >
                      Restaurar colores
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-1">
                    {DUMMIE_COLOR_GROUP_META.map((grp) => {
                      const curColor = pose.display.customGroupColors?.[grp.id] || grp.defaultHex;
                      return (
                        <label
                          key={grp.id}
                          className="flex items-center justify-between gap-1.5 px-1.5 py-0.5 rounded border text-[9px] cursor-pointer"
                          style={panelInputBg}
                        >
                          <span className="truncate">{grp.label}</span>
                          <input
                            type="color"
                            value={curColor}
                            onChange={(e) => handleSetCustomGroupColor(grp.id, e.target.value)}
                            className="w-4 h-4 rounded border-0 bg-transparent p-0 cursor-pointer shrink-0"
                          />
                        </label>
                      );
                    })}
                  </div>

                  {/* Active Piece Override */}
                  <div
                    className="flex items-center justify-between gap-2 px-1.5 py-1 rounded border text-[9px]"
                    style={panelInputBg}
                  >
                    <span className="truncate">
                      Pieza activa: <strong>{selectedBone.label}</strong>
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <input
                        type="color"
                        value={
                          pose.display.customBoneColors?.[selectedBone.id] ||
                          projection.bones[selectedBone.id]?.color.base ||
                          '#38bdf8'
                        }
                        onChange={(e) => handleSetCustomBoneColor(selectedBone.id, e.target.value)}
                        className="w-4 h-4 rounded border-0 bg-transparent p-0 cursor-pointer"
                      />
                      {pose.display.customBoneColors?.[selectedBone.id] && (
                        <button
                          type="button"
                          onClick={() => {
                            const nextBoneColors = { ...(pose.display.customBoneColors || {}) };
                            delete nextBoneColors[selectedBone.id];
                            onChangePose(
                              {
                                ...pose,
                                display: { ...pose.display, customBoneColors: nextBoneColors },
                              },
                              true
                            );
                          }}
                          className="text-rose-400 hover:text-rose-300 cursor-pointer"
                          title="Quitar color individual de esta pieza"
                        >
                          <RotateCcw className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Global Display & Auto-Symmetry + Optional Limbs */}
          <div
            className="p-2 rounded-lg border flex flex-col gap-2"
            style={{
              backgroundColor: 'var(--studio-bg-panel)',
              borderColor: 'var(--studio-border)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() =>
                  onChangePose(
                    { ...pose, display: { ...pose.display, autoSymmetry: !pose.display.autoSymmetry } },
                    false
                  )
                }
                className="px-2 py-1 rounded border text-[10px] flex items-center gap-1 cursor-pointer"
                style={{
                  backgroundColor: pose.display.autoSymmetry
                    ? 'color-mix(in srgb, var(--studio-accent) 18%, var(--studio-bg-card))'
                    : 'var(--studio-bg-card)',
                  borderColor: pose.display.autoSymmetry ? 'var(--studio-accent)' : 'var(--studio-border)',
                  color: pose.display.autoSymmetry ? 'var(--studio-accent)' : 'var(--studio-text-muted)',
                }}
              >
                <Activity className="w-3 h-3" />
                <span>Simetría Auto</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onChangePose(
                    { ...pose, display: { ...pose.display, showBoneLabels: !pose.display.showBoneLabels } },
                    false
                  )
                }
                className="px-2 py-1 rounded border text-[10px] cursor-pointer"
                style={{
                  backgroundColor: pose.display.showBoneLabels
                    ? 'var(--studio-accent)'
                    : 'var(--studio-bg-card)',
                  borderColor: pose.display.showBoneLabels ? 'var(--studio-accent)' : 'var(--studio-border)',
                  color: pose.display.showBoneLabels
                    ? 'var(--studio-accent-text)'
                    : 'var(--studio-text-muted)',
                }}
              >
                Etiquetas
              </button>

              <button
                type="button"
                onClick={() => handleApplyPreset('idle')}
                className="px-2 py-1 rounded border text-[10px] flex items-center gap-1 cursor-pointer"
                style={panelInputBg}
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Pose</span>
              </button>
            </div>

            {/* Optional Limbs: Tail, Wings, Ears, Horns */}
            <div>
              <div className="text-[10px] opacity-75 mb-1">Extremidades Opcionales</div>
              <div className="grid grid-cols-4 gap-1">
                {(
                  [
                    { key: 'tail', label: 'Cola' },
                    { key: 'wings', label: 'Alas' },
                    { key: 'ears', label: 'Orejas' },
                    { key: 'horns', label: 'Cuernos' },
                  ] as const
                ).map((opt) => {
                  const active = pose.optionalFeatures[opt.key];
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() =>
                        onChangePose(
                          {
                            ...pose,
                            optionalFeatures: {
                              ...pose.optionalFeatures,
                              [opt.key]: !active,
                            },
                            updatedAt: Date.now(),
                          },
                          true
                        )
                      }
                      className="py-1 rounded text-[10px] border cursor-pointer"
                      style={{
                        backgroundColor: active
                          ? 'color-mix(in srgb, #8b5cf6 24%, var(--studio-bg-card))'
                          : 'var(--studio-bg-card)',
                        borderColor: active ? '#8b5cf6' : 'var(--studio-border)',
                        color: active ? '#ddd6fe' : 'var(--studio-text-muted)',
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Custom Limbs Adder */}
            <div className="pt-1 border-t flex flex-col gap-1.5" style={{ borderColor: 'var(--studio-border)' }}>
              <div className="text-[10px] opacity-75">Extremidades Personalizadas</div>
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  value={customLimbLabel}
                  onChange={(e) => setCustomLimbLabel(e.target.value)}
                  placeholder="Nombre (ej. Capa, Brazo 3)"
                  className="flex-1 min-w-0 rounded px-1.5 py-0.5 text-[10px] border outline-none"
                  style={panelInputBg}
                />
                <select
                  value={customLimbParent}
                  onChange={(e) => setCustomLimbParent(e.target.value)}
                  className="rounded px-1 py-0.5 text-[10px] border outline-none"
                  style={panelInputBg}
                >
                  <option value="chest">Pecho</option>
                  <option value="pelvis">Pelvis</option>
                  <option value="head">Cabeza</option>
                  <option value="hand_r">Mano D</option>
                  <option value="hand_l">Mano I</option>
                </select>
                <select
                  value={customLimbShape}
                  onChange={(e) => setCustomLimbShape(e.target.value as 'box' | 'cylinder' | 'sphere')}
                  className="rounded px-1 py-0.5 text-[10px] border outline-none"
                  style={panelInputBg}
                >
                  <option value="cylinder">Cil.</option>
                  <option value="box">Caja</option>
                  <option value="sphere">Esf.</option>
                </select>
                <button
                  type="button"
                  onClick={handleAddCustomLimb}
                  className="px-1.5 py-0.5 rounded text-[10px] font-medium flex items-center gap-0.5 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--studio-accent)',
                    color: 'var(--studio-accent-text)',
                  }}
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>

              {pose.customLimbs.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {pose.customLimbs.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9px]"
                      style={{
                        backgroundColor:
                          selectedBoneId === c.id ? 'rgba(139,92,246,0.22)' : 'var(--studio-bg-card)',
                        borderColor: selectedBoneId === c.id ? '#8b5cf6' : 'var(--studio-border)',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedBoneId(c.id)}
                        className="cursor-pointer truncate max-w-[90px]"
                      >
                        {c.label}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveCustomLimb(c.id)}
                        className="text-rose-400 hover:text-rose-300 cursor-pointer"
                      >
                        <Trash2 className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 2: POSE LIBRARY & SAVE / EXPORT / IMPORT / SHARE       */}
      {/* ========================================================= */}
      {activeTab === 'library' && (
        <div className="flex flex-col gap-2">
          {/* Built-in 9 Pose Presets */}
          <div
            className="p-2 rounded-lg border"
            style={{
              backgroundColor: 'var(--studio-bg-panel)',
              borderColor: 'var(--studio-border)',
            }}
          >
            <div className="text-[10px] font-semibold mb-1.5 opacity-85">
              Biblioteca de Poses Predefinidas
            </div>
            <div className="grid grid-cols-3 gap-1">
              {POSE_PRESET_META.map((item) => {
                const active = pose.presetId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleApplyPreset(item.id)}
                    className="px-2 py-1.5 rounded border text-[10px] font-medium flex flex-col items-start transition-colors cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--studio-accent)' : 'var(--studio-bg-card)',
                      borderColor: active ? 'var(--studio-accent)' : 'var(--studio-border)',
                      color: active ? 'var(--studio-accent-text)' : 'var(--studio-text)',
                    }}
                  >
                    <span>{item.label}</span>
                    <span className="text-[8px] opacity-70">{item.category}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Save / Export / Import / Share */}
          <div
            className="p-2 rounded-lg border flex flex-col gap-2"
            style={{
              backgroundColor: 'var(--studio-bg-panel)',
              borderColor: 'var(--studio-border)',
            }}
          >
            <div className="text-[10px] font-semibold opacity-85">
              Guardar · Exportar · Importar · Compartir
            </div>

            <div className="flex items-center gap-1">
              <input
                type="text"
                value={savePoseName}
                onChange={(e) => setSavePoseName(e.target.value)}
                placeholder="Nombre de la pose..."
                className="flex-1 min-w-0 rounded px-2 py-1 text-[10px] border outline-none"
                style={panelInputBg}
              />
              <button
                type="button"
                onClick={handleSaveCurrentPose}
                className="px-2 py-1 rounded text-[10px] font-medium flex items-center gap-1 cursor-pointer shrink-0"
                style={{
                  backgroundColor: 'var(--studio-accent)',
                  color: 'var(--studio-accent-text)',
                }}
              >
                <Save className="w-3 h-3" />
                <span>Guardar</span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1">
              <button
                type="button"
                onClick={handleExportPoseJson}
                className="py-1 px-1.5 rounded border text-[10px] flex items-center justify-center gap-1 cursor-pointer"
                style={panelInputBg}
              >
                <Download className="w-3 h-3" />
                <span>Exportar</span>
              </button>
              <button
                type="button"
                onClick={() => poseJsonInputRef.current?.click()}
                className="py-1 px-1.5 rounded border text-[10px] flex items-center justify-center gap-1 cursor-pointer"
                style={panelInputBg}
              >
                <Upload className="w-3 h-3" />
                <span>Importar</span>
              </button>
              <button
                type="button"
                onClick={() => void handleSharePoseCode()}
                className="py-1 px-1.5 rounded border text-[10px] flex items-center justify-center gap-1 cursor-pointer"
                style={panelInputBg}
              >
                <Share2 className="w-3 h-3" />
                <span>Compartir</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowImportBox((v) => !v)}
              className="text-left text-[9px] opacity-75 hover:opacity-100 underline cursor-pointer"
            >
              {showImportBox ? 'Ocultar importación por código' : 'Pegar código compartido PCS25D...'}
            </button>

            {showImportBox && (
              <div className="flex flex-col gap-1">
                <textarea
                  rows={2}
                  value={importCodeInput}
                  onChange={(e) => setImportCodeInput(e.target.value)}
                  placeholder="Pega aquí código PCS25D:... o JSON de pose"
                  className="w-full rounded p-1.5 text-[9px] font-mono border outline-none"
                  style={panelInputBg}
                />
                <button
                  type="button"
                  onClick={handleImportCodeSubmit}
                  className="py-1 rounded text-[10px] font-medium cursor-pointer"
                  style={{
                    backgroundColor: 'var(--studio-accent)',
                    color: 'var(--studio-accent-text)',
                  }}
                >
                  Cargar Pose desde Código
                </button>
              </div>
            )}

            {/* Saved Poses List */}
            {savedPoses.length > 0 && (
              <div className="flex flex-col gap-1 max-h-36 overflow-y-auto pt-1 border-t" style={{ borderColor: 'var(--studio-border)' }}>
                {savedPoses.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-1 px-2 py-1 rounded border"
                    style={panelInputBg}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onChangePose(cloneDummiePose(entry.pose), true);
                        onStudioNotify?.(`Pose "${entry.name}" cargada.`);
                      }}
                      className="flex-1 text-left truncate text-[10px] hover:underline cursor-pointer"
                    >
                      {entry.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next = savedPoses.filter((s) => s.id !== entry.id);
                        setSavedPoses(next);
                        saveSavedDummiePoses(next);
                      }}
                      className="text-rose-400 hover:text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 3: SISTEMA AVANZADO DE ANÁLISIS DE REFERENCIAS        */}
      {/* ========================================================= */}
      {activeTab === 'reference' && (
        <ReferenceAnalysisPanel
          dummiePose={pose}
          onChangeDummiePose={onChangePose}
          refSession={effectiveRefSession}
          onChangeRefSession={setEffectiveRefSession}
          activeRefIndex={effectiveRefIndex}
          onChangeActiveRefIndex={setEffectiveRefIndex}
          onSendToMotionTransfer={() => setActiveTab('transfer')}
          onSendPoseToInbetween={(slot, p) => {
            if (slot === 'A') setEffectivePoseA(p);
            else setEffectivePoseB(p);
            setActiveTab('inbetweens');
            onStudioNotify?.(`Pose ${slot} cargada en Inbetweens.`);
          }}
          canvasWidth={canvasWidth}
          canvasHeight={canvasHeight}
          onCommitAnalysisLayers={onCommitAnalysisLayers}
          onStudioNotify={onStudioNotify}
        />
      )}

      {/* ========================================================= */}
      {/* TAB 4: TRANSFERENCIA DE MOVIMIENTO (MOV -> DUMMIE -> PJ)  */}
      {/* ========================================================= */}
      {activeTab === 'transfer' && (
        <MotionTransferPanel
          dummiePose={pose}
          onChangeDummiePose={onChangePose}
          refSession={effectiveRefSession}
          onChangeRefSession={setEffectiveRefSession}
          activeRefIndex={effectiveRefIndex}
          onChangeActiveRefIndex={setEffectiveRefIndex}
          layers={layers}
          currentLayerIndex={currentLayerIndex}
          canvasWidth={canvasWidth}
          canvasHeight={canvasHeight}
          onCommitMotionTransferFrames={(items, opts) => {
            if (onCommitMotionTransferFrames) {
              onCommitMotionTransferFrames(items, opts);
              return;
            }
            onTransferPoseToCharacter(
              items.map((i) => i.pose),
              {
                scope: 'reference_sequence',
                preserveSilhouette: true,
                pixelCleanOutlines: opts.pixelCleanOutlines,
                depthAwareOcclusion: opts.depthAwareOcclusion,
                layerNamePrefix: opts.layerNamePrefix,
                sourcePose: opts.sourcePose,
              }
            );
          }}
          onStudioNotify={onStudioNotify}
        />
      )}

      {/* ========================================================= */}
      {/* TAB 5: SISTEMA PROFESIONAL DE INBETWEENS                  */}
      {/* ========================================================= */}
      {activeTab === 'inbetweens' && (
        <InbetweensPanel
          dummiePose={pose}
          onChangeDummiePose={onChangePose}
          poseA={effectivePoseA}
          poseB={effectivePoseB}
          onChangePoseA={setEffectivePoseA}
          onChangePoseB={setEffectivePoseB}
          layers={layers}
          currentLayerIndex={currentLayerIndex}
          canvasWidth={canvasWidth}
          canvasHeight={canvasHeight}
          animationFps={animationFps}
          onCommitInbetweenFrames={(framesData) => {
            if (onCommitInbetweenFrames) {
              onCommitInbetweenFrames(framesData);
            } else {
              onTransferPoseToCharacter(
                framesData.map((f) => f.pose),
                {
                  scope: 'reference_sequence',
                  preserveSilhouette: true,
                  pixelCleanOutlines: true,
                  depthAwareOcclusion: true,
                  layerNamePrefix: 'Inbetween',
                  sourcePose: effectivePoseA,
                }
              );
            }
          }}
          onStudioNotify={onStudioNotify}
        />
      )}
    </div>
  );
};
