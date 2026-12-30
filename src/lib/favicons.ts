import { del, get, keys, set } from 'idb-keyval'
import { getChromeApi } from './inbox'
import { getHostname } from './url'

export interface BrandIconPreset {
  key: string
  label: string
  color: string
  bg?: string
  domains: string[]
}

export const BRAND_ICON_PRESETS: BrandIconPreset[] = [
  { key: 'gmail', label: 'Gmail', color: '#EA4335', bg: '#ffffff', domains: ['mail.google.com', 'gmail.com'] },
  { key: 'gcalendar', label: 'Calendar', color: '#4285F4', bg: '#ffffff', domains: ['calendar.google.com'] },
  { key: 'gdrive', label: 'Drive', color: '#34A853', bg: '#ffffff', domains: ['drive.google.com'] },
  { key: 'youtube', label: 'YouTube', color: '#FF0000', bg: '#ffffff', domains: ['youtube.com', 'youtu.be'] },
  { key: 'notion', label: 'Notion', color: '#111111', bg: '#ffffff', domains: ['notion.so', 'notion.site'] },
  { key: 'github', label: 'GitHub', color: '#181717', bg: '#ffffff', domains: ['github.com'] },
  { key: 'figma', label: 'Figma', color: '#F24E1E', bg: '#1e1e1e', domains: ['figma.com'] },
  { key: 'spotify', label: 'Spotify', color: '#111111', bg: '#1ED760', domains: ['spotify.com', 'open.spotify.com'] },
  { key: 'stackoverflow', label: 'Stack Overflow', color: '#F58025', bg: '#ffffff', domains: ['stackoverflow.com'] },
  { key: 'wikipedia', label: 'Wikipedia', color: '#18181b', bg: '#ffffff', domains: ['wikipedia.org'] },
  { key: 'mdn', label: 'MDN Docs', color: '#ffffff', bg: '#1b1b1b', domains: ['developer.mozilla.org'] },
  { key: 'x', label: 'X', color: '#ffffff', bg: '#111111', domains: ['x.com', 'twitter.com'] },
  { key: 'reddit', label: 'Reddit', color: '#ffffff', bg: '#FF4500', domains: ['reddit.com'] },
  { key: 'discord', label: 'Discord', color: '#ffffff', bg: '#5865F2', domains: ['discord.com'] },
  { key: 'linear', label: 'Linear', color: '#ffffff', bg: '#222326', domains: ['linear.app'] },
  { key: 'vercel', label: 'Vercel', color: '#ffffff', bg: '#111111', domains: ['vercel.com'] },
  { key: 'telegram', label: 'Telegram', color: '#ffffff', bg: '#26A5E4', domains: ['web.telegram.org', 'telegram.org', 't.me'] },
]

// O(1) lookup maps built once at module load instead of scanning arrays per render
const PRESET_BY_KEY = new Map<string, BrandIconPreset>()
const KEY_BY_DOMAIN = new Map<string, string>()

for (const preset of BRAND_ICON_PRESETS) {
  PRESET_BY_KEY.set(preset.key, preset)
  for (const domain of preset.domains) {
    KEY_BY_DOMAIN.set(domain, preset.key)
  }
}

export function detectIconKey(url: string, explicitKey?: string): string | undefined {
  if (explicitKey) return explicitKey
  const host = getHostname(url).toLowerCase()
  const exact = KEY_BY_DOMAIN.get(host)
  if (exact) return exact
  // Check parent domain segments (e.g. "app.notion.so" -> "notion.so")
  let dot = host.indexOf('.')
  while (dot !== -1) {
    const parent = host.slice(dot + 1)
    const found = KEY_BY_DOMAIN.get(parent)
    if (found) return found
    dot = host.indexOf('.', dot + 1)
  }
  return undefined
}

export function getBrandPreset(key?: string): BrandIconPreset | undefined {
  if (!key) return undefined
  return PRESET_BY_KEY.get(key)
}

