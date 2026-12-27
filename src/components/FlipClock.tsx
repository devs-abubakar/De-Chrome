import { useEffect, useRef, useState } from 'react'
import Tick, { type TickInstance } from '@pqina/flip'
import '@pqina/flip/dist/flip.min.css'
import { useDashboardStore } from '../store/useDashboardStore'

function getTimeSnapshot(use24Hour: boolean) {
  const now = new Date()
  const rawHours = now.getHours()
  const period = rawHours >= 12 ? 'PM' : 'AM'
  const hours = use24Hour ? rawHours : rawHours % 12 || 12
  const minutes = now.getMinutes()
  const dateLabel = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })
    .format(now)
    .toUpperCase()
    .replace(',', ' •')

  return {
    hh: String(hours).padStart(2, '0'),
    mm: String(minutes).padStart(2, '0'),
    period,
    dateLabel,
  }
}

export function FlipClock() {
  const use24Hour = useDashboardStore((s) => s.settings.use24Hour)
  const use24HourRef = useRef(use24Hour)
  const containerRef = useRef<HTMLDivElement>(null)
  const tickRef = useRef<TickInstance | null>(null)
  const [snapshot, setSnapshot] = useState(() => getTimeSnapshot(use24Hour))

  // Mount the PQINA Tick instance once and always destroy using the DOM element.
  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    const initial = getTimeSnapshot(use24HourRef.current)
    const tick =
      Tick.DOM.find(el) ??
      Tick.DOM.create(el, {
        value: {
          hours: initial.hh,
          minutes: initial.mm,
        },
      }) ??
      null

    tickRef.current = tick

    const update = () => {
      const next = getTimeSnapshot(use24HourRef.current)
      if (tickRef.current) {
        tickRef.current.value = { hours: next.hh, minutes: next.mm }
      }
      setSnapshot(next)
    }

    update()
    const timer = window.setInterval(update, 1000)

    return () => {
      window.clearInterval(timer)
      tickRef.current = null
      Tick.DOM.destroy(el)
    }
  }, [])

  // Flip cleanly when toggling between 12h and 24h without destroying the DOM node.
  useEffect(() => {
    use24HourRef.current = use24Hour
    const next = getTimeSnapshot(use24Hour)
    if (tickRef.current) {
      tickRef.current.value = { hours: next.hh, minutes: next.mm }
    }
    const id = window.requestAnimationFrame(() => setSnapshot(next))
    return () => window.cancelAnimationFrame(id)
  }, [use24Hour])

  return (
    <div className="flex select-none flex-col items-end">
      <div className="mb-2 flex items-center gap-1.5">
        {!use24Hour && (
          <span
            className="rounded-full px-2.5 py-1 text-[11px] font-bold tracking-[0.12em]"
            style={{
              color: 'var(--text-primary)',
              backgroundColor: 'var(--surface-solid)',
              border: '1px solid var(--border-glass)',
              boxShadow: 'var(--highlight-inset)',
            }}
          >
            {snapshot.period}
          </span>
        )}
        <div
          className="rounded-full px-3 py-1 text-[11px] font-semibold tracking-[0.16em]"
          style={{
            color: 'var(--text-primary)',
            backgroundColor: 'var(--surface-glass)',
            backdropFilter: 'blur(14px)',
            border: '1px solid var(--border-glass)',
            boxShadow: 'var(--highlight-inset)',
          }}
        >
          {snapshot.dateLabel}
        </div>
      </div>

      <div
        ref={containerRef}
        className="tick dechrome-flip flex items-center gap-3"
        aria-label={`Current time ${snapshot.hh}:${snapshot.mm} ${use24Hour ? '' : snapshot.period}`}
      >
        <span data-key="hours" data-transform="pad(00)" data-view="flip" />
        <span data-key="minutes" data-transform="pad(00)" data-view="flip" />
      </div>
    </div>
  )
}
