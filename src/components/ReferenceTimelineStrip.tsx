import React, { useRef, useState } from 'react';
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
  refreshSessionAnalysis,
} from '../utils/dummieReferenceEngine';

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
  const [groupNameInput, setGroupNameInput] = useState<string>('Combo / Fase');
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
      frames: refreshSessionAnalysis(reindexed),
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
      onNotify?.(`${inserted.length} frame(s) insertado(s) en la timeline de referencia.`);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'No se pudo insertar el frame.');
    }
  };

  const handleDeleteFrame = (idx: number) => {
    if (session.frames.length <= 1) return;
    const removedId = session.frames[idx]?.id;
    const remaining = session.frames.filter((_, i) => i !== idx);
    const nextGroups = groups
      .map((g) => ({ ...g, frameIds: g.frameIds.filter((id) => id !== removedId) }))
      .filter((g) => g.frameIds.length > 0);
    commitFrames(remaining, nextGroups);
    onSelectIndex(Math.min(activeIndex, remaining.length - 1));
  };

  const handleCreateGroup = () => {
    const targets =
      selectedFrameIds.length > 0
        ? selectedFrameIds
        : activeFrame
        ? [activeFrame.id]
        : [];
    if (targets.length === 0) return;
    const newGroup: ReferenceFrameGroup = {
      id: `refgrp-${Date.now()}`,
      name: groupNameInput.trim() || `Grupo ${groups.length + 1}`,
      color: groupColor,
      frameIds: targets,
    };
    const nextFrames = session.frames.map((fr) =>
      targets.includes(fr.id) ? { ...fr, groupId: newGroup.id } : fr
    );
    commitFrames(nextFrames, [...groups, newGroup]);
    setSelectedFrameIds([]);
    onNotify?.(`Grupo "${newGroup.name}" creado con ${targets.length} frame(s).`);
  };

  const handleUngroup = (groupId: string) => {
    const nextFrames = session.frames.map((fr) =>
      fr.groupId === groupId ? { ...fr, groupId: null } : fr
    );
    const nextGroups = groups.filter((g) => g.id !== groupId);
    commitFrames(nextFrames, nextGroups);
  };

  const toggleSelectFrame = (id: string) => {
    setSelectedFrameIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  return (
    <div
      className="p-1.5 border-t flex flex-col gap-1.5 text-[9.5px]"
      style={{
        backgroundColor: 'var(--studio-bg-bar)',
        borderColor: 'var(--studio-border)',
      }}
    >
      <input
        ref={insertInputRef}
        type="file"
        multiple
        accept=".png,.webp,.jpg,.jpeg,image/png,image/webp,image/jpeg"
        className="hidden"
        onChange={(e) => {
          void handleInsertImageFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Playback, Duration & Frame Actions */}
      <div className="flex flex-wrap items-center justify-between gap-1">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onTogglePlay}
            className="px-1.5 py-0.5 rounded border flex items-center gap-1 cursor-pointer"
            style={panelInputBg}
          >
            {playing ? <Pause className="w-2.5 h-2.5" /> : <Play className="w-2.5 h-2.5" />}
            <span>{playing ? 'Pausa' : 'Play'}</span>
          </button>
          <span className="font-mono tabular-nums opacity-75">
            {activeIndex + 1}/{session.frames.length} · {totalMs}ms
          </span>
        </div>

        <div className="flex items-center gap-1">
          {activeFrame && (
            <label className="flex items-center gap-0.5 text-[8.5px]" title="Duración del frame (ms)">
              <span className="opacity-70">ms:</span>
              <input
                type="number"
                min={20}
                max={3000}
                step={10}
                value={activeFrame.delayMs || 100}
                onChange={(e) => {
                  const ms = Math.max(20, Math.min(3000, Number(e.target.value) || 100));
                  const next = session.frames.map((f, i) =>
                    i === activeIndex ? { ...f, delayMs: ms } : f
                  );
                  onChangeSession({ ...session, frames: next });
                }}
                className="w-11 rounded px-1 py-0.5 border font-mono tabular-nums text-[9px]"
                style={panelInputBg}
              />
            </label>
          )}

          <button
            type="button"
            disabled={activeIndex <= 0}
            onClick={() => handleMoveFrame(activeIndex, -1)}
            title="Reordenar a la izquierda"
            className="p-0.5 rounded border disabled:opacity-35 cursor-pointer"
            style={panelInputBg}
          >
            <ArrowLeft className="w-3 h-3" />
          </button>
          <button
            type="button"
            disabled={activeIndex >= session.frames.length - 1}
            onClick={() => handleMoveFrame(activeIndex, 1)}
            title="Reordenar a la derecha"
            className="p-0.5 rounded border disabled:opacity-35 cursor-pointer"
            style={panelInputBg}
          >
            <ArrowRight className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => handleDuplicateFrame(activeIndex)}
            title="Duplicar frame"
            className="p-0.5 rounded border text-sky-300 cursor-pointer"
            style={panelInputBg}
          >
            <Copy className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => insertInputRef.current?.click()}
            title="Insertar frame desde imagen"
            className="p-0.5 rounded border text-emerald-400 cursor-pointer"
            style={panelInputBg}
          >
            <Plus className="w-3 h-3" />
          </button>
          <button
            type="button"
            disabled={session.frames.length <= 1}
            onClick={() => handleDeleteFrame(activeIndex)}
            title="Eliminar frame"
            className="p-0.5 rounded border text-rose-400 disabled:opacity-35 cursor-pointer"
            style={panelInputBg}
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Frames Strip */}
      <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
        {session.frames.map((fr, idx) => {
          const grp = groups.find((g) => g.id === fr.groupId);
          const isChecked = selectedFrameIds.includes(fr.id);
          return (
            <div
              key={fr.id}
              onClick={(e) => {
                if (e.shiftKey || e.ctrlKey || e.metaKey) {
                  toggleSelectFrame(fr.id);
                } else {
                  onSelectIndex(idx);
                }
              }}
              className="shrink-0 rounded border overflow-hidden relative cursor-pointer flex flex-col"
              style={{
                width: 44,
                borderColor: isChecked
                  ? '#facc15'
                  : idx === activeIndex
                  ? 'var(--studio-accent)'
                  : grp?.color || 'var(--studio-border)',
                backgroundColor: '#090d16',
              }}
            >
              <div className="w-full h-9 relative flex items-center justify-center">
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
                <span className="absolute bottom-0 right-0.5 text-[7.5px] font-mono text-white/80">
                  {idx + 1}
                </span>
              </div>
              <div
                className="px-0.5 py-0.5 text-[7.5px] font-mono tabular-nums text-center truncate border-t border-slate-800/80"
                style={{ backgroundColor: grp ? `${grp.color}25` : 'rgba(15,23,42,0.75)' }}
              >
                {fr.delayMs}ms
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
          <span>Agrupar ({selectedFrameIds.length || 1})</span>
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