export function getMonogram(title: string, url: string): string {
  const source = title.trim() || getHostname(url)
  const clean = source.replace(/^www\./i, '').trim()
  return (clean[0] || '?').toUpperCase()
}

// ---------------------------------------------------------------------------
// Shared Offline Favicon Pipeline
// - Normalizes every fetched site logo once to a single 64x64 WebP (~1.5-4 KB,
//   16 KB decoded RGBA bitmap) shared by both Bookmarks and Dock.
// - Inside the Chrome extension, stores binaries in Cache API served from a
//   deterministic same-origin URL (/__dechrome_favicon__/<host>) so multiple
//   open New Tabs share one decoded bitmap in RAM/VRAM with zero base64 bloat.
// - Falls back to raw Blob storage in IndexedDB during local `vite dev`.
// ---------------------------------------------------------------------------

const FAVICON_CACHE_NAME = 'dechrome-favicons-v1'
const FAVICON_URL_PREFIX = '/__dechrome_favicon__/'
const FAVICON_META_KEY = 'dechrome-favicon-meta-v2'
const FAVICON_PRUNE_TS_KEY = 'dechrome-favicon-prune-ts-v1'
const PRUNE_INTERVAL_MS = 24 * 60 * 60 * 1000 // prune at most once per day
const LEGACY_META_KEY = 'dechrome-favicon-meta-v1'
const LEGACY_IDB_PREFIX = 'favicon:'
const DEV_BLOB_PREFIX = 'favicon-webp:'
const FAVICON_TARGET_SIZE = 64
const MAX_RAW_BYTES = 512 * 1024 // 512 KB download safety cap
const MAX_CACHED_ICONS = 200 // hard cap keeps cache well under ~1 MB
const RETRY_MISS_MS = 24 * 60 * 60 * 1000 // 24h backoff for unresolvable sites
const FETCH_TIMEOUT_MS = 4000

interface FaviconMetaEntry {
  status: 'ok' | 'miss'
  ts: number
}

type FaviconMetaMap = Record<string, FaviconMetaEntry>
type NormalizedIcon = { blob: Blob; rawMaxDim: number }
type FaviconListener = (host: string, src: string | null) => void

export interface FetchFaviconOptions {
  preferredIconUrl?: string
  force?: boolean
}

const IN_FLIGHT = new Map<string, Promise<string | null>>()
const DEV_OBJECT_URLS = new Map<string, string>()
const SHARED_URL_MEMO = new Map<string, string>()
const LISTENERS = new Set<FaviconListener>()

let metaCache: FaviconMetaMap | null = null
let metaSaveTimer: number | null = null
let sharedCachePromise: Promise<Cache> | null = null

function openSharedCache(): Promise<Cache> {
  if (!sharedCachePromise) {
    sharedCachePromise = caches.open(FAVICON_CACHE_NAME).catch((err) => {
      sharedCachePromise = null
      throw err
    })
  }
  return sharedCachePromise
}

function normalizeHost(pageUrl: string): string {
  return getHostname(pageUrl).toLowerCase().replace(/\.$/, '')
}

function getCachePath(host: string): string {
  return `${FAVICON_URL_PREFIX}${encodeURIComponent(host)}`
}

function canUseSharedCache(): boolean {
  return Boolean(
    getChromeApi()?.runtime?.getURL &&
      typeof window !== 'undefined' &&
      'caches' in window,
  )
}

function buildSharedUrl(host: string, version?: number): string | null {
  const getURL = getChromeApi()?.runtime?.getURL
  if (!getURL) return null
  const base = getURL(getCachePath(host))
  return version ? `${base}?v=${version}` : base
}

function emitUpdate(host: string, src: string | null): void {
  for (const listener of LISTENERS) {
    listener(host, src)
  }
}

export function subscribeFaviconUpdates(listener: FaviconListener): () => void {
  LISTENERS.add(listener)
  return () => {
    LISTENERS.delete(listener)
  }
}

/** Releases temporary dev object URLs and in-memory metadata when tab stays hidden. */
export function evictFaviconMemo(): void {
  metaCache = null
  SHARED_URL_MEMO.clear()
  for (const objectUrl of DEV_OBJECT_URLS.values()) {
    URL.revokeObjectURL(objectUrl)
  }
  DEV_OBJECT_URLS.clear()
}

