import {
  Hct,
  MaterialDynamicColors,
  QuantizerCelebi,
  SchemeContent,
  SchemeExpressive,
  SchemeFidelity,
  SchemeMonochrome,
  SchemeNeutral,
  SchemeTonalSpot,
  SchemeVibrant,
  Score,
  argbFromHex,
  argbFromRgb,
  hexFromArgb,
  type DynamicScheme,
} from '@material/material-color-utilities'
import type {
  ColorSchemeVariant,
  ExtractedPalette,
  GlassMode,
  ThemeTokens,
  WallpaperKind,
} from '../types'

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

function angularHueDiff(a: number, b: number): number {
  const d = Math.abs(a - b) % 360
  return d > 180 ? 360 - d : d
}

function createMaterialScheme(
  variant: ColorSchemeVariant,
  seedHct: Hct,
  isDark: boolean,
  contrastLevel = 0,
): DynamicScheme {
  switch (variant) {
    case 'content':
      return new SchemeContent(seedHct, isDark, contrastLevel)
    case 'fidelity':
      return new SchemeFidelity(seedHct, isDark, contrastLevel)
    case 'vibrant':
      return new SchemeVibrant(seedHct, isDark, contrastLevel)
    case 'neutral':
      return new SchemeNeutral(seedHct, isDark, contrastLevel)
    case 'monochrome':
      return new SchemeMonochrome(seedHct, isDark, contrastLevel)
    case 'expressive':
      return new SchemeExpressive(seedHct, isDark, contrastLevel)
    case 'tonal-spot':
    default:
      return new SchemeTonalSpot(seedHct, isDark, contrastLevel)
  }
}

/**
 * Extracts a wallpaper's dominant mood color + harmonious seed + weighted luminance
 * using QuantizerCelebi directly on downscaled RGBA pixels (zero double-encoding).
 */
function analyzeImagePixels(canvas: HTMLCanvasElement): ExtractedPalette {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) {
    return {
      surfaceArgb: argbFromHex('#52525b'),
      accentArgb: argbFromHex('#3f3f46'),
      luminance: 0.72,
      isMonochrome: true,
    }
  }

  const { width, height } = canvas
  const { data } = ctx.getImageData(0, 0, width, height)
  const pixels: number[] = []
  let weightedLumSum = 0
  let weightTotal = 0
  let chromaSum = 0
  let chromaCount = 0

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      if (data[i + 3] < 128) continue
      const r = data[i]
      const g = data[i + 1]
      const b = data[i + 2]

      pixels.push(argbFromRgb(r, g, b))

      const nx = x / width - 0.5
      const ny = y / height - 0.5
      const dist = Math.sqrt(nx * nx + ny * ny)
      const weight = dist < 0.38 ? 1.5 : 0.85

      weightedLumSum += ((0.2126 * r + 0.7152 * g + 0.0722 * b) / 255) * weight
      weightTotal += weight

      chromaSum += Math.max(r, g, b) - Math.min(r, g, b)
      chromaCount++
    }
  }

  const luminance = weightTotal > 0 ? weightedLumSum / weightTotal : 0.72
  const avgSaturationSpread = chromaCount > 0 ? chromaSum / chromaCount : 0
  const isMonochrome = avgSaturationSpread < 16

  if (pixels.length === 0 || isMonochrome) {
    return {
      surfaceArgb: argbFromHex('#52525b'),
      accentArgb: argbFromHex('#3f3f46'),
      luminance,
      isMonochrome: true,
    }
  }

  const quantized = QuantizerCelebi.quantize(pixels, 128)
  const entries = [...quantized.entries()]
  const totalPop = entries.reduce((acc, [, count]) => acc + count, 0) || 1

  const bucketWeights = new Float64Array(24)
  const bucketHueSin = new Float64Array(24)
  const bucketHueCos = new Float64Array(24)
  const bucketChromaSum = new Float64Array(24)
  const bucketWeightRaw = new Float64Array(24)
  let meaningfulChromaPop = 0

  for (const [argb, count] of entries) {
    const hct = Hct.fromInt(argb)
    if (hct.tone < 6 || hct.tone > 96 || hct.chroma < 8) continue

    const share = count / totalPop
    // Dampen extreme chroma so vast atmospheric hues beat tiny neon specks
    const w = share * Math.min(40, hct.chroma) ** 0.45
    const idx = Math.floor((((hct.hue % 360) + 360) % 360) / 15) % 24
    const rad = (hct.hue * Math.PI) / 180

    bucketWeights[idx] += w
    bucketHueSin[idx] += Math.sin(rad) * w
    bucketHueCos[idx] += Math.cos(rad) * w
    bucketChromaSum[idx] += hct.chroma * w
    bucketWeightRaw[idx] += w
    meaningfulChromaPop += share
  }

  if (meaningfulChromaPop < 0.04) {
    return {
      surfaceArgb: argbFromHex('#52525b'),
      accentArgb: argbFromHex('#3f3f46'),
      luminance,
      isMonochrome: true,
    }
  }

  let bestBucket = 0
  let bestScore = -1
  for (let i = 0; i < 24; i++) {
    const prev = (i + 23) % 24
    const next = (i + 1) % 24
    const combined = bucketWeights[i] + bucketWeights[prev] * 0.45 + bucketWeights[next] * 0.45
    if (combined > bestScore) {
      bestScore = combined
      bestBucket = i
    }
  }

  const wSum = bucketWeightRaw[bestBucket] || 1
  const dominantHue =
    ((Math.atan2(bucketHueSin[bestBucket], bucketHueCos[bestBucket]) * 180) / Math.PI + 360) % 360
  const dominantChroma = clamp(bucketChromaSum[bestBucket] / wSum, 16, 60)
  const surfaceArgb = Hct.from(dominantHue, dominantChroma, 50).toInt()

  const ranked = Score.score(quantized, { desired: 4, filter: true })
  let accentArgb = surfaceArgb
  for (const candidate of ranked) {
    const ch = Hct.fromInt(candidate)
    if (angularHueDiff(ch.hue, dominantHue) <= 60) {
      accentArgb = Hct.from(ch.hue, clamp(ch.chroma, 28, 72), 48).toInt()
      break
    }
  }

  return {
    surfaceArgb,
    accentArgb,
    luminance,
    isMonochrome: false,
  }
}

