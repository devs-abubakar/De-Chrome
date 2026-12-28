import { useEffect, useState } from 'react'
import { useDashboardStore } from '../store/useDashboardStore'

const DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
})

interface TimeSnapshot {
  hh: string
  mm: string
  period: string
  dateLabel: string
}

function getTimeSnapshot(use24Hour: boolean): TimeSnapshot {
  const now = new Date()
  const rawHours = now.getHours()
  const period = rawHours >= 12 ? 'PM' : 'AM'
  const hours = use24Hour ? rawHours : rawHours % 12 || 12
  const minutes = now.getMinutes()
  const dateLabel = DATE_FORMATTER.format(now).toUpperCase().replace(',', ' •')

  return {
    hh: String(hours).padStart(2, '0'),
    mm: String(minutes).padStart(2, '0'),
    period,
    dateLabel,
  }
}

interface FlipUnitProps {
  value: string
  prevValue: string
  flipKey: number
}

/**
 * Pure CSS-3D split-flap card (~1 KB total, replacing the 129 KB @pqina/flip library).
 * Zero MutationObserver, zero resize listeners, zero extra backdrop-filter GPU layers.
 */
function FlipUnit({ value, prevValue, flipKey }: FlipUnitProps) {
  const isAnimating = flipKey > 0 && value !== prevValue

  return (
    <div className="flip-unit" aria-hidden="true">
      {/* Static upper half: shows new value */}
      <div className="flip-half flip-top">
        <span className="flip-digit">{value}</span>
      </div>

      {/* Static lower half: shows previous value while flipping, else current */}
      <div className="flip-half flip-bottom">
        <span className="flip-digit">{isAnimating ? prevValue : value}</span>
      </div>

      {/* Animated hinged flaps (mounted strictly during the 520ms transition) */}
      {isAnimating && (
        <>
          <div key={`t-${flipKey}`} className="flip-half flip-top flip-flap-top">
            <span className="flip-digit">{prevValue}</span>
          </div>
          <div key={`b-${flipKey}`} className="flip-half flip-bottom flip-flap-bottom">
            <span className="flip-digit">{value}</span>
          </div>
        </>
      )}

      <div className="flip-hinge" />
    </div>
  )
}

export function FlipClock() {
  const use24Hour = useDashboardStore((s) => s.settings.use24Hour)
  const tintedDockIcons = useDashboardStore((s) => s.settings.tintedDockIcons)
  const [state, setState] = useState<{
    current: TimeSnapshot
    prev: TimeSnapshot
    hourKey: number
    minKey: number
  }>(() => {
    const initial = getTimeSnapshot(use24Hour)
    return { current: initial, prev: initial, hourKey: 0, minKey: 0 }
  })

  // Apply new snapshot cleanly when minute boundary fires or 12h/24h toggles
  useEffect(() => {
    let timerId: number | null = null
    let settleId: number | null = null

    const commit = (next: TimeSnapshot) => {
      setState((s) => {
        if (
          s.current.hh === next.hh &&
          s.current.mm === next.mm &&
          s.current.period === next.period &&
          s.current.dateLabel === next.dateLabel
        ) {
          return s
        }
        return {
          current: next,
          prev: s.current,
          hourKey: s.current.hh !== next.hh ? s.hourKey + 1 : s.hourKey,
          minKey: s.current.mm !== next.mm ? s.minKey + 1 : s.minKey,
        }
      })

      if (settleId !== null) window.clearTimeout(settleId)
      settleId = window.setTimeout(() => {
        setState((s) => (s.prev === s.current ? s : { ...s, prev: s.current }))
      }, 560)
    }

    const scheduleNext = () => {
      const now = new Date()
      const msUntilNextMinute =
        (60 - now.getSeconds()) * 1000 - now.getMilliseconds() + 20
      timerId = window.setTimeout(() => {
        commit(getTimeSnapshot(use24Hour))
        scheduleNext()
      }, msUntilNextMinute)
    }

    const rafId = window.requestAnimationFrame(() => commit(getTimeSnapshot(use24Hour)))
    scheduleNext()

    const onVisibility = () => {
      if (!document.hidden) {
        if (timerId !== null) window.clearTimeout(timerId)
        commit(getTimeSnapshot(use24Hour))
        scheduleNext()
      }
    }
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      window.cancelAnimationFrame(rafId)
      if (timerId !== null) window.clearTimeout(timerId)
      if (settleId !== null) window.clearTimeout(settleId)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [use24Hour])

  const { current, prev, hourKey, minKey } = state

  return (
    <div
      className="flip-clock flex select-none flex-col items-end"
      data-tinted={tintedDockIcons ? 'true' : 'false'}
    >
      <div className="mb-2 flex items-center gap-1.5">
        {!use24Hour && (
          <span
            className="flip-badge rounded-full px-2.5 py-1 text-[11px] font-bold tracking-[0.12em]"
            style={{
              backgroundColor: 'var(--surface-solid)',
              border: '1px solid var(--border-glass)',
              boxShadow: 'var(--highlight-inset)',
            }}
          >
            {current.period}
          </span>
        )}
        <div
          className="flip-badge rounded-full px-3 py-1 text-[11px] font-semibold tracking-[0.16em]"
          style={{
            backgroundColor: 'var(--surface-solid)',
            border: '1px solid var(--border-glass)',
            boxShadow: 'var(--highlight-inset)',
          }}
        >
          {current.dateLabel}
        </div>
      </div>

      <div
        className="flex items-center gap-3"
        aria-label={`Current time ${current.hh}:${current.mm} ${use24Hour ? '' : current.period}`}
      >
        <FlipUnit value={current.hh} prevValue={prev.hh} flipKey={hourKey} />
        <FlipUnit value={current.mm} prevValue={prev.mm} flipKey={minKey} />
      </div>
    </div>
  )
}
