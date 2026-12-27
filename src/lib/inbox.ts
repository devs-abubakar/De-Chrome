import type { QuickSaveEntry } from '../types'

interface ChromeLike {
  storage?: {
    local?: {
      get: (key: string) => Promise<Record<string, unknown>>
      set: (items: Record<string, unknown>) => Promise<void>
      onChanged?: {
        addListener: (fn: (changes: Record<string, { newValue?: unknown }>) => void) => void
        removeListener: (fn: (changes: Record<string, { newValue?: unknown }>) => void) => void
      }
    }
  }
  runtime?: {
    getURL?: (path: string) => string
  }
}

export function getChromeApi(): ChromeLike | null {
  const maybeChrome = (globalThis as { chrome?: ChromeLike }).chrome
  return maybeChrome ?? null
}

/**
 * Drains the quick-save inbox written by public/background.js (Alt+Shift+B or toolbar click).
 */
export async function drainQuickSaveInbox(): Promise<QuickSaveEntry[]> {
  const local = getChromeApi()?.storage?.local
  if (!local) return []
  try {
    const result = await local.get('inbox')
    const raw = result?.inbox
    if (!Array.isArray(raw) || raw.length === 0) return []
    const valid = raw.filter(
      (item): item is QuickSaveEntry =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as QuickSaveEntry).url === 'string' &&
        typeof (item as QuickSaveEntry).title === 'string',
    )
    if (valid.length > 0) {
      await local.set({ inbox: [] })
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
    const next = changes.inbox?.newValue
    if (Array.isArray(next) && next.length > 0) {
      onNewEntries()
    }
  }
  onChanged.addListener(handler)
  return () => onChanged.removeListener(handler)
}
