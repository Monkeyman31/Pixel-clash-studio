import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  FolderPlus,
  Pause,
  Play,
  Plus,
  Trash2,
  Ungroup,
} from 'lucide-react';
import { MotionReferenceFrame, ReferenceFrameGroup } from '../types';
import {
  ImportedReferenceSession,
  createReferenceFrameFromImageFile,
} from '../utils/referenceAnalysisEngine';

export interface ReferenceTimelineStripProps {
  session: ImportedReferenceSession;
  activeIndex: number;
  onSelectIndex: (idx: number) => void;
  onChangeSession: (next: ImportedReferenceSession) => void;
  playing: boolean;
  onTogglePlay: () => void;
  onNotify?: (msg: string) => void;
}

const GROUP_COLORS = ['#38bdf8', '#4ade80', '#facc15', '#fb923c', '#c084fc', '#f43f5e'];

export const ReferenceTimelineStrip: React.FC<ReferenceTimelineStripProps> = ({
  session,
  activeIndex,
  onSelectIndex,
  onChangeSession,
  playing,
  onTogglePlay,
  onNotify,
}) => {
  const [selectedFrameIds, setSelectedFrameIds] = useState<string[]>([]);
  const [groupNameInput, setGroupNameInput] = useState<string>('Secuencia');
  const [groupColor, setGroupColor] = useState<string>(GROUP_COLORS[0]);
  const insertInputRef = useRef<HTMLInputElement | null>(null);

  const activeFrame = session.frames[activeIndex] || session.frames[0];
  const groups = session.groups || [];
  const totalMs = session.frames.reduce((acc, f) => acc + Math.max(20, f.delayMs || 100), 0);

  const panelInputBg: React.CSSProperties = {
    backgroundColor: 'var(--studio-bg-card)',
    borderColor: 'var(--studio-border)',
    color: 'var(--studio-text)',
  };

  const commitFrames = (nextFrames: MotionReferenceFrame[], nextGroups = groups) => {
    const reindexed = nextFrames.map((f, i) => ({ ...f, index: i }));
    onChangeSession({
      ...session,
      groups: nextGroups,
      frames: reindexed,
    });
  };

  const handleMoveFrame = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= session.frames.length) return;
    const copy = [...session.frames];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    commitFrames(copy);
    onSelectIndex(target);
  };

  const handleDuplicateFrame = (idx: number) => {
    const src = session.frames[idx];
    if (!src) return;
    const clone: MotionReferenceFrame = {
      ...src,
      id: `ref-dup-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: `${src.name || `F${idx + 1}`} (Copia)`,
      landmarks: { ...src.landmarks },
      sketchShapes: src.sketchShapes.map((s) => ({ ...s })),
      manualTags: src.manualTags ? src.manualTags.map((t) => ({ ...t })) : [],
    };
    const copy = [...session.frames];
    copy.splice(idx + 1, 0, clone);
    commitFrames(copy);
    onSelectIndex(idx + 1);
    onNotify?.(`Frame #${idx + 1} duplicado.`);
  };

  const handleInsertImageFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    try {
      const inserted: MotionReferenceFrame[] = [];
      for (let i = 0; i < fileList.length; i++) {
        const fr = await createReferenceFrameFromImageFile(fileList[i], activeIndex + 1 + i);
        inserted.push(fr);
      }
      const copy = [...session.frames];
      copy.splice(activeIndex + 1, 0, ...inserted);
      commitFrames(copy);
      onSelectIndex(activeIndex + 1);
      onNotify?.(`${inserted.length} frame(s) insertado(s) en la secuencia de referencia.`);
    } catch {
      onNotify?.('No se pudieron insertar los frames.');
    }
  };

  const handleDeleteFrame = (idx: number) => {
    if (session.frames.length <= 1) {
      onNotify?.('Debe quedar al menos un frame en la secuencia.');
      return;
    }
    const removed = session.frames[idx];
    const copy = session.frames.filter((_, i) => i !== idx);
    const nextGroups = groups
      .map((g) => ({
        ...g,
        frameIds: g.frameIds.filter((id) => id !== removed?.id),
      }))
      .filter((g) => g.frameIds.length > 0);
    commitFrames(copy, nextGroups);
    onSelectIndex(Math.max(0, Math.min(idx, copy.length - 1)));
  };

  const handleChangeDuration = (idx: number, ms: number) => {
    const clamped = Math.max(20, Math.min(2000, Math.round(ms) || 100));
    const copy = session.frames.map((f, i) => (i === idx ? { ...f, delayMs: clamped } : f));
    commitFrames(copy);
  };

  const toggleSelectFrame = (id: string) => {
    setSelectedFrameIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleCreateGroup = () => {
    const ids = selectedFrameIds.length > 0 ? selectedFrameIds : activeFrame ? [activeFrame.id] : [];
    if (ids.length === 0) return;
    const grp: ReferenceFrameGroup = {
      id: `grp-${Date.now()}`,
      name: groupNameInput.trim() || `Grupo ${groups.length + 1}`,
      color: groupColor,
      frameIds: ids,
    };
    commitFrames(session.frames, [...groups, grp]);
    setSelectedFrameIds([]);
    onNotify?.(`Grupo "${grp.name}" creado con ${ids.length} frame(s).`);
  };

  const handleUngroup = (groupId: string) => {
    commitFrames(
      session.frames,
      groups.filter((g) => g.id !== groupId)
    );
  };

  const selectedIndices = useMemo(() => {
    const out: number[] = [];
    session.frames.forEach((f, idx) => {
      if (selectedFrameIds.includes(f.id)) out.push(idx);
    });
    return out;
  }, [session.frames, selectedFrameIds]);

  return (
    <div
      className="p-2 rounded-lg border flex flex-col gap-1.5 text-[10px]"
      style={{
        backgroundColor: 'var(--studio-bg-panel)',
        borderColor: 'var(--studio-border)',
      }}
    >
      {/* Top Timeline Transport & Order Controls */}
      <div className="flex items-center justify-between gap-1">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onTogglePlay}
            className="px-2 py-0.5 rounded font-semibold flex items-center gap-1 cursor-pointer"
            style={{
              backgroundColor: playing ? '#f43f5e' : 'var(--studio-accent)',
              color: playing ? '#fff' : 'var(--studio-accent-text)',
            }}
          >
            {playing ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            <span>{playing ? 'Pausar' : 'Reproducir'}</span>
          </button>
          <span className="font-mono tabular-nums text-[9px] opacity-80">
            F{activeIndex + 1}/{session.frames.length} · {totalMs}ms
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => handleMoveFrame(activeIndex, -1)}
            disabled={activeIndex <= 0}
            title="Mover frame a la izquierda"
            className="p-1 rounded border disabled:opacity-35 cursor-pointer"
            style={panelInputBg}
          >
            <ArrowLeft className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => handleMoveFrame(activeIndex, 1)}
            disabled={activeIndex >= session.frames.length - 1}
            title="Mover frame a la derecha"
            className="p-1 rounded border disabled:opacity-35 cursor-pointer"
            style={panelInputBg}
          >
            <ArrowRight className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => handleDuplicateFrame(activeIndex)}
            title="Duplicar frame activo"
            className="p-1 rounded border cursor-pointer"
            style={panelInputBg}
          >
            <Copy className="w-3 h-3 text-sky-400" />
          </button>
          <button
            type="button"
            onClick={() => insertInputRef.current?.click()}
            title="Insertar frame(s) desde imagen"
            className="p-1 rounded border cursor-pointer"
            style={panelInputBg}
          >
            <Plus className="w-3 h-3 text-emerald-400" />
          </button>
          <button
            type="button"
            onClick={() => handleDeleteFrame(activeIndex)}
            title="Eliminar frame activo"
            className="p-1 rounded border cursor-pointer"
            style={panelInputBg}
          >
            <Trash2 className="w-3 h-3 text-rose-400" />
          </button>
          <input
            ref={insertInputRef}
            type="file"
            multiple
            accept="image/png,image/webp,image/jpeg,image/jpg,image/gif"
            className="hidden"
            onChange={(e) => {
              handleInsertImageFiles(e.target.files);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      {/* Active Frame Duration */}
      {activeFrame && (
        <div className="flex items-center justify-between gap-2 text-[9px]">
          <span className="truncate opacity-80">
            {activeFrame.name || `Frame ${activeIndex + 1}`} ({activeFrame.width}×{activeFrame.height})
          </span>
          <label className="flex items-center gap-1 shrink-0">
            <span className="opacity-70">Duración (ms):</span>
            <input
              type="number"
              min={20}
              max={2000}
              step={10}
              value={activeFrame.delayMs || 100}
              onChange={(e) => handleChangeDuration(activeIndex, Number(e.target.value))}
              className="w-14 px-1 py-0.5 rounded border text-center font-mono tabular-nums"
              style={panelInputBg}
            />
          </label>
        </div>
      )}

      {/* Horizontal Frames Strip — Clean Reference Previews Only */}
      <div className="flex items-stretch gap-1 overflow-x-auto pb-1">
        {session.frames.map((fr, idx) => {
          const isActive = idx === activeIndex;
          const isChecked = selectedFrameIds.includes(fr.id);
          const grp = groups.find((g) => g.frameIds.includes(fr.id));

          return (
            <div
              key={fr.id}
              onClick={(e) => {
                if (e.shiftKey || e.ctrlKey) {
                  toggleSelectFrame(fr.id);
                } else {
                  onSelectIndex(idx);
                }
              }}
              title={`Frame #${idx + 1} (${fr.delayMs}ms) · Shift+Clic para seleccionar`}
              className="shrink-0 w-[64px] rounded border flex flex-col cursor-pointer relative overflow-hidden"
              style={{
                backgroundColor: isActive
                  ? 'color-mix(in srgb, var(--studio-accent) 18%, var(--studio-bg-card))'
                  : 'var(--studio-bg-card)',
                borderColor: isActive
                  ? 'var(--studio-accent)'
                  : isChecked
                  ? '#facc15'
                  : grp
                  ? grp.color
                  : 'var(--studio-border)',
              }}
            >
              <div className="relative h-12 w-full flex items-center justify-center bg-slate-950/80 overflow-hidden p-0.5">
                <img
                  src={fr.dataUrl}
                  alt={fr.name || `F${idx + 1}`}
                  className="w-full h-full object-contain"
                  style={{ imageRendering: 'pixelated' }}
                />
                <input
                  type="checkbox"
                  checked={isChecked}
                  onChange={() => toggleSelectFrame(fr.id)}
                  onClick={(e) => e.stopPropagation()}
                  title="Seleccionar frame para agrupar"
                  className="absolute top-0.5 left-0.5 w-2.5 h-2.5 cursor-pointer"
                />
              </div>

              <div
                className="px-1 py-0.5 text-[8px] font-mono tabular-nums flex items-center justify-between gap-0.5 border-t border-slate-800/80"
                style={{ backgroundColor: grp ? `${grp.color}25` : 'rgba(15,23,42,0.85)' }}
              >
                <span className="text-slate-200 font-semibold">F{idx + 1}</span>
                <span className="opacity-65">{fr.delayMs}ms</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Frame Grouping Bar */}
      <div className="flex flex-wrap items-center gap-1 text-[8.5px]">
        <input
          type="text"
          value={groupNameInput}
          onChange={(e) => setGroupNameInput(e.target.value)}
          placeholder="Nombre de grupo"
          className="flex-1 min-w-[85px] rounded px-1.5 py-0.5 border text-[9px]"
          style={panelInputBg}
        />
        <select
          value={groupColor}
          onChange={(e) => setGroupColor(e.target.value)}
          className="rounded px-1 py-0.5 border text-[9px]"
          style={panelInputBg}
        >
          {GROUP_COLORS.map((c, i) => (
            <option key={c} value={c}>
              Color {i + 1}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={handleCreateGroup}
          className="px-1.5 py-0.5 rounded border flex items-center gap-1 cursor-pointer font-semibold"
          style={panelInputBg}
        >
          <FolderPlus className="w-3 h-3 text-sky-400" />
          <span>Agrupar ({selectedIndices.length || 1})</span>
        </button>
      </div>

      {groups.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 text-[8.5px]">
          {groups.map((g) => (
            <div
              key={g.id}
              className="flex items-center gap-1 px-1.5 py-0.5 rounded border"
              style={{
                backgroundColor: `${g.color}18`,
                borderColor: g.color,
              }}
            >
              <span className="font-semibold">{g.name}</span>
              <span className="opacity-70 font-mono tabular-nums">({g.frameIds.length}f)</span>
              <button
                type="button"
                onClick={() => handleUngroup(g.id)}
                title="Desagrupar"
                className="opacity-75 hover:opacity-100 cursor-pointer"
              >
                <Ungroup className="w-2.5 h-2.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
