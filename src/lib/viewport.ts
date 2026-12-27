import type { PanelOffset } from '../types'

const EDGE_MARGIN = 12

/**
 * Clamps a draggable panel's translate offset so its full box remains inside
 * the current viewport after drag end or window resize.
 */
export function clampPanelOffset(
  el: HTMLElement | null,
  desiredOffset: PanelOffset,
  currentAppliedOffset: PanelOffset,
): PanelOffset {
  if (!el) return desiredOffset
  const rect = el.getBoundingClientRect()
  // Recover natural (untranslated) box coordinates
  const naturalLeft = rect.left - currentAppliedOffset.x
  const naturalTop = rect.top - currentAppliedOffset.y

  const minX = EDGE_MARGIN - naturalLeft
  const maxX = Math.max(minX, window.innerWidth - EDGE_MARGIN - (naturalLeft + rect.width))
  const minY = EDGE_MARGIN - naturalTop
  const maxY = Math.max(minY, window.innerHeight - EDGE_MARGIN - (naturalTop + rect.height))

  return {
    x: Math.round(Math.min(maxX, Math.max(minX, desiredOffset.x))),
    y: Math.round(Math.min(maxY, Math.max(minY, desiredOffset.y))),
  }
}
