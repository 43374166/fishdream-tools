import type {
  PendingSnapshot,
  PlanPermission,
  ProjectDoc,
} from './types';
import { normalizeProjectDoc } from './schema';

const DB_NAME = 'fishdream-photo-plan';
const DB_VERSION = 1;
const SNAPSHOT_STORE = 'snapshots';
const ASSET_STORE = 'assets';
const MUTATION_STORE = 'mutations';
const LOCAL_SNAPSHOT_PREFIX = 'fishdream.photoPlan.snapshot.';
const LOCAL_MUTATION_PREFIX = 'fishdream.photoPlan.mutation.';

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDB(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(SNAPSHOT_STORE)) {
          db.createObjectStore(SNAPSHOT_STORE, { keyPath: 'scope' });
        }
        if (!db.objectStoreNames.contains(ASSET_STORE)) {
          db.createObjectStore(ASSET_STORE, { keyPath: 'url' });
        }
        if (!db.objectStoreNames.contains(MUTATION_STORE)) {
          db.createObjectStore(MUTATION_STORE, { keyPath: 'scope' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('IndexedDB 操作失败'));
  });
}

async function withStore<T>(
  storeName: string,
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T | null> {
  const db = await openDB();
  if (!db) return null;
  try {
    const tx = db.transaction(storeName, mode);
    const result = await requestToPromise(action(tx.objectStore(storeName)));
    return result;
  } catch {
    return null;
  }
}

async function deleteFromStore(storeName: string, key: IDBValidKey): Promise<void> {
  const db = await openDB();
  if (!db) return;
  try {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
  } catch {
    // 离线存储失败不应阻断页面使用。
  }
}

function readLocalJSON<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeLocalJSON(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 配额不足时忽略，IndexedDB 仍是主存储。
  }
}

function removeLocal(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    // noop
  }
}

export async function putPlanSnapshot(snapshot: PendingSnapshot): Promise<void> {
  const record = {
    ...snapshot,
    project: normalizeProjectDoc(snapshot.project),
    baseProject: normalizeProjectDoc(snapshot.baseProject),
  };
  const saved = await withStore(
    SNAPSHOT_STORE,
    'readwrite',
    (store) => store.put(record) as IDBRequest<IDBValidKey>
  );
  if (saved === null) {
    writeLocalJSON(LOCAL_SNAPSHOT_PREFIX + snapshot.scope, record);
  }
}

export async function getPlanSnapshot(scope: string): Promise<PendingSnapshot | null> {
  const record = await withStore<PendingSnapshot>(
    SNAPSHOT_STORE,
    'readonly',
    (store) => store.get(scope)
  );
  return record ?? readLocalJSON<PendingSnapshot>(LOCAL_SNAPSHOT_PREFIX + scope);
}

export async function removePlanSnapshot(scope: string): Promise<void> {
  await deleteFromStore(SNAPSHOT_STORE, scope);
  removeLocal(LOCAL_SNAPSHOT_PREFIX + scope);
}

export async function putPendingMutation(
  mutation: PendingSnapshot,
  nickname?: string
): Promise<void> {
  const record: PendingSnapshot = { ...mutation, nickname };
  const saved = await withStore(
    MUTATION_STORE,
    'readwrite',
    (store) => store.put(record) as IDBRequest<IDBValidKey>
  );
  if (saved === null) {
    writeLocalJSON(LOCAL_MUTATION_PREFIX + mutation.scope, record);
  }
}

export async function getPendingMutation(
  scope: string
): Promise<PendingSnapshot | null> {
  const record = await withStore<PendingSnapshot>(
    MUTATION_STORE,
    'readonly',
    (store) => store.get(scope)
  );
  return record ?? readLocalJSON<PendingSnapshot>(LOCAL_MUTATION_PREFIX + scope);
}

export async function clearPendingMutation(scope: string): Promise<void> {
  await deleteFromStore(MUTATION_STORE, scope);
  removeLocal(LOCAL_MUTATION_PREFIX + scope);
}

async function putCachedAsset(url: string, blob: Blob): Promise<void> {
  const saved = await withStore(
    ASSET_STORE,
    'readwrite',
    (store) => store.put({ url, blob, cachedAt: Date.now() }) as IDBRequest<IDBValidKey>
  );
  // Blob 很大，localStorage 不做兜底；IndexedDB 不可用时由浏览器 HTTP 缓存承担。
  void saved;
}

export async function getCachedAsset(url: string): Promise<Blob | null> {
  const record = await withStore<{ url: string; blob: Blob }>(
    ASSET_STORE,
    'readonly',
    (store) => store.get(url)
  );
  return record?.blob ?? null;
}

export async function cacheProjectAssets(
  project: ProjectDoc,
  onProgress?: (done: number, total: number) => void
): Promise<void> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  const urls = new Set<string>();
  Object.values(project.assets || {}).forEach((asset) => {
    if (asset.url) urls.add(asset.url);
    if (asset.thumbUrl && asset.thumbUrl !== asset.url) urls.add(asset.thumbUrl);
  });
  const list = Array.from(urls).filter(
    (url) => !url.startsWith('data:') && !url.startsWith('blob:')
  );
  let done = 0;
  await Promise.all(
    list.map(async (url) => {
      try {
        const cached = await getCachedAsset(url);
        if (!cached) {
          const response = await fetch(url, { credentials: 'omit' });
          if (response.ok) {
            await putCachedAsset(url, await response.blob());
          }
        }
      } catch {
        // 单张参考图缓存失败不影响策划离线缓存。
      } finally {
        done += 1;
        onProgress?.(done, list.length);
      }
    })
  );
}

export async function resolveAssetDisplayURL(
  url: string | undefined
): Promise<{ url: string; fromCache: boolean; revoke?: () => void }> {
  if (!url) return { url: '', fromCache: false };
  const cached = await getCachedAsset(url);
  if (cached) {
    const objectURL = URL.createObjectURL(cached);
    return {
      url: objectURL,
      fromCache: true,
      revoke: () => URL.revokeObjectURL(objectURL),
    };
  }
  if (typeof navigator === 'undefined' || navigator.onLine) {
    try {
      const response = await fetch(url, { credentials: 'omit' });
      if (response.ok) {
        const blob = await response.blob();
        await putCachedAsset(url, blob);
        const objectURL = URL.createObjectURL(blob);
        return {
          url: objectURL,
          fromCache: true,
          revoke: () => URL.revokeObjectURL(objectURL),
        };
      }
    } catch {
      return { url: '', fromCache: false };
    }
  }
  return { url, fromCache: false };
}

export function ownerScope(projectId: string, permission: PlanPermission = 'owner') {
  return `${permission}:${projectId}`;
}

export function shareScope(token: string) {
  return `share:${token}`;
}
