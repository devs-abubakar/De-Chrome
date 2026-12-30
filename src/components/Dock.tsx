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
const HOVER_PAD_TOTAL = 8 // +4px per side breathing room on hover
const LERP_ACTIVE = 24 // snappy 1:1-feeling tracking across 60/120/144Hz
const LERP_LEAVE = 15 // slightly softer settle when leaving the dock
const SETTLE_EPS = 0.001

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

interface SlotRefs {
  wrap: HTMLElement
  scale: HTMLElement | null
  shadow: HTMLElement | null
  tipPos: HTMLElement | null
  wasMoved: boolean
}

function computeWaveHeadroom(size: number): number {
  const delta = size * (MAGNIFICATION_RATIO - 1)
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
  centers.push(leftStart + itemsWidth + dividerBlock + size / 2)
  return centers
}

/**
 * 100% GPU-composited macOS-style Dock with live pointer reordering:
 * - All hover magnification, vertical lift, horizontal neighbor parting,
 *   tooltip clearance, and glass-pill expansion animate strictly via
 *   `transform: translate3d(...) scale(...)` and `opacity` — zero layout
 *   reflows, zero backdrop-filter re-rasterization, and zero CSS blur filters.
 * - A frame-rate-independent rAF lerp loop replaces fighting CSS transitions
 *   and stops completely (0% idle CPU) once settled.
 */
