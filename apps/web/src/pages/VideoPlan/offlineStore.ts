import type { PendingSnapshot } from './types';
import { normalizeVideoDoc } from './schema';

const DB_NAME = 'fishdream-video-plan';
const STORE = 'snapshots';
const MUTATIONS = 'mutations';
const SNAPSHOT_PREFIX = 'fishdream.videoPlan.snapshot.';
const MUTATION_PREFIX = 'fishdream.videoPlan.mutation.';
let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDB(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null);
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'scope' });
        if (!db.objectStoreNames.contains(MUTATIONS)) db.createObjectStore(MUTATIONS, { keyPath: 'scope' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
  return dbPromise;
}

async function putRecord(storeName: string, value: unknown): Promise<boolean> {
  const db = await openDB();
  if (!db) return false;
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(value);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return true;
  } catch { return false; }
}

async function getRecord<T>(storeName: string, key: string): Promise<T | null> {
  const db = await openDB();
  if (!db) return null;
  try {
    return await new Promise<T | null>((resolve, reject) => {
      const req = db.transaction(storeName, 'readonly').objectStore(storeName).get(key);
      req.onsuccess = () => resolve((req.result as T) || null);
      req.onerror = () => reject(req.error);
    });
  } catch { return null; }
}

async function deleteRecord(storeName: string, key: string): Promise<void> {
  const db = await openDB();
  if (!db) return;
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch { /* noop */ }
}

function localRead<T>(key: string): T | null {
  try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : null; } catch { return null; }
}
function localWrite(key: string, value: unknown) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* noop */ } }
function localRemove(key: string) { try { localStorage.removeItem(key); } catch { /* noop */ } }

export async function putVideoSnapshot(snapshot: PendingSnapshot): Promise<void> {
  const record = { ...snapshot, project: normalizeVideoDoc(snapshot.project), baseProject: normalizeVideoDoc(snapshot.baseProject) };
  if (!(await putRecord(STORE, record))) localWrite(SNAPSHOT_PREFIX + snapshot.scope, record);
}
export async function getVideoSnapshot(scope: string): Promise<PendingSnapshot | null> {
  return (await getRecord<PendingSnapshot>(STORE, scope)) || localRead<PendingSnapshot>(SNAPSHOT_PREFIX + scope);
}
export async function removeVideoSnapshot(scope: string): Promise<void> {
  await deleteRecord(STORE, scope);
  localRemove(SNAPSHOT_PREFIX + scope);
}
export async function putVideoMutation(mutation: PendingSnapshot, nickname?: string): Promise<void> {
  const record = { ...mutation, nickname };
  if (!(await putRecord(MUTATIONS, record))) localWrite(MUTATION_PREFIX + mutation.scope, record);
}
export async function getVideoMutation(scope: string): Promise<PendingSnapshot | null> {
  return (await getRecord<PendingSnapshot>(MUTATIONS, scope)) || localRead<PendingSnapshot>(MUTATION_PREFIX + scope);
}
export async function clearVideoMutation(scope: string): Promise<void> {
  await deleteRecord(MUTATIONS, scope);
  localRemove(MUTATION_PREFIX + scope);
}

export const videoOwnerScope = (id: string) => `video-owner:${id}`;
export const videoShareScope = (token: string) => `video-share:${token}`;
