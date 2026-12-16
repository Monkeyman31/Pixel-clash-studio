import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Cpu,
  Download,
  Droplets,
  Flame,
  FolderHeart,
  ImagePlus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  Upload,
  Wand2,
  Zap,
} from 'lucide-react';
import {
  AssetLibraryItem,
  FxLibraryPreset,
  FxOriginTag,
  FxStudioWorkspaceTab,
} from '../types';
import { PixelFxCatalogEntry } from '../utils/pixelFxEngine';
import { FX_ORIGIN_LABELS, FxRecentEntry } from '../utils/fxLabSuiteEngine';

export type QuickFxStarterId =
  | 'aura'
  | 'energia'
  | 'electricidad'
  | 'fuego'
  | 'hielo'
  | 'plasma'
  | 'explosion'
  | 'impacto'
  | 'proyectil'
  | 'humo'
  | 'agua';

export const QUICK_FX_STARTERS: {
  id: QuickFxStarterId;
  label: string;
  desc: string;
  accent: string;
}[] = [
  { id: 'aura', label: 'Aura', desc: 'Envolvente energética por capas', accent: '#fbbf24' },
  { id: 'energia', label: 'Energía', desc: 'Núcleo radiante y ondas', accent: '#22d3ee' },
  { id: 'electricidad', label: 'Electricidad', desc: 'Arcos y chispas de voltaje', accent: '#38bdf8' },
  { id: 'fuego', label: 'Fuego', desc: 'Llamarada arcade pixel art', accent: '#f97316' },
  { id: 'hielo', label: 'Hielo', desc: 'Cristales y estallido ártico', accent: '#7dd3fc' },
  { id: 'plasma', label: 'Plasma', desc: 'Flujo ionizado magenta y cian', accent: '#e879f9' },
  { id: 'explosion', label: 'Explosión', desc: 'Impacto expansivo PixelFX', accent: '#ef4444' },
  { id: 'impacto', label: 'Impacto', desc: 'Golpe seco y anillos de choque', accent: '#f43f5e' },
  { id: 'proyectil', label: 'Proyectil', desc: 'Disparo veloz con estela', accent: '#a855f7' },
  { id: 'humo', label: 'Humo', desc: 'Columna densa y dispersión', accent: '#94a3b8' },
  { id: 'agua', label: 'Agua', desc: 'Fluido continuo y espuma 2D', accent: '#0ea5e9' },
];

interface FxDiscoverPanelProps {
  pixelFxCatalog: PixelFxCatalogEntry[];
  libraryPresets: FxLibraryPreset[];
  personalAssets: AssetLibraryItem[];
  favorites: string[];
  recents: FxRecentEntry[];
  onQuickStart: (id: QuickFxStarterId) => void;
  onOpenPixelFx: (entry: PixelFxCatalogEntry) => void;
  onOpenPreset: (preset: FxLibraryPreset) => void;
  onOpenRecent: (recent: FxRecentEntry) => void;
  onOpenAsset: (asset: AssetLibraryItem) => void;
  onToggleFavorite: (id: string) => void;
  onGoToSection: (tab: FxStudioWorkspaceTab) => void;
}