async function readMeta(): Promise<FaviconMetaMap> {
  if (metaCache) return metaCache
  try {
    const stored = await get<FaviconMetaMap>(FAVICON_META_KEY)
    metaCache = stored && typeof stored === 'object' ? stored : {}
  } catch {
    metaCache = {}
  }
  return metaCache
}

function scheduleMetaWrite(): void {
  if (metaSaveTimer !== null) return
  metaSaveTimer = window.setTimeout(() => {
    metaSaveTimer = null
    if (!metaCache) return
    void set(FAVICON_META_KEY, metaCache).catch(() => {})
  }, 250)
}

async function updateMeta(host: string, entry: FaviconMetaEntry): Promise<void> {
  const meta = await readMeta()
  meta[host] = entry
  scheduleMetaWrite()
}

async function fetchBlobWithTimeout(url: string): Promise<Blob | null> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    const res = await fetch(url, { signal: controller.signal })
    if (!res.ok) return null
    const contentLength = Number(res.headers.get('content-length') || '0')
    if (contentLength > MAX_RAW_BYTES) return null
    const blob = await res.blob()
    if (!blob.size || blob.size > MAX_RAW_BYTES) return null
    return blob
  } catch {
    return null
  } finally {
    window.clearTimeout(timer)
  }
}

function drawFittedToCanvas(
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number,
): Promise<Blob | null> {
  const size = FAVICON_TARGET_SIZE
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return Promise.resolve(null)

  const scale = Math.min(size / srcWidth, size / srcHeight)
  const dw = Math.max(1, Math.round(srcWidth * scale))
  const dh = Math.max(1, Math.round(srcHeight * scale))
  const dx = Math.round((size - dw) / 2)
  const dy = Math.round((size - dh) / 2)

  ctx.clearRect(0, 0, size, size)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, dx, dy, dw, dh)

  return new Promise((resolve) => {
    canvas.toBlob(
      (webp) => {
        if (webp && webp.size > 0) {
          resolve(webp)
          return
        }
        canvas.toBlob((png) => resolve(png && png.size > 0 ? png : null), 'image/png')
      },
      'image/webp',
      0.85,
    )
  })
}

async function normalizeIconToWebp(blob: Blob): Promise<NormalizedIcon | null> {
  if (!blob.size || blob.size > MAX_RAW_BYTES) return null
  if (blob.type && !blob.type.startsWith('image/') && blob.type !== 'application/octet-stream') {
    return null
  }

  // Fast off-main-thread decode path for raster formats (PNG, WebP, JPG, ICO)
  if (!blob.type.includes('svg') && typeof createImageBitmap === 'function') {
    let bitmap: ImageBitmap | null = null
    try {
      bitmap = await createImageBitmap(blob)
      if (bitmap.width < 1 || bitmap.height < 1) return null
      const out = await drawFittedToCanvas(bitmap, bitmap.width, bitmap.height)
      if (!out) return null
      return { blob: out, rawMaxDim: Math.max(bitmap.width, bitmap.height) }
    } catch {
      // Fall through to <img> decoding below
    } finally {
      bitmap?.close()
    }
  }

  // Fallback for SVG or formats createImageBitmap declined
  const tempUrl = URL.createObjectURL(blob)
  try {
    const img = await new Promise<HTMLImageElement | null>((resolve) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => resolve(null)
      el.src = tempUrl
    })
    if (!img) return null
    const w = img.naturalWidth || FAVICON_TARGET_SIZE
    const h = img.naturalHeight || FAVICON_TARGET_SIZE
    if (w < 1 || h < 1) return null
    const out = await drawFittedToCanvas(img, w, h)
    if (!out) return null
    return { blob: out, rawMaxDim: Math.max(w, h) }
  } finally {
    URL.revokeObjectURL(tempUrl)
  }
}

