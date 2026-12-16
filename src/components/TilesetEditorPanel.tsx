import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  Camera,
  CheckSquare,
  Copy,
  Download,
  Edit3,
  FolderPlus,
  Grid,
  LayoutGrid,
  Paintbrush,
  Plus,
  RefreshCw,
  Share2,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  AssetLibraryItem,
  SmartCanvasMode,
  TileCategoryId,
  TileGroup,
  TileItem,
  TilePaintPatternMode,
  TilesetCollection,
  TileToolConfig,
  ToolType,
} from '../types';
import {
  decodeTilesetShareCode,
  encodeTilesetShareCode,
  exportTilesetCollectionToPngAndJson,
  generateCategoryTilePixels,
  loadSavedTilesetLibrary,
  renderTileThumbnailDataUrl,
  saveSavedTilesetLibrary,
  sliceImageFileToTileset,
  TILE_CATEGORIES,
} from '../utils/tilesetEngine';
import { gridToPreviewDataUrl } from '../utils/styleHudEngine';
import {
  fitPixelGridToContent,
  measurePixelGridBounds,
  resizePixelGridCentered,
} from '../utils/smartCanvasEngine';
import { SmartCanvasBar, SmartCanvasExtensionOverlay } from './SmartCanvasBar';
import type { SaveAsAssetDraft } from './SaveAsAssetModal';

interface TilesetEditorPanelProps {
  tilesets: TilesetCollection[];
  onChangeTilesets: (next: TilesetCollection[]) => void;
  tileToolConfig: TileToolConfig;
  onChangeTileToolConfig: (next: TileToolConfig) => void;
  onSelectTool?: (tool: ToolType) => void;
  onCaptureTileFromCanvas?: (tileSize: number) => (string | null)[][] | null;
  libraryItems?: AssetLibraryItem[];
  onRequestSaveAsset?: (payload: SaveAsAssetDraft) => void;
  onNotify?: (msg: string) => void;
}

const TILE_SIZES = [8, 16, 24, 32, 48, 64];

const QUICK_PALETTE = [
  '#f8fafc',
  '#94a3b8',
  '#475569',
  '#0f172a',
  '#22c55e',
  '#15803d',
  '#b45309',
  '#78350f',
  '#38bdf8',
  '#0284c7',
  '#ef4444',
  '#facc15',
];

