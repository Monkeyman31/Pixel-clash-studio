import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Columns,
  Crosshair,
  EyeOff,
  Focus,
  Grid,
  Hand,
  Lock,
  Magnet,
  Maximize2,
  Merge,
  Minus,
  MousePointer,
  Plus,
  Rows,
  Scan,
  Scissors,
  Sparkles,
  Square,
  Trash2,
  Unlock,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  SpritesheetCellConfig,
  SpritesheetCellStatus,
  SpritesheetSnapConfig,
} from '../types';
import {
  ImportedReferenceSession,
  applySnapToSpritesheetRect,
  autoDetectSpritesheetFrames,
  buildSpritesheetManualGrid,
  createSpritesheetBoxCell,
  extractConfirmedFramesFromManualGrid,
  insertSpritesheetDivider,
  mergeSpritesheetCells,
  rebuildCellsFromDividers,
  removeSpritesheetCell,
  removeSpritesheetDivider,
  reorderSpritesheetCells,
  splitSpritesheetCell,
  toggleSpritesheetCellLock,
  trimSpritesheetCellToSilhouette,
  updateSpritesheetCellRect,
  updateSpritesheetDivider,
} from '../utils/referenceAnalysisEngine';

export interface SpritesheetPrepEditorProps {
  session: ImportedReferenceSession;
  onChangeSession: (next: ImportedReferenceSession) => void;
  onConfirmSprites: (updatedSession?: ImportedReferenceSession) => void;
  onNotify?: (msg: string) => void;
  expanded?: boolean;
}

type PrepTool = 'select' | 'draw_box' | 'pan';
type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

const ZOOM_PRESETS = [0.25, 0.5, 1, 2, 4, 8, 16] as const;