async function storeNormalizedIcon(host: string, webpBlob: Blob): Promise<string | null> {
  const ts = Date.now()
  if (canUseSharedCache()) {
    try {
      const cache = await openSharedCache()
      await cache.put(
        getCachePath(host),
        new Response(webpBlob, {
          headers: {
            'Content-Type': webpBlob.type || 'image/webp',
            'Cache-Control': 'public, max-age=31536000, immutable',
          },
        }),
      )
      await updateMeta(host, { status: 'ok', ts })
      const url = buildSharedUrl(host, ts)
      if (url) SHARED_URL_MEMO.set(host, url)
      emitUpdate(host, url)
      return url
    } catch {
      // Fall through to IDB blob fallback
    }
  }

  try {
    await set(`${DEV_BLOB_PREFIX}${host}`, webpBlob)
    await updateMeta(host, { status: 'ok', ts })
    const prev = DEV_OBJECT_URLS.get(host)
    if (prev) URL.revokeObjectURL(prev)
    const objectUrl = URL.createObjectURL(webpBlob)
    DEV_OBJECT_URLS.set(host, objectUrl)
    emitUpdate(host, objectUrl)
    return objectUrl
  } catch {
    return null
  }
}

export async function getCachedFaviconUrl(pageUrl: string): Promise<string | null> {
  const host = normalizeHost(pageUrl)
  if (!host) return null

  if (canUseSharedCache()) {
    const memoized = SHARED_URL_MEMO.get(host)
    if (memoized) return memoized
    try {
      const cache = await openSharedCache()
      const match = await cache.match(getCachePath(host))
      if (match) {
        const meta = await readMeta()
        const sharedUrl = buildSharedUrl(host, meta[host]?.ts)
        if (sharedUrl) SHARED_URL_MEMO.set(host, sharedUrl)
        return sharedUrl
      }
    } catch {
      // Fall through
    }
  }

  const existingObj = DEV_OBJECT_URLS.get(host)
  if (existingObj) return existingObj

  try {
    const storedBlob = await get<Blob>(`${DEV_BLOB_PREFIX}${host}`)
    if (storedBlob instanceof Blob && storedBlob.size > 0) {
      const objectUrl = URL.createObjectURL(storedBlob)
      DEV_OBJECT_URLS.set(host, objectUrl)
      return objectUrl
    }
  } catch {
    // Ignore
  }

  return null
}

/**
 * Migrates any legacy base64 data URL (from older versions storing inline or
 * `favicon:<host>:<size>` strings in IndexedDB) into a single 64x64 WebP entry.
 */
export async function migrateLegacyFavicon(
  pageUrl: string,
  _size: number,
  dataUrl: string,
): Promise<void> {
  const host = normalizeHost(pageUrl)
  if (!host || !dataUrl.startsWith('data:image/')) return
  const already = await getCachedFaviconUrl(pageUrl)
  if (already) return
  try {
    const res = await fetch(dataUrl)
    const rawBlob = await res.blob()
    const normalized = await normalizeIconToWebp(rawBlob)
    if (normalized) {
      await storeNormalizedIcon(host, normalized.blob)
    }
  } catch {
    // Ignore corrupt legacy data
  }
}

/**
 * Resolves and caches a normalized 64x64 WebP logo for a site:
 *   1. Local Cache API (instant, offline, shared across all open New Tabs)
 *   2. Preferred URL (e.g. tab.favIconUrl captured during quick-save)
 *   3. Chrome MV3 local /_favicon/ endpoint (zero extra permissions)
 *   4. DuckDuckGo favicon endpoint when online (if earlier sources missed or < 32px)
 */
