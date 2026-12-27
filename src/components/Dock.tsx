import { useRef, useState } from 'react'
import * as Popover from '@radix-ui/react-popover'
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useSpring,
  useTransform,
  type MotionValue,
} from 'motion/react'
import { PencilSimple, Plus, Trash, X } from '@phosphor-icons/react'
import { BRAND_ICON_PRESETS, detectIconKey, fetchOfflineFavicon } from '../lib/favicons'
import { normalizeUrl } from '../lib/url'
import { useDashboardStore } from '../store/useDashboardStore'
import type { DockItem } from '../types'
import { SiteIcon } from './SiteIcon'

const BASE_SIZE = 44
const MAGNIFIED_SIZE = 70
const DISTANCE_RANGE = 135
const SPRING_CONFIG = { mass: 0.14, stiffness: 260, damping: 20 }

interface DockSlotProps {
  mouseX: MotionValue<number>
  label: string
  children: React.ReactNode
  href?: string
  onClick?: () => void
  onContextMenu?: (e: React.MouseEvent) => void
  ariaLabel?: string
}

/**
 * Adapted from Magic UI's Dock / DockIcon pattern.
 * Tracks cursor distance via motion values so hover magnification runs outside React state.
 */
function DockSlot({
  mouseX,
  label,
  children,
  href,
  onClick,
  onContextMenu,
  ariaLabel,
}: DockSlotProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [hovered, setHovered] = useState(false)

  const distance = useTransform(mouseX, (val) => {
    const bounds = ref.current?.getBoundingClientRect() ?? { x: 0, width: 0 }
    return val - bounds.x - bounds.width / 2
  })

  const sizeSync = useTransform(
    distance,
    [-DISTANCE_RANGE, 0, DISTANCE_RANGE],
    [BASE_SIZE, MAGNIFIED_SIZE, BASE_SIZE],
  )
  const size = useSpring(sizeSync, SPRING_CONFIG)
  const liftSync = useTransform(distance, [-DISTANCE_RANGE, 0, DISTANCE_RANGE], [0, -6, 0])
  const y = useSpring(liftSync, SPRING_CONFIG)

  const inner = (
    <motion.div
      ref={ref}
      style={{ width: size, height: size, y }}
      className="relative flex shrink-0 items-center justify-center will-change-transform"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onContextMenu={onContextMenu}
    >
      <AnimatePresence>
        {hovered && (
          <motion.span
            initial={{ opacity: 0, y: 6, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.94 }}
            transition={{ duration: 0.14 }}
            className="glass-panel pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-medium"
            style={{ color: 'var(--text-primary)' }}
          >
            {label}
          </motion.span>
        )}
      </AnimatePresence>
      {children}
    </motion.div>
  )

  if (href) {
    return (
      <a
        href={href}
        aria-label={ariaLabel ?? label}
        className="rounded-xl outline-none transition-transform active:scale-95 focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
        onContextMenu={onContextMenu}
      >
        {inner}
      </a>
    )
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel ?? label}
      className="cursor-pointer rounded-xl border-0 bg-transparent p-0 outline-none transition-transform active:scale-95 focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
    >
      {inner}
    </button>
  )
}

interface DockFormState {
  id: string | null
  title: string
  url: string
  iconKey: string
}

