import type { ComponentType } from 'react'
import {
  SiDiscord,
  SiFigma,
  SiGithub,
  SiGmail,
  SiGooglecalendar,
  SiGoogledrive,
  SiLinear,
  SiMdnwebdocs,
  SiNotion,
  SiReddit,
  SiSpotify,
  SiStackoverflow,
  SiTelegram,
  SiVercel,
  SiWikipedia,
  SiX,
  SiYoutube,
} from '@icons-pack/react-simple-icons'
import { detectIconKey, getBrandPreset, getMonogram } from '../lib/favicons'

type SimpleIconComponent = ComponentType<{ size?: number | string; color?: string; className?: string }>

const ICON_MAP: Record<string, SimpleIconComponent> = {
  gmail: SiGmail,
  gcalendar: SiGooglecalendar,
  gdrive: SiGoogledrive,
  youtube: SiYoutube,
  notion: SiNotion,
  github: SiGithub,
  figma: SiFigma,
  spotify: SiSpotify,
  stackoverflow: SiStackoverflow,
  wikipedia: SiWikipedia,
  mdn: SiMdnwebdocs,
  x: SiX,
  reddit: SiReddit,
  discord: SiDiscord,
  linear: SiLinear,
  vercel: SiVercel,
  telegram: SiTelegram,
}

interface SiteIconProps {
  title: string
  url: string
  iconKey?: string
  cachedFavicon?: string
  variant: 'row' | 'dock'
}

export function SiteIcon({ title, url, iconKey, cachedFavicon, variant }: SiteIconProps) {
  const resolvedKey = detectIconKey(url, iconKey)
  const preset = getBrandPreset(resolvedKey)
  const IconComp = resolvedKey ? ICON_MAP[resolvedKey] : undefined

  if (variant === 'dock') {
    if (IconComp && preset) {
      return (
        <div
          className="flex h-full w-full items-center justify-center rounded-[22%] shadow-[0_6px_16px_-6px_rgba(0,0,0,0.28)] ring-1 ring-black/5"
          style={{ backgroundColor: preset.bg ?? '#ffffff' }}
        >
          <IconComp size="100%" color={preset.color} className="h-[56%] w-[56%]" />
        </div>
      )
    }

    if (cachedFavicon) {
      return (
        <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-[22%] bg-white/95 shadow-[0_6px_16px_-6px_rgba(0,0,0,0.28)] ring-1 ring-black/5">
          <img src={cachedFavicon} alt="" className="h-[62%] w-[62%] object-contain" draggable={false} />
        </div>
      )
    }

    return (
      <div
        className="flex h-full w-full items-center justify-center rounded-[22%] text-base font-semibold shadow-[0_6px_16px_-6px_rgba(0,0,0,0.28)] ring-1 ring-black/5"
        style={{ backgroundColor: 'var(--surface-card-hover)', color: 'var(--text-primary)' }}
      >
        {getMonogram(title, url)}
      </div>
    )
  }

  // Row variant for Bookmarks panel
  if (IconComp && preset) {
    const needsDarkBg = preset.key === 'mdn' || preset.key === 'x' || preset.key === 'linear' || preset.key === 'vercel'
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
        <IconComp size={needsDarkBg ? 12 : 16} color={preset.color} />
      </span>
    )
  }

  if (cachedFavicon) {
    return (
      <img
        src={cachedFavicon}
        alt=""
        className="h-4 w-4 shrink-0 rounded-[4px] object-contain"
        draggable={false}
      />
    )
  }

  return (
    <span
      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] text-[10px] font-semibold"
      style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-text)' }}
    >
      {getMonogram(title, url)}
    </span>
  )
}
