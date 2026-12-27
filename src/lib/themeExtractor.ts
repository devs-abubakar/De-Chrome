import {
  Hct,
  argbFromHex,
  hexFromArgb,
  sourceColorFromImage,
  themeFromSourceColor,
} from '@material/material-color-utilities'
import type { GlassMode, ThemeTokens, WallpaperKind } from '../types'

interface Rgb {
  r: number
  g: number
  b: number
}

function hexToRgb(hex: string): Rgb {
  const clean = hex.replace('#', '')
  const normalized =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean
  const num = Number.parseInt(normalized, 16)
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  }
}

function rgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function mixHex(a: string, b: string, t: number): string {
  const c1 = hexToRgb(a)
  const c2 = hexToRgb(b)
  const r = Math.round(c1.r + (c2.r - c1.r) * t)
  const g = Math.round(c1.g + (c2.g - c1.g) * t)
  const bl = Math.round(c1.b + (c2.b - c1.b) * t)
  return `#${[r, g, bl].map((v) => v.toString(16).padStart(2, '0')).join('')}`
}

export function measureImageLuminance(img: HTMLImageElement): number {
  const size = 48
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return 0.72
  ctx.drawImage(img, 0, 0, size, size)
  const { data } = ctx.getImageData(0, 0, size, size)
  let total = 0
  const count = data.length / 4
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] / 255
    const g = data[i + 1] / 255
    const b = data[i + 2] / 255
    total += 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  return count > 0 ? total / count : 0.72
}

/**
 * Generates harmonious, contrast-safe glass tokens from a Material source ARGB color.
 */
export function buildThemeTokens(params: {
  sourceArgb: number
  isDark: boolean
  tintStrength: number
}): ThemeTokens {
  const { sourceArgb, isDark, tintStrength } = params
  const strength = clamp(tintStrength, 0, 1)
  const sourceHct = Hct.fromInt(sourceArgb)
  const isMonochrome = sourceHct.chroma < 12

  const theme = themeFromSourceColor(sourceArgb)
  const primaryPalette = theme.palettes.primary
  const neutralPalette = theme.palettes.neutral

  // Keep chroma tasteful so even neon wallpapers produce calm, refined surfaces
  const safeAccentChroma = isMonochrome ? 6 : clamp(sourceHct.chroma, 18, 48)
  const accentArgb = isDark
    ? Hct.from(sourceHct.hue, safeAccentChroma, 76).toInt()
    : Hct.from(sourceHct.hue, safeAccentChroma, 34).toInt()
  const accentHex = hexFromArgb(accentArgb)

  const neutralLightBase = hexFromArgb(neutralPalette.tone(97))
  const neutralDarkBase = hexFromArgb(neutralPalette.tone(12))
  const tintedLightSurface = isMonochrome
    ? '#f7f7f7'
    : mixHex('#f8f8f8', neutralLightBase, 0.35 + strength * 0.65)
  const tintedDarkSurface = isMonochrome
    ? '#18181b'
    : mixHex('#141417', neutralDarkBase, 0.35 + strength * 0.65)

  const accentTintTarget = hexFromArgb(
    isDark ? primaryPalette.tone(24) : primaryPalette.tone(92),
  )

  const glassSurfaceBase = isDark
    ? mixHex(tintedDarkSurface, accentTintTarget, strength * (isMonochrome ? 0.08 : 0.42))
    : mixHex(tintedLightSurface, accentTintTarget, strength * (isMonochrome ? 0.06 : 0.38))

  const cardSurfaceBase = isDark
    ? mixHex('#232328', accentTintTarget, strength * (isMonochrome ? 0.08 : 0.34))
    : mixHex('#ffffff', accentTintTarget, strength * (isMonochrome ? 0.05 : 0.25))

  const flipBase = isDark
    ? mixHex('#1c1c20', accentTintTarget, strength * (isMonochrome ? 0.08 : 0.35))
    : mixHex('#f6f6f7', accentTintTarget, strength * (isMonochrome ? 0.06 : 0.3))

  if (isDark) {
    return {
      mode: 'dark',
      sourceHex: hexFromArgb(sourceArgb),
      accentHex,
      surfaceGlass: rgba(glassSurfaceBase, 0.68),
      surfaceSolid: rgba(glassSurfaceBase, 0.94),
      surfaceCard: rgba(cardSurfaceBase, 0.56),
      surfaceCardHover: rgba(cardSurfaceBase, 0.74),
      surfaceInput: rgba(cardSurfaceBase, 0.42),
      borderGlass: 'rgba(255, 255, 255, 0.14)',
      borderSubtle: 'rgba(255, 255, 255, 0.09)',
      highlightInset: 'inset 0 1px 0 rgba(255, 255, 255, 0.14)',
      textPrimary: '#f4f4f5',
      textMuted: 'rgba(244, 244, 245, 0.64)',
      accentSoft: rgba(accentHex, 0.22),
      accentText: hexFromArgb(Hct.from(sourceHct.hue, safeAccentChroma, 86).toInt()),
      dangerSoft: 'rgba(239, 68, 68, 0.22)',
      dangerText: '#fca5a5',
      warnSoft: 'rgba(245, 158, 11, 0.22)',
      warnText: '#fcd34d',
      flipBg: rgba(flipBase, 0.88),
      flipDivider: 'rgba(255, 255, 255, 0.12)',
      flipText: '#f4f4f5',
      wordmarkColor: 'rgba(255, 255, 255, 0.94)',
      shadowTint: 'rgba(0, 0, 0, 0.42)',
    }
  }

  return {
    mode: 'light',
    sourceHex: hexFromArgb(sourceArgb),
    accentHex,
    surfaceGlass: rgba(glassSurfaceBase, 0.72),
    surfaceSolid: rgba(glassSurfaceBase, 0.94),
    surfaceCard: rgba(cardSurfaceBase, 0.72),
    surfaceCardHover: rgba(cardSurfaceBase, 0.9),
    surfaceInput: rgba(cardSurfaceBase, 0.52),
    borderGlass: 'rgba(255, 255, 255, 0.68)',
    borderSubtle: 'rgba(15, 23, 42, 0.09)',
    highlightInset: 'inset 0 1px 0 rgba(255, 255, 255, 0.82)',
    textPrimary: '#18181b',
    textMuted: 'rgba(24, 24, 27, 0.58)',
    accentSoft: rgba(accentHex, 0.14),
    accentText: accentHex,
    dangerSoft: 'rgba(220, 38, 38, 0.12)',
    dangerText: '#b91c1c',
    warnSoft: 'rgba(217, 119, 6, 0.13)',
    warnText: '#92400e',
    flipBg: rgba(flipBase, 0.92),
    flipDivider: 'rgba(24, 24, 27, 0.14)',
    flipText: '#1c1917',
    wordmarkColor: 'rgba(255, 255, 255, 0.95)',
    shadowTint: rgba(isMonochrome ? '#18181b' : hexFromArgb(neutralPalette.tone(18)), 0.18),
  }
}

