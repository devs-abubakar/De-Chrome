import { useEffect, useRef, useState } from 'react'
import * as Popover from '@radix-ui/react-popover'
import { Reorder, motion, useDragControls } from 'motion/react'
import {
  BookmarkSimple,
  Check,
  DotsSixVertical,
  PencilSimple,
  Plus,
  PushPin,
  Trash,
  X,
} from '@phosphor-icons/react'
import { BRAND_ICON_PRESETS, detectIconKey, fetchOfflineFavicon } from '../lib/favicons'
import { notify, truncateLabel } from '../lib/notify'
import { normalizeUrl } from '../lib/url'
import { clampPanelOffset } from '../lib/viewport'
import { useDashboardStore } from '../store/useDashboardStore'
import type { BookmarkItem } from '../types'
import { SiteIcon } from './SiteIcon'
import { Select } from './ui/Select'

const ICON_OPTIONS = [
  { value: 'auto', label: 'Auto-detect' },
  ...BRAND_ICON_PRESETS.map((p) => ({ value: p.key, label: p.label })),
]

function normalizeKey(raw: string): string {
  return raw.replace(/\/+$/, '').toLowerCase()
}

interface ReorderableBookmarkRowProps {
  bm: BookmarkItem
  onEdit: (bm: BookmarkItem, e?: React.MouseEvent) => void
  onDelete: (id: string) => void
}

function ReorderableBookmarkRow({ bm, onEdit, onDelete }: ReorderableBookmarkRowProps) {
  const rowDragControls = useDragControls()

  return (
    <Reorder.Item
      value={bm}
      dragListener={false}
      dragControls={rowDragControls}
      onContextMenu={(e) => onEdit(bm, e)}
      whileDrag={{ scale: 1.02, zIndex: 30 }}
      className="group flex list-none items-center gap-0.5 rounded-xl"
    >
      <button
        type="button"
        onPointerDown={(e) => rowDragControls.start(e)}
        title="Drag to reorder bookmark"
        aria-label={`Drag to reorder ${bm.title}`}
        className="shrink-0 cursor-grab touch-none border-0 bg-transparent p-0.5 opacity-25 transition hover:opacity-80 group-hover:opacity-55 active:cursor-grabbing"
        style={{ color: 'var(--text-primary)' }}
      >
        <DotsSixVertical size={13} />
      </button>

      <a
        href={bm.url}
        draggable={false}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-xl px-1.5 py-1.5 text-[12.5px] font-medium transition hover:bg-[var(--surface-card-hover)] active:scale-[0.98]"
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
        onClick={() => onEdit(bm)}
        aria-label={`Edit ${bm.title}`}
        className="cursor-pointer rounded-lg p-1 opacity-0 transition hover:bg-black/5 group-hover:opacity-65 hover:!opacity-100"
      >
        <PencilSimple size={13} />
      </button>
      <button
        type="button"
        onClick={() => onDelete(bm.id)}
        aria-label={`Remove ${bm.title}`}
        className="cursor-pointer rounded-lg p-1 opacity-0 transition hover:bg-black/5 group-hover:opacity-65 hover:!opacity-100"
      >
        <Trash size={13} />
      </button>
    </Reorder.Item>
  )
}