export const TilesetEditorPanel: React.FC<TilesetEditorPanelProps> = ({
  tilesets,
  onChangeTilesets,
  tileToolConfig,
  onChangeTileToolConfig,
  onSelectTool,
  onCaptureTileFromCanvas,
  libraryItems = [],
  onRequestSaveAsset,
  onNotify,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<TileCategoryId | 'all'>('all');
  const [selectedGroupId, setSelectedGroupId] = useState<string>('all');
  const [showNewTilesetForm, setShowNewTilesetForm] = useState(false);
  const [newTilesetName, setNewTilesetName] = useState('');
  const [newTilesetSize, setNewTilesetSize] = useState<number>(tileToolConfig.tileSize || 16);
  const [showNewGroupForm, setShowNewGroupForm] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newTileCategory, setNewTileCategory] = useState<TileCategoryId>('cesped');

  // Inline Pixel Tile Editor + Smart Canvas state
  const [showPixelEditor, setShowPixelEditor] = useState(false);
  const [editorColor, setEditorColor] = useState('#22c55e');
  const [editorErasing, setEditorErasing] = useState(false);
  const [isPaintingPixels, setIsPaintingPixels] = useState(false);
  const [tileSmartMode, setTileSmartMode] = useState<SmartCanvasMode>('smart');
  const [tileShowBounds, setTileShowBounds] = useState(false);

  // Multi-tile selection toggle
  const [multiSelectMode, setMultiSelectMode] = useState(false);

  // Reusable Tileset Library & Share modal
  const [savedLibrary, setSavedLibrary] = useState<TilesetCollection[]>(() => loadSavedTilesetLibrary());
  const [showLibraryDrawer, setShowLibraryDrawer] = useState(false);
  const [libraryFilterQuery, setLibraryFilterQuery] = useState('');
  const [paletteDragOver, setPaletteDragOver] = useState(false);
  const [shareCodeInput, setShareCodeInput] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const replaceImgInputRef = useRef<HTMLInputElement>(null);

  const activeTileset = useMemo(
    () =>
      tilesets.find((ts) => ts.id === tileToolConfig.activeTilesetId) ||
      tilesets[0] ||
      null,
    [tilesets, tileToolConfig.activeTilesetId]
  );

  const activeTile = useMemo(
    () =>
      activeTileset?.tiles.find((t) => t.id === tileToolConfig.activeTileId) ||
      activeTileset?.tiles[0] ||
      null,
    [activeTileset, tileToolConfig.activeTileId]
  );

  const activeTileMetrics = useMemo(
    () => measurePixelGridBounds(activeTile?.pixels, 1),
    [activeTile]
  );

  const thumbCache = useMemo(() => {
    const map = new Map<string, string>();
    if (!activeTileset) return map;
    for (const tile of activeTileset.tiles) {
      map.set(tile.id, renderTileThumbnailDataUrl(tile, 36));
    }
    return map;
  }, [activeTileset]);

  const filteredTiles = useMemo(() => {
    if (!activeTileset) return [];
    return activeTileset.tiles.filter((tile) => {
      if (selectedCategory !== 'all' && tile.category !== selectedCategory) return false;
      if (selectedGroupId !== 'all' && tile.groupId !== selectedGroupId) return false;
      return true;
    });
  }, [activeTileset, selectedCategory, selectedGroupId]);

  const updateActiveTileset = (updater: (ts: TilesetCollection) => TilesetCollection) => {
    if (!activeTileset) return;
    onChangeTilesets(
      tilesets.map((ts) => (ts.id === activeTileset.id ? updater(ts) : ts))
    );
  };

  const handleSelectTile = (tile: TileItem, isMultiTrigger: boolean) => {
    if (!activeTileset) return;
    if (isMultiTrigger || multiSelectMode) {
      const prevIds = tileToolConfig.multiTileIds || [tileToolConfig.activeTileId];
      const exists = prevIds.includes(tile.id);
      const nextIds = exists
        ? prevIds.filter((id) => id !== tile.id)
        : [...prevIds, tile.id];
      const sanitized = nextIds.length > 0 ? nextIds : [tile.id];
      onChangeTileToolConfig({
        ...tileToolConfig,
        activeTilesetId: activeTileset.id,
        activeTileId: tile.id,
        multiTileIds: sanitized,
        multiCols: Math.min(4, Math.max(1, Math.ceil(Math.sqrt(sanitized.length)))),
        paintMode: sanitized.length > 1 ? 'multi' : tileToolConfig.paintMode,
        tileSize: activeTileset.tileSize,
      });
      onSelectTool?.('tile');
      return;
    }

    onChangeTileToolConfig({
      ...tileToolConfig,
      activeTilesetId: activeTileset.id,
      activeTileId: tile.id,
      multiTileIds: [tile.id],
      tileSize: activeTileset.tileSize,
      mode: tileToolConfig.mode === 'erase' ? 'draw' : tileToolConfig.mode,
    });
    onSelectTool?.('tile');
  };

  const handleCreateTileset = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newTilesetName.trim() || `Tileset ${tilesets.length + 1}`;
    const sz = Math.max(8, Math.min(64, newTilesetSize));
    const starterTile: TileItem = {
      id: `tile-${Date.now()}-0`,
      name: `${TILE_CATEGORIES.find((c) => c.id === newTileCategory)?.label || 'Tile'} Base`,
      category: newTileCategory,
      groupId: 'grp-base',
      width: sz,
      height: sz,
      pixels: generateCategoryTilePixels(newTileCategory, sz, 15),
      autotileSupported: true,
    };
    const created: TilesetCollection = {
      id: `ts-${Date.now()}`,
      name: cleanName,
      tileSize: sz,
      createdAt: new Date().toISOString(),
      groups: [{ id: 'grp-base', name: 'Base', color: '#10b981' }],
      tiles: [starterTile],
    };
    onChangeTilesets([created, ...tilesets]);
    onChangeTileToolConfig({
      ...tileToolConfig,
      activeTilesetId: created.id,
      activeTileId: starterTile.id,
      tileSize: sz,
    });
    setNewTilesetName('');
    setShowNewTilesetForm(false);
    setSelectedCategory('all');
    setSelectedGroupId('all');
    onNotify?.(`Tileset "${created.name}" (${sz}×${sz}px) creado.`);
  };

  const handleImportTilesetFile = async (file: File) => {
    try {
      if (file.name.toLowerCase().endsWith('.json')) {
        const text = await file.text();
        const decoded = decodeTilesetShareCode(text);
        if (decoded) {
          onChangeTilesets([decoded, ...tilesets]);
          if (decoded.tiles[0]) {
            onChangeTileToolConfig({
              ...tileToolConfig,
              activeTilesetId: decoded.id,
              activeTileId: decoded.tiles[0].id,
              tileSize: decoded.tileSize,
            });
          }
          onNotify?.(`Tileset JSON "${decoded.name}" importado.`);
          return;
        }
      }
      const sz = tileToolConfig.tileSize || 16;
      const imported = await sliceImageFileToTileset(file, sz);
      onChangeTilesets([imported, ...tilesets]);
      const firstTile = imported.tiles[0];
      if (firstTile) {
        onChangeTileToolConfig({
          ...tileToolConfig,
          activeTilesetId: imported.id,
          activeTileId: firstTile.id,
          tileSize: imported.tileSize,
        });
      }
      setSelectedCategory('all');
      setSelectedGroupId('all');
      onNotify?.(`Tileset importado: ${imported.name} (${imported.tiles.length} tiles de ${sz}×${sz}px).`);
    } catch {
      onNotify?.('No se pudo importar el tileset seleccionado.');
    }
  };

  const handleExportTileset = async () => {
    if (!activeTileset) return;
    await exportTilesetCollectionToPngAndJson(activeTileset);
    onNotify?.(`Exportado "${activeTileset.name}" (.png + .tileset.json).`);
  };

  const handleCreateGroup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTileset) return;
    const clean = newGroupName.trim();
    if (!clean) return;
    const palette = ['#22c55e', '#38bdf8', '#f59e0b', '#a855f7', '#f43f5e'];
    const grp: TileGroup = {
      id: `grp-${Date.now()}`,
      name: clean,
      color: palette[activeTileset.groups.length % palette.length],
    };
    updateActiveTileset((ts) => ({ ...ts, groups: [...ts.groups, grp] }));
    setSelectedGroupId(grp.id);
    setNewGroupName('');
    setShowNewGroupForm(false);
  };

  const handleAddGeneratedTile = (cat: TileCategoryId) => {
    if (!activeTileset) return;
    const meta = TILE_CATEGORIES.find((c) => c.id === cat) || TILE_CATEGORIES[0];
    const sz = activeTileset.tileSize;
    const newTile: TileItem = {
      id: `tile-${cat}-${Date.now()}`,
      name: `${meta.label} #${activeTileset.tiles.length + 1}`,
      category: cat,
      groupId: selectedGroupId !== 'all' ? selectedGroupId : activeTileset.groups[0]?.id || null,
      width: sz,
      height: sz,
      pixels: generateCategoryTilePixels(cat, sz, 15),
      autotileSupported: true,
    };
    updateActiveTileset((ts) => ({ ...ts, tiles: [...ts.tiles, newTile] }));
    onChangeTileToolConfig({
      ...tileToolConfig,
      activeTilesetId: activeTileset.id,
      activeTileId: newTile.id,
      tileSize: sz,
    });
  };

  const resamplePixelsToTile = (
    src: (string | null)[][],
    tileSize: number
  ): (string | null)[][] => {
    const sh = src.length;
    const sw = src[0]?.length || 0;
    const out: (string | null)[][] = Array.from({ length: tileSize }, () =>
      Array<string | null>(tileSize).fill(null)
    );
    if (sh === 0 || sw === 0) return out;
    for (let y = 0; y < tileSize; y++) {
      const sy = Math.min(sh - 1, Math.floor((y / tileSize) * sh));
      for (let x = 0; x < tileSize; x++) {
        const sx = Math.min(sw - 1, Math.floor((x / tileSize) * sw));
        out[y][x] = src[sy]?.[sx] ?? null;
      }
    }
    return out;
  };

  const visualLibraryAssets = useMemo(() => {
    const q = libraryFilterQuery.trim().toLowerCase();
    return libraryItems.filter((item) => {
      const srcGrid = item.pixels?.length ? item.pixels : item.frames?.[0]?.pixels;
      if (!srcGrid || srcGrid.length === 0) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [libraryItems, libraryFilterQuery]);

  const handleImportLibraryAssetAsTile = (asset: AssetLibraryItem, sliceSheet: boolean = false) => {
    const srcGrid = asset.pixels?.length ? asset.pixels : asset.frames?.[0]?.pixels;
    if (!srcGrid || srcGrid.length === 0) return;

    const targetSize = activeTileset?.tileSize || tileToolConfig.tileSize || 16;
    const targetCategory: TileCategoryId =
      selectedCategory === 'all' ? 'decoracion' : selectedCategory;

    if (sliceSheet && srcGrid[0] && (srcGrid[0].length >= targetSize * 2 || srcGrid.length >= targetSize * 2)) {
      const cols = Math.max(1, Math.floor(srcGrid[0].length / targetSize));
      const rows = Math.max(1, Math.floor(srcGrid.length / targetSize));
      const slicedTiles: TileItem[] = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const tilePixels: (string | null)[][] = Array.from({ length: targetSize }, (_, dy) =>
            Array.from({ length: targetSize }, (_, dx) => srcGrid[r * targetSize + dy]?.[c * targetSize + dx] ?? null)
          );
          const hasPx = tilePixels.some((row) => row.some((p) => p !== null));
          if (!hasPx) continue;
          slicedTiles.push({
            id: `tile-lib-${Date.now()}-${r}-${c}`,
            name: `${asset.name} (${c + 1},${r + 1})`,
            category: targetCategory,
            groupId: selectedGroupId !== 'all' ? selectedGroupId : activeTileset?.groups[0]?.id || 'grp-lib',
            width: targetSize,
            height: targetSize,
            pixels: tilePixels,
            autotileSupported: true,
          });
        }
      }
      if (slicedTiles.length > 0) {
        if (activeTileset) {
          updateActiveTileset((ts) => ({ ...ts, tiles: [...ts.tiles, ...slicedTiles] }));
          onChangeTileToolConfig({
            ...tileToolConfig,
            activeTilesetId: activeTileset.id,
            activeTileId: slicedTiles[0].id,
            tileSize: targetSize,
          });
        } else {
          const created: TilesetCollection = {
            id: `ts-lib-${Date.now()}`,
            name: asset.name,
            tileSize: targetSize,
            createdAt: new Date().toISOString(),
            groups: [{ id: 'grp-lib', name: 'Biblioteca', color: '#38bdf8' }],
            tiles: slicedTiles,
          };
          onChangeTilesets([created, ...tilesets]);
          onChangeTileToolConfig({
            ...tileToolConfig,
            activeTilesetId: created.id,
            activeTileId: slicedTiles[0].id,
            tileSize: targetSize,
          });
        }
        onNotify?.(`"${asset.name}" dividido en ${slicedTiles.length} tiles desde Biblioteca.`);
        return;
      }
    }

    const newTile: TileItem = {
      id: `tile-lib-${Date.now()}`,
      name: asset.name,
      category: targetCategory,
      groupId: selectedGroupId !== 'all' ? selectedGroupId : activeTileset?.groups[0]?.id || 'grp-lib',
      width: targetSize,
      height: targetSize,
      pixels: resamplePixelsToTile(srcGrid, targetSize),
      autotileSupported: true,
    };

    if (activeTileset) {
      updateActiveTileset((ts) => ({ ...ts, tiles: [...ts.tiles, newTile] }));
      onChangeTileToolConfig({
        ...tileToolConfig,
        activeTilesetId: activeTileset.id,
        activeTileId: newTile.id,
        tileSize: targetSize,
      });
    } else {
      const created: TilesetCollection = {
        id: `ts-lib-${Date.now()}`,
        name: `Tileset ${asset.name}`,
        tileSize: targetSize,
        createdAt: new Date().toISOString(),
        groups: [{ id: 'grp-lib', name: 'Biblioteca', color: '#38bdf8' }],
        tiles: [newTile],
      };
      onChangeTilesets([created, ...tilesets]);
      onChangeTileToolConfig({
        ...tileToolConfig,
        activeTilesetId: created.id,
        activeTileId: newTile.id,
        tileSize: targetSize,
      });
    }
    onSelectTool?.('tile');
    onNotify?.(`Tile "${asset.name}" importado desde Biblioteca.`);
  };

  const handleDuplicateActiveTile = () => {
    if (!activeTileset || !activeTile) return;
    const clone: TileItem = {
      ...activeTile,
      id: `tile-dup-${Date.now()}`,
      name: `${activeTile.name} (Copia)`,
      pixels: activeTile.pixels.map((r) => [...r]),
      tags: activeTile.tags ? [...activeTile.tags] : undefined,
    };
    updateActiveTileset((ts) => ({ ...ts, tiles: [...ts.tiles, clone] }));
    onChangeTileToolConfig({ ...tileToolConfig, activeTileId: clone.id });
    onNotify?.(`Tile "${activeTile.name}" duplicado.`);
  };

  const handleReplaceActiveTileFromCanvas = () => {
    if (!activeTileset || !activeTile || !onCaptureTileFromCanvas) return;
    const captured = onCaptureTileFromCanvas(activeTileset.tileSize);
    if (!captured) {
      onNotify?.('El lienzo está vacío para reemplazar el tile.');
      return;
    }
    updateActiveTileset((ts) => ({
      ...ts,
      tiles: ts.tiles.map((t) =>
        t.id === activeTile.id ? { ...t, pixels: captured, autotileSupported: false } : t
      ),
    }));
    onNotify?.(`Tile "${activeTile.name}" reemplazado con la captura del lienzo.`);
  };

  const handleReplaceActiveTileFromFile = async (file: File) => {
    if (!activeTileset || !activeTile) return;
    try {
      const imp = await sliceImageFileToTileset(file, activeTileset.tileSize);
      const first = imp.tiles[0];
      if (!first) return;
      updateActiveTileset((ts) => ({
        ...ts,
        tiles: ts.tiles.map((t) =>
          t.id === activeTile.id ? { ...t, pixels: first.pixels, autotileSupported: false } : t
        ),
      }));
      onNotify?.(`Tile "${activeTile.name}" reemplazado desde "${file.name}".`);
    } catch {
      onNotify?.('No se pudo reemplazar el tile con esa imagen.');
    }
  };

  const handleResizeActiveTile = (nextW: number, nextH: number) => {
    if (!activeTileset || !activeTile) return;
    const cap = tileSmartMode === 'infinite' ? 256 : 128;
    const nw = Math.max(8, Math.min(cap, Math.round(nextW)));
    const nh = Math.max(8, Math.min(cap, Math.round(nextH)));
    const resized = resizePixelGridCentered(activeTile.pixels, nw, nh);
    updateActiveTileset((ts) => ({
      ...ts,
      tiles: ts.tiles.map((t) =>
        t.id === activeTile.id
          ? { ...t, width: nw, height: nh, pixels: resized, autotileSupported: false }
          : t
      ),
    }));
  };

  const handleFitActiveTileToContent = () => {
    if (!activeTileset || !activeTile) return;
    const fitted = fitPixelGridToContent(activeTile.pixels, 2, 8);
    const nw = fitted[0]?.length || activeTile.width;
    const nh = fitted.length || activeTile.height;
    updateActiveTileset((ts) => ({
      ...ts,
      tiles: ts.tiles.map((t) =>
        t.id === activeTile.id
          ? { ...t, width: nw, height: nh, pixels: fitted, autotileSupported: false }
          : t
      ),
    }));
    onNotify?.(`Tile "${activeTile.name}" ajustado a ${nw}×${nh}px.`);
  };

  const handlePaintEditorPixel = (px: number, py: number) => {
    if (!activeTileset || !activeTile) return;
    const val = editorErasing ? null : editorColor;
    const canExpand = !editorErasing && (tileSmartMode === 'smart' || tileSmartMode === 'infinite');
    const cap = tileSmartMode === 'infinite' ? 256 : 128;
    const touchesX = px <= 0 || px >= activeTile.width - 1;
    const touchesY = py <= 0 || py >= activeTile.height - 1;

    updateActiveTileset((ts) => ({
      ...ts,
      tiles: ts.tiles.map((t) => {
        if (t.id !== activeTile.id) return t;
        const nextPixels = t.pixels.map((row, ry) =>
          ry === py ? row.map((cell, rx) => (rx === px ? val : cell)) : row
        );
        if (canExpand && (touchesX || touchesY)) {
          const nw = touchesX ? Math.min(cap, t.width + 8) : t.width;
          const nh = touchesY ? Math.min(cap, t.height + 8) : t.height;
          if (nw !== t.width || nh !== t.height) {
            return {
              ...t,
              width: nw,
              height: nh,
              pixels: resizePixelGridCentered(nextPixels, nw, nh),
              autotileSupported: false,
            };
          }
        }
        return { ...t, pixels: nextPixels, autotileSupported: false };
      }),
    }));
  };

  const handleCaptureFromCanvas = () => {
    if (!activeTileset || !onCaptureTileFromCanvas) return;
    const sz = activeTileset.tileSize;
    const captured = onCaptureTileFromCanvas(sz);
    if (!captured) {
      onNotify?.('No hay contenido en el lienzo para capturar como tile.');
      return;
    }
    const cat: TileCategoryId = selectedCategory === 'all' ? newTileCategory : selectedCategory;
    const newTile: TileItem = {
      id: `tile-cap-${Date.now()}`,
      name: `Captura ${sz}×${sz} #${activeTileset.tiles.length + 1}`,
      category: cat,
      groupId: selectedGroupId !== 'all' ? selectedGroupId : activeTileset.groups[0]?.id || null,
      width: sz,
      height: sz,
      pixels: captured,
      autotileSupported: false,
    };
    updateActiveTileset((ts) => ({ ...ts, tiles: [...ts.tiles, newTile] }));
    onChangeTileToolConfig({
      ...tileToolConfig,
      activeTilesetId: activeTileset.id,
      activeTileId: newTile.id,
      tileSize: sz,
    });
    onSelectTool?.('tile');
    onNotify?.(`Tile de ${sz}×${sz}px capturado desde la capa activa.`);
  };

  const handleMoveTile = (tileId: string, dir: -1 | 1) => {
    if (!activeTileset) return;
    const idx = activeTileset.tiles.findIndex((t) => t.id === tileId);
    if (idx < 0) return;
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= activeTileset.tiles.length) return;
    updateActiveTileset((ts) => {
      const next = [...ts.tiles];
      const [item] = next.splice(idx, 1);
      next.splice(targetIdx, 0, item);
      return { ...ts, tiles: next };
    });
  };

  const handleAssignActiveTileName = (name: string) => {
    if (!activeTileset || !activeTile) return;
    updateActiveTileset((ts) => ({
      ...ts,
      tiles: ts.tiles.map((t) => (t.id === activeTile.id ? { ...t, name } : t)),
    }));
  };

  const handleAssignActiveTileCategory = (cat: TileCategoryId) => {
    if (!activeTileset || !activeTile) return;
    updateActiveTileset((ts) => ({
      ...ts,
      tiles: ts.tiles.map((t) => (t.id === activeTile.id ? { ...t, category: cat } : t)),
    }));
  };

  const handleAssignActiveTileGroup = (groupId: string) => {
    if (!activeTileset || !activeTile) return;
    updateActiveTileset((ts) => ({
      ...ts,
      tiles: ts.tiles.map((t) =>
        t.id === activeTile.id ? { ...t, groupId: groupId === 'none' ? null : groupId } : t
      ),
    }));
  };

  const handleDeleteTile = (tileId: string) => {
    if (!activeTileset || activeTileset.tiles.length <= 1) return;
    const remaining = activeTileset.tiles.filter((t) => t.id !== tileId);
    updateActiveTileset((ts) => ({ ...ts, tiles: remaining }));
    if (tileToolConfig.activeTileId === tileId && remaining[0]) {
      onChangeTileToolConfig({ ...tileToolConfig, activeTileId: remaining[0].id });
    }
  };

  const handleSaveToReusableLibrary = () => {
    if (!activeTileset) return;
    const copy: TilesetCollection = {
      ...activeTileset,
      id: `libts-${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    const next = [copy, ...savedLibrary];
    setSavedLibrary(next);
    saveSavedTilesetLibrary(next);
    setShowLibraryDrawer(true);
    onNotify?.(`Tileset "${activeTileset.name}" guardado en Biblioteca Reutilizable.`);
  };

  const handleLoadFromReusableLibrary = (col: TilesetCollection) => {
    const loaded: TilesetCollection = {
      ...col,
      id: `ts-${Date.now()}`,
    };
    onChangeTilesets([loaded, ...tilesets]);
    if (loaded.tiles[0]) {
      onChangeTileToolConfig({
        ...tileToolConfig,
        activeTilesetId: loaded.id,
        activeTileId: loaded.tiles[0].id,
        tileSize: loaded.tileSize,
      });
    }
    onNotify?.(`Tileset "${loaded.name}" cargado en el proyecto actual.`);
  };

  const handleCopyShareCode = async () => {
    if (!activeTileset) return;
    const code = encodeTilesetShareCode(activeTileset);
    setShareCodeInput(code);
    try {
      await navigator.clipboard.writeText(code);
      onNotify?.('Código de Tileset copiado al portapapeles.');
    } catch {
      onNotify?.('Código generado abajo para copiar manualmente.');
    }
  };

  const handleImportShareCode = () => {
    const decoded = decodeTilesetShareCode(shareCodeInput);
    if (!decoded) {
      onNotify?.('El código o JSON de Tileset no es válido.');
      return;
    }
    onChangeTilesets([decoded, ...tilesets]);
    if (decoded.tiles[0]) {
      onChangeTileToolConfig({
        ...tileToolConfig,
        activeTilesetId: decoded.id,
        activeTileId: decoded.tiles[0].id,
        tileSize: decoded.tileSize,
      });
    }
    setShareCodeInput('');
    onNotify?.(`Tileset compartido "${decoded.name}" importado.`);
  };

  return (
    <div className="flex flex-col gap-3 text-[11px]" style={{ color: 'var(--studio-text)' }}>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/webp,image/gif,image/jpeg,.json"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleImportTilesetFile(f);
          e.target.value = '';
        }}
      />
      <input
        ref={replaceImgInputRef}
        type="file"
        accept="image/png,image/webp,image/gif,image/jpeg"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleReplaceActiveTileFromFile(f);
          e.target.value = '';
        }}
      />

      {/* Active Tileset Collection Bar */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-1">
          <span className="text-[10px] font-semibold uppercase tracking-wider opacity-75">
            Colección Tileset
          </span>
          <span className="text-[10px] font-mono tabular-nums opacity-70">
            {activeTileset ? `${activeTileset.tiles.length} tiles · ${activeTileset.tileSize}px` : '0 tiles'}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <select
            value={activeTileset?.id || ''}
            onChange={(e) => {
              const target = tilesets.find((ts) => ts.id === e.target.value);
              if (!target) return;
              onChangeTileToolConfig({
                ...tileToolConfig,
                activeTilesetId: target.id,
                activeTileId: target.tiles[0]?.id || '',
                tileSize: target.tileSize,
              });
            }}
            className="flex-1 h-7 px-2 rounded border text-[11px] font-medium outline-none min-w-0"
            style={{
              backgroundColor: 'var(--studio-bg-elevated)',
              borderColor: 'var(--studio-border-strong)',
              color: 'var(--studio-text)',
            }}
          >
            {tilesets.map((ts) => (
              <option key={ts.id} value={ts.id} style={{ backgroundColor: '#131722' }}>
                {ts.name} ({ts.tileSize}×{ts.tileSize})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setShowNewTilesetForm((v) => !v)}
            title="Crear nuevo Tileset"
            className="h-7 px-2 rounded border text-[10px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 hover:bg-white/5"
            style={{
              backgroundColor: showNewTilesetForm ? 'var(--studio-accent)' : 'var(--studio-bg-elevated)',
              color: showNewTilesetForm ? 'var(--studio-accent-text)' : 'var(--studio-text)',
              borderColor: showNewTilesetForm ? 'var(--studio-accent)' : 'var(--studio-border)',
            }}
          >
            <Plus className="w-3 h-3" />
            <span>Crear</span>
          </button>
        </div>

        {/* Import / Export / Activate Tool / Biblioteca */}
        <div className="grid grid-cols-4 gap-1">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="h-7 px-1 rounded border text-[9.5px] font-medium flex items-center justify-center gap-1 whitespace-nowrap hover:bg-white/5"
            style={{ backgroundColor: 'var(--studio-bg-elevated)', borderColor: 'var(--studio-border)' }}
            title="Importar hoja de tiles (PNG/JSON)"
          >
            <Upload className="w-3 h-3 text-sky-400" />
            <span>Importar</span>
          </button>
          <button
            type="button"
            onClick={() => void handleExportTileset()}
            disabled={!activeTileset}
            className="h-7 px-1 rounded border text-[9.5px] font-medium flex items-center justify-center gap-1 whitespace-nowrap hover:bg-white/5 disabled:opacity-40"
            style={{ backgroundColor: 'var(--studio-bg-elevated)', borderColor: 'var(--studio-border)' }}
            title="Exportar Tileset (.png + .tileset.json)"
          >
            <Download className="w-3 h-3 text-emerald-400" />
            <span>Exportar</span>
          </button>
          <button
            type="button"
            onClick={() => setShowLibraryDrawer((v) => !v)}
            className="h-7 px-1 rounded border text-[9.5px] font-medium flex items-center justify-center gap-1 whitespace-nowrap hover:bg-white/5"
            style={{
              backgroundColor: showLibraryDrawer ? 'rgba(245,158,11,0.18)' : 'var(--studio-bg-elevated)',
              borderColor: showLibraryDrawer ? '#f59e0b' : 'var(--studio-border)',
            }}
            title="Biblioteca Reutilizable y Compartir"
          >
            <BookmarkPlus className="w-3 h-3 text-amber-400" />
            <span>Biblio</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectTool?.('tile')}
            className="h-7 px-1 rounded border text-[9.5px] font-semibold flex items-center justify-center gap-1 whitespace-nowrap"
            style={{
              backgroundColor: 'rgba(16,185,129,0.16)',
              borderColor: 'rgba(16,185,129,0.45)',
              color: '#6ee7b7',
            }}
            title="Activar Herramienta Tiles en el lienzo (Shift+T)"
          >
            <Paintbrush className="w-3 h-3" />
            <span>Pintar</span>
          </button>
        </div>
      </div>

      {/* Pintura de Tiles Mode Bar (Individual, Múltiples, Repetición, Relleno + Autotiling) */}
      <div
        className="p-2 rounded-lg border flex flex-col gap-1.5"
        style={{ backgroundColor: 'var(--studio-bg-elevated)', borderColor: 'var(--studio-border)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-wider opacity-75">
            Pintura de Tiles
          </span>
          <label className="flex items-center gap-1 text-[10px] cursor-pointer">
            <input
              type="checkbox"
              checked={tileToolConfig.autotile}
              onChange={(e) =>
                onChangeTileToolConfig({ ...tileToolConfig, autotile: e.target.checked })
              }
            />
            <span className="font-medium text-emerald-300">Autotiling</span>
          </label>
        </div>
        <div className="grid grid-cols-4 gap-1">
          {(
            [
              { id: 'single', label: 'Individual' },
              { id: 'multi', label: 'Múltiples' },
              { id: 'repeat', label: 'Repetir' },
              { id: 'smart_fill', label: 'Relleno' },
            ] as { id: TilePaintPatternMode; label: string }[]
          ).map((pm) => {
            const active = tileToolConfig.paintMode === pm.id;
            return (
              <button
                key={pm.id}
                type="button"
                onClick={() => {
                  onChangeTileToolConfig({ ...tileToolConfig, paintMode: pm.id });
                  if (pm.id === 'multi') setMultiSelectMode(true);
                  onSelectTool?.('tile');
                }}
                className="py-1 px-1 rounded border text-[9.5px] font-medium truncate"
                style={{
                  backgroundColor: active ? 'var(--studio-accent)' : 'var(--studio-bg-card)',
                  color: active ? 'var(--studio-accent-text)' : 'var(--studio-text-muted)',
                  borderColor: active ? 'var(--studio-accent)' : 'var(--studio-border)',
                }}
              >
                {pm.label}
              </button>
            );
          })}
        </div>
        {tileToolConfig.paintMode === 'multi' && (
          <div className="flex items-center justify-between text-[9.5px] opacity-85 pt-0.5">
            <span>
              Brocha múltiple: {(tileToolConfig.multiTileIds || []).length} tile(s) ·{' '}
              {tileToolConfig.multiCols || 2} cols
            </span>
            <button
              type="button"
              onClick={() => setMultiSelectMode((v) => !v)}
              className="text-sky-400 hover:underline font-medium"
            >
              {multiSelectMode ? 'Listo' : 'Elegir tiles'}
            </button>
          </div>
        )}
      </div>

      {/* Reusable Tileset Library & Share Drawer */}
      {showLibraryDrawer && (
        <div
          className="p-2.5 rounded-lg border flex flex-col gap-2"
          style={{
            backgroundColor: 'var(--studio-bg-elevated)',
            borderColor: 'var(--studio-border-strong)',
          }}
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold text-amber-300">
              Biblioteca de Tilesets Reutilizables ({savedLibrary.length})
            </span>
            <button
              type="button"
              onClick={handleSaveToReusableLibrary}
              disabled={!activeTileset}
              className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/50 text-amber-200 text-[9.5px] font-semibold"
            >
              Guardar Actual
            </button>
          </div>

          {savedLibrary.length === 0 ? (
            <div className="text-[10px] opacity-70 text-center py-1">
              Guarda cualquier tileset para reutilizarlo en otros proyectos.
            </div>
          ) : (
            <div className="flex flex-col gap-1 max-h-32 overflow-y-auto">
              {savedLibrary.map((lib) => (
                <div
                  key={lib.id}
                  className="flex items-center justify-between gap-1 px-2 py-1 rounded border text-[10px]"
                  style={{ borderColor: 'var(--studio-border)', backgroundColor: 'var(--studio-bg-card)' }}
                >
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{lib.name}</div>
                    <div className="text-[9px] opacity-70 font-mono">
                      {lib.tiles.length} tiles · {lib.tileSize}px
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleLoadFromReusableLibrary(lib)}
                      className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-semibold"
                    >
                      Cargar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next = savedLibrary.filter((x) => x.id !== lib.id);
                        setSavedLibrary(next);
                        saveSavedTilesetLibrary(next);
                      }}
                      className="p-0.5 text-rose-400 hover:opacity-80"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Importar desde Biblioteca de Assets */}
          <div className="flex flex-col gap-1.5 pt-1 border-t" style={{ borderColor: 'var(--studio-border)' }}>
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] font-semibold text-sky-300">
                Importar desde Biblioteca ({visualLibraryAssets.length})
              </span>
              <input
                type="text"
                value={libraryFilterQuery}
                onChange={(e) => setLibraryFilterQuery(e.target.value)}
                placeholder="Filtrar assets..."
                className="w-28 h-5 px-1.5 rounded border text-[9px] outline-none"
                style={{
                  backgroundColor: 'var(--studio-bg-card)',
                  borderColor: 'var(--studio-border)',
                  color: 'var(--studio-text)',
                }}
              />
            </div>
            {visualLibraryAssets.length === 0 ? (
              <div className="text-[9.5px] opacity-65 py-1">
                Guarda sprites, tiles o props en la Biblioteca para importarlos aquí o arrástralos directo a la paleta.
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-1 max-h-36 overflow-y-auto pr-0.5">
                {visualLibraryAssets.slice(0, 16).map((asset) => {
                  const srcGrid = asset.pixels?.length ? asset.pixels : asset.frames?.[0]?.pixels || [];
                  const previewUrl = gridToPreviewDataUrl(srcGrid, 40);
                  const sz = activeTileset?.tileSize || 16;
                  const canSlice = srcGrid.length >= sz * 2 || (srcGrid[0]?.length || 0) >= sz * 2;
                  return (
                    <div
                      key={asset.id}
                      className="flex items-center gap-1.5 p-1 rounded border text-left"
                      style={{
                        borderColor: 'var(--studio-border)',
                        backgroundColor: 'var(--studio-bg-card)',
                      }}
                    >
                      <div className="w-7 h-7 rounded bg-slate-950/70 shrink-0 flex items-center justify-center overflow-hidden">
                        {previewUrl && (
                          <img
                            src={previewUrl}
                            alt={asset.name}
                            className="w-full h-full object-contain"
                            style={{ imageRendering: 'pixelated' }}
                          />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-[9px] font-semibold truncate">{asset.name}</div>
                        <div className="flex items-center gap-1 mt-0.5">
                          <button
                            type="button"
                            onClick={() => handleImportLibraryAssetAsTile(asset, false)}
                            className="px-1 py-0.5 rounded bg-emerald-600/80 hover:bg-emerald-500 text-white text-[8px] font-semibold"
                            title={`Añadir como 1 tile de ${sz}×${sz}px`}
                          >
                            +Tile
                          </button>
                          {canSlice && (
                            <button
                              type="button"
                              onClick={() => handleImportLibraryAssetAsTile(asset, true)}
                              className="px-1 py-0.5 rounded bg-sky-600/80 hover:bg-sky-500 text-white text-[8px] font-semibold"
                              title={`Dividir en múltiples tiles de ${sz}×${sz}px`}
                            >
                              Rebanar
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Shareable Code / JSON */}
          <div className="flex flex-col gap-1 pt-1 border-t" style={{ borderColor: 'var(--studio-border)' }}>
            <div className="flex items-center justify-between">
              <span className="text-[9.5px] opacity-80">Compartir / Pegar código Tileset</span>
              <button
                type="button"
                onClick={() => void handleCopyShareCode()}
                className="text-[9.5px] text-sky-400 flex items-center gap-1 hover:underline"
              >
                <Share2 className="w-3 h-3" />
                <span>Copiar código</span>
              </button>
            </div>
            <div className="flex items-center gap-1">
              <input
                type="text"
                value={shareCodeInput}
                onChange={(e) => setShareCodeInput(e.target.value)}
                placeholder="Pega código PXTS1:... o JSON"
                className="flex-1 h-6 px-1.5 rounded border text-[9.5px] font-mono outline-none"
                style={{
                  backgroundColor: 'var(--studio-bg-card)',
                  borderColor: 'var(--studio-border)',
                  color: 'var(--studio-text)',
                }}
              />
              <button
                type="button"
                onClick={handleImportShareCode}
                className="h-6 px-2 rounded bg-sky-600 text-white text-[9.5px] font-semibold"
              >
                Importar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Inline Create Tileset Form */}
      {showNewTilesetForm && (
        <form
          onSubmit={handleCreateTileset}
          className="p-2.5 rounded-lg border flex flex-col gap-2"
          style={{
            backgroundColor: 'var(--studio-bg-elevated)',
            borderColor: 'var(--studio-border-strong)',
          }}
        >
          <div className="text-[10px] font-semibold">Nuevo Tileset</div>
          <input
            type="text"
            value={newTilesetName}
            onChange={(e) => setNewTilesetName(e.target.value)}
            placeholder="Nombre (ej. Templo Piedra)"
            className="h-7 px-2 rounded border text-[11px] outline-none"
            style={{
              backgroundColor: 'var(--studio-bg-card)',
              borderColor: 'var(--studio-border)',
              color: 'var(--studio-text)',
            }}
          />
          <div className="flex items-center gap-1.5">
            <select
              value={newTilesetSize}
              onChange={(e) => setNewTilesetSize(Number(e.target.value) || 16)}
              className="h-7 px-2 rounded border text-[10px] font-mono outline-none"
              style={{
                backgroundColor: 'var(--studio-bg-card)',
                borderColor: 'var(--studio-border)',
                color: 'var(--studio-text)',
              }}
            >
              {TILE_SIZES.map((sz) => (
                <option key={sz} value={sz} style={{ backgroundColor: '#131722' }}>
                  {sz}×{sz} px
                </option>
              ))}
            </select>
            <select
              value={newTileCategory}
              onChange={(e) => setNewTileCategory(e.target.value as TileCategoryId)}
              className="flex-1 h-7 px-2 rounded border text-[10px] outline-none"
              style={{
                backgroundColor: 'var(--studio-bg-card)',
                borderColor: 'var(--studio-border)',
                color: 'var(--studio-text)',
              }}
            >
              {TILE_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id} style={{ backgroundColor: '#131722' }}>
                  {c.label}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="h-7 px-2.5 rounded text-[10px] font-semibold whitespace-nowrap"
              style={{ backgroundColor: 'var(--studio-accent)', color: 'var(--studio-accent-text)' }}
            >
              Crear
            </button>
          </div>
        </form>
      )}

      {/* Tile Groups Filter & Creation */}
      {activeTileset && (
        <div className="flex flex-col gap-1.5 pt-2 border-t" style={{ borderColor: 'var(--studio-border)' }}>
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider opacity-75">
              Grupos de Tiles
            </span>
            <button
              type="button"
              onClick={() => setShowNewGroupForm((v) => !v)}
              className="text-[10px] font-medium flex items-center gap-1 opacity-80 hover:opacity-100 whitespace-nowrap"
            >
              <FolderPlus className="w-3 h-3 text-amber-400" />
              <span>Nuevo Grupo</span>
            </button>
          </div>

          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => setSelectedGroupId('all')}
              className="h-6 px-2 rounded text-[10px] font-medium whitespace-nowrap shrink-0 border"
              style={{
                backgroundColor: selectedGroupId === 'all' ? 'var(--studio-accent)' : 'var(--studio-bg-elevated)',
                color: selectedGroupId === 'all' ? 'var(--studio-accent-text)' : 'var(--studio-text-muted)',
                borderColor: selectedGroupId === 'all' ? 'var(--studio-accent)' : 'var(--studio-border)',
              }}
            >
              Todos
            </button>
            {activeTileset.groups.map((grp) => {
              const active = selectedGroupId === grp.id;
              return (
                <button
                  key={grp.id}
                  type="button"
                  onClick={() => setSelectedGroupId(grp.id)}
                  className="h-6 px-2 rounded text-[10px] font-medium whitespace-nowrap shrink-0 border"
                  style={{
                    backgroundColor: active ? 'var(--studio-bg-card)' : 'var(--studio-bg-elevated)',
                    color: active ? 'var(--studio-text)' : 'var(--studio-text-muted)',
                    borderColor: active ? grp.color : 'var(--studio-border)',
                  }}
                >
                  {grp.name}
                </button>
              );
            })}
          </div>

          {showNewGroupForm && (
            <form onSubmit={handleCreateGroup} className="flex items-center gap-1">
              <input
                type="text"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                placeholder="Nombre del grupo..."
                className="flex-1 h-6 px-2 rounded border text-[10px] outline-none"
                style={{
                  backgroundColor: 'var(--studio-bg-elevated)',
                  borderColor: 'var(--studio-border-strong)',
                  color: 'var(--studio-text)',
                }}
              />
              <button
                type="submit"
                className="h-6 px-2 rounded text-[10px] font-semibold whitespace-nowrap"
                style={{ backgroundColor: 'var(--studio-accent)', color: 'var(--studio-accent-text)' }}
              >
                Añadir
              </button>
            </form>
          )}
        </div>
      )}

      {/* Tile Categories Filter Bar */}
      <div className="flex flex-col gap-1 pt-2 border-t" style={{ borderColor: 'var(--studio-border)' }}>
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-semibold uppercase tracking-wider opacity-75">
            Categorías ({TILE_CATEGORIES.length})
          </span>
          {onCaptureTileFromCanvas && (
            <button
              type="button"
              onClick={handleCaptureFromCanvas}
              className="text-[10px] font-medium flex items-center gap-1 text-sky-300 hover:text-sky-200 whitespace-nowrap"
              title={`Captura ${activeTileset?.tileSize || 16}×${activeTileset?.tileSize || 16}px desde la capa actual`}
            >
              <Camera className="w-3 h-3" />
              <span>Capturar Capa</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className="h-6 px-2 rounded border text-[10px] font-medium whitespace-nowrap"
            style={{
              backgroundColor: selectedCategory === 'all' ? 'var(--studio-accent)' : 'var(--studio-bg-elevated)',
              color: selectedCategory === 'all' ? 'var(--studio-accent-text)' : 'var(--studio-text-muted)',
              borderColor: selectedCategory === 'all' ? 'var(--studio-accent)' : 'var(--studio-border)',
            }}
          >
            Todas
          </button>
          {TILE_CATEGORIES.map((cat) => {
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className="h-6 px-2 rounded border text-[10px] font-medium whitespace-nowrap"
                style={{
                  backgroundColor: active ? `color-mix(in srgb, ${cat.accent} 24%, var(--studio-bg-elevated))` : 'var(--studio-bg-elevated)',
                  color: active ? 'var(--studio-text)' : 'var(--studio-text-muted)',
                  borderColor: active ? cat.accent : 'var(--studio-border)',
                }}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Paleta de Tiles with Miniatura, Nombre & Categoría + Drop desde Biblioteca */}
      <div
        className="flex flex-col gap-1.5 rounded-lg transition-colors"
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes('application/x-pixelclash-asset')) {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
            if (!paletteDragOver) setPaletteDragOver(true);
          }
        }}
        onDragLeave={() => setPaletteDragOver(false)}
        onDrop={(e) => {
          setPaletteDragOver(false);
          const assetId = e.dataTransfer.getData('application/x-pixelclash-asset');
          if (!assetId) return;
          e.preventDefault();
          const found = libraryItems.find((x) => x.id === assetId);
          if (found) handleImportLibraryAssetAsTile(found, false);
        }}
        style={{
          outline: paletteDragOver ? '1.5px dashed #38bdf8' : undefined,
          outlineOffset: paletteDragOver ? '2px' : undefined,
        }}
      >
        <div className="flex items-center justify-between gap-1">
          <span className="text-[10px] font-semibold uppercase tracking-wider opacity-75">
            Paleta de Tiles
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMultiSelectMode((v) => !v)}
              className="text-[10px] font-medium flex items-center gap-1 whitespace-nowrap"
              style={{ color: multiSelectMode ? '#facc15' : 'var(--studio-text-muted)' }}
              title="Seleccionar múltiples tiles para brocha compuesta"
            >
              <CheckSquare className="w-3 h-3" />
              <span>Multi</span>
            </button>
            <button
              type="button"
              onClick={() =>
                handleAddGeneratedTile(selectedCategory === 'all' ? newTileCategory : selectedCategory)
              }
              className="text-[10px] font-medium flex items-center gap-1 text-emerald-300 hover:text-emerald-200 whitespace-nowrap"
            >
              <Plus className="w-3 h-3" />
              <span>Añadir Tile</span>
            </button>
          </div>
        </div>

        {filteredTiles.length === 0 ? (
          <div
            className="p-3 rounded-lg border text-center flex flex-col items-center gap-1.5"
            style={{ borderColor: 'var(--studio-border)', backgroundColor: 'var(--studio-bg-elevated)' }}
          >
            <LayoutGrid className="w-5 h-5 opacity-40" />
            <span className="text-[10px] opacity-70">
              No hay tiles en esta categoría. Arrastra un asset de Biblioteca o genera uno.
            </span>
            <button
              type="button"
              onClick={() =>
                handleAddGeneratedTile(selectedCategory === 'all' ? 'suelo' : selectedCategory)
              }
              className="h-6 px-2.5 rounded text-[10px] font-semibold"
              style={{ backgroundColor: 'var(--studio-accent)', color: 'var(--studio-accent-text)' }}
            >
              Generar Tile
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-1.5 max-h-64 overflow-y-auto pr-0.5">
            {filteredTiles.map((tile) => {
              const isSelected = activeTile?.id === tile.id;
              const isInMulti = (tileToolConfig.multiTileIds || []).includes(tile.id);
              const thumb = thumbCache.get(tile.id);
              const catMeta = TILE_CATEGORIES.find((c) => c.id === tile.category);
              return (
                <button
                  key={tile.id}
                  type="button"
                  onClick={(e) => handleSelectTile(tile, e.shiftKey || e.ctrlKey)}
                  title={`${tile.name} · ${catMeta?.label || tile.category} (${tile.width}×${tile.height})`}
                  className="rounded border p-1 flex flex-col items-center gap-1 relative transition-colors text-left"
                  style={{
                    backgroundColor: 'var(--studio-bg-card)',
                    borderColor: isSelected
                      ? '#10b981'
                      : isInMulti && tileToolConfig.paintMode === 'multi'
                      ? '#facc15'
                      : 'var(--studio-border)',
                    boxShadow: isSelected ? 'inset 0 0 0 1px #10b981' : undefined,
                  }}
                >
                  <div className="w-9 h-9 flex items-center justify-center rounded-sm bg-slate-950/60">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={tile.name}
                        className="w-full h-full object-contain"
                        style={{ imageRendering: 'pixelated' }}
                      />
                    ) : (
                      <Grid className="w-4 h-4 opacity-40" />
                    )}
                  </div>
                  <div className="w-full min-w-0 text-center">
                    <div className="text-[9px] font-semibold truncate text-slate-100 leading-tight">
                      {tile.name}
                    </div>
                    <div
                      className="text-[8px] truncate leading-tight"
                      style={{ color: catMeta?.accent || '#94a3b8' }}
                    >
                      {catMeta?.label || tile.category}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Selected Tile Inspector, Duplicar, Reemplazar, Organizar & Pixel Editor */}
      {activeTile && activeTileset && (
        <div
          className="p-2.5 rounded-lg border flex flex-col gap-2"
          style={{ borderColor: 'var(--studio-border)', backgroundColor: 'var(--studio-bg-elevated)' }}
        >
          <div className="flex items-center gap-2">
            <div
              className="w-9 h-9 rounded border p-0.5 shrink-0 flex items-center justify-center"
              style={{ borderColor: 'var(--studio-border-strong)', backgroundColor: 'var(--studio-bg-card)' }}
            >
              {thumbCache.get(activeTile.id) && (
                <img
                  src={thumbCache.get(activeTile.id)}
                  alt={activeTile.name}
                  className="w-full h-full object-contain"
                  style={{ imageRendering: 'pixelated' }}
                />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <input
                type="text"
                value={activeTile.name}
                onChange={(e) => handleAssignActiveTileName(e.target.value)}
                className="w-full bg-transparent text-[11px] font-semibold outline-none border-b border-transparent focus:border-slate-600 truncate"
              />
              <div className="text-[10px] opacity-70 font-mono tabular-nums">
                {activeTile.width}×{activeTile.height}px ·{' '}
                {activeTile.autotileSupported ? 'Autotile 4-bit' : 'Estático'}
              </div>
            </div>
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={() => handleMoveTile(activeTile.id, -1)}
                title="Subir en orden"
                className="w-6 h-6 rounded border flex items-center justify-center hover:bg-white/5"
                style={{ borderColor: 'var(--studio-border)' }}
              >
                <ArrowUp className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => handleMoveTile(activeTile.id, 1)}
                title="Bajar en orden"
                className="w-6 h-6 rounded border flex items-center justify-center hover:bg-white/5"
                style={{ borderColor: 'var(--studio-border)' }}
              >
                <ArrowDown className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => handleDeleteTile(activeTile.id)}
                disabled={activeTileset.tiles.length <= 1}
                title="Eliminar tile"
                className="w-6 h-6 rounded border flex items-center justify-center hover:bg-rose-500/20 disabled:opacity-35"
                style={{ borderColor: 'var(--studio-border)' }}
              >
                <Trash2 className="w-3 h-3 text-rose-400" />
              </button>
            </div>
          </div>

          {/* Tile Actions: Editar tile, Duplicar, Reemplazar */}
          <div className="grid grid-cols-3 gap-1">
            <button
              type="button"
              onClick={() => setShowPixelEditor((v) => !v)}
              className="py-1 px-1.5 rounded border text-[9.5px] font-semibold flex items-center justify-center gap-1"
              style={{
                backgroundColor: showPixelEditor ? 'var(--studio-accent)' : 'var(--studio-bg-card)',
                color: showPixelEditor ? 'var(--studio-accent-text)' : 'var(--studio-text)',
                borderColor: showPixelEditor ? 'var(--studio-accent)' : 'var(--studio-border)',
              }}
            >
              <Edit3 className="w-3 h-3" />
              <span>Editar tile</span>
            </button>
            <button
              type="button"
              onClick={handleDuplicateActiveTile}
              className="py-1 px-1.5 rounded border text-[9.5px] font-medium flex items-center justify-center gap-1 hover:bg-white/5"
              style={{ backgroundColor: 'var(--studio-bg-card)', borderColor: 'var(--studio-border)' }}
            >
              <Copy className="w-3 h-3 text-sky-400" />
              <span>Duplicar</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onCaptureTileFromCanvas
                  ? handleReplaceActiveTileFromCanvas()
                  : replaceImgInputRef.current?.click()
              }
              onContextMenu={(e) => {
                e.preventDefault();
                replaceImgInputRef.current?.click();
              }}
              title="Reemplaza este tile desde el lienzo (clic derecho para subir imagen)"
              className="py-1 px-1.5 rounded border text-[9.5px] font-medium flex items-center justify-center gap-1 hover:bg-white/5"
              style={{ backgroundColor: 'var(--studio-bg-card)', borderColor: 'var(--studio-border)' }}
            >
              <RefreshCw className="w-3 h-3 text-amber-400" />
              <span>Reemplazar</span>
            </button>
          </div>

          {onRequestSaveAsset && (
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() =>
                  onRequestSaveAsset({
                    suggestedName: activeTile.name || 'Tile',
                    suggestedCategory: 'tilesets',
                    suggestedTags: ['#Tileset', `#${activeTile.category}`],
                    sourceKind: 'tileset',
                    width: activeTile.width,
                    height: activeTile.height,
                    pixels: activeTile.pixels.map((r) => [...r]),
                  })
                }
                className="py-1 px-1.5 rounded border text-[9.5px] font-semibold flex items-center justify-center gap-1 hover:bg-emerald-500/15"
                style={{
                  backgroundColor: 'var(--studio-bg-card)',
                  borderColor: 'var(--studio-border)',
                  color: '#6ee7b7',
                }}
              >
                <BookmarkPlus className="w-3 h-3" />
                <span>Guardar Tile</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const cols = Math.min(4, Math.max(1, activeTileset.tiles.length));
                  const rows = Math.max(1, Math.ceil(activeTileset.tiles.length / cols));
                  const tsSize = activeTileset.tileSize || 16;
                  const sheetW = cols * tsSize;
                  const sheetH = rows * tsSize;
                  const sheet: (string | null)[][] = Array.from({ length: sheetH }, () =>
                    Array(sheetW).fill(null)
                  );
                  activeTileset.tiles.forEach((tile, idx) => {
                    const cx = (idx % cols) * tsSize;
                    const cy = Math.floor(idx / cols) * tsSize;
                    for (let y = 0; y < Math.min(tsSize, tile.pixels.length); y++) {
                      for (let x = 0; x < Math.min(tsSize, tile.pixels[y]?.length || 0); x++) {
                        sheet[cy + y][cx + x] = tile.pixels[y][x];
                      }
                    }
                  });
                  onRequestSaveAsset({
                    suggestedName: activeTileset.name || 'Tileset',
                    suggestedCategory: 'tilesets',
                    suggestedTags: ['#Tileset', '#Escenario'],
                    sourceKind: 'tileset',
                    width: sheetW,
                    height: sheetH,
                    pixels: sheet,
                  });
                }}
                className="py-1 px-1.5 rounded border text-[9.5px] font-semibold flex items-center justify-center gap-1 hover:bg-emerald-500/15"
                style={{
                  backgroundColor: 'var(--studio-bg-card)',
                  borderColor: 'var(--studio-border)',
                  color: '#34d399',
                }}
              >
                <BookmarkPlus className="w-3 h-3" />
                <span>Guardar Tileset</span>
              </button>
            </div>
          )}

          {/* Inline Pixel Tile Editor + 3x3 Seamless Tiling Preview */}
          {showPixelEditor && (
            <div
              className="p-2 rounded border flex flex-col gap-2"
              style={{ backgroundColor: '#090d16', borderColor: 'var(--studio-border-strong)' }}
              onPointerUp={() => setIsPaintingPixels(false)}
              onPointerLeave={() => setIsPaintingPixels(false)}
            >
              <div className="flex items-center justify-between gap-1 text-[9.5px]">
                <span className="font-semibold text-sky-300">
                  Editor de Píxeles ({activeTile.width}×{activeTile.height})
                </span>
                <div className="flex items-center gap-1">
                  <input
                    type="color"
                    value={editorColor}
                    onChange={(e) => {
                      setEditorColor(e.target.value);
                      setEditorErasing(false);
                    }}
                    className="w-5 h-5 rounded border border-slate-700 bg-transparent cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => setEditorErasing((v) => !v)}
                    className={`px-1.5 py-0.5 rounded border text-[9px] ${
                      editorErasing ? 'border-rose-500 bg-rose-500/20 text-rose-200' : 'border-slate-700 text-slate-300'
                    }`}
                  >
                    Borrador
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1">
                {QUICK_PALETTE.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => {
                      setEditorColor(hex);
                      setEditorErasing(false);
                    }}
                    className="w-4 h-4 rounded-sm border"
                    style={{
                      backgroundColor: hex,
                      borderColor: !editorErasing && editorColor === hex ? '#ffffff' : 'rgba(255,255,255,0.2)',
                    }}
                  />
                ))}
              </div>

              <SmartCanvasBar
                compact
                title="Lienzo Tile"
                mode={tileSmartMode}
                onChangeMode={setTileSmartMode}
                width={activeTile.width}
                height={activeTile.height}
                onChangeDimensions={handleResizeActiveTile}
                onFitToContent={handleFitActiveTileToContent}
                metrics={activeTileMetrics}
                showExtensionOverlay={tileShowBounds}
                onToggleExtensionOverlay={() => setTileShowBounds((v) => !v)}
                minDim={8}
                maxDim={tileSmartMode === 'infinite' ? 256 : 128}
                unitLabel="px"
              />

              <div className="flex items-start gap-2">
                <div className="relative flex-1 min-w-0">
                  <div
                    className="grid border border-slate-700 w-full select-none touch-none"
                    style={{
                      gridTemplateColumns: `repeat(${activeTile.width}, minmax(0, 1fr))`,
                      aspectRatio: `${activeTile.width} / ${Math.max(1, activeTile.height)}`,
                    }}
                  >
                    {activeTile.pixels.map((row, py) =>
                      row.map((cell, px) => (
                        <div
                          key={`${px}-${py}`}
                          onPointerDown={() => {
                            setIsPaintingPixels(true);
                            handlePaintEditorPixel(px, py);
                          }}
                          onPointerEnter={() => {
                            if (isPaintingPixels) handlePaintEditorPixel(px, py);
                          }}
                          className="border-[0.5px] border-slate-800/40 cursor-crosshair"
                          style={{ backgroundColor: cell || 'transparent' }}
                        />
                      ))
                    )}
                  </div>
                  <SmartCanvasExtensionOverlay
                    metrics={activeTileMetrics}
                    visible={tileShowBounds}
                    mode={tileSmartMode}
                  />
                </div>

                {/* 3x3 Repeat Preview */}
                <div className="flex flex-col items-center gap-1 shrink-0">
                  <span className="text-[8.5px] opacity-70">3×3 Repetición</span>
                  <div className="grid grid-cols-3 border border-slate-700 bg-slate-950 w-16 h-16">
                    {Array.from({ length: 9 }).map((_, idx) => (
                      <img
                        key={idx}
                        src={thumbCache.get(activeTile.id) || ''}
                        alt=""
                        className="w-full h-full object-cover"
                        style={{ imageRendering: 'pixelated' }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-1.5">
            <label className="flex flex-col gap-0.5 text-[10px]">
              <span className="opacity-70">Categoría</span>
              <select
                value={activeTile.category}
                onChange={(e) => handleAssignActiveTileCategory(e.target.value as TileCategoryId)}
                className="h-6 px-1.5 rounded border text-[10px] outline-none"
                style={{
                  backgroundColor: 'var(--studio-bg-card)',
                  borderColor: 'var(--studio-border)',
                  color: 'var(--studio-text)',
                }}
              >
                {TILE_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id} style={{ backgroundColor: '#131722' }}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-0.5 text-[10px]">
              <span className="opacity-70">Grupo</span>
              <select
                value={activeTile.groupId || 'none'}
                onChange={(e) => handleAssignActiveTileGroup(e.target.value)}
                className="h-6 px-1.5 rounded border text-[10px] outline-none"
                style={{
                  backgroundColor: 'var(--studio-bg-card)',
                  borderColor: 'var(--studio-border)',
                  color: 'var(--studio-text)',
                }}
              >
                <option value="none" style={{ backgroundColor: '#131722' }}>
                  Sin grupo
                </option>
                {activeTileset.groups.map((g) => (
                  <option key={g.id} value={g.id} style={{ backgroundColor: '#131722' }}>
                    {g.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      )}
    </div>
  );
};

