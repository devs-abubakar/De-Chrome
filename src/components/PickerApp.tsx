import { useEffect, useMemo, useState } from 'react'
import {
  BookmarkSimple,
  Check,
  Globe,
  PushPin,
  X,
} from '@phosphor-icons/react'
import {
  clearPendingPicker,
  enqueueQuickSaveEntry,
  flashExtensionBadge,
  getChromeApi,
  readPageMetaFromStorage,
  readPendingPicker,
} from '../lib/inbox'
import { getHostname, normalizeUrlKey } from '../lib/url'
import type {
  PageMetaEntry,
  PendingPickerPayload,
  QuickSaveEntry,
  QuickSaveTarget,
} from '../types'

interface PageMembership {
  inBookmarks: boolean
  inDock: boolean
}

function computeMembership(
  urlKey: string,
  page: PageMetaEntry,
  queuedInbox: QuickSaveEntry[],
  activePageId: string | null,
): PageMembership {
  let inBookmarks = page.bookmarkUrls.some((u) => normalizeUrlKey(u) === urlKey)
  let inDock = page.dockUrls.some((u) => normalizeUrlKey(u) === urlKey)

  for (const entry of queuedInbox) {
    if (normalizeUrlKey(entry.url) !== urlKey) continue
    const targets = entry.targets && entry.targets.length > 0 ? entry.targets : ['bookmark']
    const pageIds =
      entry.pageIds && entry.pageIds.length > 0
        ? entry.pageIds
        : activePageId
          ? [activePageId]
          : []
    if (!pageIds.includes(page.id)) continue
    if (targets.includes('bookmark')) inBookmarks = true
    if (targets.includes('dock')) inDock = true
  }

  return { inBookmarks, inDock }
}