export const FxDiscoverPanel: React.FC<FxDiscoverPanelProps> = ({
  pixelFxCatalog,
  libraryPresets,
  personalAssets,
  favorites,
  recents,
  onQuickStart,
  onOpenPixelFx,
  onOpenPreset,
  onOpenRecent,
  onOpenAsset,
  onToggleFavorite,
  onGoToSection,
}) => {
  const recommendedItems = useMemo(() => {
    const preferredIds = [
      'explosions/big-explosion',
      'fire/flame-burst',
      'electricity/lightning-arc',
      'ice/frost-blast',
      'plasma/plasma-orb',
      'impact/hit-spark',
    ];
    const picked: PixelFxCatalogEntry[] = [];
    for (const id of preferredIds) {
      const hit = pixelFxCatalog.find((e) => e.id === id);
      if (hit) picked.push(hit);
    }
    if (picked.length < 6) {
      for (const e of pixelFxCatalog) {
        if (!picked.some((p) => p.id === e.id)) picked.push(e);
        if (picked.length >= 6) break;
      }
    }
    return picked;
  }, [pixelFxCatalog]);

  const popularPresets = useMemo(
    () => libraryPresets.slice(0, 6),
    [libraryPresets]
  );

  const newPixelFxItems = useMemo(
    () => pixelFxCatalog.slice(-6).reverse(),
    [pixelFxCatalog]
  );

  const latestUserItems = useMemo(() => {
    const userPresets = libraryPresets.filter((p) => {
      const orig = p.origin || p.recipe.origin;
      return orig === 'manual' || orig === 'modified' || orig === 'imported' || orig === 'ai';
    });
    return {
      assets: personalAssets.slice(0, 4),
      recipes: userPresets.slice(0, 4),
    };
  }, [libraryPresets, personalAssets]);

  return (
    <div className="flex flex-col gap-4">
      {/* Header */}
      <div className="p-3.5 rounded-xl border border-cyan-500/30 bg-[#121726] flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-xs font-bold text-slate-100">
            Descubrir · Punto de Inicio Rápido
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Elige una base en 1 clic o abre un efecto reciente para editar su Forma, Paleta, Materiales y Componentes por separado.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onGoToSection('library')}
            className="px-2.5 py-1.5 rounded-lg border border-[#2b3754] bg-[#182035] hover:border-cyan-400 text-slate-200 text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            Explorar Biblioteca
          </button>
          <button
            type="button"
            onClick={() => onGoToSection('shape')}
            className="px-2.5 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0"
          >
            Ir a Forma
          </button>
        </div>
      </div>

      {/* Sugerencias Iniciales (11 1-Click Quick Starts) */}
      <div className="p-3 rounded-xl border border-[#26304a] bg-[#151a2a] flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-100">
            Sugerencias Iniciales (1 Clic)
          </span>
          <span className="text-[10px] text-slate-400">
            Genera y ajusta inmediatamente en el visualizador
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-6 gap-2">
          {QUICK_FX_STARTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onQuickStart(item.id)}
              className="p-2.5 rounded-lg border border-[#26304a] bg-[#101421] hover:border-cyan-400 hover:bg-[#171f34] text-left transition-colors cursor-pointer flex flex-col gap-1"
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="font-bold text-[11px] text-slate-100 truncate">
                  {item.label}
                </span>
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: item.accent }}
                />
              </div>
              <span className="text-[10px] text-slate-400 truncate">
                {item.desc}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Recientes + Últimos del Usuario */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="p-3 rounded-xl border border-[#26304a] bg-[#151a2a] flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-cyan-300" />
              <span>Recientes</span>
            </span>
            <button
              type="button"
              onClick={() => onGoToSection('library')}
              className="text-[10px] text-cyan-300 hover:underline cursor-pointer whitespace-nowrap shrink-0"
            >
              Ver en Biblioteca
            </button>
          </div>
          {recents.length === 0 ? (
            <div className="text-[11px] text-slate-500 py-3">
              Aún no has abierto efectos en esta sesión. Selecciona cualquier sugerencia o preset para verlo aquí.
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              {recents.slice(0, 5).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onOpenRecent(r)}
                  className="px-2.5 py-1.5 rounded-lg border border-[#26304a] bg-[#101421] hover:border-cyan-400 text-left flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-slate-100 truncate">{r.name}</div>
                    <div className="text-[10px] text-slate-400 truncate">
                      {r.source.toUpperCase()} · {r.category}
                    </div>
                  </div>
                  <span className="text-[10px] text-cyan-300 font-semibold whitespace-nowrap shrink-0">
                    Abrir
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="p-3 rounded-xl border border-[#26304a] bg-[#151a2a] flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
              <Bookmark className="w-3.5 h-3.5 text-amber-300" />
              <span>Últimos del Usuario</span>
            </span>
            <button
              type="button"
              onClick={() => onGoToSection('personal')}
              className="text-[10px] text-amber-300 hover:underline cursor-pointer whitespace-nowrap shrink-0"
            >
              Biblioteca Personal
            </button>
          </div>
          {latestUserItems.assets.length === 0 && latestUserItems.recipes.length === 0 ? (
            <div className="text-[11px] text-slate-500 py-3">
              Tus efectos guardados en Biblioteca Personal o editados manualmente aparecerán aquí.
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              {latestUserItems.assets.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => onOpenAsset(a)}
                  className="px-2.5 py-1.5 rounded-lg border border-[#26304a] bg-[#101421] hover:border-amber-400 text-left flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-slate-100 truncate">{a.name}</div>
                    <div className="text-[10px] text-slate-400">
                      Asset Propio · {a.frames?.length || 1}f
                    </div>
                  </div>
                  <span className="text-[10px] text-amber-300 font-semibold whitespace-nowrap shrink-0">
                    Editar
                  </span>
                </button>
              ))}
              {latestUserItems.recipes.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onOpenPreset(p)}
                  className="px-2.5 py-1.5 rounded-lg border border-[#26304a] bg-[#101421] hover:border-cyan-400 text-left flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-slate-100 truncate">{p.name}</div>
                    <div className="text-[10px] text-slate-400">
                      Receta guardada · {String(p.category)}
                    </div>
                  </div>
                  <span className="text-[10px] text-cyan-300 font-semibold whitespace-nowrap shrink-0">
                    Abrir
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recomendados & Nuevos PixelFX */}
      <div className="p-3 rounded-xl border border-[#26304a] bg-[#151a2a] flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
            <Cpu className="w-3.5 h-3.5 text-cyan-300" />
            <span>Recomendados · PixelFX Local</span>
          </span>
          <button
            type="button"
            onClick={() => onGoToSection('pixelfx')}
            className="text-[10px] text-cyan-300 hover:underline cursor-pointer whitespace-nowrap shrink-0"
          >
            Catálogo Completo ({pixelFxCatalog.length})
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {recommendedItems.map((entry) => {
            const favId = `pfx:${entry.id}`;
            const isFav = favorites.includes(favId);
            return (
              <div
                key={entry.id}
                className="p-2.5 rounded-lg border border-[#26304a] bg-[#101421] hover:border-cyan-400/70 flex flex-col gap-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-slate-100 truncate">{entry.name}</div>
                    <div className="text-[10px] text-slate-400 truncate">
                      {entry.unifiedCategory} · {entry.frameCount}f · {entry.fps} fps
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(favId)}
                    title={isFav ? 'Quitar de Favoritos' : 'Guardar en Favoritos'}
                    className={`p-1 rounded cursor-pointer ${
                      isFav ? 'text-amber-400' : 'text-slate-500 hover:text-amber-300'
                    }`}
                  >
                    <Star className="w-3.5 h-3.5" fill={isFav ? 'currentColor' : 'none'} />
                  </button>
                </div>
                <div className="flex items-center gap-1">
                  {entry.defaultPalette.slice(0, 6).map((c, idx) => (
                    <span
                      key={idx}
                      className="h-2 flex-1 rounded-xs border border-white/10"
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => onOpenPixelFx(entry)}
                  className="px-2.5 py-1 rounded bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-[10px] cursor-pointer whitespace-nowrap"
                >
                  Abrir y Editar
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Populares & Nuevos PixelFX */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="p-3 rounded-xl border border-[#26304a] bg-[#151a2a] flex flex-col gap-2">
          <span className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5 text-amber-300" />
            <span>Populares</span>
          </span>
          <div className="flex flex-col gap-1.5">
            {popularPresets.map((p) => {
              const favId = `lib:${p.id}`;
              const isFav = favorites.includes(favId);
              return (
                <div
                  key={p.id}
                  className="px-2.5 py-1.5 rounded-lg border border-[#26304a] bg-[#101421] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-slate-100 truncate">{p.name}</div>
                    <div className="text-[10px] text-slate-400">
                      {p.primaryCategory || p.category} · {p.recipe.labFrameCount || p.recipe.generatorConfig?.frameCount || 1}f
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(favId)}
                      className={`p-1 rounded cursor-pointer ${
                        isFav ? 'text-amber-400' : 'text-slate-500 hover:text-amber-300'
                      }`}
                    >
                      <Star className="w-3 h-3" fill={isFav ? 'currentColor' : 'none'} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenPreset(p)}
                      className="px-2 py-1 rounded bg-[#1b2338] hover:bg-cyan-400 hover:text-slate-950 text-cyan-200 text-[10px] font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Abrir
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="p-3 rounded-xl border border-[#26304a] bg-[#151a2a] flex flex-col gap-2">
          <span className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-emerald-300" />
            <span>Nuevos PixelFX</span>
          </span>
          <div className="flex flex-col gap-1.5">
            {newPixelFxItems.map((entry) => {
              const favId = `pfx:${entry.id}`;
              const isFav = favorites.includes(favId);
              return (
                <div
                  key={entry.id}
                  className="px-2.5 py-1.5 rounded-lg border border-[#26304a] bg-[#101421] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-slate-100 truncate">{entry.name}</div>
                    <div className="text-[10px] text-slate-400">
                      {entry.unifiedCategory} · {entry.frameCount}f
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(favId)}
                      className={`p-1 rounded cursor-pointer ${
                        isFav ? 'text-amber-400' : 'text-slate-500 hover:text-amber-300'
                      }`}
                    >
                      <Star className="w-3 h-3" fill={isFav ? 'currentColor' : 'none'} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenPixelFx(entry)}
                      className="px-2 py-1 rounded bg-[#1b2338] hover:bg-cyan-400 hover:text-slate-950 text-cyan-200 text-[10px] font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Abrir
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

// =========================================================
// STRUCTURED ACCORDION LIBRARY VIEW (5 SEPARATED SECTIONS)
// =========================================================
export type LibrarySubViewMode = 'catalog' | 'pixelfx' | 'free' | 'examples' | 'import' | 'ai';

interface FxStructuredLibraryPanelProps {
  subView: LibrarySubViewMode;
  onChangeSubView: (sub: LibrarySubViewMode) => void;
  pixelFxCatalog: PixelFxCatalogEntry[];
  libraryPresets: FxLibraryPreset[];
  personalAssets: AssetLibraryItem[];
  favorites: string[];
  recents: FxRecentEntry[];
  search: string;
  onChangeSearch: (q: string) => void;
  originFilter: FxOriginTag | 'all';
  onChangeOriginFilter: (f: FxOriginTag | 'all') => void;
  onOpenPixelFx: (entry: PixelFxCatalogEntry) => void;
  onOpenPreset: (preset: FxLibraryPreset) => void;
  onDuplicatePreset: (preset: FxLibraryPreset) => void;
  onExportPreset: (preset: FxLibraryPreset) => void;
  onDeletePreset: (id: string) => void;
  onOpenAsset: (asset: AssetLibraryItem) => void;
  onOpenRecent: (recent: FxRecentEntry) => void;
  onToggleFavorite: (id: string) => void;
  onTriggerImportJson: () => void;
  subViewContent: React.ReactNode;
}

export const FxStructuredLibraryPanel: React.FC<FxStructuredLibraryPanelProps> = ({
  subView,
  onChangeSubView,
  pixelFxCatalog,
  libraryPresets,
  personalAssets,
  favorites,
  recents,
  search,
  onChangeSearch,
  originFilter,
  onChangeOriginFilter,
  onOpenPixelFx,
  onOpenPreset,
  onDuplicatePreset,
  onExportPreset,
  onDeletePreset,
  onOpenAsset,
  onOpenRecent,
  onToggleFavorite,
  onTriggerImportJson,
  subViewContent,
}) => {
  const [openGroups, setOpenGroups] = useState<{
    pixelfx: boolean;
    local: boolean;
    project: boolean;
    favorites: boolean;
    recents: boolean;
  }>({
    pixelfx: true,
    local: true,
    project: true,
    favorites: true,
    recents: false,
  });

  const toggleGroup = (k: keyof typeof openGroups) =>
    setOpenGroups((prev) => ({ ...prev, [k]: !prev[k] }));

  const q = search.trim().toLowerCase();

  const filteredPixelFx = useMemo(() => {
    const base = q
      ? pixelFxCatalog.filter(
          (e) =>
            e.name.toLowerCase().includes(q) ||
            e.unifiedCategory.toLowerCase().includes(q) ||
            e.tags.some((t) => t.toLowerCase().includes(q))
        )
      : pixelFxCatalog;
    return base.slice(0, 12);
  }, [pixelFxCatalog, q]);

  const filteredLocalPresets = useMemo(() => {
    return libraryPresets.filter((p) => {
      const orig = p.origin || p.recipe.origin || 'preset';
      if (originFilter !== 'all' && orig !== originFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        String(p.category).toLowerCase().includes(q) ||
        (p.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [libraryPresets, originFilter, q]);

  const filteredAssets = useMemo(() => {
    if (!q) return personalAssets;
    return personalAssets.filter((a) => a.name.toLowerCase().includes(q));
  }, [personalAssets, q]);

  const favoriteItems = useMemo(() => {
    const pfxFavs = pixelFxCatalog.filter((e) => favorites.includes(`pfx:${e.id}`));
    const libFavs = libraryPresets.filter((p) => favorites.includes(`lib:${p.id}`));
    return { pfxFavs, libFavs };
  }, [pixelFxCatalog, libraryPresets, favorites]);

  return (
    <div className="flex flex-col gap-3.5">
      {/* Sub-view Bar */}
      <div className="p-2 rounded-xl border border-[#26304a] bg-[#121726] flex flex-wrap items-center gap-1.5">
        {(
          [
            ['catalog', 'Biblioteca Estructurada', <FolderHeart key="cat" className="w-3.5 h-3.5" />],
            ['pixelfx', `Catálogo PixelFX (${pixelFxCatalog.length})`, <Cpu key="pfx" className="w-3.5 h-3.5" />],
            ['free', '28 Efectos Libres', <SlidersHorizontal key="fr" className="w-3.5 h-3.5" />],
            ['examples', 'Ejemplos & Fighting FX', <BookOpen key="ex" className="w-3.5 h-3.5" />],
            ['import', 'Importar Externo', <ImagePlus key="imp" className="w-3.5 h-3.5" />],
            ['ai', 'IA Opcional', <Wand2 key="ai" className="w-3.5 h-3.5" />],
          ] as const
        ).map(([subId, lbl, ic]) => (
          <button
            key={subId}
            type="button"
            onClick={() => onChangeSubView(subId)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              subView === subId
                ? 'bg-cyan-400 text-slate-950'
                : 'bg-[#1a2236] text-slate-300 hover:bg-[#232d47]'
            }`}
          >
            {ic}
            <span>{lbl}</span>
          </button>
        ))}
      </div>

      {subView !== 'catalog' ? (
        subViewContent
      ) : (
        <div className="flex flex-col gap-3">
          {/* Search & Origin Filter */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
              <div className="relative flex-1 max-w-xs">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => onChangeSearch(e.target.value)}
                  placeholder="Buscar en PixelFX, Local y Favoritos..."
                  className="w-full h-8 pl-8 pr-2.5 rounded-lg bg-[#161b2c] border border-[#2a3450] text-xs outline-none focus:border-cyan-400"
                />
              </div>
              <div className="flex items-center gap-1 flex-wrap">
                {(['all', 'preset', 'manual', 'imported', 'modified', 'ai'] as const).map((orig) => (
                  <button
                    key={orig}
                    type="button"
                    onClick={() => onChangeOriginFilter(orig)}
                    className={`px-2 py-1 rounded-md text-[10px] border cursor-pointer whitespace-nowrap shrink-0 ${
                      originFilter === orig
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200 font-bold'
                        : 'bg-[#151a2a] border-[#26304a] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {orig === 'all' ? 'Todos' : FX_ORIGIN_LABELS[orig].label}
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={onTriggerImportJson}
              className="px-2.5 py-1.5 rounded-lg border border-[#2d3855] bg-[#181f33] hover:bg-[#222b44] text-[11px] flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5 text-emerald-400" />
              <span>Importar .pxfx.json</span>
            </button>
          </div>

          {/* 1. ▼ PixelFX */}
          <section className="rounded-xl border border-[#26304a] bg-[#131826] overflow-hidden">
            <button
              type="button"
              onClick={() => toggleGroup('pixelfx')}
              className="w-full px-3 py-2 flex items-center justify-between gap-2 bg-[#161c2d] hover:bg-[#1b2338] cursor-pointer text-left"
            >
              <span className="text-xs font-bold text-cyan-200 flex items-center gap-1.5">
                {openGroups.pixelfx ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                <Cpu className="w-3.5 h-3.5 text-cyan-400" />
                <span>PixelFX ({pixelFxCatalog.length})</span>
              </span>
              <span
                onClick={(e) => {
                  e.stopPropagation();
                  onChangeSubView('pixelfx');
                }}
                className="text-[10px] text-cyan-300 hover:underline whitespace-nowrap shrink-0"
              >
                Ver catálogo completo →
              </span>
            </button>
            {openGroups.pixelfx && (
              <div className="p-2.5 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
                {filteredPixelFx.map((entry) => {
                  const favId = `pfx:${entry.id}`;
                  const isFav = favorites.includes(favId);
                  return (
                    <div
                      key={entry.id}
                      className="p-2.5 rounded-lg border border-[#26304a] bg-[#0f1421] flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold text-slate-100 truncate">{entry.name}</div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {entry.unifiedCategory} · {entry.frameCount}f
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onToggleFavorite(favId)}
                          className={`p-1 rounded cursor-pointer ${isFav ? 'text-amber-400' : 'text-slate-500 hover:text-amber-300'}`}
                        >
                          <Star className="w-3 h-3" fill={isFav ? 'currentColor' : 'none'} />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenPixelFx(entry)}
                          className="px-2 py-1 rounded bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-[10px] cursor-pointer whitespace-nowrap"
                        >
                          Abrir
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 2. ▼ Biblioteca Local */}
          <section className="rounded-xl border border-[#26304a] bg-[#131826] overflow-hidden">
            <button
              type="button"
              onClick={() => toggleGroup('local')}
              className="w-full px-3 py-2 flex items-center justify-between gap-2 bg-[#161c2d] hover:bg-[#1b2338] cursor-pointer text-left"
            >
              <span className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
                {openGroups.local ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                <FolderHeart className="w-3.5 h-3.5 text-amber-300" />
                <span>Biblioteca Local ({filteredLocalPresets.length})</span>
              </span>
              <span className="text-[10px] text-slate-400 font-mono tabular-nums">
                Presets y recetas editables
              </span>
            </button>
            {openGroups.local && (
              <div className="p-2.5 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
                {filteredLocalPresets.map((preset) => {
                  const favId = `lib:${preset.id}`;
                  const isFav = favorites.includes(favId);
                  const orig = preset.origin || preset.recipe.origin || 'preset';
                  const origLabel = FX_ORIGIN_LABELS[orig]?.label || orig;
                  return (
                    <div
                      key={preset.id}
                      className="p-2.5 rounded-lg border border-[#26304b] bg-[#0f1421] flex flex-col gap-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-[11px] text-slate-100 truncate">{preset.name}</div>
                          <div className="text-[10px] text-slate-400">
                            {origLabel} · {preset.recipe.labFrameCount || preset.recipe.generatorConfig?.frameCount || preset.recipe.customFrames?.length || 1}f
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onToggleFavorite(favId)}
                          className={`p-1 rounded cursor-pointer ${isFav ? 'text-amber-400' : 'text-slate-500 hover:text-amber-300'}`}
                        >
                          <Star className="w-3.5 h-3.5" fill={isFav ? 'currentColor' : 'none'} />
                        </button>
                      </div>
                      <div className="flex items-center gap-1.5 mt-auto">
                        <button
                          type="button"
                          onClick={() => onOpenPreset(preset)}
                          className="flex-1 px-2 py-1 rounded bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-[10px] cursor-pointer whitespace-nowrap"
                        >
                          Abrir / Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicatePreset(preset)}
                          title="Duplicar"
                          className="p-1 rounded bg-[#1b2236] hover:bg-[#25304d] text-slate-300 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onExportPreset(preset)}
                          title="Exportar .pxfx.json"
                          className="p-1 rounded bg-[#1b2236] hover:bg-[#25304d] text-sky-300 cursor-pointer"
                        >
                          <Download className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeletePreset(preset.id)}
                          title="Eliminar"
                          className="p-1 rounded bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 3. ▼ Proyecto Actual */}
          <section className="rounded-xl border border-[#26304a] bg-[#131826] overflow-hidden">
            <button
              type="button"
              onClick={() => toggleGroup('project')}
              className="w-full px-3 py-2 flex items-center justify-between gap-2 bg-[#161c2d] hover:bg-[#1b2338] cursor-pointer text-left"
            >
              <span className="text-xs font-bold text-emerald-200 flex items-center gap-1.5">
                {openGroups.project ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                <Bookmark className="w-3.5 h-3.5 text-emerald-400" />
                <span>Proyecto Actual ({filteredAssets.length})</span>
              </span>
              <span className="text-[10px] text-slate-400">Assets propios del proyecto</span>
            </button>
            {openGroups.project && (
              <div className="p-2.5">
                {filteredAssets.length === 0 ? (
                  <div className="text-[11px] text-slate-500 py-1.5">
                    Sin assets FX propios en el proyecto todavía. Usa &quot;Guardar en Asset&quot; para añadir uno.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
                    {filteredAssets.map((a) => (
                      <div
                        key={a.id}
                        className="p-2.5 rounded-lg border border-[#26304a] bg-[#0f1421] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] font-bold text-slate-100 truncate">{a.name}</div>
                          <div className="text-[10px] text-slate-400">
                            {a.width}×{a.height}px · {a.frames?.length || 1}f
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onOpenAsset(a)}
                          className="px-2 py-1 rounded bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-[10px] cursor-pointer whitespace-nowrap"
                        >
                          Editar
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* 4. ▼ Favoritos */}
          <section className="rounded-xl border border-[#26304a] bg-[#131826] overflow-hidden">
            <button
              type="button"
              onClick={() => toggleGroup('favorites')}
              className="w-full px-3 py-2 flex items-center justify-between gap-2 bg-[#161c2d] hover:bg-[#1b2338] cursor-pointer text-left"
            >
              <span className="text-xs font-bold text-amber-200 flex items-center gap-1.5">
                {openGroups.favorites ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                <Star className="w-3.5 h-3.5 text-amber-400" />
                <span>Favoritos ({favoriteItems.pfxFavs.length + favoriteItems.libFavs.length})</span>
              </span>
            </button>
            {openGroups.favorites && (
              <div className="p-2.5">
                {favoriteItems.pfxFavs.length + favoriteItems.libFavs.length === 0 ? (
                  <div className="text-[11px] text-slate-500 py-1.5">
                    Pulsa la estrella en cualquier efecto de PixelFX o Biblioteca Local para fijarlo aquí.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
                    {favoriteItems.pfxFavs.map((entry) => (
                      <div
                        key={`fav-${entry.id}`}
                        className="p-2.5 rounded-lg border border-amber-500/30 bg-[#0f1421] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] font-bold text-slate-100 truncate">{entry.name}</div>
                          <div className="text-[10px] text-slate-400">PixelFX · {entry.unifiedCategory}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onOpenPixelFx(entry)}
                          className="px-2 py-1 rounded bg-cyan-400 text-slate-950 font-bold text-[10px] cursor-pointer"
                        >
                          Abrir
                        </button>
                      </div>
                    ))}
                    {favoriteItems.libFavs.map((preset) => (
                      <div
                        key={`fav-${preset.id}`}
                        className="p-2.5 rounded-lg border border-amber-500/30 bg-[#0f1421] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] font-bold text-slate-100 truncate">{preset.name}</div>
                          <div className="text-[10px] text-slate-400">Local · {String(preset.category)}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onOpenPreset(preset)}
                          className="px-2 py-1 rounded bg-cyan-400 text-slate-950 font-bold text-[10px] cursor-pointer"
                        >
                          Abrir
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* 5. ▼ Recientes */}
          <section className="rounded-xl border border-[#26304a] bg-[#131826] overflow-hidden">
            <button
              type="button"
              onClick={() => toggleGroup('recents')}
              className="w-full px-3 py-2 flex items-center justify-between gap-2 bg-[#161c2d] hover:bg-[#1b2338] cursor-pointer text-left"
            >
              <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                {openGroups.recents ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                <Clock className="w-3.5 h-3.5 text-sky-400" />
                <span>Recientes ({recents.length})</span>
              </span>
            </button>
            {openGroups.recents && (
              <div className="p-2.5">
                {recents.length === 0 ? (
                  <div className="text-[11px] text-slate-500 py-1.5">
                    No hay historial reciente todavía.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
                    {recents.slice(0, 9).map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => onOpenRecent(r)}
                        className="p-2 rounded-lg border border-[#26304a] bg-[#0f1421] hover:border-cyan-400 text-left flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-slate-100 truncate">{r.name}</div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {r.source} · {r.category}
                          </div>
                        </div>
                        <span className="text-[10px] text-cyan-300 font-semibold shrink-0">Abrir</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
