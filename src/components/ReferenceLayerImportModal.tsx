import React, { useRef, useState } from 'react';
import {
  Film,
  FolderPlus,
  Ghost,
  Grid,
  Image as ImageIcon,
  Layers,
  Lock,
  Palette,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  LayerReferenceConfig,
  ReferenceLayerColorPreset,
  ReferenceLayerSourceKind,
} from '../types';
import {
  DecodedReferenceFrameItem,
  createDefaultReferenceConfig,
  importFilesToReferenceFrames,
} from '../utils/referenceLayerEngine';
import { pixelGridToDataUrl } from '../utils/referenceAnalysisEngine';

export interface ReferenceLayerImportPayload {
  layerName: string;
  frames: DecodedReferenceFrameItem[];
  config: LayerReferenceConfig;
  initialOpacity?: number;
  placeInReferenceGroup: boolean;
  ensureWorkingLayerAbove: boolean;
}

export interface ReferenceLayerImportModalProps {
  isOpen: boolean;
  canvasWidth: number;
  canvasHeight: number;
  onClose: () => void;
  onCreateReferenceLayer: (payload: ReferenceLayerImportPayload) => void;
  onNotify?: (msg: string) => void;
}

const COLOR_PRESETS: { id: ReferenceLayerColorPreset; label: string; swatch?: string }[] = [
  { id: 'original', label: 'Original' },
  { id: 'blue', label: 'Azul', swatch: '#3b82f6' },
  { id: 'red', label: 'Rojo', swatch: '#ef4444' },
  { id: 'green', label: 'Verde', swatch: '#22c55e' },
  { id: 'purple', label: 'Morado', swatch: '#a855f7' },
  { id: 'custom', label: 'Pers.' },
];