/**
 * Generates official Material 3 / Ambxst-style semantic color roles using
 * @material/material-color-utilities DynamicScheme & MaterialDynamicColors.
 */
export function buildThemeTokens(params: {
  palette: ExtractedPalette
  glassMode: GlassMode
  colorScheme: ColorSchemeVariant
  autoTheme: boolean
  manualAccent: string
  tintStrength: number
}): ThemeTokens {
  const { palette, glassMode, colorScheme, autoTheme, manualAccent, tintStrength } = params
  const strength = clamp(tintStrength, 0, 1)
  const isDark = glassMode === 'auto' ? palette.luminance < 0.46 : glassMode === 'dark'

  const effectiveVariant: ColorSchemeVariant =
    autoTheme && palette.isMonochrome ? 'monochrome' : colorScheme

  const seedArgb = autoTheme
    ? palette.isMonochrome
      ? argbFromHex('#52525b')
      : effectiveVariant === 'content' || effectiveVariant === 'fidelity'
        ? palette.surfaceArgb
        : palette.accentArgb
    : argbFromHex(manualAccent || '#475569')

  const seedHct = Hct.fromInt(seedArgb)
  const scheme = createMaterialScheme(effectiveVariant, seedHct, isDark, 0)

  const role = (dc: { getArgb: (s: DynamicScheme) => number }) => hexFromArgb(dc.getArgb(scheme))

  const primaryHex = role(MaterialDynamicColors.primary)
  const onPrimaryHex = role(MaterialDynamicColors.onPrimary)
  const primaryContainerHex = role(MaterialDynamicColors.primaryContainer)
  const onPrimaryContainer = role(MaterialDynamicColors.onPrimaryContainer)

  const secondaryHex = role(MaterialDynamicColors.secondary)
  const secondaryContainerHex = role(MaterialDynamicColors.secondaryContainer)
  const onSecondaryContainer = role(MaterialDynamicColors.onSecondaryContainer)

  const tertiaryHex = role(MaterialDynamicColors.tertiary)
  const tertiaryContainerHex = role(MaterialDynamicColors.tertiaryContainer)
  const onTertiaryContainer = role(MaterialDynamicColors.onTertiaryContainer)

  const errorHex = role(MaterialDynamicColors.error)
  const onErrorHex = role(MaterialDynamicColors.onError)
  const errorContainerHex = role(MaterialDynamicColors.errorContainer)
  const onErrorContainer = role(MaterialDynamicColors.onErrorContainer)

  const surfaceContainerLow = role(MaterialDynamicColors.surfaceContainerLow)
  const surfaceContainer = role(MaterialDynamicColors.surfaceContainer)
  const surfaceContainerHigh = role(MaterialDynamicColors.surfaceContainerHigh)
  const surfaceContainerHighest = role(MaterialDynamicColors.surfaceContainerHighest)
  const onSurface = role(MaterialDynamicColors.onSurface)
  const onSurfaceVariant = role(MaterialDynamicColors.onSurfaceVariant)
  const outline = role(MaterialDynamicColors.outline)
  const outlineVariantHex = role(MaterialDynamicColors.outlineVariant)
  const shadowHex = role(MaterialDynamicColors.shadow)

  // tintStrength blends cleanly from airy frosted glass (0%) to rich solid Matugen surfaces (100%)
  const glassAlpha = isDark ? 0.56 + strength * 0.34 : 0.62 + strength * 0.3
  const cardAlpha = isDark ? 0.54 + strength * 0.32 : 0.6 + strength * 0.3
  const hoverAlpha = isDark ? 0.72 + strength * 0.22 : 0.78 + strength * 0.18
  const inputAlpha = isDark ? 0.48 + strength * 0.3 : 0.52 + strength * 0.28
  const solidAlpha = isDark ? 0.92 + strength * 0.06 : 0.93 + strength * 0.05
  const flipAlpha = isDark ? 0.8 + strength * 0.16 : 0.84 + strength * 0.14

  return {
    mode: isDark ? 'dark' : 'light',
    sourceHex: hexFromArgb(seedArgb),
    primaryHex,
    onPrimaryHex,
    primaryContainer: rgba(primaryContainerHex, 0.92),
    onPrimaryContainer,
    secondaryHex,
    secondaryContainer: rgba(secondaryContainerHex, 0.88),
    onSecondaryContainer,
    tertiaryHex,
    tertiaryContainer: rgba(tertiaryContainerHex, 0.9),
    onTertiaryContainer,
    errorHex,
    onErrorHex,
    errorContainer: rgba(errorContainerHex, 0.9),
    onErrorContainer,
    outline,
    outlineVariant: rgba(outlineVariantHex, isDark ? 0.58 : 0.72),

    surfaceGlass: rgba(surfaceContainerLow, glassAlpha),
    surfaceSolid: rgba(surfaceContainer, solidAlpha),
    surfaceCard: rgba(surfaceContainerHigh, cardAlpha),
    surfaceCardHover: rgba(surfaceContainerHighest, hoverAlpha),
    surfaceInput: rgba(surfaceContainerHighest, inputAlpha),
    hoverOverlay: rgba(onSurface, isDark ? 0.1 : 0.07),
    borderGlass: isDark ? rgba(outlineVariantHex, 0.58) : rgba('#ffffff', 0.68),
    borderSubtle: rgba(outlineVariantHex, isDark ? 0.42 : 0.62),
    highlightInset: isDark
      ? `inset 0 1px 0 ${rgba(onSurface, 0.12)}`
      : 'inset 0 1px 0 rgba(255, 255, 255, 0.78)',
    textPrimary: onSurface,
    textMuted: onSurfaceVariant,

    // Keep aliases aligned with official M3 tokens
    accentHex: primaryHex,
    accentSoft: rgba(primaryContainerHex, 0.9),
    accentText: onPrimaryContainer,
    dangerSoft: rgba(errorContainerHex, 0.9),
    dangerText: onErrorContainer,
    warnSoft: rgba(tertiaryContainerHex, 0.9),
    warnText: onTertiaryContainer,
    flipBg: rgba(surfaceContainer, flipAlpha),
    flipDivider: rgba(outlineVariantHex, isDark ? 0.7 : 0.8),
    flipText: onSurface,
    wordmarkColor: onSurface,
    shadowTint: rgba(shadowHex, isDark ? 0.48 : 0.2),
  }
}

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

