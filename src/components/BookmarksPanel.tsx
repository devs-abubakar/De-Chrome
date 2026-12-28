import { useCallback, useRef, useState } from 'react'
import * as Popover from '@radix-ui/react-popover'
import {
  BookmarkSimple,
  CaretUp,
  Check,
  DotsSixVertical,
  PencilSimple,
  Plus,
  PushPin,
  Trash,
  X,
} from '@phosphor-icons/react'
import { usePanelDrag } from '../hooks/usePanelDrag'
import { BRAND_ICON_PRESETS, detectIconKey, fetchOfflineFavicon } from '../lib/favicons'
import { notify, truncateLabel } from '../lib/notify'
import { normalizeUrl } from '../lib/url'
import { useDashboardStore } from '../store/useDashboardStore'
import type { BookmarkItem, PanelOffset } from '../types'
import { SiteIcon } from './SiteIcon'
import { Select } from './ui/Select'
import { SlidingHighlight } from './ui/SlidingHighlight'

const ICON_OPTIONS = [
  { value: 'auto', label: 'Auto-detect' },
  ...BRAND_ICON_PRESETS.map((p) => ({ value: p.key, label: p.label })),
]

function normalizeKey(raw: string): string {
  return raw.replace(/\/+$/, '').toLowerCase()
}

