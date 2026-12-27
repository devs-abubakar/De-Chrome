import { useState } from 'react'
import * as Popover from '@radix-ui/react-popover'
import { motion, useDragControls } from 'motion/react'
import { BookmarkSimple, DotsSixVertical, PencilSimple, Plus, Trash, X } from '@phosphor-icons/react'
import { BRAND_ICON_PRESETS, detectIconKey, fetchOfflineFavicon } from '../lib/favicons'
import { normalizeUrl } from '../lib/url'
import { useDashboardStore } from '../store/useDashboardStore'
import type { BookmarkItem } from '../types'
import { SiteIcon } from './SiteIcon'
import { Select } from './ui/Select'

const ICON_OPTIONS = [
  { value: 'auto', label: 'Auto-detect' },
  ...BRAND_ICON_PRESETS.map((p) => ({ value: p.key, label: p.label })),
]

export function BookmarksPanel() {
  const bookmarks = useDashboardStore((s) => s.bookmarks)
  const offset = useDashboardStore((s) => s.settings.bookmarksOffset)
  const updateSettings = useDashboardStore((s) => s.updateSettings)
  const addBookmark = useDashboardStore((s) => s.addBookmark)
  const updateBookmark = useDashboardStore((s) => s.updateBookmark)
  const deleteBookmark = useDashboardStore((s) => s.deleteBookmark)

  const dragControls = useDragControls()

  const [open, setOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<BookmarkItem | null>(null)
  const [title, setTitle] = useState('')
  const [url, setUrl] = useState('')
  const [iconKey, setIconKey] = useState('auto')
  const [error, setError] = useState<string | null>(null)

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

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Anchor asChild>
        <motion.section
          drag
          dragControls={dragControls}
          dragListener={false}
          dragMomentum={false}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, x: offset.x, y: offset.y }}
          transition={{ duration: 0.28, delay: 0.04, ease: [0.16, 1, 0.3, 1] }}
          onDragEnd={(_event, info) => {
            updateSettings({
              bookmarksOffset: {
                x: Math.round(offset.x + info.offset.x),
                y: Math.round(offset.y + info.offset.y),
              },
            })
          }}
          className="glass-panel relative z-20 flex w-full max-w-[250px] flex-col rounded-2xl p-3.5"
          aria-label="Bookmarks"
        >
          {/* Draggable Header */}
          <div
            onPointerDown={(e) => dragControls.start(e)}
            className="flex cursor-grab select-none items-center gap-1.5 px-0.5 pb-2.5 active:cursor-grabbing"
            title="Drag to move Bookmarks panel"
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
            <ul className="glass-scroll m-0 flex max-h-[260px] list-none flex-col gap-0.5 overflow-y-auto p-0 pr-0.5">
              {bookmarks.map((bm) => (
                <li
                  key={bm.id}
                  onContextMenu={(e) => openEdit(bm, e)}
                  className="group flex items-center gap-0.5"
                >
                  <a
                    href={bm.url}
                    className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-2 py-1.5 text-[12.5px] font-medium transition hover:bg-[var(--surface-card-hover)] active:scale-[0.98]"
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
                    onClick={() => openEdit(bm)}
                    aria-label={`Edit ${bm.title}`}
                    className="cursor-pointer rounded-lg p-1 opacity-0 transition hover:bg-black/5 group-hover:opacity-65 hover:!opacity-100"
                  >
                    <PencilSimple size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteBookmark(bm.id)}
                    aria-label={`Remove ${bm.title}`}
                    className="cursor-pointer rounded-lg p-1 opacity-0 transition hover:bg-black/5 group-hover:opacity-65 hover:!opacity-100"
                  >
                    <Trash size={13} />
                  </button>
                </li>
              ))}
            </ul>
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
          className="glass-solid z-50 w-[280px] rounded-2xl p-4 outline-none"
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
