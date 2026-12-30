import { useCallback, useEffect, useRef, useState } from 'react'
import * as Popover from '@radix-ui/react-popover'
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
const MAGNIFICATION_RATIO = 1.58
const DEFAULT_DISTANCE = 140
const DRAG_THRESHOLD_PX = 6

const ICON_OPTIONS = [
  { value: 'auto', label: 'Auto-detect' },
  ...BRAND_ICON_PRESETS.map((p) => ({ value: p.key, label: p.label })),
]

interface DockFormState {
  id: string | null
  title: string
  url: string
  iconKey: string
}

function computeWaveHeadroom(size: number): number {
  const delta = size * (MAGNIFICATION_RATIO - 1)
  // Smoothstep wave over [-D, D] has integral equal to D, so peak total extra
  // width across all icons is bounded by (D / step) * delta plus edge buffer.
  return Math.ceil((DEFAULT_DISTANCE / (size + DOCK_GAP)) * delta) + 18
}

function computeDockLayoutWidth(itemCount: number, size: number): number {
  const dividerFixed = itemCount > 0 ? DOCK_GAP + 1 + DOCK_GAP : 0
  const chromeFixed = 34 // hover padding-inline (16px * 2) + border (1px * 2)
  const itemsWidth = itemCount > 0 ? itemCount * size + (itemCount - 1) * DOCK_GAP : 0
  return itemsWidth + dividerFixed + size + chromeFixed
}

function computeBaseSize(itemCount: number, viewportWidth: number): number {
  const maxDockWidth =
    viewportWidth >= 768 ? Math.max(260, viewportWidth - 610) : Math.max(240, viewportWidth - 40)
  for (let size = MAX_BASE_SIZE; size >= MIN_BASE_SIZE; size--) {
    if (computeDockLayoutWidth(itemCount, size) + computeWaveHeadroom(size) <= maxDockWidth) {
      return size
    }
  }
  return MIN_BASE_SIZE
}

function computeRestingCenters(itemCount: number, size: number): number[] {
  if (itemCount <= 0) return [0]
  const itemsWidth = itemCount * size + (itemCount - 1) * DOCK_GAP
  const dividerBlock = DOCK_GAP + 1 + DOCK_GAP
  const contentWidth = itemsWidth + dividerBlock + size
  const leftStart = -contentWidth / 2
  const centers: number[] = []
  for (let i = 0; i < itemCount; i++) {
    centers.push(leftStart + i * (size + DOCK_GAP) + size / 2)
  }
  // Add (+) button sits cleanly after the divider
  centers.push(leftStart + itemsWidth + dividerBlock + size / 2)
  return centers
}

/**
 * Pure-CSS port of Magic UI's Dock with macOS-grade live pointer reordering:
 * - Grows real icon boxes (`--dock-size`) so neighbors part cleanly without overlapping.
 * - Pointer-capture reordering slides neighboring icons out of the way in real time
 *   with zero browser drag ghosts and zero accidental click navigation after drop.
 */
