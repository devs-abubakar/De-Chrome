import { normalizeUrlKey } from './url'
import type {
  DashboardPage,
  PageMetaEntry,
  PendingPickerPayload,
  QuickSaveEntry,
  QuickSaveTarget,
} from '../types'

const INBOX_KEY = 'inbox'
const PAGE_NAMES_KEY = 'pageNames'
const PAGE_URLS_KEY = 'pageUrls'
const PAGE_META_KEY = 'pageMeta' // legacy fallback read only
const ACTIVE_PAGE_KEY = 'activePageId'
const PENDING_PICKER_KEY = 'pendingPicker'

let lastPageNamesSig: string | null = null
let lastActivePageSynced: string | null = null

interface ChromeLike {
  storage?: {
    local?: {
      get: (keys: string | string[]) => Promise<Record<string, unknown>>
      set: (items: Record<string, unknown>) => Promise<void>
      remove?: (keys: string | string[]) => Promise<void>
      onChanged?: {
        addListener: (fn: (changes: Record<string, { newValue?: unknown }>) => void) => void
        removeListener: (fn: (changes: Record<string, { newValue?: unknown }>) => void) => void
      }
    }
  }
  runtime?: {
    getURL?: (path: string) => string
    sendMessage?: (message: unknown) => Promise<unknown> | void
  }
  identity?: {
    getProfileUserInfo?: (
      options: { accountStatus: 'ANY' | 'SYNC' },
      callback: (userInfo: { email: string; id: string }) => void,
    ) => void
  }
}

export function getChromeApi(): ChromeLike | null {
  const maybeChrome = (globalThis as { chrome?: ChromeLike }).chrome
  return maybeChrome ?? null
}

/**
 * Reads the signed-in Chrome profile email/id silently (no login prompt).
 * Returns null outside the extension or if no account is attached.
 */
export function getChromeProfileEmail(): Promise<string | null> {
  return new Promise((resolve) => {
    const getInfo = getChromeApi()?.identity?.getProfileUserInfo
    if (!getInfo) {
      resolve(null)
      return
    }
    try {
      getInfo({ accountStatus: 'ANY' }, (info) => {
        const email = info?.email?.trim()
        resolve(email || null)
      })
    } catch {
      resolve(null)
    }
  })
}

function sanitizeTargets(raw: unknown): QuickSaveTarget[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const valid = raw.filter((t): t is QuickSaveTarget => t === 'bookmark' || t === 'dock')
  return valid.length > 0 ? Array.from(new Set(valid)) : undefined
}

function sanitizePageIds(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const valid = raw.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
  return valid.length > 0 ? Array.from(new Set(valid)) : undefined
}

function sanitizeInboxEntries(raw: unknown): QuickSaveEntry[] {
  if (!Array.isArray(raw)) return []
  const result: QuickSaveEntry[] = []
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue
    const candidate = item as Partial<QuickSaveEntry>
    if (typeof candidate.url !== 'string' || typeof candidate.title !== 'string') continue
    const targets = sanitizeTargets(candidate.targets)
    const pageIds = sanitizePageIds(candidate.pageIds)
    result.push({
      url: candidate.url,
      title: candidate.title,
      savedAt: typeof candidate.savedAt === 'number' ? candidate.savedAt : Date.now(),
      ...(typeof candidate.favIconUrl === 'string' ? { favIconUrl: candidate.favIconUrl } : {}),
      ...(targets ? { targets } : {}),
      ...(pageIds ? { pageIds } : {}),
    })
  }
  return result
}

function sanitizePageMeta(raw: unknown): PageMetaEntry[] {
  if (!Array.isArray(raw)) return []
  const result: PageMetaEntry[] = []
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue
    const p = item as Partial<PageMetaEntry>
    if (typeof p.id !== 'string' || !p.id) continue
    result.push({
      id: p.id,
      name: typeof p.name === 'string' && p.name.trim() ? p.name.trim() : 'Page',
      bookmarkUrls: Array.isArray(p.bookmarkUrls)
        ? p.bookmarkUrls.filter((u): u is string => typeof u === 'string')
        : [],
      dockUrls: Array.isArray(p.dockUrls)
        ? p.dockUrls.filter((u): u is string => typeof u === 'string')
        : [],
    })
  }
  return result
}

/**
 * Mirrors lightweight page metadata to chrome.storage.local split into two keys:
 * - `pageNames` ({ id, name }[]) — written ONLY when page IDs/names change so the
 *   background service worker doesn't wake up on every bookmark/dock edit.
 * - `pageUrls` (Record<pageId, { bookmarkUrls, dockUrls }>) — used for duplicate checks.
 */
export async function syncPageMetaToStorage(
  pages: DashboardPage[],
  activePageId: string,
): Promise<void> {
  const local = getChromeApi()?.storage?.local
  if (!local) return
  try {
    const pageNames = pages.map((p) => ({ id: p.id, name: p.name }))
    const namesSig = pageNames.map((p) => `${p.id}\0${p.name}`).join('\n')
    const pageUrls: Record<string, { bookmarkUrls: string[]; dockUrls: string[] }> = {}
    for (const page of pages) {
      pageUrls[page.id] = {
        bookmarkUrls: Array.from(new Set(page.bookmarks.map((b) => normalizeUrlKey(b.url)))),
        dockUrls: Array.from(new Set(page.dockItems.map((d) => normalizeUrlKey(d.url)))),
      }
    }

    const payload: Record<string, unknown> = { [PAGE_URLS_KEY]: pageUrls }
    if (namesSig !== lastPageNamesSig) {
      payload[PAGE_NAMES_KEY] = pageNames
      lastPageNamesSig = namesSig
    }
    if (activePageId !== lastActivePageSynced) {
      payload[ACTIVE_PAGE_KEY] = activePageId
      lastActivePageSynced = activePageId
    }
    await local.set(payload)
  } catch {
    // Ignore storage write errors
  }
}

