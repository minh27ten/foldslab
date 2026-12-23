import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addCustomFontAsync,
  removeCustomFontAsync,
  removeCustomFontWithResultAsync,
} from './customFonts.ts';
import {
  addCustomIcon,
  addCustomIconAsync,
  loadCustomIcons,
  loadCustomIconsAsync,
  removeCustomIcon,
  removeCustomIconAsync,
  removeCustomIconWithResultAsync,
  sanitizeCustomIconKey,
} from './customIcons.ts';
import {
  createEditionStorageConfig,
  CUSTOM_ICONS_STORAGE_KEY,
  DRAFT_STORAGE_KEY,
  WORKSPACE_SLOTS_STORAGE_KEY,
} from './edition.ts';
import { idbGet } from './idbStorage.ts';
import { SAMPLE_PAMPHLETS } from './samplePamphlets.ts';
import {
  clearSlot,
  clearSlotAsync,
  listSavedSlots,
  listSavedSlotsAsync,
  loadAutosave,
  loadAutosaveAsync,
  loadAutosaveWithSourceAsync,
  loadFromSlot,
  loadFromSlotAsync,
  saveAutosave,
  saveAutosaveAsync,
  saveToSlot,
  saveToSlotAsync,
} from './storage.ts';

function createMockLocalStorage(opts?: { quotaOnDraft?: boolean; quotaOnSlots?: boolean }) {
  const store = new Map<string, string>();
  return {
    store,
    api: {
      getItem(key: string) {
        return store.has(key) ? store.get(key)! : null;
      },
      setItem(key: string, val: string) {
        if (opts?.quotaOnDraft && key === DRAFT_STORAGE_KEY) {
          const err = new Error('Quota exceeded');
          err.name = 'QuotaExceededError';
          throw err;
        }
        if (opts?.quotaOnSlots && key === WORKSPACE_SLOTS_STORAGE_KEY) {
          const err = new Error('Quota exceeded');
          err.name = 'QuotaExceededError';
          throw err;
        }
        store.set(key, val);
      },
      removeItem(key: string) {
        store.delete(key);
      },
      clear() {
        store.clear();
      },
    } as unknown as Storage,
  };
}

function createMockIndexedDb() {
  const dbs = new Map<string, Map<string, unknown>>();
  const ensureStore = (name: string) => {
    let kv = dbs.get(name);
    if (!kv) {
      kv = new Map<string, unknown>();
      dbs.set(name, kv);
    }
    return kv;
  };
  return {
    open(name: string) {
      const kv = ensureStore(name);
      const req = {
        result: {
          objectStoreNames: { contains: () => true },
          createObjectStore: () => ({}),
          close: () => {},
          transaction: () => {
            const tx = {
              oncomplete: null as (() => void) | null,
              onerror: null as (() => void) | null,
              onabort: null as (() => void) | null,
              objectStore: () => ({
                get(key: string) {
                  const getReq = {
                    result: kv.has(key) ? kv.get(key) : undefined,
                    onsuccess: null as (() => void) | null,
                    onerror: null as (() => void) | null,
                  };
                  queueMicrotask(() => getReq.onsuccess?.());
                  return getReq;
                },
                put(val: unknown, key: string) {
                  kv.set(key, JSON.parse(JSON.stringify(val)));
                  queueMicrotask(() => tx.oncomplete?.());
                  return {};
                },
                delete(key: string) {
                  kv.delete(key);
                  queueMicrotask(() => tx.oncomplete?.());
                  return {};
                },
              }),
            };
            return tx;
          },
        },
        onsuccess: null as (() => void) | null,
        onerror: null as (() => void) | null,
        onblocked: null as (() => void) | null,
        onupgradeneeded: null as (() => void) | null,
      };
      queueMicrotask(() => req.onsuccess?.());
      return req;
    },
  } as unknown as IDBFactory;
}

test('saveAutosave reports quotaExceeded and never throws silently', () => {
  const prev = (globalThis as { localStorage?: Storage }).localStorage;
  const mock = createMockLocalStorage({ quotaOnDraft: true });
  (globalThis as { localStorage?: Storage }).localStorage = mock.api;
  try {
    const sample = SAMPLE_PAMPHLETS[0].create();
    const res = saveAutosave(sample);
    assert.equal(res.ok, false);
    assert.equal(res.quotaExceeded, true);
  } finally {
    (globalThis as { localStorage?: Storage }).localStorage = prev;
  }
});

