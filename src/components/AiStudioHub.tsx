import React from 'react';
import { FlaskConical, FolderHeart, Sparkles, Sliders } from 'lucide-react';
import { EditableFxRecipe, FxStudioWorkspaceTab } from '../types';

export interface AiStudioHubProps {
  onOpenFxStudio?: (
    initialTab?: 'generator' | 'lab' | 'library' | FxStudioWorkspaceTab,
    recipeToEdit?: EditableFxRecipe | null
  ) => void;
  lastGeneratedFxRecipe?: EditableFxRecipe | null;
  activeLayerFxRecipe?: EditableFxRecipe | null;
}

export const AiStudioHub: React.FC<AiStudioHubProps> = ({
  onOpenFxStudio,
  lastGeneratedFxRecipe = null,
  activeLayerFxRecipe = null,
}) => {
  const editableRecipe = activeLayerFxRecipe || lastGeneratedFxRecipe || null;

  return (
    <div className="p-2.5 flex flex-col gap-2.5 text-xs">
      <div
        className="p-3 rounded-lg border flex flex-col gap-2.5"
        style={{
          backgroundColor: 'var(--studio-bg-card)',
          borderColor: 'var(--studio-border)',
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <span
            className="text-[11px] font-bold flex items-center gap-1.5"
            style={{ color: 'var(--studio-accent)' }}
          >
            <FlaskConical className="w-3.5 h-3.5" />
            <span>FX Lab</span>
          </span>
          <span
            className="text-[9px] font-mono px-1.5 py-0.5 rounded border"
            style={{
              backgroundColor: 'var(--studio-bg-elevated)',
              borderColor: 'var(--studio-border)',
              color: 'var(--studio-text-muted)',
            }}
          >
            Suite VFX
          </span>
        </div>

        <p
          className="text-[10.5px] leading-relaxed"
          style={{ color: 'var(--studio-text-muted)' }}
        >
          Acceso directo al editor modular y generador de efectos visuales. El resto del área queda limpio para la nueva arquitectura.
        </p>

        {onOpenFxStudio && (
          <div className="flex flex-col gap-1.5">
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onOpenFxStudio('lab')}
                className="py-1.5 px-2 rounded text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-95 transition-opacity"
                style={{
                  backgroundColor: 'var(--studio-accent)',
                  color: 'var(--studio-accent-text)',
                }}
              >
                <FlaskConical className="w-3.5 h-3.5" />
                <span>Abrir FX Lab</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenFxStudio('generator')}
                className="py-1.5 px-2 rounded border text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-90 transition-opacity"
                style={{
                  backgroundColor: 'var(--studio-bg-elevated)',
                  borderColor: 'var(--studio-border-strong)',
                  color: 'var(--studio-text)',
                }}
              >
                <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--studio-accent)' }} />
                <span>Generador FX</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => onOpenFxStudio('library')}
              className="w-full py-1.5 px-2 rounded border text-[10.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-90 transition-opacity"
              style={{
                backgroundColor: 'var(--studio-bg-elevated)',
                borderColor: 'var(--studio-border)',
                color: 'var(--studio-text)',
              }}
            >
              <FolderHeart className="w-3.5 h-3.5" style={{ color: 'var(--studio-accent)' }} />
              <span>Biblioteca de Efectos FX</span>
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
                className="w-full py-1.5 px-2 rounded border text-[10px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-90 transition-opacity"
                style={{
                  backgroundColor: 'var(--studio-bg-panel)',
                  borderColor: 'var(--studio-border-strong)',
                  color: 'var(--studio-accent)',
                }}
              >
                <Sliders className="w-3 h-3" />
                <span className="truncate">Editar efecto actual: {editableRecipe.name}</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
