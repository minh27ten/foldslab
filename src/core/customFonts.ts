import { CUSTOM_FONTS_STORAGE_KEY } from './edition';
import { idbGet, idbSet } from './idbStorage';

export const MAX_CUSTOM_FONTS = 4;
export const MAX_FONT_FILE_BYTES = Math.round(1.5 * 1024 * 1024);
const CUSTOM_FONTS_IDB_KEY = 'custom-fonts';

export type CustomFontFormat = 'woff2' | 'truetype' | 'opentype';

export interface CustomFontEntry {
  id: string;
  name: string;
  familyName: string;
  dataUrl: string;
  format: CustomFontFormat;
}

interface CustomFontEnvelope {
  updatedAt: string;
  fonts: CustomFontEntry[];
}

const FONT_EXT_RE = /\.(woff2|ttf|otf)$/i;
const SAFE_FONT_DATA_URL_RE = /^data:(?:font\/(woff2|ttf|otf)|application\/(?:font-woff2|x-font-ttf|x-font-truetype|x-font-opentype|vnd\.ms-opentype|octet-stream));base64,[A-Za-z0-9+/=]+$/i;
const registeredFamilies = new Set<string>();
const registeredFontFaces = new Map<string, FontFace>();
let customFontIdSeq = 0;

let customFontsIdbQueue: Promise<void> = Promise.resolve();

function enqueueCustomFontsIdbOp<T>(op: () => Promise<T>): Promise<T> {
  const next = customFontsIdbQueue.then(op);
  customFontsIdbQueue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

export function sanitizeFontDisplayName(filename: string): string {
  const stripped = filename.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  return (stripped || 'Custom Font').slice(0, 36);
}

export function makeCustomFontFamilyName(id: string): string {
  const safeToken = id.replace(/[^a-zA-Z0-9_-]/g, '');
  return `FoldSlabUserFont_${safeToken || 'custom'}`;
}

export function inferFontFormatFromFilename(filename: string): CustomFontFormat | null {
  const match = FONT_EXT_RE.exec(filename.trim());
  if (!match) return null;
  const ext = match[1].toLowerCase();
  if (ext === 'woff2') return 'woff2';
  if (ext === 'ttf') return 'truetype';
  if (ext === 'otf') return 'opentype';
  return null;
}

export function validateCustomFontFile(file: {
  name: string;
  size: number;
  type?: string;
}): { ok: true; format: CustomFontFormat } | { ok: false; error: string } {
  const format = inferFontFormatFromFilename(file.name);
  if (!format) {
    return {
      ok: false,
      error: 'Unsupported font format. Upload .woff2, .ttf, or .otf.',
    };
  }
  if (file.size <= 0) {
    return { ok: false, error: 'Font file is empty.' };
  }
  if (file.size > MAX_FONT_FILE_BYTES) {
    return {
      ok: false,
      error: 'Font file exceeds 1.5 MB offline limit.',
    };
  }
  return { ok: true, format };
}

export function validateCustomFontDataUrl(
  dataUrl: string,
  filename: string,
): { ok: true; dataUrl: string; format: CustomFontFormat } | { ok: false; error: string } {
  const format = inferFontFormatFromFilename(filename);
  if (!format) {
    return { ok: false, error: 'Unsupported font extension. Use .woff2, .ttf, or .otf.' };
  }
  const trimmed = dataUrl.trim();
  const commaIdx = trimmed.indexOf(',');
  if (commaIdx < 0 || !trimmed.startsWith('data:')) {
    return { ok: false, error: 'Font data is not a valid base64 data URL.' };
  }
  const header = trimmed.slice(0, commaIdx);
  const body = trimmed.slice(commaIdx + 1).replace(/\s+/g, '');
  if (!/;base64$/i.test(header) || !/^[A-Za-z0-9+/=]+$/.test(body) || body.length < 16) {
    return { ok: false, error: 'Font file could not be encoded as valid base64.' };
  }
  const mime = format === 'woff2' ? 'font/woff2' : format === 'truetype' ? 'font/ttf' : 'font/otf';
  const normalized = `data:${mime};base64,${body}`;
  if (normalized.length > Math.ceil(MAX_FONT_FILE_BYTES * 1.45)) {
    return { ok: false, error: 'Encoded font exceeds offline size limit.' };
  }
  return { ok: true, dataUrl: normalized, format };
}

function isSafeStoredFontEntry(raw: unknown): raw is CustomFontEntry {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'string' || !obj.id.trim()) return false;
  if (typeof obj.name !== 'string' || !obj.name.trim()) return false;
  if (typeof obj.familyName !== 'string' || !/^FoldSlabUserFont_[A-Za-z0-9_-]+$/.test(obj.familyName)) {
    return false;
  }
  if (obj.format !== 'woff2' && obj.format !== 'truetype' && obj.format !== 'opentype') {
    return false;
  }
  if (typeof obj.dataUrl !== 'string' || !SAFE_FONT_DATA_URL_RE.test(obj.dataUrl)) {
    return false;
  }
  return obj.dataUrl.length <= Math.ceil(MAX_FONT_FILE_BYTES * 1.45);
}

