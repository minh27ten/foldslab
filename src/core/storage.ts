import {
  APP_EDITION,
  createEditionStorageConfig,
  DRAFT_STORAGE_KEY,
  WORKSPACE_PREFS_STORAGE_KEY,
  WORKSPACE_SLOTS_STORAGE_KEY,
} from './edition';
import { idbDelete, idbGet, idbSet } from './idbStorage';
import { PAPER_FORMATS, validateAndSanitizeProject } from './presets';
import type { PamphletProject, PaperFormatId, SavedSlotSummary } from './types';

interface StoredSlotEntry {
  savedAt: string;
  project: PamphletProject;
}

interface StoredSlotMap {
  [slotId: string]: StoredSlotEntry;
}

export interface AutosaveSyncResult {
  ok: boolean;
  quotaExceeded: boolean;
}

export interface SaveResult {
  ok: boolean;
  persistedIn: 'local' | 'idb' | 'none';
  error?: string;
}

const VALID_SLOT_IDS = ['slot-1', 'slot-2', 'slot-3'] as const;
const VALID_FORMATS = new Set<PaperFormatId>(
  Object.keys(PAPER_FORMATS) as PaperFormatId[],
);

const LEGACY_V01_STORAGE = createEditionStorageConfig(APP_EDITION, '0.1');
const LEGACY_V02_STORAGE = createEditionStorageConfig(APP_EDITION, '0.2');

function withPersistedTitleFallback(project: PamphletProject): PamphletProject {
  return project.title.trim() ? project : { ...project, title: 'UNTITLED ZINE' };
}

const idbOpQueue = new Map<string, Promise<void>>();
const latestWriteSeq = new Map<string, number>();

function nextWriteSeq(key: string): number {
  const next = (latestWriteSeq.get(key) ?? 0) + 1;
  latestWriteSeq.set(key, next);
  return next;
}

function enqueueIdbOp<T>(queueKey: string, op: () => Promise<T>): Promise<T> {
  const prev = idbOpQueue.get(queueKey) ?? Promise.resolve();
  const next = prev.then(op);
  const tail = next.then(
    () => undefined,
    () => undefined,
  );
  idbOpQueue.set(queueKey, tail);
  void tail.finally(() => {
    if (idbOpQueue.get(queueKey) === tail) {
      idbOpQueue.delete(queueKey);
    }
  });
  return next;
}

function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = (err as { name?: string }).name ?? '';
  const code = (err as { code?: number }).code;
  return (
    name === 'QuotaExceededError' ||
    name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    code === 22 ||
    code === 1014
  );
}

function readLocalStorageItem(key: string): string | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function readDraftFromKey(key: string): PamphletProject | null {
  try {
    const raw = readLocalStorageItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const res = validateAndSanitizeProject(parsed);
    return res.ok ? res.project : null;
  } catch {
    return null;
  }
}

export function loadOnboardingDismissed(): boolean {
  try {
    const raw = readLocalStorageItem(WORKSPACE_PREFS_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return false;
    return Boolean((parsed as Record<string, unknown>).onboardingDismissed);
  } catch {
    return false;
  }
}

export function saveOnboardingDismissed(dismissed: boolean): void {
  try {
    if (typeof localStorage === 'undefined') return;
    let base: Record<string, unknown> = {};
    const raw = localStorage.getItem(WORKSPACE_PREFS_STORAGE_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          base = parsed as Record<string, unknown>;
        }
      } catch {
        base = {};
      }
    }
    localStorage.setItem(
      WORKSPACE_PREFS_STORAGE_KEY,
      JSON.stringify({ ...base, onboardingDismissed: dismissed }),
    );
  } catch {
    // Ignore storage write errors
  }
}

export function loadAutosave(): PamphletProject | null {
  const current = readDraftFromKey(DRAFT_STORAGE_KEY);
  if (current) return current;
  if (LEGACY_V02_STORAGE.draftStorageKey !== DRAFT_STORAGE_KEY) {
    const v02 = readDraftFromKey(LEGACY_V02_STORAGE.draftStorageKey);
    if (v02) return v02;
  }
  if (LEGACY_V01_STORAGE.draftStorageKey !== DRAFT_STORAGE_KEY) {
    return readDraftFromKey(LEGACY_V01_STORAGE.draftStorageKey);
  }
  return null;
}