export function PickerApp() {
  const [loading, setLoading] = useState(true)
  const [pending, setPending] = useState<PendingPickerPayload | null>(null)
  const [pages, setPages] = useState<PageMetaEntry[]>([])
  const [activePageId, setActivePageId] = useState<string | null>(null)
  const [queuedInbox, setQueuedInbox] = useState<QuickSaveEntry[]>([])
  const [title, setTitle] = useState('')
  const [targets, setTargets] = useState<QuickSaveTarget[]>(['bookmark'])
  const [selectedPageIds, setSelectedPageIds] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [faviconFailed, setFaviconFailed] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      const [pickerData, meta] = await Promise.all([
        readPendingPicker(),
        readPageMetaFromStorage(),
      ])
      if (cancelled) return

      const fallbackPages: PageMetaEntry[] =
        meta.pages.length > 0
          ? meta.pages
          : [{ id: meta.activePageId || 'page-home', name: 'Home', bookmarkUrls: [], dockUrls: [] }]

      setPages(fallbackPages)
      setActivePageId(meta.activePageId ?? fallbackPages[0].id)
      setQueuedInbox(meta.queuedInbox)

      if (pickerData) {
        const defaultTargets =
          pickerData.defaultTargets.length > 0 ? pickerData.defaultTargets : (['bookmark'] as QuickSaveTarget[])
        const urlKey = normalizeUrlKey(pickerData.url)
        const initialActive =
          fallbackPages.find((p) => p.id === meta.activePageId) ?? fallbackPages[0]
        const activeMem = computeMembership(urlKey, initialActive, meta.queuedInbox, meta.activePageId)
        const activeFullySaved = defaultTargets.every((t) =>
          t === 'bookmark' ? activeMem.inBookmarks : activeMem.inDock,
        )

        setPending(pickerData)
        setTitle(pickerData.title)
        setTargets(defaultTargets)
        setSelectedPageIds(activeFullySaved ? [] : [initialActive.id])
      }

      setLoading(false)
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        void clearPendingPicker().finally(() => window.close())
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const urlKey = pending ? normalizeUrlKey(pending.url) : ''

  const membershipByPage = useMemo(() => {
    const map = new Map<string, PageMembership>()
    if (!urlKey) return map
    for (const page of pages) {
      map.set(page.id, computeMembership(urlKey, page, queuedInbox, activePageId))
    }
    return map
  }, [urlKey, pages, queuedInbox, activePageId])

  const selectablePages = useMemo(() => {
    if (targets.length === 0) return []
    return pages.filter((page) => {
      const mem = membershipByPage.get(page.id)
      if (!mem) return true
      return targets.some((t) => (t === 'bookmark' ? !mem.inBookmarks : !mem.inDock))
    })
  }, [pages, targets, membershipByPage])

  const allSelectableChecked =
    selectablePages.length > 0 &&
    selectablePages.every((page) => selectedPageIds.includes(page.id))

  const newAdditionsCount = useMemo(() => {
    if (targets.length === 0) return 0
    let count = 0
    for (const pageId of selectedPageIds) {
      const mem = membershipByPage.get(pageId)
      for (const target of targets) {
        const exists = mem ? (target === 'bookmark' ? mem.inBookmarks : mem.inDock) : false
        if (!exists) count++
      }
    }
    return count
  }, [selectedPageIds, targets, membershipByPage])

  const toggleTarget = (target: QuickSaveTarget) => {
    setTargets((prev) =>
      prev.includes(target) ? prev.filter((t) => t !== target) : [...prev, target],
    )
    setError(null)
  }

  const togglePage = (pageId: string) => {
    setSelectedPageIds((prev) =>
      prev.includes(pageId) ? prev.filter((id) => id !== pageId) : [...prev, pageId],
    )
    setError(null)
  }

  const handleToggleAll = () => {
    if (allSelectableChecked) {
      setSelectedPageIds([])
    } else {
      setSelectedPageIds(selectablePages.map((p) => p.id))
    }
    setError(null)
  }

  const handleCancel = () => {
    void clearPendingPicker().finally(() => window.close())
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!pending || saving) return

    if (targets.length === 0) {
      setError('Select Bookmarks, Dock, or both.')
      return
    }

    const effectivePageIds = selectedPageIds.filter((pageId) => {
      const mem = membershipByPage.get(pageId)
      return targets.some((t) => {
        if (!mem) return true
        return t === 'bookmark' ? !mem.inBookmarks : !mem.inDock
      })
    })

    if (effectivePageIds.length === 0) {
      setError('Choose at least one page where this site is not already saved.')
      return
    }

    setSaving(true)
    const ok = await enqueueQuickSaveEntry({
      url: pending.url,
      title: title.trim() || getHostname(pending.url),
      savedAt: Date.now(),
      targets,
      pageIds: effectivePageIds,
    })

    if (!ok) {
      setSaving(false)
      setError('Could not save right now. Please try again.')
      return
    }

    await clearPendingPicker()
    flashExtensionBadge('✓', '#16a34a')
    window.close()
  }

  if (loading) {
    return (
      <div
        className="flex min-h-[100dvh] items-center justify-center p-4 text-xs"
        style={{ backgroundColor: 'var(--surface-solid)', color: 'var(--text-muted)' }}
      >
        Loading…
      </div>
    )
  }

  if (!pending) {
    return (
      <div
        className="flex min-h-[100dvh] flex-col items-center justify-center gap-3 p-6 text-center"
        style={{ backgroundColor: 'var(--surface-solid)', color: 'var(--text-primary)' }}
      >
        <p className="text-sm font-medium">No site selected</p>
        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
          Right-click any webpage or link and pick &ldquo;Add to ReChrome&rdquo;.
        </p>
        <button
          type="button"
          onClick={() => window.close()}
          className="glass-subcard mt-1 cursor-pointer rounded-xl px-4 py-2 text-xs font-medium"
          style={{ color: 'var(--text-primary)' }}
        >
          Close
        </button>
      </div>
    )
  }

  const host = getHostname(pending.url)
  const chromeGetUrl = getChromeApi()?.runtime?.getURL
  const localFaviconUrl = chromeGetUrl
    ? `${chromeGetUrl('/_favicon/')}?pageUrl=${encodeURIComponent(pending.url)}&size=64`
    : null

  return (
    <form
      onSubmit={handleSave}
      className="flex min-h-[100dvh] flex-col gap-4 p-4"
      style={{ backgroundColor: 'var(--surface-solid)', color: 'var(--text-primary)' }}
    >
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <BookmarkSimple size={17} weight="fill" style={{ color: 'var(--primary)' }} />
          <h1 className="text-sm font-semibold tracking-[-0.01em]">Add to ReChrome</h1>
        </div>
        <button
          type="button"
          onClick={handleCancel}
          aria-label="Close"
          className="cursor-pointer rounded-lg p-1 opacity-65 transition hover:bg-[var(--hover-overlay)] hover:opacity-100"
          style={{ color: 'var(--text-primary)' }}
        >
          <X size={15} />
        </button>
      </div>

      {/* Site Preview + Title */}
      <div className="glass-subcard flex flex-col gap-2 rounded-2xl p-3">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border"
            style={{
              backgroundColor: 'var(--surface-card)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            {localFaviconUrl && !faviconFailed ? (
              <img
                src={localFaviconUrl}
                alt=""
                className="h-5 w-5 object-contain"
                onError={() => setFaviconFailed(true)}
              />
            ) : (
              <Globe size={16} style={{ color: 'var(--text-muted)' }} />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={host}
              aria-label="Site title"
              className="glass-input w-full rounded-lg px-2.5 py-1.5 text-xs font-medium"
            />
          </div>
        </div>
        <p className="truncate px-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
          {pending.url}
        </p>
      </div>

      {/* Destination toggle chips */}
      <div className="flex flex-col gap-1.5">
        <span className="px-0.5 text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
          Add to
        </span>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => toggleTarget('bookmark')}
            aria-pressed={targets.includes('bookmark')}
            className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition active:scale-[0.98]"
            style={
              targets.includes('bookmark')
                ? {
                    backgroundColor: 'var(--primary-container)',
                    borderColor: 'var(--primary)',
                    color: 'var(--on-primary-container)',
                  }
                : {
                    backgroundColor: 'var(--surface-card)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-muted)',
                  }
            }
          >
            <BookmarkSimple size={14} weight={targets.includes('bookmark') ? 'fill' : 'regular'} />
            Bookmarks
          </button>

          <button
            type="button"
            onClick={() => toggleTarget('dock')}
            aria-pressed={targets.includes('dock')}
            className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition active:scale-[0.98]"
            style={
              targets.includes('dock')
                ? {
                    backgroundColor: 'var(--primary-container)',
                    borderColor: 'var(--primary)',
                    color: 'var(--on-primary-container)',
                  }
                : {
                    backgroundColor: 'var(--surface-card)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-muted)',
                  }
            }
          >
            <PushPin size={14} weight={targets.includes('dock') ? 'fill' : 'regular'} />
            Dock
          </button>
        </div>
      </div>

      {/* Pages checklist */}
      <div className="flex min-h-0 flex-1 flex-col gap-1.5">
        <div className="flex items-center justify-between px-0.5">
          <span className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
            Select pages ({pages.length})
          </span>
          {selectablePages.length > 0 && (
            <button
              type="button"
              onClick={handleToggleAll}
              className="cursor-pointer border-0 bg-transparent p-0 text-[11px] font-medium transition hover:opacity-80"
              style={{ color: 'var(--accent-text)' }}
            >
              {allSelectableChecked ? 'Clear' : 'Select all'}
            </button>
          )}
        </div>

        <ul className="glass-scroll m-0 flex max-h-[210px] list-none flex-col gap-1.5 overflow-y-auto p-0 pr-0.5">
          {pages.map((page) => {
            const mem = membershipByPage.get(page.id) ?? { inBookmarks: false, inDock: false }
            const fullySaved =
              targets.length > 0 &&
              targets.every((t) => (t === 'bookmark' ? mem.inBookmarks : mem.inDock))
            const checked = !fullySaved && selectedPageIds.includes(page.id)
            const disabled = fullySaved || targets.length === 0

            let badge: string | null = null
            if (fullySaved) {
              badge = 'Already added'
            } else if (mem.inBookmarks && mem.inDock) {
              badge = 'In both'
            } else if (mem.inBookmarks) {
              badge = 'In Bookmarks'
            } else if (mem.inDock) {
              badge = 'In Dock'
            }

            return (
              <li key={page.id}>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => togglePage(page.id)}
                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition disabled:cursor-default disabled:opacity-65 active:scale-[0.99]"
                  style={
                    checked
                      ? {
                          backgroundColor: 'var(--primary-container)',
                          borderColor: 'var(--primary)',
                          color: 'var(--on-primary-container)',
                        }
                      : {
                          backgroundColor: 'var(--surface-card)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-primary)',
                        }
                  }
                >
                  <span
                    className="flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] border"
                    style={
                      fullySaved || checked
                        ? {
                            backgroundColor: fullySaved ? 'var(--hover-overlay)' : 'var(--primary)',
                            borderColor: fullySaved ? 'var(--outline-variant)' : 'var(--primary)',
                            color: fullySaved ? 'var(--text-muted)' : 'var(--on-primary)',
                          }
                        : {
                            backgroundColor: 'transparent',
                            borderColor: 'var(--outline)',
                          }
                    }
                  >
                    {(fullySaved || checked) && <Check size={11} weight="bold" />}
                  </span>

                  <span className="min-w-0 flex-1 truncate text-xs font-medium">{page.name}</span>

                  {badge && (
                    <span
                      className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium"
                      style={{
                        backgroundColor: 'var(--hover-overlay)',
                        color: 'var(--text-muted)',
                      }}
                    >
                      {badge}
                    </span>
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      </div>

      {error && (
        <p className="text-[11px]" style={{ color: 'var(--danger-text)' }}>
          {error}
        </p>
      )}

      {/* Footer actions */}
      <div className="mt-auto flex items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={handleCancel}
          className="glass-subcard cursor-pointer rounded-xl px-3.5 py-2 text-xs font-medium active:scale-95"
          style={{ color: 'var(--text-primary)' }}
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving || targets.length === 0 || newAdditionsCount === 0}
          className="cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold transition-transform disabled:cursor-default disabled:opacity-55 active:scale-95"
          style={{ backgroundColor: 'var(--primary)', color: 'var(--on-primary)' }}
        >
          {saving
            ? 'Saving…'
            : newAdditionsCount > 0
              ? `Save (${newAdditionsCount})`
              : targets.length > 0 && selectablePages.length === 0
                ? 'Already added'
                : 'Save'}
        </button>
      </div>
    </form>
  )
}