function sanitizeCustomFontList(parsed: unknown): CustomFontEntry[] {
  if (!Array.isArray(parsed)) return [];
  const out: CustomFontEntry[] = [];
  const seen = new Set<string>();
  for (const item of parsed) {
    if (!isSafeStoredFontEntry(item)) continue;
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    out.push({
      id: item.id.slice(0, 64),
      name: item.name.slice(0, 36),
      familyName: item.familyName,
      dataUrl: item.dataUrl,
      format: item.format,
    });
    if (out.length >= MAX_CUSTOM_FONTS) break;
  }
  return out;
}

function parseCustomFontEnvelope(parsed: unknown): CustomFontEnvelope | null {
  if (Array.isArray(parsed)) {
    return { updatedAt: '', fonts: sanitizeCustomFontList(parsed) };
  }
  if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.fonts)) {
      return {
        updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : '',
        fonts: sanitizeCustomFontList(obj.fonts),
      };
    }
  }
  return null;
}

function readLocalCustomFontsEnvelope(): CustomFontEnvelope | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(CUSTOM_FONTS_STORAGE_KEY);
    if (!raw) return null;
    return parseCustomFontEnvelope(JSON.parse(raw));
  } catch {
    return null;
  }
}

function writeLocalCustomFontsEnvelope(fonts: readonly CustomFontEntry[], updatedAt: string): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    const envelope: CustomFontEnvelope = {
      updatedAt,
      fonts: fonts.slice(0, MAX_CUSTOM_FONTS),
    };
    localStorage.setItem(CUSTOM_FONTS_STORAGE_KEY, JSON.stringify(envelope));
    return true;
  } catch {
    return false;
  }
}

function clearLocalCustomFontsCache(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(CUSTOM_FONTS_STORAGE_KEY);
    }
  } catch {
    // Ignore localStorage removal errors
  }
}

function reconcileCustomFontsEnvelopes(
  localEnv: CustomFontEnvelope | null,
  idbEnv: CustomFontEnvelope | null,
): CustomFontEntry[] {
  if (localEnv && idbEnv) {
    const localTime = Date.parse(localEnv.updatedAt) || 0;
    const idbTime = Date.parse(idbEnv.updatedAt) || 0;
    if (idbTime !== localTime) {
      return idbTime > localTime ? idbEnv.fonts : localEnv.fonts;
    }
    if (localEnv.fonts.length === 0 && idbEnv.fonts.length > 0) {
      return idbEnv.fonts;
    }
    return idbEnv.fonts.length > localEnv.fonts.length ? idbEnv.fonts : localEnv.fonts;
  }
  if (idbEnv) return idbEnv.fonts;
  if (localEnv) return localEnv.fonts;
  return [];
}

export function loadCustomFonts(): CustomFontEntry[] {
  return readLocalCustomFontsEnvelope()?.fonts ?? [];
}

export async function loadCustomFontsAsync(): Promise<CustomFontEntry[]> {
  const idbRaw = await enqueueCustomFontsIdbOp(() => idbGet<unknown>(CUSTOM_FONTS_IDB_KEY));
  const localEnv = readLocalCustomFontsEnvelope();
  const idbEnv = parseCustomFontEnvelope(idbRaw);
  return reconcileCustomFontsEnvelopes(localEnv, idbEnv);
}

