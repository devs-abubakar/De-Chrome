import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as Popover from '@radix-ui/react-popover'
import {
  CaretLeft,
  CaretRight,
  Check,
  Copy,
  CopySimple,
  PencilSimple,
  Plus,
  Trash,
  X,
} from '@phosphor-icons/react'
import { useDashboardStore } from '../store/useDashboardStore'
import { SlidingHighlight } from './ui/SlidingHighlight'

const COLLAPSE_DELAY_MS = 160
const SCROLL_STEP_PX = 180

/**
 * Dynamic-island board/page switcher matching De-chrome's glass theme:
 * - At rest: compact capsule showing [Workspace icon] [• Active Page] [›].
 * - On hover/focus: expands smoothly into a scrollable pill strip with
 *   ‹ / › navigation arrows, 16px edge fade masks, wheel/trackpad scrolling,
 *   full-name hover tooltips for truncated tabs, and fixed + Add button.
 */
export function PagesBar() {
  // Subscribe to a compact primitive signature so editing/toggling/reordering items
  // inside a page never triggers a PagesBar re-render.
  const pagesSignature = useDashboardStore((s) =>
    s.pages
      .map((p) => `${p.id}\0${p.name}\0${p.tasks.length}\0${p.bookmarks.length}\0${p.dockItems.length}`)
      .join('\n'),
  )
  const pages = useMemo(() => {
    if (!pagesSignature) return []
    return pagesSignature.split('\n').map((row) => {
      const [id, name, tasksCount, bookmarksCount, dockCount] = row.split('\0')
      return {
        id,
        name,
        tasksCount: Number(tasksCount),
        bookmarksCount: Number(bookmarksCount),
        dockCount: Number(dockCount),
      }
    })
  }, [pagesSignature])
  const activePageId = useDashboardStore((s) => s.activePageId)
  const switchPage = useDashboardStore((s) => s.switchPage)
  const addPage = useDashboardStore((s) => s.addPage)
  const renamePage = useDashboardStore((s) => s.renamePage)
  const duplicatePage = useDashboardStore((s) => s.duplicatePage)
  const deletePage = useDashboardStore((s) => s.deletePage)

  const navRef = useRef<HTMLElement>(null)
  const scrollRef = useRef<HTMLElement | null>(null)
  const leaveTimerRef = useRef<number | null>(null)

  const [hovered, setHovered] = useState(false)
  const [focusWithin, setFocusWithin] = useState(false)
  const [manageOpen, setManageOpen] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const [newName, setNewName] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [scrollState, setScrollState] = useState({ left: false, right: false })
  const [tooltip, setTooltip] = useState<{ text: string; centerX: number } | null>(null)

  const isExpanded = hovered || focusWithin || manageOpen || addOpen

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    const left = el.scrollLeft > 2
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 2
    setScrollState((prev) => (prev.left === left && prev.right === right ? prev : { left, right }))
  }, [])

  // Keep edge fade masks and arrows synced when expanding, resizing, or changing pages
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const raf = window.requestAnimationFrame(updateScrollState)
    const timer = window.setTimeout(updateScrollState, 360)
    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateScrollState) : null
    observer?.observe(el)
    return () => {
      window.cancelAnimationFrame(raf)
      window.clearTimeout(timer)
      observer?.disconnect()
    }
  }, [isExpanded, pages.length, activePageId, updateScrollState])

  // Ensure the active pill is scrolled cleanly into view whenever it changes or bar collapses
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const safeId =
      typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
        ? CSS.escape(activePageId)
        : activePageId.replace(/["\\]/g, '\\$&')
    const activeTab = el.querySelector<HTMLElement>(`[data-slide-key="${safeId}"]`)
    if (!activeTab) return
    if (!isExpanded) {
      el.scrollTo({ left: 0, behavior: 'auto' })
      return
    }
    activeTab.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' })
  }, [activePageId, isExpanded])

  // Clean up pending collapse timer on unmount
  useEffect(() => {
    return () => {
      if (leaveTimerRef.current !== null) window.clearTimeout(leaveTimerRef.current)
    }
  }, [])

  const handleBarEnter = () => {
    if (leaveTimerRef.current !== null) {
      window.clearTimeout(leaveTimerRef.current)
      leaveTimerRef.current = null
    }
    setHovered(true)
  }

  const handleBarLeave = () => {
    if (leaveTimerRef.current !== null) window.clearTimeout(leaveTimerRef.current)
    leaveTimerRef.current = window.setTimeout(() => {
      leaveTimerRef.current = null
      setHovered(false)
      setTooltip(null)
    }, COLLAPSE_DELAY_MS)
  }

  const handleFocusCapture = (e: React.FocusEvent<HTMLElement>) => {
    // Only latch expansion for keyboard focus (:focus-visible), never for mouse-click
    // or Radix popover close focus restoration (which would leave the island stuck open).
    if (e.target instanceof HTMLElement && e.target.matches(':focus-visible')) {
      setFocusWithin(true)
    }
  }

  const handlePopoverOpenChange = (
    setter: (open: boolean) => void,
    open: boolean,
    onClose?: () => void,
  ) => {
    setter(open)
    if (!open) {
      onClose?.()
      setFocusWithin(false)
      setTooltip(null)
      if (!navRef.current?.matches(':hover')) {
        setHovered(false)
      }
    }
  }

  const handleCloseAutoFocus = (e: Event) => {
    e.preventDefault()
    setFocusWithin(false)
    setTooltip(null)
    if (!navRef.current?.matches(':hover')) {
      setHovered(false)
    }
  }

  const handleBlurCapture = (e: React.FocusEvent<HTMLElement>) => {
    if (e.relatedTarget instanceof Node && navRef.current?.contains(e.relatedTarget)) return
    setFocusWithin(false)
    setTooltip(null)
  }

  // Translate vertical mouse wheel anywhere on the expanded bar into smooth horizontal scroll
  const handleWheel = (e: React.WheelEvent<HTMLElement>) => {
    const el = scrollRef.current
    if (!el || !isExpanded || el.scrollWidth <= el.clientWidth + 1) return
    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return
    e.preventDefault()
    el.scrollLeft += e.deltaY
    setTooltip(null)
  }

  const scrollByDirection = (dir: -1 | 1) => {
    const el = scrollRef.current
    if (!el) return
    el.scrollBy({ left: dir * SCROLL_STEP_PX, behavior: 'smooth' })
    setTooltip(null)
  }

  const handleTabEnter = (name: string, e: React.PointerEvent<HTMLButtonElement>) => {
    if (!isExpanded || e.pointerType === 'touch') return
    const nav = navRef.current
    const label = e.currentTarget.querySelector<HTMLElement>('.pages-tab-label')
    if (!nav || !label) return
    if (label.scrollWidth <= label.clientWidth + 1) {
      setTooltip(null)
      return
    }
    const navRect = nav.getBoundingClientRect()
    const tabRect = e.currentTarget.getBoundingClientRect()
    setTooltip({
      text: name,
      centerX: tabRect.left + tabRect.width / 2 - navRect.left,
    })
  }

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault()
    addPage(newName)
    handlePopoverOpenChange(setAddOpen, false, () => {
      setNewName('')
    })
  }

  const startRename = (id: string, currentName: string) => {
    setEditingId(id)
    setEditName(currentName)
  }

  const commitRename = (e: React.FormEvent) => {
    e.preventDefault()
    if (editingId) renamePage(editingId, editName)
    setEditingId(null)
    setEditName('')
  }

  const handleTabDoubleClick = (id: string, currentName: string) => {
    startRename(id, currentName)
    setManageOpen(true)
  }

  const handleTabContextMenu = (id: string, currentName: string, e: React.MouseEvent) => {
    e.preventDefault()
    startRename(id, currentName)
    setManageOpen(true)
  }

  const showRestingHint = !isExpanded && pages.length > 1
  const showLeftArrow = isExpanded && scrollState.left
  const showRightArrow = isExpanded && scrollState.right

  return (
    <nav
      ref={navRef}
      aria-label="Dashboard pages"
      data-expanded={isExpanded ? 'true' : 'false'}
      onPointerEnter={handleBarEnter}
      onPointerLeave={handleBarLeave}
      onFocusCapture={handleFocusCapture}
      onBlurCapture={handleBlurCapture}
      onWheel={handleWheel}
      className="glass-panel pages-island relative inline-flex max-w-full items-center gap-1.5 rounded-full p-1.5"
    >
      {/* Left workspace icon -> manage / rename / duplicate / delete pages */}
      <Popover.Root
        open={manageOpen}
        onOpenChange={(open) =>
          handlePopoverOpenChange(setManageOpen, open, () => {
            setEditingId(null)
            setEditName('')
          })
        }
      >
        <Popover.Anchor virtualRef={navRef as React.RefObject<{ getBoundingClientRect: () => DOMRect }>} />
        <Popover.Trigger asChild>
          <button
            type="button"
            title="Manage pages"
            aria-label="Manage pages"
            className="pages-icon-btn flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border transition active:scale-95 focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:outline-none"
          >
            <CopySimple size={15} weight="regular" />
          </button>
        </Popover.Trigger>

        <Popover.Portal>
          <Popover.Content
            side="bottom"
            align="center"
            sideOffset={12}
            collisionPadding={12}
            onCloseAutoFocus={handleCloseAutoFocus}
            className="glass-solid z-50 w-[min(296px,calc(100vw-2rem))] rounded-2xl p-3.5 outline-none"
          >
            <div className="mb-2.5 flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-sm font-semibold">
                <CopySimple size={15} />
                Pages
              </h3>
              <Popover.Close
                aria-label="Close"
                className="cursor-pointer rounded-lg p-1 opacity-65 hover:opacity-100"
              >
                <X size={14} />
              </Popover.Close>
            </div>

            <p className="mb-2.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Each page has its own tasks, bookmarks, and dock. Settings stay shared.
            </p>

            <ul className="glass-scroll m-0 flex max-h-[240px] list-none flex-col gap-1.5 overflow-y-auto p-0">
              {pages.map((page) => {
                const isActive = page.id === activePageId
                const isEditing = editingId === page.id
                const counts = `${page.tasksCount} tasks • ${page.bookmarksCount} links • ${page.dockCount} dock`

                return (
                  <li key={page.id} className="glass-subcard rounded-xl px-2.5 py-2">
                    {isEditing ? (
                      <form
                        onSubmit={commitRename}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            e.preventDefault()
                            setEditingId(null)
                          }
                        }}
                        className="flex items-center gap-1.5"
                      >
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          placeholder="Page name"
                          maxLength={40}
                          autoFocus
                          className="glass-input min-w-0 flex-1 rounded-lg px-2 py-1 text-xs"
                        />
                        <button
                          type="submit"
                          aria-label="Save page name"
                          className="cursor-pointer rounded-lg p-1.5 active:scale-95"
                          style={{
                            backgroundColor: 'var(--primary)',
                            color: 'var(--on-primary)',
                          }}
                        >
                          <Check size={12} weight="bold" />
                        </button>
                      </form>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            switchPage(page.id)
                            handlePopoverOpenChange(setManageOpen, false)
                          }}
                          className="min-w-0 flex-1 cursor-pointer border-0 bg-transparent p-0 text-left focus:outline-none"
                        >
                          <div className="flex items-center gap-1.5">
                            {isActive && (
                              <span
                                className="h-1.5 w-1.5 shrink-0 rounded-full"
                                style={{ backgroundColor: 'var(--primary)' }}
                                aria-hidden="true"
                              />
                            )}
                            <span className="truncate text-[12.5px] font-semibold">
                              {page.name}
                            </span>
                          </div>
                          <p
                            className="mt-0.5 truncate text-[10.5px]"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            {counts}
                          </p>
                        </button>

                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => startRename(page.id, page.name)}
                            aria-label={`Rename ${page.name}`}
                            title="Rename"
                            className="cursor-pointer rounded-md p-1 opacity-65 transition hover:bg-[var(--hover-overlay)] hover:opacity-100"
                          >
                            <PencilSimple size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => duplicatePage(page.id)}
                            aria-label={`Duplicate ${page.name}`}
                            title="Duplicate"
                            className="cursor-pointer rounded-md p-1 opacity-65 transition hover:bg-[var(--hover-overlay)] hover:opacity-100"
                          >
                            <Copy size={13} />
                          </button>
                          <button
                            type="button"
                            disabled={pages.length <= 1}
                            onClick={() => deletePage(page.id)}
                            aria-label={`Delete ${page.name}`}
                            title={pages.length <= 1 ? 'At least one page required' : 'Delete'}
                            className="cursor-pointer rounded-md p-1 opacity-65 transition hover:bg-[var(--hover-overlay)] hover:opacity-100 disabled:cursor-not-allowed disabled:opacity-25"
                            style={{ color: 'var(--danger-text)' }}
                          >
                            <Trash size={13} />
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>

      {/* Left scroll arrow (visible when expanded and scrolled past start) */}
      <button
        type="button"
        tabIndex={showLeftArrow ? 0 : -1}
        aria-label="Scroll pages left"
        data-open={showLeftArrow ? 'true' : 'false'}
        onClick={() => scrollByDirection(-1)}
        className="pages-arrow-btn flex h-8 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border active:scale-95 focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:outline-none"
      >
        <CaretLeft size={14} weight="bold" />
      </button>

      {/* Scrollable capsule track with edge fade masks and sliding active/hover box */}
      <SlidingHighlight
        containerRef={scrollRef}
        activeKey={activePageId}
        layoutKey={`${isExpanded ? 1 : 0}:${pages.map((p) => `${p.id}:${p.name}`).join('|')}`}
        tone="tab"
        pillRadius="rounded-full"
        activeDurationMs={520}
        hoverDurationMs={280}
        role="tablist"
        aria-label="Switch page"
        onScroll={() => {
          updateScrollState()
          if (tooltip) setTooltip(null)
        }}
        containerProps={{
          'data-expanded': isExpanded ? 'true' : 'false',
          'data-fade-left': isExpanded && scrollState.left ? 'true' : 'false',
          'data-fade-right': isExpanded && scrollState.right ? 'true' : 'false',
        }}
        className="pages-scroll flex min-w-0 items-center overflow-x-auto"
      >
        {pages.map((page) => {
          const isActive = page.id === activePageId
          const collapsed = !isExpanded && !isActive
          return (
            <button
              key={page.id}
              type="button"
              role="tab"
              tabIndex={collapsed ? -1 : 0}
              data-slide-key={page.id}
              aria-selected={isActive}
              data-active={isActive ? 'true' : 'false'}
              data-collapsed={collapsed ? 'true' : 'false'}
              onClick={() => {
                if (!isExpanded && pages.length > 1) {
                  setHovered(true)
                  return
                }
                switchPage(page.id)
              }}
              onDoubleClick={() => handleTabDoubleClick(page.id, page.name)}
              onContextMenu={(e) => handleTabContextMenu(page.id, page.name, e)}
              onPointerEnter={(e) => handleTabEnter(page.name, e)}
              onPointerLeave={() => setTooltip(null)}
              className="pages-tab flex h-8 shrink-0 cursor-pointer items-center gap-1.5 overflow-hidden rounded-full border text-[12.5px] active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:outline-none"
            >
              {isActive && <span className="pages-tab-dot" aria-hidden="true" />}
              <span className="pages-tab-label max-w-[116px] truncate">{page.name}</span>
            </button>
          )
        })}
      </SlidingHighlight>

      {/* Right scroll arrow (or minimal › hint when collapsed with multiple pages) */}
      <button
        type="button"
        tabIndex={showRightArrow || showRestingHint ? 0 : -1}
        aria-label={showRestingHint ? 'Show all pages' : 'Scroll pages right'}
        data-open={showRightArrow || showRestingHint ? 'true' : 'false'}
        data-hint={showRestingHint ? 'true' : 'false'}
        onClick={() => {
          if (showRestingHint) {
            setHovered(true)
            return
          }
          scrollByDirection(1)
        }}
        className="pages-arrow-btn flex h-8 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border active:scale-95 focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:outline-none"
      >
        <CaretRight size={14} weight="bold" />
      </button>

      {/* Fixed Add Page button (smoothly revealed on expand) */}
      <Popover.Root
        open={addOpen}
        onOpenChange={(open) =>
          handlePopoverOpenChange(setAddOpen, open, () => {
            setNewName('')
          })
        }
      >
        <Popover.Anchor virtualRef={navRef as React.RefObject<{ getBoundingClientRect: () => DOMRect }>} />
        <Popover.Trigger asChild>
          <button
            type="button"
            tabIndex={isExpanded ? 0 : -1}
            title="New page"
            aria-label="Create new page"
            data-open={isExpanded ? 'true' : 'false'}
            className="pages-add-btn flex h-8 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border active:scale-95 focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:outline-none"
          >
            <Plus size={15} weight="regular" />
          </button>
        </Popover.Trigger>

        <Popover.Portal>
          <Popover.Content
            side="bottom"
            align="center"
            sideOffset={12}
            collisionPadding={12}
            onCloseAutoFocus={handleCloseAutoFocus}
            className="glass-solid z-50 w-[min(264px,calc(100vw-2rem))] rounded-2xl p-3.5 outline-none"
          >
            <div className="mb-2.5 flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-sm font-semibold">
                <Plus size={15} />
                New Page
              </h3>
              <Popover.Close
                aria-label="Close"
                className="cursor-pointer rounded-lg p-1 opacity-65 hover:opacity-100"
              >
                <X size={14} />
              </Popover.Close>
            </div>

            <form onSubmit={handleCreate} className="flex flex-col gap-2.5">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={`Page ${pages.length + 1} (e.g. Work, Dev)`}
                maxLength={40}
                autoFocus
                className="glass-input rounded-xl px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="ml-auto cursor-pointer rounded-xl px-4 py-1.5 text-xs font-semibold transition-transform active:scale-95"
                style={{
                  backgroundColor: 'var(--primary)',
                  color: 'var(--on-primary)',
                }}
              >
                Create Page
              </button>
            </form>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>

      {/* Unclipped hover tooltip showing full untruncated name for truncated tabs */}
      {tooltip && isExpanded && (
        <span
          role="tooltip"
          className="pages-tooltip glass-solid pointer-events-none absolute top-[calc(100%+10px)] z-50 rounded-lg px-2.5 py-1 text-[11px] font-medium whitespace-nowrap"
          style={{
            left: `${tooltip.centerX}px`,
            color: 'var(--text-primary)',
            transform: 'translateX(-50%)',
          }}
        >
          {tooltip.text}
        </span>
      )}
    </nav>
  )
}
