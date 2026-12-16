import React, { useEffect, useState } from 'react';
import { BookmarkPlus, Film, Layers, Tag, X } from 'lucide-react';
import {
  AssetCategory,
  AssetLibraryFrame,
  AssetSourceKind,
  PropMultiViewBundle,
  PropVoxelModel,
} from '../types';
import { ASSET_CATEGORIES } from '../utils/assetLibraryPresets';
import { gridToPreviewDataUrl } from '../utils/styleHudEngine';
import { StudioTopLayerPortal } from './StudioTopLayer';

export interface SaveAsAssetDraft {
  suggestedName: string;
  suggestedCategory: AssetCategory;
  suggestedTags?: string[];
  sourceKind: AssetSourceKind;
  width: number;
  height: number;
  pixels: (string | null)[][];
  frames?: AssetLibraryFrame[];
  propViews?: PropMultiViewBundle;
  voxelModelSnapshot?: PropVoxelModel;
  description?: string;
}

interface SaveAsAssetModalProps {
  draft: SaveAsAssetDraft | null;
  folders: string[];
  onClose: () => void;
  onConfirmSave: (result: {
    name: string;
    category: AssetCategory;
    folder: string;
    tags: string[];
    description?: string;
  }) => void;
}

const SUGGESTED_TAGS = [
  'NeoGeo',
  'KOF',
  'Explosión',
  'Escenario',
  'HUD',
  'Partícula',
  'Personaje',
  'Prop',
  'Tileset',
  'Animación',
];

const SOURCE_KIND_LABELS: Record<AssetSourceKind, string> = {
  selection: 'Selección del Lienzo',
  layer: 'Capa Individual',
  group: 'Grupo de Capas',
  canvas: 'Lienzo Compuesto',
  fx: 'Efecto Visual / FX',
  frame: 'Fotograma de Timeline',
  animation: 'Animación Completa',
  tileset: 'Tileset / Tile',
  hud: 'HUD Modular',
  prop: 'Prop 2.5D',
  upload: 'Archivo Importado',
  preset: 'Preset',
};

