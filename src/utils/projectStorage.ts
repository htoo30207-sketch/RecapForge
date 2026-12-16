const hasBrowserStorage = (): boolean => typeof window !== 'undefined';

const DB_NAME = 'recapforge-durable-storage';
const DB_VERSION = 1;
const STORE_NAME = 'project-items';

let databasePromise: Promise<IDBDatabase | null> | null = null;

function openProjectDatabase(): Promise<IDBDatabase | null> {
  if (!hasBrowserStorage() || !('indexedDB' in window)) return Promise.resolve(null);
  if (databasePromise) return databasePromise;

  databasePromise = new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'key' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        console.warn('RecapForge IndexedDB unavailable; keeping browser storage fallback.');
        databasePromise = null;
        resolve(null);
      };
      request.onblocked = () => {
        databasePromise = null;
        resolve(null);
      };
    } catch {
      databasePromise = null;
      resolve(null);
    }
  });
  return databasePromise;
}

async function writeIndexedDb(key: string, value: string): Promise<void> {
  const db = await openProjectDatabase();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      transaction.objectStore(STORE_NAME).put({ key, value, updatedAt: Date.now() });
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => resolve();
      transaction.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

/**
 * Read from browser storage immediately, then IndexedDB if the fast copy is
 * missing. IndexedDB survives page reloads and is less fragile than localStorage.
 */
export async function getPersistentProjectStorageItem(key: string): Promise<string | null> {
  const immediate = getProjectStorageItem(key);
  if (immediate !== null) {
    void writeIndexedDb(key, immediate);
    return immediate;
  }

  const db = await openProjectDatabase();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const request = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(key);
      request.onsuccess = () => {
        const value = typeof request.result?.value === 'string' ? request.result.value : null;
        if (value !== null) {
          try { window.localStorage.setItem(key, value); } catch { /* IndexedDB remains the durable copy. */ }
        }
        resolve(value);
      };
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function getProjectStorageItem(key: string): string | null {
  if (!hasBrowserStorage()) return null;

  try {
    const saved = window.localStorage.getItem(key);
    if (saved !== null) {
      void writeIndexedDb(key, saved);
      return saved;
    }
  } catch {
    // Fall back to IndexedDB/session storage when local storage is blocked.
  }

  try {
    const legacy = window.sessionStorage.getItem(key);
    if (legacy !== null) {
      try { window.localStorage.setItem(key, legacy); } catch { /* Keep session copy. */ }
      void writeIndexedDb(key, legacy);
      return legacy;
    }
  } catch {
    // Continue to IndexedDB-backed asynchronous restore.
  }
  return null;
}

export function setProjectStorageItem(key: string, value: string): void {
  if (!hasBrowserStorage()) return;

  // IndexedDB is the durable browser-side copy; write it independently so a
  // localStorage quota error does not prevent the save.
  void writeIndexedDb(key, value);

  try {
    window.localStorage.setItem(key, value);
    try { window.sessionStorage.removeItem(key); } catch { /* Ignore legacy cleanup failure. */ }
    return;
  } catch {
    // Preserve current-session behavior if persistent local storage is full.
  }

  try { window.sessionStorage.setItem(key, value); } catch {
    console.error('RecapForge save failed in localStorage and sessionStorage; IndexedDB write was attempted.');
  }
}

export function removeProjectStorageItem(key: string): void {
  if (!hasBrowserStorage()) return;

  try { window.localStorage.removeItem(key); } catch { /* Continue cleanup. */ }
  try { window.sessionStorage.removeItem(key); } catch { /* Continue cleanup. */ }

  void openProjectDatabase().then((db) => {
    if (!db) return;
    try {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      transaction.objectStore(STORE_NAME).delete(key);
    } catch {
      // Ignore cleanup failure; no user data is overwritten.
    }
  });
}
