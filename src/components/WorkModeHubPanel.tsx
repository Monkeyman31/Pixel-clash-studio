import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Compass,
  Download,
  Film,
  Flame,
  Grid,
  Layers,
  LayoutGrid,
  LayoutTemplate,
  Lightbulb,
  Mountain,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Settings,
  ShieldAlert,
  Sliders,
  Sparkles,
  Swords,
  Upload,
  Wand2,
} from 'lucide-react';
import {
  DummyBehaviorState,
  DummyOpponent,
  EditableFxRecipe,
  FightingGameProfileId,
  FxStudioWorkspaceTab,
  GuidesConfig,
  GuidesModalTab,
  Layer,
  ProjectWorkMode,
  StageBuilderRole,
  StageParallaxConfig,
  TilesetWorkspaceConfig,
  ToolType,
  WorkModeVisualPreferences,
} from '../types';
import type { RightPanelConfig, RightPanelId } from '../constants/workspaceThemes';
import {
  analyzeTilesetSeams,
  DEFAULT_WORK_MODE_VISUAL_PREFERENCES,
  getContrastTextForHex,
  normalizeProjectWorkMode,
  PARALLAX_SPEED_PRESETS,
  WORK_MODE_ORDER,
  WORK_MODES_REGISTRY,
} from '../utils/workModesEngine';
import {
  FIGHTING_GAME_PROFILE_ORDER,
  FIGHTING_GAME_PROFILES,
} from '../utils/fightingGameProfiles';
import { StudioSlider } from './StudioSlider';

const STAGE_BUILDER_ROLES: {
  id: StageBuilderRole;
  label: string;
  speed: number;
  accent: string;
}[] = [
  { id: 'fondo', label: 'Fondo', speed: 0.15, accent: '#38bdf8' },
  { id: 'tiles', label: 'Tiles', speed: 1.0, accent: '#10b981' },
  { id: 'objetos', label: 'Objetos', speed: 0.75, accent: '#14b8a6' },
  { id: 'decoracion', label: 'Decoración', speed: 1.35, accent: '#f43f5e' },
  { id: 'parallax', label: 'Parallax', speed: 0.45, accent: '#6366f1' },
  { id: 'fx', label: 'Efectos ambientales', speed: 1.15, accent: '#22d3ee' },
];

const CUSTOM_MODULE_LABELS: { id: RightPanelId; label: string }[] = [
  { id: 'combat', label: 'Fighting Studio' },
  { id: 'stage_builder', label: 'Stage & Prop Builder' },
  { id: 'hud_studio', label: 'Estilos & HUD' },
  { id: 'ref_analysis', label: 'Referencias' },
  { id: 'animation', label: 'Animación' },
  { id: 'ai', label: 'Generación Procedural' },
  { id: 'symmetry', label: 'Simetría' },
  { id: 'layers', label: 'Capas' },
];

interface WorkModeHubPanelProps {
  workMode: ProjectWorkMode;
  onChangeWorkMode: (mode: ProjectWorkMode) => void;
  canvasWidth: number;
  canvasHeight: number;
  layers: Layer[];
  compositeGrid: (string | null)[][];
  // Visual mode preferences
  workModeVisualPrefs?: WorkModeVisualPreferences;
  onOpenWorkModePreferences?: () => void;
  // Stage Parallax & Guides
  stageParallaxConfig: StageParallaxConfig;
  onChangeStageParallaxConfig: (next: StageParallaxConfig) => void;
  onUpdateLayerParallaxSpeed: (layerIndex: number, speed: number) => void;
  // Tileset Studio (consolidated inside Stage Studio)
  tilesetConfig: TilesetWorkspaceConfig;
  onChangeTilesetConfig: (next: TilesetWorkspaceConfig) => void;
  // Non-destructive actions
  onCreateSuggestedLayers: (mode: ProjectWorkMode) => void;
  onApplyModeGuides: (mode: ProjectWorkMode) => void;
  onInsertTemplate: (templateId: string) => void;
  // FX Studio shortcuts
  onOpenFxStudio: (tab?: 'generator' | 'lab' | 'library' | FxStudioWorkspaceTab, recipe?: EditableFxRecipe | null) => void;
  lastGeneratedFxRecipe?: EditableFxRecipe | null;
  activeLayerFxRecipe?: EditableFxRecipe | null;
  onOpenExportModal: () => void;
  // Perspective & Stage Depth Guides integration
  guidesConfig?: GuidesConfig;
  onChangeGuidesConfig?: (next: GuidesConfig) => void;
  onOpenGuidesModal?: (tab?: GuidesModalTab) => void;
  // Stage Builder + Tiles + Optional Fighting Profile
  activeFightingProfile?: FightingGameProfileId;
  onApplyFightingProfile?: (id: FightingGameProfileId) => void;
  showProfileGuides?: boolean;
  onToggleProfileGuides?: (show: boolean) => void;
  onAddStageRoleLayer?: (role: StageBuilderRole) => void;
  onSelectTool?: (tool: ToolType) => void;
  onFocusTilesetsPanel?: () => void;
  onFocusPanel?: (id: RightPanelId) => void;
  // Fighter Mode Practice Dummy
  dummyOpponent?: DummyOpponent;
  onChangeDummyOpponent?: (next: DummyOpponent) => void;
  // Animation & Custom modular helpers
  isPlaying?: boolean;
  onTogglePlay?: () => void;
  onOpenImportReference?: () => void;
  panelConfigs?: RightPanelConfig[];
  onTogglePanelVisible?: (id: RightPanelId) => void;
}

const MODE_ICON_MAP: Record<ProjectWorkMode, React.FC<{ className?: string }>> = {
  fighter: Swords,
  stage: Mountain,
  animation: Film,
  fx: Flame,
  custom: Sliders,
};

