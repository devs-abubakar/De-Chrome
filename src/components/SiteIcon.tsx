import { useEffect, useState } from 'react'
import { BRAND_ICON_PATHS } from '../lib/brandIcons'
import {
  detectIconKey,
  fetchOfflineFavicon,
  getBrandPreset,
  getMonogram,
  subscribeFaviconUpdates,
} from '../lib/favicons'
import { getHostname } from '../lib/url'

interface BrandSvgProps {
  path: string
  color: string
  size?: number | string
  className?: string
}

function BrandSvg({ path, color, size, className }: BrandSvgProps) {
  return (
    <svg
      role="img"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill={color}
      className={className}
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  )
}

interface SiteIconProps {
  title: string
  url: string
  iconKey?: string
  cachedFavicon?: string
  variant: 'row' | 'dock'
  tinted?: boolean
}

export function SiteIcon({
  title,
  url,
  iconKey,
  cachedFavicon,
  variant,
  tinted = false,
}: SiteIconProps) {
  const resolvedKey = detectIconKey(url, iconKey)
  const preset = getBrandPreset(resolvedKey)
  const svgPath = resolvedKey ? BRAND_ICON_PATHS[resolvedKey] : undefined
  const host = getHostname(url).toLowerCase().replace(/\.$/, '')

  const [resolved, setResolved] = useState<{ host: string; src: string | null; failed: boolean }>({
    host,
    src: null,
    failed: false,
  })

  // Load normalized 64x64 WebP logo from shared Cache API (zero base64 state in React)
  useEffect(() => {
    if (svgPath || cachedFavicon || !host) return
    let cancelled = false

    const unsubscribe = subscribeFaviconUpdates((updatedHost, nextSrc) => {
      if (updatedHost === host && !cancelled) {
        setResolved({ host, src: nextSrc, failed: !nextSrc })
      }
    })

    void fetchOfflineFavicon(url).then((src) => {
      if (!cancelled) {
        setResolved({ host, src, failed: false })
      }
    })

    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [svgPath, cachedFavicon, url, host])

  const effectiveFavicon =
    cachedFavicon ||
    (resolved.host === host && !resolved.failed ? resolved.src : null)

  const handleImgError = () => {
    setResolved({ host, src: null, failed: true })
  }

  if (variant === 'dock') {
    if (svgPath && preset) {
      if (tinted) {
        return (
          <div
            className="dock-tinted-tile flex h-full w-full items-center justify-center rounded-[22%] border transition-colors"
            style={{
              backgroundColor: 'var(--primary-container)',
              boxShadow: '0 6px 16px -6px var(--shadow-tint)',
            }}
          >
            <BrandSvg
              path={svgPath}
              color="var(--on-primary-container)"
              className="h-[56%] w-[56%]"
            />
          </div>
        )
      }
      return (
        <div
          className="flex h-full w-full items-center justify-center rounded-[22%] ring-1 ring-black/5"
          style={{
            backgroundColor: preset.bg ?? '#ffffff',
            boxShadow: '0 6px 16px -6px var(--shadow-tint)',
          }}
        >
          <BrandSvg path={svgPath} color={preset.color} className="h-[56%] w-[56%]" />
        </div>
      )
    }

    if (effectiveFavicon) {
      return (
        <div
          className={`flex h-full w-full items-center justify-center overflow-hidden rounded-[22%] border ${
            tinted ? 'dock-tinted-tile' : ''
          }`}
          style={{
            backgroundColor: tinted ? 'var(--primary-container)' : 'var(--surface-solid)',
            borderColor: tinted ? undefined : 'var(--outline-variant)',
            boxShadow: '0 6px 16px -6px var(--shadow-tint)',
          }}
        >
          <img
            src={effectiveFavicon}
            alt=""
            decoding="async"
            loading="lazy"
            onError={handleImgError}
            className={`h-[62%] w-[62%] object-contain ${tinted ? 'dock-tinted-img' : ''}`}
            draggable={false}
          />
        </div>
      )
    }

    return (
      <div
        className={`flex h-full w-full items-center justify-center rounded-[22%] border text-base font-semibold ${
          tinted ? 'dock-tinted-tile' : ''
        }`}
        style={{
          backgroundColor: tinted ? 'var(--primary-container)' : 'var(--surface-card-hover)',
          color: tinted ? 'var(--on-primary-container)' : 'var(--text-primary)',
          borderColor: tinted ? undefined : 'var(--outline-variant)',
          boxShadow: '0 6px 16px -6px var(--shadow-tint)',
        }}
      >
        {getMonogram(title, url)}
      </div>
    )
  }

  // Row variant for Bookmarks panel
  if (svgPath && preset) {
    const needsDarkBg =
      preset.key === 'mdn' ||
      preset.key === 'x' ||
      preset.key === 'linear' ||
      preset.key === 'vercel'
    return (
      <span
        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px]"
        style={
          needsDarkBg
            ? { backgroundColor: preset.bg ?? '#1b1b1b' }
            : preset.key === 'spotify'
              ? { backgroundColor: '#1ED760' }
              : undefined
        }
      >
        <BrandSvg path={svgPath} color={preset.color} size={needsDarkBg ? 12 : 16} />
      </span>
    )
  }

  if (effectiveFavicon) {
    return (
      <img
        src={effectiveFavicon}
        alt=""
        decoding="async"
        loading="lazy"
        onError={handleImgError}
        className="h-4 w-4 shrink-0 rounded-[4px] object-contain"
        draggable={false}
      />
    )
  }

  return (
    <span
      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] text-[10px] font-semibold"
      style={{ backgroundColor: 'var(--primary-container)', color: 'var(--on-primary-container)' }}
    >
      {getMonogram(title, url)}
    </span>
  )
}