export async function readPageMetaFromStorage(): Promise<{
  pages: PageMetaEntry[]
  activePageId: string | null
  queuedInbox: QuickSaveEntry[]
}> {
  const local = getChromeApi()?.storage?.local
  if (!local) return { pages: [], activePageId: null, queuedInbox: [] }
  try {
    const result = await local.get([
      PAGE_NAMES_KEY,
      PAGE_URLS_KEY,
      PAGE_META_KEY,
      ACTIVE_PAGE_KEY,
      INBOX_KEY,
    ])
    const activePageId =
      typeof result?.[ACTIVE_PAGE_KEY] === 'string' ? (result[ACTIVE_PAGE_KEY] as string) : null
    const queuedInbox = sanitizeInboxEntries(result?.[INBOX_KEY])

    const rawNames = Array.isArray(result?.[PAGE_NAMES_KEY]) ? result[PAGE_NAMES_KEY] : null
    const rawUrls =
      result?.[PAGE_URLS_KEY] && typeof result[PAGE_URLS_KEY] === 'object'
        ? (result[PAGE_URLS_KEY] as Record<string, { bookmarkUrls?: unknown; dockUrls?: unknown }>)
        : null

    let pages: PageMetaEntry[]
    if (rawNames && rawNames.length > 0) {
      pages = rawNames
        .filter((p): p is { id: string; name?: string } => typeof p === 'object' && p !== null && typeof (p as { id?: unknown }).id === 'string')
        .map((p) => {
          const urls = rawUrls?.[p.id]
          return {
            id: p.id,
            name: typeof p.name === 'string' && p.name.trim() ? p.name.trim() : 'Page',
            bookmarkUrls: Array.isArray(urls?.bookmarkUrls)
              ? urls.bookmarkUrls.filter((u): u is string => typeof u === 'string')
              : [],
            dockUrls: Array.isArray(urls?.dockUrls)
              ? urls.dockUrls.filter((u): u is string => typeof u === 'string')
              : [],
          }
        })
    } else {
      pages = sanitizePageMeta(result?.[PAGE_META_KEY])
    }

    return { pages, activePageId, queuedInbox }
  } catch {
    return { pages: [], activePageId: null, queuedInbox: [] }
  }
}

export async function readPendingPicker(): Promise<PendingPickerPayload | null> {
  const local = getChromeApi()?.storage?.local
  if (!local) return null
  try {
    const result = await local.get(PENDING_PICKER_KEY)
    const raw = result?.[PENDING_PICKER_KEY]
    if (typeof raw !== 'object' || raw === null) return null
    const candidate = raw as Partial<PendingPickerPayload>
    if (typeof candidate.url !== 'string' || !/^https?:/i.test(candidate.url)) return null
    const defaultTargets = sanitizeTargets(candidate.defaultTargets) ?? ['bookmark']
    return {
      url: candidate.url,
      title:
        typeof candidate.title === 'string' && candidate.title.trim()
          ? candidate.title.trim()
          : candidate.url,
      ...(typeof candidate.favIconUrl === 'string' ? { favIconUrl: candidate.favIconUrl } : {}),
      defaultTargets,
      createdAt: typeof candidate.createdAt === 'number' ? candidate.createdAt : Date.now(),
    }
  } catch {
    return null
  }
}

export async function clearPendingPicker(): Promise<void> {
  const local = getChromeApi()?.storage?.local
  if (!local) return
  try {
    if (local.remove) {
      await local.remove(PENDING_PICKER_KEY)
    } else {
      await local.set({ [PENDING_PICKER_KEY]: null })
    }
  } catch {
    // Ignore storage remove errors
  }
}

export async function enqueueQuickSaveEntry(entry: QuickSaveEntry): Promise<boolean> {
  const local = getChromeApi()?.storage?.local
  if (!local) return false
  try {
    const result = await local.get(INBOX_KEY)
    const inbox = sanitizeInboxEntries(result?.[INBOX_KEY])
    inbox.push(entry)
    await local.set({ [INBOX_KEY]: inbox })
    return true
  } catch {
    return false
  }
}

export function flashExtensionBadge(text: string, color?: string): void {
  const sendMessage = getChromeApi()?.runtime?.sendMessage
  if (!sendMessage) return
  try {
    const maybePromise = sendMessage({ type: 'dechrome-badge', text, color })
    if (maybePromise && typeof (maybePromise as Promise<unknown>).catch === 'function') {
      void (maybePromise as Promise<unknown>).catch(() => {})
    }
  } catch {
    // Ignore if service worker is unavailable
  }
}

/**
 * Drains the quick-save inbox written by public/background.js (Alt+Shift+B,
 * toolbar click, right-click context menus, or multi-page picker).
 */
export async function drainQuickSaveInbox(): Promise<QuickSaveEntry[]> {
  const local = getChromeApi()?.storage?.local
  if (!local) return []
  try {
    const result = await local.get(INBOX_KEY)
    const valid = sanitizeInboxEntries(result?.[INBOX_KEY])
    if (valid.length > 0) {
      await local.set({ [INBOX_KEY]: [] })
    }
    return valid
  } catch {
    return []
  }
}

export function subscribeToQuickSaveInbox(onNewEntries: () => void): () => void {
  const onChanged = getChromeApi()?.storage?.local?.onChanged
  if (!onChanged) return () => {}
  const handler = (changes: Record<string, { newValue?: unknown }>) => {
    const next = changes[INBOX_KEY]?.newValue
    if (Array.isArray(next) && next.length > 0) {
      onNewEntries()
    }
  }
  onChanged.addListener(handler)
  return () => onChanged.removeListener(handler)
}
