import { get, set } from 'idb-keyval'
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

const FAVICON_MEMO = new Map<string, string>()

/** Frees in-memory base64 favicon strings when a tab stays hidden in the background. */
export function evictFaviconMemo(): void {
  FAVICON_MEMO.clear()
}

export async function migrateLegacyFavicon(
  pageUrl: string,
  size: number,
  dataUrl: string,
): Promise<void> {
  const host = getHostname(pageUrl).toLowerCase()
  const idbKey = `favicon:${host}:${size}`
  try {
    await set(idbKey, dataUrl)
  } catch {
    // Ignore
  }
}

/**
 * Fetches Chrome MV3's local _favicon endpoint and stores it in its own
 * IndexedDB key (not inside the main Zustand JSON blob) so normal state
 * updates never re-serialize base64 icon strings.
 */
export async function fetchOfflineFavicon(pageUrl: string, size = 64): Promise<string | null> {
  const host = getHostname(pageUrl).toLowerCase()
  const idbKey = `favicon:${host}:${size}`
  const memo = FAVICON_MEMO.get(idbKey)
  if (memo) return memo

  try {
    const stored = await get<string>(idbKey)
    if (stored) {
      FAVICON_MEMO.set(idbKey, stored)
      return stored
    }
  } catch {
    // Fall through to live fetch
  }

  const getURL = getChromeApi()?.runtime?.getURL
  if (!getURL) return null
  try {
    const endpoint = new URL(getURL('/_favicon/'))
    endpoint.searchParams.set('pageUrl', pageUrl)
    endpoint.searchParams.set('size', String(size))
    const res = await fetch(endpoint.toString())
    if (!res.ok) return null
    const blob = await res.blob()
    if (!blob.size) return null
    const dataUrl = await new Promise<string | null>((resolve) => {
      const reader = new FileReader()
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null)
      reader.onerror = () => resolve(null)
      reader.readAsDataURL(blob)
    })
    if (dataUrl) {
      FAVICON_MEMO.set(idbKey, dataUrl)
      void set(idbKey, dataUrl).catch(() => {})
    }
    return dataUrl
  } catch {
    return null
  }
}

export function getMonogram(title: string, url: string): string {
  const source = title.trim() || getHostname(url)
  const clean = source.replace(/^www\./i, '').trim()
  return (clean[0] || '?').toUpperCase()
}
