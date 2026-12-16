import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  CheckCircle2,
  Cpu,
  Download,
  FlipHorizontal,
  Layers,
  Paintbrush,
  RefreshCw,
  Search,
  Shuffle,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import {
  PixelFxEngineMode,
  PixelFxRecipeOptions,
  PixelFxSyncMode,
  PixelFxSyncStatus,
  PixelFxUnifiedCategory,
} from '../types';
import {
  getPixelFxCatalogEntry,
  getPixelFxThumbnailDataUrl,
  PIXELFX_CATALOG,
  PIXELFX_UNIFIED_CATEGORIES,
  PixelFxCatalogEntry,
} from '../utils/pixelFxEngine';
import {
  getMergedPixelFxCatalog,
  loadCachedPixelFxSyncStatus,
  loadPixelFxSyncMode,
  savePixelFxSyncMode,
  syncPixelFxLibrary,
} from '../utils/pixelFxSyncEngine';
import { StudioSlider } from './StudioSlider';

// Lazy Viewport Thumbnail renderer so 244+ effects stay buttery smooth
const PixelFxCardThumb: React.FC<{ effectId: string; name: string }> = ({ effectId, name }) => {
  const holderRef = useRef<HTMLDivElement>(null);
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const el = holderRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      const url = getPixelFxThumbnailDataUrl(effectId, 56);
      if (active) setSrc(url);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          const url = getPixelFxThumbnailDataUrl(effectId, 56);
          if (active) setSrc(url);
          observer.disconnect();
        }
      },
      { rootMargin: '120px' }
    );
    observer.observe(el);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [effectId]);

  return (
    <div
      ref={holderRef}
      className="w-14 h-14 rounded-lg border border-[#2a3450] bg-[#090d16] flex items-center justify-center shrink-0 overflow-hidden"
    >
      {src ? (
        <img src={src} alt={name} className="w-14 h-14 object-contain pixel-canvas" />
      ) : (
        <Sparkles className="w-4 h-4 text-slate-600" />
      )}
    </div>
  );
};

interface PixelFxLibraryPanelProps {
  selectedConfig: PixelFxRecipeOptions;
  isPixelFxActive: boolean;
  engineUsed: 'pixelfx' | 'fallback';
  fallbackReason?: string;
  onSelectEffect: (entry: PixelFxCatalogEntry, action: 'preview' | 'import') => void;
  onChangeConfig: (next: PixelFxRecipeOptions) => void;
  onBakeToEditable: () => void;
  onSaveAsOwnAsset?: () => void;
  onOpenInMaterials?: () => void;
}

const PAGE_BATCH = 48;