export function BookmarksPanel() {
  const bookmarks = useDashboardStore((s) => s.bookmarks)
  const dockItems = useDashboardStore((s) => s.dockItems)
  const offset = useDashboardStore((s) => s.settings.bookmarksOffset)
  const updateSettings = useDashboardStore((s) => s.updateSettings)
  const addBookmark = useDashboardStore((s) => s.addBookmark)
  const updateBookmark = useDashboardStore((s) => s.updateBookmark)
  const deleteBookmark = useDashboardStore((s) => s.deleteBookmark)
  const setBookmarks = useDashboardStore((s) => s.setBookmarks)
  const addDockItem = useDashboardStore((s) => s.addDockItem)

  const panelRef = useRef<HTMLElement>(null)
  const dragControls = useDragControls()

  const [open, setOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<BookmarkItem | null>(null)
  const [title, setTitle] = useState('')
  const [url, setUrl] = useState('')
  const [iconKey, setIconKey] = useState('auto')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const onResize = () => {
      const current = useDashboardStore.getState().settings.bookmarksOffset
      const clamped = clampPanelOffset(panelRef.current, current, current)
      if (clamped.x !== current.x || clamped.y !== current.y) {
        updateSettings({ bookmarksOffset: clamped })
      }
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [updateSettings])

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
      if (!detected) {
        void fetchOfflineFavicon(normalized, 32).then((data) => {
          if (data) updateBookmark(editingItem.id, { cachedFavicon: data })
        })
      }
    } else {
      const id = addBookmark(title, normalized, detected)
      if (!detected) {
        void fetchOfflineFavicon(normalized, 32).then((data) => {
          if (data) updateBookmark(id, { cachedFavicon: data })
        })
      }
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

  const isInDock =
    editingItem !== null &&
    dockItems.some((d) => normalizeKey(d.url) === normalizeKey(editingItem.url))

  const handlePinToDock = () => {
    if (!editingItem || isInDock) return
    const detected = editingItem.iconKey || detectIconKey(editingItem.url)
    addDockItem(editingItem.title, editingItem.url, detected, editingItem.cachedFavicon)
    notify('Pinned to Dock', truncateLabel(editingItem.title, 30))
    setOpen(false)
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Anchor asChild>
        <motion.section
          ref={panelRef}
          drag
          dragControls={dragControls}
          dragListener={false}
          dragMomentum={false}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, x: offset.x, y: offset.y }}
          transition={{ duration: 0.28, delay: 0.04, ease: [0.16, 1, 0.3, 1] }}
          onDragEnd={(_event, info) => {
            const desired = {
              x: Math.round(offset.x + info.offset.x),
              y: Math.round(offset.y + info.offset.y),
            }
            const applied = {
              x: offset.x + info.offset.x,
              y: offset.y + info.offset.y,
            }
            updateSettings({
              bookmarksOffset: clampPanelOffset(panelRef.current, desired, applied),
            })
          }}
          className="glass-panel relative z-20 flex w-full max-w-[260px] flex-col rounded-2xl p-3.5"
          aria-label="Bookmarks"
        >
          {/* Draggable Header (double-click to reset position) */}
          <div
            onPointerDown={(e) => dragControls.start(e)}
            onDoubleClick={() => {
              if (offset.x !== 0 || offset.y !== 0) {
                updateSettings({ bookmarksOffset: { x: 0, y: 0 } })
                notify('Bookmarks snapped back')
              }
            }}
            className="flex cursor-grab select-none items-center gap-1.5 px-0.5 pb-2.5 active:cursor-grabbing"
            title="Drag to move • Double-click to reset position"
          >
            <DotsSixVertical size={14} className="opacity-45" />
            <BookmarkSimple size={16} weight="regular" style={{ color: 'var(--text-primary)' }} />
            <span className="text-[13px] font-semibold tracking-[-0.01em]">Bookmarks</span>
          </div>

          {bookmarks.length === 0 ? (
            <div
              className="glass-subcard rounded-xl px-3 py-4 text-center text-xs"
              style={{ color: 'var(--text-muted)' }}
            >
              No bookmarks yet. Press Alt+Shift+B on any page or add one below.
            </div>
          ) : (
            <Reorder.Group
              axis="y"
              values={bookmarks}
              onReorder={setBookmarks}
              className="glass-scroll m-0 flex max-h-[264px] list-none flex-col gap-0.5 overflow-y-auto p-0 pr-0.5"
            >
              {bookmarks.map((bm) => (
                <ReorderableBookmarkRow
                  key={bm.id}
                  bm={bm}
                  onEdit={openEdit}
                  onDelete={deleteBookmark}
                />
              ))}
            </Reorder.Group>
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
        </motion.section>
      </Popover.Anchor>

      <Popover.Portal>
        <Popover.Content
          side="bottom"
          align="end"
          sideOffset={10}
          className="glass-solid z-50 w-[288px] rounded-2xl p-4 outline-none"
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
                style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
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
