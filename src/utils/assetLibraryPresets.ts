import { AssetBundle, AssetCategory, AssetLibraryItem } from '../types';

const USER_LIBRARY_STORAGE_KEY = 'pixelclash_asset_library_v1';
const USER_FOLDERS_STORAGE_KEY = 'pixelclash_asset_folders_v1';
export const ASSET_BUNDLES_STORAGE_KEY = 'pixelclash_asset_bundles_v1';

export interface AssetCategoryMeta {
  id: AssetCategory;
  label: string;
  short: string;
  color: string;
  isAudio?: boolean;
}

export const ASSET_CATEGORIES: AssetCategoryMeta[] = [
  { id: 'personajes', label: 'Personajes', short: 'Pers.', color: '#38bdf8' },
  { id: 'npcs', label: 'NPCs', short: 'NPCs', color: '#60a5fa' },
  { id: 'escenarios', label: 'Escenarios', short: 'Escen.', color: '#14b8a6' },
  { id: 'props', label: 'Props', short: 'Props', color: '#a3e635' },
  { id: 'tilesets', label: 'Tilesets', short: 'Tiles', color: '#22c55e' },
  { id: 'fx', label: 'FX', short: 'FX', color: '#f97316' },
  { id: 'particulas', label: 'Partículas', short: 'Partíc.', color: '#facc15' },
  { id: 'hud', label: 'HUD', short: 'HUD', color: '#eab308' },
  { id: 'retratos', label: 'Retratos', short: 'Retrat.', color: '#ec4899' },
  { id: 'armas', label: 'Armas', short: 'Armas', color: '#ef4444' },
  { id: 'audio', label: 'Audio', short: 'Audio', color: '#a855f7', isAudio: true },
  { id: 'musica', label: 'Música', short: 'Música', color: '#8b5cf6', isAudio: true },
  { id: 'voces', label: 'Voces', short: 'Voces', color: '#d946ef', isAudio: true },
  { id: 'animaciones', label: 'Animaciones', short: 'Anim.', color: '#06b6d4' },
  { id: 'personalizados', label: 'Personalizados', short: 'Pers.+', color: '#94a3b8' },
];

const LEGACY_CATEGORY_MAP: Record<string, AssetCategory> = {
  jefes: 'personajes',
  ui: 'hud',
  character: 'personajes',
  stage: 'escenarios',
  vfx: 'fx',
  particles: 'particulas',
  projectiles: 'armas',
  sounds: 'audio',
  references: 'personalizados',
};

export function normalizeAssetCategory(category: AssetCategory | string): AssetCategory {
  if (category in LEGACY_CATEGORY_MAP) {
    return LEGACY_CATEGORY_MAP[category];
  }
  const found = ASSET_CATEGORIES.find((c) => c.id === category);
  return found ? found.id : 'personalizados';
}

export function isAudioCategory(category: AssetCategory | string): boolean {
  const norm = normalizeAssetCategory(category);
  return norm === 'audio' || norm === 'musica' || norm === 'voces';
}

export function getAssetCategoryMeta(category: AssetCategory | string): AssetCategoryMeta {
  const norm = normalizeAssetCategory(category);
  return (
    ASSET_CATEGORIES.find((c) => c.id === norm) ||
    ASSET_CATEGORIES[ASSET_CATEGORIES.length - 1]
  );
}

export function parseAssetDateMs(rawDate?: string): number {
  if (!rawDate) return 0;
  const iso = Date.parse(rawDate);
  if (!Number.isNaN(iso)) return iso;
  // Support DD/MM/YYYY from es-ES locale
  const match = rawDate.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (match) {
    const [, d, m, y] = match;
    return Date.UTC(Number(y), Number(m) - 1, Number(d));
  }
  return 0;
}

export function formatAssetDateDisplay(rawDate?: string): string {
  const ms = parseAssetDateMs(rawDate);
  if (!ms) return rawDate || 'Sin fecha';
  const d = new Date(ms);
  return d.toLocaleDateString('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export const BUILTIN_ASSET_PRESETS: AssetLibraryItem[] = [];

export const BUILTIN_ASSET_BUNDLES: AssetBundle[] = [];

export function loadUserAssetLibrary(): AssetLibraryItem[] {
  try {
    const raw = localStorage.getItem(USER_LIBRARY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item: AssetLibraryItem) => ({
      ...item,
      category: normalizeAssetCategory(item.category),
    }));
  } catch {
    return [];
  }
}

export function saveUserAssetLibrary(items: AssetLibraryItem[]): void {
  try {
    localStorage.setItem(USER_LIBRARY_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore quota limits
  }
}

export function loadAssetFolders(): string[] {
  const defaults = [
    'General',
    'Personajes',
    'Escenarios',
    'Props',
    'Tilesets',
    'FX',
    'HUD',
    'Audio',
  ];
  try {
    const raw = localStorage.getItem(USER_FOLDERS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : defaults;
  } catch {
    return defaults;
  }
}

export function saveAssetFolders(folders: string[]): void {
  try {
    localStorage.setItem(USER_FOLDERS_STORAGE_KEY, JSON.stringify(folders));
  } catch {
    // ignore
  }
}

export function loadAssetBundles(): AssetBundle[] {
  try {
    const raw = localStorage.getItem(ASSET_BUNDLES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed;
  } catch {
    return [];
  }
}

export function saveAssetBundles(bundles: AssetBundle[]): void {
  try {
    localStorage.setItem(ASSET_BUNDLES_STORAGE_KEY, JSON.stringify(bundles));
  } catch {
    // ignore quota limits
  }
}