export async function addCustomFontAsync(
  filename: string,
  rawDataUrl: string,
): Promise<{ ok: true; entry: CustomFontEntry; fonts: CustomFontEntry[] } | { ok: false; error: string }> {
  const validated = validateCustomFontDataUrl(rawDataUrl, filename);
  if (!validated.ok) return validated;

  return enqueueCustomFontsIdbOp(async () => {
    const idbRaw = await idbGet<unknown>(CUSTOM_FONTS_IDB_KEY);
    const existing = reconcileCustomFontsEnvelopes(
      readLocalCustomFontsEnvelope(),
      parseCustomFontEnvelope(idbRaw),
    );
    if (existing.length >= MAX_CUSTOM_FONTS) {
      return {
        ok: false,
        error: `Maximum ${MAX_CUSTOM_FONTS} custom fonts reached. Delete one first.`,
      };
    }

    const id = `uf-${Date.now().toString(36)}-${(++customFontIdSeq).toString(36)}`;
    const familyName = makeCustomFontFamilyName(id);
    let loadedFace: FontFace | null = null;
    if (typeof FontFace !== 'undefined' && typeof document !== 'undefined' && document.fonts) {
      try {
        const face = new FontFace(
          familyName,
          `url("${validated.dataUrl}") format("${validated.format}")`,
        );
        loadedFace = await face.load();
      } catch {
        return {
          ok: false,
          error: 'Font file is corrupted or unsupported by this browser.',
        };
      }
    }

    const entry: CustomFontEntry = {
      id,
      name: sanitizeFontDisplayName(filename),
      familyName,
      dataUrl: validated.dataUrl,
      format: validated.format,
    };

    const next = [...existing, entry];
    const updatedAt = new Date().toISOString();
    const localOk = writeLocalCustomFontsEnvelope(next, updatedAt);
    const idbOk = await idbSet<CustomFontEnvelope>(CUSTOM_FONTS_IDB_KEY, { updatedAt, fonts: next });
    if (!localOk && idbOk) {
      clearLocalCustomFontsCache();
    }
    if (!localOk && !idbOk) {
      return { ok: false, error: 'Browser storage is full; could not save custom font.' };
    }
    if (loadedFace && typeof document !== 'undefined' && document.fonts) {
      document.fonts.add(loadedFace);
      registeredFamilies.add(familyName);
      registeredFontFaces.set(familyName, loadedFace);
    }
    return { ok: true, entry, fonts: next };
  });
}

export async function removeCustomFontWithResultAsync(
  fontId: string,
): Promise<{ ok: boolean; fonts: CustomFontEntry[]; error?: string }> {
  return enqueueCustomFontsIdbOp(async () => {
    const idbRaw = await idbGet<unknown>(CUSTOM_FONTS_IDB_KEY);
    const existing = reconcileCustomFontsEnvelopes(
      readLocalCustomFontsEnvelope(),
      parseCustomFontEnvelope(idbRaw),
    );
    const removed = existing.filter((f) => f.id === fontId);
    const next = existing.filter((f) => f.id !== fontId);
    const updatedAt = new Date().toISOString();
    const localOk = writeLocalCustomFontsEnvelope(next, updatedAt);
    const idbOk = await idbSet<CustomFontEnvelope>(CUSTOM_FONTS_IDB_KEY, { updatedAt, fonts: next });
    if (!localOk && !idbOk) {
      return {
        ok: false,
        fonts: existing,
        error: 'Could not persist custom font removal to browser storage.',
      };
    }
    if (!localOk && idbOk) {
      clearLocalCustomFontsCache();
    }
    for (const entry of removed) {
      const face = registeredFontFaces.get(entry.familyName);
      if (face && typeof document !== 'undefined' && document.fonts) {
        try {
          document.fonts.delete(face);
        } catch {
          // Ignore delete errors on mock or unsupported FontFaceSet
        }
      }
      registeredFontFaces.delete(entry.familyName);
      registeredFamilies.delete(entry.familyName);
    }
    return { ok: true, fonts: next };
  });
}

export async function removeCustomFontAsync(fontId: string): Promise<CustomFontEntry[]> {
  return (await removeCustomFontWithResultAsync(fontId)).fonts;
}

export async function registerCustomFontsInDocument(
  entries: readonly CustomFontEntry[],
): Promise<void> {
  if (typeof FontFace === 'undefined' || typeof document === 'undefined' || !document.fonts) {
    return;
  }
  await Promise.all(
    entries.map(async (entry) => {
      if (registeredFamilies.has(entry.familyName)) return;
      try {
        const face = new FontFace(
          entry.familyName,
          `url("${entry.dataUrl}") format("${entry.format}")`,
        );
        const loaded = await face.load();
        document.fonts.add(loaded);
        registeredFamilies.add(entry.familyName);
        registeredFontFaces.set(entry.familyName, loaded);
      } catch {
        // Ignore invalid/corrupted font faces cleanly
      }
    }),
  );
}
