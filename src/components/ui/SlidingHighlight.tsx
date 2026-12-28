import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

interface PillRect {
  key: string | null
  x: number
  y: number
  width: number
  height: number
  visible: boolean
  instant: boolean
}

const HIDDEN_PILL: PillRect = {
  key: null,
  x: 0,
  y: 0,
  width: 0,
  height: 0,
  visible: false,
  instant: true,
}

function measureTarget(
  container: HTMLElement,
  key: string,
): Omit<PillRect, 'key' | 'visible' | 'instant'> | null {
  const safeKey =
    typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
      ? CSS.escape(key)
      : key.replace(/["\\]/g, '\\$&')
  const el = container.querySelector<HTMLElement>(`[data-slide-key="${safeKey}"]`)
  if (!el) return null
  const containerRect = container.getBoundingClientRect()
  const elRect = el.getBoundingClientRect()
  return {
    x: elRect.left - containerRect.left + container.scrollLeft,
    y: elRect.top - containerRect.top + container.scrollTop,
    width: elRect.width,
    height: elRect.height,
  }
}

export interface SlidingHighlightProps {
  /** Controlled key of the active/selected item. Omit to use uncontrolled `trackClick` mode. */
  activeKey?: string | null
  /** Initial active key in uncontrolled mode. */
  defaultActiveKey?: string | null
  /** When true, clicking any `[data-slide-key]` item smoothly shifts the active box to it. */
  trackClick?: boolean
  /** Fired whenever a `[data-slide-key]` item is clicked (in either controlled or uncontrolled mode). */
  onActiveKeyChange?: (key: string) => void
  /** If true, a single highlight box glides across hover and active states (no dual pill). */
  mergeHoverAndActive?: boolean
  /** Optional string/number representing layout changes (labels/counts) to re-measure the active pill. */
  layoutKey?: string | number
  /** Disable hover tracking (e.g. while dragging to reorder). */
  disableHover?: boolean
  /** Visual style for the sliding pill. */
  tone?: 'tab' | 'row'
  /** Transition duration (ms) for the active/clicked sliding box. Defaults to 300ms. */
  activeDurationMs?: number
  /** Transition duration (ms) for the hover sliding box. Defaults to 300ms. */
  hoverDurationMs?: number
  /** Border radius class applied to the sliding pill. */
  pillRadius?: string
  /** Underlying element tag for the container. */
  as?: 'div' | 'ul'
  /** Optional external ref to observe/scroll the container element. */
  containerRef?: React.RefObject<HTMLElement | null>
  /** Optional extra data attributes forwarded to the container element. */
  containerProps?: Record<string, string | undefined>
  onScroll?: React.UIEventHandler<HTMLElement>
  onWheel?: React.WheelEventHandler<HTMLElement>
  className?: string
  role?: string
  'aria-label'?: string
  children: React.ReactNode
}

/**
 * Reusable smooth sliding hover & click highlight container.
 * Uses GPU-composited `transform: translate3d(...)` + width/height transitions
 * so a single highlight box glides continuously across every element in between.
 *
 * - Mark each tracked child with `data-slide-key="<unique-id>"`.
 * - Mark nested action buttons (e.g. delete/edit icons) with `data-slide-ignore="true"`
 *   to prevent them from moving the active selection box on click.
 */
export function SlidingHighlight({
  activeKey: controlledActiveKey,
  defaultActiveKey = null,
  trackClick = false,
  onActiveKeyChange,
  mergeHoverAndActive = false,
  layoutKey,
  disableHover = false,
  tone = 'tab',
  activeDurationMs = 300,
  hoverDurationMs = 300,
  pillRadius = 'rounded-[11px]',
  as = 'div',
  containerRef: externalRef,
  containerProps,
  onScroll,
  onWheel,
  className = '',
  role,
  'aria-label': ariaLabel,
  children,
}: SlidingHighlightProps) {
  const isControlled = controlledActiveKey !== undefined
  const [internalActiveKey, setInternalActiveKey] = useState<string | null>(defaultActiveKey)
  const resolvedActiveKey = isControlled ? controlledActiveKey : internalActiveKey
  const activeEnabled = isControlled || trackClick || defaultActiveKey !== null

  const containerRef = useRef<HTMLElement>(null)
  const assignRef = useCallback(
    (node: HTMLElement | null) => {
      containerRef.current = node
      if (externalRef) externalRef.current = node
    },
    [externalRef],
  )
  const activeInitRef = useRef(false)
  const hoverInitRef = useRef(false)
  const hoverKeyRef = useRef<string | null>(null)
  const rafRef = useRef<number | null>(null)

  const [activePill, setActivePill] = useState<PillRect>(HIDDEN_PILL)
  const [hoverPill, setHoverPill] = useState<PillRect>(HIDDEN_PILL)
  const [pressedKey, setPressedKey] = useState<string | null>(null)

  const syncActive = useCallback(
    (forceInstant = false) => {
      const container = containerRef.current
      if (!container || !resolvedActiveKey) {
        activeInitRef.current = false
        setActivePill(HIDDEN_PILL)
        return
      }
      const rect = measureTarget(container, resolvedActiveKey)
      if (!rect) {
        activeInitRef.current = false
        setActivePill(HIDDEN_PILL)
        return
      }
      const shouldBeInstant = forceInstant || !activeInitRef.current
      activeInitRef.current = true
      setActivePill({ key: resolvedActiveKey, ...rect, visible: true, instant: shouldBeInstant })

      if (shouldBeInstant) {
        if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current)
        rafRef.current = window.requestAnimationFrame(() => {
          rafRef.current = null
          setActivePill((prev) => (prev.instant ? { ...prev, instant: false } : prev))
        })
      }
    },
    [resolvedActiveKey],
  )

  const syncHover = useCallback((key: string | null) => {
    const container = containerRef.current
    if (!container || !key) {
      hoverKeyRef.current = null
      hoverInitRef.current = false
      setHoverPill((prev) => (prev.visible ? { ...prev, visible: false } : prev))
      return
    }
    const rect = measureTarget(container, key)
    if (!rect) return

    const wasHidden = !hoverInitRef.current
    hoverKeyRef.current = key
    hoverInitRef.current = true
    setHoverPill({ key, ...rect, visible: true, instant: wasHidden })

    if (wasHidden) {
      window.requestAnimationFrame(() => {
        if (hoverKeyRef.current === key) {
          setHoverPill((prev) => (prev.instant ? { ...prev, instant: false } : prev))
        }
      })
    }
  }, [])

  // Measure active pill immediately on key or layout changes
  useLayoutEffect(() => {
    syncActive(false)
  }, [syncActive, layoutKey])

  // Clear hover pill when hover is disabled (e.g. drag starts)
  useEffect(() => {
    if (disableHover) {
      syncHover(null)
    }
  }, [disableHover, syncHover])

  // Release pressed state cleanly on global pointerup/cancel
  useEffect(() => {
    if (!pressedKey) return
    const release = () => setPressedKey(null)
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', release)
    return () => {
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', release)
    }
  }, [pressedKey])

  // Keep pills aligned when container or items resize (font load, rename, responsive resize)
  useEffect(() => {
    const container = containerRef.current
    if (!container || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      syncActive(true)
      if (hoverKeyRef.current) {
        const rect = measureTarget(container, hoverKeyRef.current)
        if (rect) {
          setHoverPill((prev) =>
            prev.visible ? { key: hoverKeyRef.current, ...rect, visible: true, instant: true } : prev,
          )
        }
      }
    })
    observer.observe(container)
    return () => {
      observer.disconnect()
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current)
    }
  }, [syncActive])

  const resolveKeyFromTarget = (
    target: EventTarget | null,
    ignoreNestedActions = false,
  ): string | null => {
    const container = containerRef.current
    if (!container || !(target instanceof Element)) return null
    if (ignoreNestedActions && target.closest('[data-slide-ignore="true"]')) return null
    const item = target.closest<HTMLElement>('[data-slide-key]')
    if (!item || !container.contains(item)) return null
    if (item.closest('[data-slide-container]') !== container) return null
    return item.dataset.slideKey ?? null
  }

  const handleSelect = (key: string) => {
    if (!isControlled && trackClick) {
      setInternalActiveKey(key)
    }
    onActiveKeyChange?.(key)
  }

  const handlePointerOver = (e: React.PointerEvent) => {
    if (disableHover || e.pointerType === 'touch') return
    const key = resolveKeyFromTarget(e.target)
    if (key && key !== hoverKeyRef.current) {
      syncHover(key)
    }
  }

  const handlePointerMove = (e: React.PointerEvent) => {
    if (disableHover || e.pointerType === 'touch') return
    const key = resolveKeyFromTarget(e.target)
    if (key && key !== hoverKeyRef.current) {
      syncHover(key)
    }
  }

  const handlePointerDown = (e: React.PointerEvent) => {
    if (disableHover) return
    const key = resolveKeyFromTarget(e.target, true)
    if (!key) return
    setPressedKey(key)
    // Shift active pill immediately on pointerdown for snappy click feel
    if (e.button === 0 && (trackClick || onActiveKeyChange)) {
      handleSelect(key)
    }
  }

  const handlePointerLeave = () => {
    syncHover(null)
  }

  const handleFocusCapture = (e: React.FocusEvent) => {
    if (disableHover) return
    const key = resolveKeyFromTarget(e.target)
    if (key) syncHover(key)
  }

  const handleBlurCapture = (e: React.FocusEvent) => {
    const container = containerRef.current
    if (!container) return
    if (e.relatedTarget instanceof Node && container.contains(e.relatedTarget)) return
    syncHover(null)
  }

  const handleClickCapture = (e: React.MouseEvent) => {
    if (disableHover) return
    // Keyboard activation (Enter/Space) fires click with detail === 0
    if (e.detail !== 0) return
    const key = resolveKeyFromTarget(e.target, true)
    if (key && (trackClick || onActiveKeyChange)) {
      handleSelect(key)
    }
  }

  const showHover =
    hoverPill.visible && (!resolvedActiveKey || hoverPill.key !== resolvedActiveKey)
  const mergedPill =
    mergeHoverAndActive && showHover
      ? hoverPill
      : activePill
  const isPressed = Boolean(
    pressedKey && (mergeHoverAndActive ? mergedPill.key === pressedKey : activePill.key === pressedKey),
  )

  const sharedProps = {
    ref: assignRef as React.Ref<never>,
    'data-slide-container': 'true',
    ...containerProps,
    role,
    'aria-label': ariaLabel,
    onScroll,
    onWheel,
    onPointerOver: handlePointerOver,
    onPointerMove: handlePointerMove,
    onPointerDown: handlePointerDown,
    onPointerLeave: handlePointerLeave,
    onFocusCapture: handleFocusCapture,
    onBlurCapture: handleBlurCapture,
    onClickCapture: handleClickCapture,
    className: `relative ${className}`,
  }

  const pills = mergeHoverAndActive ? (
    <span
      aria-hidden="true"
      data-tone={tone}
      data-instant={mergedPill.instant ? 'true' : 'false'}
      data-visible={mergedPill.visible ? 'true' : 'false'}
      data-pressed={isPressed ? 'true' : 'false'}
      className={`sliding-pill sliding-pill-active ${pillRadius}`}
      style={{
        ['--slide-duration' as string]: `${activeDurationMs}ms`,
        transform: `translate3d(${mergedPill.x.toFixed(1)}px, ${mergedPill.y.toFixed(1)}px, 0)${
          isPressed ? ' scale(0.98)' : ''
        }`,
        width: `${mergedPill.width.toFixed(1)}px`,
        height: `${mergedPill.height.toFixed(1)}px`,
      }}
    />
  ) : (
    <>
      {activeEnabled && (
        <span
          aria-hidden="true"
          data-tone={tone}
          data-instant={activePill.instant ? 'true' : 'false'}
          data-visible={activePill.visible ? 'true' : 'false'}
          data-pressed={isPressed ? 'true' : 'false'}
          className={`sliding-pill sliding-pill-active ${pillRadius}`}
          style={{
            ['--slide-duration' as string]: `${activeDurationMs}ms`,
            transform: `translate3d(${activePill.x.toFixed(1)}px, ${activePill.y.toFixed(1)}px, 0)${
              isPressed ? ' scale(0.98)' : ''
            }`,
            width: `${activePill.width.toFixed(1)}px`,
            height: `${activePill.height.toFixed(1)}px`,
          }}
        />
      )}
      <span
        aria-hidden="true"
        data-tone={tone}
        data-instant={hoverPill.instant ? 'true' : 'false'}
        data-visible={showHover ? 'true' : 'false'}
        data-pressed={pressedKey && hoverPill.key === pressedKey ? 'true' : 'false'}
        className={`sliding-pill sliding-pill-hover ${pillRadius}`}
        style={{
          ['--slide-duration' as string]: `${hoverDurationMs}ms`,
          transform: `translate3d(${hoverPill.x.toFixed(1)}px, ${hoverPill.y.toFixed(1)}px, 0)${
            pressedKey && hoverPill.key === pressedKey ? ' scale(0.98)' : ''
          }`,
          width: `${hoverPill.width.toFixed(1)}px`,
          height: `${hoverPill.height.toFixed(1)}px`,
        }}
      />
    </>
  )

  if (as === 'ul') {
    return (
      <ul {...sharedProps}>
        {pills}
        {children}
      </ul>
    )
  }

  return (
    <div {...sharedProps}>
      {pills}
      {children}
    </div>
  )
}