test('storage saves, lists, loads, clears slots, and migrates v0.1 draft safely within same edition', () => {
  const prev = (globalThis as { localStorage?: Storage }).localStorage;
  const mock = createMockLocalStorage();
  (globalThis as { localStorage?: Storage }).localStorage = mock.api;
  try {
    const sample = SAMPLE_PAMPHLETS[0].create();
    const v01Mini = createEditionStorageConfig('mini', '0.1');
    mock.store.set(v01Mini.draftStorageKey, JSON.stringify({ ...sample, title: 'Migrated v0.1 Draft' }));

    const migrated = loadAutosave();
    assert.equal(migrated?.title, 'Migrated v0.1 Draft');

    assert.equal(saveToSlot('slot-1', sample), true);
    mock.store.set(
      WORKSPACE_SLOTS_STORAGE_KEY,
      JSON.stringify({
        'slot-1': JSON.parse(mock.store.get(WORKSPACE_SLOTS_STORAGE_KEY)!)['slot-1'],
        'slot-2': { savedAt: 123, project: { title: 999 } },
      }),
    );
    const listed = listSavedSlots();
    assert.equal(listed[0].title, sample.title);
    assert.equal(listed[1].title, 'UNTITLED');
    assert.equal(loadFromSlot('slot-1')?.id, sample.id);

    clearSlot('slot-1');
    assert.equal(loadFromSlot('slot-1'), null);

    // Clearing the last slot must not fall back and resurrect legacy v0.1 slots
    const v01Key = createEditionStorageConfig('mini', '0.1').workspaceSlotsStorageKey;
    mock.store.set(
      v01Key,
      JSON.stringify({ 'slot-1': { savedAt: '2026-01-01T00:00:00Z', project: sample } }),
    );
    clearSlot('slot-2');
    assert.equal(listSavedSlots()[0].title, 'EMPTY SLOT');
  } finally {
    (globalThis as { localStorage?: Storage }).localStorage = prev;
  }
});

test('customIcons validates key collisions, SVG safety, and CRUD persistence', () => {
  const prev = (globalThis as { localStorage?: Storage }).localStorage;
  const mock = createMockLocalStorage();
  (globalThis as { localStorage?: Storage }).localStorage = mock.api;
  try {
    assert.equal(sanitizeCustomIconKey('torch-01!'), 'TORCH01');
    const cleanSvg = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="#FFE600"/></svg>',
    )}`;

    const reserved = addCustomIcon('D6', cleanSvg);
    assert.equal(reserved.ok, false);

    const unsafeSvg = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
    )}`;
    assert.equal(addCustomIcon('TORCH', unsafeSvg).ok, false);

    const added = addCustomIcon('TORCH', cleanSvg);
    assert.equal(added.ok, true);
    assert.equal(loadCustomIcons().length, 1);
    assert.equal(loadCustomIcons()[0].key, 'TORCH');

    const afterRemove = removeCustomIcon('TORCH');
    assert.equal(afterRemove.length, 0);
  } finally {
    (globalThis as { localStorage?: Storage }).localStorage = prev;
  }
});

