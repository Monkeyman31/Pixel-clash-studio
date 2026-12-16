import { GIFEncoder, quantize, applyPalette } from 'gifenc';
import { Frame, LayerGroup } from '../types';
import { compositeFrame } from './pixelMath';
import { getCachedPixelGridCanvas } from './renderCache';

export interface GifExportOptions {
  scale: number;
  fps: number;
  pingpong: boolean;
  transparent: boolean;
  loop: number; // 0 for infinite
  layerGroups?: LayerGroup[];
  excludeReferences?: boolean;
}

export function generateAnimatedGif(
  frames: Frame[],
  width: number,
  height: number,
  options: GifExportOptions
): Uint8Array {
  const { scale = 2, fps = 12, pingpong = false, transparent = true, loop = 0 } = options;
  if (!frames || frames.length === 0) {
    throw new Error('No hay fotogramas para exportar en el GIF.');
  }
  const safeScale = Math.max(1, Math.round(Number.isFinite(scale) ? scale : 2));
  const safeFps = Math.max(1, Number.isFinite(fps) ? fps : 12);
  const safeWidth = Math.max(1, Math.round(Number.isFinite(width) ? width : 1));
  const safeHeight = Math.max(1, Math.round(Number.isFinite(height) ? height : 1));
  const targetW = safeWidth * safeScale;
  const targetH = safeHeight * safeScale;

  const gif = GIFEncoder();

  // Create sequence of frames (ping-pong or forward)
  let sequence: Frame[] = [...frames];
  if (pingpong && frames.length > 2) {
    const reversed = [...frames.slice(1, -1)].reverse();
    sequence = [...frames, ...reversed];
  }

  // Temporary canvas to render each frame scaled
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  if (!ctx) {
    throw new Error('No se pudo inicializar el contexto 2D para GIF');
  }
  ctx.imageSmoothingEnabled = false;

  const baseDelayMs = Math.max(20, Math.round(1000 / safeFps));

  sequence.forEach((frame, fIdx) => {
    ctx.clearRect(0, 0, targetW, targetH);

    // If not transparent, fill with dark background
    if (!transparent) {
      ctx.fillStyle = '#11141c';
      ctx.fillRect(0, 0, targetW, targetH);
    }

    const composited = compositeFrame(
      frame,
      safeWidth,
      safeHeight,
      fIdx,
      true,
      options.layerGroups,
      options.excludeReferences ?? true
    );
    const srcCanvas = getCachedPixelGridCanvas(composited, safeWidth, safeHeight);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(srcCanvas, 0, 0, safeWidth, safeHeight, 0, 0, targetW, targetH);

    const { data } = ctx.getImageData(0, 0, targetW, targetH);

    // Convert RGBA to indexed palette using gifenc
    const rawPalette = quantize(data, 256, {
      format: 'rgba4444',
      oneBitAlpha: transparent
    });
    const palette = rawPalette && rawPalette.length > 0 ? rawPalette : [[0, 0, 0, transparent ? 0 : 255]];

    const index = applyPalette(data, palette, 'rgba4444');
    const transparentIndex = transparent ? palette.findIndex((p: number[]) => p[3] === 0) : -1;

    // Calculate delay based on frame duration ticks (e.g. 4 ticks = (4/60)*1000 ms)
    const frameDelayMs = frame.durationTicks
      ? Math.max(20, Math.round((frame.durationTicks / 60) * 1000))
      : baseDelayMs;

    gif.writeFrame(index, targetW, targetH, {
      palette,
      delay: frameDelayMs,
      repeat: loop,
      transparent: transparent && transparentIndex !== -1,
      transparentIndex
    });
  });

  gif.finish();
  return gif.bytes();
}

export function downloadGif(bytes: Uint8Array, filename: string) {
  const blob = new Blob([bytes as any], { type: 'image/gif' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.gif') ? filename : `${filename}.gif`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
