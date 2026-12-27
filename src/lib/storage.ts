import { del, get, set } from 'idb-keyval'
import type { StateStorage } from 'zustand/middleware'

/**
 * Async IndexedDB storage adapter for Zustand persist.
 * Stores all state offline without localStorage's ~5 MB synchronous limit.
 */
export const idbStateStorage: StateStorage = {
  getItem: async (name: string): Promise<string | null> => {
    const value = await get<string>(name)
    return value ?? null
  },
  setItem: async (name: string, value: string): Promise<void> => {
    await set(name, value)
  },
  removeItem: async (name: string): Promise<void> => {
    await del(name)
  },
}

/**
 * Stores binary image assets (wallpapers, avatars) as raw Blobs in
 * dedicated IndexedDB keys so normal state updates never rewrite them.
 */
export async function saveBlobAsset(key: string, blob: Blob): Promise<void> {
  await set(key, blob)
}

export async function loadBlobAsset(key: string): Promise<Blob | null> {
  const value = await get<Blob>(key)
  return value instanceof Blob ? value : null
}

export async function deleteBlobAsset(key: string): Promise<void> {
  await del(key)
}
