export interface StoredMediaTrack {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  duration: number;
  sortOrder: number;
  addedAt: string;
  blob: Blob;
}

const DB_NAME = 'jarvis-pc-media';
const DB_VERSION = 1;
const STORE_NAME = 'tracks';

function isIndexedDbSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isIndexedDbSupported()) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('sortOrder', 'sortOrder', { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Failed to open media vault'));
  });
}

export async function loadSavedMediaTracks(): Promise<StoredMediaTrack[]> {
  if (!isIndexedDbSupported()) return [];
  try {
    const db = await openMediaDb();
    return await new Promise<StoredMediaTrack[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (Array.isArray(req.result) ? req.result : []) as StoredMediaTrack[];
        rows.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        resolve(rows);
      };
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  } catch {
    return [];
  }
}

export async function saveMediaTrackToVault(track: StoredMediaTrack): Promise<boolean> {
  if (!isIndexedDbSupported()) return false;
  try {
    const db = await openMediaDb();
    return await new Promise<boolean>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(track);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch {
    return false;
  }
}

export async function updateMediaTrackDuration(id: string, duration: number): Promise<void> {
  if (!isIndexedDbSupported() || !Number.isFinite(duration) || duration <= 0) return;
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        const existing = getReq.result as StoredMediaTrack | undefined;
        if (existing) {
          store.put({ ...existing, duration });
        }
      };
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // Best-effort metadata update
  }
}

export async function persistMediaTrackOrder(orderedIds: string[]): Promise<void> {
  if (!isIndexedDbSupported()) return;
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      orderedIds.forEach((id, index) => {
        const getReq = store.get(id);
        getReq.onsuccess = () => {
          const existing = getReq.result as StoredMediaTrack | undefined;
          if (existing) {
            store.put({ ...existing, sortOrder: index });
          }
        };
      });
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // Best-effort order sync
  }
}

export async function deleteMediaTrackFromVault(id: string): Promise<void> {
  if (!isIndexedDbSupported()) return;
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // Best-effort delete
  }
}

export async function clearMediaVault(): Promise<void> {
  if (!isIndexedDbSupported()) return;
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // Best-effort clear
  }
}
