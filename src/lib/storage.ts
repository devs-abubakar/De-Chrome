import { del, get, set } from 'idb-keyval'
import type { StateStorage } from 'zustand/middleware'

const PERSIST_DEBOUNCE_MS = 250

const pendingWrites = new Map<string, string>()
let flushTimer: number | null = null
let lifecycleBound = false

function flushPendingWrites(): void {
  if (flushTimer !== null) {
    window.clearTimeout(flushTimer)
    flushTimer = null
  }
  if (pendingWrites.size === 0) return
  const entries = Array.from(pendingWrites.entries())
  pendingWrites.clear()
  for (const [key, value] of entries) {
    void set(key, value).catch(() => {})
  }
}

function bindFlushListeners(): void {
  if (lifecycleBound || typeof window === 'undefined') return
  lifecycleBound = true
  window.addEventListener('pagehide', flushPendingWrites)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flushPendingWrites()
  })
}

/**
 * Async IndexedDB storage adapter for Zustand persist.
 * Coalesces rapid mutations with a 250ms debounce and flushes synchronously
 * on tab hide / close so drags and toggles never rewrite the full state blob
 * on every single interaction.
 */
export const idbStateStorage: StateStorage = {
  getItem: async (name: string): Promise<string | null> => {
    const pending = pendingWrites.get(name)
    if (pending !== undefined) return pending
    const value = await get<string>(name)
    return value ?? null
  },
  setItem: async (name: string, value: string): Promise<void> => {
    bindFlushListeners()
    pendingWrites.set(name, value)
    if (flushTimer !== null) return
    flushTimer = window.setTimeout(flushPendingWrites, PERSIST_DEBOUNCE_MS)
  },
  removeItem: async (name: string): Promise<void> => {
    pendingWrites.delete(name)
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
