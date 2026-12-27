import { useEffect, useRef, useState } from 'react'
import * as Popover from '@radix-ui/react-popover'
import {
  AnimatePresence,
  Reorder,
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
import { Select } from './ui/Select'

const MAX_BASE_SIZE = 44
const MIN_BASE_SIZE = 28
const DOCK_GAP = 10
const DISTANCE_RANGE = 135
const SPRING_CONFIG = { mass: 0.14, stiffness: 260, damping: 20 }

const ICON_OPTIONS = [
  { value: 'auto', label: 'Auto-detect' },
  ...BRAND_ICON_PRESETS.map((p) => ({ value: p.key, label: p.label })),
]

interface DockSlotProps {
  mouseX: MotionValue<number>
  baseSize: number
  label: string
  children: React.ReactNode
  href?: string
  onClick?: (e: React.MouseEvent) => void
  onContextMenu?: (e: React.MouseEvent) => void
  ariaLabel?: string
}

/**
 * Adapted from Magic UI's Dock / DockIcon pattern.
 * Tracks cursor distance via motion values so magnification and floating
 * bottom shadow run smoothly outside React state.
 */
function DockSlot({
  mouseX,
  baseSize,
  label,
  children,
  href,
  onClick,
  onContextMenu,
  ariaLabel,
}: DockSlotProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [hovered, setHovered] = useState(false)
  const magnifiedSize = Math.round(baseSize * 1.56)

  const distance = useTransform(mouseX, (val) => {
    const bounds = ref.current?.getBoundingClientRect() ?? { x: 0, width: 0 }
    return val - bounds.x - bounds.width / 2
  })

  const sizeSync = useTransform(
    distance,
    [-DISTANCE_RANGE, 0, DISTANCE_RANGE],
    [baseSize, magnifiedSize, baseSize],
  )
  const size = useSpring(sizeSync, SPRING_CONFIG)

  const liftSync = useTransform(distance, [-DISTANCE_RANGE, 0, DISTANCE_RANGE], [0, -8, 0])
  const y = useSpring(liftSync, SPRING_CONFIG)

  // Deepen the soft ambient darkness beneath the icon as it lifts on hover
  const shadowOpacitySync = useTransform(
    distance,
    [-DISTANCE_RANGE, 0, DISTANCE_RANGE],
    [0, 0.58, 0],
  )
  const shadowOpacity = useSpring(shadowOpacitySync, SPRING_CONFIG)

  const shadowScaleSync = useTransform(
    distance,
    [-DISTANCE_RANGE, 0, DISTANCE_RANGE],
    [0.5, 1.15, 0.5],
  )
  const shadowScale = useSpring(shadowScaleSync, SPRING_CONFIG)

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
            className="glass-solid pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-medium"
            style={{ color: 'var(--text-primary)' }}
          >
            {label}
          </motion.span>
        )}
      </AnimatePresence>

      {/* Dynamic floating shadow directly underneath the hovered icon */}
      <motion.span
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-2.5 left-1/2 h-2.5 w-[82%] -translate-x-1/2 rounded-full blur-[5px]"
        style={{
          backgroundColor: 'rgba(0, 0, 0, 0.85)',
          opacity: shadowOpacity,
          scaleX: shadowScale,
        }}
      />

      <div className="relative z-10 h-full w-full">{children}</div>
    </motion.div>
  )

  if (href) {
    return (
      <a
        href={href}
        onClick={onClick}
        aria-label={ariaLabel ?? label}
        draggable={false}
        className="shrink-0 rounded-xl outline-none transition-transform active:scale-95 focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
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
      className="shrink-0 cursor-pointer rounded-xl border-0 bg-transparent p-0 outline-none transition-transform active:scale-95 focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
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

function computeBaseSize(itemCount: number, viewportWidth: number): number {
  // Reserve symmetric space for left/right grid columns so the dock stays dead-center
  const maxDockWidth =
    viewportWidth >= 768 ? Math.max(260, viewportWidth - 548) : Math.max(240, viewportWidth - 40)
  const slots = itemCount + 1 // +1 for the Add button
  const innerBudget = maxDockWidth - 44 - slots * DOCK_GAP
  const fit = Math.floor(innerBudget / Math.max(1, slots))
  return Math.max(MIN_BASE_SIZE, Math.min(MAX_BASE_SIZE, fit))
}

export function Dock() {
  const dockItems = useDashboardStore((s) => s.dockItems)
  const addDockItem = useDashboardStore((s) => s.addDockItem)
  const updateDockItem = useDashboardStore((s) => s.updateDockItem)
  const deleteDockItem = useDashboardStore((s) => s.deleteDockItem)
  const setDockItems = useDashboardStore((s) => s.setDockItems)

  const mouseX = useMotionValue(Infinity)
  const isReorderingRef = useRef(false)
  const [popoverOpen, setPopoverOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<DockItem | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280,
  )
  const [form, setForm] = useState<DockFormState>({
    id: null,
    title: '',
    url: '',
    iconKey: 'auto',
  })

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  const baseSize = computeBaseSize(dockItems.length, viewportWidth)
  const dockHeight = Math.max(52, baseSize + 20)
  const maxDockWidth =
    viewportWidth >= 768 ? Math.max(260, viewportWidth - 548) : Math.max(240, viewportWidth - 40)
  const needsScroll = (dockItems.length + 1) * (baseSize + DOCK_GAP) + 44 > maxDockWidth

  const openAdd = () => {
    setEditingItem(null)
    setForm({ id: null, title: '', url: '', iconKey: 'auto' })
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
      iconKey: item.iconKey || 'auto',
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
    const explicitKey = form.iconKey === 'auto' ? undefined : form.iconKey
    const detected = explicitKey || detectIconKey(normalized)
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
            onMouseMove={(e) => {
              if (!isReorderingRef.current) mouseX.set(e.pageX)
            }}
            onMouseLeave={() => mouseX.set(Infinity)}
            style={{ height: dockHeight, maxWidth: maxDockWidth }}
            className="glass-panel flex items-end gap-2.5 overflow-visible rounded-2xl px-3 pb-2.5"
          >
            <Reorder.Group
              axis="x"
              values={dockItems}
              onReorder={setDockItems}
              className={`m-0 flex min-w-0 list-none items-end gap-2.5 p-0 ${
                needsScroll ? 'glass-scroll overflow-x-auto pb-0.5' : 'overflow-visible'
              }`}
            >
              {dockItems.map((item) => (
                <Reorder.Item
                  key={item.id}
                  value={item}
                  onDragStart={() => {
                    isReorderingRef.current = true
                    mouseX.set(Infinity)
                  }}
                  onDragEnd={() => {
                    window.setTimeout(() => {
                      isReorderingRef.current = false
                    }, 90)
                  }}
                  className="flex shrink-0 items-end"
                >
                  <DockSlot
                    mouseX={mouseX}
                    baseSize={baseSize}
                    label={item.title}
                    href={item.url}
                    onClick={(e) => {
                      if (isReorderingRef.current) e.preventDefault()
                    }}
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
                </Reorder.Item>
              ))}
            </Reorder.Group>

            {dockItems.length > 0 && (
              <div
                className="mb-2 h-7 w-px shrink-0"
                style={{ backgroundColor: 'var(--border-subtle)' }}
                aria-hidden="true"
              />
            )}

            <DockSlot
              mouseX={mouseX}
              baseSize={baseSize}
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
                <Plus size={Math.max(15, Math.round(baseSize * 0.44))} weight="regular" />
              </div>
            </DockSlot>
          </motion.nav>
        </Popover.Anchor>

        <Popover.Portal>
          <Popover.Content
            side="top"
            sideOffset={18}
            align="center"
            className="glass-solid z-40 w-[300px] rounded-2xl p-4 outline-none"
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
                <Select
                  value={form.iconKey}
                  onValueChange={(value) => setForm((f) => ({ ...f, iconKey: value }))}
                  options={ICON_OPTIONS}
                  ariaLabel="Offline Icon"
                />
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