export const WorkModeHubPanel: React.FC<WorkModeHubPanelProps> = ({
  workMode: rawWorkMode,
  onChangeWorkMode,
  canvasWidth,
  canvasHeight,
  layers,
  compositeGrid,
  workModeVisualPrefs = DEFAULT_WORK_MODE_VISUAL_PREFERENCES,
  onOpenWorkModePreferences,
  stageParallaxConfig,
  onChangeStageParallaxConfig,
  onUpdateLayerParallaxSpeed,
  tilesetConfig,
  onChangeTilesetConfig,
  onCreateSuggestedLayers,
  onApplyModeGuides,
  onInsertTemplate,
  onOpenFxStudio,
  lastGeneratedFxRecipe,
  activeLayerFxRecipe,
  onOpenExportModal,
  guidesConfig,
  onChangeGuidesConfig,
  onOpenGuidesModal,
  activeFightingProfile = 'custom',
  onApplyFightingProfile,
  showProfileGuides = false,
  onToggleProfileGuides,
  onAddStageRoleLayer,
  onSelectTool,
  onFocusTilesetsPanel,
  onFocusPanel,
  dummyOpponent,
  onChangeDummyOpponent,
  isPlaying = false,
  onTogglePlay,
  onOpenImportReference,
  panelConfigs = [],
  onTogglePanelVisible,
}) => {
  const workMode = normalizeProjectWorkMode(rawWorkMode);
  const modeDef = WORK_MODES_REGISTRY[workMode];
  const repeatCanvasRef = useRef<HTMLCanvasElement>(null);
  const autotileCanvasRef = useRef<HTMLCanvasElement>(null);
  const [stageTilesExpanded, setStageTilesExpanded] = useState<boolean>(false);

  const getModeDisplayColor = (id: ProjectWorkMode) => {
    if (!workModeVisualPrefs.changeColorsWithMode) return 'var(--studio-accent)';
    return workModeVisualPrefs.customModeColors[id] || WORK_MODES_REGISTRY[id].accentColor;
  };

  const activeModeColor = getModeDisplayColor(workMode);
  const activeModeBadgeText = workModeVisualPrefs.changeColorsWithMode
    ? getContrastTextForHex(
        workModeVisualPrefs.customModeColors[workMode] || modeDef.accentColor
      )
    : 'var(--studio-accent-text)';

  const seamReport = useMemo(() => {
    if (workMode !== 'stage' || !stageTilesExpanded) return null;
    return analyzeTilesetSeams(compositeGrid, canvasWidth, canvasHeight);
  }, [workMode, stageTilesExpanded, compositeGrid, canvasWidth, canvasHeight]);

  // Render live 3x3 Tileset Seamless Repeat Preview inside Stage Studio
  useEffect(() => {
    if (workMode !== 'stage' || !stageTilesExpanded) return;
    const canvas = repeatCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cw = canvas.width;
    const ch = canvas.height;
    ctx.clearRect(0, 0, cw, ch);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, cw, ch);

    const tileW = cw / 3;
    const tileH = ch / 3;
    const cellW = tileW / Math.max(1, canvasWidth);
    const cellH = tileH / Math.max(1, canvasHeight);

    for (let ty = 0; ty < 3; ty++) {
      for (let tx = 0; tx < 3; tx++) {
        const ox = tx * tileW;
        const oy = ty * tileH;
        for (let y = 0; y < canvasHeight; y++) {
          const row = compositeGrid[y];
          if (!row) continue;
          for (let x = 0; x < canvasWidth; x++) {
            const col = row[x];
            if (!col) continue;
            ctx.fillStyle = col;
            ctx.fillRect(
              Math.floor(ox + x * cellW),
              Math.floor(oy + y * cellH),
              Math.ceil(cellW),
              Math.ceil(cellH)
            );
          }
        }
      }
    }

    ctx.strokeStyle = 'rgba(16, 185, 129, 0.8)';
    ctx.lineWidth = 1;
    ctx.strokeRect(
      Math.floor(tileW) + 0.5,
      Math.floor(tileH) + 0.5,
      Math.floor(tileW),
      Math.floor(tileH)
    );
  }, [workMode, stageTilesExpanded, compositeGrid, canvasWidth, canvasHeight]);

  // Render 16-tile Autotile bitmask preview inside Stage Studio
  useEffect(() => {
    if (workMode !== 'stage' || !stageTilesExpanded || !tilesetConfig.showAutotilePreview) return;
    const canvas = autotileCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cw = canvas.width;
    const ch = canvas.height;
    ctx.clearRect(0, 0, cw, ch);
    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, cw, ch);

    const off = document.createElement('canvas');
    off.width = canvasWidth;
    off.height = canvasHeight;
    const octx = off.getContext('2d');
    if (!octx) return;
    for (let y = 0; y < canvasHeight; y++) {
      const row = compositeGrid[y];
      if (!row) continue;
      for (let x = 0; x < canvasWidth; x++) {
        if (row[x]) {
          octx.fillStyle = row[x]!;
          octx.fillRect(x, y, 1, 1);
        }
      }
    }

    const slotW = Math.floor(cw / 4);
    const slotH = Math.floor(ch / 4);
    ctx.imageSmoothingEnabled = false;
    for (let mask = 0; mask < 16; mask++) {
      const col = mask % 4;
      const row = Math.floor(mask / 4);
      const x = col * slotW + 2;
      const y = row * slotH + 2;
      const w = slotW - 4;
      const h = slotH - 4;
      ctx.drawImage(off, x, y, w, h);

      ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
      ctx.lineWidth = 1.5;
      if ((mask & 1) === 0) {
        ctx.beginPath(); ctx.moveTo(x, y + 0.5); ctx.lineTo(x + w, y + 0.5); ctx.stroke();
      }
      if ((mask & 2) === 0) {
        ctx.beginPath(); ctx.moveTo(x + w - 0.5, y); ctx.lineTo(x + w - 0.5, y + h); ctx.stroke();
      }
      if ((mask & 4) === 0) {
        ctx.beginPath(); ctx.moveTo(x, y + h - 0.5); ctx.lineTo(x + w, y + h - 0.5); ctx.stroke();
      }
      if ((mask & 8) === 0) {
        ctx.beginPath(); ctx.moveTo(x + 0.5, y); ctx.lineTo(x + 0.5, y + h); ctx.stroke();
      }
    }
  }, [workMode, stageTilesExpanded, tilesetConfig.showAutotilePreview, compositeGrid, canvasWidth, canvasHeight]);

  const editableRecipe = activeLayerFxRecipe || lastGeneratedFxRecipe;

  return (
    <div className="flex flex-col gap-3 text-[11px]">
      {/* 5-Mode Consolidated Non-Destructive Selector */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-1 text-[10px] font-mono">
          <span className="uppercase tracking-wider opacity-75">Modo de Proyecto</span>
          <div className="flex items-center gap-1.5">
            <span className="text-[9px] text-emerald-400">No destructivo</span>
            {onOpenWorkModePreferences && (
              <button
                type="button"
                onClick={onOpenWorkModePreferences}
                title="Interfaz → Modos de Proyecto"
                className="p-1 rounded border hover:bg-white/10 transition-colors cursor-pointer"
                style={{
                  borderColor: 'var(--studio-border)',
                  backgroundColor: 'var(--studio-bg-elevated)',
                  color: 'var(--studio-text-muted)',
                }}
              >
                <Settings className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-5 gap-1">
          {WORK_MODE_ORDER.map((id) => {
            const def = WORK_MODES_REGISTRY[id];
            const Icon = MODE_ICON_MAP[id];
            const active = workMode === id;
            const btnAccent = getModeDisplayColor(id);
            return (
              <button
                key={id}
                type="button"
                onClick={() => onChangeWorkMode(id)}
                title={`${def.label} — ${def.description}`}
                className="py-1.5 px-1 rounded-md border flex flex-col items-center gap-0.5 transition-colors cursor-pointer"
                style={{
                  backgroundColor: active
                    ? `color-mix(in srgb, ${btnAccent} 22%, var(--studio-bg-elevated))`
                    : 'var(--studio-bg-elevated)',
                  borderColor: active ? btnAccent : 'var(--studio-border)',
                  color: active ? 'var(--studio-text)' : 'var(--studio-text-muted)',
                }}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="text-[9px] font-semibold truncate w-full text-center">
                  {def.shortLabel}
                </span>
              </button>
            );
          })}
        </div>

        {/* Active Mode Summary Banner (respects changeVisualElementsWithMode) */}
        {workModeVisualPrefs.changeVisualElementsWithMode && (
          <div
            className="p-2 rounded-lg border text-[10px] leading-snug studio-theme-transition"
            style={{
              backgroundColor: `color-mix(in srgb, ${activeModeColor} 12%, var(--studio-bg-elevated))`,
              borderColor: `color-mix(in srgb, ${activeModeColor} 45%, var(--studio-border))`,
            }}
          >
            <div className="flex items-center justify-between gap-1.5 font-bold mb-0.5">
              <span className="truncate">{modeDef.label}</span>
              <span
                className="px-1.5 py-0.5 rounded text-[9px] font-mono shrink-0 whitespace-nowrap"
                style={{ backgroundColor: activeModeColor, color: activeModeBadgeText }}
              >
                {modeDef.badge}
              </span>
            </div>
            <p className="opacity-85">{modeDef.description}</p>
          </div>
        )}

        {/* Quick Mode Setup Actions (respects showModeQuickActions) */}
        {workModeVisualPrefs.showModeQuickActions && (
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => onCreateSuggestedLayers(workMode)}
              className="py-1.5 px-2 rounded border text-[10px] font-semibold flex items-center justify-center gap-1 hover:bg-white/5 cursor-pointer"
              style={{ borderColor: 'var(--studio-border-strong)', backgroundColor: 'var(--studio-bg-elevated)' }}
              title={`Añadir ${modeDef.suggestedLayers.length} capas sugeridas sin borrar las existentes`}
            >
              <Layers className="w-3 h-3 text-sky-400 shrink-0" />
              <span className="truncate">+{modeDef.suggestedLayers.length} Capas Base</span>
            </button>
            <button
              type="button"
              onClick={() => onApplyModeGuides(workMode)}
              className="py-1.5 px-2 rounded border text-[10px] font-semibold flex items-center justify-center gap-1 hover:bg-white/5 cursor-pointer"
              style={{ borderColor: 'var(--studio-border-strong)', backgroundColor: 'var(--studio-bg-elevated)' }}
              title="Aplicar guías inteligentes para este modo"
            >
              <Compass className="w-3 h-3 text-amber-400 shrink-0" />
              <span className="truncate">Guías del Modo</span>
            </button>
          </div>
        )}

        {/* Mode-Specific Tips (respects showModeTips) */}
        {workModeVisualPrefs.showModeTips && modeDef.tips.length > 0 && (
          <div
            className="p-2 rounded-lg border text-[10px] flex flex-col gap-1"
            style={{
              borderColor: 'var(--studio-border)',
              backgroundColor: 'var(--studio-bg-card)',
              color: 'var(--studio-text-muted)',
            }}
          >
            <div className="flex items-center gap-1 font-semibold" style={{ color: 'var(--studio-text)' }}>
              <Lightbulb className="w-3 h-3 text-amber-400 shrink-0" />
              <span>Consejos · {modeDef.shortLabel}</span>
            </div>
            {modeDef.tips.map((tip, i) => (
              <div key={i} className="leading-snug pl-1">
                • {tip}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ===================== 1. FIGHTER STUDIO CONTROLS ===================== */}
      {workMode === 'fighter' && (
        <div className="flex flex-col gap-2.5 pt-2 border-t" style={{ borderColor: 'var(--studio-border)' }}>
          {workModeVisualPrefs.showModeQuickActions && onFocusPanel && (
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onFocusPanel('combat')}
                className="h-8 px-2 rounded border text-[10px] font-bold flex items-center justify-center gap-1 hover:bg-white/5 cursor-pointer"
                style={{
                  borderColor: 'var(--studio-accent)',
                  backgroundColor: 'var(--studio-accent-soft)',
                  color: 'var(--studio-text)',
                }}
              >
                <Swords className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Fighting Studio</span>
              </button>
              <button
                type="button"
                onClick={() => onFocusPanel('hud_studio')}
                className="h-8 px-2 rounded border text-[10px] font-semibold flex items-center justify-center gap-1 hover:bg-white/5 cursor-pointer"
                style={{
                  borderColor: 'var(--studio-border-strong)',
                  backgroundColor: 'var(--studio-bg-elevated)',
                }}
              >
                <LayoutTemplate className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="truncate">Retratos y HUD</span>
              </button>
            </div>
          )}

          {dummyOpponent && onChangeDummyOpponent && (
            <div
              className="p-2.5 rounded-lg border flex flex-col gap-2"
              style={{
                borderColor: dummyOpponent.enabled ? 'rgba(239, 68, 68, 0.5)' : 'var(--studio-border)',
                backgroundColor: 'var(--studio-bg-elevated)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-rose-400">
                  Sparring Dummy P2
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onChangeDummyOpponent({ ...dummyOpponent, enabled: !dummyOpponent.enabled })
                  }
                  className="px-2 py-0.5 rounded border text-[10px] font-semibold whitespace-nowrap transition-colors cursor-pointer"
                  style={{
                    backgroundColor: dummyOpponent.enabled ? 'rgba(239, 68, 68, 0.2)' : 'var(--studio-bg-card)',
                    borderColor: dummyOpponent.enabled ? '#ef4444' : 'var(--studio-border-strong)',
                    color: dummyOpponent.enabled ? '#fca5a5' : 'var(--studio-text)',
                  }}
                >
                  {dummyOpponent.enabled ? 'Desactivar Dummy' : 'Activar Sparring'}
                </button>
              </div>

              {dummyOpponent.enabled && (
                <div className="flex flex-col gap-2 pt-1 border-t" style={{ borderColor: 'var(--studio-border)' }}>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: 'idle', label: 'Idle' },
                        { id: 'walk', label: 'Walk' },
                        { id: 'block', label: 'Block' },
                        { id: 'jump', label: 'Jump' },
                        { id: 'hitstun', label: 'Hitstun' },
                        { id: 'counter_hit', label: 'Counter' },
                      ] as { id: DummyBehaviorState; label: string }[]
                    ).map((st) => {
                      const active = (dummyOpponent.state || 'idle') === st.id;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => onChangeDummyOpponent({ ...dummyOpponent, state: st.id })}
                          className="py-1 rounded border text-[9.5px] font-semibold transition-colors cursor-pointer"
                          style={{
                            backgroundColor: active ? 'rgba(239, 68, 68, 0.22)' : 'var(--studio-bg-card)',
                            borderColor: active ? '#ef4444' : 'var(--studio-border)',
                            color: active ? '#fecaca' : 'var(--studio-text-muted)',
                          }}
                        >
                          {st.label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[10px]">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={dummyOpponent.showHurtbox}
                        onChange={(e) =>
                          onChangeDummyOpponent({ ...dummyOpponent, showHurtbox: e.target.checked })
                        }
                        className="accent-rose-500"
                      />
                      <span>Mostrar Hurtbox P2</span>
                    </label>
                    <span className="font-mono tabular-nums opacity-75">
                      Dist: {dummyOpponent.distance}px
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Fighter & Portrait / Cut-in Templates */}
          {modeDef.templates.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider opacity-80">
                Plantillas de Retratos, Cut-In y Fighting UI
              </span>
              <div className="grid grid-cols-2 gap-1">
                {modeDef.templates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => onInsertTemplate(tpl.id)}
                    className="p-1.5 rounded border text-left hover:bg-white/5 transition-colors cursor-pointer"
                    style={{ borderColor: 'var(--studio-border)', backgroundColor: 'var(--studio-bg-elevated)' }}
                  >
                    <div className="text-[10px] font-semibold truncate">{tpl.name}</div>
                    <div className="text-[9px] opacity-65 truncate">{tpl.subtitle}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => onOpenFxStudio('generator')}
              className="p-2 rounded border text-[10px] font-semibold flex items-center justify-center gap-1 hover:bg-white/5 cursor-pointer"
              style={{ borderColor: 'var(--studio-border)', backgroundColor: 'var(--studio-bg-elevated)' }}
            >
              <Flame className="w-3.5 h-3.5 text-orange-400" />
              <span>FX Combate</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenFxStudio('lab')}
              className="p-2 rounded border text-[10px] font-semibold flex items-center justify-center gap-1 hover:bg-white/5 cursor-pointer"
              style={{ borderColor: 'var(--studio-border)', backgroundColor: 'var(--studio-bg-elevated)' }}
            >
              <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
              <span>FX Lab</span>
            </button>
          </div>
        </div>
      )}

      {/* ===================== 2. STAGE STUDIO CONTROLS (INCLUDES TILESETS & PROPS 2.5D) ===================== */}
      {workMode === 'stage' && (
        <div className="flex flex-col gap-3 pt-2 border-t" style={{ borderColor: 'var(--studio-border)' }}>
          {/* Stage Builder Modular by Roles + Quick Tiles Launch */}
          <div
            className="p-2.5 rounded-lg border flex flex-col gap-2"
            style={{ borderColor: 'var(--studio-border)', backgroundColor: 'var(--studio-bg-elevated)' }}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                Stage Builder Modular
              </span>
              <span className="text-[10px] font-mono tabular-nums opacity-70">
                {layers.length} capas
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1">
              {STAGE_BUILDER_ROLES.map((role) => {
                const count = layers.filter((l) => l.stageRole === role.id).length;
                return (
                  <button
                    key={role.id}
                    type="button"
                    onClick={() => onAddStageRoleLayer?.(role.id)}
                    title={`Añadir capa modular de ${role.label} (Parallax ${role.speed.toFixed(2)}×)`}
                    className="h-7 px-2 rounded border text-[10px] font-medium flex items-center justify-between gap-1 hover:bg-white/5 transition-colors cursor-pointer"
                    style={{
                      borderColor: count > 0 ? role.accent : 'var(--studio-border)',
                      backgroundColor: 'var(--studio-bg-card)',
                    }}
                  >
                    <span className="truncate">{role.label}</span>
                    <span className="font-mono tabular-nums text-[9px] opacity-80 flex items-center gap-0.5 shrink-0">
                      {count > 0 ? `${count}·` : ''}+
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-1.5 pt-1 border-t" style={{ borderColor: 'var(--studio-border)' }}>
              <button
                type="button"
                onClick={() => onSelectTool?.('tile')}
                className="h-7 px-2 rounded border text-[10px] font-semibold flex items-center justify-center gap-1 whitespace-nowrap hover:bg-white/5 cursor-pointer"
                style={{
                  borderColor: 'rgba(16,185,129,0.45)',
                  backgroundColor: 'rgba(16,185,129,0.14)',
                  color: '#6ee7b7',
                }}
              >
                <LayoutGrid className="w-3 h-3" />
                <span>Herramienta Tiles</span>
              </button>
              <button
                type="button"
                onClick={() => onFocusTilesetsPanel?.()}
                className="h-7 px-2 rounded border text-[10px] font-semibold flex items-center justify-center gap-1 whitespace-nowrap hover:bg-white/5 cursor-pointer"
                style={{
                  borderColor: 'var(--studio-border-strong)',
                  backgroundColor: 'var(--studio-bg-card)',
                }}
              >
                <Grid className="w-3 h-3 text-sky-400" />
                <span>Panel Tilesets</span>
              </button>
            </div>
            {onFocusPanel && (
              <button
                type="button"
                onClick={() => onFocusPanel('stage_builder')}
                className="w-full h-8 px-2.5 rounded border text-[10px] font-bold flex items-center justify-center gap-1.5 hover:bg-emerald-500/20 transition-colors cursor-pointer"
                style={{
                  borderColor: 'rgba(16,185,129,0.55)',
                  backgroundColor: 'rgba(16,185,129,0.12)',
                  color: '#6ee7b7',
                }}
              >
                <Mountain className="w-3.5 h-3.5" />
                <span>Abrir Stage Builder + Prop Builder 2.5D</span>
              </button>
            )}
          </div>

          {/* Parallax Controller */}
          <div className="p-2.5 rounded-lg border flex flex-col gap-2" style={{ borderColor: 'var(--studio-border)', backgroundColor: 'var(--studio-bg-elevated)' }}>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                Sistema Parallax en Vivo
              </span>
              <label className="flex items-center gap-1 text-[10px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={stageParallaxConfig.enabled}
                  onChange={(e) =>
                    onChangeStageParallaxConfig({ ...stageParallaxConfig, enabled: e.target.checked })
                  }
                  style={{ accentColor: '#10b981' }}
                />
                <span>Activo</span>
              </label>
            </div>

            <StudioSlider
              variant="panel"
              label="Desplazamiento Cámara"
              value={Math.round(stageParallaxConfig.scrollOffset)}
              min={-canvasWidth * 2}
              max={canvasWidth * 2}
              step={1}
              unit="px"
              defaultValue={0}
              accentColor="#10b981"
              onChange={(v) =>
                onChangeStageParallaxConfig({ ...stageParallaxConfig, enabled: true, scrollOffset: v })
              }
            />

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onChangeStageParallaxConfig({
                    ...stageParallaxConfig,
                    enabled: true,
                    autoScroll: !stageParallaxConfig.autoScroll,
                  })
                }
                className="flex-1 py-1 px-2 rounded border text-[10px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
                style={{
                  backgroundColor: stageParallaxConfig.autoScroll ? '#10b981' : 'var(--studio-bg-card)',
                  borderColor: stageParallaxConfig.autoScroll ? '#10b981' : 'var(--studio-border)',
                  color: stageParallaxConfig.autoScroll ? '#020617' : 'var(--studio-text)',
                }}
              >
                {stageParallaxConfig.autoScroll ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                <span>{stageParallaxConfig.autoScroll ? 'Detener Scroll' : 'Auto-Parallax'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onChangeStageParallaxConfig({ ...stageParallaxConfig, autoScroll: false, scrollOffset: 0 })
                }
                className="p-1.5 rounded border hover:bg-white/10 cursor-pointer"
                style={{ borderColor: 'var(--studio-border)' }}
                title="Centrar cámara (0 px)"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            </div>

            <div className="flex flex-col gap-1 pt-1 border-t" style={{ borderColor: 'var(--studio-border)' }}>
              <span className="text-[9px] font-mono opacity-70">Velocidad Parallax por Capa:</span>
              <div className="flex flex-col gap-1 max-h-40 overflow-y-auto pr-0.5">
                {layers.map((layer, idx) => {
                  const spd = layer.parallaxSpeed ?? 1.0;
                  return (
                    <div
                      key={layer.id}
                      className="p-1.5 rounded border flex flex-col gap-1"
                      style={{ borderColor: 'var(--studio-border)', backgroundColor: 'var(--studio-bg-card)' }}
                    >
                      <div className="flex items-center justify-between gap-1 text-[10px]">
                        <span className="truncate font-medium">{layer.name}</span>
                        <span className="font-mono tabular-nums text-emerald-400 font-bold">{spd.toFixed(2)}×</span>
                      </div>
                      <div className="flex items-center gap-1">
                        {PARALLAX_SPEED_PRESETS.map((p) => (
                          <button
                            key={p.label}
                            type="button"
                            onClick={() => onUpdateLayerParallaxSpeed(idx, p.speed)}
                            className="flex-1 py-0.5 rounded text-[8px] font-mono border transition-colors cursor-pointer"
                            style={{
                              backgroundColor: Math.abs(spd - p.speed) < 0.05 ? '#10b981' : 'transparent',
                              borderColor: Math.abs(spd - p.speed) < 0.05 ? '#10b981' : 'var(--studio-border)',
                              color: Math.abs(spd - p.speed) < 0.05 ? '#020617' : 'var(--studio-text-muted)',
                            }}
                            title={`${p.label} (${p.desc})`}
                          >
                            {p.desc}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Embedded Seamless Tileset Studio inside Stage Studio */}
          <div
            className="p-2.5 rounded-lg border flex flex-col gap-2"
            style={{ borderColor: 'var(--studio-border)', backgroundColor: 'var(--studio-bg-elevated)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setStageTilesExpanded((v) => !v)}
                className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300 cursor-pointer text-left"
              >
                <Grid className="w-3.5 h-3.5" />
                <span>Tilesets 3×3 y Autotile 16</span>
              </button>
              <button
                type="button"
                onClick={() => setStageTilesExpanded((v) => !v)}
                className="px-2 py-0.5 rounded border text-[9px] font-mono cursor-pointer hover:bg-white/5"
                style={{ borderColor: 'var(--studio-border)', backgroundColor: 'var(--studio-bg-card)' }}
              >
                {stageTilesExpanded ? 'Ocultar' : 'Mostrar'}
              </button>
            </div>

            {stageTilesExpanded && (
              <div className="flex flex-col gap-2 pt-1.5 border-t" style={{ borderColor: 'var(--studio-border)' }}>
                <div className="flex items-center justify-between text-[10px]">
                  <span className="opacity-75">Tamaño de bloque</span>
                  <select
                    value={tilesetConfig.tileSize}
                    onChange={(e) =>
                      onChangeTilesetConfig({ ...tilesetConfig, tileSize: Number(e.target.value) || 16 })
                    }
                    className="px-1.5 py-0.5 rounded border text-[10px] font-mono"
                    style={{ backgroundColor: 'var(--studio-bg-card)', borderColor: 'var(--studio-border)' }}
                  >
                    {[8, 16, 24, 32, 48, 64].map((sz) => (
                      <option key={sz} value={sz} style={{ backgroundColor: '#131722' }}>
                        {sz}×{sz} px
                      </option>
                    ))}
                  </select>
                </div>

                <canvas
                  ref={repeatCanvasRef}
                  width={180}
                  height={180}
                  className="w-full max-w-[180px] mx-auto aspect-square rounded border"
                  style={{ imageRendering: 'pixelated', borderColor: 'var(--studio-border-strong)' }}
                />

                {seamReport && (
                  <div className="p-2 rounded border text-[10px] font-mono flex flex-col gap-1" style={{ borderColor: 'var(--studio-border)', backgroundColor: 'var(--studio-bg-card)' }}>
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1 font-semibold">
                        {seamReport.overallScore >= 85 ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                        )}
                        <span>Encaje Seamless</span>
                      </span>
                      <span
                        className={`font-bold tabular-nums ${
                          seamReport.overallScore >= 85 ? 'text-emerald-400' : 'text-amber-400'
                        }`}
                      >
                        {seamReport.overallScore}%
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[9px] opacity-75 tabular-nums">
                      <span>Izq ↔ Der: {seamReport.horizontalScore}%</span>
                      <span>Sup ↔ Inf: {seamReport.verticalScore}%</span>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-1 text-[10px]">
                  {(
                    [
                      ['showBlockGrid', 'Vista bloques'],
                      ['showRepeat3x3', 'Repetir 3×3 lienzo'],
                      ['showSeamChecker', 'Marcar costuras'],
                      ['showAutotilePreview', 'Autotiling 16'],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={tilesetConfig[key]}
                        onChange={(e) =>
                          onChangeTilesetConfig({ ...tilesetConfig, [key]: e.target.checked })
                        }
                        style={{ accentColor: '#10b981' }}
                      />
                      <span className="truncate">{label}</span>
                    </label>
                  ))}
                </div>

                {tilesetConfig.showAutotilePreview && (
                  <div className="flex flex-col gap-1 pt-1 border-t" style={{ borderColor: 'var(--studio-border)' }}>
                    <span className="text-[9px] font-mono opacity-70">Autotiling (16 bitmasks N/E/S/O):</span>
                    <canvas
                      ref={autotileCanvasRef}
                      width={160}
                      height={160}
                      className="w-full max-w-[160px] mx-auto aspect-square rounded border"
                      style={{ imageRendering: 'pixelated', borderColor: 'var(--studio-border)' }}
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Stage Composition Guides */}
          <div className="p-2.5 rounded-lg border flex flex-col gap-1.5" style={{ borderColor: 'var(--studio-border)', backgroundColor: 'var(--studio-bg-elevated)' }}>
            <span className="text-[10px] font-bold uppercase tracking-wider opacity-80">Guías de Escenario</span>
            <div className="grid grid-cols-2 gap-1 text-[10px]">
              {(
                [
                  ['horizon', 'Línea horizonte'],
                  ['playableArea', 'Área jugable'],
                  ['sideBounds', 'Límites laterales'],
                  ['jumpHeight', 'Altura de salto'],
                  ['cameraZone', 'Zona de cámara'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={stageParallaxConfig.guides[key]}
                    onChange={(e) =>
                      onChangeStageParallaxConfig({
                        ...stageParallaxConfig,
                        guides: { ...stageParallaxConfig.guides, [key]: e.target.checked },
                      })
                    }
                    style={{ accentColor: '#10b981' }}
                  />
                  <span className="truncate">{label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Perspective & Stage Depth Guides */}
          {guidesConfig && onChangeGuidesConfig && (
            <div
              className="p-2.5 rounded-lg border flex flex-col gap-2"
              style={{
                borderColor: 'rgba(16, 185, 129, 0.35)',
                backgroundColor: 'var(--studio-bg-elevated)',
              }}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
                  Perspectiva y Profundidad Visual
                </span>
                <label className="flex items-center gap-1 text-[10px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(guidesConfig.stageDepth.enabled || guidesConfig.stageDepth.autoShowInStageMode)}
                    onChange={(e) =>
                      onChangeGuidesConfig({
                        ...guidesConfig,
                        showGuides: true,
                        stageDepth: {
                          ...guidesConfig.stageDepth,
                          enabled: e.target.checked,
                          autoShowInStageMode: e.target.checked,
                        },
                      })
                    }
                    style={{ accentColor: '#38bdf8' }}
                  />
                  <span>Auto Stage</span>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-1 text-[10px]">
                {(
                  [
                    ['showHorizon', 'Línea de horizonte'],
                    ['showGroundPlane', 'Plano del suelo'],
                    ['showVisualDepth', 'Profundidad visual'],
                    ['showFarBackground', 'Fondos lejanos'],
                    ['showMidBackground', 'Fondos medios'],
                    ['showForeground', 'Primer plano'],
                  ] as const
                ).map(([field, label]) => (
                  <label key={field} className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(guidesConfig.stageDepth[field])}
                      onChange={(e) =>
                        onChangeGuidesConfig({
                          ...guidesConfig,
                          showGuides: true,
                          stageDepth: {
                            ...guidesConfig.stageDepth,
                            enabled: true,
                            [field]: e.target.checked,
                          },
                        })
                      }
                      style={{ accentColor: '#38bdf8' }}
                    />
                    <span className="truncate">{label}</span>
                  </label>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-1.5 pt-1 border-t" style={{ borderColor: 'var(--studio-border)' }}>
                <StudioSlider
                  variant="panel"
                  label="Horizonte"
                  value={guidesConfig.stageDepth.horizonPct}
                  min={15}
                  max={85}
                  step={1}
                  unit="%"
                  defaultValue={54}
                  accentColor="#38bdf8"
                  onChange={(v) =>
                    onChangeGuidesConfig({
                      ...guidesConfig,
                      showGuides: true,
                      stageDepth: { ...guidesConfig.stageDepth, enabled: true, horizonPct: v },
                      perspective: {
                        ...guidesConfig.perspective,
                        horizonY: Math.round((v / 100) * canvasHeight),
                      },
                    })
                  }
                />
                <StudioSlider
                  variant="panel"
                  label="Plano Suelo"
                  value={guidesConfig.stageDepth.groundPlanePct}
                  min={50}
                  max={98}
                  step={1}
                  unit="%"
                  defaultValue={84}
                  accentColor="#10b981"
                  onChange={(v) =>
                    onChangeGuidesConfig({
                      ...guidesConfig,
                      showGuides: true,
                      stageDepth: { ...guidesConfig.stageDepth, enabled: true, groundPlanePct: v },
                    })
                  }
                />
              </div>

              <div className="grid grid-cols-2 gap-1 text-[10px] pt-1 border-t" style={{ borderColor: 'var(--studio-border)' }}>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(guidesConfig.perspective.enabled)}
                    onChange={(e) =>
                      onChangeGuidesConfig({
                        ...guidesConfig,
                        showGuides: true,
                        perspective: { ...guidesConfig.perspective, enabled: e.target.checked },
                      })
                    }
                    style={{ accentColor: '#38bdf8' }}
                  />
                  <span className="truncate">Guía Perspectiva</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(guidesConfig.perspective.floorGrid.enabled)}
                    onChange={(e) =>
                      onChangeGuidesConfig({
                        ...guidesConfig,
                        showGuides: true,
                        perspective: {
                          ...guidesConfig.perspective,
                          enabled: e.target.checked ? true : guidesConfig.perspective.enabled,
                          floorGrid: {
                            ...guidesConfig.perspective.floorGrid,
                            enabled: e.target.checked,
                          },
                        },
                      })
                    }
                    style={{ accentColor: '#10b981' }}
                  />
                  <span className="truncate">Piso Automático</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(guidesConfig.cameraGuides.enabled)}
                    onChange={(e) =>
                      onChangeGuidesConfig({
                        ...guidesConfig,
                        showGuides: true,
                        cameraGuides: { ...guidesConfig.cameraGuides, enabled: e.target.checked },
                      })
                    }
                    style={{ accentColor: '#f59e0b' }}
                  />
                  <span className="truncate">Guías Cámara</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(guidesConfig.snapToPerspective)}
                    onChange={(e) =>
                      onChangeGuidesConfig({
                        ...guidesConfig,
                        snapToPerspective: e.target.checked,
                      })
                    }
                    style={{ accentColor: '#a855f7' }}
                  />
                  <span className="truncate">Snap Perspectiva</span>
                </label>
              </div>

              {onOpenGuidesModal && (
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onOpenGuidesModal('perspective')}
                    className="py-1 px-2 rounded border text-[10px] font-semibold hover:bg-white/5 text-sky-300 cursor-pointer"
                    style={{ borderColor: 'rgba(56,189,248,0.4)', backgroundColor: 'var(--studio-bg-card)' }}
                  >
                    Puntos de Fuga...
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenGuidesModal('floor_stage')}
                    className="py-1 px-2 rounded border text-[10px] font-semibold hover:bg-white/5 text-emerald-300 cursor-pointer"
                    style={{ borderColor: 'rgba(16,185,129,0.4)', backgroundColor: 'var(--studio-bg-card)' }}
                  >
                    Piso y Escenario...
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Stage & Tileset Templates */}
          <div className="flex flex-col gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider opacity-80">
              Plantillas de Escenario y Tilesets
            </span>
            <div className="grid grid-cols-2 gap-1">
              {modeDef.templates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => onInsertTemplate(tpl.id)}
                  className="p-1.5 rounded border text-left hover:bg-white/5 transition-colors cursor-pointer"
                  style={{ borderColor: 'var(--studio-border)', backgroundColor: 'var(--studio-bg-elevated)' }}
                >
                  <div className="text-[10px] font-semibold truncate">{tpl.name}</div>
                  <div className="text-[9px] opacity-65 truncate">{tpl.subtitle}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ===================== 3. ANIMATION STUDIO CONTROLS ===================== */}
      {workMode === 'animation' && (
        <div className="flex flex-col gap-2.5 pt-2 border-t" style={{ borderColor: 'var(--studio-border)' }}>
          {workModeVisualPrefs.showModeQuickActions && (
            <div className="grid grid-cols-2 gap-1.5">
              {onTogglePlay && (
                <button
                  type="button"
                  onClick={onTogglePlay}
                  className="h-8 px-2.5 rounded border text-[10px] font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  style={{
                    borderColor: '#3b82f6',
                    backgroundColor: isPlaying ? '#3b82f6' : 'rgba(59, 130, 246, 0.14)',
                    color: isPlaying ? '#ffffff' : '#93c5fd',
                  }}
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{isPlaying ? 'Pausar Loop' : 'Reproducir'}</span>
                </button>
              )}
              {onOpenImportReference && (
                <button
                  type="button"
                  onClick={onOpenImportReference}
                  className="h-8 px-2.5 rounded border text-[10px] font-semibold flex items-center justify-center gap-1.5 hover:bg-white/5 cursor-pointer"
                  style={{
                    borderColor: 'var(--studio-border-strong)',
                    backgroundColor: 'var(--studio-bg-elevated)',
                  }}
                >
                  <Upload className="w-3.5 h-3.5 text-sky-400" />
                  <span>Importar GIF/Sheet</span>
                </button>
              )}
            </div>
          )}

          {onFocusPanel && (
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onFocusPanel('animation')}
                className="p-2 rounded border text-[10px] font-semibold flex items-center justify-center gap-1 hover:bg-white/5 cursor-pointer"
                style={{ borderColor: 'var(--studio-border)', backgroundColor: 'var(--studio-bg-elevated)' }}
              >
                <Film className="w-3.5 h-3.5 text-blue-400" />
                <span>Panel Animación</span>
              </button>
              <button
                type="button"
                onClick={() => onFocusPanel('ref_analysis')}
                className="p-2 rounded border text-[10px] font-semibold flex items-center justify-center gap-1 hover:bg-white/5 cursor-pointer"
                style={{ borderColor: 'var(--studio-border)', backgroundColor: 'var(--studio-bg-elevated)' }}
              >
                <Layers className="w-3.5 h-3.5 text-sky-400" />
                <span>Capas Referencia</span>
              </button>
            </div>
          )}

          {modeDef.templates.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider opacity-80">
                Plantillas de Escenas, Storyboard y Cutscenes
              </span>
              <div className="grid grid-cols-1 gap-1">
                {modeDef.templates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => onInsertTemplate(tpl.id)}
                    className="p-2 rounded border text-left hover:bg-white/5 transition-colors flex items-center justify-between cursor-pointer"
                    style={{ borderColor: 'var(--studio-border)', backgroundColor: 'var(--studio-bg-elevated)' }}
                  >
                    <div>
                      <div className="text-[10px] font-semibold">{tpl.name}</div>
                      <div className="text-[9px] opacity-65">{tpl.subtitle}</div>
                    </div>
                    <span className="text-[9px] font-mono opacity-75">{tpl.category}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================== 4. FX STUDIO CONTROLS ===================== */}
      {workMode === 'fx' && (
        <div className="flex flex-col gap-2.5 pt-2 border-t" style={{ borderColor: 'var(--studio-border)' }}>
          <button
            type="button"
            onClick={() => onOpenFxStudio('generator')}
            className="w-full py-2 px-3 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 shadow-md cursor-pointer"
            style={{ backgroundColor: '#a855f7', color: '#ffffff' }}
          >
            <Flame className="w-4 h-4" />
            <span>Abrir Generador FX</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenFxStudio('lab')}
            className="w-full py-2 px-3 rounded-lg border font-semibold text-xs flex items-center justify-center gap-1.5 hover:bg-white/5 cursor-pointer"
            style={{ borderColor: '#c084fc', color: '#e9d5ff', backgroundColor: 'rgba(168,85,247,0.14)' }}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Abrir FX Lab (Editor Visual Modular)</span>
          </button>

          {editableRecipe && (
            <button
              type="button"
              onClick={() => {
                const targetTab: FxStudioWorkspaceTab =
                  editableRecipe.source === 'pixelfx'
                    ? 'pixelfx'
                    : editableRecipe.source === 'aura'
                    ? 'aura'
                    : editableRecipe.source === 'fluids'
                    ? 'fluids'
                    : editableRecipe.source === 'particles'
                    ? 'particles'
                    : editableRecipe.source === 'rocks'
                    ? 'rocks'
                    : editableRecipe.source === 'smears'
                    ? 'smears'
                    : editableRecipe.source === 'manual' || editableRecipe.source === 'imported'
                    ? 'animation'
                    : 'builder';
                onOpenFxStudio(targetTab, editableRecipe);
              }}
              className="w-full py-1.5 px-2.5 rounded-lg border text-[10px] font-semibold flex items-center justify-center gap-1.5 hover:bg-white/5 cursor-pointer"
              style={{ borderColor: 'var(--studio-border-strong)', backgroundColor: 'var(--studio-bg-elevated)' }}
            >
              <Wand2 className="w-3.5 h-3.5 text-amber-400" />
              <span className="truncate">Re-editar: {editableRecipe.name}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onOpenFxStudio('library')}
            className="w-full py-1.5 px-2.5 rounded-lg border text-[10px] font-medium flex items-center justify-center gap-1.5 hover:bg-white/5 cursor-pointer"
            style={{ borderColor: 'var(--studio-border)', backgroundColor: 'var(--studio-bg-elevated)' }}
          >
            <Sparkles className="w-3.5 h-3.5 text-sky-400" />
            <span>Explorar Biblioteca FX (.pxfx.json)</span>
          </button>
        </div>
      )}

      {/* ===================== 5. PERSONALIZADO / MODULAR STUDIO ===================== */}
      {workMode === 'custom' && (
        <div className="flex flex-col gap-2.5 pt-2 border-t" style={{ borderColor: 'var(--studio-border)' }}>
          {panelConfigs.length > 0 && onTogglePanelVisible && (
            <div
              className="p-2.5 rounded-lg border flex flex-col gap-1.5"
              style={{ borderColor: 'var(--studio-border)', backgroundColor: 'var(--studio-bg-elevated)' }}
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                Módulos Activos (Combinación Libre)
              </span>
              <div className="grid grid-cols-2 gap-1">
                {CUSTOM_MODULE_LABELS.map((mod) => {
                  const cfg = panelConfigs.find((p) => p.id === mod.id);
                  const visible = cfg ? cfg.visible : false;
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      onClick={() => {
                        if (!visible) {
                          onTogglePanelVisible(mod.id);
                        }
                        onFocusPanel?.(mod.id);
                      }}
                      className="px-2 py-1 rounded border text-[10px] text-left flex items-center justify-between gap-1 hover:bg-white/5 cursor-pointer"
                      style={{
                        borderColor: visible ? 'var(--studio-accent)' : 'var(--studio-border)',
                        backgroundColor: visible ? 'var(--studio-accent-soft)' : 'var(--studio-bg-card)',
                      }}
                    >
                      <span className="truncate font-medium">{mod.label}</span>
                      <span className="text-[9px] font-mono opacity-80">{visible ? 'ON' : 'OFF'}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {onFocusPanel && (
            <button
              type="button"
              onClick={() => onFocusPanel('hud_studio')}
              className="w-full h-8 px-2.5 rounded border text-[10px] font-bold flex items-center justify-center gap-1.5 hover:bg-amber-500/20 transition-colors cursor-pointer"
              style={{
                borderColor: 'rgba(245,158,11,0.55)',
                backgroundColor: 'rgba(245,158,11,0.12)',
                color: '#fde68a',
              }}
            >
              <LayoutTemplate className="w-3.5 h-3.5" />
              <span>Abrir Sistema de Estilos y HUD</span>
            </button>
          )}

          {modeDef.templates.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider opacity-80">
                Plantillas Modulares &amp; HUD/UI ({modeDef.templates.length})
              </span>
              <div className="grid grid-cols-2 gap-1">
                {modeDef.templates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => onInsertTemplate(tpl.id)}
                    className="p-1.5 rounded border text-left hover:bg-white/5 transition-colors cursor-pointer"
                    style={{ borderColor: 'var(--studio-border)', backgroundColor: 'var(--studio-bg-elevated)' }}
                  >
                    <div className="text-[10px] font-semibold truncate">{tpl.name}</div>
                    <div className="text-[9px] opacity-65 truncate">{tpl.subtitle}</div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Optional Fighting Game Profile Quick Configurator */}
      {(workMode === 'fighter' || workMode === 'stage' || workMode === 'fx' || workMode === 'custom') &&
        onApplyFightingProfile && (
          <div
            className="p-2.5 rounded-lg border flex flex-col gap-1.5"
            style={{ borderColor: 'var(--studio-border)', backgroundColor: 'var(--studio-bg-elevated)' }}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] font-bold uppercase tracking-wider opacity-80">
                Perfil Juego de Pelea
              </span>
              <span className="text-[9px] font-mono tabular-nums opacity-70">
                {FIGHTING_GAME_PROFILES[activeFightingProfile]?.fighterLayout.recommendedFps || 12} FPS
              </span>
            </div>
            <div className="flex items-center gap-1">
              <select
                value={activeFightingProfile}
                onChange={(e) => onApplyFightingProfile(e.target.value as FightingGameProfileId)}
                className="flex-1 h-7 px-2 rounded border text-[10px] font-medium outline-none min-w-0"
                style={{
                  backgroundColor: 'var(--studio-bg-card)',
                  borderColor: 'var(--studio-border-strong)',
                  color: 'var(--studio-text)',
                }}
              >
                {FIGHTING_GAME_PROFILE_ORDER.map((pid) => (
                  <option key={pid} value={pid} style={{ backgroundColor: '#131722' }}>
                    {FIGHTING_GAME_PROFILES[pid].shortName}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => onApplyFightingProfile(activeFightingProfile)}
                className="h-7 px-2 rounded border text-[10px] font-semibold whitespace-nowrap shrink-0 hover:bg-white/5 cursor-pointer"
                style={{
                  borderColor: FIGHTING_GAME_PROFILES[activeFightingProfile]?.accentColor || 'var(--studio-accent)',
                  backgroundColor: 'var(--studio-bg-card)',
                }}
                title="Aplicar paleta, FPS y guías del perfil seleccionado sin borrar el dibujo"
              >
                <Plus className="w-3 h-3 inline mr-0.5" />
                Aplicar
              </button>
            </div>
            {onToggleProfileGuides && (
              <label
                className="flex items-center gap-2 pt-1.5 mt-0.5 border-t text-[11px] cursor-pointer select-none"
                style={{ borderColor: 'var(--studio-border)' }}
              >
                <input
                  type="checkbox"
                  checked={Boolean(showProfileGuides)}
                  onChange={(e) => onToggleProfileGuides(e.target.checked)}
                  className="accent-amber-400 shrink-0"
                />
                <span>Mostrar Guías del Perfil</span>
              </label>
            )}
          </div>
        )}

      {/* Mode-Specialized Export Button */}
      <div className="pt-2 border-t" style={{ borderColor: 'var(--studio-border)' }}>
        <button
          type="button"
          onClick={onOpenExportModal}
          className="w-full py-1.5 px-2.5 rounded-lg border text-[10px] font-semibold flex items-center justify-center gap-1.5 hover:bg-white/5 cursor-pointer"
          style={{ borderColor: 'var(--studio-border-strong)', backgroundColor: 'var(--studio-bg-elevated)' }}
        >
          <Download className="w-3.5 h-3.5 text-emerald-400" />
          <span>Exportación Especializada ({modeDef.shortLabel})</span>
        </button>
      </div>
    </div>
  );
};
