import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Copy,
  Download,
  FileCode2,
  FileImage,
  Film,
  FolderHeart,
  Grid,
  GripVertical,
  Paintbrush,
  Plus,
  Search,
  Sparkles,
  Tag,
  Trash2,
} from 'lucide-react';
import { AssetLibraryItem, EditableFxRecipe, FxLibraryPreset } from '../types';
import {
  buildAssetLibraryItemFromFx,
  exportFxAnimationJson,
  exportFxAssetJson,
  exportFxGif,
  exportFxPng,
  exportFxSpriteSheet,
} from '../utils/pixelFxEngine';
import { getCachedPixelGridCanvas } from '../utils/renderCache';

interface FxExportPanelProps {
  effectName: string;
  frames: (string | null)[][][];
  currentGrid: (string | null)[][];
  fps: number;
  palette: string[];
  recipe: EditableFxRecipe;
  projectName?: string;
  onSaveToPersonalLibrary: (asset: AssetLibraryItem) => void;
  onShowToast?: (msg: string) => void;
}

export const FxExportPanel: React.FC<FxExportPanelProps> = ({
  effectName,
  frames,
  currentGrid,
  fps,
  palette,
  recipe,
  projectName = 'PixelClash Studio',
  onSaveToPersonalLibrary,
  onShowToast,
}) => {
  const [exportScale, setExportScale] = useState<number>(2);
  const [exportFps, setExportFps] = useState<number>(fps || 12);
  const [transparentGif, setTransparentGif] = useState<boolean>(true);
  const [sheetCols, setSheetCols] = useState<number>(0); // 0 = Auto
  const [assetName, setAssetName] = useState<string>(effectName || 'Efecto FX');
  const [assetFolder, setAssetFolder] = useState<string>('FX');
  const [tagsInput, setTagsInput] = useState<string>(
    recipe.pixelFxConfig?.tags?.join(', ') || recipe.pixelFxConfig?.unifiedCategory || 'vfx, pixelart'
  );
  const [isExporting, setIsExporting] = useState<boolean>(false);

  useEffect(() => {
    setAssetName(effectName || 'Efecto FX');
  }, [effectName]);

  useEffect(() => {
    setExportFps(fps || 12);
  }, [fps]);

  const parsedTags = useMemo(
    () =>
      Array.from(
        new Set(
          tagsInput
            .split(',')
            .map((t) => t.trim().toLowerCase())
            .filter(Boolean)
        )
      ),
    [tagsInput]
  );

  const gw = currentGrid[0]?.length || frames[0]?.[0]?.length || 0;
  const gh = currentGrid.length || frames[0]?.length || 0;
  const frameCount = Math.max(1, frames.length);

  const buildAsset = (): AssetLibraryItem =>
    buildAssetLibraryItemFromFx({
      name: assetName.trim() || effectName || 'Efecto FX',
      frames: frames.length > 0 ? frames : [currentGrid],
      fps: exportFps,
      tags: parsedTags,
      folder: assetFolder || 'FX',
      sourceProject: projectName,
      origin: recipe.origin === 'ai' ? 'ai' : 'user',
    });

  const handlePng = async () => {
    try {
      setIsExporting(true);
      await exportFxPng(currentGrid, assetName, exportScale);
      onShowToast?.(`PNG exportado (${gw * exportScale}×${gh * exportScale}px).`);
    } catch (err: any) {
      onShowToast?.(err?.message || 'Error al exportar PNG.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleGif = () => {
    try {
      setIsExporting(true);
      const seq = frames.length > 0 ? frames : [currentGrid];
      exportFxGif(seq, assetName, exportFps, exportScale, transparentGif);
      onShowToast?.(`GIF animado exportado (${seq.length} frames a ${exportFps} FPS).`);
    } catch (err: any) {
      onShowToast?.(err?.message || 'Error al exportar GIF.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleSheet = async () => {
    try {
      setIsExporting(true);
      const seq = frames.length > 0 ? frames : [currentGrid];
      await exportFxSpriteSheet(seq, assetName, exportScale, sheetCols > 0 ? sheetCols : undefined);
      onShowToast?.(`Sprite Sheet PNG exportado (${seq.length} celdas).`);
    } catch (err: any) {
      onShowToast?.(err?.message || 'Error al exportar Sprite Sheet.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleAnimJson = () => {
    const seq = frames.length > 0 ? frames : [currentGrid];
    exportFxAnimationJson({
      name: assetName,
      frames: seq,
      fps: exportFps,
      tags: parsedTags,
      recipe,
    });
    onShowToast?.('JSON de Animación exportado (.anim.json).');
  };

  const handleAssetFxJson = () => {
    const asset = buildAsset();
    exportFxAssetJson(asset);
    onShowToast?.(`Asset FX "${asset.name}" exportado (.fxasset.json).`);
  };

  const handleSavePersonal = () => {
    const asset = buildAsset();
    onSaveToPersonalLibrary(asset);
    onShowToast?.(`"${asset.name}" guardado en Biblioteca Personal y Biblioteca de Assets del proyecto.`);
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Header Summary */}
      <div className="p-3.5 rounded-xl border border-[#242e48] bg-[#141928] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-xs font-bold text-slate-100">
            Exportación Multi-Formato y Empaquetado de Asset FX
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
            {gw}×{gh}px · {frameCount} {frameCount === 1 ? 'frame' : 'frames'} · {exportFps} FPS · {palette.length} colores activos
          </p>
        </div>

        <button
          type="button"
          onClick={handleSavePersonal}
          className="px-3.5 py-2 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-[11px] flex items-center gap-1.5 cursor-pointer shadow-sm"
        >
          <BookmarkPlus className="w-3.5 h-3.5" />
          <span>Guardar en Biblioteca Personal</span>
        </button>
      </div>

      {/* Export Configuration */}
      <div className="p-3.5 rounded-xl border border-[#242e48] bg-[#141928] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-[10px] font-mono uppercase text-slate-400">Nombre de Exportación</span>
          <input
            type="text"
            value={assetName}
            onChange={(e) => setAssetName(e.target.value)}
            className="h-8 px-2.5 rounded-lg bg-[#0d111b] border border-[#2a3552] text-xs text-slate-100 outline-none focus:border-cyan-400"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[10px] font-mono uppercase text-slate-400">Escala Pixel Perfect</span>
          <div className="grid grid-cols-4 gap-1 h-8">
            {[1, 2, 4, 8].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setExportScale(s)}
                className={`rounded-md border text-[11px] font-mono cursor-pointer tabular-nums ${
                  exportScale === s
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-100 font-bold'
                    : 'bg-[#0d111b] border-[#2a3552] text-slate-400 hover:text-slate-100'
                }`}
              >
                {s}x
              </button>
            ))}
          </div>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[10px] font-mono uppercase text-slate-400">FPS Animación</span>
          <input
            type="number"
            min={1}
            max={60}
            value={exportFps}
            onChange={(e) => setExportFps(Math.max(1, Math.min(60, Number(e.target.value) || 12)))}
            className="h-8 px-2.5 rounded-lg bg-[#0d111b] border border-[#2a3552] text-xs font-mono text-slate-100 tabular-nums outline-none focus:border-cyan-400"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[10px] font-mono uppercase text-slate-400">Columnas Sprite Sheet</span>
          <select
            value={sheetCols}
            onChange={(e) => setSheetCols(Number(e.target.value) || 0)}
            className="h-8 px-2 rounded-lg bg-[#0d111b] border border-[#2a3552] text-xs text-slate-100"
          >
            <option value={0}>Automático ({Math.min(frameCount, Math.ceil(Math.sqrt(frameCount)))} cols)</option>
            <option value={frameCount}>Fila horizontal única ({frameCount} cols)</option>
            {[2, 4, 6, 8, 12].map((c) => (
              <option key={c} value={c}>
                {c} columnas
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[10px] font-mono uppercase text-slate-400">Carpeta Personal</span>
          <select
            value={assetFolder}
            onChange={(e) => setAssetFolder(e.target.value)}
            className="h-8 px-2 rounded-lg bg-[#0d111b] border border-[#2a3552] text-xs text-slate-100"
          >
            <option value="FX">FX</option>
            <option value="Combate">Combate / Fighting</option>
            <option value="Auras">Auras & Energía</option>
            <option value="Partículas">Partículas</option>
            <option value="Materiales">Materiales FX</option>
            <option value="Personal">Personal</option>
          </select>
        </label>

        <label className="flex flex-col gap-1 sm:col-span-2">
          <span className="text-[10px] font-mono uppercase text-slate-400">Etiquetas (separadas por coma)</span>
          <input
            type="text"
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
            placeholder="explosion, fuego, impacto..."
            className="h-8 px-2.5 rounded-lg bg-[#0d111b] border border-[#2a3552] text-xs text-slate-100 outline-none focus:border-cyan-400"
          />
        </label>

        <label className="flex items-center gap-2 h-8 self-end px-2.5 rounded-lg border border-[#2a3552] bg-[#0d111b] cursor-pointer text-[11px] text-slate-200">
          <input
            type="checkbox"
            checked={transparentGif}
            onChange={(e) => setTransparentGif(e.target.checked)}
            className="accent-cyan-400"
          />
          <span>GIF con fondo transparente</span>
        </label>
      </div>

      {/* Format Action Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
        <button
          type="button"
          disabled={isExporting}
          onClick={handlePng}
          className="p-3 rounded-xl border border-[#25304c] bg-[#141928] hover:border-cyan-400/65 text-left transition-colors cursor-pointer flex items-start gap-2.5"
        >
          <div className="w-8 h-8 rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 flex items-center justify-center shrink-0">
            <FileImage className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-slate-100">Exportar PNG (Frame Actual)</div>
            <div className="text-[10px] text-slate-400 mt-0.5 tabular-nums">
              {gw * exportScale}×{gh * exportScale}px · Alpha transparente · Nitidez Pixel Art
            </div>
          </div>
        </button>

        <button
          type="button"
          disabled={isExporting}
          onClick={handleGif}
          className="p-3 rounded-xl border border-[#25304c] bg-[#141928] hover:border-amber-400/65 text-left transition-colors cursor-pointer flex items-start gap-2.5"
        >
          <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 flex items-center justify-center shrink-0">
            <Film className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-slate-100">Exportar GIF Animado</div>
            <div className="text-[10px] text-slate-400 mt-0.5 tabular-nums">
              {frameCount} frames · {exportFps} FPS · {transparentGif ? 'Transparente' : 'Fondo oscuro'}
            </div>
          </div>
        </button>

        <button
          type="button"
          disabled={isExporting}
          onClick={handleSheet}
          className="p-3 rounded-xl border border-[#25304c] bg-[#141928] hover:border-emerald-400/65 text-left transition-colors cursor-pointer flex items-start gap-2.5"
        >
          <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 flex items-center justify-center shrink-0">
            <Grid className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-slate-100">Exportar Sprite Sheet PNG</div>
            <div className="text-[10px] text-slate-400 mt-0.5 tabular-nums">
              Rejilla uniforme de {frameCount} celdas · Listo para Godot, Unity o Phaser
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={handleAnimJson}
          className="p-3 rounded-xl border border-[#25304c] bg-[#141928] hover:border-sky-400/65 text-left transition-colors cursor-pointer flex items-start gap-2.5"
        >
          <div className="w-8 h-8 rounded-lg bg-sky-500/15 border border-sky-500/30 text-sky-300 flex items-center justify-center shrink-0">
            <FileCode2 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-slate-100">JSON de Animación (.anim.json)</div>
            <div className="text-[10px] text-slate-400 mt-0.5">
              Metadatos, bounding box, FPS, duración por frame y paleta
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={handleAssetFxJson}
          className="p-3 rounded-xl border border-[#25304c] bg-[#141928] hover:border-purple-400/65 text-left transition-colors cursor-pointer flex items-start gap-2.5"
        >
          <div className="w-8 h-8 rounded-lg bg-purple-500/15 border border-purple-500/30 text-purple-300 flex items-center justify-center shrink-0">
            <Download className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-slate-100">Asset FX Portable (.fxasset.json)</div>
            <div className="text-[10px] text-slate-400 mt-0.5">
              Paquete completo reutilizable en otros proyectos de PixelClash
            </div>
          </div>
        </button>
      </div>
    </div>
  );
};

// =========================================================
// PERSONAL FX ASSETS LIBRARY PANEL
// =========================================================
const FxAssetThumb: React.FC<{ asset: AssetLibraryItem }> = ({ asset }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const grid =
      (asset.frames && asset.frames.length > 0
        ? asset.frames[Math.min(1, asset.frames.length - 1)]?.pixels
        : null) || asset.pixels;

    const gw = grid?.[0]?.length || asset.width || 16;
    const gh = grid?.length || asset.height || 16;
    canvas.width = 56;
    canvas.height = 56;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, 56, 56);

    if (!grid || grid.length === 0) return;
    const cached = getCachedPixelGridCanvas(grid, gw, gh);
    const scale = Math.min(50 / Math.max(1, gw), 50 / Math.max(1, gh));
    const dw = Math.max(1, Math.round(gw * scale));
    const dh = Math.max(1, Math.round(gh * scale));
    ctx.drawImage(cached, Math.floor((56 - dw) / 2), Math.floor((56 - dh) / 2), dw, dh);
  }, [asset]);

  return (
    <canvas
      ref={canvasRef}
      className="w-14 h-14 rounded-lg border border-[#2a3450] bg-[#090d16] shrink-0 pixel-canvas"
    />
  );
};

interface FxPersonalLibraryPanelProps {
  personalAssets: AssetLibraryItem[];
  localRecipes: FxLibraryPreset[];
  onCreateNewFromCurrent: () => void;
  onEditAssetInFxLab: (asset: AssetLibraryItem) => void;
  onEditRecipeInFxLab: (recipe: EditableFxRecipe) => void;
  onInsertAssetToProject?: (asset: AssetLibraryItem) => void;
  onDuplicateAsset?: (asset: AssetLibraryItem) => void;
  onUpdateAssetTags?: (id: string, tags: string[]) => void;
  onDeleteAsset?: (id: string) => void;
  onDeleteRecipe?: (id: string) => void;
  onShowToast?: (msg: string) => void;
}

export const FxPersonalLibraryPanel: React.FC<FxPersonalLibraryPanelProps> = ({
  personalAssets,
  localRecipes,
  onCreateNewFromCurrent,
  onEditAssetInFxLab,
  onEditRecipeInFxLab,
  onInsertAssetToProject,
  onDuplicateAsset,
  onUpdateAssetTags,
  onDeleteAsset,
  onDeleteRecipe,
  onShowToast,
}) => {
  const [search, setSearch] = useState<string>('');
  const [activeTag, setActiveTag] = useState<string>('all');
  const [editingTagId, setEditingTagId] = useState<string | null>(null);
  const [newTagDraft, setNewTagDraft] = useState<string>('');

  const fxAssets = useMemo(
    () =>
      personalAssets.filter(
        (a) => a.category === 'fx' || a.assetSourceKind === 'fx' || (a.tags || []).includes('fx')
      ),
    [personalAssets]
  );

  const allTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const a of fxAssets) {
      for (const t of a.tags || []) {
        counts.set(t, (counts.get(t) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12);
  }, [fxAssets]);

  const filteredAssets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return fxAssets.filter((a) => {
      if (activeTag !== 'all' && !(a.tags || []).includes(activeTag)) return false;
      if (!q) return true;
      const hay = `${a.name} ${a.folder || ''} ${(a.tags || []).join(' ')} ${a.description || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [fxAssets, search, activeTag]);

  const filteredRecipes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return localRecipes.filter((r) => {
      if (r.origin !== 'manual' && r.origin !== 'modified' && r.origin !== 'ai') return false;
      if (!q) return true;
      return `${r.name} ${r.category} ${(r.tags || []).join(' ')}`.toLowerCase().includes(q);
    });
  }, [localRecipes, search]);

  return (
    <div className="flex flex-col gap-4">
      {/* Header */}
      <div className="p-3.5 rounded-xl border border-[#242e48] bg-[#141928] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
            <FolderHeart className="w-4 h-4 text-cyan-300" />
            <span>Biblioteca Personal de Assets FX</span>
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Efectos propios reutilizables en todos tus proyectos, Fighting Studio y Stage Builder. Arrastra cualquier tarjeta al lienzo.
          </p>
        </div>

        <button
          type="button"
          onClick={onCreateNewFromCurrent}
          className="px-3 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-[11px] flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Guardar FX Actual como Asset</span>
        </button>
      </div>

      {/* Search + Tag Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar asset o etiqueta..."
            className="w-full h-8 pl-8 pr-2.5 rounded-lg bg-[#141928] border border-[#283350] text-xs outline-none focus:border-cyan-400"
          />
        </div>

        <div className="flex items-center gap-1 flex-wrap">
          <button
            type="button"
            onClick={() => setActiveTag('all')}
            className={`px-2 py-1 rounded-md text-[10px] font-mono border cursor-pointer tabular-nums ${
              activeTag === 'all'
                ? 'bg-cyan-500/20 border-cyan-400 text-cyan-100 font-bold'
                : 'bg-[#141928] border-[#26304a] text-slate-400 hover:text-slate-100'
            }`}
          >
            Todos ({fxAssets.length})
          </button>
          {allTags.map(([t, count]) => (
            <button
              key={t}
              type="button"
              onClick={() => setActiveTag(activeTag === t ? 'all' : t)}
              className={`px-2 py-1 rounded-md text-[10px] font-mono border cursor-pointer tabular-nums ${
                activeTag === t
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-100 font-bold'
                  : 'bg-[#141928] border-[#26304a] text-slate-400 hover:text-slate-100'
              }`}
            >
              #{t} ({count})
            </button>
          ))}
        </div>
      </div>

      {/* Saved FX Assets Grid */}
      {filteredAssets.length === 0 ? (
        <div className="p-6 rounded-xl border border-dashed border-[#2a3552] bg-[#121624] text-center flex flex-col items-center gap-2">
          <Sparkles className="w-5 h-5 text-slate-500" />
          <div className="text-xs font-semibold text-slate-300">
            No hay assets FX guardados en tu Biblioteca Personal todavía
          </div>
          <p className="text-[11px] text-slate-400 max-w-md">
            Usa el botón superior o la pestaña Exportación para guardar el efecto actual como Asset FX multi-frame reutilizable en todo PixelClash Studio.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {filteredAssets.map((asset) => {
            const frameTotal = asset.frames?.length || 1;
            const tagsLine = (asset.tags || []).slice(0, 4).join(' · ');
            return (
              <div
                key={asset.id}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData('application/x-pixelclash-asset', JSON.stringify(asset));
                  e.dataTransfer.effectAllowed = 'copy';
                }}
                className="p-3 rounded-xl border border-[#25304c] bg-[#141928] hover:border-cyan-400/60 transition-colors flex flex-col gap-2.5"
                title="Arrastra al lienzo principal para insertar este Asset FX"
              >
                <div className="flex items-start gap-2.5">
                  <FxAssetThumb asset={asset} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-xs text-slate-100 truncate">{asset.name}</span>
                      <span className="text-[10px] font-mono text-slate-500 flex items-center gap-1 shrink-0">
                        <GripVertical className="w-3 h-3" /> Arrastrar
                      </span>
                    </div>
                    <div className="text-[10px] font-mono text-slate-400 mt-0.5 tabular-nums">
                      {asset.folder || 'FX'} · {frameTotal} {frameTotal === 1 ? 'frame' : 'frames'} · {asset.width}×{asset.height}px
                    </div>
                    {tagsLine && (
                      <div className="text-[10px] text-cyan-300/80 truncate mt-1">
                        {tagsLine}
                      </div>
                    )}
                  </div>
                </div>

                {/* Inline Tag Adder */}
                {editingTagId === asset.id && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const clean = newTagDraft.trim().toLowerCase();
                      if (clean && onUpdateAssetTags) {
                        onUpdateAssetTags(asset.id, Array.from(new Set([...(asset.tags || []), clean])));
                      }
                      setNewTagDraft('');
                      setEditingTagId(null);
                    }}
                    className="flex items-center gap-1.5"
                  >
                    <input
                      type="text"
                      value={newTagDraft}
                      onChange={(e) => setNewTagDraft(e.target.value)}
                      placeholder="Nueva etiqueta..."
                      autoFocus
                      className="flex-1 h-7 px-2 rounded bg-[#0d111b] border border-[#2c3856] text-[11px] outline-none focus:border-cyan-400"
                    />
                    <button
                      type="submit"
                      className="px-2.5 h-7 rounded bg-cyan-400 text-slate-950 font-bold text-[10px] cursor-pointer"
                    >
                      Añadir
                    </button>
                  </form>
                )}

                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#1e263d]">
                  {onInsertAssetToProject && (
                    <button
                      type="button"
                      onClick={() => onInsertAssetToProject(asset)}
                      className="px-2.5 py-1 rounded-md bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-[10px] cursor-pointer"
                    >
                      Insertar en Proyecto
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onEditAssetInFxLab(asset)}
                    className="px-2 py-1 rounded-md bg-[#1c2338] hover:bg-[#252e48] border border-[#2d3855] text-slate-200 text-[10px] flex items-center gap-1 cursor-pointer"
                  >
                    <Paintbrush className="w-3 h-3 text-cyan-300" />
                    <span>Editar</span>
                  </button>
                  {onDuplicateAsset && (
                    <button
                      type="button"
                      onClick={() => onDuplicateAsset(asset)}
                      title="Duplicar asset"
                      className="p-1.5 rounded-md bg-[#1c2338] hover:bg-[#252e48] text-slate-300 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                  )}
                  {onUpdateAssetTags && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTagId(editingTagId === asset.id ? null : asset.id);
                        setNewTagDraft('');
                      }}
                      title="Añadir etiqueta"
                      className="p-1.5 rounded-md bg-[#1c2338] hover:bg-[#252e48] text-slate-300 cursor-pointer"
                    >
                      <Tag className="w-3 h-3" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      exportFxAssetJson(asset);
                      onShowToast?.(`Asset FX "${asset.name}" exportado (.fxasset.json).`);
                    }}
                    title="Exportar .fxasset.json"
                    className="p-1.5 rounded-md bg-[#1c2338] hover:bg-[#252e48] text-sky-300 cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                  </button>
                  {onDeleteAsset && (
                    <button
                      type="button"
                      onClick={() => onDeleteAsset(asset.id)}
                      title="Eliminar asset personal"
                      className="p-1.5 rounded-md bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 ml-auto cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Personal Saved Procedural Recipes */}
      {filteredRecipes.length > 0 && (
        <div className="flex flex-col gap-2 pt-2 border-t border-[#202940]">
          <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 font-semibold">
            Recetas Editables Guardadas ({filteredRecipes.length})
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {filteredRecipes.map((rec) => (
              <div
                key={rec.id}
                className="px-3 py-2 rounded-lg border border-[#242e48] bg-[#141928] flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-slate-100 truncate">{rec.name}</div>
                  <div className="text-[10px] font-mono text-slate-400 tabular-nums">
                    {rec.category} · {rec.recipe.labFrameCount || rec.recipe.customFrames?.length || 1} frames
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onEditRecipeInFxLab(rec.recipe)}
                    className="px-2 py-1 rounded bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-cyan-100 text-[10px] font-semibold cursor-pointer"
                  >
                    Cargar
                  </button>
                  {onDeleteRecipe && (
                    <button
                      type="button"
                      onClick={() => onDeleteRecipe(rec.id)}
                      className="p-1 rounded hover:bg-rose-500/20 text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
