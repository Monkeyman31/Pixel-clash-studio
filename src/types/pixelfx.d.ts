declare module 'pixelfx' {
  export interface PixelFxFrame {
    w: number;
    h: number;
    ox: number;
    oy: number;
    color: Uint32Array;
    light: Uint32Array;
  }

  export interface PixelFxMeta {
    name: string;
    desc?: string;
    tags?: string[];
    size: [number, number];
    origin: [number, number];
    duration: number;
    loop?: boolean;
    fps?: number;
    bg?: string;
    actor?: number | boolean;
    options?: Record<string, any> & {
      palette?: (string | number)[];
      seed?: number;
    };
  }

  export interface PixelFxModule {
    meta: PixelFxMeta;
    create?: (options: Record<string, any>) => {
      update?: (dt: number, options?: Record<string, any>) => void;
      drawBack?: (painter: any, t: number, options?: Record<string, any>) => void;
      draw: (painter: any, t: number, options?: Record<string, any>) => void;
    };
    drawBack?: (painter: any, t: number, options?: Record<string, any>) => void;
    draw?: (painter: any, t: number, options?: Record<string, any>) => void;
  }

  export interface PixelFxInstance {
    meta: PixelFxMeta;
    options: Record<string, any>;
    readonly t: number;
    update: (dt: number) => void;
    draw: (frame: PixelFxFrame, layer?: 'back' | 'front') => void;
    stop: () => void;
    done: () => boolean;
  }

  export function createFrame(w: number, h: number, ox?: number, oy?: number): PixelFxFrame;
  export function clearFrame(frame: PixelFxFrame): PixelFxFrame;
  export function createFx(mod: PixelFxModule, options?: Record<string, any>): PixelFxInstance;
  export function composite(
    frame: PixelFxFrame,
    out: Uint8ClampedArray | Uint8Array,
    bg?: number | Uint32Array | null,
    lightK?: number
  ): Uint8ClampedArray | Uint8Array;
  export function resolveOptions(meta: PixelFxMeta, o?: Record<string, any>): Record<string, any>;
  export function fit(palette: (string | number)[], n: number): number[];
  export function toHex(colorInt: number): string;
  export function stockActor(id?: number): any;
}

declare module 'pixelfx/fx/index' {
  import type { PixelFxModule } from 'pixelfx';

  export const effects: Record<string, PixelFxModule>;
}

declare module 'pixelfx/fx/categories' {
  export interface PixelFxCategoryEntry {
    id: string;
    name: string;
    blurb: string;
  }

  export const categories: PixelFxCategoryEntry[];
}