export function Dock() {
  const dockItems = useDashboardStore((s) => s.dockItems)
  const addDockItem = useDashboardStore((s) => s.addDockItem)
  const updateDockItem = useDashboardStore((s) => s.updateDockItem)
  const deleteDockItem = useDashboardStore((s) => s.deleteDockItem)

  const mouseX = useMotionValue(Infinity)
  const [popoverOpen, setPopoverOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<DockItem | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState<DockFormState>({
    id: null,
    title: '',
    url: '',
    iconKey: '',
  })

  const openAdd = () => {
    setEditingItem(null)
    setForm({ id: null, title: '', url: '', iconKey: '' })
    setError(null)
    setPopoverOpen(true)
  }

  const openEdit = (item: DockItem, e: React.MouseEvent) => {
    e.preventDefault()
    setEditingItem(item)
    setForm({
      id: item.id,
      title: item.title,
      url: item.url,
      iconKey: item.iconKey ?? '',
    })
    setError(null)
    setPopoverOpen(true)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const normalized = normalizeUrl(form.url)
    if (!normalized) {
      setError('Enter a valid URL (e.g. github.com or https://example.com)')
      return
    }
    const detected = form.iconKey || detectIconKey(normalized)
    if (form.id) {
      updateDockItem(form.id, {
        title: form.title.trim() || normalized,
        url: normalized,
        iconKey: detected,
      })
      if (!detected) {
        void fetchOfflineFavicon(normalized, 64).then((data) => {
          if (data) updateDockItem(form.id!, { cachedFavicon: data })
        })
      }
    } else {
      const id = addDockItem(form.title, normalized, detected)
      if (!detected) {
        void fetchOfflineFavicon(normalized, 64).then((data) => {
          if (data) updateDockItem(id, { cachedFavicon: data })
        })
      }
    }
    setPopoverOpen(false)
    setError(null)
  }

  const handleDelete = () => {
    if (form.id) {
      deleteDockItem(form.id)
      setPopoverOpen(false)
    }
  }

  return (
    <div className="flex flex-col items-center">
      <Popover.Root open={popoverOpen} onOpenChange={setPopoverOpen}>
        <Popover.Anchor asChild>
          <motion.nav
            aria-label="Favorite apps dock"
            onMouseMove={(e) => mouseX.set(e.pageX)}
            onMouseLeave={() => mouseX.set(Infinity)}
            className="glass-panel flex h-[64px] max-w-[calc(100vw-6rem)] items-end gap-2.5 overflow-visible rounded-2xl px-3 pb-2.5"
          >
            {dockItems.map((item) => (
              <DockSlot
                key={item.id}
                mouseX={mouseX}
                label={item.title}
                href={item.url}
                onContextMenu={(e) => openEdit(item, e)}
              >
                <SiteIcon
                  title={item.title}
                  url={item.url}
                  iconKey={item.iconKey}
                  cachedFavicon={item.cachedFavicon}
                  variant="dock"
                />
              </DockSlot>
            ))}

            {dockItems.length > 0 && (
              <div
                className="mx-0.5 mb-2 h-7 w-px shrink-0"
                style={{ backgroundColor: 'var(--border-subtle)' }}
                aria-hidden="true"
              />
            )}

            <DockSlot
              mouseX={mouseX}
              label="Add shortcut (right-click icon to edit)"
              onClick={openAdd}
              ariaLabel="Add favorite shortcut"
            >
              <div
                className="flex h-full w-full items-center justify-center rounded-[22%] border transition-colors"
                style={{
                  backgroundColor: 'var(--surface-card)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                <Plus size={20} weight="regular" />
              </div>
            </DockSlot>
          </motion.nav>
        </Popover.Anchor>

        <Popover.Portal>
          <Popover.Content
            side="top"
            sideOffset={18}
            align="center"
            className="glass-panel z-40 w-[300px] rounded-2xl p-4 outline-none"
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-sm font-semibold">
                {editingItem ? <PencilSimple size={15} /> : <Plus size={15} />}
                {editingItem ? 'Edit Dock Shortcut' : 'Add to Dock'}
              </h3>
              <Popover.Close
                aria-label="Close"
                className="cursor-pointer rounded-lg p-1 opacity-65 hover:opacity-100"
              >
                <X size={15} />
              </Popover.Close>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                  Name
                </label>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="Linear"
                  className="glass-input rounded-xl px-3 py-2 text-sm"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                  URL
                </label>
                <input
                  type="text"
                  value={form.url}
                  onChange={(e) => {
                    setForm((f) => ({ ...f, url: e.target.value }))
                    if (error) setError(null)
                  }}
                  placeholder="linear.app"
                  className="glass-input rounded-xl px-3 py-2 text-sm"
                  autoFocus
                />
                {error && (
                  <p className="text-xs" style={{ color: 'var(--danger-text)' }}>
                    {error}
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                  Offline Icon (optional)
                </label>
                <select
                  value={form.iconKey}
                  onChange={(e) => setForm((f) => ({ ...f, iconKey: e.target.value }))}
                  className="glass-input rounded-xl px-3 py-2 text-sm"
                >
                  <option value="">Auto-detect</option>
                  {BRAND_ICON_PRESETS.map((p) => (
                    <option key={p.key} value={p.key}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="mt-1 flex items-center gap-2">
                {editingItem && (
                  <button
                    type="button"
                    onClick={handleDelete}
                    className="flex cursor-pointer items-center gap-1 rounded-xl px-3 py-2 text-xs font-medium transition-transform active:scale-95"
                    style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger-text)' }}
                  >
                    <Trash size={14} />
                    Remove
                  </button>
                )}
                <button
                  type="submit"
                  className="ml-auto cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold transition-transform active:scale-95"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: '#ffffff',
                  }}
                >
                  {editingItem ? 'Save' : 'Add Shortcut'}
                </button>
              </div>
            </form>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  )
}
