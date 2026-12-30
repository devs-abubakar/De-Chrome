import type { SearchEngine } from '../types'

export function normalizeUrl(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed)
      return parsed.toString()
    } catch {
      return null
    }
  }
  if (/^[\w-]+(\.[\w-]+)+/.test(trimmed) && !/\s/.test(trimmed)) {
    try {
      return new URL(`https://${trimmed}`).toString()
    } catch {
      return null
    }
  }
  return null
}

export function getHostname(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./i, '')
  } catch {
    return rawUrl
  }
}

export function normalizeUrlKey(raw: string): string {
  return raw.trim().replace(/\/+$/, '').toLowerCase()
}

export function looksLikeUrl(input: string): boolean {
  const trimmed = input.trim()
  if (!trimmed || /\s/.test(trimmed)) return false
  return /^https?:\/\//i.test(trimmed) || /^[\w-]+(\.[\w-]+)+(\/\S*)?$/i.test(trimmed)
}

export function buildSearchUrl(query: string, engine: SearchEngine): string {
  const encoded = encodeURIComponent(query.trim())
  switch (engine) {
    case 'duckduckgo':
      return `https://duckduckgo.com/?q=${encoded}`
    case 'brave':
      return `https://search.brave.com/search?q=${encoded}`
    case 'google':
    default:
      return `https://www.google.com/search?q=${encoded}`
  }
}

export const SEARCH_ENGINE_LABELS: Record<SearchEngine, string> = {
  google: 'Google',
  duckduckgo: 'DuckDuckGo',
  brave: 'Brave',
}