export function Dock() {
  const dockItems = useDashboardStore((s) => s.dockItems)
  const tintedDockIcons = useDashboardStore((s) => s.settings.tintedDockIcons)
  const addDockItem = useDashboardStore((s) => s.addDockItem)
  const updateDockItem = useDashboardStore((s) => s.updateDockItem)
  const deleteDockItem = useDashboardStore((s) => s.deleteDockItem)
  const setDockItems = useDashboardStore((s) => s.setDockItems)

  const navRef = useRef<HTMLElement>(null)
  const pillBgRef = useRef<HTMLDivElement>(null)
  const dividerRef = useRef<HTMLDivElement>(null)
  const itemsWrapRef = useRef<HTMLDivElement>(null)
  const addBtnRef = useRef<HTMLButtonElement>(null)

  const animRafRef = useRef<number | null>(null)
  const lastFrameTsRef = useRef<number>(0)
  const pointerHoveringRef = useRef(false)
  const isDraggingRef = useRef(false)
  const suppressClickRef = useRef(false)

  // Cached DOM geometry & animation state (zero querySelectorAll / getBoundingClientRect per frame)
  const slotCacheRef = useRef<SlotRefs[]>([])
  const restingCentersRef = useRef<number[]>([])
  const navCenterXRef = useRef<number>(0)
  const pillRestWidthRef = useRef<number>(0)
  const currentRef = useRef<number[]>([])
  const targetRef = useRef<number[]>([])
  const currentHoverPadRef = useRef(0)
  const targetHoverPadRef = useRef(0)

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
  const dockHeight = Math.max(52, baseSize + 20)
  const maxDockWidth = metrics.maxDockWidth
  const needsScroll = computeDockLayoutWidth(dockItems.length, baseSize) > maxDockWidth

  const stopAnimation = useCallback(() => {
    if (animRafRef.current !== null) {
      window.cancelAnimationFrame(animRafRef.current)
      animRafRef.current = null
    }
    lastFrameTsRef.current = 0
    navRef.current?.removeAttribute('data-animating')
  }, [])

  const applyFrameToDom = useCallback(() => {
    const slots = slotCacheRef.current
    const cur = currentRef.current
    const count = slots.length
    if (count === 0) return

    const itemCount = count - 1
    const maxDeltaScale = MAGNIFICATION_RATIO - 1

    let totalExtra = 0
    const extras: number[] = new Array(count)
    for (let i = 0; i < count; i++) {
      const intensity = cur[i] ?? 0
      const extra = baseSize * maxDeltaScale * intensity
      extras[i] = extra
      totalExtra += extra
    }

    const canExpandPill = !needsScroll && pillRestWidthRef.current > 0
    let acc = canExpandPill ? -totalExtra / 2 : 0
    let dividerShiftX = 0

    for (let i = 0; i < count; i++) {
      const slot = slots[i]
      const intensity = cur[i] ?? 0
      const extra = extras[i]
      const shiftX = canExpandPill ? acc + extra / 2 : 0
      acc += extra

      if (i === itemCount - 1) {
        dividerShiftX = acc
      }

      const isActive = intensity > 0.0005 || Math.abs(shiftX) > 0.05
      if (!isActive) {
        if (slot.wasMoved) {
          slot.wrap.style.transform = ''
          if (slot.scale) slot.scale.style.transform = ''
          if (slot.shadow) {
            slot.shadow.style.opacity = ''
            slot.shadow.style.transform = ''
          }
          if (slot.tipPos) slot.tipPos.style.transform = ''
          slot.wasMoved = false
        }
        continue
      }

      slot.wasMoved = true
      const scale = 1 + maxDeltaScale * intensity
      const liftY = -intensity * 6
      const tipLiftY = liftY - extra

      slot.wrap.style.transform =
        shiftX === 0 ? '' : `translate3d(${shiftX.toFixed(2)}px, 0, 0)`
      if (slot.scale) {
        slot.scale.style.transform = `translate3d(0, ${liftY.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`
      }
      if (slot.shadow) {
        slot.shadow.style.opacity = (intensity * 0.62).toFixed(3)
        slot.shadow.style.transform = `translate3d(-50%, 0, 0) scaleX(${(0.55 + intensity * 0.6).toFixed(3)})`
      }
      if (slot.tipPos) {
        slot.tipPos.style.transform = `translate3d(-50%, ${tipLiftY.toFixed(2)}px, 0)`
      }
    }

    if (dividerRef.current) {
      dividerRef.current.style.transform =
        !canExpandPill || Math.abs(dividerShiftX) <= 0.05
          ? ''
          : `translate3d(${dividerShiftX.toFixed(2)}px, 0, 0)`
    }

    if (pillBgRef.current) {
      const hoverPad = canExpandPill ? currentHoverPadRef.current : 0
      const expand = totalExtra + hoverPad
      if (canExpandPill && expand > 0.05) {
        const scaleX = (pillRestWidthRef.current + expand) / pillRestWidthRef.current
        pillBgRef.current.style.transform = `scaleX(${scaleX.toFixed(4)})`
      } else {
        pillBgRef.current.style.transform = ''
      }
    }
  }, [baseSize, needsScroll])

  const resetDomImmediately = useCallback(() => {
    stopAnimation()
    pointerHoveringRef.current = false
    const cur = currentRef.current
    const tgt = targetRef.current
    for (let i = 0; i < cur.length; i++) {
      cur[i] = 0
      tgt[i] = 0
    }
    currentHoverPadRef.current = 0
    targetHoverPadRef.current = 0
    applyFrameToDom()
  }, [stopAnimation, applyFrameToDom])

  const cacheDockGeometry = useCallback(() => {
    const nav = navRef.current
    if (!nav) return

    const wraps: HTMLElement[] = []
    if (itemsWrapRef.current) {
      const itemEls = itemsWrapRef.current.querySelectorAll<HTMLElement>('.dock-reorder-item')
      for (const el of itemEls) wraps.push(el)
    }
    if (addBtnRef.current) wraps.push(addBtnRef.current)

    slotCacheRef.current = wraps.map((wrap) => ({
      wrap,
      scale: wrap.querySelector<HTMLElement>('.dock-icon-scale'),
      shadow: wrap.querySelector<HTMLElement>('.dock-slot-shadow'),
      tipPos: wrap.querySelector<HTMLElement>('.dock-tooltip-pos'),
      wasMoved: false,
    }))

    const total = wraps.length
    if (currentRef.current.length !== total) {
      currentRef.current = new Array<number>(total).fill(0)
      targetRef.current = new Array<number>(total).fill(0)
    }

    const navRect = nav.getBoundingClientRect()
    const navCenter = navRect.left + navRect.width / 2
    navCenterXRef.current = navCenter
    pillRestWidthRef.current = navRect.width

    if (!needsScroll) {
      restingCentersRef.current = computeRestingCenters(dockItems.length, baseSize)
    } else {
      restingCentersRef.current = wraps.map((el) => {
        const r = el.getBoundingClientRect()
        return r.left + r.width / 2 - navCenter
      })
    }
  }, [baseSize, dockItems.length, needsScroll])

  const startAnimation = useCallback(() => {
    navRef.current?.setAttribute('data-animating', 'true')
    if (animRafRef.current !== null) return
    lastFrameTsRef.current = 0

    const step = (ts: number) => {
      const prev = lastFrameTsRef.current || ts
      lastFrameTsRef.current = ts
      const dt = Math.min(0.05, Math.max(0.001, (ts - prev) / 1000))
      const rate = pointerHoveringRef.current ? LERP_ACTIVE : LERP_LEAVE
      const alpha = 1 - Math.exp(-rate * dt)

      const cur = currentRef.current
      const tgt = targetRef.current
      let maxDiff = 0

      for (let i = 0; i < cur.length; i++) {
        const diff = tgt[i] - cur[i]
        const absDiff = Math.abs(diff)
        if (absDiff > maxDiff) maxDiff = absDiff
        cur[i] = absDiff < SETTLE_EPS ? tgt[i] : cur[i] + diff * alpha
      }

      const padDiff = targetHoverPadRef.current - currentHoverPadRef.current
      if (Math.abs(padDiff) > maxDiff) maxDiff = Math.abs(padDiff)
      currentHoverPadRef.current =
        Math.abs(padDiff) < 0.02
          ? targetHoverPadRef.current
          : currentHoverPadRef.current + padDiff * alpha

      applyFrameToDom()

      if (maxDiff < SETTLE_EPS && Math.abs(padDiff) < 0.05) {
        for (let i = 0; i < cur.length; i++) cur[i] = tgt[i]
        currentHoverPadRef.current = targetHoverPadRef.current
        applyFrameToDom()
        animRafRef.current = null
        lastFrameTsRef.current = 0
        if (!pointerHoveringRef.current) {
          navRef.current?.removeAttribute('data-animating')
        }
        return
      }

      animRafRef.current = window.requestAnimationFrame(step)
    }

    animRafRef.current = window.requestAnimationFrame(step)
  }, [applyFrameToDom])

  const updateTargetsFromClientX = useCallback(
    (clientX: number) => {
      const centers = restingCentersRef.current
      const tgt = targetRef.current
      const relPointerX = clientX - navCenterXRef.current
      for (let i = 0; i < tgt.length; i++) {
        const dist = Math.abs(relPointerX - (centers[i] ?? 0))
        const t = Math.max(0, 1 - dist / DEFAULT_DISTANCE)
        tgt[i] = t * t * (3 - 2 * t)
      }
      targetHoverPadRef.current = needsScroll ? 0 : HOVER_PAD_TOTAL
    },
    [needsScroll],
  )

  useEffect(() => {
    resetDomImmediately()
    slotCacheRef.current = []
    restingCentersRef.current = []
  }, [resetDomImmediately, dockItems.length, baseSize])

  useEffect(() => {
    let rafId: number | null = null
    const onResize = () => {
      if (rafId !== null) return
      rafId = window.requestAnimationFrame(() => {
        rafId = null
        slotCacheRef.current = []
        restingCentersRef.current = []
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
      stopAnimation()
    }
  }, [stopAnimation])

  const handlePointerEnter = (e: React.PointerEvent<HTMLElement>) => {
    if (isDraggingRef.current || e.pointerType === 'touch') return
    pointerHoveringRef.current = true
    if (slotCacheRef.current.length !== dockItems.length + 1 || needsScroll) {
      cacheDockGeometry()
    } else if (navRef.current) {
      // Refresh navCenterX once on enter in case the viewport shifted
      const navRect = navRef.current.getBoundingClientRect()
      navCenterXRef.current = navRect.left + navRect.width / 2
      pillRestWidthRef.current = navRect.width
    }
    updateTargetsFromClientX(e.clientX)
    startAnimation()
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (isDraggingRef.current || e.pointerType === 'touch') return
    if (!pointerHoveringRef.current) {
      handlePointerEnter(e)
      return
    }
    updateTargetsFromClientX(e.clientX)
    startAnimation()
  }

  const handlePointerLeave = () => {
    pointerHoveringRef.current = false
    const tgt = targetRef.current
    for (let i = 0; i < tgt.length; i++) tgt[i] = 0
    targetHoverPadRef.current = 0
    startAnimation()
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
        const shadow = el.querySelector<HTMLElement>('.dock-slot-shadow')
        if (shadow) {
          shadow.style.opacity = ''
          shadow.style.transform = ''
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
        resetDomImmediately()
        try {
          anchor.setPointerCapture(pointerId)
        } catch {
          // Ignore if pointer already released
        }
        centers = items.map((el) => {
          const r = el.getBoundingClientRect()
          return r.left + r.width / 2
        })
        anchor.setAttribute('data-dragging', 'true')
        const draggedShadow = anchor.querySelector<HTMLElement>('.dock-slot-shadow')
        if (draggedShadow) {
          draggedShadow.style.opacity = '0.68'
          draggedShadow.style.transform = 'translate3d(-50%, 0, 0) scaleX(1.15)'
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
      slotCacheRef.current = []
      restingCentersRef.current = []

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

  const slotSizeStyle = { width: baseSize, height: baseSize }

  return (
    <div className="flex flex-col items-center">
      <Popover.Root open={popoverOpen} onOpenChange={setPopoverOpen}>
        <Popover.Anchor asChild>
          <nav
            ref={navRef}
            aria-label="Favorite apps dock"
            onPointerEnter={handlePointerEnter}
            onPointerMove={handlePointerMove}
            onPointerLeave={handlePointerLeave}
            style={{ height: dockHeight, maxWidth: maxDockWidth }}
            className="dock-nav rounded-2xl"
          >
            {/* Dedicated GPU-scaled glass pill so backdrop-filter never re-layouts on hover */}
            <div ref={pillBgRef} className="dock-pill-bg glass-panel" aria-hidden="true" />

            {dockItems.length > 0 && (
              <>
                <div
                  ref={itemsWrapRef}
                  onScroll={needsScroll ? () => { restingCentersRef.current = [] } : undefined}
                  className={`relative z-10 flex items-end gap-2.5 ${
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
                      <div className="dock-slot" style={slotSizeStyle}>
                        <span className="dock-tooltip-pos">
                          <span
                            className="dock-tooltip rounded-lg px-2.5 py-1 text-[11px] font-medium"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {item.title}
                          </span>
                        </span>
                        <span className="dock-slot-shadow" aria-hidden="true" />
                        <div className="dock-icon-scale">
                          <div className="h-full w-full transition-transform active:scale-95">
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
                      </div>
                    </a>
                  ))}
                </div>

                <div
                  ref={dividerRef}
                  className="dock-divider relative z-10 mb-2 h-7 w-px shrink-0"
                  style={{ backgroundColor: 'var(--outline-variant)' }}
                  aria-hidden="true"
                />
              </>
            )}

            <button
              ref={addBtnRef}
              type="button"
              onClick={openAdd}
              aria-label="Add favorite shortcut"
              className="dock-item-wrap relative z-10 shrink-0 cursor-pointer rounded-xl border-0 bg-transparent p-0 outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
            >
              <div className="dock-slot" style={slotSizeStyle}>
                <span className="dock-tooltip-pos">
                  <span
                    className="dock-tooltip rounded-lg px-2.5 py-1 text-[11px] font-medium"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    Add shortcut (right-click icon to edit)
                  </span>
                </span>
                <span className="dock-slot-shadow" aria-hidden="true" />
                <div className="dock-icon-scale">
                  <div
                    className="flex h-full w-full items-center justify-center rounded-[22%] border transition-transform active:scale-95"
                    style={{
                      backgroundColor: 'var(--surface-card)',
                      borderColor: 'var(--outline-variant)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <Plus size={Math.max(15, Math.round(baseSize * 0.44))} weight="regular" />
                  </div>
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