export async function fetchOfflineFavicon(
  pageUrl: string,
  options?: FetchFaviconOptions,
): Promise<string | null> {
  const host = normalizeHost(pageUrl)
  if (!host) return null

  const inflight = IN_FLIGHT.get(host)
  if (inflight) return inflight

  const task = (async (): Promise<string | null> => {
    const force = Boolean(options?.force)

    if (!force) {
      const cached = await getCachedFaviconUrl(pageUrl)
      if (cached) return cached

      const meta = await readMeta()
      const entry = meta[host]
      if (entry?.status === 'miss' && Date.now() - entry.ts < RETRY_MISS_MS) {
        return null
      }
    }

    let best: NormalizedIcon | null = null

    const fetchCandidate = async (candidateUrl: string): Promise<NormalizedIcon | null> => {
      const raw = await fetchBlobWithTimeout(candidateUrl)
      if (!raw) return null
      return normalizeIconToWebp(raw)
    }

    const consider = (candidate: NormalizedIcon | null): boolean => {
      if (!candidate) return false
      if (!best || candidate.rawMaxDim > best.rawMaxDim) {
        best = candidate
      }
      return best.rawMaxDim >= 32
    }

    const online = typeof navigator === 'undefined' ? true : navigator.onLine

    // 1. tab.favIconUrl captured during quick-save (when online)
    if (online && options?.preferredIconUrl && /^https?:/.test(options.preferredIconUrl)) {
      if (consider(await fetchCandidate(options.preferredIconUrl)) && best) {
        return storeNormalizedIcon(host, (best as NormalizedIcon).blob)
      }
    }

    // 2. Chrome MV3 local /_favicon/ endpoint (offline-capable, zero network)
    const getURL = getChromeApi()?.runtime?.getURL
    if (getURL) {
      try {
        const endpoint = new URL(getURL('/_favicon/'))
        endpoint.searchParams.set('pageUrl', pageUrl)
        endpoint.searchParams.set('size', String(FAVICON_TARGET_SIZE))
        if (consider(await fetchCandidate(endpoint.toString())) && best) {
          return storeNormalizedIcon(host, (best as NormalizedIcon).blob)
        }
      } catch {
        // Ignore malformed endpoint
      }
    }

    // 3. Single-host online fallback (DuckDuckGo) if missing or tiny (< 32px).
    // DuckDuckGo keys icons by exact host (e.g. www.awwwards.com vs awwwards.com),
    // so try raw host, normalized host, and the www. variant while storing once.
    if (online) {
      let rawHost = host
      try {
        rawHost = new URL(pageUrl).hostname.toLowerCase().replace(/\.$/, '')
      } catch {
        // Keep normalized host
      }
      const altHost = host.startsWith('www.') ? host.slice(4) : `www.${host}`
      const ddgHosts = Array.from(new Set([rawHost, host, altHost].filter(Boolean)))
      for (const ddgHost of ddgHosts) {
        const ddgUrl = `https://icons.duckduckgo.com/ip3/${encodeURIComponent(ddgHost)}.ico`
        if (consider(await fetchCandidate(ddgUrl))) break
      }
    }

    if (best) {
      return storeNormalizedIcon(host, (best as NormalizedIcon).blob)
    }

    // Only back off when online so icons added offline retry immediately on reconnect
    if (online) {
      await updateMeta(host, { status: 'miss', ts: Date.now() })
    }
    return null
  })().finally(() => {
    IN_FLIGHT.delete(host)
  })

  IN_FLIGHT.set(host, task)
  return task
}

/**
 * Fetches missing icons for a list of URLs with low concurrency (e.g. on reconnect).
 */
export async function ensureFaviconsForUrls(urls: string[]): Promise<void> {
  const uniqueHosts = new Map<string, string>()
  for (const url of urls) {
    if (detectIconKey(url)) continue
    const host = normalizeHost(url)
    if (host && !uniqueHosts.has(host)) {
      uniqueHosts.set(host, url)
    }
  }
  const queue = Array.from(uniqueHosts.values())
  const workerCount = Math.min(3, queue.length)
  const workers = Array.from({ length: workerCount }, async () => {
    while (queue.length > 0) {
      const next = queue.shift()
      if (!next) break
      await fetchOfflineFavicon(next, { force: false })
    }
  })
  await Promise.all(workers)
}

/**
 * Removes cached favicons that are no longer referenced by any Bookmark or Dock item,
 * enforces the MAX_CACHED_ICONS cap (evicting oldest entries), and migrates/cleans
 * legacy `favicon:<host>:<size>` IndexedDB keys left from older builds.
 */