export function saveAutosave(project: PamphletProject): AutosaveSyncResult {
  const safeProject = withPersistedTitleFallback(project);
  try {
    if (typeof localStorage === 'undefined') {
      return { ok: false, quotaExceeded: false };
    }
    localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(safeProject));
    nextWriteSeq('draft');
    return { ok: true, quotaExceeded: false };
  } catch (err) {
    return { ok: false, quotaExceeded: isQuotaError(err) };
  }
}

export async function loadAutosaveWithSourceAsync(): Promise<{
  project: PamphletProject | null;
  source: 'local' | 'idb' | 'none';
}> {
  const idbDraft = await enqueueIdbOp('draft', () => idbGet<unknown>('draft'));
  const local = loadAutosave();
  if (idbDraft) {
    const res = validateAndSanitizeProject(idbDraft);
    if (res.ok) {
      if (!local) return { project: res.project, source: 'idb' };
      const idbTime = Date.parse(res.project.updatedAt) || 0;
      const localTime = Date.parse(local.updatedAt) || 0;
      if (idbTime > localTime) {
        return { project: res.project, source: 'idb' };
      }
      return { project: local, source: 'local' };
    }
  }
  return local ? { project: local, source: 'local' } : { project: null, source: 'none' };
}

export async function loadAutosaveAsync(): Promise<PamphletProject | null> {
  return (await loadAutosaveWithSourceAsync()).project;
}

function clearLocalAutosave(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
      if (LEGACY_V02_STORAGE.draftStorageKey !== DRAFT_STORAGE_KEY) {
        localStorage.removeItem(LEGACY_V02_STORAGE.draftStorageKey);
      }
      if (LEGACY_V01_STORAGE.draftStorageKey !== DRAFT_STORAGE_KEY) {
        localStorage.removeItem(LEGACY_V01_STORAGE.draftStorageKey);
      }
    }
  } catch {
    // Ignore localStorage removal errors
  }
}

export async function saveAutosaveAsync(project: PamphletProject): Promise<SaveResult> {
  const safeProject = withPersistedTitleFallback(project);
  const seq = nextWriteSeq('draft');
  const syncRes = saveAutosave(safeProject);
  if (syncRes.ok) {
    void enqueueIdbOp('draft', () => idbSet('draft', safeProject));
    return { ok: true, persistedIn: 'local' };
  }
  const idbOk = await enqueueIdbOp('draft', () => idbSet('draft', safeProject));
  if (idbOk) {
    // Only clear localStorage draft if no newer draft save ran while IDB write was in flight
    if (latestWriteSeq.get('draft') === seq || latestWriteSeq.get('draft') === undefined) {
      clearLocalAutosave();
    }
    return { ok: true, persistedIn: 'idb' };
  }
  return {
    ok: false,
    persistedIn: 'none',
    error: syncRes.quotaExceeded
      ? 'Browser storage quota exceeded and IndexedDB backup failed.'
      : 'Could not persist draft to browser storage.',
  };
}

function readSlotMapFromKey(key: string): StoredSlotMap {
  try {
    const raw = readLocalStorageItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as StoredSlotMap)
      : {};
  } catch {
    return {};
  }
}

function readSlotMap(): StoredSlotMap {
  const currentRaw = readLocalStorageItem(WORKSPACE_SLOTS_STORAGE_KEY);
  if (currentRaw !== null) {
    return readSlotMapFromKey(WORKSPACE_SLOTS_STORAGE_KEY);
  }
  if (LEGACY_V02_STORAGE.workspaceSlotsStorageKey !== WORKSPACE_SLOTS_STORAGE_KEY) {
    const v02Raw = readLocalStorageItem(LEGACY_V02_STORAGE.workspaceSlotsStorageKey);
    if (v02Raw !== null) {
      return readSlotMapFromKey(LEGACY_V02_STORAGE.workspaceSlotsStorageKey);
    }
  }
  if (LEGACY_V01_STORAGE.workspaceSlotsStorageKey !== WORKSPACE_SLOTS_STORAGE_KEY) {
    return readSlotMapFromKey(LEGACY_V01_STORAGE.workspaceSlotsStorageKey);
  }
  return {};
}

