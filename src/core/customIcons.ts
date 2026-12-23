import {
  APP_EDITION,
  createEditionStorageConfig,
  CUSTOM_ICONS_STORAGE_KEY,
} from './edition';
import { idbGet, idbSet } from './idbStorage';
import { RPG_TOKENS } from './proceduralArt';
import { isSafeImageDataUrl, normalizeSvgDataUrlIfNeeded } from './svgUtils';

export const MAX_CUSTOM_ICONS = 16;
const CUSTOM_ICONS_IDB_KEY = 'custom-icons';

export interface CustomIconEntry {
  key: string;
  label: string;
  dataUrl: string;
}

interface CustomIconEnvelope {
  updatedAt: string;
  icons: CustomIconEntry[];
}

const BUILTIN_SET = new Set<string>(RPG_TOKENS);
const LEGACY_V01_STORAGE = createEditionStorageConfig(APP_EDITION, '0.1');
const LEGACY_V02_STORAGE = createEditionStorageConfig(APP_EDITION, '0.2');
let customIconsIdbQueue: Promise<void> = Promise.resolve();

function enqueueCustomIconsIdbOp<T>(op: () => Promise<T>): Promise<T> {
  const next = customIconsIdbQueue.then(op);
  customIconsIdbQueue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

/**
 * Normalizes a user-supplied token key into uppercase `{KEY}` format (2-12 chars).
 */
export function sanitizeCustomIconKey(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_]/g, '')
    .slice(0, 12);
}

/**
 * Converts a CustomIconEntry array into a lookup map keyed by token name.
 */
export function toCustomIconMap(entries: readonly CustomIconEntry[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const item of entries) {
    if (item && item.key && item.dataUrl) {
      out[item.key] = item.dataUrl;
    }
  }
  return out;
}

function sanitizeCustomIconList(parsed: unknown): CustomIconEntry[] {
  if (!Array.isArray(parsed)) return [];
  const out: CustomIconEntry[] = [];
  const seen = new Set<string>();
  for (const item of parsed) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const key = typeof obj.key === 'string' ? sanitizeCustomIconKey(obj.key) : '';
    if (key.length < 2 || BUILTIN_SET.has(key) || seen.has(key)) continue;
    if (!isSafeImageDataUrl(obj.dataUrl)) continue;
    seen.add(key);
    out.push({
      key,
      label: typeof obj.label === 'string' && obj.label.trim() ? obj.label.trim().slice(0, 32) : key,
      dataUrl: normalizeSvgDataUrlIfNeeded(obj.dataUrl, 128),
    });
    if (out.length >= MAX_CUSTOM_ICONS) break;
  }
  return out;
}

function parseCustomIconEnvelope(parsed: unknown): CustomIconEnvelope | null {
  if (Array.isArray(parsed)) {
    return {
      updatedAt: '',
      icons: sanitizeCustomIconList(parsed),
    };
  }
  if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.icons)) {
      return {
        updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : '',
        icons: sanitizeCustomIconList(obj.icons),
      };
    }
  }
  return null;
}

function readEnvelopeFromKey(key: string): CustomIconEnvelope | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return parseCustomIconEnvelope(JSON.parse(raw));
  } catch {
    return null;
  }
}

function readLocalCustomIconsEnvelope(): CustomIconEnvelope | null {
  const current = readEnvelopeFromKey(CUSTOM_ICONS_STORAGE_KEY);
  if (current) return current;
  if (LEGACY_V02_STORAGE.customIconsStorageKey !== CUSTOM_ICONS_STORAGE_KEY) {
    const v02 = readEnvelopeFromKey(LEGACY_V02_STORAGE.customIconsStorageKey);
    if (v02) return v02;
  }
  if (LEGACY_V01_STORAGE.customIconsStorageKey !== CUSTOM_ICONS_STORAGE_KEY) {
    return readEnvelopeFromKey(LEGACY_V01_STORAGE.customIconsStorageKey);
  }
  return null;
}

