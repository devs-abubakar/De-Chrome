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

export function detectIconKey(url: string, explicitKey?: string): string | undefined {
  if (explicitKey) return explicitKey
  const host = getHostname(url).toLowerCase()
  const match = BRAND_ICON_PRESETS.find((preset) =>
    preset.domains.some((d) => host === d || host.endsWith(`.${d}`)),
  )
  return match?.key
}

export function getBrandPreset(key?: string): BrandIconPreset | undefined {
  if (!key) return undefined
  return BRAND_ICON_PRESETS.find((p) => p.key === key)
}

/**
 * Fetches Chrome MV3's local _favicon endpoint and returns a compact base64 data URL
 * so custom bookmark icons keep working offline after the first load.
 */
export async function fetchOfflineFavicon(pageUrl: string, size = 64): Promise<string | null> {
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
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader()
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null)
      reader.onerror = () => resolve(null)
      reader.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}

export function getMonogram(title: string, url: string): string {
  const source = title.trim() || getHostname(url)
  const clean = source.replace(/^www\./i, '').trim()
  return (clean[0] || '?').toUpperCase()
}