test('IDB fallback slot save supersedes stale localStorage slot on quota overflow', async () => {
  const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
  const prevIdb = (globalThis as { indexedDB?: IDBFactory }).indexedDB;
  let quotaSlots = false;
  const mock = createMockLocalStorage();
  const origSetItem = mock.api.setItem.bind(mock.api);
  const dynamicStorage = {
    ...mock.api,
    setItem(key: string, val: string) {
      if (quotaSlots && key === WORKSPACE_SLOTS_STORAGE_KEY) {
        const err = new Error('Quota exceeded');
        err.name = 'QuotaExceededError';
        throw err;
      }
      origSetItem(key, val);
    },
  } as unknown as Storage;

  (globalThis as { localStorage?: Storage }).localStorage = dynamicStorage;
  (globalThis as { indexedDB?: IDBFactory }).indexedDB = createMockIndexedDb();

  try {
    const older = { ...SAMPLE_PAMPHLETS[0].create(), title: 'OLDER LOCAL SLOT' };
    saveToSlot('slot-1', older, '2026-01-01T00:00:00.000Z');
    assert.equal(loadFromSlot('slot-1')?.title, 'OLDER LOCAL SLOT');

    quotaSlots = true;
    const newer = { ...SAMPLE_PAMPHLETS[1].create(), title: 'NEWER IDB SLOT' };
    const saveRes = await saveToSlotAsync('slot-1', newer);
    assert.equal(saveRes.ok, true);
    assert.equal(saveRes.persistedIn, 'idb');

    const listed = await listSavedSlotsAsync();
    assert.equal(listed[0].title, 'NEWER IDB SLOT');

    const loaded = await loadFromSlotAsync('slot-1');
    assert.equal(loaded?.title, 'NEWER IDB SLOT');
  } finally {
    (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
    (globalThis as { indexedDB?: IDBFactory }).indexedDB = prevIdb;
  }
});

test('rapid saveToSlotAsync followed immediately by clearSlotAsync never resurrects cleared slot in IDB', async () => {
  const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
  const prevIdb = (globalThis as { indexedDB?: IDBFactory }).indexedDB;
  const mock = createMockLocalStorage();
  (globalThis as { localStorage?: Storage }).localStorage = mock.api;
  (globalThis as { indexedDB?: IDBFactory }).indexedDB = createMockIndexedDb();

  try {
    const sample = SAMPLE_PAMPHLETS[0].create();
    const savePromise = saveToSlotAsync('slot-1', sample);
    const clearPromise = clearSlotAsync('slot-1');
    await Promise.all([savePromise, clearPromise]);

    const loaded = await loadFromSlotAsync('slot-1');
    assert.equal(loaded, null);
    const listed = await listSavedSlotsAsync();
    assert.equal(listed[0].title, 'EMPTY SLOT');
  } finally {
    (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
    (globalThis as { indexedDB?: IDBFactory }).indexedDB = prevIdb;
  }
});

test('addCustomIconAsync falls back to IDB on localStorage quota overflow and returns sanitized key', async () => {
  const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
  const prevIdb = (globalThis as { indexedDB?: IDBFactory }).indexedDB;
  const mock = createMockLocalStorage();
  const origSetItem = mock.api.setItem.bind(mock.api);
  const quotaStorage = {
    ...mock.api,
    setItem(key: string, val: string) {
      if (key === CUSTOM_ICONS_STORAGE_KEY) {
        const err = new Error('Quota exceeded');
        err.name = 'QuotaExceededError';
        throw err;
      }
      origSetItem(key, val);
    },
  } as unknown as Storage;

  (globalThis as { localStorage?: Storage }).localStorage = quotaStorage;
  (globalThis as { indexedDB?: IDBFactory }).indexedDB = createMockIndexedDb();

  try {
    const cleanSvg = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="#FFE600"/></svg>',
    )}`;
    const addRes = await addCustomIconAsync('torch-01!', cleanSvg);
    assert.equal(addRes.ok, true);
    if (addRes.ok) {
      assert.equal(addRes.key, 'TORCH01');
      assert.equal(addRes.icons.length, 1);
    }

    const loaded = await loadCustomIconsAsync();
    assert.equal(loaded.length, 1);
    assert.equal(loaded[0].key, 'TORCH01');

    const afterRemove = await removeCustomIconAsync('TORCH01');
    assert.equal(afterRemove.length, 0);
  } finally {
    (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
    (globalThis as { indexedDB?: IDBFactory }).indexedDB = prevIdb;
  }
});

test('saveAutosave/saveToSlot normalize empty titles to UNTITLED ZINE so drafts never vanish on reload', async () => {
  const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
  const prevIdb = (globalThis as { indexedDB?: IDBFactory }).indexedDB;
  const mock = createMockLocalStorage();
  (globalThis as { localStorage?: Storage }).localStorage = mock.api;
  (globalThis as { indexedDB?: IDBFactory }).indexedDB = createMockIndexedDb();

  try {
    const sample = { ...SAMPLE_PAMPHLETS[0].create(), title: '   ', subtitle: 'Keep my work' };
    assert.equal(saveAutosave(sample).ok, true);
    assert.equal(loadAutosave()?.title, 'UNTITLED ZINE');
    assert.equal(loadAutosave()?.subtitle, 'Keep my work');

    assert.equal((await saveAutosaveAsync(sample)).ok, true);
    assert.equal((await loadAutosaveAsync())?.title, 'UNTITLED ZINE');

    assert.equal((await saveToSlotAsync('slot-1', sample)).ok, true);
    assert.equal((await loadFromSlotAsync('slot-1'))?.title, 'UNTITLED ZINE');
  } finally {
    (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
    (globalThis as { indexedDB?: IDBFactory }).indexedDB = prevIdb;
  }
});

test('customIcons IDB fallback preserves same-length replacements, deletions, and rapid add/remove ordering', async () => {
  const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
  const prevIdb = (globalThis as { indexedDB?: IDBFactory }).indexedDB;
  let blockLocalCustomIcons = false;
  const mock = createMockLocalStorage();
  const origSetItem = mock.api.setItem.bind(mock.api);
  const dynamicStorage = {
    ...mock.api,
    setItem(key: string, val: string) {
      if (blockLocalCustomIcons && key === CUSTOM_ICONS_STORAGE_KEY) {
        const err = new Error('Quota exceeded');
        err.name = 'QuotaExceededError';
        throw err;
      }
      origSetItem(key, val);
    },
  } as unknown as Storage;

  (globalThis as { localStorage?: Storage }).localStorage = dynamicStorage;
  (globalThis as { indexedDB?: IDBFactory }).indexedDB = createMockIndexedDb();

  try {
    const svgA = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect width="16" height="16" fill="#FFE600"/></svg>',
    )}`;
    const svgB = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><circle cx="8" cy="8" r="7" fill="#FF2E93"/></svg>',
    )}`;

    await addCustomIconAsync('RELIC', svgA);
    blockLocalCustomIcons = true;

    // Replace same-length key while localStorage is full -> newer IDB envelope must win
    await addCustomIconAsync('RELIC', svgB);
    const afterReplace = await loadCustomIconsAsync();
    assert.equal(afterReplace.length, 1);
    assert.ok(decodeURIComponent(afterReplace[0].dataUrl).includes('#FF2E93'));

    // Rapid add + remove must serialize and never resurrect deleted icon
    const pAdd = addCustomIconAsync('SIGIL', svgA);
    const pRem = removeCustomIconAsync('SIGIL');
    await Promise.all([pAdd, pRem]);
    const afterRapid = await loadCustomIconsAsync();
    assert.deepEqual(
      afterRapid.map((i) => i.key),
      ['RELIC'],
    );

    // Deleting last icon while localStorage is full must not resurrect stale local entry
    await removeCustomIconAsync('RELIC');
    assert.equal((await loadCustomIconsAsync()).length, 0);
  } finally {
    (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
    (globalThis as { indexedDB?: IDBFactory }).indexedDB = prevIdb;
  }
});

test('saveAutosaveAsync clears stale localStorage draft on IDB fallback and loadAutosaveWithSourceAsync reports idb source', async () => {
  const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
  const prevIdb = (globalThis as { indexedDB?: IDBFactory }).indexedDB;
  let quotaDraft = false;
  const mock = createMockLocalStorage();
  const origSetItem = mock.api.setItem.bind(mock.api);
  const dynamicStorage = {
    ...mock.api,
    setItem(key: string, val: string) {
      if (quotaDraft && key === DRAFT_STORAGE_KEY) {
        const err = new Error('Quota exceeded');
        err.name = 'QuotaExceededError';
        throw err;
      }
      origSetItem(key, val);
    },
  } as unknown as Storage;

  (globalThis as { localStorage?: Storage }).localStorage = dynamicStorage;
  (globalThis as { indexedDB?: IDBFactory }).indexedDB = createMockIndexedDb();

  try {
    const older = { ...SAMPLE_PAMPHLETS[0].create(), title: 'OLD LOCAL DRAFT', updatedAt: '2026-01-01T00:00:00.000Z' };
    assert.equal(saveAutosave(older).ok, true);
    assert.ok(mock.store.has(DRAFT_STORAGE_KEY));

    quotaDraft = true;
    const newer = { ...SAMPLE_PAMPHLETS[1].create(), title: 'NEW IDB DRAFT', updatedAt: '2026-01-02T00:00:00.000Z' };
    const saveRes = await saveAutosaveAsync(newer);
    assert.equal(saveRes.ok, true);
    assert.equal(saveRes.persistedIn, 'idb');
    assert.equal(mock.store.has(DRAFT_STORAGE_KEY), false);

    const loaded = await loadAutosaveWithSourceAsync();
    assert.equal(loaded.source, 'idb');
    assert.equal(loaded.project?.title, 'NEW IDB DRAFT');
  } finally {
    (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
    (globalThis as { indexedDB?: IDBFactory }).indexedDB = prevIdb;
  }
});

test('listSavedSlotsAsync and loadFromSlotAsync agree when localStorage and IDB share an identical savedAt timestamp', async () => {
  const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
  const prevIdb = (globalThis as { indexedDB?: IDBFactory }).indexedDB;
  const mock = createMockLocalStorage();
  (globalThis as { localStorage?: Storage }).localStorage = mock.api;
  const idb = createMockIndexedDb();
  (globalThis as { indexedDB?: IDBFactory }).indexedDB = idb;

  try {
    const sameTs = '2026-05-01T12:00:00.000Z';
    const localProj = { ...SAMPLE_PAMPHLETS[0].create(), title: 'LOCAL TIE' };
    const idbProj = { ...SAMPLE_PAMPHLETS[1].create(), title: 'IDB TIE' };
    saveToSlot('slot-1', localProj, sameTs);
    await new Promise<void>((resolve) => {
      const req = idb.open('foldslab_v01_db', 1);
      req.onsuccess = () => {
        const tx = req.result.transaction('kv', 'readwrite');
        tx.objectStore('kv').put({ savedAt: sameTs, project: idbProj }, 'slot:slot-1');
        tx.oncomplete = () => resolve();
      };
    });

    const listed = await listSavedSlotsAsync();
    const loaded = await loadFromSlotAsync('slot-1');
    assert.equal(listed[0].title, loaded?.title);
    assert.equal(listed[0].title, 'IDB TIE');
  } finally {
    (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
    (globalThis as { indexedDB?: IDBFactory }).indexedDB = prevIdb;
  }
});

test('async IDB fallback does not clobber a newer localStorage draft or slot save', async () => {
  const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
  const prevIdb = (globalThis as { indexedDB?: IDBFactory }).indexedDB;
  let blockLocalDraft = true;
  let blockLocalSlots = true;
  let releaseSlowIdb: () => void = () => {};
  let holdNextPut = false;

  const mock = createMockLocalStorage();
  const origSetItem = mock.api.setItem.bind(mock.api);
  (globalThis as { localStorage?: Storage }).localStorage = {
    ...mock.api,
    setItem(key: string, val: string) {
      if (blockLocalDraft && key === DRAFT_STORAGE_KEY) {
        const err = new Error('Quota exceeded');
        err.name = 'QuotaExceededError';
        throw err;
      }
      if (blockLocalSlots && key === WORKSPACE_SLOTS_STORAGE_KEY) {
        const err = new Error('Quota exceeded');
        err.name = 'QuotaExceededError';
        throw err;
      }
      origSetItem(key, val);
    },
  } as unknown as Storage;

  const dbs = new Map<string, Map<string, unknown>>();
  (globalThis as { indexedDB?: IDBFactory }).indexedDB = {
    open(name: string) {
      let kv = dbs.get(name);
      if (!kv) {
        kv = new Map<string, unknown>();
        dbs.set(name, kv);
      }
      const req = {
        result: {
          objectStoreNames: { contains: () => true },
          createObjectStore: () => ({}),
          close: () => {},
          transaction: () => {
            const tx = {
              oncomplete: null as (() => void) | null,
              onerror: null as (() => void) | null,
              onabort: null as (() => void) | null,
              objectStore: () => ({
                get(key: string) {
                  const getReq = {
                    result: kv!.has(key) ? kv!.get(key) : undefined,
                    onsuccess: null as (() => void) | null,
                    onerror: null as (() => void) | null,
                  };
                  queueMicrotask(() => getReq.onsuccess?.());
                  return getReq;
                },
                put(val: unknown, key: string) {
                  const commit = () => {
                    kv!.set(key, JSON.parse(JSON.stringify(val)));
                    tx.oncomplete?.();
                  };
                  if (holdNextPut) {
                    holdNextPut = false;
                    releaseSlowIdb = commit;
                  } else {
                    queueMicrotask(commit);
                  }
                  return {};
                },
                delete(key: string) {
                  kv!.delete(key);
                  queueMicrotask(() => tx.oncomplete?.());
                  return {};
                },
              }),
            };
            return tx;
          },
        },
        onsuccess: null as (() => void) | null,
        onerror: null as (() => void) | null,
        onupgradeneeded: null as (() => void) | null,
        onblocked: null as (() => void) | null,
      };
      queueMicrotask(() => req.onsuccess?.());
      return req as unknown as IDBOpenDBRequest;
    },
  } as unknown as IDBFactory;

  try {
    // Seed legacy v0.1 draft and confirm IDB fallback clears it when latest
    mock.store.set('foldslab:v0.1:draft', JSON.stringify({ ...SAMPLE_PAMPHLETS[0].create(), title: 'LEGACY V01' }));
    const bigDraft = { ...SAMPLE_PAMPHLETS[0].create(), title: 'BIG FALLBACK DRAFT' };
    const cleanFallback = await saveAutosaveAsync(bigDraft);
    assert.equal(cleanFallback.persistedIn, 'idb');
    assert.equal(mock.store.has('foldslab:v0.1:draft'), false);

    // Slow IDB fallback must NOT wipe a newer synchronous localStorage draft
    holdNextPut = true;
    const slowDraftPromise = saveAutosaveAsync({ ...SAMPLE_PAMPHLETS[0].create(), title: 'OLD SLOW DRAFT' });
    await new Promise((r) => setTimeout(r, 15));
    blockLocalDraft = false;
    const newerSync = saveAutosave({ ...SAMPLE_PAMPHLETS[1].create(), title: 'NEWER LOCAL DRAFT' });
    assert.equal(newerSync.ok, true);
    releaseSlowIdb();
    await slowDraftPromise;
    assert.equal(loadAutosave()?.title, 'NEWER LOCAL DRAFT');

    // Same invariant for saveToSlotAsync vs newer synchronous saveToSlot
    holdNextPut = true;
    const slowSlotPromise = saveToSlotAsync('slot-1', { ...SAMPLE_PAMPHLETS[0].create(), title: 'OLD SLOW SLOT' });
    await new Promise((r) => setTimeout(r, 15));
    blockLocalSlots = false;
    assert.equal(saveToSlot('slot-1', { ...SAMPLE_PAMPHLETS[1].create(), title: 'NEWER LOCAL SLOT' }), true);
    releaseSlowIdb();
    await slowSlotPromise;
    assert.equal(loadFromSlot('slot-1')?.title, 'NEWER LOCAL SLOT');
  } finally {
    (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
    (globalThis as { indexedDB?: IDBFactory }).indexedDB = prevIdb;
  }
});

test('openKvDb closes late IDBDatabase handles after onblocked and attaches onversionchange', async () => {
  const prevIdb = (globalThis as { indexedDB?: IDBFactory }).indexedDB;
  let closedCount = 0;
  let hasVersionChangeHandler = false;

  (globalThis as { indexedDB?: IDBFactory }).indexedDB = {
    open() {
      const db = {
        objectStoreNames: { contains: () => true },
        createObjectStore: () => ({}),
        set onversionchange(fn: (() => void) | null) {
          hasVersionChangeHandler = typeof fn === 'function';
        },
        close() {
          closedCount += 1;
        },
      };
      const req = {
        result: db,
        onsuccess: null as (() => void) | null,
        onerror: null as (() => void) | null,
        onupgradeneeded: null as (() => void) | null,
        onblocked: null as (() => void) | null,
      };
      queueMicrotask(() => {
        req.onblocked?.();
        req.onsuccess?.();
      });
      return req as unknown as IDBOpenDBRequest;
    },
  } as unknown as IDBFactory;

  try {
    const res = await idbGet('draft');
    assert.equal(res, null);
    assert.equal(hasVersionChangeHandler, true);
    assert.equal(closedCount, 1);
  } finally {
    (globalThis as { indexedDB?: IDBFactory }).indexedDB = prevIdb;
  }
});

test('storage migrates v0.2 drafts and preserves bifold/portrait formats in save slots', () => {
  const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
  const store = new Map<string, string>();
  (globalThis as { localStorage?: Storage }).localStorage = {
    get length() { return store.size; },
    clear: () => store.clear(),
    getItem: (k: string) => store.get(k) ?? null,
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    removeItem: (k: string) => { store.delete(k); },
    setItem: (k: string, v: string) => { store.set(k, v); },
  } as unknown as Storage;

  try {
    const v02Draft = { ...SAMPLE_PAMPHLETS[0].create(), title: 'MIGRATED V02 DRAFT' };
    store.set('foldslab:v0.2:draft', JSON.stringify(v02Draft));
    assert.equal(loadAutosave()?.title, 'MIGRATED V02 DRAFT');

    const bifoldProj = { ...SAMPLE_PAMPHLETS[0].create(), title: 'BIFOLD ZINE', format: 'bifold-a4' as const };
    const portraitProj = { ...SAMPLE_PAMPHLETS[1].create(), title: 'PORTRAIT ONE-PAGE', format: 'onepage-portrait-letter' as const };
    assert.equal(saveToSlot('slot-1', bifoldProj), true);
    assert.equal(saveToSlot('slot-2', portraitProj), true);

    const slots = listSavedSlots();
    assert.equal(slots[0].format, 'bifold-a4');
    assert.equal(slots[1].format, 'onepage-portrait-letter');
    assert.equal(loadFromSlot('slot-1')?.format, 'bifold-a4');
    assert.equal(loadFromSlot('slot-2')?.format, 'onepage-portrait-letter');
  } finally {
    (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
  }
});

test('clearSlot preserves remaining v0.2 legacy slots when localStorage.setItem throws QuotaExceededError', () => {
  const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
  const store = new Map<string, string>();
  const v02SlotsKey = createEditionStorageConfig('mini', '0.2').workspaceSlotsStorageKey;
  const slot1Proj = { ...SAMPLE_PAMPHLETS[0].create(), title: 'LEGACY SLOT 1' };
  const slot2Proj = { ...SAMPLE_PAMPHLETS[1].create(), title: 'LEGACY SLOT 2' };
  store.set(
    v02SlotsKey,
    JSON.stringify({
      'slot-1': { savedAt: '2026-01-01T00:00:00.000Z', project: slot1Proj },
      'slot-2': { savedAt: '2026-01-02T00:00:00.000Z', project: slot2Proj },
    }),
  );

  (globalThis as { localStorage?: Storage }).localStorage = {
    get length() { return store.size; },
    clear: () => store.clear(),
    getItem: (k: string) => store.get(k) ?? null,
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    removeItem: (k: string) => { store.delete(k); },
    setItem: (k: string, v: string) => {
      if (k === WORKSPACE_SLOTS_STORAGE_KEY) {
        const err = new Error('Quota exceeded');
        err.name = 'QuotaExceededError';
        throw err;
      }
      store.set(k, v);
    },
  } as unknown as Storage;

  try {
    clearSlot('slot-1');
    const slots = listSavedSlots();
    assert.equal(slots[0].title, 'LEGACY SLOT 1');
    assert.equal(slots[1].title, 'LEGACY SLOT 2');
    assert.equal(loadFromSlot('slot-2')?.title, 'LEGACY SLOT 2');
  } finally {
    (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
  }
});

test('customIcons reads legacy v0.2 localStorage icons and cleans legacy key after saving', async () => {
  const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
  const prevIdb = (globalThis as { indexedDB?: IDBFactory }).indexedDB;
  const mock = createMockLocalStorage();
  const v02IconsKey = createEditionStorageConfig('mini', '0.2').customIconsStorageKey;
  const svgA = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect width="16" height="16" fill="#FFE600"/></svg>',
  )}`;
  mock.store.set(
    v02IconsKey,
    JSON.stringify({
      updatedAt: '2026-01-01T00:00:00.000Z',
      icons: [{ key: 'LANTERN', label: 'LANTERN', dataUrl: svgA }],
    }),
  );
  (globalThis as { localStorage?: Storage }).localStorage = mock.api;
  (globalThis as { indexedDB?: IDBFactory }).indexedDB = createMockIndexedDb();

  try {
    const syncLoaded = loadCustomIcons();
    assert.equal(syncLoaded.length, 1);
    assert.equal(syncLoaded[0].key, 'LANTERN');

    const asyncLoaded = await loadCustomIconsAsync();
    assert.equal(asyncLoaded.length, 1);
    assert.equal(asyncLoaded[0].key, 'LANTERN');

    const addRes = await addCustomIconAsync('TORCH', svgA);
    assert.equal(addRes.ok, true);
    assert.equal(mock.store.has(v02IconsKey), false);
    assert.equal(loadCustomIcons().length, 2);
  } finally {
    (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
    (globalThis as { indexedDB?: IDBFactory }).indexedDB = prevIdb;
  }
});

