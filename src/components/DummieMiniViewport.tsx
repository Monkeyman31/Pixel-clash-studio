import React, { useMemo } from 'react';
import { DummiePose } from '../types';
import { projectDummie25D } from '../utils/dummie25dEngine';
import { DummieSvgRenderer } from './DummieSvgRenderer';

interface DummieMiniViewportProps {
  pose: DummiePose;
  width?: number;
  height?: number;
  className?: string;
  label?: string;
  highlightSelectedBoneId?: string | null;
}

export const DummieMiniViewport: React.FC<DummieMiniViewportProps> = ({
  pose,
  width = 112,
  height = 112,
  className = '',
  label,
  highlightSelectedBoneId = null,
}) => {
  const projection = useMemo(() => projectDummie25D(pose), [pose]);

  const { unitScalePx, toScreen } = useMemo(() => {
    const padX = Math.max(8, width * 0.1);
    const padY = Math.max(8, height * 0.1);
    const availW = Math.max(20, width - padX * 2);
    const availH = Math.max(20, height - padY * 2);
    const fitScale = Math.min(
      availW / Math.max(0.25, projection.bounds.width),
      availH / Math.max(0.25, projection.bounds.height)
    );
    const cx = width * 0.5;
    const cy = height * 0.5;
    const bx = projection.bounds.centerX;
    const by = projection.bounds.centerY;
    return {
      unitScalePx: fitScale,
      toScreen: (x: number, y: number) => ({
        x: cx + (x - bx) * fitScale,
        y: cy + (y - by) * fitScale,
      }),
    };
  }, [width, height, projection.bounds]);

  return (
    <div
      className={`relative rounded border overflow-hidden flex items-center justify-center ${className}`}
      style={{
        width,
        height,
        backgroundColor: '#090d16',
        borderColor: 'var(--studio-border)',
      }}
    >
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="block">
        <DummieSvgRenderer
          pose={pose}
          projection={projection}
          toScreen={toScreen}
          unitScalePx={unitScalePx}
          selectedBoneId={highlightSelectedBoneId}
          interactive={false}
        />
      </svg>
      {label && (
        <span className="absolute bottom-0.5 left-1 right-1 text-center text-[8px] font-mono text-slate-200/90 bg-slate-950/75 rounded px-1 truncate pointer-events-none">
          {label}
        </span>
      )}
    </div>
  );
};