function writeLocalCustomIconsEnvelope(icons: readonly CustomIconEntry[], updatedAt: string): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    const envelope: CustomIconEnvelope = {
      updatedAt,
      icons: icons.slice(0, MAX_CUSTOM_ICONS),
    };
    localStorage.setItem(CUSTOM_ICONS_STORAGE_KEY, JSON.stringify(envelope));
    if (LEGACY_V02_STORAGE.customIconsStorageKey !== CUSTOM_ICONS_STORAGE_KEY) {
      localStorage.removeItem(LEGACY_V02_STORAGE.customIconsStorageKey);
    }
    if (LEGACY_V01_STORAGE.customIconsStorageKey !== CUSTOM_ICONS_STORAGE_KEY) {
      localStorage.removeItem(LEGACY_V01_STORAGE.customIconsStorageKey);
    }
    return true;
  } catch {
    return false;
  }
}

function clearLocalCustomIconsCache(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(CUSTOM_ICONS_STORAGE_KEY);
      if (LEGACY_V02_STORAGE.customIconsStorageKey !== CUSTOM_ICONS_STORAGE_KEY) {
        localStorage.removeItem(LEGACY_V02_STORAGE.customIconsStorageKey);
      }
      if (LEGACY_V01_STORAGE.customIconsStorageKey !== CUSTOM_ICONS_STORAGE_KEY) {
        localStorage.removeItem(LEGACY_V01_STORAGE.customIconsStorageKey);
      }
    }
  } catch {
    // Ignore localStorage removal errors
  }
}

function reconcileCustomIconsEnvelopes(
  localEnv: CustomIconEnvelope | null,
  idbEnv: CustomIconEnvelope | null,
): CustomIconEntry[] {
  if (localEnv && idbEnv) {
    const localTime = Date.parse(localEnv.updatedAt) || 0;
    const idbTime = Date.parse(idbEnv.updatedAt) || 0;
    if (idbTime !== localTime) {
      return idbTime > localTime ? idbEnv.icons : localEnv.icons;
    }
    if (localEnv.icons.length === 0 && idbEnv.icons.length > 0) {
      return idbEnv.icons;
    }
    return idbEnv.icons.length > localEnv.icons.length ? idbEnv.icons : localEnv.icons;
  }
  if (idbEnv) return idbEnv.icons;
  if (localEnv) return localEnv.icons;
  return [];
}

/**
 * Loads validated custom `{ICON}` definitions from edition-isolated storage.
 */
export function loadCustomIcons(): CustomIconEntry[] {
  return readLocalCustomIconsEnvelope()?.icons ?? [];
}

/**
 * Loads custom `{ICON}` definitions reconciling localStorage and edition-isolated IndexedDB fallback.
 */
export async function loadCustomIconsAsync(): Promise<CustomIconEntry[]> {
  const idbRaw = await enqueueCustomIconsIdbOp(() => idbGet<unknown>(CUSTOM_ICONS_IDB_KEY));
  const localEnv = readLocalCustomIconsEnvelope();
  const idbEnv = parseCustomIconEnvelope(idbRaw);
  return reconcileCustomIconsEnvelopes(localEnv, idbEnv);
}

/**
 * Persists custom `{ICON}` entries into edition-isolated localStorage.
 */
export function saveCustomIcons(icons: readonly CustomIconEntry[]): boolean {
  return writeLocalCustomIconsEnvelope(icons, new Date().toISOString());
}

/**
 * Validates, normalizes, and saves a new custom `{ICON}` entry.
 */
export function addCustomIcon(
  rawKey: string,
  dataUrl: string,
  label?: string,
): { ok: true; key: string; icons: CustomIconEntry[] } | { ok: false; error: string } {
  const key = sanitizeCustomIconKey(rawKey);
  if (key.length < 2) {
    return { ok: false, error: 'Icon key must be at least 2 characters (A-Z, 0-9, _).' };
  }
  if (BUILTIN_SET.has(key)) {
    return { ok: false, error: `{${key}} is reserved by a built-in RPG vector icon.` };
  }
  if (!isSafeImageDataUrl(dataUrl)) {
    return { ok: false, error: 'Icon image failed safety or size validation.' };
  }
  const normalizedUrl = normalizeSvgDataUrlIfNeeded(dataUrl, 128);
  const existing = loadCustomIcons();
  const filtered = existing.filter((entry) => entry.key !== key);
  if (filtered.length >= MAX_CUSTOM_ICONS) {
    return { ok: false, error: `Maximum ${MAX_CUSTOM_ICONS} custom icons reached. Delete one first.` };
  }
  const next: CustomIconEntry[] = [
    ...filtered,
    { key, label: (label ?? key).trim().slice(0, 32) || key, dataUrl: normalizedUrl },
  ];
  if (!saveCustomIcons(next)) {
    return { ok: false, error: 'Browser storage is full; could not save custom icon.' };
  }
  return { ok: true, key, icons: next };
}

