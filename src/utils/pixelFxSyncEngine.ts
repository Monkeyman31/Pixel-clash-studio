import { PixelFxSyncMode, PixelFxSyncStatus } from '../types';
import { PIXELFX_CATALOG, PixelFxCatalogEntry } from './pixelFxEngine';

const SYNC_MODE_KEY = 'pixelclash_pixelfx_sync_mode_v1';
const SYNC_STATUS_KEY = 'pixelclash_pixelfx_sync_status_v1';
const CACHED_EXTRAS_KEY = 'pixelclash_pixelfx_cached_extras_v1';

export const LOCAL_PIXELFX_VERSION = '1.0.0';

export function loadPixelFxSyncMode(): PixelFxSyncMode {
  try {
    const raw = localStorage.getItem(SYNC_MODE_KEY);
    if (raw === 'auto' || raw === 'manual' || raw === 'offline') return raw;
  } catch {
    // ignore storage limits
  }
  return 'auto';
}

export function savePixelFxSyncMode(mode: PixelFxSyncMode): void {
  try {
    localStorage.setItem(SYNC_MODE_KEY, mode);
  } catch {
    // ignore
  }
}

export function loadCachedPixelFxExtras(): PixelFxCatalogEntry[] {
  try {
    const raw = localStorage.getItem(CACHED_EXTRAS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((e) => e && typeof e.id === 'string' && typeof e.name === 'string');
  } catch {
    return [];
  }
}

export function saveCachedPixelFxExtras(entries: PixelFxCatalogEntry[]): void {
  try {
    localStorage.setItem(CACHED_EXTRAS_KEY, JSON.stringify(entries.slice(0, 120)));
  } catch {
    // ignore
  }
}

export function getMergedPixelFxCatalog(): PixelFxCatalogEntry[] {
  const extras = loadCachedPixelFxExtras();
  if (extras.length === 0) return PIXELFX_CATALOG;
  const known = new Set(PIXELFX_CATALOG.map((e) => e.id));
  const uniqueExtras = extras.filter((e) => !known.has(e.id));
  return [...PIXELFX_CATALOG, ...uniqueExtras];
}

export function loadCachedPixelFxSyncStatus(): PixelFxSyncStatus {
  const mode = loadPixelFxSyncMode();
  try {
    const raw = localStorage.getItem(SYNC_STATUS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PixelFxSyncStatus;
      return {
        ...parsed,
        mode,
        localVersion: LOCAL_PIXELFX_VERSION,
      };
    }
  } catch {
    // ignore
  }
  return {
    mode,
    lastCheckedAt: null,
    latestRemoteVersion: null,
    localVersion: LOCAL_PIXELFX_VERSION,
    remoteCatalogCount: PIXELFX_CATALOG.length,
    newEffectsCount: 0,
    state: mode === 'offline' ? 'offline' : 'idle',
    message:
      mode === 'offline'
        ? `Trabajando sin conexión · ${PIXELFX_CATALOG.length} efectos locales disponibles.`
        : `${PIXELFX_CATALOG.length} efectos PixelFX locales listos.`,
  };
}

function persistSyncStatus(status: PixelFxSyncStatus): PixelFxSyncStatus {
  try {
    localStorage.setItem(SYNC_STATUS_KEY, JSON.stringify(status));
  } catch {
    // ignore
  }
  return status;
}

async function fetchJsonWithTimeout(url: string, timeoutMs: number = 3800): Promise<any | null> {
  if (typeof fetch !== 'function') return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Checks for updated PixelFX library version / newly published remote effects.
 * Strictly non-blocking & resilient when offline, CORS-restricted, or disabled.
 */
export async function syncPixelFxLibrary(options?: {
  force?: boolean;
  modeOverride?: PixelFxSyncMode;
}): Promise<PixelFxSyncStatus> {
  const mode = options?.modeOverride ?? loadPixelFxSyncMode();
  const prevStatus = loadCachedPixelFxSyncStatus();

  if (mode === 'offline') {
    return persistSyncStatus({
      ...prevStatus,
      mode: 'offline',
      localVersion: LOCAL_PIXELFX_VERSION,
      state: 'offline',
      message: `Modo sin conexión activo · ${getMergedPixelFxCatalog().length} efectos PixelFX locales listos.`,
    });
  }

  if (mode === 'manual' && !options?.force) {
    return persistSyncStatus({
      ...prevStatus,
      mode: 'manual',
      localVersion: LOCAL_PIXELFX_VERSION,
      state: 'idle',
      message: `Actualización manual configurada · ${getMergedPixelFxCatalog().length} efectos locales.`,
    });
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return persistSyncStatus({
      ...prevStatus,
      mode,
      localVersion: LOCAL_PIXELFX_VERSION,
      state: 'offline',
      message: `Sin red detectada · Trabajando con ${getMergedPixelFxCatalog().length} efectos locales en caché.`,
    });
  }

  const nowIso = new Date().toISOString();
  try {
    // Probe upstream GitHub package descriptor & optional index cleanly
    const [pkgJson, remoteIndex] = await Promise.all([
      fetchJsonWithTimeout('https://raw.githubusercontent.com/patch-gg/pixelfx/main/package.json'),
      fetchJsonWithTimeout('https://pixelfx.io/fx/index.json'),
    ]);

    const remoteVersion =
      typeof pkgJson?.version === 'string' && pkgJson.version.trim()
        ? pkgJson.version.trim()
        : null;

    let discoveredExtras = 0;
    if (remoteIndex && Array.isArray(remoteIndex.effects)) {
      const knownIds = new Set(PIXELFX_CATALOG.map((e) => e.id));
      const cached = loadCachedPixelFxExtras();
      const cachedIds = new Set(cached.map((e) => e.id));
      const newlyFound: PixelFxCatalogEntry[] = [];

      for (const item of remoteIndex.effects) {
        if (!item || typeof item.id !== 'string' || knownIds.has(item.id) || cachedIds.has(item.id)) {
          continue;
        }
        newlyFound.push({
          id: item.id,
          name: String(item.name || item.id),
          desc: String(item.description || item.desc || 'Efecto sincronizado desde PixelFX'),
          upstreamCategory: String(item.category || 'custom'),
          unifiedCategory: 'personalizados',
          tags: Array.isArray(item.tags) ? item.tags.map(String) : ['pixelfx', 'synced'],
          width: Math.max(16, Math.min(256, Number(item.width) || 48)),
          height: Math.max(16, Math.min(256, Number(item.height) || 48)),
          origin: Array.isArray(item.origin) && item.origin.length >= 2 ? [Number(item.origin[0]) || 0.5, Number(item.origin[1]) || 0.5] : [0.5, 0.5],
          duration: Number(item.duration) || 0.8,
          fps: Number(item.fps) || 12,
          frameCount: Math.max(4, Math.min(32, Number(item.frameCount) || 10)),
          loop: Boolean(item.loop),
          defaultPalette: Array.isArray(item.palette) && item.palette.length > 0 ? item.palette.map(String) : ['#ffffff', '#38bdf8', '#1d4ed8', '#0f172a'],
          defaultSeed: Number(item.seed) || 1337,
          hasBackLayer: Boolean(item.hasBackLayer),
          hasActorMask: Boolean(item.hasActorMask),
        });
      }
      if (newlyFound.length > 0) {
        discoveredExtras = newlyFound.length;
        saveCachedPixelFxExtras([...cached, ...newlyFound]);
      }
    }

    const totalCatalog = getMergedPixelFxCatalog().length;
    if (!remoteVersion && !remoteIndex) {
      return persistSyncStatus({
        mode,
        lastCheckedAt: nowIso,
        latestRemoteVersion: prevStatus.latestRemoteVersion,
        localVersion: LOCAL_PIXELFX_VERSION,
        remoteCatalogCount: totalCatalog,
        newEffectsCount: 0,
        state: 'up_to_date',
        message: `Motor local activo (${totalCatalog} efectos · v${LOCAL_PIXELFX_VERSION}).`,
      });
    }

    const isNewVersion =
      Boolean(remoteVersion && remoteVersion !== LOCAL_PIXELFX_VERSION) || discoveredExtras > 0;

    return persistSyncStatus({
      mode,
      lastCheckedAt: nowIso,
      latestRemoteVersion: remoteVersion || LOCAL_PIXELFX_VERSION,
      localVersion: LOCAL_PIXELFX_VERSION,
      remoteCatalogCount: totalCatalog,
      newEffectsCount: discoveredExtras,
      state: isNewVersion ? 'updated' : 'up_to_date',
      message: isNewVersion
        ? `Actualización disponible${remoteVersion ? ` (v${remoteVersion})` : ''}${discoveredExtras > 0 ? ` · +${discoveredExtras} nuevos efectos sincronizados` : ''}.`
        : `PixelFX al día (v${remoteVersion || LOCAL_PIXELFX_VERSION} · ${totalCatalog} efectos).`,
    });
  } catch {
    return persistSyncStatus({
      ...prevStatus,
      mode,
      lastCheckedAt: nowIso,
      localVersion: LOCAL_PIXELFX_VERSION,
      state: 'offline',
      message: `Sin acceso remoto ahora mismo · ${getMergedPixelFxCatalog().length} efectos locales operativos.`,
    });
  }
}