export const DEFAULT_THEME_TOKENS: ThemeTokens = buildThemeTokens({
  sourceArgb: argbFromHex('#52525b'),
  isDark: false,
  tintStrength: 0.45,
})

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.decoding = 'async'
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Failed to load wallpaper image'))
    img.src = src
  })
}

function captureVideoFrame(src: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video')
    video.muted = true
    video.playsInline = true
    video.preload = 'auto'
    video.crossOrigin = 'anonymous'

    let settled = false
    const finish = (err: Error | null, dataUrl?: string) => {
      if (settled) return
      settled = true
      video.pause()
      video.removeAttribute('src')
      video.load()
      if (err || !dataUrl) reject(err ?? new Error('Could not capture video frame'))
      else resolve(dataUrl)
    }

    const draw = () => {
      const maxDim = 160
      const vw = video.videoWidth || 160
      const vh = video.videoHeight || 90
      const ratio = Math.min(1, maxDim / Math.max(vw, vh))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(vw * ratio))
      canvas.height = Math.max(1, Math.round(vh * ratio))
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        finish(new Error('No 2D canvas context'))
        return
      }
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
      try {
        finish(null, canvas.toDataURL('image/jpeg', 0.8))
      } catch (err) {
        finish(err instanceof Error ? err : new Error('Canvas tainted'))
      }
    }

    video.onloadeddata = () => {
      const targetTime = Math.min(0.15, (video.duration || 0) * 0.1)
      if (targetTime > 0 && Number.isFinite(targetTime)) {
        video.currentTime = targetTime
      } else {
        draw()
      }
    }
    video.onseeked = draw
    video.onerror = () => finish(new Error('Failed to load wallpaper video'))
    video.src = src
  })
}

export async function extractThemeFromWallpaper(params: {
  imageSrc: string
  mediaKind?: WallpaperKind
  glassMode: GlassMode
  autoTheme: boolean
  manualAccent: string
  tintStrength: number
}): Promise<ThemeTokens> {
  const {
    imageSrc,
    mediaKind = 'image',
    glassMode,
    autoTheme,
    manualAccent,
    tintStrength,
  } = params
  try {
    const resolvedSrc = mediaKind === 'video' ? await captureVideoFrame(imageSrc) : imageSrc
    const img = await loadImage(resolvedSrc)
    const luminance = measureImageLuminance(img)
    const isDark =
      glassMode === 'auto' ? luminance < 0.46 : glassMode === 'dark'

    let sourceArgb = argbFromHex(manualAccent)
    if (autoTheme) {
      // Downscale before handing to Material Color Utilities so large wallpapers stay fast
      const thumb = document.createElement('canvas')
      const maxDim = 128
      const ratio = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1))
      thumb.width = Math.max(1, Math.round((img.naturalWidth || 128) * ratio))
      thumb.height = Math.max(1, Math.round((img.naturalHeight || 128) * ratio))
      const ctx = thumb.getContext('2d')
      if (ctx) {
        ctx.drawImage(img, 0, 0, thumb.width, thumb.height)
        const thumbImg = await loadImage(thumb.toDataURL('image/jpeg', 0.8))
        sourceArgb = await sourceColorFromImage(thumbImg)
      } else {
        sourceArgb = await sourceColorFromImage(img)
      }
    }

    return buildThemeTokens({ sourceArgb, isDark, tintStrength })
  } catch {
    const isDark = glassMode === 'dark'
    return buildThemeTokens({
      sourceArgb: argbFromHex(manualAccent || '#52525b'),
      isDark,
      tintStrength,
    })
  }
}

export function applyThemeTokens(tokens: ThemeTokens): void {
  const root = document.documentElement.style
  root.setProperty('--surface-glass', tokens.surfaceGlass)
  root.setProperty('--surface-solid', tokens.surfaceSolid)
  root.setProperty('--surface-card', tokens.surfaceCard)
  root.setProperty('--surface-card-hover', tokens.surfaceCardHover)
  root.setProperty('--surface-input', tokens.surfaceInput)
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