export const PixelFxLibraryPanel: React.FC<PixelFxLibraryPanelProps> = ({
  selectedConfig,
  isPixelFxActive,
  engineUsed,
  fallbackReason,
  onSelectEffect,
  onChangeConfig,
  onBakeToEditable,
  onSaveAsOwnAsset,
  onOpenInMaterials,
}) => {
  const [search, setSearch] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | PixelFxUnifiedCategory>('all');
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_BATCH);
  const [syncMode, setSyncMode] = useState<PixelFxSyncMode>(() => loadPixelFxSyncMode());
  const [syncStatus, setSyncStatus] = useState<PixelFxSyncStatus>(() => loadCachedPixelFxSyncStatus());
  const [catalogRevision, setCatalogRevision] = useState<number>(0);

  const catalog = useMemo(() => {
    void catalogRevision;
    return getMergedPixelFxCatalog();
  }, [catalogRevision]);

  const handleChangeSyncMode = (nextMode: PixelFxSyncMode) => {
    setSyncMode(nextMode);
    savePixelFxSyncMode(nextMode);
    if (nextMode === 'offline') {
      void syncPixelFxLibrary({ modeOverride: 'offline' }).then(setSyncStatus);
    } else if (nextMode === 'auto') {
      setSyncStatus((prev) => ({ ...prev, state: 'checking', message: 'Buscando actualizaciones PixelFX...' }));
      void syncPixelFxLibrary({ force: true, modeOverride: 'auto' }).then((st) => {
        setSyncStatus(st);
        setCatalogRevision((r) => r + 1);
      });
    } else {
      void syncPixelFxLibrary({ modeOverride: 'manual' }).then(setSyncStatus);
    }
  };

  const handleManualCheckUpdates = () => {
    setSyncStatus((prev) => ({ ...prev, state: 'checking', message: 'Comprobando biblioteca PixelFX...' }));
    void syncPixelFxLibrary({ force: true, modeOverride: syncMode === 'offline' ? 'manual' : syncMode }).then(
      (st) => {
        if (syncMode === 'offline') {
          setSyncMode('manual');
          savePixelFxSyncMode('manual');
        }
        setSyncStatus(st);
        setCatalogRevision((r) => r + 1);
      }
    );
  };

  const selectedEntry = useMemo(
    () =>
      catalog.find((e) => e.id === selectedConfig.effectId) ||
      getPixelFxCatalogEntry(selectedConfig.effectId) ||
      catalog[0] ||
      PIXELFX_CATALOG[0],
    [catalog, selectedConfig.effectId]
  );

  const categoryCounts = useMemo(() => {
    const map = new Map<PixelFxUnifiedCategory, number>();
    for (const entry of catalog) {
      map.set(entry.unifiedCategory, (map.get(entry.unifiedCategory) || 0) + 1);
    }
    return map;
  }, [catalog]);

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog.filter((entry) => {
      if (categoryFilter !== 'all' && entry.unifiedCategory !== categoryFilter) return false;
      if (!q) return true;
      const hay = `${entry.name} ${entry.desc} ${entry.upstreamCategory} ${entry.unifiedCategory} ${entry.tags.join(' ')}`.toLowerCase();
      return hay.includes(q);
    });
  }, [catalog, search, categoryFilter]);

  useEffect(() => {
    setVisibleCount(PAGE_BATCH);
  }, [search, categoryFilter]);

  const visibleEntries = useMemo(
    () => filteredCatalog.slice(0, visibleCount),
    [filteredCatalog, visibleCount]
  );

  const activePalette =
    selectedConfig.palette && selectedConfig.palette.length > 0
      ? selectedConfig.palette
      : selectedEntry?.defaultPalette || ['#ffffff', '#38bdf8', '#1d4ed8', '#0f172a'];

  return (
    <div className="flex flex-col gap-3.5">
      {/* Header, Engine Mode & PixelFX Sync Control */}
      <div className="p-3.5 rounded-xl border border-[#242e48] bg-[#141928] flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-cyan-300" />
              <h3 className="text-xs font-bold text-slate-100">
                PixelFX Engine Local · {catalog.length} Efectos 100% Editables
              </h3>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Motor local MIT integrado ·{' '}
              {engineUsed === 'pixelfx'
                ? 'Renderizado activo con PixelFX'
                : `Fallback interno activo${fallbackReason ? `: ${fallbackReason}` : ''}`}
            </p>
          </div>

          {/* Engine Mode Switch (Auto / PixelFX Local / Fallback Interno) */}
          <div className="flex items-center gap-1 bg-[#0d111b] p-1 rounded-lg border border-[#25304c]">
            {(
              [
                ['auto', 'Auto'],
                ['pixelfx', 'PixelFX'],
                ['fallback', 'Fallback Interno'],
              ] as [PixelFxEngineMode, string][]
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => onChangeConfig({ ...selectedConfig, engineMode: m })}
                className={`px-2 py-1 rounded text-[10px] font-mono cursor-pointer transition-colors ${
                  (selectedConfig.engineMode || 'auto') === m
                    ? 'bg-cyan-400 text-slate-950 font-bold'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Auto-Update / Manual / Offline Sync Bar */}
        <div className="pt-2 border-t border-[#1e273f] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[10px]">
            {syncMode === 'offline' ? (
              <WifiOff className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            )}
            <span className="text-slate-300">{syncStatus.message}</span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex items-center gap-0.5 bg-[#0d111b] p-0.5 rounded-md border border-[#25304c]">
              {(
                [
                  ['auto', 'Auto'],
                  ['manual', 'Manual'],
                  ['offline', 'Sin conexión'],
                ] as [PixelFxSyncMode, string][]
              ).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => handleChangeSyncMode(m)}
                  title={
                    m === 'auto'
                      ? 'Actualizar automáticamente al iniciar el programa'
                      : m === 'manual'
                      ? 'Actualizar manualmente bajo demanda'
                      : 'Trabajar sin conexión usando el motor local'
                  }
                  className={`px-2 py-0.5 rounded text-[10px] font-mono cursor-pointer ${
                    syncMode === m
                      ? 'bg-emerald-400/20 text-emerald-200 border border-emerald-400/50 font-bold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleManualCheckUpdates}
              disabled={syncStatus.state === 'checking'}
              className="px-2 py-1 rounded-md border border-[#2d3855] bg-[#182035] hover:border-cyan-400 text-[10px] text-slate-200 flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3 h-3 text-cyan-300 ${syncStatus.state === 'checking' ? 'animate-spin' : ''}`}
              />
              <span>Buscar Actualizaciones</span>
            </button>
          </div>
        </div>
      </div>

      {/* Active Selected PixelFX Live Parameters + Full FX Lab Editability */}
      {selectedEntry && (
        <div
          className={`p-3 rounded-xl border ${
            isPixelFxActive
              ? 'border-cyan-500/45 bg-[#12192b]'
              : 'border-[#25304c] bg-[#141928]'
          } flex flex-col gap-2.5`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-100 truncate">
                  {selectedEntry.name}
                </span>
                <span className="text-[10px] font-mono text-cyan-300 tabular-nums">
                  {selectedEntry.width}×{selectedEntry.height}px · {selectedEntry.frameCount}f · {selectedEntry.fps} FPS
                </span>
                <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  Totalmente Editable
                </span>
              </div>
              {selectedEntry.desc && (
                <p className="text-[11px] text-slate-400 truncate mt-0.5">{selectedEntry.desc}</p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onChangeConfig({
                    ...selectedConfig,
                    seed: Math.floor(Math.random() * 99999),
                  })
                }
                className="px-2.5 py-1 rounded-md bg-[#1a2236] border border-[#2d3855] hover:border-cyan-400 text-[11px] flex items-center gap-1 cursor-pointer"
              >
                <Shuffle className="w-3 h-3 text-cyan-400" />
                <span>Nueva Semilla</span>
              </button>
              <button
                type="button"
                onClick={onBakeToEditable}
                className="px-2.5 py-1 rounded-md bg-amber-400/15 border border-amber-400/45 text-amber-200 hover:bg-amber-400/25 text-[11px] flex items-center gap-1 cursor-pointer"
                title="Hornea todos los frames para pintarlos y transformarlos manualmente píxel a píxel"
              >
                <Paintbrush className="w-3 h-3" />
                <span>Editar Píxeles (Hornear)</span>
              </button>
              {onOpenInMaterials && (
                <button
                  type="button"
                  onClick={onOpenInMaterials}
                  className="px-2.5 py-1 rounded-md bg-purple-500/15 border border-purple-400/45 text-purple-200 hover:bg-purple-500/25 text-[11px] flex items-center gap-1 cursor-pointer"
                  title="Aplicar materiales, superficies y deformadores encima de este efecto PixelFX"
                >
                  <Layers className="w-3 h-3" />
                  <span>Materiales FX</span>
                </button>
              )}
              {onSaveAsOwnAsset && (
                <button
                  type="button"
                  onClick={onSaveAsOwnAsset}
                  className="px-2.5 py-1 rounded-md bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 hover:bg-emerald-500/30 text-[11px] flex items-center gap-1 cursor-pointer font-semibold"
                  title="Guarda el efecto PixelFX editado como Asset Propio en tu Biblioteca Personal"
                >
                  <BookmarkPlus className="w-3 h-3" />
                  <span>Guardar Asset Propio</span>
                </button>
              )}
              {!isPixelFxActive && (
                <button
                  type="button"
                  onClick={() => onSelectEffect(selectedEntry, 'import')}
                  className="px-2.5 py-1 rounded-md bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  <span>Importar a FX Lab</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            <StudioSlider
              variant="compact"
              label="Escala Efecto"
              value={selectedConfig.scalePct ?? 100}
              min={30}
              max={200}
              step={5}
              unit="%"
              onChange={(v) => onChangeConfig({ ...selectedConfig, scalePct: v })}
            />
            <StudioSlider
              variant="compact"
              label="Luminiscencia"
              value={Math.round((selectedConfig.lightStrength ?? 1) * 100)}
              min={0}
              max={200}
              step={5}
              unit="%"
              onChange={(v) => onChangeConfig({ ...selectedConfig, lightStrength: v / 100 })}
            />
            <StudioSlider
              variant="compact"
              label="Velocidad"
              value={Math.round((selectedConfig.speedMultiplier ?? 1) * 100)}
              min={25}
              max={200}
              step={5}
              unit="%"
              onChange={(v) => onChangeConfig({ ...selectedConfig, speedMultiplier: v / 100 })}
            />
            <StudioSlider
              variant="compact"
              label="Ángulo Rotación"
              value={selectedConfig.angleDeg ?? 0}
              min={0}
              max={360}
              step={5}
              unit="°"
              onChange={(v) => onChangeConfig({ ...selectedConfig, angleDeg: v })}
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-mono text-slate-400">Paleta PixelFX:</span>
              {activePalette.slice(0, 8).map((col, idx) => (
                <input
                  key={idx}
                  type="color"
                  value={col}
                  onChange={(e) => {
                    const next = [...activePalette];
                    next[idx] = e.target.value;
                    onChangeConfig({ ...selectedConfig, palette: next });
                  }}
                  title={`Color ${idx + 1}: ${col}`}
                  className="w-5 h-5 rounded border border-[#2c3856] bg-transparent cursor-pointer"
                />
              ))}
            </div>

            <button
              type="button"
              onClick={() => onChangeConfig({ ...selectedConfig, flip: !selectedConfig.flip })}
              className={`px-2 py-1 rounded border text-[10px] flex items-center gap-1 cursor-pointer ${
                selectedConfig.flip
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-100 font-bold'
                  : 'bg-[#171d2f] border-[#2a3552] text-slate-300'
              }`}
            >
              <FlipHorizontal className="w-3 h-3" />
              <span>Voltear Horizontal</span>
            </button>

            <label className="flex items-center gap-1.5 text-[10px] text-slate-300 cursor-pointer ml-auto">
              <input
                type="checkbox"
                checked={selectedConfig.autoExpandCanvas ?? true}
                onChange={(e) =>
                  onChangeConfig({ ...selectedConfig, autoExpandCanvas: e.target.checked })
                }
                className="accent-cyan-400"
              />
              <span>Auto-Expandir Lienzo si el efecto crece</span>
            </label>
          </div>
        </div>
      )}

      {/* Search + 16 Unified Categories Bar */}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar efecto, categoría o etiqueta (ej. fireball, slash, portal)..."
              className="w-full h-8 pl-8 pr-2.5 rounded-lg bg-[#141928] border border-[#283350] text-xs outline-none focus:border-cyan-400"
            />
          </div>
          <span className="text-[11px] font-mono text-slate-400 tabular-nums">
            Mostrando {visibleEntries.length} de {filteredCatalog.length} efectos
          </span>
        </div>

        {/* 16 Unified Categories */}
        <div className="flex items-center gap-1 flex-wrap">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`px-2 py-1 rounded-md text-[10px] font-mono border cursor-pointer tabular-nums ${
              categoryFilter === 'all'
                ? 'bg-cyan-500/20 border-cyan-400 text-cyan-100 font-bold'
                : 'bg-[#141928] border-[#26304a] text-slate-400 hover:text-slate-100'
            }`}
          >
            Todos ({catalog.length})
          </button>
          {PIXELFX_UNIFIED_CATEGORIES.map((cat) => {
            const count = categoryCounts.get(cat.id) || 0;
            const active = categoryFilter === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={`px-2 py-1 rounded-md text-[10px] font-mono border cursor-pointer tabular-nums transition-colors ${
                  active
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-100 font-bold'
                    : 'bg-[#141928] border-[#26304a] text-slate-400 hover:text-slate-100'
                }`}
              >
                {cat.label} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Effects Card Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
        {visibleEntries.map((entry) => {
          const isSelected = selectedConfig.effectId === entry.id;
          const catMeta = PIXELFX_UNIFIED_CATEGORIES.find((c) => c.id === entry.unifiedCategory);
          const tagsPreview = entry.tags.slice(0, 3).join(' · ');

          return (
            <div
              key={entry.id}
              onClick={() => onSelectEffect(entry, 'preview')}
              className={`p-2.5 rounded-xl border transition-colors cursor-pointer flex flex-col gap-2 ${
                isSelected
                  ? 'border-cyan-400 bg-[#152038]'
                  : 'border-[#25304c] bg-[#141928] hover:border-cyan-400/55'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <PixelFxCardThumb effectId={entry.id} name={entry.name} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="font-bold text-xs text-slate-100 truncate">{entry.name}</span>
                  </div>
                  <div className="text-[10px] font-mono text-slate-400 mt-0.5 tabular-nums truncate">
                    {catMeta?.label || entry.unifiedCategory} · {entry.frameCount}f · {entry.width}×{entry.height}
                  </div>
                  {tagsPreview && (
                    <div className="text-[10px] text-slate-500 truncate mt-1">
                      {tagsPreview}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#1e263d]">
                <span className="text-[10px] font-mono text-slate-500 truncate">
                  {entry.upstreamCategory}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectEffect(entry, 'import');
                  }}
                  className="px-2 py-0.5 rounded bg-cyan-400/15 hover:bg-cyan-400 text-cyan-200 hover:text-slate-950 font-semibold text-[10px] cursor-pointer transition-colors"
                >
                  Importar y Editar
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Load More Pagination */}
      {visibleEntries.length < filteredCatalog.length && (
        <div className="flex justify-center pt-1">
          <button
            type="button"
            onClick={() => setVisibleCount((prev) => prev + PAGE_BATCH)}
            className="px-4 py-1.5 rounded-lg border border-[#2d3855] bg-[#171d2f] hover:border-cyan-400 text-xs font-semibold text-slate-200 cursor-pointer tabular-nums"
          >
            Mostrar más efectos ({filteredCatalog.length - visibleEntries.length} restantes)
          </button>
        </div>
      )}
    </div>
  );
};