export const SpritesheetPrepEditor: React.FC<SpritesheetPrepEditorProps> = ({
  session,
  onChangeSession,
  onConfirmSprites,
  onNotify,
  expanded = false,
}) => {
  const [cols, setCols] = useState<number>(session.gridCols || 4);
  const [rows, setRows] = useState<number>(session.gridRows || 1);
  const [margin, setMargin] = useState<number>(session.marginX || 0);
  const [spacingX, setSpacingX] = useState<number>(session.spacingX || 0);
  const [spacingY, setSpacingY] = useState<number>(session.spacingY || 0);

  const [tool, setTool] = useState<PrepTool>('select');
  const [clusterGapPx, setClusterGapPx] = useState<number>(4);
  const [showGridDrawer, setShowGridDrawer] = useState<boolean>(false);

  const [selectedCellIds, setSelectedCellIds] = useState<string[]>([]);
  const [selectedDivider, setSelectedDivider] = useState<{
    axis: 'col' | 'row';
    index: number;
  } | null>(null);
  const [placeDividerAxis, setPlaceDividerAxis] = useState<'col' | 'row' | null>(null);

  const [snapConfig, setSnapConfig] = useState<SpritesheetSnapConfig>({
    snapToDetected: true,
    snapToTransparency: false,
    snapToGrid: false,
    gridStep: 8,
  });

  // Zoom & Pan state
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 12, y: 12 });
  const [spacePressed, setSpacePressed] = useState<boolean>(false);

  // Draft box while user draws a new free crop box
  const [draftBox, setDraftBox] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const hasCenteredRef = useRef<string | null>(null);

  const dragOpRef = useRef<
    | null
    | { kind: 'pan'; startClientX: number; startClientY: number; startPanX: number; startPanY: number }
    | { kind: 'divider'; axis: 'col' | 'row'; index: number }
    | { kind: 'draw'; startX: number; startY: number }
    | {
        kind: 'move_box';
        cellId: string;
        startX: number;
        startY: number;
        origX: number;
        origY: number;
        width: number;
        height: number;
      }
    | {
        kind: 'resize_box';
        cellId: string;
        handle: ResizeHandle;
        startX: number;
        startY: number;
        origX: number;
        origY: number;
        origW: number;
        origH: number;
      }
  >(null);

  const manualGrid = useMemo(() => {
    if (session.spritesheetGrid) return session.spritesheetGrid;
    if (session.rawImage) {
      return buildSpritesheetManualGrid(
        session.rawImage,
        cols,
        rows,
        margin,
        margin,
        spacingX,
        spacingY
      );
    }
    return null;
  }, [session.spritesheetGrid, session.rawImage, cols, rows, margin, spacingX, spacingY]);

  const panelInputBg: React.CSSProperties = {
    backgroundColor: 'var(--studio-bg-card)',
    borderColor: 'var(--studio-border)',
    color: 'var(--studio-text)',
  };

  const rawImg = session.rawImage;

  const centerView = useCallback(() => {
    if (!rawImg || !viewportRef.current) return;
    const rect = viewportRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const pad = 20;
    const fitZoom = Math.min(
      (rect.width - pad * 2) / Math.max(1, rawImg.width),
      (rect.height - pad * 2) / Math.max(1, rawImg.height)
    );
    const clampedFit = Math.max(0.25, Math.min(8, Number(fitZoom.toFixed(2))));
    const nextPanX = Math.round((rect.width - rawImg.width * clampedFit) * 0.5);
    const nextPanY = Math.round((rect.height - rawImg.height * clampedFit) * 0.5);
    setZoom(clampedFit);
    setPan({ x: nextPanX, y: nextPanY });
  }, [rawImg]);

  // Center spritesheet on initial load or when switching to expanded modal
  useEffect(() => {
    if (!rawImg) return;
    const key = `${session.sourceName}-${rawImg.width}x${rawImg.height}-${expanded ? 'exp' : 'side'}`;
    if (hasCenteredRef.current !== key) {
      hasCenteredRef.current = key;
      const id = window.requestAnimationFrame(() => centerView());
      return () => window.cancelAnimationFrame(id);
    }
  }, [rawImg, session.sourceName, expanded, centerView]);

  // Attach non-passive wheel listener for smooth zoom (Wheel & Ctrl+Wheel)
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || !rawImg) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const rect = el.getBoundingClientRect();
      const cursorX = e.clientX - rect.left;
      const cursorY = e.clientY - rect.top;

      // Ctrl + Wheel gives finer precision step; standard wheel uses crisp step
      const stepFactor = e.ctrlKey || e.metaKey ? 1.07 : 1.22;
      const direction = e.deltaY < 0 ? 1 : -1;

      setZoom((prevZoom) => {
        const nextZoom = Math.max(
          0.25,
          Math.min(16, Number((direction > 0 ? prevZoom * stepFactor : prevZoom / stepFactor).toFixed(3)))
        );
        const ratio = nextZoom / prevZoom;
        setPan((prevPan) => ({
          x: Math.round(cursorX - (cursorX - prevPan.x) * ratio),
          y: Math.round(cursorY - (cursorY - prevPan.y) * ratio),
        }));
        return nextZoom;
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [rawImg]);

  // Track Spacebar for quick canvas panning
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && document.activeElement === viewportRef.current) {
        e.preventDefault();
        setSpacePressed(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  if (!rawImg || !manualGrid) {
    return (
      <div
        className="p-3 rounded-lg border text-[10px] opacity-75 text-center"
        style={{
          backgroundColor: 'var(--studio-bg-panel)',
          borderColor: 'var(--studio-border)',
        }}
      >
        Carga una imagen PNG/WEBP/JPG en Modo Sheet para detectar y recortar fotogramas.
      </div>
    );
  }

  const commitGrid = (nextGrid: typeof manualGrid) => {
    onChangeSession({
      ...session,
      mode: 'spritesheet',
      spritesheetGrid: nextGrid,
    });
  };

  const applyZoomAtCenter = (targetZoom: number) => {
    const clamped = Math.max(0.25, Math.min(16, targetZoom));
    const el = viewportRef.current;
    if (!el) {
      setZoom(clamped);
      return;
    }
    const rect = el.getBoundingClientRect();
    const cx = rect.width * 0.5;
    const cy = rect.height * 0.5;
    const ratio = clamped / zoom;
    setPan((prev) => ({
      x: Math.round(cx - (cx - prev.x) * ratio),
      y: Math.round(cy - (cy - prev.y) * ratio),
    }));
    setZoom(clamped);
  };

  const handleAutoDetect = (mode: 'auto' | 'silhouette') => {
    const lockedCount = manualGrid.cells.filter((c) => c.locked).length;
    const nextGrid = autoDetectSpritesheetFrames(rawImg, manualGrid, mode, clusterGapPx);
    commitGrid(nextGrid);
    setSelectedCellIds([]);
    setSelectedDivider(null);
    const activeCount = nextGrid.cells.filter((c) => c.status === 'keep').length;
    onNotify?.(
      mode === 'silhouette'
        ? `Detección por silueta: ${activeCount} sprites localizados${
            lockedCount > 0 ? ` (${lockedCount} bloqueados intactos)` : ''
          }.`
        : `Detección automática: ${activeCount} fotogramas detectados${
            lockedCount > 0 ? ` (${lockedCount} bloqueados intactos)` : ''
          }.`
    );
  };

  const handleApplyUniformGrid = () => {
    const nextGrid = buildSpritesheetManualGrid(
      rawImg,
      cols,
      rows,
      margin,
      margin,
      spacingX,
      spacingY
    );
    const mergedWithLocked = rebuildCellsFromDividers(
      rawImg,
      nextGrid.colDividers,
      nextGrid.rowDividers,
      manualGrid.cells,
      spacingX,
      spacingY
    );
    setSelectedCellIds([]);
    setSelectedDivider(null);
    onChangeSession({
      ...session,
      mode: 'spritesheet',
      gridCols: cols,
      gridRows: rows,
      marginX: margin,
      marginY: margin,
      spacingX,
      spacingY,
      spritesheetGrid: { ...mergedWithLocked, detectedRegions: manualGrid.detectedRegions },
    });
    onNotify?.(`Cuadrícula ${cols}×${rows} aplicada (cajas bloqueadas conservadas).`);
  };

  const clientToSheetPx = (clientX: number, clientY: number) => {
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;
    const sheetX = (localX - pan.x) / zoom;
    const sheetY = (localY - pan.y) / zoom;
    return {
      x: Math.max(0, Math.min(rawImg.width, Math.round(sheetX))),
      y: Math.max(0, Math.min(rawImg.height, Math.round(sheetY))),
    };
  };

  const handleViewportPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    viewportRef.current?.focus();

    // Middle mouse button OR Pan tool OR Spacebar -> Pan canvas
    if (e.button === 1 || tool === 'pan' || spacePressed) {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      dragOpRef.current = {
        kind: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startPanX: pan.x,
        startPanY: pan.y,
      };
      return;
    }

    if (placeDividerAxis) {
      const pt = clientToSheetPx(e.clientX, e.clientY);
      const nextGrid = insertSpritesheetDivider(
        rawImg,
        manualGrid,
        placeDividerAxis,
        placeDividerAxis === 'col' ? pt.x : pt.y
      );
      commitGrid(nextGrid);
      setPlaceDividerAxis(null);
      onNotify?.(
        placeDividerAxis === 'col'
          ? 'División vertical añadida.'
          : 'División horizontal añadida.'
      );
      return;
    }

    if (tool === 'draw_box') {
      e.currentTarget.setPointerCapture(e.pointerId);
      const pt = clientToSheetPx(e.clientX, e.clientY);
      dragOpRef.current = { kind: 'draw', startX: pt.x, startY: pt.y };
      setDraftBox({ x: pt.x, y: pt.y, width: 2, height: 2 });
      return;
    }

    // Clicked empty background in select mode -> deselect
    if (e.target === e.currentTarget || (e.target as HTMLElement).dataset.sheetBg === 'true') {
      setSelectedCellIds([]);
      setSelectedDivider(null);
    }
  };

  const handleViewportPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const op = dragOpRef.current;
    if (!op) return;

    if (op.kind === 'pan') {
      setPan({
        x: Math.round(op.startPanX + (e.clientX - op.startClientX)),
        y: Math.round(op.startPanY + (e.clientY - op.startClientY)),
      });
      return;
    }

    const pt = clientToSheetPx(e.clientX, e.clientY);

    if (op.kind === 'divider') {
      const nextPx = op.axis === 'col' ? pt.x : pt.y;
      const nextGrid = updateSpritesheetDivider(rawImg, manualGrid, op.axis, op.index, nextPx);
      commitGrid(nextGrid);
      return;
    }

    if (op.kind === 'draw') {
      const x = Math.min(op.startX, pt.x);
      const y = Math.min(op.startY, pt.y);
      const width = Math.max(2, Math.abs(pt.x - op.startX));
      const height = Math.max(2, Math.abs(pt.y - op.startY));
      setDraftBox({ x, y, width, height });
      return;
    }

    if (op.kind === 'move_box') {
      const dx = pt.x - op.startX;
      const dy = pt.y - op.startY;
      const rawNext = {
        x: Math.max(0, Math.min(rawImg.width - op.width, op.origX + dx)),
        y: Math.max(0, Math.min(rawImg.height - op.height, op.origY + dy)),
        width: op.width,
        height: op.height,
      };
      const snapped =
        snapConfig.snapToDetected || snapConfig.snapToGrid || snapConfig.snapToTransparency
          ? applySnapToSpritesheetRect(rawImg, rawNext, manualGrid.detectedRegions, snapConfig)
          : rawNext;
      commitGrid(updateSpritesheetCellRect(rawImg, manualGrid, op.cellId, snapped));
      return;
    }

    if (op.kind === 'resize_box') {
      let left = op.origX;
      let top = op.origY;
      let right = op.origX + op.origW;
      let bottom = op.origY + op.origH;

      const dx = pt.x - op.startX;
      const dy = pt.y - op.startY;

      if (op.handle.includes('w')) left = Math.max(0, Math.min(right - 2, op.origX + dx));
      if (op.handle.includes('e')) right = Math.min(rawImg.width, Math.max(left + 2, op.origX + op.origW + dx));
      if (op.handle.includes('n')) top = Math.max(0, Math.min(bottom - 2, op.origY + dy));
      if (op.handle.includes('s')) bottom = Math.min(rawImg.height, Math.max(top + 2, op.origY + op.origH + dy));

      const rawNext = {
        x: left,
        y: top,
        width: Math.max(2, right - left),
        height: Math.max(2, bottom - top),
      };
      const snapped =
        snapConfig.snapToDetected || snapConfig.snapToGrid || snapConfig.snapToTransparency
          ? applySnapToSpritesheetRect(rawImg, rawNext, manualGrid.detectedRegions, snapConfig)
          : rawNext;
      commitGrid(updateSpritesheetCellRect(rawImg, manualGrid, op.cellId, snapped));
    }
  };

  const handleViewportPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const op = dragOpRef.current;
    if (!op) return;
    dragOpRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    if (op.kind === 'draw' && draftBox) {
      if (draftBox.width >= 3 && draftBox.height >= 3) {
        const finalRect =
          snapConfig.snapToDetected || snapConfig.snapToGrid || snapConfig.snapToTransparency
            ? applySnapToSpritesheetRect(rawImg, draftBox, manualGrid.detectedRegions, snapConfig)
            : draftBox;
        const { grid, createdCell } = createSpritesheetBoxCell(rawImg, manualGrid, finalRect);
        commitGrid(grid);
        setSelectedCellIds([createdCell.id]);
        setTool('select');
        onNotify?.(
          `Caja creada (${createdCell.width}×${createdCell.height}px). Pulsa Mantener/Bloquear para fijarla.`
        );
      }
      setDraftBox(null);
    }
  };

  const toggleCellSelect = (cellId: string, multi: boolean) => {
    setSelectedCellIds((prev) => {
      if (!multi) {
        return prev.length === 1 && prev[0] === cellId ? prev : [cellId];
      }
      return prev.includes(cellId) ? prev.filter((id) => id !== cellId) : [...prev, cellId];
    });
  };

  const updateSelectedStatus = (status: SpritesheetCellStatus) => {
    if (selectedCellIds.length === 0) return;
    const nextCells = manualGrid.cells.map((c) =>
      selectedCellIds.includes(c.id)
        ? {
            ...c,
            status,
            // Pressing "Mantener" fixes/locks the crop per workflow specification
            locked: status === 'keep' ? true : c.locked,
          }
        : c
    );
    commitGrid({ ...manualGrid, cells: nextCells });
  };

  const activeCell: SpritesheetCellConfig | null =
    selectedCellIds.length > 0
      ? manualGrid.cells.find((c) => c.id === selectedCellIds[selectedCellIds.length - 1]) || null
      : null;

  const visibleCells = manualGrid.cells.filter((c) => c.status !== 'deleted');
  const keptCells = manualGrid.cells.filter((c) => c.status === 'keep');
  const lockedCount = manualGrid.cells.filter((c) => c.locked).length;

  const handleViewportKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!activeCell) return;
    if (e.key === 'l' || e.key === 'L') {
      e.preventDefault();
      commitGrid(toggleSpritesheetCellLock(manualGrid, activeCell.id));
      return;
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (document.activeElement?.tagName === 'INPUT') return;
      e.preventDefault();
      commitGrid(removeSpritesheetCell(manualGrid, activeCell.id));
      setSelectedCellIds([]);
      return;
    }
    if (
      e.key === 'ArrowLeft' ||
      e.key === 'ArrowRight' ||
      e.key === 'ArrowUp' ||
      e.key === 'ArrowDown'
    ) {
      if (document.activeElement?.tagName === 'INPUT') return;
      e.preventDefault();
      if (activeCell.locked) {
        onNotify?.('Caja bloqueada: desbloquéala para moverla o redimensionarla.');
        return;
      }
      const step = e.shiftKey ? 5 : 1;
      const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
      const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
      if (e.altKey) {
        commitGrid(
          updateSpritesheetCellRect(rawImg, manualGrid, activeCell.id, {
            x: activeCell.x,
            y: activeCell.y,
            width: Math.max(2, activeCell.width + dx),
            height: Math.max(2, activeCell.height + dy),
          })
        );
      } else {
        commitGrid(
          updateSpritesheetCellRect(rawImg, manualGrid, activeCell.id, {
            x: activeCell.x + dx,
            y: activeCell.y + dy,
            width: activeCell.width,
            height: activeCell.height,
          })
        );
      }
    }
  };

  const handleConfirm = () => {
    const extracted = extractConfirmedFramesFromManualGrid(
      rawImg,
      manualGrid,
      session.sourceName
    );
    const updatedSession: ImportedReferenceSession = {
      ...session,
      mode: 'spritesheet',
      spritesheetGrid: manualGrid,
      frames: extracted,
    };
    onChangeSession(updatedSession);
    onConfirmSprites(updatedSession);
    onNotify?.(`${extracted.length} sprites confirmados y listos para usar.`);
  };

  const showDividers =
    manualGrid.slicingMode === 'grid' ||
    manualGrid.colDividers.length > 2 ||
    manualGrid.rowDividers.length > 2 ||
    placeDividerAxis !== null;

  const handleNudgeRect = (field: 'x' | 'y' | 'width' | 'height', value: number) => {
    if (!activeCell || activeCell.locked) return;
    const nextRect = {
      x: activeCell.x,
      y: activeCell.y,
      width: activeCell.width,
      height: activeCell.height,
      [field]: value,
    };
    commitGrid(updateSpritesheetCellRect(rawImg, manualGrid, activeCell.id, nextRect));
  };

  // Screen-space invariant handle pixel size when placed inside scaled container
  const invScale = 1 / Math.max(0.25, zoom);

  return (
    <div
      className="p-2 rounded-lg border flex flex-col gap-2 text-[10px]"
      style={{
        backgroundColor: 'var(--studio-bg-panel)',
        borderColor: 'var(--studio-border)',
      }}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <span className="font-bold flex items-center gap-1" style={{ color: 'var(--studio-accent)' }}>
          <Scissors className="w-3.5 h-3.5" />
          <span>Corte Inteligente y Manual de Spritesheet</span>
        </span>
        <span className="text-[9px] font-mono tabular-nums opacity-80">
          {rawImg.width}×{rawImg.height}px · {keptCells.length} activos · {lockedCount} fijados
        </span>
      </div>

      {/* Auto-Detection & Silhouette Separation Row */}
      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          onClick={() => handleAutoDetect('auto')}
          className="flex-1 min-w-[130px] py-1 px-2 rounded border font-semibold flex items-center justify-center gap-1 cursor-pointer"
          style={{
            backgroundColor:
              manualGrid.slicingMode === 'auto'
                ? 'var(--studio-accent)'
                : 'var(--studio-bg-card)',
            borderColor:
              manualGrid.slicingMode === 'auto'
                ? 'var(--studio-accent)'
                : 'var(--studio-border)',
            color:
              manualGrid.slicingMode === 'auto'
                ? 'var(--studio-accent-text)'
                : 'var(--studio-text)',
          }}
        >
          <Scan className="w-3.5 h-3.5" />
          <span>Detectar Fotogramas Auto</span>
        </button>

        <button
          type="button"
          onClick={() => handleAutoDetect('silhouette')}
          className="flex-1 min-w-[125px] py-1 px-2 rounded border font-semibold flex items-center justify-center gap-1 cursor-pointer"
          style={{
            backgroundColor:
              manualGrid.slicingMode === 'silhouette'
                ? 'var(--studio-accent)'
                : 'var(--studio-bg-card)',
            borderColor:
              manualGrid.slicingMode === 'silhouette'
                ? 'var(--studio-accent)'
                : 'var(--studio-border)',
            color:
              manualGrid.slicingMode === 'silhouette'
                ? 'var(--studio-accent-text)'
                : 'var(--studio-text)',
          }}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Detectar por Silueta</span>
        </button>

        <div
          className="flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9px]"
          style={panelInputBg}
          title="Distancia máxima en píxeles para agrupar fragmentos cercanos en Detección Auto"
        >
          <span className="opacity-75 whitespace-nowrap">Agrupar px:</span>
          <input
            type="number"
            min={1}
            max={20}
            value={clusterGapPx}
            onChange={(e) =>
              setClusterGapPx(Math.max(1, Math.min(20, Number(e.target.value) || 4)))
            }
            className="w-9 bg-transparent font-mono tabular-nums text-center focus:outline-none"
          />
        </div>
      </div>

      {/* Tools, Dedicated Zoom & Navigation Bar */}
      <div
        className="p-1 rounded border flex flex-wrap items-center justify-between gap-1 text-[9px]"
        style={panelInputBg}
      >
        {/* Canvas Tools: Select/Modify | Draw Free Box | Pan */}
        <div className="flex items-center gap-0.5">
          {(
            [
              { id: 'select', label: 'Ajustar', icon: MousePointer, title: 'Seleccionar, mover y redimensionar cajas' },
              { id: 'draw_box', label: 'Dibujar Caja', icon: Square, title: 'Dibujar caja libre independiente' },
              { id: 'pan', label: 'Paneo', icon: Hand, title: 'Arrastrar lienzo (o Rueda central / Espacio)' },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tool === item.id;
            return (
              <button
                key={item.id}
                type="button"
                title={item.title}
                onClick={() => {
                  setTool(item.id);
                  setPlaceDividerAxis(null);
                }}
                className="px-1.5 py-1 rounded border flex items-center gap-1 cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: active ? 'var(--studio-accent)' : 'var(--studio-bg-panel)',
                  borderColor: active ? 'var(--studio-accent)' : 'var(--studio-border)',
                  color: active ? 'var(--studio-accent-text)' : 'var(--studio-text)',
                }}
              >
                <Icon className="w-3 h-3" />
                <span>{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setShowGridDrawer((v) => !v)}
            title="Mostrar/ocultar cuadrícula uniforme y divisores opcionales"
            className="px-1.5 py-1 rounded border flex items-center gap-1 cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: showGridDrawer
                ? 'color-mix(in srgb, var(--studio-accent) 22%, var(--studio-bg-panel))'
                : 'var(--studio-bg-panel)',
              borderColor: showGridDrawer ? 'var(--studio-accent)' : 'var(--studio-border)',
            }}
          >
            <Grid className="w-3 h-3" />
            <span>Rejilla</span>
          </button>
        </div>

        {/* Dedicated Zoom Controls (25% - 1600% + Center View) */}
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => applyZoomAtCenter(zoom / 1.5)}
            title="Alejar (Rueda abajo)"
            className="p-1 rounded border cursor-pointer"
            style={{ backgroundColor: 'var(--studio-bg-panel)', borderColor: 'var(--studio-border)' }}
          >
            <ZoomOut className="w-3 h-3" />
          </button>
          <select
            value={
              ZOOM_PRESETS.some((z) => Math.abs(z - zoom) < 0.02)
                ? String(ZOOM_PRESETS.find((z) => Math.abs(z - zoom) < 0.02))
                : 'custom'
            }
            onChange={(e) => {
              const val = Number(e.target.value);
              if (!Number.isNaN(val) && val > 0) applyZoomAtCenter(val);
            }}
            title="Nivel de zoom (Rueda / Ctrl+Rueda para precisión)"
            className="rounded px-1 py-0.5 border font-mono tabular-nums text-[9px] cursor-pointer"
            style={{ backgroundColor: 'var(--studio-bg-panel)', borderColor: 'var(--studio-border)' }}
          >
            {!ZOOM_PRESETS.some((z) => Math.abs(z - zoom) < 0.02) && (
              <option value="custom">{Math.round(zoom * 100)}%</option>
            )}
            {ZOOM_PRESETS.map((z) => (
              <option key={z} value={String(z)}>
                {Math.round(z * 100)}%
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => applyZoomAtCenter(zoom * 1.5)}
            title="Acercar (Rueda arriba)"
            className="p-1 rounded border cursor-pointer"
            style={{ backgroundColor: 'var(--studio-bg-panel)', borderColor: 'var(--studio-border)' }}
          >
            <ZoomIn className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={centerView}
            title="Centrar vista y ajustar hoja completa"
            className="px-1.5 py-1 rounded border flex items-center gap-0.5 cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: 'var(--studio-bg-panel)', borderColor: 'var(--studio-border)' }}
          >
            <Focus className="w-3 h-3 text-sky-400" />
            <span>Centrar</span>
          </button>
        </div>
      </div>

      {/* Optional Snap Toggles */}
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 px-1 text-[9px]">
        <span className="font-semibold flex items-center gap-1 opacity-80">
          <Magnet className="w-3 h-3 text-amber-400" />
          <span>Snap:</span>
        </span>
        <label className="flex items-center gap-1 cursor-pointer">
          <input
            type="checkbox"
            checked={snapConfig.snapToDetected}
            onChange={(e) =>
              setSnapConfig((s) => ({ ...s, snapToDetected: e.target.checked }))
            }
          />
          <span>Límites detectados</span>
        </label>
        <label className="flex items-center gap-1 cursor-pointer">
          <input
            type="checkbox"
            checked={snapConfig.snapToTransparency}
            onChange={(e) =>
              setSnapConfig((s) => ({ ...s, snapToTransparency: e.target.checked }))
            }
          />
          <span>Transparencia</span>
        </label>
        <label className="flex items-center gap-1 cursor-pointer">
          <input
            type="checkbox"
            checked={snapConfig.snapToGrid}
            onChange={(e) =>
              setSnapConfig((s) => ({ ...s, snapToGrid: e.target.checked }))
            }
          />
          <span>Cuadrícula</span>
        </label>
        {snapConfig.snapToGrid && (
          <select
            value={snapConfig.gridStep}
            onChange={(e) =>
              setSnapConfig((s) => ({ ...s, gridStep: Math.max(2, Number(e.target.value) || 8) }))
            }
            className="rounded px-1 py-0.5 border font-mono text-[8.5px]"
            style={panelInputBg}
          >
            <option value={4}>4px</option>
            <option value={8}>8px</option>
            <option value={16}>16px</option>
            <option value={32}>32px</option>
          </select>
        )}
      </div>

      {/* Optional Uniform Grid & Dividers Drawer */}
      {showGridDrawer && (
        <div
          className="p-1.5 rounded border flex flex-col gap-1.5"
          style={panelInputBg}
        >
          <div className="grid grid-cols-6 gap-1 items-end text-[9px]">
            <label className="flex flex-col gap-0.5">
              <span className="opacity-75">Cols</span>
              <input
                type="number"
                min={1}
                max={48}
                value={cols}
                onChange={(e) => setCols(Math.max(1, Number(e.target.value) || 1))}
                className="rounded px-1 py-0.5 border font-mono tabular-nums"
                style={{ backgroundColor: 'var(--studio-bg-panel)', borderColor: 'var(--studio-border)' }}
              />
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="opacity-75">Filas</span>
              <input
                type="number"
                min={1}
                max={48}
                value={rows}
                onChange={(e) => setRows(Math.max(1, Number(e.target.value) || 1))}
                className="rounded px-1 py-0.5 border font-mono tabular-nums"
                style={{ backgroundColor: 'var(--studio-bg-panel)', borderColor: 'var(--studio-border)' }}
              />
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="opacity-75">Margen</span>
              <input
                type="number"
                min={0}
                max={128}
                value={margin}
                onChange={(e) => setMargin(Math.max(0, Number(e.target.value) || 0))}
                className="rounded px-1 py-0.5 border font-mono tabular-nums"
                style={{ backgroundColor: 'var(--studio-bg-panel)', borderColor: 'var(--studio-border)' }}
              />
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="opacity-75">Sep. H</span>
              <input
                type="number"
                min={0}
                max={128}
                value={spacingX}
                onChange={(e) => setSpacingX(Math.max(0, Number(e.target.value) || 0))}
                className="rounded px-1 py-0.5 border font-mono tabular-nums"
                style={{ backgroundColor: 'var(--studio-bg-panel)', borderColor: 'var(--studio-border)' }}
              />
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="opacity-75">Sep. V</span>
              <input
                type="number"
                min={0}
                max={128}
                value={spacingY}
                onChange={(e) => setSpacingY(Math.max(0, Number(e.target.value) || 0))}
                className="rounded px-1 py-0.5 border font-mono tabular-nums"
                style={{ backgroundColor: 'var(--studio-bg-panel)', borderColor: 'var(--studio-border)' }}
              />
            </label>
            <button
              type="button"
              onClick={handleApplyUniformGrid}
              className="py-1 px-1.5 rounded font-semibold cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: 'var(--studio-accent)',
                color: 'var(--studio-accent-text)',
              }}
            >
              Aplicar
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1 text-[9px]">
            <button
              type="button"
              onClick={() => setPlaceDividerAxis((prev) => (prev === 'col' ? null : 'col'))}
              className="px-1.5 py-0.5 rounded border flex items-center gap-1 cursor-pointer"
              style={{
                backgroundColor:
                  placeDividerAxis === 'col' ? 'var(--studio-accent)' : 'var(--studio-bg-panel)',
                borderColor: 'var(--studio-border)',
                color:
                  placeDividerAxis === 'col' ? 'var(--studio-accent-text)' : 'var(--studio-text)',
              }}
            >
              <Columns className="w-3 h-3" />
              <span>+ Div. V</span>
            </button>
            <button
              type="button"
              onClick={() => setPlaceDividerAxis((prev) => (prev === 'row' ? null : 'row'))}
              className="px-1.5 py-0.5 rounded border flex items-center gap-1 cursor-pointer"
              style={{
                backgroundColor:
                  placeDividerAxis === 'row' ? 'var(--studio-accent)' : 'var(--studio-bg-panel)',
                borderColor: 'var(--studio-border)',
                color:
                  placeDividerAxis === 'row' ? 'var(--studio-accent-text)' : 'var(--studio-text)',
              }}
            >
              <Rows className="w-3 h-3" />
              <span>+ Div. H</span>
            </button>
            {selectedDivider &&
              selectedDivider.index > 0 &&
              selectedDivider.index <
                (selectedDivider.axis === 'col'
                  ? manualGrid.colDividers.length - 1
                  : manualGrid.rowDividers.length - 1) && (
                <button
                  type="button"
                  onClick={() => {
                    commitGrid(
                      removeSpritesheetDivider(
                        rawImg,
                        manualGrid,
                        selectedDivider.axis,
                        selectedDivider.index
                      )
                    );
                    setSelectedDivider(null);
                  }}
                  className="px-1.5 py-0.5 rounded border text-rose-400 flex items-center gap-1 cursor-pointer"
                  style={{ backgroundColor: 'var(--studio-bg-panel)', borderColor: 'var(--studio-border)' }}
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Quitar Div.</span>
                </button>
              )}
            <button
              type="button"
              disabled={selectedCellIds.length < 2}
              onClick={() => {
                commitGrid(mergeSpritesheetCells(rawImg, manualGrid, selectedCellIds));
                setSelectedCellIds([]);
                onNotify?.('Cajas fusionadas en una región única.');
              }}
              className="px-1.5 py-0.5 rounded border flex items-center gap-1 cursor-pointer disabled:opacity-40"
              style={{ backgroundColor: 'var(--studio-bg-panel)', borderColor: 'var(--studio-border)' }}
            >
              <Merge className="w-3 h-3 text-sky-400" />
              <span>Fusionar ({selectedCellIds.length})</span>
            </button>
            {activeCell && !activeCell.locked && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    commitGrid(splitSpritesheetCell(rawImg, manualGrid, activeCell.id, 'vertical'));
                    setSelectedCellIds([]);
                  }}
                  className="px-1.5 py-0.5 rounded border flex items-center gap-1 cursor-pointer"
                  style={{ backgroundColor: 'var(--studio-bg-panel)', borderColor: 'var(--studio-border)' }}
                >
                  <Scissors className="w-3 h-3 text-amber-400" />
                  <span>Separar V</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    commitGrid(
                      splitSpritesheetCell(rawImg, manualGrid, activeCell.id, 'horizontal')
                    );
                    setSelectedCellIds([]);
                  }}
                  className="px-1.5 py-0.5 rounded border flex items-center gap-1 cursor-pointer"
                  style={{ backgroundColor: 'var(--studio-bg-panel)', borderColor: 'var(--studio-border)' }}
                >
                  <Scissors className="w-3 h-3 text-amber-400" />
                  <span>Separar H</span>
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Zoomable & Pannable Precision Spritesheet Canvas */}
      <div
        ref={viewportRef}
        tabIndex={0}
        onKeyDown={handleViewportKeyDown}
        onPointerDown={handleViewportPointerDown}
        onPointerMove={handleViewportPointerMove}
        onPointerUp={handleViewportPointerUp}
        className={`relative w-full ${
          expanded ? 'h-[360px]' : 'h-60'
        } rounded-lg border overflow-hidden select-none touch-none focus:outline-none focus:ring-1 focus:ring-sky-400/60`}
        style={{
          backgroundColor: '#090d16',
          borderColor: 'var(--studio-border-strong)',
          cursor:
            tool === 'pan' || spacePressed
              ? 'grab'
              : placeDividerAxis || tool === 'draw_box'
              ? 'crosshair'
              : 'default',
        }}
      >
        {/* Scaled Transform Plane */}
        <div
          data-sheet-bg="true"
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: rawImg.width,
            height: rawImg.height,
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: '0 0',
          }}
        >
          {/* Checkerboard backdrop sized to image */}
          <div
            data-sheet-bg="true"
            className="canvas-checkerboard absolute inset-0 pointer-events-none"
            style={{ opacity: 0.75 }}
          />
          <img
            src={session.rawImageDataUrl || session.frames[0]?.dataUrl}
            alt={session.sourceName}
            draggable={false}
            data-sheet-bg="true"
            className="w-full h-full block pointer-events-none select-none"
            style={{ imageRendering: 'pixelated' }}
          />

          {/* Detected Raw Bounds faint hint when Snap to Detected is active */}
          {snapConfig.snapToDetected &&
            manualGrid.detectedRegions?.map((reg) => (
              <div
                key={`hint-${reg.id}`}
                className="absolute pointer-events-none"
                style={{
                  left: reg.x,
                  top: reg.y,
                  width: reg.width,
                  height: reg.height,
                  border: `${Math.max(0.5, invScale * 0.8)}px dotted rgba(56,189,248,0.28)`,
                }}
              />
            ))}

          {/* Independent Crop Boxes */}
          {visibleCells.map((cell, visIdx) => {
            const isSelected = selectedCellIds.includes(cell.id);
            const isLocked = Boolean(cell.locked);
            const num = cell.orderIndex || visIdx + 1;
            const borderColor = isSelected
              ? '#facc15'
              : isLocked
              ? '#10b981'
              : cell.status === 'keep'
              ? '#38bdf8'
              : 'rgba(148,163,184,0.55)';

            const borderPx = Math.max(0.5, (isSelected ? 2 : 1.25) * invScale);

            return (
              <div
                key={cell.id}
                onPointerDown={(e) => {
                  if (tool === 'pan' || spacePressed || tool === 'draw_box' || placeDividerAxis) return;
                  e.stopPropagation();
                  viewportRef.current?.focus();
                  toggleCellSelect(cell.id, e.shiftKey || e.ctrlKey || e.metaKey);

                  if (!isLocked && e.button === 0 && !e.shiftKey) {
                    const pt = clientToSheetPx(e.clientX, e.clientY);
                    dragOpRef.current = {
                      kind: 'move_box',
                      cellId: cell.id,
                      startX: pt.x,
                      startY: pt.y,
                      origX: cell.x,
                      origY: cell.y,
                      width: cell.width,
                      height: cell.height,
                    };
                    viewportRef.current?.setPointerCapture(e.pointerId);
                  }
                }}
                title={`#${num} ${cell.name} (${cell.width}×${cell.height}px)${
                  isLocked ? ' · Bloqueado' : ''
                }`}
                className="absolute"
                style={{
                  left: cell.x,
                  top: cell.y,
                  width: cell.width,
                  height: cell.height,
                  border: `${borderPx}px ${cell.status === 'ignore' ? 'dashed' : 'solid'} ${borderColor}`,
                  backgroundColor:
                    cell.status === 'ignore'
                      ? 'rgba(15,23,42,0.5)'
                      : isSelected
                      ? 'rgba(250,204,21,0.14)'
                      : isLocked
                      ? 'rgba(16,185,129,0.08)'
                      : 'transparent',
                  cursor: isLocked ? 'pointer' : tool === 'select' ? 'move' : 'inherit',
                  zIndex: isSelected ? 20 : isLocked ? 10 : 5,
                }}
              >
                {/* Frame Number & Lock Tag (screen-space scaled) */}
                <div
                  className="absolute left-0 top-0 pointer-events-none flex items-center gap-0.5 font-mono font-bold tabular-nums"
                  style={{
                    transform: `scale(${invScale})`,
                    transformOrigin: 'top left',
                    backgroundColor: isSelected
                      ? '#facc15'
                      : isLocked
                      ? '#059669'
                      : 'rgba(9,13,22,0.86)',
                    color: isSelected ? '#090d16' : '#f8fafc',
                    padding: '0 3px',
                    fontSize: '9px',
                    lineHeight: '13px',
                    borderBottomRightRadius: '3px',
                    whiteSpace: 'nowrap',
                  }}
                >
                  <span>#{num}</span>
                  {isLocked && <Lock className="w-2.5 h-2.5 inline" />}
                </div>

                {/* 8 Corner & Edge Resize Handles when selected & unlocked */}
                {isSelected &&
                  !isLocked &&
                  tool === 'select' &&
                  (
                    [
                      { id: 'nw', left: '0%', top: '0%', cursor: 'nwse-resize' },
                      { id: 'n', left: '50%', top: '0%', cursor: 'ns-resize' },
                      { id: 'ne', left: '100%', top: '0%', cursor: 'nesw-resize' },
                      { id: 'e', left: '100%', top: '50%', cursor: 'ew-resize' },
                      { id: 'se', left: '100%', top: '100%', cursor: 'nwse-resize' },
                      { id: 's', left: '50%', top: '100%', cursor: 'ns-resize' },
                      { id: 'sw', left: '0%', top: '100%', cursor: 'nesw-resize' },
                      { id: 'w', left: '0%', top: '50%', cursor: 'ew-resize' },
                    ] as const
                  ).map((h) => (
                    <div
                      key={h.id}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        const pt = clientToSheetPx(e.clientX, e.clientY);
                        dragOpRef.current = {
                          kind: 'resize_box',
                          cellId: cell.id,
                          handle: h.id,
                          startX: pt.x,
                          startY: pt.y,
                          origX: cell.x,
                          origY: cell.y,
                          origW: cell.width,
                          origH: cell.height,
                        };
                        viewportRef.current?.setPointerCapture(e.pointerId);
                      }}
                      style={{
                        position: 'absolute',
                        left: h.left,
                        top: h.top,
                        width: 8 * invScale,
                        height: 8 * invScale,
                        transform: 'translate(-50%, -50%)',
                        backgroundColor: '#facc15',
                        border: `${Math.max(0.4, invScale)}px solid #090d16`,
                        borderRadius: '1px',
                        cursor: h.cursor,
                        zIndex: 30,
                      }}
                    />
                  ))}
              </div>
            );
          })}

          {/* Draft Free Box Preview while drawing */}
          {draftBox && (
            <div
              className="absolute pointer-events-none"
              style={{
                left: draftBox.x,
                top: draftBox.y,
                width: draftBox.width,
                height: draftBox.height,
                border: `${Math.max(0.75, 1.8 * invScale)}px dashed #facc15`,
                backgroundColor: 'rgba(250,204,21,0.18)',
                zIndex: 40,
              }}
            >
              <span
                className="font-mono font-bold tabular-nums"
                style={{
                  position: 'absolute',
                  left: 0,
                  top: -15 * invScale,
                  transform: `scale(${invScale})`,
                  transformOrigin: 'bottom left',
                  backgroundColor: '#facc15',
                  color: '#090d16',
                  fontSize: '9px',
                  padding: '0 4px',
                  borderRadius: '2px',
                  whiteSpace: 'nowrap',
                }}
              >
                {draftBox.width}×{draftBox.height}px
              </span>
            </div>
          )}

          {/* Optional Divider Grid Lines */}
          {showDividers &&
            manualGrid.colDividers.map((px, idx) => {
              const isEdge = idx === 0 || idx === manualGrid.colDividers.length - 1;
              const isSel = selectedDivider?.axis === 'col' && selectedDivider.index === idx;
              return (
                <div
                  key={`vdiv-${idx}`}
                  onPointerDown={(e) => {
                    if (placeDividerAxis || tool !== 'select') return;
                    e.stopPropagation();
                    setSelectedDivider({ axis: 'col', index: idx });
                    dragOpRef.current = { kind: 'divider', axis: 'col', index: idx };
                    viewportRef.current?.setPointerCapture(e.pointerId);
                  }}
                  style={{
                    position: 'absolute',
                    left: px,
                    top: 0,
                    bottom: 0,
                    width: Math.max(2, 6 * invScale),
                    transform: 'translateX(-50%)',
                    cursor: 'ew-resize',
                    display: 'flex',
                    justifyContent: 'center',
                    zIndex: 15,
                  }}
                >
                  <div
                    style={{
                      height: '100%',
                      width: Math.max(0.5, (isSel ? 2 : 1.2) * invScale),
                      backgroundColor: isSel
                        ? '#facc15'
                        : isEdge
                        ? 'rgba(56,189,248,0.4)'
                        : 'rgba(56,189,248,0.85)',
                    }}
                  />
                </div>
              );
            })}

          {showDividers &&
            manualGrid.rowDividers.map((py, idx) => {
              const isEdge = idx === 0 || idx === manualGrid.rowDividers.length - 1;
              const isSel = selectedDivider?.axis === 'row' && selectedDivider.index === idx;
              return (
                <div
                  key={`hdiv-${idx}`}
                  onPointerDown={(e) => {
                    if (placeDividerAxis || tool !== 'select') return;
                    e.stopPropagation();
                    setSelectedDivider({ axis: 'row', index: idx });
                    dragOpRef.current = { kind: 'divider', axis: 'row', index: idx };
                    viewportRef.current?.setPointerCapture(e.pointerId);
                  }}
                  style={{
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    top: py,
                    height: Math.max(2, 6 * invScale),
                    transform: 'translateY(-50%)',
                    cursor: 'ns-resize',
                    display: 'flex',
                    alignItems: 'center',
                    zIndex: 15,
                  }}
                >
                  <div
                    style={{
                      width: '100%',
                      height: Math.max(0.5, (isSel ? 2 : 1.2) * invScale),
                      backgroundColor: isSel
                        ? '#facc15'
                        : isEdge
                        ? 'rgba(251,191,36,0.4)'
                        : 'rgba(251,191,36,0.85)',
                    }}
                  />
                </div>
              );
            })}
        </div>

        {/* Quiet Zoom & Helper Readout in Corner */}
        <div className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-slate-950/80 border border-slate-800 text-[8.5px] font-mono tabular-nums text-slate-300 pointer-events-none">
          {Math.round(zoom * 100)}% · Rueda Zoom · Ctrl+Rueda Fino · Flechas 1px
        </div>
      </div>

      {/* Selected Box Precision Inspector + Lock & Pixel-by-Pixel Controls */}
      {activeCell && (
        <div className="p-2 rounded border flex flex-col gap-1.5 text-[9px]" style={panelInputBg}>
          <div className="flex flex-wrap items-center gap-1">
            <span className="font-mono font-bold tabular-nums px-1.5 py-0.5 rounded bg-slate-950/60 text-sky-300">
              #{activeCell.orderIndex || visibleCells.findIndex((c) => c.id === activeCell.id) + 1}
            </span>
            <input
              type="text"
              value={activeCell.name}
              onChange={(e) => {
                const val = e.target.value;
                commitGrid({
                  ...manualGrid,
                  cells: manualGrid.cells.map((c) =>
                    c.id === activeCell.id ? { ...c, name: val } : c
                  ),
                });
              }}
              placeholder="Nombre frame"
              className="flex-1 min-w-[80px] rounded px-1.5 py-0.5 border text-[10px]"
              style={{
                backgroundColor: 'var(--studio-bg-panel)',
                borderColor: 'var(--studio-border)',
                color: 'var(--studio-text)',
              }}
            />

            {/* Mantener & Bloquear / Desbloquear / Ignorar / Eliminar */}
            <button
              type="button"
              onClick={() => updateSelectedStatus('keep')}
              title="Confirmar y fijar este recorte (no se moverá ni sobrescribirá)"
              className="px-1.5 py-0.5 rounded border flex items-center gap-0.5 cursor-pointer font-semibold text-emerald-400"
              style={{ backgroundColor: 'var(--studio-bg-panel)', borderColor: 'var(--studio-border)' }}
            >
              <Check className="w-3 h-3" />
              <span>Mantener</span>
            </button>
            <button
              type="button"
              onClick={() => {
                commitGrid(toggleSpritesheetCellLock(manualGrid, activeCell.id));
              }}
              title={activeCell.locked ? 'Desbloquear para editar' : 'Bloquear posición y tamaño'}
              className={`px-1.5 py-0.5 rounded border flex items-center gap-0.5 cursor-pointer font-semibold ${
                activeCell.locked ? 'text-emerald-300' : 'text-amber-300'
              }`}
              style={{ backgroundColor: 'var(--studio-bg-panel)', borderColor: 'var(--studio-border)' }}
            >
              {activeCell.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
              <span>{activeCell.locked ? 'Bloqueado' : 'Bloquear'}</span>
            </button>
            {!activeCell.locked && (
              <button
                type="button"
                onClick={() =>
                  commitGrid(trimSpritesheetCellToSilhouette(rawImg, manualGrid, activeCell.id))
                }
                title="Ajustar bordes automáticamente a la silueta visible"
                className="px-1.5 py-0.5 rounded border flex items-center gap-0.5 cursor-pointer text-sky-300"
                style={{ backgroundColor: 'var(--studio-bg-panel)', borderColor: 'var(--studio-border)' }}
              >
                <Crosshair className="w-3 h-3" />
                <span>Silueta</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => updateSelectedStatus('ignore')}
              className="px-1.5 py-0.5 rounded border flex items-center gap-0.5 cursor-pointer text-slate-300"
              style={{ backgroundColor: 'var(--studio-bg-panel)', borderColor: 'var(--studio-border)' }}
            >
              <EyeOff className="w-3 h-3" />
              <span>Ignorar</span>
            </button>
            <button
              type="button"
              onClick={() => {
                commitGrid(removeSpritesheetCell(manualGrid, activeCell.id));
                setSelectedCellIds([]);
              }}
              className="px-1.5 py-0.5 rounded border flex items-center gap-0.5 cursor-pointer text-rose-400"
              style={{ backgroundColor: 'var(--studio-bg-panel)', borderColor: 'var(--studio-border)' }}
            >
              <Trash2 className="w-3 h-3" />
              <span>Eliminar</span>
            </button>
          </div>

          {/* Pixel-by-Pixel Precision Editor (X, Y, W, H with -1/+1 steppers) */}
          <div className="grid grid-cols-4 gap-1 items-center">
            {(
              [
                { key: 'x', label: 'X', val: activeCell.x },
                { key: 'y', label: 'Y', val: activeCell.y },
                { key: 'width', label: 'Ancho', val: activeCell.width },
                { key: 'height', label: 'Alto', val: activeCell.height },
              ] as const
            ).map((f) => (
              <div
                key={f.key}
                className={`flex items-center justify-between gap-0.5 px-1 py-0.5 rounded border ${
                  activeCell.locked ? 'opacity-50' : ''
                }`}
                style={{ backgroundColor: 'var(--studio-bg-panel)', borderColor: 'var(--studio-border)' }}
              >
                <span className="opacity-70 text-[8.5px]">{f.label}</span>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    disabled={Boolean(activeCell.locked)}
                    onClick={() => handleNudgeRect(f.key, f.val - 1)}
                    className="p-0.5 rounded hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                  >
                    <Minus className="w-2.5 h-2.5" />
                  </button>
                  <input
                    type="number"
                    disabled={Boolean(activeCell.locked)}
                    value={f.val}
                    onChange={(e) => handleNudgeRect(f.key, Number(e.target.value) || 0)}
                    className="w-9 bg-transparent font-mono tabular-nums text-center text-[9px] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={Boolean(activeCell.locked)}
                    onClick={() => handleNudgeRect(f.key, f.val + 1)}
                    className="p-0.5 rounded hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                  >
                    <Plus className="w-2.5 h-2.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Immediate Live Preview Strip of Detected / Manual Sprites */}
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between text-[9px] opacity-80">
          <span>
            Previsualización de Frames ({keptCells.length} confirmables)
          </span>
          {activeCell && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => commitGrid(reorderSpritesheetCells(manualGrid, activeCell.id, -1))}
                title="Mover frame antes en el orden"
                className="px-1 py-0.5 rounded border cursor-pointer flex items-center gap-0.5"
                style={panelInputBg}
              >
                <ArrowLeft className="w-2.5 h-2.5" />
                <span>Antes</span>
              </button>
              <button
                type="button"
                onClick={() => commitGrid(reorderSpritesheetCells(manualGrid, activeCell.id, 1))}
                title="Mover frame después en el orden"
                className="px-1 py-0.5 rounded border cursor-pointer flex items-center gap-0.5"
                style={panelInputBg}
              >
                <span>Después</span>
                <ArrowRight className="w-2.5 h-2.5" />
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1 overflow-x-auto pb-1">
          {keptCells.map((cell, idx) => {
            const isSel = selectedCellIds.includes(cell.id);
            const num = cell.orderIndex || idx + 1;
            return (
              <div
                key={`prev-${cell.id}`}
                onClick={(e) => toggleCellSelect(cell.id, e.shiftKey)}
                className="shrink-0 p-1 rounded border flex flex-col items-center gap-0.5 cursor-pointer relative"
                style={{
                  backgroundColor: '#090d16',
                  borderColor: isSel
                    ? '#facc15'
                    : cell.locked
                    ? '#10b981'
                    : 'var(--studio-border)',
                }}
              >
                <div className="w-11 h-11 flex items-center justify-center relative">
                  {cell.previewDataUrl ? (
                    <img
                      src={cell.previewDataUrl}
                      alt={cell.name}
                      className="max-w-full max-h-full object-contain"
                      style={{ imageRendering: 'pixelated' }}
                    />
                  ) : (
                    <Plus className="w-3 h-3 opacity-30" />
                  )}
                  <span className="absolute top-0 left-0 px-0.5 rounded bg-slate-950/85 text-[7.5px] font-mono tabular-nums text-sky-300">
                    #{num}
                  </span>
                  {cell.locked && (
                    <Lock className="w-2.5 h-2.5 text-emerald-400 absolute top-0 right-0" />
                  )}
                </div>
                <span className="text-[7.5px] font-mono tabular-nums opacity-75">
                  {cell.width}×{cell.height}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Confirm Extraction Button */}
      <button
        type="button"
        onClick={handleConfirm}
        className="w-full py-1.5 px-2 rounded text-[10px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
        style={{
          backgroundColor: 'var(--studio-accent)',
          color: 'var(--studio-accent-text)',
        }}
      >
        <Maximize2 className="w-3.5 h-3.5" />
        <span>Confirmar Sprites ({keptCells.length}) y Enviar a Referencia</span>
      </button>
    </div>
  );
};