export function BookmarksPanel() {
  const bookmarks = useDashboardStore((s) => s.bookmarks)
  const expanded = useDashboardStore((s) => s.settings.bookmarksExpanded)
  const offset = useDashboardStore((s) => s.settings.bookmarksOffset)
  const updateSettings = useDashboardStore((s) => s.updateSettings)
  const addBookmark = useDashboardStore((s) => s.addBookmark)
  const updateBookmark = useDashboardStore((s) => s.updateBookmark)
  const deleteBookmark = useDashboardStore((s) => s.deleteBookmark)
  const setBookmarks = useDashboardStore((s) => s.setBookmarks)
  const addDockItem = useDashboardStore((s) => s.addDockItem)

  const draggingIdRef = useRef<string | null>(null)
  const [dragOverId, setDragOverId] = useState<string | null>(null)
  const [armedDragId, setArmedDragId] = useState<string | null>(null)

  const [open, setOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<BookmarkItem | null>(null)
  const [title, setTitle] = useState('')
  const [url, setUrl] = useState('')
  const [iconKey, setIconKey] = useState('auto')
  const [error, setError] = useState<string | null>(null)

  const getLatestOffset = useCallback(
    () => useDashboardStore.getState().settings.bookmarksOffset,
    [],
  )
  const commitOffset = useCallback(
    (next: PanelOffset) => updateSettings({ bookmarksOffset: next }),
    [updateSettings],
  )
  const { panelRef, handleHeaderPointerDown } = usePanelDrag({
    offset,
    onCommit: commitOffset,
    getLatestOffset,
  })

  const openAdd = () => {
    setEditingItem(null)
    setTitle('')
    setUrl('')
    setIconKey('auto')
    setError(null)
    setOpen(true)
  }

  const openEdit = (bm: BookmarkItem, e?: React.MouseEvent) => {
    if (e) e.preventDefault()
    setEditingItem(bm)
    setTitle(bm.title)
    setUrl(bm.url)
    setIconKey(bm.iconKey || 'auto')
    setError(null)
    setOpen(true)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const normalized = normalizeUrl(url)
    if (!normalized) {
      setError('Enter a valid URL (e.g. mdn.io or https://example.com)')
      return
    }
    const explicitKey = iconKey === 'auto' ? undefined : iconKey
    const detected = explicitKey || detectIconKey(normalized)

    if (editingItem) {
      updateBookmark(editingItem.id, {
        title: title.trim() || normalized,
        url: normalized,
        iconKey: detected,
      })
      if (!detected) void fetchOfflineFavicon(normalized)
    } else {
      addBookmark(title, normalized, detected)
      if (!detected) void fetchOfflineFavicon(normalized)
    }

    setOpen(false)
    setError(null)
  }

  const handleDeleteFromModal = () => {
    if (editingItem) {
      deleteBookmark(editingItem.id)
      setOpen(false)
    }
  }

  const isInDock = useDashboardStore((s) => {
    if (!open || !editingItem) return false
    const target = normalizeKey(editingItem.url)
    return s.dockItems.some((d) => normalizeKey(d.url) === target)
  })

  const handlePinToDock = () => {
    if (!editingItem || isInDock) return
    const detected = editingItem.iconKey || detectIconKey(editingItem.url)
    addDockItem(editingItem.title, editingItem.url, detected, editingItem.cachedFavicon)
    notify('Pinned to Dock', truncateLabel(editingItem.title, 30))
    setOpen(false)
  }

  const handleDropBookmark = (targetId: string) => {
    const sourceId = draggingIdRef.current
    draggingIdRef.current = null
    setDragOverId(null)
    setArmedDragId(null)
    if (!sourceId || sourceId === targetId) return
    const next = [...bookmarks]
    const fromIdx = next.findIndex((b) => b.id === sourceId)
    const toIdx = next.findIndex((b) => b.id === targetId)
    if (fromIdx === -1 || toIdx === -1) return
    const [moved] = next.splice(fromIdx, 1)
    next.splice(toIdx, 0, moved)
    setBookmarks(next)
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Anchor asChild>
        <section
          ref={panelRef}
          className="glass-panel relative z-20 flex w-full flex-col rounded-2xl p-3.5 md:max-w-[300px]"
          aria-label="Bookmarks"
        >
          {/* Draggable Header (double-click to reset position) */}
          <div
            onPointerDown={handleHeaderPointerDown}
            onDoubleClick={() => {
              if (offset.x !== 0 || offset.y !== 0) {
                updateSettings({ bookmarksOffset: { x: 0, y: 0 } })
                notify('Bookmarks snapped back')
              }
            }}
            className={`group/header flex cursor-grab select-none items-center justify-between gap-2 px-0.5 active:cursor-grabbing ${expanded ? 'pb-2.5' : 'pb-0'}`}
            title="Drag to move • Double-click to reset position"
          >
            <div className="flex items-center gap-1.5">
              <DotsSixVertical
                size={15}
                weight="bold"
                className="opacity-55 transition group-hover/header:opacity-90"
                style={{ color: 'var(--text-primary)' }}
              />
              <BookmarkSimple size={16} weight="regular" style={{ color: 'var(--text-primary)' }} />
              <span className="text-[13px] font-semibold tracking-[-0.01em]">Bookmarks</span>
              <span className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                • {bookmarks.length}
              </span>
            </div>

            <button
              type="button"
              onClick={() => updateSettings({ bookmarksExpanded: !expanded })}
              title={expanded ? 'Collapse bookmarks' : 'Expand bookmarks'}
              aria-label={expanded ? 'Collapse bookmarks' : 'Expand bookmarks'}
              aria-expanded={expanded}
              className="cursor-pointer rounded-lg p-1 opacity-70 transition hover:bg-[var(--hover-overlay)] hover:opacity-100 active:scale-95"
              style={{ color: 'var(--text-primary)' }}
            >
              <CaretUp
                size={15}
                weight="bold"
                className={`transition-transform duration-200 ${expanded ? '' : 'rotate-180'}`}
              />
            </button>
          </div>

          <div className="collapse-grid" data-open={expanded}>
            <div className="collapse-inner flex flex-col">
              {bookmarks.length === 0 ? (
                <div
                  className="glass-subcard rounded-xl px-3 py-4 text-center text-xs"
                  style={{ color: 'var(--text-muted)' }}
                >
                  No bookmarks yet. Press Alt+Shift+B on any page or add one below.
                </div>
              ) : (
                <SlidingHighlight
                  as="ul"
                  tone="row"
                  pillRadius="rounded-xl"
                  trackClick
                  disableHover={Boolean(armedDragId)}
                  layoutKey={bookmarks.length}
                  className="glass-scroll m-0 flex max-h-[264px] list-none flex-col gap-0.5 overflow-y-auto p-0 pr-0.5"
                >
                  {bookmarks.map((bm) => (
                    <li
                      key={bm.id}
                      data-slide-key={bm.id}
                      draggable={armedDragId === bm.id}
                      onContextMenu={(e) => openEdit(bm, e)}
                      onDragStart={(e) => {
                        draggingIdRef.current = bm.id
                        e.dataTransfer.effectAllowed = 'move'
                        e.dataTransfer.setData('text/plain', bm.id)
                      }}
                      onDragOver={(e) => {
                        if (!draggingIdRef.current || draggingIdRef.current === bm.id) return
                        e.preventDefault()
                        e.dataTransfer.dropEffect = 'move'
                        if (dragOverId !== bm.id) setDragOverId(bm.id)
                      }}
                      onDragLeave={() => {
                        if (dragOverId === bm.id) setDragOverId(null)
                      }}
                      onDrop={(e) => {
                        e.preventDefault()
                        handleDropBookmark(bm.id)
                      }}
                      onDragEnd={() => {
                        draggingIdRef.current = null
                        setDragOverId(null)
                        setArmedDragId(null)
                      }}
                      className={`group flex items-center gap-0.5 rounded-xl ${
                        dragOverId === bm.id ? 'opacity-60' : ''
                      }`}
                    >
                      <button
                        type="button"
                        data-slide-ignore="true"
                        onPointerDown={() => setArmedDragId(bm.id)}
                        onPointerUp={() => setArmedDragId(null)}
                        title="Drag to reorder bookmark"
                        aria-label={`Drag to reorder ${bm.title}`}
                        className="shrink-0 cursor-grab border-0 bg-transparent p-0.5 opacity-45 transition hover:!opacity-95 group-hover:opacity-80 active:cursor-grabbing"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        <DotsSixVertical size={14} weight="bold" />
                      </button>

                      <a
                        href={bm.url}
                        draggable={false}
                        className="flex min-w-0 flex-1 items-center gap-2 rounded-xl px-1.5 py-1.5 text-[12.5px] font-medium transition-transform active:scale-[0.98]"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        <SiteIcon
                          title={bm.title}
                          url={bm.url}
                          iconKey={bm.iconKey}
                          cachedFavicon={bm.cachedFavicon}
                          variant="row"
                        />
                        <span className="truncate">{bm.title}</span>
                      </a>

                      <button
                        type="button"
                        data-slide-ignore="true"
                        onClick={() => openEdit(bm)}
                        aria-label={`Edit ${bm.title}`}
                        className="cursor-pointer rounded-lg p-1.5 opacity-60 transition hover:bg-[var(--hover-overlay)] hover:!opacity-100 md:p-1 md:opacity-0 md:group-hover:opacity-65"
                      >
                        <PencilSimple size={13} />
                      </button>
                      <button
                        type="button"
                        data-slide-ignore="true"
                        onClick={() => deleteBookmark(bm.id)}
                        aria-label={`Remove ${bm.title}`}
                        className="cursor-pointer rounded-lg p-1.5 opacity-60 transition hover:bg-[var(--hover-overlay)] hover:!opacity-100 md:p-1 md:opacity-0 md:group-hover:opacity-65"
                      >
                        <Trash size={13} />
                      </button>
                    </li>
                  ))}
                </SlidingHighlight>
              )}

              <button
                type="button"
                onClick={openAdd}
                className="glass-subcard mt-2.5 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl py-1.5 text-xs font-medium active:scale-[0.98]"
                style={{ color: 'var(--text-primary)' }}
              >
                <Plus size={13} weight="bold" />
                Add
              </button>
            </div>
          </div>
        </section>
      </Popover.Anchor>

      <Popover.Portal>
        <Popover.Content
          side="bottom"
          align="end"
          sideOffset={10}
          collisionPadding={12}
          className="glass-solid z-50 w-[min(288px,calc(100vw-2rem))] rounded-2xl p-4 outline-none"
        >
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold">
              {editingItem ? <PencilSimple size={15} /> : <Plus size={15} />}
              {editingItem ? 'Edit Bookmark' : 'Add Bookmark'}
            </h3>
            <Popover.Close
              aria-label="Close"
              className="cursor-pointer rounded-lg p-1 opacity-65 hover:opacity-100"
            >
              <X size={14} />
            </Popover.Close>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-2.5">
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="MDN Docs"
                className="glass-input rounded-xl px-2.5 py-2 text-xs"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                URL
              </label>
              <input
                type="text"
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value)
                  if (error) setError(null)
                }}
                placeholder="developer.mozilla.org"
                className="glass-input rounded-xl px-2.5 py-2 text-xs"
                autoFocus
              />
              {error && (
                <p className="text-[11px]" style={{ color: 'var(--danger-text)' }}>
                  {error}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                Offline Icon (optional)
              </label>
              <Select
                value={iconKey}
                onValueChange={setIconKey}
                options={ICON_OPTIONS}
                ariaLabel="Offline Icon"
              />
            </div>

            {editingItem && (
              <button
                type="button"
                onClick={handlePinToDock}
                disabled={isInDock}
                className="glass-subcard mt-0.5 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium disabled:cursor-default disabled:opacity-65 active:scale-[0.98]"
                style={{ color: isInDock ? 'var(--accent-text)' : 'var(--text-primary)' }}
              >
                {isInDock ? <Check size={14} weight="bold" /> : <PushPin size={14} />}
                {isInDock ? 'Already in Dock' : 'Pin to Dock'}
              </button>
            )}

            <div className="mt-1 flex items-center gap-2">
              {editingItem && (
                <button
                  type="button"
                  onClick={handleDeleteFromModal}
                  className="flex cursor-pointer items-center gap-1 rounded-xl px-3 py-2 text-xs font-medium active:scale-95"
                  style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger-text)' }}
                >
                  <Trash size={14} />
                  Remove
                </button>
              )}
              <button
                type="submit"
                className="ml-auto cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold transition-transform active:scale-95"
                style={{ backgroundColor: 'var(--primary)', color: 'var(--on-primary)' }}
              >
                {editingItem ? 'Save' : 'Save Bookmark'}
              </button>
            </div>
          </form>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