export function listSavedSlots(): SavedSlotSummary[] {
  const map = readSlotMap();
  return VALID_SLOT_IDS.map((slotId) => {
    const entry = map[slotId] as unknown;
    if (!entry || typeof entry !== 'object') {
      return {
        slotId,
        title: 'EMPTY SLOT',
        format: 'trifold-a4',
        savedAt: '',
      };
    }
    const entryObj = entry as Record<string, unknown>;
    const proj = entryObj.project as Record<string, unknown> | undefined;
    if (!proj || typeof proj !== 'object') {
      return {
        slotId,
        title: 'EMPTY SLOT',
        format: 'trifold-a4',
        savedAt: '',
      };
    }
    const rawTitle = typeof proj.title === 'string' && proj.title.trim() ? proj.title.trim() : 'UNTITLED';
    const rawFormat = VALID_FORMATS.has(proj.format as PaperFormatId)
      ? (proj.format as PaperFormatId)
      : 'trifold-a4';
    const rawSavedAt = typeof entryObj.savedAt === 'string' ? entryObj.savedAt : '';
    return {
      slotId,
      title: rawTitle.slice(0, 120),
      format: rawFormat,
      savedAt: rawSavedAt,
    };
  });
}

export function saveToSlot(
  slotId: string,
  project: PamphletProject,
  savedAtOverride?: string,
): boolean {
  const safeProject = withPersistedTitleFallback(project);
  try {
    if (typeof localStorage === 'undefined') return false;
    const map = readSlotMap();
    map[slotId] = {
      savedAt: savedAtOverride ?? new Date().toISOString(),
      project: safeProject,
    };
    localStorage.setItem(WORKSPACE_SLOTS_STORAGE_KEY, JSON.stringify(map));
    nextWriteSeq(`slot:${slotId}`);
    return true;
  } catch {
    return false;
  }
}

function readLocalSlotEntry(slotId: string): StoredSlotEntry | null {
  try {
    const map = readSlotMap();
    const entry = map[slotId];
    if (!entry || typeof entry !== 'object') return null;
    const res = validateAndSanitizeProject(entry.project);
    if (!res.ok) return null;
    return {
      savedAt: typeof entry.savedAt === 'string' ? entry.savedAt : '',
      project: res.project,
    };
  } catch {
    return null;
  }
}

export function loadFromSlot(slotId: string): PamphletProject | null {
  return readLocalSlotEntry(slotId)?.project ?? null;
}

function clearLocalSlotEntry(slotId: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const map = readSlotMap();
    delete map[slotId];
    const hasDistinctV02 = LEGACY_V02_STORAGE.workspaceSlotsStorageKey !== WORKSPACE_SLOTS_STORAGE_KEY;
    const hasDistinctV01 = LEGACY_V01_STORAGE.workspaceSlotsStorageKey !== WORKSPACE_SLOTS_STORAGE_KEY;
    const prevV02Raw = hasDistinctV02
      ? localStorage.getItem(LEGACY_V02_STORAGE.workspaceSlotsStorageKey)
      : null;
    const prevV01Raw = hasDistinctV01
      ? localStorage.getItem(LEGACY_V01_STORAGE.workspaceSlotsStorageKey)
      : null;

    if (Object.keys(map).length === 0) {
      localStorage.removeItem(WORKSPACE_SLOTS_STORAGE_KEY);
      if (hasDistinctV02) localStorage.removeItem(LEGACY_V02_STORAGE.workspaceSlotsStorageKey);
      if (hasDistinctV01) localStorage.removeItem(LEGACY_V01_STORAGE.workspaceSlotsStorageKey);
      return;
    }

    const serialized = JSON.stringify(map);
    try {
      localStorage.setItem(WORKSPACE_SLOTS_STORAGE_KEY, serialized);
      if (hasDistinctV02) localStorage.removeItem(LEGACY_V02_STORAGE.workspaceSlotsStorageKey);
      if (hasDistinctV01) localStorage.removeItem(LEGACY_V01_STORAGE.workspaceSlotsStorageKey);
    } catch {
      if (hasDistinctV02) localStorage.removeItem(LEGACY_V02_STORAGE.workspaceSlotsStorageKey);
      if (hasDistinctV01) localStorage.removeItem(LEGACY_V01_STORAGE.workspaceSlotsStorageKey);
      try {
        localStorage.setItem(WORKSPACE_SLOTS_STORAGE_KEY, serialized);
      } catch {
        // Restore captured legacy slots if retry still fails so remaining slots are never wiped
        try {
          if (hasDistinctV02 && prevV02Raw !== null) {
            localStorage.setItem(LEGACY_V02_STORAGE.workspaceSlotsStorageKey, prevV02Raw);
          }
          if (hasDistinctV01 && prevV01Raw !== null) {
            localStorage.setItem(LEGACY_V01_STORAGE.workspaceSlotsStorageKey, prevV01Raw);
          }
        } catch {
          // Ignore rollback failure
        }
      }
    }
  } catch {
    // Ignore localStorage removal errors
  }
}

