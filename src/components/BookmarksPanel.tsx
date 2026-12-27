import { useState } from 'react'
import * as Popover from '@radix-ui/react-popover'
import { motion } from 'motion/react'
import { BookmarkSimple, Plus, Trash, X } from '@phosphor-icons/react'
import { BRAND_ICON_PRESETS, detectIconKey, fetchOfflineFavicon } from '../lib/favicons'
import { normalizeUrl } from '../lib/url'
import { useDashboardStore } from '../store/useDashboardStore'
import { SiteIcon } from './SiteIcon'

export function BookmarksPanel() {
  const bookmarks = useDashboardStore((s) => s.bookmarks)
  const addBookmark = useDashboardStore((s) => s.addBookmark)
  const updateBookmark = useDashboardStore((s) => s.updateBookmark)
  const deleteBookmark = useDashboardStore((s) => s.deleteBookmark)

  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [url, setUrl] = useState('')
  const [iconKey, setIconKey] = useState('')
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const normalized = normalizeUrl(url)
    if (!normalized) {
      setError('Enter a valid URL (e.g. mdn.io or https://example.com)')
      return
    }
    const detected = iconKey || detectIconKey(normalized)
    const id = addBookmark(title, normalized, detected)
    if (!detected) {
      void fetchOfflineFavicon(normalized, 32).then((data) => {
        if (data) updateBookmark(id, { cachedFavicon: data })
      })
    }
    setTitle('')
    setUrl('')
    setIconKey('')
    setError(null)
    setOpen(false)
  }

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
      className="glass-panel flex w-full max-w-[238px] flex-col rounded-2xl p-3.5"
      aria-label="Bookmarks"
    >
      <div className="flex items-center gap-2 px-0.5 pb-2.5">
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
        <ul className="glass-scroll m-0 flex max-h-[250px] list-none flex-col gap-0.5 overflow-y-auto p-0 pr-0.5">
          {bookmarks.map((bm) => (
            <li key={bm.id} className="group flex items-center gap-1">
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

      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger asChild>
          <button
            type="button"
            className="glass-subcard mt-2.5 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl py-1.5 text-xs font-medium active:scale-[0.98]"
            style={{ color: 'var(--text-primary)' }}
          >
            <Plus size={13} weight="bold" />
            Add
          </button>
        </Popover.Trigger>

        <Popover.Portal>
          <Popover.Content
            side="bottom"
            align="end"
            sideOffset={10}
            className="glass-panel z-40 w-[268px] rounded-2xl p-4 outline-none"
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold">Add Bookmark</h3>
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
                  className="glass-input rounded-xl px-2.5 py-1.5 text-xs"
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
                  className="glass-input rounded-xl px-2.5 py-1.5 text-xs"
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
                <select
                  value={iconKey}
                  onChange={(e) => setIconKey(e.target.value)}
                  className="glass-input rounded-xl px-2.5 py-1.5 text-xs"
                >
                  <option value="">Auto-detect</option>
                  {BRAND_ICON_PRESETS.map((p) => (
                    <option key={p.key} value={p.key}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                className="mt-1 cursor-pointer rounded-xl py-2 text-xs font-semibold transition-transform active:scale-95"
                style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
              >
                Save Bookmark
              </button>
            </form>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </motion.section>
  )
}