export async function pruneFaviconCache(activeUrls: string[], force = false): Promise<void> {
  if (!force && typeof window !== 'undefined') {
    try {
      const lastRun = Number(window.localStorage.getItem(FAVICON_PRUNE_TS_KEY) || '0')
      if (lastRun > 0 && Date.now() - lastRun < PRUNE_INTERVAL_MS) return
      window.localStorage.setItem(FAVICON_PRUNE_TS_KEY, String(Date.now()))
    } catch {
      // Ignore storage access errors
    }
  }

  const activeHosts = new Set<string>()
  for (const url of activeUrls) {
    if (detectIconKey(url)) continue
    const host = normalizeHost(url)
    if (host) activeHosts.add(host)
  }

  const meta = await readMeta()
  let metaDirty = false

  // Remove orphaned entries from shared Cache API + enforce hard count cap in parallel
  if (canUseSharedCache()) {
    try {
      const cache = await openSharedCache()
      const requests = await cache.keys()
      const kept: Array<{ host: string; request: Request; ts: number }> = []
      const deleteTasks: Promise<boolean>[] = []

      for (const req of requests) {
        const pathname = new URL(req.url).pathname
        if (!pathname.startsWith(FAVICON_URL_PREFIX)) continue
        const host = decodeURIComponent(pathname.slice(FAVICON_URL_PREFIX.length))
        if (!activeHosts.has(host)) {
          deleteTasks.push(cache.delete(req))
          SHARED_URL_MEMO.delete(host)
          if (host in meta) {
            delete meta[host]
            metaDirty = true
          }
          continue
        }
        kept.push({ host, request: req, ts: meta[host]?.ts ?? 0 })
      }

      if (kept.length > MAX_CACHED_ICONS) {
        kept.sort((a, b) => a.ts - b.ts)
        const evictCount = kept.length - MAX_CACHED_ICONS
        for (let i = 0; i < evictCount; i++) {
          deleteTasks.push(cache.delete(kept[i].request))
          SHARED_URL_MEMO.delete(kept[i].host)
          delete meta[kept[i].host]
          metaDirty = true
        }
      }

      if (deleteTasks.length > 0) {
        await Promise.all(deleteTasks)
      }
    } catch {
      // Ignore cache API errors
    }
  }

  // Drop stale miss records for deleted hosts
  for (const host of Object.keys(meta)) {
    if (!activeHosts.has(host)) {
      delete meta[host]
      metaDirty = true
    }
  }

  if (metaDirty) {
    scheduleMetaWrite()
  }

  // Clean up orphaned dev blob entries & legacy base64 IDB keys in parallel
  try {
    const allKeys = await keys()
    const idbTasks: Promise<void>[] = []
    for (const key of allKeys) {
      if (typeof key !== 'string') continue
      if (key === LEGACY_META_KEY) {
        idbTasks.push(del(key))
        continue
      }
      if (key.startsWith(DEV_BLOB_PREFIX)) {
        const host = key.slice(DEV_BLOB_PREFIX.length)
        if (!activeHosts.has(host)) {
          idbTasks.push(del(key))
          const obj = DEV_OBJECT_URLS.get(host)
          if (obj) {
            URL.revokeObjectURL(obj)
            DEV_OBJECT_URLS.delete(host)
          }
        }
      } else if (key.startsWith(LEGACY_IDB_PREFIX)) {
        idbTasks.push(
          (async () => {
            const raw = await get<string>(key)
            const parts = key.split(':')
            const host = parts.slice(1, -1).join(':')
            if (typeof raw === 'string' && raw.startsWith('data:image/') && activeHosts.has(host)) {
              await migrateLegacyFavicon(`https://${host}`, 64, raw)
            }
            await del(key)
          })(),
        )
      }
    }
    if (idbTasks.length > 0) {
      await Promise.all(idbTasks)
    }
  } catch {
    // Ignore IDB errors
  }
}