export function clearSlot(slotId: string): void {
  nextWriteSeq(`slot:${slotId}`);
  clearLocalSlotEntry(slotId);
}

export async function listSavedSlotsAsync(): Promise<SavedSlotSummary[]> {
  const localSlots = listSavedSlots();
  const merged = await Promise.all(
    localSlots.map(async (slot) => {
      const idbKey = `slot:${slot.slotId}`;
      const idbEntry = await enqueueIdbOp(idbKey, () => idbGet<StoredSlotEntry>(idbKey));
      const idbRes =
        idbEntry && idbEntry.project ? validateAndSanitizeProject(idbEntry.project) : null;
      if (idbEntry && idbRes && idbRes.ok) {
        const idbSavedAt = typeof idbEntry.savedAt === 'string' ? idbEntry.savedAt : '';
        const localTime = Date.parse(slot.savedAt) || 0;
        const idbTime = Date.parse(idbSavedAt) || 0;
        if (!slot.savedAt || idbTime >= localTime) {
          return {
            slotId: slot.slotId,
            title: idbRes.project.title.trim().slice(0, 120) || 'UNTITLED',
            format: VALID_FORMATS.has(idbRes.project.format)
              ? idbRes.project.format
              : 'trifold-a4',
            savedAt: idbSavedAt,
          };
        }
      }
      return slot;
    }),
  );
  return merged;
}

export async function saveToSlotAsync(
  slotId: string,
  project: PamphletProject,
): Promise<SaveResult> {
  const safeProject = withPersistedTitleFallback(project);
  const savedAt = new Date().toISOString();
  const entry: StoredSlotEntry = {
    savedAt,
    project: safeProject,
  };
  const idbKey = `slot:${slotId}`;
  const seq = nextWriteSeq(idbKey);
  const localOk = saveToSlot(slotId, safeProject, savedAt);
  if (localOk) {
    void enqueueIdbOp(idbKey, () => idbSet(idbKey, entry));
    return { ok: true, persistedIn: 'local' };
  }
  const idbOk = await enqueueIdbOp(idbKey, () => idbSet(idbKey, entry));
  if (idbOk) {
    // Remove older localStorage snapshot only if no newer slot save/clear superseded this write
    if (latestWriteSeq.get(idbKey) === seq) {
      clearLocalSlotEntry(slotId);
    }
    return { ok: true, persistedIn: 'idb' };
  }
  return { ok: false, persistedIn: 'none', error: 'Save failed (browser storage full).' };
}

export async function loadFromSlotAsync(slotId: string): Promise<PamphletProject | null> {
  const idbKey = `slot:${slotId}`;
  const localEntry = readLocalSlotEntry(slotId);
  const idbEntry = await enqueueIdbOp(idbKey, () => idbGet<StoredSlotEntry>(idbKey));
  const idbRes = idbEntry ? validateAndSanitizeProject(idbEntry.project) : null;
  const validIdb = idbRes && idbRes.ok ? idbRes.project : null;

  if (localEntry && validIdb && idbEntry) {
    const localTime = Date.parse(localEntry.savedAt) || 0;
    const idbTime = Date.parse(typeof idbEntry.savedAt === 'string' ? idbEntry.savedAt : '') || 0;
    return idbTime >= localTime ? validIdb : localEntry.project;
  }
  if (validIdb) return validIdb;
  return localEntry ? localEntry.project : null;
}

export async function clearSlotAsync(slotId: string): Promise<void> {
  const idbKey = `slot:${slotId}`;
  clearSlot(slotId);
  await enqueueIdbOp(idbKey, () => idbDelete(idbKey));
}
