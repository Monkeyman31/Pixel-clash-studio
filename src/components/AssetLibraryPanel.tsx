import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Plus,
  Trash2,
  Layers,
  Check,
  FolderHeart,
  Upload,
  Search,
  Star,
  FolderPlus,
  Volume2,
  Square,
  Info,
  Tag,
  X,
  Package,
  Calendar,
  ArrowUpDown,
  Download,
  Copy,
  Edit3,
} from 'lucide-react';
import {
  AssetBundle,
  AssetCategory,
  AssetLibraryItem,
  AssetOrigin,
  SmartCanvasMode,
} from '../types';
import { createEmptyGrid } from '../utils/pixelMath';
import {
  fitPixelGridToContent,
  fitSequenceToContent,
  measurePixelGridBounds,
  measureSequenceBounds,
  resizePixelGridCentered,
} from '../utils/smartCanvasEngine';
import { SmartCanvasBar, SmartCanvasExtensionOverlay } from './SmartCanvasBar';
import {
  ASSET_CATEGORIES,
  formatAssetDateDisplay,
  getAssetCategoryMeta,
  isAudioCategory,
  loadAssetBundles,
  normalizeAssetCategory,
  parseAssetDateMs,
  saveAssetBundles,
} from '../utils/assetLibraryPresets';
import { gridToPreviewDataUrl } from '../utils/styleHudEngine';

interface AssetLibraryPanelProps {
  libraryItems: AssetLibraryItem[];
  assetFolders: string[];
  onCreateAssetFolder: (folderName: string) => void;
  onInsertLibraryItem: (
    item: AssetLibraryItem,
    mode: 'stamp' | 'new_layer',
    dropX?: number,
    dropY?: number
  ) => void;
  onInsertBundle?: (items: AssetLibraryItem[], bundleName: string) => void;
  onSaveCurrentLayerToLibrary: (
    name: string,
    category: AssetCategory,
    folder?: string,
    tags?: string[]
  ) => void;
  onSaveSelectionToLibrary?: (
    name: string,
    category: AssetCategory,
    folder?: string,
    tags?: string[]
  ) => void;
  hasActiveSelection?: boolean;
  onAddUploadedLibraryItem: (item: AssetLibraryItem) => void;
  onUpdateLibraryItem: (id: string, patch: Partial<AssetLibraryItem>) => void;
  onDeleteLibraryItem: (id: string) => void;
  projectName: string;
}

type DateFilterMode = 'all' | 'today' | '7d' | '30d';
type DateSortMode = 'newest' | 'oldest';

function cleanTagValue(raw: string): string {
  return raw.replace(/^#+/, '').trim();
}

function parseTagListInput(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(/[,\s]+/)
        .map(cleanTagValue)
        .filter(Boolean)
    )
  );
}

const AssetThumb: React.FC<{
  item: AssetLibraryItem;
  isPlayingSound: boolean;
  onTogglePlaySound: () => void;
  sizePx?: number;
}> = ({ item, isPlayingSound, onTogglePlaySound, sizePx = 44 }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const audioItem = isAudioCategory(item.category);
  const catMeta = getAssetCategoryMeta(item.category);
  const frameList = item.frames && item.frames.length > 1 ? item.frames : null;
  const [animIdx, setAnimIdx] = useState(0);

  useEffect(() => {
    if (!frameList) return;
    const delay = Math.max(70, frameList[animIdx]?.durationMs || 110);
    const id = window.setTimeout(() => {
      setAnimIdx((i) => (i + 1) % frameList.length);
    }, delay);
    return () => window.clearTimeout(id);
  }, [frameList, animIdx]);

  useEffect(() => {
    if (audioItem && !item.pixels?.some((r) => r.some(Boolean))) return;
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    const pixelsToDraw = frameList ? frameList[animIdx]?.pixels || item.pixels : item.pixels;
    const pw = pixelsToDraw[0]?.length || item.width;
    const ph = pixelsToDraw.length || item.height;

    c.width = sizePx;
    c.height = sizePx;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, sizePx, sizePx);

    const cell = Math.min(sizePx / Math.max(1, pw), sizePx / Math.max(1, ph));
    const ox = (sizePx - pw * cell) / 2;
    const oy = (sizePx - ph * cell) / 2;

    for (let y = 0; y < ph; y++) {
      for (let x = 0; x < pw; x++) {
        const col = pixelsToDraw[y]?.[x];
        if (col) {
          ctx.fillStyle = col;
          ctx.fillRect(
            Math.floor(ox + x * cell),
            Math.floor(oy + y * cell),
            Math.ceil(cell),
            Math.ceil(cell)
          );
        }
      }
    }
  }, [item, audioItem, sizePx, frameList, animIdx]);

  if (audioItem) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onTogglePlaySound();
        }}
        title={isPlayingSound ? 'Detener audio' : 'Reproducir audio'}
        style={{
          width: sizePx,
          height: sizePx,
          backgroundColor: isPlayingSound ? catMeta.color : 'var(--studio-bg-elevated)',
          borderColor: catMeta.color,
          color: isPlayingSound ? '#0f172a' : catMeta.color,
        }}
        className="rounded border shrink-0 flex flex-col items-center justify-center gap-0.5 transition-colors"
      >
        {isPlayingSound ? <Square className="w-3.5 h-3.5 fill-current" /> : <Volume2 className="w-4 h-4" />}
        <span className="text-[7px] font-mono font-bold uppercase">{catMeta.short}</span>
      </button>
    );
  }

  return (
    <canvas
      ref={ref}
      style={{ width: sizePx, height: sizePx, borderColor: 'var(--studio-border)' }}
      className="rounded border canvas-checkerboard shrink-0 pixel-canvas"
    />
  );
};

async function imageFileToPixelGrid(
  file: File,
  targetSize: number
): Promise<{ width: number; height: number; pixels: (string | null)[][]; palette: string[]; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => reject(new Error('Imagen no válida.'));
      img.onload = () => {
        const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
        let w = targetSize;
        let h = targetSize;
        if (aspect > 1) {
          h = Math.max(8, Math.round(targetSize / aspect));
        } else if (aspect < 1) {
          w = Math.max(8, Math.round(targetSize * aspect));
        }
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        if (!ctx) {
          reject(new Error('Contexto canvas no disponible'));
          return;
        }
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, 0, 0, w, h);
        const { data } = ctx.getImageData(0, 0, w, h);
        const grid = createEmptyGrid(w, h);
        const colorSet = new Set<string>();
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const idx = (y * w + x) * 4;
            if (data[idx + 3] < 64) continue;
            const hex = `#${((1 << 24) + (data[idx] << 16) + (data[idx + 1] << 8) + data[idx + 2])
              .toString(16)
              .slice(1)}`;
            grid[y][x] = hex;
            if (colorSet.size < 16) colorSet.add(hex);
          }
        }
        resolve({ width: w, height: h, pixels: grid, palette: Array.from(colorSet), dataUrl });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

function readAudioAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer el audio.'));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(file);
  });
}

const BUNDLE_COLORS = ['#22c55e', '#f97316', '#38bdf8', '#a855f7', '#ec4899', '#eab308'];

