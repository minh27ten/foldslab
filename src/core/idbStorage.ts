import { IDB_DB_NAME } from './edition';

const KV_STORE_NAME = 'kv';
const IDB_TIMEOUT_MS = 2500;

function withTimeout<T>(promise: Promise<T>, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(fallback);
      }
    }, IDB_TIMEOUT_MS);
    promise.then(
      (val) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(val);
        }
      },
      () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(fallback);
        }
      },
    );
  });
}

function openKvDb(dbName = IDB_DB_NAME): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise<IDBDatabase | null>((resolve) => {
    let settled = false;
    let abandoned = false;
    const finish = (val: IDBDatabase | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(val);
    };
    const timer = setTimeout(() => {
      abandoned = true;
      finish(null);
    }, IDB_TIMEOUT_MS);

    try {
      const req = indexedDB.open(dbName, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(KV_STORE_NAME)) {
          db.createObjectStore(KV_STORE_NAME);
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        if (db && typeof db === 'object') {
          db.onversionchange = () => {
            try {
              db.close();
            } catch {
              // Ignore close errors
            }
          };
        }
        if (abandoned || settled) {
          try {
            db.close();
          } catch {
            // Ignore close errors
          }
          return;
        }
        finish(db);
      };
      req.onerror = () => finish(null);
      req.onblocked = () => {
        abandoned = true;
        finish(null);
      };
    } catch {
      finish(null);
    }
  });
}

/**
 * Reads a value from the edition-isolated IndexedDB key-value store.
 */
export async function idbGet<T>(key: string, dbName = IDB_DB_NAME): Promise<T | null> {
  const db = await openKvDb(dbName);
  if (!db) return null;
  try {
    return await withTimeout(
      new Promise<T | null>((resolve) => {
        const tx = db.transaction(KV_STORE_NAME, 'readonly');
        const store = tx.objectStore(KV_STORE_NAME);
        const req = store.get(key);
        req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
        req.onerror = () => resolve(null);
      }),
      null,
    );
  } finally {
    db.close();
  }
}

/**
 * Writes a value to the edition-isolated IndexedDB key-value store.
 */
export async function idbSet<T>(key: string, value: T, dbName = IDB_DB_NAME): Promise<boolean> {
  const db = await openKvDb(dbName);
  if (!db) return false;
  try {
    return await withTimeout(
      new Promise<boolean>((resolve) => {
        const tx = db.transaction(KV_STORE_NAME, 'readwrite');
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
        const store = tx.objectStore(KV_STORE_NAME);
        store.put(value, key);
      }),
      false,
    );
  } finally {
    db.close();
  }
}

/**
 * Deletes a key from the edition-isolated IndexedDB key-value store.
 */
export async function idbDelete(key: string, dbName = IDB_DB_NAME): Promise<boolean> {
  const db = await openKvDb(dbName);
  if (!db) return false;
  try {
    return await withTimeout(
      new Promise<boolean>((resolve) => {
        const tx = db.transaction(KV_STORE_NAME, 'readwrite');
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
        const store = tx.objectStore(KV_STORE_NAME);
        store.delete(key);
      }),
      false,
    );
  } finally {
    db.close();
  }
}