export const ReferenceLayerImportModal: React.FC<ReferenceLayerImportModalProps> = ({
  isOpen,
  canvasWidth,
  canvasHeight,
  onClose,
  onCreateReferenceLayer,
  onNotify,
}) => {
  const [sourceKind, setSourceKind] = useState<ReferenceLayerSourceKind>('png');
  const [layerName, setLayerName] = useState<string>('Referencia');
  const [fitMode, setFitMode] = useState<'contain' | 'cover' | 'original_center'>('contain');
  const [ghostMode, setGhostMode] = useState<boolean>(false);
  const [ghostOpacity, setGhostOpacity] = useState<number>(0.45);
  const [baseOpacity, setBaseOpacity] = useState<number>(0.75);
  const [colorizePreset, setColorizePreset] = useState<ReferenceLayerColorPreset>('original');
  const [colorizeHex, setColorizeHex] = useState<string>('#3b82f6');
  const [invertColors, setInvertColors] = useState<boolean>(false);
  const [lockEdit, setLockEdit] = useState<boolean>(true);
  const [lockMove, setLockMove] = useState<boolean>(false);
  const [lockScale, setLockScale] = useState<boolean>(false);
  const [onionSkinEnabled, setOnionSkinEnabled] = useState<boolean>(false);
  const [placeInReferenceGroup, setPlaceInReferenceGroup] = useState<boolean>(true);
  const [ensureWorkingLayerAbove, setEnsureWorkingLayerAbove] = useState<boolean>(true);

  const [decodedFrames, setDecodedFrames] = useState<DecodedReferenceFrameItem[]>([]);
  const [previewUrls, setPreviewUrls] = useState<string[]>([]);
  const [sourceFileLabel, setSourceFileLabel] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const triggerPickFiles = (kind: ReferenceLayerSourceKind) => {
    setSourceKind(kind);
    setErrorMsg(null);
    window.setTimeout(() => {
      fileInputRef.current?.click();
    }, 10);
  };

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const files = Array.from(fileList);
      const effectiveKind: ReferenceLayerSourceKind =
        files.length > 1 ? 'sequence' : sourceKind === 'empty' ? 'png' : sourceKind;
      const res = await importFilesToReferenceFrames(files, {
        sourceKind: effectiveKind,
        targetWidth: canvasWidth,
        targetHeight: canvasHeight,
        fitMode,
      });
      setDecodedFrames(res.frames);
      setPreviewUrls(res.frames.slice(0, 12).map((fr) => pixelGridToDataUrl(fr.grid)));
      setSourceFileLabel(res.sourceName);
      setSourceKind(res.sourceKind);
      if (layerName === 'Referencia' || !layerName.trim()) {
        const cleanBase = res.sourceName.replace(/\.[^.]+$/, '');
        setLayerName(`Ref · ${cleanBase.slice(0, 22)}`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo importar la referencia.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirm = (emptyMode = false) => {
    const emptyGrid = Array.from({ length: canvasHeight }, () =>
      Array<string | null>(canvasWidth).fill(null)
    );
    const framesToCommit: DecodedReferenceFrameItem[] =
      emptyMode || decodedFrames.length === 0
        ? [{ name: layerName.trim() || 'Referencia', delayMs: 100, grid: emptyGrid }]
        : decodedFrames;

    const config = createDefaultReferenceConfig({
      ghostMode,
      ghostOpacity,
      colorizePreset,
      colorizeHex,
      invertColors,
      lockEdit,
      lockMove,
      lockScale,
      onionSkinEnabled,
      sourceName: emptyMode ? undefined : sourceFileLabel || undefined,
      sourceKind: emptyMode ? 'empty' : sourceKind,
    });

    onCreateReferenceLayer({
      layerName: layerName.trim() || 'Referencia',
      frames: framesToCommit,
      config,
      initialOpacity: baseOpacity,
      placeInReferenceGroup,
      ensureWorkingLayerAbove,
    });
    onNotify?.(
      framesToCommit.length > 1
        ? `Capa de Referencia animada creada (${framesToCommit.length} frames sincronizados en Timeline).`
        : `Capa de Referencia "${layerName.trim() || 'Referencia'}" añadida debajo de la capa de dibujo.`
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-xl border shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        style={{
          backgroundColor: 'var(--studio-bg-panel)',
          borderColor: 'var(--studio-border-strong)',
          color: 'var(--studio-text)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="px-4 py-3 border-b flex items-center justify-between"
          style={{
            backgroundColor: 'var(--studio-bg-bar)',
            borderColor: 'var(--studio-border)',
          }}
        >
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4" style={{ color: 'var(--studio-accent)' }} />
            <div>
              <h3 className="text-xs font-bold">Nueva Capa de Referencia</h3>
              <p className="text-[10px] opacity-70">
                Referencia visual aislada bajo tu dibujo · No se exporta ni se combina accidentalmente
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:opacity-80 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          multiple={sourceKind === 'sequence'}
          accept=".png,.webp,.gif,.jpg,.jpeg,image/png,image/webp,image/gif,image/jpeg"
          className="hidden"
          onChange={(e) => {
            void handleFilesSelected(e.target.files);
            e.target.value = '';
          }}
        />

        {/* Body */}
        <div className="p-4 overflow-y-auto flex flex-col gap-3 text-[11px]">
          {/* Source Kind Selector */}
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wide opacity-75 mb-1.5">
              Origen de la Referencia (PNG, WEBP, GIF, Spritesheet o Secuencia)
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {(
                [
                  { id: 'png', label: 'PNG / JPG', icon: ImageIcon },
                  { id: 'webp', label: 'WEBP Anim.', icon: Sparkles },
                  { id: 'gif', label: 'GIF Animado', icon: Film },
                  { id: 'spritesheet', label: 'Spritesheet', icon: Grid },
                  { id: 'sequence', label: 'Secuencia', icon: Upload },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = sourceKind === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => triggerPickFiles(item.id)}
                    className="p-2 rounded-lg border flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors"
                    style={{
                      backgroundColor: active
                        ? 'color-mix(in srgb, var(--studio-accent) 18%, var(--studio-bg-card))'
                        : 'var(--studio-bg-card)',
                      borderColor: active ? 'var(--studio-accent)' : 'var(--studio-border)',
                    }}
                  >
                    <Icon className="w-4 h-4" style={{ color: 'var(--studio-accent)' }} />
                    <span className="text-[10px] font-semibold">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {errorMsg && (
            <div className="p-2 rounded border border-rose-500/40 bg-rose-500/10 text-rose-300 text-[10px]">
              {errorMsg}
            </div>
          )}

          {/* Loaded Preview */}
          <div
            className="p-2.5 rounded-lg border flex flex-col gap-2"
            style={{
              backgroundColor: 'var(--studio-bg-card)',
              borderColor: 'var(--studio-border)',
            }}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold">
                {loading
                  ? 'Decodificando referencia...'
                  : decodedFrames.length > 0
                  ? `${sourceFileLabel} · ${decodedFrames.length} fotograma${
                      decodedFrames.length === 1 ? '' : 's'
                    }`
                  : 'Ningún archivo cargado aún (puedes elegir un formato arriba o crear una capa vacía)'}
              </span>
              <select
                value={fitMode}
                onChange={(e) =>
                  setFitMode(e.target.value as 'contain' | 'cover' | 'original_center')
                }
                className="px-1.5 py-0.5 rounded border text-[9.5px]"
                style={{
                  backgroundColor: 'var(--studio-bg-panel)',
                  borderColor: 'var(--studio-border)',
                  color: 'var(--studio-text)',
                }}
              >
                <option value="contain">Ajustar al lienzo ({canvasWidth}×{canvasHeight})</option>
                <option value="cover">Llenar lienzo</option>
                <option value="original_center">Tamaño original centrado</option>
              </select>
            </div>

            {previewUrls.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {previewUrls.map((url, idx) => (
                  <div
                    key={idx}
                    className="w-12 h-12 shrink-0 rounded border flex flex-col items-center justify-center overflow-hidden relative bg-slate-950/70"
                    style={{ borderColor: 'var(--studio-border)' }}
                  >
                    <img
                      src={url}
                      alt={`Frame ${idx + 1}`}
                      className="w-full h-full object-contain"
                      style={{
                        imageRendering: 'pixelated',
                        opacity: ghostMode ? ghostOpacity * baseOpacity : baseOpacity,
                        filter: invertColors ? 'invert(1)' : undefined,
                      }}
                    />
                    <span className="absolute bottom-0 right-0 px-1 text-[8px] font-mono bg-black/75 text-slate-200">
                      {idx + 1}
                    </span>
                  </div>
                ))}
                {decodedFrames.length > 12 && (
                  <span className="text-[10px] opacity-70 px-2 shrink-0">
                    +{decodedFrames.length - 12} más
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Layer Name & Visual Options */}
          <div className="grid grid-cols-2 gap-3">
            <div
              className="p-2.5 rounded-lg border flex flex-col gap-2"
              style={{
                backgroundColor: 'var(--studio-bg-card)',
                borderColor: 'var(--studio-border)',
              }}
            >
              <label className="flex flex-col gap-1">
                <span className="text-[10px] font-semibold">Nombre de Capa</span>
                <input
                  type="text"
                  value={layerName}
                  onChange={(e) => setLayerName(e.target.value)}
                  placeholder="Referencia Personaje / FX / Escenario"
                  className="px-2 py-1 rounded border text-[11px]"
                  style={{
                    backgroundColor: 'var(--studio-bg-panel)',
                    borderColor: 'var(--studio-border)',
                    color: 'var(--studio-text)',
                  }}
                />
              </label>

              <label className="flex items-center justify-between text-[10px]">
                <span>Opacidad base: {Math.round(baseOpacity * 100)}%</span>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={baseOpacity}
                  onChange={(e) => setBaseOpacity(Number(e.target.value))}
                  className="w-28"
                />
              </label>

              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-[10px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ghostMode}
                    onChange={(e) => setGhostMode(e.target.checked)}
                  />
                  <Ghost className="w-3 h-3 text-sky-400" />
                  <span>Modo fantasma</span>
                </label>
                {ghostMode && (
                  <input
                    type="range"
                    min={0.1}
                    max={0.85}
                    step={0.05}
                    value={ghostOpacity}
                    onChange={(e) => setGhostOpacity(Number(e.target.value))}
                    className="w-24"
                  />
                )}
              </div>

              <label className="flex items-center gap-1.5 text-[10px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={invertColors}
                  onChange={(e) => setInvertColors(e.target.checked)}
                />
                <span>Invertir colores</span>
              </label>
            </div>

            <div
              className="p-2.5 rounded-lg border flex flex-col gap-2"
              style={{
                backgroundColor: 'var(--studio-bg-card)',
                borderColor: 'var(--studio-border)',
              }}
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold flex items-center gap-1">
                  <Palette className="w-3 h-3" style={{ color: 'var(--studio-accent)' }} />
                  <span>Colorización</span>
                </span>
                {colorizePreset === 'custom' && (
                  <input
                    type="color"
                    value={colorizeHex}
                    onChange={(e) => setColorizeHex(e.target.value)}
                    className="w-6 h-5 rounded border cursor-pointer"
                  />
                )}
              </div>
              <div className="grid grid-cols-3 gap-1">
                {COLOR_PRESETS.map((p) => {
                  const active = colorizePreset === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setColorizePreset(p.id)}
                      className="px-1.5 py-1 rounded border text-[9.5px] flex items-center gap-1 cursor-pointer"
                      style={{
                        backgroundColor: active
                          ? 'color-mix(in srgb, var(--studio-accent) 22%, var(--studio-bg-panel))'
                          : 'var(--studio-bg-panel)',
                        borderColor: active ? 'var(--studio-accent)' : 'var(--studio-border)',
                      }}
                    >
                      {p.swatch && (
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: p.swatch }}
                        />
                      )}
                      <span className="truncate">{p.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Locks & Group Behavior */}
              <div className="pt-1 border-t border-slate-800/60 flex flex-col gap-1">
                <span className="text-[9.5px] font-semibold opacity-75 flex items-center gap-1">
                  <Lock className="w-2.5 h-2.5" />
                  <span>Protección y Organización</span>
                </span>
                <div className="grid grid-cols-3 gap-1 text-[9.5px]">
                  <label className="flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={lockEdit}
                      onChange={(e) => setLockEdit(e.target.checked)}
                    />
                    <span>Bloq. edición</span>
                  </label>
                  <label className="flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={lockMove}
                      onChange={(e) => setLockMove(e.target.checked)}
                    />
                    <span>Bloq. mov.</span>
                  </label>
                  <label className="flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={lockScale}
                      onChange={(e) => setLockScale(e.target.checked)}
                    />
                    <span>Bloq. escala</span>
                  </label>
                </div>
                <label className="flex items-center gap-1.5 text-[9.5px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onionSkinEnabled}
                    onChange={(e) => setOnionSkinEnabled(e.target.checked)}
                  />
                  <span>Activar Papel Cebolla sobre la referencia (Ant + Act + Post)</span>
                </label>
                <label className="flex items-center gap-1.5 text-[9.5px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={placeInReferenceGroup}
                    onChange={(e) => setPlaceInReferenceGroup(e.target.checked)}
                  />
                  <FolderPlus className="w-3 h-3 text-sky-400" />
                  <span>Organizar en "Grupo Referencias"</span>
                </label>
                <label className="flex items-center gap-1.5 text-[9.5px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ensureWorkingLayerAbove}
                    onChange={(e) => setEnsureWorkingLayerAbove(e.target.checked)}
                  />
                  <span>Seleccionar automáticamente la capa de dibujo superior</span>
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div
          className="px-4 py-2.5 border-t flex items-center justify-between"
          style={{
            backgroundColor: 'var(--studio-bg-bar)',
            borderColor: 'var(--studio-border)',
          }}
        >
          <button
            type="button"
            onClick={() => handleConfirm(true)}
            className="px-3 py-1.5 rounded border text-[10.5px] font-medium cursor-pointer hover:opacity-90"
            style={{
              backgroundColor: 'var(--studio-bg-card)',
              borderColor: 'var(--studio-border)',
            }}
          >
            Crear Capa de Referencia Vacía
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded border text-[10.5px] cursor-pointer"
              style={{
                backgroundColor: 'var(--studio-bg-card)',
                borderColor: 'var(--studio-border)',
              }}
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={loading || decodedFrames.length === 0}
              onClick={() => handleConfirm(false)}
              className="px-4 py-1.5 rounded text-[11px] font-bold cursor-pointer disabled:opacity-45"
              style={{
                backgroundColor: 'var(--studio-accent)',
                color: 'var(--studio-accent-text)',
              }}
            >
              {decodedFrames.length > 1
                ? `Insertar Secuencia (${decodedFrames.length}f)`
                : 'Insertar Capa de Referencia'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