export const AssetLibraryPanel: React.FC<AssetLibraryPanelProps> = ({
  libraryItems,
  assetFolders,
  onCreateAssetFolder,
  onInsertLibraryItem,
  onInsertBundle,
  onSaveCurrentLayerToLibrary,
  onSaveSelectionToLibrary,
  hasActiveSelection = false,
  onAddUploadedLibraryItem,
  onUpdateLibraryItem,
  onDeleteLibraryItem,
  projectName,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bundleImportInputRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [activeTab, setActiveTab] = useState<'assets' | 'bundles'>('assets');
  const [showCreateControls, setShowCreateControls] = useState<'none' | 'upload' | 'save'>('none');

  // Asset search & filter state
  const [categoryFilter, setCategoryFilter] = useState<'all' | AssetCategory>('all');
  const [folderFilter, setFolderFilter] = useState<string>('all');
  const [tagFilter, setTagFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<DateFilterMode>('all');
  const [dateSort, setDateSort] = useState<DateSortMode>('newest');
  const [favoritesOnly, setFavoritesOnly] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Upload & Save state
  const [uploadCategory, setUploadCategory] = useState<AssetCategory>('personajes');
  const [uploadAudioCategory, setUploadAudioCategory] = useState<'audio' | 'musica' | 'voces'>('audio');
  const [uploadResolution, setUploadResolution] = useState<number>(32);
  const [uploadTagsInput, setUploadTagsInput] = useState<string>('#Proyecto');
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);

  const [newAssetName, setNewAssetName] = useState<string>('');
  const [newAssetCategory, setNewAssetCategory] = useState<AssetCategory>('personajes');
  const [newAssetTagsInput, setNewAssetTagsInput] = useState<string>('#Prop');

  const [showNewFolder, setShowNewFolder] = useState<boolean>(false);
  const [newFolderName, setNewFolderName] = useState<string>('');

  const [playingSoundId, setPlayingSoundId] = useState<string | null>(null);
  const [expandedMetaId, setExpandedMetaId] = useState<string | null>(null);
  const [tagDraftById, setTagDraftById] = useState<Record<string, string>>({});
  const [bundleAssignItemId, setBundleAssignItemId] = useState<string | null>(null);
  const [assetSmartModeById, setAssetSmartModeById] = useState<Record<string, SmartCanvasMode>>({});
  const [assetShowBoundsById, setAssetShowBoundsById] = useState<Record<string, boolean>>({});
  const [selectedPropAngleById, setSelectedPropAngleById] = useState<
    Record<string, 'front' | 'side' | 'threeQuarter'>
  >({});

  // Bundles (Paquetes) state
  const [bundles, setBundles] = useState<AssetBundle[]>(() => loadAssetBundles());
  const [showNewBundleForm, setShowNewBundleForm] = useState<boolean>(false);
  const [editingBundleId, setEditingBundleId] = useState<string | null>(null);
  const [bundleDraftName, setBundleDraftName] = useState<string>('');
  const [bundleDraftDesc, setBundleDraftDesc] = useState<string>('');
  const [bundleDraftTags, setBundleDraftTags] = useState<string>('#Escenario, #Props');
  const [bundleDraftColor, setBundleDraftColor] = useState<string>('#22c55e');
  const [bundleDraftItemIds, setBundleDraftItemIds] = useState<string[]>([]);
  const [bundleItemSearch, setBundleItemSearch] = useState<string>('');
  const [bundleNotice, setBundleNotice] = useState<string | null>(null);

  useEffect(() => {
    saveAssetBundles(bundles);
  }, [bundles]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const showNotice = (msg: string) => {
    setBundleNotice(msg);
    window.setTimeout(() => setBundleNotice(null), 2600);
  };

  // Normalize all library items consistently
  const normalizedItems = useMemo<AssetLibraryItem[]>(
    () =>
      libraryItems.map((it) => ({
        ...it,
        category: normalizeAssetCategory(it.category),
        tags: (it.tags || []).map(cleanTagValue).filter(Boolean),
      })),
    [libraryItems]
  );

  // Category counts for the 15 categories
  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const item of normalizedItems) {
      map[item.category] = (map[item.category] || 0) + 1;
    }
    return map;
  }, [normalizedItems]);

  // All unique tags
  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const item of normalizedItems) {
      for (const t of item.tags || []) {
        if (t) set.add(t);
      }
    }
    return Array.from(set).sort();
  }, [normalizedItems]);

  const togglePlaySound = (item: AssetLibraryItem) => {
    if (!item.mediaDataUrl) return;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (playingSoundId === item.id) {
      setPlayingSoundId(null);
      return;
    }
    const audio = new Audio(item.mediaDataUrl);
    audioRef.current = audio;
    setPlayingSoundId(item.id);
    audio.onended = () => setPlayingSoundId(null);
    audio.onerror = () => setPlayingSoundId(null);
    audio.play().catch(() => setPlayingSoundId(null));
  };

  const handleUploadFiles = async (files: FileList | File[]) => {
    const arr = Array.from(files);
    const parsedUploadTags = parseTagListInput(uploadTagsInput);
    const todayIso = new Date().toISOString().slice(0, 10);

    for (const file of arr) {
      const cleanName = file.name.replace(/\.[^.]+$/, '').slice(0, 32) || 'Recurso PC';
      if (file.type.startsWith('audio/') || /\.(wav|mp3|ogg)$/i.test(file.name)) {
        try {
          const dataUrl = await readAudioAsDataUrl(file);
          onAddUploadedLibraryItem({
            id: `lib-snd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: cleanName,
            category: uploadAudioCategory,
            origin: 'user',
            width: 16,
            height: 16,
            pixels: createEmptyGrid(16, 16),
            createdAt: todayIso,
            description: `Audio importado (${file.name})`,
            folder: folderFilter !== 'all' ? folderFilter : 'Audio',
            tags: Array.from(new Set(['Audio', ...parsedUploadTags])),
            favorite: false,
            mediaDataUrl: dataUrl,
            metadata: {
              author: 'Usuario (PC)',
              createdAt: todayIso,
              palette: [],
              resolution: 'Audio',
              sourceProject: projectName,
              mimeType: file.type || 'audio/wav',
            },
          });
        } catch {
          // ignore broken audio
        }
      } else if (file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(file.name)) {
        try {
          const parsed = await imageFileToPixelGrid(file, uploadResolution);
          const catMeta = getAssetCategoryMeta(uploadCategory);
          onAddUploadedLibraryItem({
            id: `lib-pc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: cleanName,
            category: uploadCategory,
            origin: 'user',
            width: parsed.width,
            height: parsed.height,
            pixels: parsed.pixels,
            createdAt: todayIso,
            description: `Importado desde PC (${parsed.width}×${parsed.height})`,
            folder: folderFilter !== 'all' ? folderFilter : 'General',
            tags: Array.from(new Set([catMeta.label, ...parsedUploadTags])),
            favorite: false,
            mediaDataUrl: uploadCategory === 'personalizados' ? parsed.dataUrl : undefined,
            metadata: {
              author: 'Usuario (PC)',
              createdAt: todayIso,
              palette: parsed.palette,
              resolution: `${parsed.width}×${parsed.height}`,
              sourceProject: projectName,
              mimeType: file.type || 'image/png',
            },
          });
        } catch {
          // ignore unreadable image
        }
      }
    }
  };

  const filteredItems = useMemo(() => {
    const nowMs = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const todayStr = new Date().toISOString().slice(0, 10);

    const list = normalizedItems.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (folderFilter !== 'all' && (item.folder || 'General') !== folderFilter) return false;
      if (favoritesOnly && !item.favorite) return false;
      if (tagFilter !== 'all') {
        const hasTag = (item.tags || []).some((t) => t.toLowerCase() === tagFilter.toLowerCase());
        if (!hasTag) return false;
      }
      if (dateFilter !== 'all') {
        const itemMs = parseAssetDateMs(item.metadata?.createdAt || item.createdAt);
        if (!itemMs) return false;
        if (dateFilter === 'today') {
          const iso = new Date(itemMs).toISOString().slice(0, 10);
          if (iso !== todayStr) return false;
        } else if (dateFilter === '7d') {
          if (nowMs - itemMs > 7 * dayMs) return false;
        } else if (dateFilter === '30d') {
          if (nowMs - itemMs > 30 * dayMs) return false;
        }
      }
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const qNoHash = q.replace(/^#+/, '');
        const catLabel = getAssetCategoryMeta(item.category).label;
        const rawDate = item.metadata?.createdAt || item.createdAt || '';
        const formattedDate = formatAssetDateDisplay(rawDate);
        const hay = [
          item.name,
          item.category,
          catLabel,
          item.description || '',
          item.folder || '',
          rawDate,
          formattedDate,
          item.metadata?.author || '',
          ...(item.tags || []).map((t) => `#${t}`),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q) && !hay.includes(qNoHash)) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      const ma = parseAssetDateMs(a.metadata?.createdAt || a.createdAt);
      const mb = parseAssetDateMs(b.metadata?.createdAt || b.createdAt);
      return dateSort === 'newest' ? mb - ma : ma - mb;
    });
  }, [
    normalizedItems,
    categoryFilter,
    folderFilter,
    favoritesOnly,
    tagFilter,
    dateFilter,
    dateSort,
    searchQuery,
  ]);

  const handleDuplicateToUser = (item: AssetLibraryItem) => {
    const todayIso = new Date().toISOString().slice(0, 10);
    onAddUploadedLibraryItem({
      ...item,
      id: `lib-copy-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: `${item.name} (Copia)`,
      origin: 'user',
      createdAt: todayIso,
      pixels: item.pixels.map((r) => [...r]),
      frames: item.frames
        ? item.frames.map((fr) => ({ pixels: fr.pixels.map((r) => [...r]), durationMs: fr.durationMs }))
        : undefined,
      propViews: item.propViews
        ? {
            front: item.propViews.front.map((r) => [...r]),
            side: item.propViews.side.map((r) => [...r]),
            threeQuarter: item.propViews.threeQuarter.map((r) => [...r]),
            ...(item.propViews.back ? { back: item.propViews.back.map((r) => [...r]) } : {}),
            ...(item.propViews.top ? { top: item.propViews.top.map((r) => [...r]) } : {}),
          }
        : undefined,
      voxelModelSnapshot: item.voxelModelSnapshot
        ? { ...item.voxelModelSnapshot, voxels: { ...item.voxelModelSnapshot.voxels } }
        : undefined,
      tags: [...(item.tags || [])],
      metadata: item.metadata
        ? { ...item.metadata, createdAt: todayIso, author: 'Usuario' }
        : undefined,
    });
  };

  const handleAssignItemToBundle = (itemId: string, bundleId: string) => {
    setBundles((prev) =>
      prev.map((b) =>
        b.id === bundleId
          ? {
              ...b,
              itemIds: b.itemIds.includes(itemId) ? b.itemIds : [...b.itemIds, itemId],
            }
          : b
      )
    );
    const targetBundle = bundles.find((b) => b.id === bundleId);
    setBundleAssignItemId(null);
    if (targetBundle) {
      showNotice(`Añadido al paquete "${targetBundle.name}".`);
    }
  };

  const handleApplyBundle = (bundle: AssetBundle) => {
    const items = bundle.itemIds
      .map((id) => normalizedItems.find((it) => it.id === id))
      .filter((it): it is AssetLibraryItem => Boolean(it));
    if (items.length === 0) {
      showNotice('Este paquete no contiene recursos disponibles.');
      return;
    }
    if (onInsertBundle) {
      onInsertBundle(items, bundle.name);
      showNotice(`Paquete "${bundle.name}" (${items.length} recursos) aplicado al proyecto.`);
      return;
    }
    // Fallback if parent did not provide a batch handler
    for (const item of items) {
      if (isAudioCategory(item.category)) {
        if (item.mediaDataUrl) {
          const audio = new Audio(item.mediaDataUrl);
          audio.play().catch(() => {});
        }
      } else {
        onInsertLibraryItem(item, 'new_layer');
      }
    }
    showNotice(`Paquete "${bundle.name}" insertado (${items.length} recursos).`);
  };

  const openNewBundleForm = () => {
    setEditingBundleId(null);
    setBundleDraftName('');
    setBundleDraftDesc('');
    setBundleDraftTags('#Escenario, #NeoGeo');
    setBundleDraftColor('#22c55e');
    setBundleDraftItemIds([]);
    setBundleItemSearch('');
    setShowNewBundleForm(true);
  };

  const openEditBundleForm = (bundle: AssetBundle) => {
    setEditingBundleId(bundle.id);
    setBundleDraftName(bundle.name);
    setBundleDraftDesc(bundle.description || '');
    setBundleDraftTags(bundle.tags.map((t) => `#${cleanTagValue(t)}`).join(', '));
    setBundleDraftColor(bundle.color || '#22c55e');
    setBundleDraftItemIds([...bundle.itemIds]);
    setBundleItemSearch('');
    setShowNewBundleForm(true);
  };

  const handleSaveBundleDraft = () => {
    const cleanName = bundleDraftName.trim() || 'Paquete Personalizado';
    const tags = parseTagListInput(bundleDraftTags);
    const todayIso = new Date().toISOString().slice(0, 10);

    if (editingBundleId) {
      setBundles((prev) =>
        prev.map((b) =>
          b.id === editingBundleId
            ? {
                ...b,
                name: cleanName,
                description: bundleDraftDesc.trim() || undefined,
                tags,
                color: bundleDraftColor,
                itemIds: bundleDraftItemIds,
              }
            : b
        )
      );
      showNotice(`Paquete "${cleanName}" actualizado.`);
    } else {
      const created: AssetBundle = {
        id: `bundle-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: cleanName,
        description: bundleDraftDesc.trim() || undefined,
        itemIds: bundleDraftItemIds,
        tags,
        createdAt: todayIso,
        color: bundleDraftColor,
      };
      setBundles((prev) => [created, ...prev]);
      showNotice(`Paquete "${cleanName}" creado.`);
    }
    setShowNewBundleForm(false);
    setEditingBundleId(null);
  };

  const handleExportBundleJson = (bundle: AssetBundle) => {
    const items = bundle.itemIds
      .map((id) => normalizedItems.find((it) => it.id === id))
      .filter((it): it is AssetLibraryItem => Boolean(it));
    const payload = {
      format: 'pixelclash-bundle-v1',
      bundle,
      items,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${bundle.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.bundle.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleImportBundleFile = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const importedBundle: AssetBundle | undefined = parsed?.bundle || (parsed?.id && parsed?.itemIds ? parsed : undefined);
      if (!importedBundle) {
        showNotice('Archivo de paquete no válido.');
        return;
      }
      if (Array.isArray(parsed.items)) {
        for (const item of parsed.items as AssetLibraryItem[]) {
          if (!normalizedItems.some((existing) => existing.id === item.id)) {
            onAddUploadedLibraryItem({
              ...item,
              category: normalizeAssetCategory(item.category),
            });
          }
        }
      }
      const freshBundle: AssetBundle = {
        ...importedBundle,
        id: `bundle-imp-${Date.now()}`,
      };
      setBundles((prev) => [freshBundle, ...prev]);
      showNotice(`Paquete "${freshBundle.name}" importado.`);
    } catch {
      showNotice('No se pudo leer el paquete JSON.');
    }
  };

  return (
    <div
      className="flex flex-col gap-2 text-xs"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setIsDraggingFiles(true);
        }
      }}
      onDragLeave={() => setIsDraggingFiles(false)}
      onDrop={(e) => {
        setIsDraggingFiles(false);
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          e.preventDefault();
          handleUploadFiles(e.dataTransfer.files);
        }
      }}
    >
      {/* Top Sub-Tabs: Recursos vs Paquetes (Bundles) */}
      <div className="grid grid-cols-2 gap-1">
        <button
          type="button"
          onClick={() => setActiveTab('assets')}
          className="py-1.5 px-2 rounded-lg border font-bold text-[11px] flex items-center justify-center gap-1.5"
          style={{
            backgroundColor: activeTab === 'assets' ? 'var(--studio-accent)' : 'var(--studio-bg-card)',
            borderColor: activeTab === 'assets' ? 'var(--studio-accent)' : 'var(--studio-border)',
            color: activeTab === 'assets' ? 'var(--studio-accent-text)' : 'var(--studio-text-muted)',
          }}
        >
          <FolderHeart className="w-3.5 h-3.5" />
          <span>Recursos ({normalizedItems.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('bundles')}
          className="py-1.5 px-2 rounded-lg border font-bold text-[11px] flex items-center justify-center gap-1.5"
          style={{
            backgroundColor: activeTab === 'bundles' ? 'var(--studio-accent)' : 'var(--studio-bg-card)',
            borderColor: activeTab === 'bundles' ? 'var(--studio-accent)' : 'var(--studio-border)',
            color: activeTab === 'bundles' ? 'var(--studio-accent-text)' : 'var(--studio-text-muted)',
          }}
        >
          <Package className="w-3.5 h-3.5" />
          <span>Paquetes ({bundles.length})</span>
        </button>
      </div>

      {bundleNotice && (
        <div
          className="px-2.5 py-1.5 rounded-lg border text-[10px] font-semibold"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--studio-accent) 18%, var(--studio-bg-card))',
            borderColor: 'var(--studio-accent)',
            color: 'var(--studio-text)',
          }}
        >
          {bundleNotice}
        </div>
      )}

      {activeTab === 'assets' ? (
        <>
          {/* Quick Action Strip: Upload PC / Save Layer or Selection */}
          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => setShowCreateControls((v) => (v === 'upload' ? 'none' : 'upload'))}
              className="py-1 px-2 rounded-lg border text-[10px] font-semibold flex items-center justify-center gap-1"
              style={{
                backgroundColor:
                  showCreateControls === 'upload' ? 'var(--studio-bg-elevated)' : 'var(--studio-bg-card)',
                borderColor:
                  showCreateControls === 'upload' ? 'var(--studio-accent)' : 'var(--studio-border)',
                color: 'var(--studio-text)',
              }}
            >
              <Upload className="w-3 h-3 text-sky-400" />
              <span>Subir PC / Audio</span>
            </button>
            <button
              type="button"
              onClick={() => setShowCreateControls((v) => (v === 'save' ? 'none' : 'save'))}
              className="py-1 px-2 rounded-lg border text-[10px] font-semibold flex items-center justify-center gap-1"
              style={{
                backgroundColor:
                  showCreateControls === 'save' ? 'var(--studio-bg-elevated)' : 'var(--studio-bg-card)',
                borderColor:
                  showCreateControls === 'save' ? 'var(--studio-accent)' : 'var(--studio-border)',
                color: 'var(--studio-text)',
              }}
            >
              <BookmarkPlus className="w-3 h-3 text-emerald-400" />
              <span>Guardar Capa</span>
            </button>
          </div>

          {/* 1. Direct PC File Upload & OS Dropzone */}
          {(showCreateControls === 'upload' || isDraggingFiles) && (
            <div
              className="p-2.5 rounded-xl border flex flex-col gap-2"
              style={{
                backgroundColor: isDraggingFiles
                  ? 'color-mix(in srgb, var(--studio-accent) 16%, var(--studio-bg-card))'
                  : 'var(--studio-bg-card)',
                borderColor: isDraggingFiles ? 'var(--studio-accent)' : 'var(--studio-border)',
              }}
            >
              <div className="flex items-center justify-between gap-1">
                <span
                  className="text-[10px] font-mono uppercase font-semibold flex items-center gap-1"
                  style={{ color: 'var(--studio-text-muted)' }}
                >
                  <Upload className="w-3.5 h-3.5 text-sky-400" />
                  <span>Importar Imagen / Audio</span>
                </span>
                <select
                  value={uploadResolution}
                  onChange={(e) => setUploadResolution(parseInt(e.target.value, 10))}
                  title="Resolución destino para imágenes subidas"
                  className="rounded border px-1 py-0.5 text-[9px] font-mono"
                  style={{
                    backgroundColor: 'var(--studio-bg-elevated)',
                    borderColor: 'var(--studio-border-strong)',
                    color: 'var(--studio-text)',
                  }}
                >
                  <option value={16}>16px</option>
                  <option value={24}>24px</option>
                  <option value={32}>32px</option>
                  <option value={48}>48px</option>
                  <option value={64}>64px</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <label className="flex flex-col gap-0.5">
                  <span className="text-[9px] font-mono" style={{ color: 'var(--studio-text-muted)' }}>
                    Categoría Imagen
                  </span>
                  <select
                    value={uploadCategory}
                    onChange={(e) => setUploadCategory(e.target.value as AssetCategory)}
                    className="rounded-lg border px-1.5 py-1 text-[10px] font-mono"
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
                <label className="flex flex-col gap-0.5">
                  <span className="text-[9px] font-mono" style={{ color: 'var(--studio-text-muted)' }}>
                    Categoría Audio
                  </span>
                  <select
                    value={uploadAudioCategory}
                    onChange={(e) =>
                      setUploadAudioCategory(e.target.value as 'audio' | 'musica' | 'voces')
                    }
                    className="rounded-lg border px-1.5 py-1 text-[10px] font-mono"
                    style={{
                      backgroundColor: 'var(--studio-bg-elevated)',
                      borderColor: 'var(--studio-border-strong)',
                      color: 'var(--studio-text)',
                    }}
                  >
                    <option value="audio">Audio (SFX)</option>
                    <option value="musica">Música</option>
                    <option value="voces">Voces</option>
                  </select>
                </label>
              </div>

              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={uploadTagsInput}
                  onChange={(e) => setUploadTagsInput(e.target.value)}
                  placeholder="Etiquetas (#NeoGeo, #Humo...)"
                  className="flex-1 min-w-0 rounded-lg border px-2 py-1 text-[10px] font-mono focus:outline-none"
                  style={{
                    backgroundColor: 'var(--studio-bg-elevated)',
                    borderColor: 'var(--studio-border-strong)',
                    color: 'var(--studio-text)',
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-2.5 py-1 rounded-lg font-bold text-[10px] flex items-center gap-1 shrink-0"
                  style={{
                    backgroundColor: 'var(--studio-accent)',
                    color: 'var(--studio-accent-text)',
                  }}
                >
                  <Upload className="w-3 h-3" />
                  <span>Elegir</span>
                </button>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/png,image/jpeg,image/webp,image/gif,audio/wav,audio/mpeg,audio/ogg"
                className="sr-only"
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    handleUploadFiles(e.target.files);
                    e.target.value = '';
                  }
                }}
              />
            </div>
          )}

          {/* 2. Save Active Layer / Selection to Library */}
          {showCreateControls === 'save' && (
            <div
              className="p-2 rounded-xl border flex flex-col gap-1.5"
              style={{
                backgroundColor: 'var(--studio-bg-card)',
                borderColor: 'var(--studio-border)',
              }}
            >
              <span
                className="text-[10px] font-mono uppercase font-semibold flex items-center gap-1"
                style={{ color: 'var(--studio-text-muted)' }}
              >
                <BookmarkPlus className="w-3.5 h-3.5 text-emerald-400" />
                <span>Guardar Capa o Selección</span>
              </span>
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  value={newAssetName}
                  onChange={(e) => setNewAssetName(e.target.value)}
                  placeholder="Nombre del recurso..."
                  className="flex-1 min-w-0 rounded-lg border px-2 py-1 text-xs focus:outline-none"
                  style={{
                    backgroundColor: 'var(--studio-bg-elevated)',
                    borderColor: 'var(--studio-border-strong)',
                    color: 'var(--studio-text)',
                  }}
                />
                <select
                  value={newAssetCategory}
                  onChange={(e) => setNewAssetCategory(e.target.value as AssetCategory)}
                  className="rounded-lg border px-1.5 py-1 text-[10px] font-mono"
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
              </div>
              <input
                type="text"
                value={newAssetTagsInput}
                onChange={(e) => setNewAssetTagsInput(e.target.value)}
                placeholder="Etiquetas separadas por coma (#KOF, #Arma...)"
                className="rounded-lg border px-2 py-1 text-[10px] font-mono focus:outline-none"
                style={{
                  backgroundColor: 'var(--studio-bg-elevated)',
                  borderColor: 'var(--studio-border-strong)',
                  color: 'var(--studio-text)',
                }}
              />
              <div
                className={`grid ${hasActiveSelection && onSaveSelectionToLibrary ? 'grid-cols-2' : 'grid-cols-1'} gap-1`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSaveCurrentLayerToLibrary(
                      newAssetName.trim() || 'Mi Recurso',
                      newAssetCategory,
                      folderFilter !== 'all' ? folderFilter : 'General',
                      parseTagListInput(newAssetTagsInput)
                    );
                    setNewAssetName('');
                  }}
                  className="py-1 px-2 rounded-lg border font-semibold text-[10px] flex items-center justify-center gap-1"
                  style={{
                    backgroundColor: 'var(--studio-bg-elevated)',
                    borderColor: 'var(--studio-border-strong)',
                    color: 'var(--studio-text)',
                  }}
                >
                  <Plus className="w-3 h-3 text-emerald-400" />
                  <span>Guardar Capa</span>
                </button>
                {hasActiveSelection && onSaveSelectionToLibrary && (
                  <button
                    type="button"
                    onClick={() => {
                      onSaveSelectionToLibrary(
                        newAssetName.trim() || 'Recorte',
                        newAssetCategory,
                        folderFilter !== 'all' ? folderFilter : 'General',
                        parseTagListInput(newAssetTagsInput)
                      );
                      setNewAssetName('');
                    }}
                    className="py-1 px-2 rounded-lg border font-semibold text-[10px] flex items-center justify-center gap-1"
                    style={{
                      backgroundColor: 'var(--studio-bg-elevated)',
                      borderColor: 'var(--studio-border-strong)',
                      color: 'var(--studio-text)',
                    }}
                  >
                    <Check className="w-3 h-3 text-sky-400" />
                    <span>Guardar Recorte</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 3. Search & Multi-Criteria Filtering (Nombre, Tipo, Etiqueta, Fecha) */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-1">
              <span
                className="text-[10px] font-mono uppercase font-semibold"
                style={{ color: 'var(--studio-text-muted)' }}
              >
                Mostrando {filteredItems.length} de {normalizedItems.length}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setFavoritesOnly((v) => !v)}
                  title="Solo favoritos"
                  className="px-1.5 py-0.5 rounded border text-[10px] flex items-center gap-1"
                  style={{
                    backgroundColor: favoritesOnly
                      ? 'rgba(245, 158, 11, 0.2)'
                      : 'var(--studio-bg-card)',
                    borderColor: favoritesOnly ? '#f59e0b' : 'var(--studio-border)',
                    color: favoritesOnly ? '#fbbf24' : 'var(--studio-text-muted)',
                  }}
                >
                  <Star className={`w-3 h-3 ${favoritesOnly ? 'fill-amber-400' : ''}`} />
                  <span>Fav</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowNewFolder((v) => !v)}
                  title="Crear carpeta en librería"
                  className="p-1 rounded border"
                  style={{
                    backgroundColor: 'var(--studio-bg-card)',
                    borderColor: 'var(--studio-border)',
                    color: 'var(--studio-text-muted)',
                  }}
                >
                  <FolderPlus className="w-3 h-3" />
                </button>
              </div>
            </div>

            {showNewFolder && (
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="Nueva carpeta..."
                  className="flex-1 px-2 py-1 rounded border text-[11px]"
                  style={{
                    backgroundColor: 'var(--studio-bg-elevated)',
                    borderColor: 'var(--studio-accent)',
                    color: 'var(--studio-text)',
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    if (newFolderName.trim()) {
                      onCreateAssetFolder(newFolderName.trim());
                      setFolderFilter(newFolderName.trim());
                      setNewFolderName('');
                      setShowNewFolder(false);
                    }
                  }}
                  className="px-2 py-1 rounded text-[10px] font-bold"
                  style={{
                    backgroundColor: 'var(--studio-accent)',
                    color: 'var(--studio-accent-text)',
                  }}
                >
                  Crear
                </button>
              </div>
            )}

            {/* Search by Name / Category / #Tag / Date */}
            <div
              className="flex items-center gap-1.5 px-2 py-1 rounded-lg border"
              style={{
                backgroundColor: 'var(--studio-bg-elevated)',
                borderColor: 'var(--studio-border)',
              }}
            >
              <Search className="w-3.5 h-3.5 shrink-0 opacity-60" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar por nombre, tipo, #etiqueta o fecha..."
                className="w-full bg-transparent text-[11px] focus:outline-none"
                style={{ color: 'var(--studio-text)' }}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="opacity-60 hover:opacity-100"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Filter Row: Tipo (15 categorías) + Carpeta */}
            <div className="grid grid-cols-2 gap-1">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as 'all' | AssetCategory)}
                title="Filtrar por tipo de recurso"
                className="rounded-lg border px-1.5 py-1 text-[10px] font-mono"
                style={{
                  backgroundColor: 'var(--studio-bg-elevated)',
                  borderColor: 'var(--studio-border)',
                  color: 'var(--studio-text)',
                }}
              >
                <option value="all">Tipo: Todos (15)</option>
                {ASSET_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label} ({categoryCounts[c.id] || 0})
                  </option>
                ))}
              </select>

              <select
                value={folderFilter}
                onChange={(e) => setFolderFilter(e.target.value)}
                title="Filtrar por carpeta"
                className="rounded-lg border px-1.5 py-1 text-[10px] font-mono"
                style={{
                  backgroundColor: 'var(--studio-bg-elevated)',
                  borderColor: 'var(--studio-border)',
                  color: 'var(--studio-text)',
                }}
              >
                <option value="all">Todas Carpetas</option>
                {assetFolders.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>

            {/* Date Filter & Sort Row */}
            <div className="flex items-center gap-1">
              <div
                className="flex items-center gap-1 rounded-lg border px-1.5 py-0.5 flex-1 min-w-0"
                style={{
                  backgroundColor: 'var(--studio-bg-elevated)',
                  borderColor: 'var(--studio-border)',
                }}
              >
                <Calendar className="w-3 h-3 shrink-0 opacity-65" />
                <select
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value as DateFilterMode)}
                  title="Filtrar por fecha"
                  className="bg-transparent text-[10px] font-mono w-full focus:outline-none"
                  style={{ color: 'var(--studio-text)' }}
                >
                  <option value="all">Fecha: Todas</option>
                  <option value="today">Hoy</option>
                  <option value="7d">Últimos 7 días</option>
                  <option value="30d">Últimos 30 días</option>
                </select>
              </div>

              <button
                type="button"
                onClick={() => setDateSort((s) => (s === 'newest' ? 'oldest' : 'newest'))}
                title="Cambiar orden por fecha"
                className="px-2 py-1 rounded-lg border text-[10px] font-mono flex items-center gap-1 shrink-0"
                style={{
                  backgroundColor: 'var(--studio-bg-elevated)',
                  borderColor: 'var(--studio-border)',
                  color: 'var(--studio-text)',
                }}
              >
                <ArrowUpDown className="w-3 h-3" />
                <span>{dateSort === 'newest' ? 'Recientes' : 'Antiguos'}</span>
              </button>
            </div>

            {/* 15 Categories Quick Tabs */}
            <div className="flex flex-wrap gap-1 text-[9px] font-mono">
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className="px-1.5 py-0.5 rounded border"
                style={{
                  backgroundColor:
                    categoryFilter === 'all' ? 'var(--studio-accent)' : 'transparent',
                  color:
                    categoryFilter === 'all'
                      ? 'var(--studio-accent-text)'
                      : 'var(--studio-text-muted)',
                  borderColor:
                    categoryFilter === 'all' ? 'var(--studio-accent)' : 'var(--studio-border)',
                }}
              >
                Todo
              </button>
              {ASSET_CATEGORIES.map((cat) => {
                const active = categoryFilter === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryFilter(active ? 'all' : cat.id)}
                    className="px-1.5 py-0.5 rounded border"
                    style={{
                      backgroundColor: active
                        ? `color-mix(in srgb, ${cat.color} 20%, var(--studio-bg-elevated))`
                        : 'transparent',
                      color: active ? cat.color : 'var(--studio-text-muted)',
                      borderColor: active ? cat.color : 'var(--studio-border)',
                    }}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            {/* #Etiquetas Quick-Filter Bar */}
            {allTags.length > 0 && (
              <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                <Tag className="w-3 h-3 shrink-0 opacity-60" />
                <button
                  type="button"
                  onClick={() => setTagFilter('all')}
                  className="px-1.5 py-0.5 rounded border text-[9px] font-mono shrink-0"
                  style={{
                    backgroundColor:
                      tagFilter === 'all' ? 'var(--studio-bg-elevated)' : 'transparent',
                    borderColor:
                      tagFilter === 'all' ? 'var(--studio-border-strong)' : 'var(--studio-border)',
                    color: tagFilter === 'all' ? 'var(--studio-text)' : 'var(--studio-text-muted)',
                  }}
                >
                  #Todas
                </button>
                {allTags.map((t) => {
                  const active = tagFilter.toLowerCase() === t.toLowerCase();
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTagFilter(active ? 'all' : t)}
                      className="px-1.5 py-0.5 rounded border text-[9px] font-mono shrink-0"
                      style={{
                        backgroundColor: active
                          ? 'color-mix(in srgb, var(--studio-accent) 24%, var(--studio-bg-elevated))'
                          : 'transparent',
                        borderColor: active ? 'var(--studio-accent)' : 'var(--studio-border)',
                        color: active ? 'var(--studio-text)' : 'var(--studio-text-muted)',
                      }}
                    >
                      #{t}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Asset Cards List (Draggable onto CanvasViewport!) */}
            <div className="flex flex-col gap-1.5 max-h-72 overflow-y-auto pr-0.5">
              {filteredItems.map((item) => {
                const metaOpen = expandedMetaId === item.id;
                const bundlePickerOpen = bundleAssignItemId === item.id;
                const catMeta = getAssetCategoryMeta(item.category);
                const audioItem = isAudioCategory(item.category);
                const activePropAngle: 'front' | 'side' | 'threeQuarter' | null = item.propViews
                  ? selectedPropAngleById[item.id] || 'threeQuarter'
                  : null;
                const activeAngleGrid =
                  item.propViews && activePropAngle ? item.propViews[activePropAngle] : null;
                const activeItemForInsert: AssetLibraryItem = activeAngleGrid
                  ? {
                      ...item,
                      pixels: activeAngleGrid,
                      width: activeAngleGrid[0]?.length || item.width,
                      height: activeAngleGrid.length || item.height,
                    }
                  : item;

                return (
                  <div
                    key={item.id}
                    draggable={!audioItem}
                    onDragStart={(e) => {
                      e.dataTransfer.setData(
                        'application/x-pixelclash-asset',
                        JSON.stringify(activeItemForInsert)
                      );
                      e.dataTransfer.effectAllowed = 'copy';
                    }}
                    className="p-2 rounded-xl border flex flex-col gap-1.5"
                    style={{
                      backgroundColor: 'var(--studio-bg-card)',
                      borderColor: 'var(--studio-border)',
                    }}
                    title={
                      !audioItem
                        ? 'Arrastra al lienzo para colocar en coordenadas exactas'
                        : 'Haz clic en Reproducir para escuchar'
                    }
                  >
                    <div className="flex items-start gap-2">
                      <div className="relative shrink-0">
                        <AssetThumb
                          item={activeItemForInsert}
                          isPlayingSound={playingSoundId === item.id}
                          onTogglePlaySound={() => togglePlaySound(item)}
                        />
                        {!audioItem && item.pixels?.length > 0 && (
                          <SmartCanvasExtensionOverlay
                            metrics={
                              item.frames && item.frames.length > 1
                                ? measureSequenceBounds(
                                    item.frames.map((f) => f.pixels),
                                    1
                                  )
                                : measurePixelGridBounds(activeItemForInsert.pixels, 1)
                            }
                            visible={Boolean(metaOpen && assetShowBoundsById[item.id])}
                            mode={assetSmartModeById[item.id] || 'smart'}
                          />
                        )}
                      </div>

                      <div className="flex-1 min-w-0 flex flex-col gap-1">
                        {/* Header: Name + Fav + Info */}
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className="font-bold truncate text-[11px]"
                            style={{ color: 'var(--studio-text)' }}
                          >
                            {item.name}
                          </span>
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateLibraryItem(item.id, { favorite: !item.favorite })
                              }
                              title="Marcar favorito"
                              className="p-0.5"
                            >
                              <Star
                                className={`w-3 h-3 ${
                                  item.favorite ? 'fill-amber-400 text-amber-400' : 'text-slate-500'
                                }`}
                              />
                            </button>
                            <button
                              type="button"
                              onClick={() => setExpandedMetaId(metaOpen ? null : item.id)}
                              title="Metadatos y editar etiquetas"
                              className="p-0.5 text-slate-400 hover:text-white"
                            >
                              <Info className="w-3 h-3" />
                            </button>
                          </div>
                        </div>

                        {/* Inline Metadata: Category · Resolution · Date (Zero Pills) */}
                        <div className="flex flex-wrap items-center gap-1 text-[9.5px] font-mono tabular-nums">
                          <span className="font-semibold" style={{ color: catMeta.color }}>
                            {catMeta.label}
                          </span>
                          <span style={{ color: 'var(--studio-text-muted)' }}>·</span>
                          <span style={{ color: 'var(--studio-text-muted)' }}>
                            {audioItem
                              ? 'Audio'
                              : item.frames && item.frames.length > 1
                              ? `${item.width}×${item.height}px (${item.frames.length}f)`
                              : `${activeItemForInsert.width}×${activeItemForInsert.height}px`}
                          </span>
                          {item.propViews && (
                            <>
                              <span style={{ color: 'var(--studio-text-muted)' }}>·</span>
                              <span className="text-amber-300 font-semibold">3 vistas</span>
                            </>
                          )}
                          <span style={{ color: 'var(--studio-text-muted)' }}>·</span>
                          <span style={{ color: 'var(--studio-text-muted)' }}>
                            {formatAssetDateDisplay(item.metadata?.createdAt || item.createdAt)}
                          </span>
                        </div>

                        {/* Multi-View Prop Strip: Frontal · Lateral · 3/4 */}
                        {item.propViews && (
                          <div className="grid grid-cols-3 gap-1 pt-0.5">
                            {(
                              [
                                { key: 'front', label: 'Frontal', grid: item.propViews.front },
                                { key: 'side', label: 'Lateral', grid: item.propViews.side },
                                { key: 'threeQuarter', label: '3/4', grid: item.propViews.threeQuarter },
                              ] as const
                            ).map((vw) => {
                              const selected = activePropAngle === vw.key;
                              return (
                                <button
                                  key={vw.key}
                                  type="button"
                                  draggable
                                  onDragStart={(e) => {
                                    e.stopPropagation();
                                    const anglePayload: AssetLibraryItem = {
                                      ...item,
                                      pixels: vw.grid,
                                      width: vw.grid[0]?.length || item.width,
                                      height: vw.grid.length || item.height,
                                    };
                                    e.dataTransfer.setData(
                                      'application/x-pixelclash-asset',
                                      JSON.stringify(anglePayload)
                                    );
                                    e.dataTransfer.effectAllowed = 'copy';
                                  }}
                                  onClick={() =>
                                    setSelectedPropAngleById((prev) => ({
                                      ...prev,
                                      [item.id]: vw.key,
                                    }))
                                  }
                                  className="p-1 rounded border flex flex-col items-center gap-0.5 cursor-pointer transition-colors"
                                  style={{
                                    backgroundColor: selected
                                      ? 'color-mix(in srgb, var(--studio-accent) 16%, var(--studio-bg-elevated))'
                                      : '#0b101b',
                                    borderColor: selected
                                      ? 'var(--studio-accent)'
                                      : 'var(--studio-border)',
                                  }}
                                  title={`Seleccionar o arrastrar vista ${vw.label}`}
                                >
                                  <img
                                    src={gridToPreviewDataUrl(vw.grid, 36)}
                                    alt={`${item.name} · ${vw.label}`}
                                    className="w-7 h-7 object-contain pointer-events-none"
                                    style={{ imageRendering: 'pixelated' }}
                                  />
                                  <span
                                    className="text-[8px] font-semibold leading-none"
                                    style={{
                                      color: selected
                                        ? 'var(--studio-text)'
                                        : 'var(--studio-text-muted)',
                                    }}
                                  >
                                    {vw.label}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {/* Inline Clickable #Tags */}
                        {(item.tags || []).length > 0 && (
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            {(item.tags || []).map((t) => {
                              const tagActive = tagFilter.toLowerCase() === t.toLowerCase();
                              return (
                                <button
                                  key={t}
                                  type="button"
                                  onClick={() => setTagFilter(tagActive ? 'all' : t)}
                                  className="text-[9.5px] font-mono hover:underline cursor-pointer"
                                  style={{
                                    color: tagActive ? 'var(--studio-accent)' : 'var(--studio-text-muted)',
                                    fontWeight: tagActive ? 700 : 400,
                                  }}
                                  title={`Filtrar por #${t}`}
                                >
                                  #{t}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {/* Actions Row */}
                        <div className="flex flex-wrap items-center gap-1 pt-0.5">
                          {!audioItem ? (
                            <>
                              <button
                                type="button"
                                onClick={() => onInsertLibraryItem(activeItemForInsert, 'stamp')}
                                className="px-1.5 py-0.5 rounded border text-[10px] font-semibold"
                                style={{
                                  backgroundColor: 'var(--studio-bg-elevated)',
                                  borderColor: 'var(--studio-border-strong)',
                                  color: 'var(--studio-text)',
                                }}
                              >
                                Estampar
                              </button>
                              <button
                                type="button"
                                onClick={() => onInsertLibraryItem(activeItemForInsert, 'new_layer')}
                                className="px-1.5 py-0.5 rounded text-[10px] font-bold flex items-center gap-1"
                                style={{
                                  backgroundColor: 'var(--studio-accent)',
                                  color: 'var(--studio-accent-text)',
                                }}
                              >
                                <Layers className="w-2.5 h-2.5" />
                                <span>+ Capa</span>
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => togglePlaySound(item)}
                              className="px-2 py-0.5 rounded border text-[10px] font-semibold"
                              style={{
                                backgroundColor: 'var(--studio-bg-elevated)',
                                borderColor: catMeta.color,
                                color: catMeta.color,
                              }}
                            >
                              {playingSoundId === item.id ? 'Detener' : 'Reproducir'}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() =>
                              setBundleAssignItemId(bundlePickerOpen ? null : item.id)
                            }
                            title="Añadir este recurso a un Paquete"
                            className="px-1.5 py-0.5 rounded border text-[9px] font-mono flex items-center gap-0.5"
                            style={{
                              backgroundColor: bundlePickerOpen
                                ? 'var(--studio-bg-elevated)'
                                : 'transparent',
                              borderColor: 'var(--studio-border)',
                              color: 'var(--studio-text-muted)',
                            }}
                          >
                            <Package className="w-2.5 h-2.5" />
                            <span>+ Paquete</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDuplicateToUser(item)}
                            title="Duplicar como recurso propio"
                            className="p-1 rounded text-slate-400 hover:text-white"
                          >
                            <Copy className="w-3 h-3" />
                          </button>

                          {item.origin !== 'preset' && (
                            <button
                              type="button"
                              onClick={() => onDeleteLibraryItem(item.id)}
                              title="Eliminar de librería"
                              className="ml-auto p-1 rounded text-slate-500 hover:text-rose-400"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Quick Add to Bundle Selector */}
                    {bundlePickerOpen && (
                      <div
                        className="p-1.5 rounded-lg border flex flex-wrap items-center gap-1 text-[9px]"
                        style={{
                          backgroundColor: 'var(--studio-bg-elevated)',
                          borderColor: 'var(--studio-border-strong)',
                        }}
                      >
                        <span style={{ color: 'var(--studio-text-muted)' }}>Añadir a:</span>
                        {bundles.map((b) => {
                          const alreadyIn = b.itemIds.includes(item.id);
                          return (
                            <button
                              key={b.id}
                              type="button"
                              disabled={alreadyIn}
                              onClick={() => handleAssignItemToBundle(item.id, b.id)}
                              className="px-1.5 py-0.5 rounded border font-semibold disabled:opacity-50"
                              style={{
                                borderColor: b.color,
                                color: alreadyIn ? 'var(--studio-text-muted)' : 'var(--studio-text)',
                              }}
                            >
                              {alreadyIn ? `✓ ${b.name}` : `+ ${b.name}`}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Metadata, Tags & Smart Canvas Adaptable Inspector Drawer */}
                    {metaOpen && (
                      <div
                        className="p-1.5 rounded-lg border flex flex-col gap-1.5 text-[10px]"
                        style={{
                          backgroundColor: 'var(--studio-bg-elevated)',
                          borderColor: 'var(--studio-border)',
                        }}
                      >
                        {!audioItem && item.pixels?.length > 0 && (() => {
                          const assetMode: SmartCanvasMode = assetSmartModeById[item.id] || 'smart';
                          const showAssetBounds = Boolean(assetShowBoundsById[item.id]);
                          const metrics =
                            item.frames && item.frames.length > 1
                              ? measureSequenceBounds(
                                  item.frames.map((f) => f.pixels),
                                  1
                                )
                              : measurePixelGridBounds(item.pixels, 1);

                          const handleResizeAssetCanvas = (nextW: number, nextH: number) => {
                            const cap = assetMode === 'infinite' ? 1024 : 512;
                            const nw = Math.max(8, Math.min(cap, Math.round(nextW)));
                            const nh = Math.max(8, Math.min(cap, Math.round(nextH)));
                            const nextPixels = resizePixelGridCentered(item.pixels, nw, nh);
                            const nextFrames = item.frames
                              ? item.frames.map((f) => ({
                                  ...f,
                                  pixels: resizePixelGridCentered(f.pixels, nw, nh),
                                }))
                              : undefined;
                            onUpdateLibraryItem(item.id, {
                              width: nw,
                              height: nh,
                              pixels: nextPixels,
                              ...(nextFrames ? { frames: nextFrames } : {}),
                            });
                          };

                          const handleFitAssetCanvas = () => {
                            if (item.frames && item.frames.length > 1) {
                              const fitted = fitSequenceToContent(
                                item.frames.map((f) => f.pixels),
                                2,
                                8
                              );
                              onUpdateLibraryItem(item.id, {
                                width: fitted.width,
                                height: fitted.height,
                                pixels: fitted.frames[0] || item.pixels,
                                frames: item.frames.map((f, idx) => ({
                                  ...f,
                                  pixels: fitted.frames[idx] || f.pixels,
                                })),
                              });
                            } else {
                              const fitted = fitPixelGridToContent(item.pixels, 2, 8);
                              const nw = fitted[0]?.length || item.width;
                              const nh = fitted.length || item.height;
                              onUpdateLibraryItem(item.id, {
                                width: nw,
                                height: nh,
                                pixels: fitted,
                              });
                            }
                          };

                          return (
                            <SmartCanvasBar
                              compact
                              title="Lienzo del Asset"
                              mode={assetMode}
                              onChangeMode={(nextMode) =>
                                setAssetSmartModeById((prev) => ({
                                  ...prev,
                                  [item.id]: nextMode,
                                }))
                              }
                              width={item.width}
                              height={item.height}
                              onChangeDimensions={handleResizeAssetCanvas}
                              onFitToContent={handleFitAssetCanvas}
                              metrics={metrics}
                              showExtensionOverlay={showAssetBounds}
                              onToggleExtensionOverlay={() =>
                                setAssetShowBoundsById((prev) => ({
                                  ...prev,
                                  [item.id]: !showAssetBounds,
                                }))
                              }
                              minDim={8}
                              maxDim={assetMode === 'infinite' ? 1024 : 512}
                              unitLabel="px"
                            />
                          );
                        })()}
                        {item.description && (
                          <p className="text-[10px]" style={{ color: 'var(--studio-text-muted)' }}>
                            {item.description}
                          </p>
                        )}
                        <div className="flex justify-between font-mono">
                          <span style={{ color: 'var(--studio-text-muted)' }}>
                            Autor: {item.metadata?.author || item.origin}
                          </span>
                          <span style={{ color: 'var(--studio-text-muted)' }}>
                            Carpeta: {item.folder || 'General'}
                          </span>
                        </div>
                        {item.metadata?.palette && item.metadata.palette.length > 0 && (
                          <div className="flex items-center gap-1">
                            <span className="text-[9px]" style={{ color: 'var(--studio-text-muted)' }}>
                              Paleta:
                            </span>
                            {item.metadata.palette.slice(0, 8).map((c, idx) => (
                              <span
                                key={`${c}-${idx}`}
                                className="w-3 h-3 rounded-sm border border-white/20"
                                style={{ backgroundColor: c }}
                              />
                            ))}
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-1 pt-0.5">
                          {(item.tags || []).map((t) => (
                            <span
                              key={t}
                              className="px-1.5 py-0.2 rounded border text-[9px] font-mono flex items-center gap-0.5"
                              style={{
                                borderColor: 'var(--studio-border-strong)',
                                color: 'var(--studio-text)',
                              }}
                            >
                              <span>#{t}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateLibraryItem(item.id, {
                                    tags: (item.tags || []).filter((x) => x !== t),
                                  })
                                }
                                className="opacity-60 hover:opacity-100"
                              >
                                <X className="w-2.5 h-2.5" />
                              </button>
                            </span>
                          ))}
                          <input
                            type="text"
                            value={tagDraftById[item.id] || ''}
                            onChange={(e) =>
                              setTagDraftById((prev) => ({ ...prev, [item.id]: e.target.value }))
                            }
                            onKeyDown={(e) => {
                              const clean = cleanTagValue(tagDraftById[item.id] || '');
                              if (e.key === 'Enter' && clean) {
                                onUpdateLibraryItem(item.id, {
                                  tags: Array.from(new Set([...(item.tags || []), clean])),
                                });
                                setTagDraftById((prev) => ({ ...prev, [item.id]: '' }));
                              }
                            }}
                            placeholder="+ #tag (Enter)"
                            className="w-24 px-1 py-0.2 rounded border bg-transparent text-[9px] font-mono focus:outline-none"
                            style={{ borderColor: 'var(--studio-border-strong)' }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {filteredItems.length === 0 && (
                <div
                  className="p-3 rounded-lg border text-center flex flex-col items-center gap-1.5"
                  style={{
                    backgroundColor: 'var(--studio-bg-card)',
                    borderColor: 'var(--studio-border)',
                  }}
                >
                  <p className="text-[11px] font-semibold" style={{ color: 'var(--studio-text)' }}>
                    {normalizedItems.length === 0
                      ? 'Tu biblioteca está lista para tus propios assets'
                      : 'Sin resultados con estos filtros'}
                  </p>
                  <p className="text-[10px] leading-snug" style={{ color: 'var(--studio-text-muted)' }}>
                    {normalizedItems.length === 0
                      ? 'Guarda capas, selecciones, grupos, props, tilesets, FX, HUD o arrastra imágenes y audio desde tu PC.'
                      : 'Prueba otra búsqueda o limpia los filtros activos.'}
                  </p>
                </div>
              )}
            </div>
          </div>
        </>
      ) : (
        /* PAQUETES (ASSET BUNDLES) TAB */
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-1">
            <span
              className="text-[10px] font-mono uppercase font-semibold"
              style={{ color: 'var(--studio-text-muted)' }}
            >
              Paquetes Reutilizables
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => bundleImportInputRef.current?.click()}
                className="px-2 py-1 rounded-lg border text-[10px] font-semibold flex items-center gap-1"
                style={{
                  backgroundColor: 'var(--studio-bg-card)',
                  borderColor: 'var(--studio-border)',
                  color: 'var(--studio-text)',
                }}
              >
                <Upload className="w-3 h-3" />
                <span>Importar</span>
              </button>
              <button
                type="button"
                onClick={openNewBundleForm}
                className="px-2 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1"
                style={{
                  backgroundColor: 'var(--studio-accent)',
                  color: 'var(--studio-accent-text)',
                }}
              >
                <Plus className="w-3 h-3" />
                <span>Nuevo Paquete</span>
              </button>
              <input
                ref={bundleImportInputRef}
                type="file"
                accept="application/json,.json"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    handleImportBundleFile(file);
                    e.target.value = '';
                  }
                }}
              />
            </div>
          </div>

          {showNewBundleForm && (
            <div
              className="p-2.5 rounded-xl border flex flex-col gap-2"
              style={{
                backgroundColor: 'var(--studio-bg-card)',
                borderColor: 'var(--studio-accent)',
              }}
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono font-bold uppercase" style={{ color: 'var(--studio-text)' }}>
                  {editingBundleId ? 'Editar Paquete' : 'Crear Nuevo Paquete'}
                </span>
                <button
                  type="button"
                  onClick={() => setShowNewBundleForm(false)}
                  className="opacity-70 hover:opacity-100"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <input
                type="text"
                value={bundleDraftName}
                onChange={(e) => setBundleDraftName(e.target.value)}
                placeholder="Nombre (ej: Escenario Bosque)..."
                className="rounded-lg border px-2 py-1 text-xs focus:outline-none"
                style={{
                  backgroundColor: 'var(--studio-bg-elevated)',
                  borderColor: 'var(--studio-border-strong)',
                  color: 'var(--studio-text)',
                }}
              />

              <input
                type="text"
                value={bundleDraftDesc}
                onChange={(e) => setBundleDraftDesc(e.target.value)}
                placeholder="Descripción (Tiles, FX, Audio, Props...)"
                className="rounded-lg border px-2 py-1 text-[10px] focus:outline-none"
                style={{
                  backgroundColor: 'var(--studio-bg-elevated)',
                  borderColor: 'var(--studio-border)',
                  color: 'var(--studio-text)',
                }}
              />

              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={bundleDraftTags}
                  onChange={(e) => setBundleDraftTags(e.target.value)}
                  placeholder="#Bosque, #Escenario, #NeoGeo"
                  className="flex-1 rounded-lg border px-2 py-1 text-[10px] font-mono focus:outline-none"
                  style={{
                    backgroundColor: 'var(--studio-bg-elevated)',
                    borderColor: 'var(--studio-border)',
                    color: 'var(--studio-text)',
                  }}
                />
                <div className="flex items-center gap-1 shrink-0">
                  {BUNDLE_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setBundleDraftColor(c)}
                      className="w-4 h-4 rounded-full border"
                      style={{
                        backgroundColor: c,
                        borderColor: bundleDraftColor === c ? '#ffffff' : 'transparent',
                        transform: bundleDraftColor === c ? 'scale(1.15)' : undefined,
                      }}
                    />
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between">
                  <span className="text-[9px] font-mono" style={{ color: 'var(--studio-text-muted)' }}>
                    Recursos incluidos ({bundleDraftItemIds.length})
                  </span>
                  <input
                    type="text"
                    value={bundleItemSearch}
                    onChange={(e) => setBundleItemSearch(e.target.value)}
                    placeholder="Filtrar..."
                    className="w-28 rounded border px-1.5 py-0.5 text-[9px]"
                    style={{
                      backgroundColor: 'var(--studio-bg-elevated)',
                      borderColor: 'var(--studio-border)',
                      color: 'var(--studio-text)',
                    }}
                  />
                </div>
                <div className="max-h-32 overflow-y-auto flex flex-col gap-1 pr-0.5">
                  {normalizedItems
                    .filter((it) =>
                      !bundleItemSearch.trim()
                        ? true
                        : it.name.toLowerCase().includes(bundleItemSearch.toLowerCase()) ||
                          getAssetCategoryMeta(it.category)
                            .label.toLowerCase()
                            .includes(bundleItemSearch.toLowerCase())
                    )
                    .map((it) => {
                      const checked = bundleDraftItemIds.includes(it.id);
                      const catMeta = getAssetCategoryMeta(it.category);
                      return (
                        <button
                          key={it.id}
                          type="button"
                          onClick={() =>
                            setBundleDraftItemIds((prev) =>
                              prev.includes(it.id) ? prev.filter((x) => x !== it.id) : [...prev, it.id]
                            )
                          }
                          className="flex items-center justify-between gap-1.5 px-2 py-1 rounded border text-left text-[10px]"
                          style={{
                            backgroundColor: checked
                              ? 'color-mix(in srgb, var(--studio-accent) 16%, var(--studio-bg-elevated))'
                              : 'var(--studio-bg-elevated)',
                            borderColor: checked ? 'var(--studio-accent)' : 'var(--studio-border)',
                            color: 'var(--studio-text)',
                          }}
                        >
                          <span className="truncate font-medium">{it.name}</span>
                          <span
                            className="text-[8px] font-mono px-1 rounded shrink-0"
                            style={{ color: catMeta.color }}
                          >
                            {catMeta.label}
                          </span>
                        </button>
                      );
                    })}
                </div>
              </div>

              <button
                type="button"
                onClick={handleSaveBundleDraft}
                className="py-1.5 rounded-lg font-bold text-[11px]"
                style={{
                  backgroundColor: 'var(--studio-accent)',
                  color: 'var(--studio-accent-text)',
                }}
              >
                {editingBundleId ? 'Guardar Cambios' : 'Crear Paquete'}
              </button>
            </div>
          )}

          {/* Bundle List */}
          <div className="flex flex-col gap-2 max-h-80 overflow-y-auto pr-0.5">
            {bundles.map((bundle) => {
              const bundleItems = bundle.itemIds
                .map((id) => normalizedItems.find((it) => it.id === id))
                .filter((it): it is AssetLibraryItem => Boolean(it));
              const distinctCats = Array.from(
                new Set(bundleItems.map((it) => getAssetCategoryMeta(it.category)))
              );
              return (
                <div
                  key={bundle.id}
                  className="p-2.5 rounded-xl border flex flex-col gap-2"
                  style={{
                    backgroundColor: 'var(--studio-bg-card)',
                    borderColor: 'var(--studio-border)',
                  }}
                >
                  <div className="flex items-start justify-between gap-1">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="font-bold text-xs truncate"
                          style={{ color: 'var(--studio-text)' }}
                        >
                          {bundle.name}
                        </span>
                        <span
                          className="text-[9.5px] font-mono tabular-nums"
                          style={{ color: 'var(--studio-text-muted)' }}
                        >
                          · {bundleItems.length} recursos
                        </span>
                      </div>
                      {bundle.description && (
                        <p className="text-[10px] mt-0.5" style={{ color: 'var(--studio-text-muted)' }}>
                          {bundle.description}
                        </p>
                      )}
                    </div>
                    <span
                      className="text-[9px] font-mono tabular-nums shrink-0"
                      style={{ color: 'var(--studio-text-muted)' }}
                    >
                      {formatAssetDateDisplay(bundle.createdAt)}
                    </span>
                  </div>

                  {/* Included Asset Thumbnails & Categories */}
                  {bundleItems.length > 0 && (
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                      {bundleItems.map((it) => (
                        <div
                          key={it.id}
                          className="flex flex-col items-center gap-0.5 shrink-0"
                          title={`${it.name} (${getAssetCategoryMeta(it.category).label})`}
                        >
                          <AssetThumb
                            item={it}
                            sizePx={34}
                            isPlayingSound={playingSoundId === it.id}
                            onTogglePlaySound={() => togglePlaySound(it)}
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Inline Type Breakdown & #Tags */}
                  {(distinctCats.length > 0 || bundle.tags.length > 0) && (
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[9.5px] font-mono">
                      {distinctCats.map((cat) => (
                        <span key={cat.id} className="font-semibold" style={{ color: cat.color }}>
                          {cat.label}
                        </span>
                      ))}
                      {bundle.tags.map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => {
                            setTagFilter(cleanTagValue(t));
                            setActiveTab('assets');
                          }}
                          className="hover:underline cursor-pointer"
                          style={{ color: 'var(--studio-text-muted)' }}
                        >
                          #{cleanTagValue(t)}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Bundle Actions */}
                  <div className="flex items-center gap-1 pt-0.5">
                    <button
                      type="button"
                      onClick={() => handleApplyBundle(bundle)}
                      className="flex-1 py-1 px-2 rounded-lg text-[10px] font-bold flex items-center justify-center gap-1"
                      style={{
                        backgroundColor: 'var(--studio-accent)',
                        color: 'var(--studio-accent-text)',
                      }}
                    >
                      <Layers className="w-3 h-3" />
                      <span>Insertar Paquete Completo</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditBundleForm(bundle)}
                      title="Editar paquete"
                      className="p-1.5 rounded-lg border text-slate-300 hover:text-white"
                      style={{
                        backgroundColor: 'var(--studio-bg-elevated)',
                        borderColor: 'var(--studio-border)',
                      }}
                    >
                      <Edit3 className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportBundleJson(bundle)}
                      title="Exportar paquete .json"
                      className="p-1.5 rounded-lg border text-slate-300 hover:text-white"
                      style={{
                        backgroundColor: 'var(--studio-bg-elevated)',
                        borderColor: 'var(--studio-border)',
                      }}
                    >
                      <Download className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setBundles((prev) => prev.filter((b) => b.id !== bundle.id))}
                      title="Eliminar paquete"
                      className="p-1.5 rounded-lg border text-slate-400 hover:text-rose-400"
                      style={{
                        backgroundColor: 'var(--studio-bg-elevated)',
                        borderColor: 'var(--studio-border)',
                      }}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