function drawVideoFrameToCanvas(src: string, maxDim = 64): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video')
    video.muted = true
    video.playsInline = true
    video.preload = 'auto'
    video.crossOrigin = 'anonymous'

    let settled = false
    const finish = (err: Error | null, canvas?: HTMLCanvasElement) => {
      if (settled) return
      settled = true
      video.pause()
      video.removeAttribute('src')
      video.load()
      if (err || !canvas) reject(err ?? new Error('Could not capture video frame'))
      else resolve(canvas)
    }

    const draw = () => {
      const vw = video.videoWidth || 64
      const vh = video.videoHeight || 64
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
      finish(null, canvas)
    }

    video.onloadeddata = () => {
      const targetTime = Math.min(0.25, (video.duration || 0) * 0.12)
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

function drawImageToCanvas(img: HTMLImageElement, maxDim = 64): HTMLCanvasElement {
  const nw = img.naturalWidth || 64
  const nh = img.naturalHeight || 64
  const ratio = Math.min(1, maxDim / Math.max(nw, nh))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(nw * ratio))
  canvas.height = Math.max(1, Math.round(nh * ratio))
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  }
  return canvas
}

/**
 * Extracts and returns a compact, cacheable wallpaper palette.
 */
export async function extractWallpaperPalette(
  imageSrc: string,
  mediaKind: WallpaperKind = 'image',
): Promise<ExtractedPalette> {
  try {
    const canvas =
      mediaKind === 'video'
        ? await drawVideoFrameToCanvas(imageSrc, 64)
        : drawImageToCanvas(await loadImage(imageSrc), 64)
    return analyzeImagePixels(canvas)
  } catch {
    return {
      surfaceArgb: argbFromHex('#52525b'),
      accentArgb: argbFromHex('#3f3f46'),
      luminance: 0.72,
      isMonochrome: true,
    }
  }
}