test('addCustomFontAsync skips document.fonts on storage failure and removeCustomFontAsync deletes removed FontFace', async () => {
  const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
  const prevIdb = (globalThis as { indexedDB?: IDBFactory }).indexedDB;
  const prevDocument = (globalThis as { document?: Document }).document;
  const prevFontFace = (globalThis as { FontFace?: typeof FontFace }).FontFace;

  let blockLocal = true;
  const mock = createMockLocalStorage();
  const origSetItem = mock.api.setItem.bind(mock.api);
  (globalThis as { localStorage?: Storage }).localStorage = {
    ...mock.api,
    setItem: (k: string, v: string) => {
      if (blockLocal) {
        const err = new Error('Quota exceeded');
        err.name = 'QuotaExceededError';
        throw err;
      }
      origSetItem(k, v);
    },
  } as unknown as Storage;
  (globalThis as { indexedDB?: IDBFactory }).indexedDB = undefined;

  const addedFaces = new Set<unknown>();
  (globalThis as { document?: unknown }).document = {
    fonts: {
      add: (face: unknown) => { addedFaces.add(face); },
      delete: (face: unknown) => { addedFaces.delete(face); },
    },
  };
  (globalThis as { FontFace?: unknown }).FontFace = class {
    load() {
      return Promise.resolve(this);
    }
  };

  try {
    const failRes = await addCustomFontAsync('blocked.woff2', 'data:font/woff2;base64,QUJDREVGR0hJSktMTU5PUA==');
    assert.equal(failRes.ok, false);
    assert.equal(addedFaces.size, 0);

    blockLocal = false;
    (globalThis as { indexedDB?: IDBFactory }).indexedDB = createMockIndexedDb();
    const okRes = await addCustomFontAsync('saved.woff2', 'data:font/woff2;base64,QUJDREVGR0hJSktMTU5PUA==');
    assert.equal(okRes.ok, true);
    assert.equal(addedFaces.size, 1);

    if (okRes.ok) {
      await removeCustomFontAsync(okRes.entry.id);
      assert.equal(addedFaces.size, 0);
    }
  } finally {
    (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
    (globalThis as { indexedDB?: IDBFactory }).indexedDB = prevIdb;
    (globalThis as { document?: Document }).document = prevDocument;
    (globalThis as { FontFace?: typeof FontFace }).FontFace = prevFontFace;
  }
});

test('listSavedSlotsAsync ignores corrupted IDB slot entries and falls back to valid localStorage slot', async () => {
  const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
  const prevIdb = (globalThis as { indexedDB?: IDBFactory }).indexedDB;
  const mock = createMockLocalStorage();
  (globalThis as { localStorage?: Storage }).localStorage = mock.api;
  const idb = createMockIndexedDb();
  (globalThis as { indexedDB?: IDBFactory }).indexedDB = idb;

  try {
    const validLocal = { ...SAMPLE_PAMPHLETS[0].create(), title: 'VALID LOCAL SLOT' };
    saveToSlot('slot-1', validLocal, '2026-01-01T00:00:00.000Z');
    await new Promise<void>((resolve) => {
      const req = idb.open('foldslab_v01_db', 1);
      req.onsuccess = () => {
        const tx = req.result.transaction('kv', 'readwrite');
        tx.objectStore('kv').put(
          { savedAt: '2026-02-01T00:00:00.000Z', project: { title: 'CORRUPT IDB SLOT' } },
          'slot:slot-1',
        );
        tx.oncomplete = () => resolve();
      };
    });

    const listed = await listSavedSlotsAsync();
    assert.equal(listed[0].title, 'VALID LOCAL SLOT');
  } finally {
    (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
    (globalThis as { indexedDB?: IDBFactory }).indexedDB = prevIdb;
  }
});

test('removeCustomFontWithResultAsync and removeCustomIconWithResultAsync return ok:false when both storages fail', async () => {
  const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
  const prevIdb = (globalThis as { indexedDB?: IDBFactory }).indexedDB;
  const prevDocument = (globalThis as { document?: Document }).document;
  const prevFontFace = (globalThis as { FontFace?: typeof FontFace }).FontFace;

  let blockWrites = false;
  const mock = createMockLocalStorage();
  const origSetItem = mock.api.setItem.bind(mock.api);
  (globalThis as { localStorage?: Storage }).localStorage = {
    ...mock.api,
    setItem: (k: string, v: string) => {
      if (blockWrites) {
        const err = new Error('Quota exceeded');
        err.name = 'QuotaExceededError';
        throw err;
      }
      origSetItem(k, v);
    },
  } as unknown as Storage;
  (globalThis as { indexedDB?: IDBFactory }).indexedDB = createMockIndexedDb();
  (globalThis as { document?: unknown }).document = {
    fonts: { add: () => {}, delete: () => {} },
  };
  (globalThis as { FontFace?: unknown }).FontFace = class {
    load() {
      return Promise.resolve(this);
    }
  };

  try {
    const svgA = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect width="16" height="16"/></svg>',
    )}`;
    const iconAdd = await addCustomIconAsync('BADGE', svgA);
    assert.equal(iconAdd.ok, true);
    const fontAdd = await addCustomFontAsync('keep.woff2', 'data:font/woff2;base64,QUJDREVGR0hJSktMTU5PUA==');
    assert.equal(fontAdd.ok, true);

    blockWrites = true;
    (globalThis as { indexedDB?: IDBFactory }).indexedDB = undefined;

    const iconDel = await removeCustomIconWithResultAsync('BADGE');
    assert.equal(iconDel.ok, false);
    assert.deepEqual(iconDel.icons.map((i) => i.key), ['BADGE']);

    if (fontAdd.ok) {
      const fontDel = await removeCustomFontWithResultAsync(fontAdd.entry.id);
      assert.equal(fontDel.ok, false);
      assert.deepEqual(fontDel.fonts.map((f) => f.id), [fontAdd.entry.id]);
    }
  } finally {
    (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
    (globalThis as { indexedDB?: IDBFactory }).indexedDB = prevIdb;
    (globalThis as { document?: Document }).document = prevDocument;
    (globalThis as { FontFace?: typeof FontFace }).FontFace = prevFontFace;
  }
});