export const SaveAsAssetModal: React.FC<SaveAsAssetModalProps> = ({
  draft,
  folders,
  onClose,
  onConfirmSave,
}) => {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<AssetCategory>('personalizados');
  const [folder, setFolder] = useState('General');
  const [tagsInput, setTagsInput] = useState('');
  const [description, setDescription] = useState('');
  const [previewIdx, setPreviewIdx] = useState(0);

  useEffect(() => {
    if (!draft) return;
    setName(draft.suggestedName);
    setCategory(draft.suggestedCategory);
    setFolder(folders[0] || 'General');
    setTagsInput(
      (draft.suggestedTags || [])
        .map((t) => (t.startsWith('#') ? t : `#${t}`))
        .join(', ')
    );
    setDescription(draft.description || '');
    setPreviewIdx(0);
  }, [draft, folders]);

  useEffect(() => {
    if (!draft?.frames || draft.frames.length <= 1) return;
    const delay = Math.max(70, draft.frames[previewIdx]?.durationMs || 110);
    const id = window.setTimeout(() => {
      setPreviewIdx((i) => (i + 1) % draft.frames!.length);
    }, delay);
    return () => window.clearTimeout(id);
  }, [draft, previewIdx]);

  if (!draft) return null;

  const activeGrid =
    draft.frames && draft.frames.length > 0
      ? draft.frames[previewIdx]?.pixels || draft.pixels
      : draft.pixels;
  const previewUrl = gridToPreviewDataUrl(activeGrid, 140);

  const toggleSuggestedTag = (tag: string) => {
    const clean = tag.replace(/^#+/, '').trim();
    const list = tagsInput
      .split(/[,\s]+/)
      .map((t) => t.replace(/^#+/, '').trim())
      .filter(Boolean);
    const exists = list.some((t) => t.toLowerCase() === clean.toLowerCase());
    const next = exists
      ? list.filter((t) => t.toLowerCase() !== clean.toLowerCase())
      : [...list, clean];
    setTagsInput(next.map((t) => `#${t}`).join(', '));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedTags = Array.from(
      new Set(
        tagsInput
          .split(/[,\s]+/)
          .map((t) => t.replace(/^#+/, '').trim())
          .filter(Boolean)
      )
    );
    onConfirmSave({
      name: name.trim() || draft.suggestedName || 'Nuevo Asset',
      category,
      folder: folder || 'General',
      tags: parsedTags,
      description: description.trim() || undefined,
    });
  };

  return (
    <StudioTopLayerPortal isOpen={Boolean(draft)} tier="modal" ariaRole="dialog">
      <div
        className="w-full max-w-md rounded-xl border p-4 shadow-2xl"
        style={{
          backgroundColor: 'var(--studio-bg-panel)',
          borderColor: 'var(--studio-border-strong)',
          color: 'var(--studio-text)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          {/* Header */}
          <div
            className="flex items-center justify-between pb-2 border-b"
            style={{ borderColor: 'var(--studio-border)' }}
          >
            <div className="flex items-center gap-2">
              <BookmarkPlus className="w-4 h-4 text-emerald-400" />
              <div className="flex flex-col">
                <span className="text-xs font-bold">Guardar como Asset</span>
                <span className="text-[10px] opacity-70">
                  Origen: {SOURCE_KIND_LABELS[draft.sourceKind]}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Live Preview + Specs */}
          <div
            className="flex flex-col gap-2 p-2.5 rounded-lg border"
            style={{ backgroundColor: 'var(--studio-bg-card)', borderColor: 'var(--studio-border)' }}
          >
            <div className="flex items-center gap-3">
              <div
                className="w-16 h-16 rounded border flex items-center justify-center shrink-0 overflow-hidden"
                style={{
                  borderColor: 'var(--studio-border-strong)',
                  backgroundImage:
                    'linear-gradient(45deg, #1b2030 25%, transparent 25%), linear-gradient(-45deg, #1b2030 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #1b2030 75%), linear-gradient(-45deg, transparent 75%, #1b2030 75%)',
                  backgroundSize: '10px 10px',
                  backgroundColor: '#111520',
                }}
              >
                <img
                  src={previewUrl}
                  alt={name || draft.suggestedName}
                  className="max-w-full max-h-full object-contain"
                  style={{ imageRendering: 'pixelated' }}
                />
              </div>

              <div className="flex-1 min-w-0 flex flex-col gap-1 text-[10px]">
                <div className="font-mono tabular-nums font-semibold">
                  {draft.width}×{draft.height}px
                </div>
                {draft.propViews ? (
                  <div className="flex items-center gap-1 text-amber-300 font-semibold">
                    <Layers className="w-3 h-3" />
                    <span>Prop 2.5D · Frontal, Lateral y 3/4</span>
                  </div>
                ) : draft.frames && draft.frames.length > 1 ? (
                  <div className="flex items-center gap-1 text-cyan-300 font-semibold">
                    <Film className="w-3 h-3" />
                    <span>{draft.frames.length} fotogramas incluidos</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-1 opacity-75">
                    <Layers className="w-3 h-3" />
                    <span>Sprite / Recurso estático</span>
                  </div>
                )}
                <div className="text-[9px] opacity-65">
                  Se guardará en la Biblioteca y podrás arrastrarlo al lienzo.
                </div>
              </div>
            </div>

            {draft.propViews && (
              <div
                className="grid grid-cols-3 gap-1.5 pt-2 border-t"
                style={{ borderColor: 'var(--studio-border)' }}
              >
                {(
                  [
                    { label: 'Frontal', grid: draft.propViews.front },
                    { label: 'Lateral', grid: draft.propViews.side },
                    { label: 'Vista 3/4', grid: draft.propViews.threeQuarter },
                  ] as const
                ).map((vw) => (
                  <div
                    key={vw.label}
                    className="flex flex-col items-center gap-1 p-1.5 rounded border"
                    style={{
                      backgroundColor: '#0c111d',
                      borderColor: 'var(--studio-border)',
                    }}
                  >
                    <img
                      src={gridToPreviewDataUrl(vw.grid, 64)}
                      alt={vw.label}
                      className="w-10 h-10 object-contain"
                      style={{ imageRendering: 'pixelated' }}
                    />
                    <span className="text-[9px] font-semibold opacity-80">{vw.label}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Name */}
          <label className="flex flex-col gap-1 text-[10px]">
            <span className="font-semibold opacity-80">Nombre del Asset</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              autoFocus
              className="rounded-lg border px-2.5 py-1.5 text-xs focus:outline-none"
              style={{
                backgroundColor: 'var(--studio-bg-elevated)',
                borderColor: 'var(--studio-border-strong)',
                color: 'var(--studio-text)',
              }}
            />
          </label>

          {/* Category (15 Categories) & Folder */}
          <div className="grid grid-cols-2 gap-2 text-[10px]">
            <label className="flex flex-col gap-1">
              <span className="font-semibold opacity-80">Categoría</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as AssetCategory)}
                className="rounded-lg border px-2 py-1.5 text-[11px]"
                style={{
                  backgroundColor: 'var(--studio-bg-elevated)',
                  borderColor: 'var(--studio-border-strong)',
                  color: 'var(--studio-text)',
                }}
              >
                {ASSET_CATEGORIES.filter((c) => !c.isAudio).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-semibold opacity-80">Carpeta</span>
              <select
                value={folder}
                onChange={(e) => setFolder(e.target.value)}
                className="rounded-lg border px-2 py-1.5 text-[11px]"
                style={{
                  backgroundColor: 'var(--studio-bg-elevated)',
                  borderColor: 'var(--studio-border-strong)',
                  color: 'var(--studio-text)',
                }}
              >
                {(folders.length > 0 ? folders : ['General']).map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Tags */}
          <div className="flex flex-col gap-1.5 text-[10px]">
            <label className="flex flex-col gap-1">
              <span className="font-semibold opacity-80 flex items-center gap-1">
                <Tag className="w-3 h-3" />
                <span>Etiquetas</span>
              </span>
              <input
                type="text"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="#NeoGeo, #KOF, #Explosión..."
                className="rounded-lg border px-2.5 py-1.5 text-[11px] font-mono focus:outline-none"
                style={{
                  backgroundColor: 'var(--studio-bg-elevated)',
                  borderColor: 'var(--studio-border-strong)',
                  color: 'var(--studio-text)',
                }}
              />
            </label>

            <div className="flex flex-wrap gap-1">
              {SUGGESTED_TAGS.map((t) => {
                const active = tagsInput
                  .toLowerCase()
                  .includes(t.toLowerCase());
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => toggleSuggestedTag(t)}
                    className="px-1.5 py-0.5 rounded border text-[9px] font-mono cursor-pointer"
                    style={{
                      backgroundColor: active
                        ? 'color-mix(in srgb, var(--studio-accent) 22%, var(--studio-bg-elevated))'
                        : 'var(--studio-bg-card)',
                      borderColor: active ? 'var(--studio-accent)' : 'var(--studio-border)',
                      color: active ? 'var(--studio-text)' : 'var(--studio-text-muted)',
                    }}
                  >
                    #{t}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Submit */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--studio-border)' }}>
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg border text-xs font-medium hover:bg-white/5 cursor-pointer"
              style={{ borderColor: 'var(--studio-border)', color: 'var(--studio-text-muted)' }}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer hover:brightness-110"
              style={{
                backgroundColor: 'var(--studio-accent)',
                color: 'var(--studio-accent-text)',
              }}
            >
              Guardar en Biblioteca
            </button>
          </div>
        </form>
      </div>
    </StudioTopLayerPortal>
  );
};
