import { useCallback, useEffect, useRef } from 'react'
import { clampPanelOffset } from '../lib/viewport'
import type { PanelOffset } from '../types'

interface UsePanelDragOptions {
  offset: PanelOffset
  onCommit: (next: PanelOffset) => void
  getLatestOffset: () => PanelOffset
}

/**
 * Lightweight zero-dependency panel dragging via setPointerCapture + translate3d.
 * Updates DOM transform directly during drag (0 React re-renders per frame)
 * and persists clamped offset once on pointerup.
 */
export function usePanelDrag({ offset, onCommit, getLatestOffset }: UsePanelDragOptions) {
  const panelRef = useRef<HTMLElement>(null)
  const dragStateRef = useRef<{
    active: boolean
    startX: number
    startY: number
    originX: number
    originY: number
    currentX: number
    currentY: number
    pointerId: number
  } | null>(null)

  // Keep DOM transform synced whenever persisted offset changes (ignore on mobile < 768px)
  useEffect(() => {
    const el = panelRef.current
    if (!el || dragStateRef.current?.active) return
    if (window.innerWidth < 768) {
      el.style.transform = ''
      return
    }
    el.style.transform = `translate3d(${offset.x}px, ${offset.y}px, 0)`
  }, [offset.x, offset.y])

  // Clamp panel back into viewport on window resize (rAF-throttled)
  useEffect(() => {
    let rafId: number | null = null
    const onResize = () => {
      if (rafId !== null) return
      rafId = window.requestAnimationFrame(() => {
        rafId = null
        const el = panelRef.current
        if (!el) return
        if (window.innerWidth < 768) {
          el.style.transform = ''
          return
        }
        const current = getLatestOffset()
        const clamped = clampPanelOffset(el, current, current)
        el.style.transform = `translate3d(${clamped.x}px, ${clamped.y}px, 0)`
        if (clamped.x !== current.x || clamped.y !== current.y) {
          onCommit(clamped)
        }
      })
    }
    window.addEventListener('resize', onResize, { passive: true })
    return () => {
      window.removeEventListener('resize', onResize)
      if (rafId !== null) window.cancelAnimationFrame(rafId)
    }
  }, [getLatestOffset, onCommit])

  const handleHeaderPointerDown = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (e.button !== 0 || e.pointerType === 'touch' || window.innerWidth < 768) return
      if ((e.target as HTMLElement).closest('button')) return
      const el = panelRef.current
      if (!el) return

      const current = getLatestOffset()
      dragStateRef.current = {
        active: true,
        startX: e.clientX,
        startY: e.clientY,
        originX: current.x,
        originY: current.y,
        currentX: current.x,
        currentY: current.y,
        pointerId: e.pointerId,
      }
      e.currentTarget.setPointerCapture(e.pointerId)

      const onMove = (ev: PointerEvent) => {
        const s = dragStateRef.current
        if (!s || !s.active || ev.pointerId !== s.pointerId) return
        s.currentX = Math.round(s.originX + (ev.clientX - s.startX))
        s.currentY = Math.round(s.originY + (ev.clientY - s.startY))
        el.style.transform = `translate3d(${s.currentX}px, ${s.currentY}px, 0)`
      }

      const onUp = (ev: PointerEvent) => {
        const s = dragStateRef.current
        if (!s || ev.pointerId !== s.pointerId) return
        dragStateRef.current = null
        window.removeEventListener('pointermove', onMove)
        window.removeEventListener('pointerup', onUp)
        window.removeEventListener('pointercancel', onUp)
        const clamped = clampPanelOffset(
          el,
          { x: s.currentX, y: s.currentY },
          { x: s.currentX, y: s.currentY },
        )
        el.style.transform = `translate3d(${clamped.x}px, ${clamped.y}px, 0)`
        if (clamped.x !== s.originX || clamped.y !== s.originY) {
          onCommit(clamped)
        }
      }

      window.addEventListener('pointermove', onMove)
      window.addEventListener('pointerup', onUp)
      window.addEventListener('pointercancel', onUp)
    },
    [getLatestOffset, onCommit],
  )

  return { panelRef, handleHeaderPointerDown }
}