/**
 * Validates, normalizes, and saves a custom `{ICON}` entry with IndexedDB fallback on quota overflow.
 */
export async function addCustomIconAsync(
  rawKey: string,
  dataUrl: string,
  label?: string,
): Promise<{ ok: true; key: string; icons: CustomIconEntry[] } | { ok: false; error: string }> {
  const key = sanitizeCustomIconKey(rawKey);
  if (key.length < 2) {
    return { ok: false, error: 'Icon key must be at least 2 characters (A-Z, 0-9, _).' };
  }
  if (BUILTIN_SET.has(key)) {
    return { ok: false, error: `{${key}} is reserved by a built-in RPG vector icon.` };
  }
  if (!isSafeImageDataUrl(dataUrl)) {
    return { ok: false, error: 'Icon image failed safety or size validation.' };
  }
  const normalizedUrl = normalizeSvgDataUrlIfNeeded(dataUrl, 128);
  return enqueueCustomIconsIdbOp(async () => {
    const idbRaw = await idbGet<unknown>(CUSTOM_ICONS_IDB_KEY);
    const existing = reconcileCustomIconsEnvelopes(
      readLocalCustomIconsEnvelope(),
      parseCustomIconEnvelope(idbRaw),
    );
    const filtered = existing.filter((entry) => entry.key !== key);
    if (filtered.length >= MAX_CUSTOM_ICONS) {
      return { ok: false, error: `Maximum ${MAX_CUSTOM_ICONS} custom icons reached. Delete one first.` };
    }
    const next: CustomIconEntry[] = [
      ...filtered,
      { key, label: (label ?? key).trim().slice(0, 32) || key, dataUrl: normalizedUrl },
    ];
    const updatedAt = new Date().toISOString();
    const localOk = writeLocalCustomIconsEnvelope(next, updatedAt);
    const idbOk = await idbSet<CustomIconEnvelope>(CUSTOM_ICONS_IDB_KEY, { updatedAt, icons: next });
    if (!localOk && idbOk) {
      clearLocalCustomIconsCache();
    }
    if (!localOk && !idbOk) {
      return { ok: false, error: 'Browser storage is full; could not save custom icon.' };
    }
    return { ok: true, key, icons: next };
  });
}

/**
 * Removes a custom `{ICON}` entry by key and persists the updated list.
 */
export function removeCustomIcon(key: string): CustomIconEntry[] {
  const next = loadCustomIcons().filter((entry) => entry.key !== key);
  saveCustomIcons(next);
  return next;
}

/**
 * Removes a custom `{ICON}` entry by key across localStorage and IndexedDB, reporting persistence status.
 */
export async function removeCustomIconWithResultAsync(
  key: string,
): Promise<{ ok: boolean; icons: CustomIconEntry[]; error?: string }> {
  return enqueueCustomIconsIdbOp(async () => {
    const idbRaw = await idbGet<unknown>(CUSTOM_ICONS_IDB_KEY);
    const existing = reconcileCustomIconsEnvelopes(
      readLocalCustomIconsEnvelope(),
      parseCustomIconEnvelope(idbRaw),
    );
    const next = existing.filter((entry) => entry.key !== key);
    const updatedAt = new Date().toISOString();
    const localOk = writeLocalCustomIconsEnvelope(next, updatedAt);
    const idbOk = await idbSet<CustomIconEnvelope>(CUSTOM_ICONS_IDB_KEY, { updatedAt, icons: next });
    if (!localOk && !idbOk) {
      return {
        ok: false,
        icons: existing,
        error: 'Could not persist custom icon removal to browser storage.',
      };
    }
    if (!localOk && idbOk) {
      clearLocalCustomIconsCache();
    }
    return { ok: true, icons: next };
  });
}

/**
 * Removes a custom `{ICON}` entry by key across localStorage and IndexedDB.
 */
export async function removeCustomIconAsync(key: string): Promise<CustomIconEntry[]> {
  return (await removeCustomIconWithResultAsync(key)).icons;
}
