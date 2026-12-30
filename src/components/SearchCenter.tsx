import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowSquareOut, BookmarkSimple, CheckCircle, MagnifyingGlass } from '@phosphor-icons/react'
import { SEARCH_ENGINE_LABELS, buildSearchUrl, looksLikeUrl, normalizeUrl } from '../lib/url'
import { useDashboardStore } from '../store/useDashboardStore'

export function SearchCenter() {
  const showSearch = useDashboardStore((s) => s.settings.showSearch)
  const showWordmark = useDashboardStore((s) => s.settings.showSearchWordmark)
  const searchEngine = useDashboardStore((s) => s.settings.searchEngine)

  const inputRef = useRef<HTMLInputElement>(null)
  const blurTimerRef = useRef<number | null>(null)
  const [query, setQuery] = useState('')
  const [focused, setFocused] = useState(false)

  useEffect(() => {
    return () => {
      if (blurTimerRef.current !== null) window.clearTimeout(blurTimerRef.current)
    }
  }, [])

  // Only subscribe to lists when actively searching so edits never re-render idle search
  const activeQuery = focused ? query.trim().toLowerCase() : ''
  const bookmarks = useDashboardStore((s) => (activeQuery ? s.bookmarks : null))
  const tasks = useDashboardStore((s) => (activeQuery ? s.tasks : null))

  useEffect(() => {
    if (!showSearch) return
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const isEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        inputRef.current?.focus()
        inputRef.current?.select()
        return
      }

      if (e.key === '/' && !isEditable && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault()
        inputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [showSearch])

  const matches = useMemo(() => {
    if (!activeQuery || !bookmarks || !tasks || looksLikeUrl(activeQuery)) {
      return { bookmarks: [], tasks: [] }
    }
    return {
      bookmarks: bookmarks
        .filter(
          (b) =>
            b.title.toLowerCase().includes(activeQuery) ||
            b.url.toLowerCase().includes(activeQuery),
        )
        .slice(0, 4),
      tasks: tasks.filter((t) => t.title.toLowerCase().includes(activeQuery)).slice(0, 3),
    }
  }, [activeQuery, bookmarks, tasks])

  if (!showSearch) return null

  const hasLocalMatches = matches.bookmarks.length > 0 || matches.tasks.length > 0
  const showDropdown = activeQuery.length > 0 && hasLocalMatches

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const raw = query.trim()
    if (!raw) return

    if (looksLikeUrl(raw)) {
      const normalized = normalizeUrl(raw)
      if (normalized) {
        window.location.href = normalized
        return
      }
    }

    window.location.href = buildSearchUrl(raw, searchEngine)
  }

  return (
    <div className="relative flex w-full max-w-[440px] flex-col items-center gap-4">
      {showWordmark && (
        <h1
          className="select-none rounded-2xl px-4 py-1 text-5xl font-semibold tracking-[-0.04em] sm:text-6xl"
          style={{
            color: 'var(--wordmark-color)',
            textShadow: '0 4px 20px var(--shadow-tint)',
          }}
        >
          {SEARCH_ENGINE_LABELS[searchEngine]}
        </h1>
      )}

      <form onSubmit={handleSubmit} className="relative w-full">
        <div
          className="glass-panel flex items-center gap-2.5 rounded-full px-4 py-3"
          style={{
            borderColor: focused ? 'var(--primary)' : 'var(--border-glass)',
          }}
        >
          <MagnifyingGlass
            size={18}
            weight="bold"
            className="shrink-0"
            style={{ color: 'var(--text-muted)' }}
          />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => {
              if (blurTimerRef.current !== null) {
                window.clearTimeout(blurTimerRef.current)
                blurTimerRef.current = null
              }
              setFocused(true)
            }}
            onBlur={() => {
              blurTimerRef.current = window.setTimeout(() => {
                blurTimerRef.current = null
                setFocused(false)
              }, 140)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault()
                setQuery('')
                setFocused(false)
                inputRef.current?.blur()
              }
            }}
            placeholder={`Search ${SEARCH_ENGINE_LABELS[searchEngine]} or type a URL`}
            aria-label="Search or enter URL"
            className="w-full border-0 bg-transparent text-sm focus:outline-none"
            style={{ color: 'var(--text-primary)' }}
          />
          {query.trim() ? (
            <button
              type="submit"
              aria-label="Submit search"
              className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full transition active:scale-95"
              style={{
                backgroundColor: 'var(--primary)',
                color: 'var(--on-primary)',
              }}
            >
              <ArrowSquareOut size={13} weight="bold" />
            </button>
          ) : (
            <kbd
              className="hidden shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-medium sm:inline-block"
              style={{
                borderColor: 'var(--outline-variant)',
                backgroundColor: 'var(--primary-container)',
                color: 'var(--on-primary-container)',
              }}
            >
              /
            </kbd>
          )}
        </div>

        {showDropdown && (
          <div className="glass-solid absolute top-[calc(100%+10px)] right-0 left-0 z-30 flex flex-col gap-1 rounded-2xl p-2">
            {matches.bookmarks.map((bm) => (
              <a
                key={bm.id}
                href={bm.url}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs transition hover:bg-[var(--surface-card-hover)]"
                style={{ color: 'var(--text-primary)' }}
              >
                <BookmarkSimple size={14} style={{ color: 'var(--accent-text)' }} />
                <span className="truncate font-medium">{bm.title}</span>
                <span className="ml-auto truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {bm.url.replace(/^https?:\/\/(www\.)?/, '')}
                </span>
              </a>
            ))}
            {matches.tasks.map((task) => (
              <div
                key={task.id}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs"
                style={{ color: 'var(--text-muted)' }}
              >
                <CheckCircle size={14} weight={task.completed ? 'fill' : 'regular'} />
                <span className={task.completed ? 'truncate line-through' : 'truncate'}>
                  {task.title}
                </span>
              </div>
            ))}
          </div>
        )}
      </form>
    </div>
  )
}
