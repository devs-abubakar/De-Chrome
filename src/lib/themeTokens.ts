import type { ColorSchemeVariant, ThemeTokens } from '../types'

const THEME_CACHE_KEY = 'dechrome-theme-tokens-v3'

export const COLOR_SCHEME_OPTIONS: { value: ColorSchemeVariant; label: string }[] = [
  { value: 'tonal-spot', label: 'Tonal Spot' },
  { value: 'content', label: 'Content' },
  { value: 'fidelity', label: 'Fidelity' },
  { value: 'vibrant', label: 'Vibrant' },
  { value: 'neutral', label: 'Neutral' },
  { value: 'monochrome', label: 'Monochrome' },
  { value: 'expressive', label: 'Expressive' },
]

export const DEFAULT_THEME_TOKENS: ThemeTokens = {
  mode: 'light',
  sourceHex: '#52525b',
  primaryHex: '#3f3f46',
  onPrimaryHex: '#ffffff',
  primaryContainer: 'rgba(228, 228, 231, 0.92)',
  onPrimaryContainer: '#18181b',
  secondaryHex: '#52525b',
  secondaryContainer: 'rgba(228, 228, 231, 0.85)',
  onSecondaryContainer: '#18181b',
  tertiaryHex: '#635d4b',
  tertiaryContainer: 'rgba(235, 226, 200, 0.88)',
  onTertiaryContainer: '#262113',
  errorHex: '#b91c1c',
  onErrorHex: '#ffffff',
  errorContainer: 'rgba(254, 226, 226, 0.9)',
  onErrorContainer: '#7f1d1d',
  outline: '#71717a',
  outlineVariant: 'rgba(24, 24, 27, 0.12)',
  surfaceGlass: 'rgba(246, 246, 247, 0.76)',
  surfaceSolid: 'rgba(248, 248, 249, 0.95)',
  surfaceCard: 'rgba(255, 255, 255, 0.78)',
  surfaceCardHover: 'rgba(255, 255, 255, 0.94)',
  surfaceInput: 'rgba(255, 255, 255, 0.6)',
  hoverOverlay: 'rgba(24, 24, 27, 0.07)',
  borderGlass: 'rgba(255, 255, 255, 0.74)',
  borderSubtle: 'rgba(24, 24, 27, 0.1)',
  highlightInset: 'inset 0 1px 0 rgba(255, 255, 255, 0.85)',
  textPrimary: '#18181b',
  textMuted: 'rgba(24, 24, 27, 0.62)',
  accentHex: '#3f3f46',
  accentSoft: 'rgba(228, 228, 231, 0.88)',
  accentText: '#18181b',
  dangerSoft: 'rgba(254, 226, 226, 0.9)',
  dangerText: '#7f1d1d',
  warnSoft: 'rgba(235, 226, 200, 0.88)',
  warnText: '#262113',
  flipBg: 'rgba(247, 247, 248, 0.92)',
  flipDivider: 'rgba(24, 24, 27, 0.16)',
  flipText: '#18181b',
  wordmarkColor: '#18181b',
  shadowTint: 'rgba(24, 24, 27, 0.2)',
}

export function applyThemeTokens(tokens: ThemeTokens): void {
  const root = document.documentElement.style
  root.setProperty('--primary', tokens.primaryHex)
  root.setProperty('--on-primary', tokens.onPrimaryHex)
  root.setProperty('--primary-container', tokens.primaryContainer)
  root.setProperty('--on-primary-container', tokens.onPrimaryContainer)
  root.setProperty('--secondary', tokens.secondaryHex)
  root.setProperty('--secondary-container', tokens.secondaryContainer)
  root.setProperty('--on-secondary-container', tokens.onSecondaryContainer)
  root.setProperty('--tertiary', tokens.tertiaryHex)
  root.setProperty('--tertiary-container', tokens.tertiaryContainer)
  root.setProperty('--on-tertiary-container', tokens.onTertiaryContainer)
  root.setProperty('--error', tokens.errorHex)
  root.setProperty('--on-error', tokens.onErrorHex)
  root.setProperty('--error-container', tokens.errorContainer)
  root.setProperty('--on-error-container', tokens.onErrorContainer)
  root.setProperty('--outline', tokens.outline)
  root.setProperty('--outline-variant', tokens.outlineVariant)

  root.setProperty('--surface-glass', tokens.surfaceGlass)
  root.setProperty('--surface-solid', tokens.surfaceSolid)
  root.setProperty('--surface-card', tokens.surfaceCard)
  root.setProperty('--surface-card-hover', tokens.surfaceCardHover)
  root.setProperty('--surface-input', tokens.surfaceInput)
  root.setProperty('--hover-overlay', tokens.hoverOverlay)
  root.setProperty('--border-glass', tokens.borderGlass)
  root.setProperty('--border-subtle', tokens.borderSubtle)
  root.setProperty('--highlight-inset', tokens.highlightInset)
  root.setProperty('--text-primary', tokens.textPrimary)
  root.setProperty('--text-muted', tokens.textMuted)

  root.setProperty('--accent', tokens.accentHex)
  root.setProperty('--accent-soft', tokens.accentSoft)
  root.setProperty('--accent-text', tokens.accentText)
  root.setProperty('--danger-soft', tokens.dangerSoft)
  root.setProperty('--danger-text', tokens.dangerText)
  root.setProperty('--warn-soft', tokens.warnSoft)
  root.setProperty('--warn-text', tokens.warnText)
  root.setProperty('--flip-bg', tokens.flipBg)
  root.setProperty('--flip-divider', tokens.flipDivider)
  root.setProperty('--flip-text', tokens.flipText)
  root.setProperty('--wordmark-color', tokens.wordmarkColor)
  root.setProperty('--shadow-tint', tokens.shadowTint)
  document.documentElement.dataset.glassMode = tokens.mode
}

/**
 * Tiny synchronous localStorage paint cache (~1 KB) so new tabs apply
 * wallpaper-matched CSS variables BEFORE async IndexedDB hydration finishes.
 */
export function readCachedThemeTokens(): ThemeTokens | null {
  try {
    const raw = window.localStorage.getItem(THEME_CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as ThemeTokens
    return typeof parsed?.primaryHex === 'string' && typeof parsed?.onPrimaryHex === 'string'
      ? parsed
      : null
  } catch {
    return null
  }
}

export function writeCachedThemeTokens(tokens: ThemeTokens): void {
  try {
    window.localStorage.setItem(THEME_CACHE_KEY, JSON.stringify(tokens))
  } catch {
    // Ignore storage quota errors
  }
}