export function Dock() {
  const dockItems = useDashboardStore((s) => s.dockItems)
  const tintedDockIcons = useDashboardStore((s) => s.settings.tintedDockIcons)
  const addDockItem = useDashboardStore((s) => s.addDockItem)
  const updateDockItem = useDashboardStore((s) => s.updateDockItem)
  const deleteDockItem = useDashboardStore((s) => s.deleteDockItem)
  const setDockItems = useDashboardStore((s) => s.setDockItems)

  const navRef = useRef<HTMLElement>(null)
  const itemsWrapRef = useRef<HTMLDivElement>(null)
  const moveRafRef = useRef<number | null>(null)
  const pointerXRef = useRef<number>(Infinity)
  const restingCentersRef = useRef<number[] | null>(null)
  const isDraggingRef = useRef(false)
  const suppressClickRef = useRef(false)

  const [popoverOpen, setPopoverOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<DockItem | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [metrics, setMetrics] = useState(() => {
    const w = typeof window !== 'undefined' ? window.innerWidth : 1280
    const maxDockWidth = w >= 768 ? Math.max(260, w - 610) : Math.max(240, w - 40)
    return { width: w, maxDockWidth }
  })
  const [form, setForm] = useState<DockFormState>({
    id: null,
    title: '',
    url: '',
    iconKey: 'auto',
  })

  const baseSize = computeBaseSize(dockItems.length, metrics.width)
  const magnifiedSize = Math.round(baseSize * MAGNIFICATION_RATIO)
  const dockHeight = Math.max(52, baseSize + 20)
  const maxDockWidth = metrics.maxDockWidth
  const needsScroll = computeDockLayoutWidth(dockItems.length, baseSize) > maxDockWidth

  const resetMagnification = useCallback(() => {
    pointerXRef.current = Infinity
    restingCentersRef.current = null
    const nav = navRef.current
    if (!nav) return
    const slots = nav.querySelectorAll<HTMLElement>('.dock-slot')
    for (const slot of slots) {
      slot.style.setProperty('--dock-size', `${baseSize}px`)
      slot.style.setProperty('--dock-lift', '0px')
      slot.style.setProperty('--dock-shadow-opacity', '0')
      slot.style.setProperty('--dock-shadow-scale', '0.55')
    }
  }, [baseSize])

  useEffect(() => {
    resetMagnification()
  }, [resetMagnification, dockItems.length])

  useEffect(() => {
    let rafId: number | null = null
    const onResize = () => {
      if (rafId !== null) return
      rafId = window.requestAnimationFrame(() => {
        rafId = null
        restingCentersRef.current = null
        const w = window.innerWidth
        const maxDockWidth = w >= 768 ? Math.max(260, w - 610) : Math.max(240, w - 40)
        setMetrics((prev) =>
          prev.maxDockWidth === maxDockWidth && prev.width === w
            ? prev
            : { width: w, maxDockWidth },
        )
      })
    }
    window.addEventListener('resize', onResize, { passive: true })
    return () => {
      window.removeEventListener('resize', onResize)
      if (rafId !== null) window.cancelAnimationFrame(rafId)
      if (moveRafRef.current !== null) window.cancelAnimationFrame(moveRafRef.current)
    }
  }, [])

  const getRestingCenters = (nav: HTMLElement): number[] => {
    if (!needsScroll) {
      // Exact math centers avoid stale mid-transition getBoundingClientRect() values
      // when leaving and re-entering quickly (which made the + button stop reacting).
      return computeRestingCenters(dockItems.length, baseSize)
    }
    const navRect = nav.getBoundingClientRect()
    const navCenter = navRect.left + navRect.width / 2
    const slots = nav.querySelectorAll<HTMLElement>('.dock-slot')
    const centers: number[] = []
    for (const slot of slots) {
      const r = slot.getBoundingClientRect()
      centers.push(r.left + r.width / 2 - navCenter)
    }
    return centers
  }

  const applyMagnification = () => {
    moveRafRef.current = null
    const nav = navRef.current
    if (!nav || isDraggingRef.current) return
    const px = pointerXRef.current
    if (!Number.isFinite(px)) {
      resetMagnification()
      return
    }
    if (!restingCentersRef.current || needsScroll) {
      restingCentersRef.current = getRestingCenters(nav)
    }
    const navRect = nav.getBoundingClientRect()
    const relPointerX = px - (navRect.left + navRect.width / 2)
    const slots = nav.querySelectorAll<HTMLElement>('.dock-slot')
    const centers = restingCentersRef.current ?? []

    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i]
      const restingOffset = centers[i] ?? 0
      const dist = Math.abs(relPointerX - restingOffset)
      const t = Math.max(0, 1 - dist / DEFAULT_DISTANCE)
      const intensity = t * t * (3 - 2 * t)
      const size = baseSize + (magnifiedSize - baseSize) * intensity
      slot.style.setProperty('--dock-size', `${size.toFixed(1)}px`)
      slot.style.setProperty('--dock-lift', `${(-intensity * 6).toFixed(1)}px`)
      slot.style.setProperty('--dock-shadow-opacity', (intensity * 0.62).toFixed(3))
      slot.style.setProperty('--dock-shadow-scale', (0.55 + intensity * 0.6).toFixed(3))
    }
  }

  const handlePointerEnter = (e: React.PointerEvent<HTMLElement>) => {
    if (isDraggingRef.current || e.pointerType === 'touch') return
    const nav = navRef.current
    if (nav && (!restingCentersRef.current || needsScroll)) {
      restingCentersRef.current = getRestingCenters(nav)
    }
    pointerXRef.current = e.clientX
    if (moveRafRef.current === null) {
      moveRafRef.current = window.requestAnimationFrame(applyMagnification)
    }
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (isDraggingRef.current || e.pointerType === 'touch') return
    pointerXRef.current = e.clientX
    if (moveRafRef.current === null) {
      moveRafRef.current = window.requestAnimationFrame(applyMagnification)
    }
  }

  /**
   * Live pointer-capture reordering: slides neighbors smoothly out of the way
   * as the dragged icon moves, committing the new order once on pointerup.
   */
  const handleItemPointerDown = (fromIdx: number, e: React.PointerEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || dockItems.length < 2) return
    const wrap = itemsWrapRef.current
    if (!wrap) return

    const anchor = e.currentTarget
    const pointerId = e.pointerId
    const startX = e.clientX
    const startY = e.clientY
    const items = Array.from(wrap.querySelectorAll<HTMLElement>('.dock-reorder-item'))
    if (items.length !== dockItems.length) return

    const step = baseSize + DOCK_GAP
    let centers: number[] = []
    let activeDrag = false
    let targetIdx = fromIdx

    const cleanupVisuals = () => {
      for (const el of items) {
        el.style.transform = ''
        el.removeAttribute('data-dragging')
        el.removeAttribute('data-reordering')
        const slot = el.querySelector<HTMLElement>('.dock-slot')
        if (slot) {
          slot.style.setProperty('--dock-shadow-opacity', '0')
          slot.style.setProperty('--dock-shadow-scale', '0.55')
        }
      }
    }

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return
      const dx = ev.clientX - startX
      const dy = ev.clientY - startY

      if (!activeDrag) {
        if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return
        activeDrag = true
        isDraggingRef.current = true
        resetMagnification()
        try {
          anchor.setPointerCapture(pointerId)
        } catch {
          // Ignore if pointer already released
        }
        // Measure resting centers immediately before applying transforms
        centers = items.map((el) => {
          const r = el.getBoundingClientRect()
          return r.left + r.width / 2
        })
        anchor.setAttribute('data-dragging', 'true')
        const draggedSlot = anchor.querySelector<HTMLElement>('.dock-slot')
        if (draggedSlot) {
          draggedSlot.style.setProperty('--dock-size', `${baseSize}px`)
          draggedSlot.style.setProperty('--dock-lift', '0px')
          draggedSlot.style.setProperty('--dock-shadow-opacity', '0.68')
          draggedSlot.style.setProperty('--dock-shadow-scale', '1.15')
        }
        for (let i = 0; i < items.length; i++) {
          if (i !== fromIdx) items[i].setAttribute('data-reordering', 'true')
        }
      }

      ev.preventDefault()
      const liftY = Math.max(-22, Math.min(8, dy * 0.45))
      anchor.style.transform = `translate3d(${dx.toFixed(1)}px, ${liftY.toFixed(1)}px, 0) scale(1.16)`

      const currentCenter = (centers[fromIdx] ?? startX) + dx
      let nextTarget = fromIdx
      if (dx > 0) {
        for (let i = fromIdx + 1; i < centers.length; i++) {
          if (currentCenter >= centers[i]) nextTarget = i
        }
      } else {
        for (let i = fromIdx - 1; i >= 0; i--) {
          if (currentCenter <= centers[i]) nextTarget = i
        }
      }
      targetIdx = nextTarget

      for (let i = 0; i < items.length; i++) {
        if (i === fromIdx) continue
        let shift = 0
        if (fromIdx < targetIdx && i > fromIdx && i <= targetIdx) {
          shift = -step
        } else if (fromIdx > targetIdx && i >= targetIdx && i < fromIdx) {
          shift = step
        }
        items[i].style.transform = shift === 0 ? '' : `translate3d(${shift}px, 0, 0)`
      }
    }

    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)

      if (!activeDrag) return
      isDraggingRef.current = false
      suppressClickRef.current = true
      window.setTimeout(() => {
        suppressClickRef.current = false
      }, 120)

      const finalTarget = targetIdx
      cleanupVisuals()
      restingCentersRef.current = null

      if (finalTarget !== fromIdx) {
        const next = [...dockItems]
        const [moved] = next.splice(fromIdx, 1)
        next.splice(finalTarget, 0, moved)
        setDockItems(next)
      }
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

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
      if (!detected) void fetchOfflineFavicon(normalized)
    } else {
      addDockItem(form.title, normalized, detected)
      if (!detected) void fetchOfflineFavicon(normalized)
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
          <nav
            ref={navRef}
            aria-label="Favorite apps dock"
            onPointerEnter={handlePointerEnter}
            onPointerMove={handlePointerMove}
            onPointerLeave={resetMagnification}
            style={{ height: dockHeight, maxWidth: maxDockWidth }}
            className="glass-panel dock-nav rounded-2xl"
          >
            {dockItems.length > 0 && (
              <>
                <div
                  ref={itemsWrapRef}
                  className={`flex items-end gap-2.5 ${
                    needsScroll
                      ? 'glass-scroll min-w-0 overflow-x-auto pb-0.5'
                      : 'shrink-0 overflow-visible'
                  }`}
                >
                  {dockItems.map((item, idx) => (
                    <a
                      key={item.id}
                      href={item.url}
                      draggable={false}
                      aria-label={item.title}
                      onPointerDown={(e) => handleItemPointerDown(idx, e)}
                      onClick={(e) => {
                        if (suppressClickRef.current) e.preventDefault()
                      }}
                      onContextMenu={(e) => openEdit(item, e)}
                      className="dock-item-wrap dock-reorder-item relative shrink-0 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
                    >
                      <div className="dock-slot">
                        <span
                          className="dock-tooltip rounded-lg px-2.5 py-1 text-[11px] font-medium"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {item.title}
                        </span>
                        <span className="dock-slot-shadow" aria-hidden="true" />
                        <div className="relative z-10 h-full w-full transition-transform active:scale-95">
                          <SiteIcon
                            title={item.title}
                            url={item.url}
                            iconKey={item.iconKey}
                            cachedFavicon={item.cachedFavicon}
                            variant="dock"
                            tinted={tintedDockIcons}
                          />
                        </div>
                      </div>
                    </a>
                  ))}
                </div>

                <div
                  className="mb-2 h-7 w-px shrink-0"
                  style={{ backgroundColor: 'var(--outline-variant)' }}
                  aria-hidden="true"
                />
              </>
            )}

            <button
              type="button"
              onClick={openAdd}
              aria-label="Add favorite shortcut"
              className="dock-item-wrap relative z-10 shrink-0 cursor-pointer rounded-xl border-0 bg-transparent p-0 outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
            >
              <div className="dock-slot">
                <span
                  className="dock-tooltip rounded-lg px-2.5 py-1 text-[11px] font-medium"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Add shortcut (right-click icon to edit)
                </span>
                <span className="dock-slot-shadow" aria-hidden="true" />
                <div
                  className="relative z-10 flex h-full w-full items-center justify-center rounded-[22%] border transition-transform active:scale-95"
                  style={{
                    backgroundColor: 'var(--surface-card)',
                    borderColor: 'var(--outline-variant)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <Plus size={Math.max(15, Math.round(baseSize * 0.44))} weight="regular" />
                </div>
              </div>
            </button>
          </nav>
        </Popover.Anchor>

        <Popover.Portal>
          <Popover.Content
            side="top"
            sideOffset={18}
            align="center"
            collisionPadding={12}
            className="glass-solid z-40 w-[min(300px,calc(100vw-2rem))] rounded-2xl p-4 outline-none"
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
                    backgroundColor: 'var(--primary)',
                    color: 'var(--on-primary)',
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
