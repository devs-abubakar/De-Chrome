import { useEffect, useRef, useState } from 'react'
import defaultWallpaper from './assets/base_image.webp'
import { BookmarksPanel } from './components/BookmarksPanel'
import { Dock } from './components/Dock'
import { FlipClock } from './components/FlipClock'
import { ProfilePopover } from './components/ProfilePopover'
import { SearchCenter } from './components/SearchCenter'
import { TasksPanel } from './components/TasksPanel'
import { Toaster } from './components/ui/Sonner'
import { evictFaviconMemo } from './lib/favicons'
import {
  drainQuickSaveInbox,
  getChromeProfileEmail,
  subscribeToQuickSaveInbox,
} from './lib/inbox'
import { notify } from './lib/notify'
import { loadBlobAsset } from './lib/storage'
import { applyThemeTokens } from './lib/themeTokens'
import { useDashboardStore } from './store/useDashboardStore'

function App() {
  const hydrated = useDashboardStore((s) => s.hydrated)
  const wallpaperPreset = useDashboardStore((s) => s.settings.wallpaperPreset)
  const wallpaperKind = useDashboardStore((s) => s.settings.wallpaperKind)
  const wallpaperPaused = useDashboardStore((s) => s.settings.wallpaperPaused)
  const lowRamMode = useDashboardStore((s) => s.settings.lowRamMode)
  const customWallpaperKey = useDashboardStore((s) => s.settings.customWallpaperKey)
  const glassMode = useDashboardStore((s) => s.settings.glassMode)
  const colorScheme = useDashboardStore((s) => s.settings.colorScheme)
  const autoTheme = useDashboardStore((s) => s.settings.autoTheme)
  const manualAccent = useDashboardStore((s) => s.settings.manualAccent)
  const tintStrength = useDashboardStore((s) => s.settings.tintStrength)
  const themeTokens = useDashboardStore((s) => s.themeTokens)
  const extractedPalette = useDashboardStore((s) => s.extractedPalette)
  const paletteCacheKey = useDashboardStore((s) => s.paletteCacheKey)
  const setThemeTokens = useDashboardStore((s) => s.setThemeTokens)
  const setExtractedPalette = useDashboardStore((s) => s.setExtractedPalette)
  const importQuickSaves = useDashboardStore((s) => s.importQuickSaves)

  const [wallpaperUrl, setWallpaperUrl] = useState<string>(defaultWallpaper)
  const [posterUrl, setPosterUrl] = useState<string | null>(null)
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  const [profileEmail, setProfileEmail] = useState<string | null>(null)
  const [wallpaperVersion, setWallpaperVersion] = useState(0)
  const [avatarVersion, setAvatarVersion] = useState(0)
  const [tabHidden, setTabHidden] = useState(() =>
    typeof document !== 'undefined' ? document.hidden : false,
  )
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  )

  const wallpaperObjRef = useRef<string | null>(null)
  const posterObjRef = useRef<string | null>(null)
  const avatarObjRef = useRef<string | null>(null)
  const videoRef = useRef<HTMLVideoElement>(null)

  // Apply persisted/sync-cached theme tokens immediately for zero-flash paint
  useEffect(() => {
    applyThemeTokens(themeTokens)
  }, [themeTokens])

  // Apply Low-RAM / Lite mode attribute on root (disables GPU backdrop-filter surfaces)
  useEffect(() => {
    document.documentElement.dataset.lowRam = lowRamMode ? 'true' : 'false'
  }, [lowRamMode])

  // Track tab visibility, OS reduced-motion preference, and evict icon cache after 30s hidden
  useEffect(() => {
    let evictTimer: number | null = null
    const onVisibility = () => {
      const hidden = document.hidden
      setTabHidden(hidden)
      if (hidden) {
        evictTimer = window.setTimeout(() => {
          evictFaviconMemo()
        }, 30_000)
      } else if (evictTimer !== null) {
        window.clearTimeout(evictTimer)
        evictTimer = null
      }
    }
    document.addEventListener('visibilitychange', onVisibility)

    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onMotionChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches)
    mq.addEventListener('change', onMotionChange)

    return () => {
      if (evictTimer !== null) window.clearTimeout(evictTimer)
      document.removeEventListener('visibilitychange', onVisibility)
      mq.removeEventListener('change', onMotionChange)
    }
  }, [])

  // Load offline binary assets in parallel (eliminating sequential IDB waterfall)
  useEffect(() => {
    if (!hydrated) return
    let cancelled = false

    const loadAssets = async () => {
      const {
        wallpaperPreset: preset,
        customWallpaperKey: wpKey,
        wallpaperPosterKey: pKey,
        avatarKey,
      } = useDashboardStore.getState().settings

      const [wpBlob, posterBlob, avBlob] = await Promise.all([
        preset === 'custom' && wpKey ? loadBlobAsset(wpKey) : Promise.resolve(null),
        preset === 'custom' && pKey ? loadBlobAsset(pKey) : Promise.resolve(null),
        avatarKey ? loadBlobAsset(avatarKey) : Promise.resolve(null),
      ])

      if (cancelled) return

      if (preset === 'custom' && wpBlob) {
        const nextUrl = URL.createObjectURL(wpBlob)
        if (wallpaperObjRef.current) URL.revokeObjectURL(wallpaperObjRef.current)
        wallpaperObjRef.current = nextUrl
        setWallpaperUrl(nextUrl)
      } else {
        if (wallpaperObjRef.current) {
          URL.revokeObjectURL(wallpaperObjRef.current)
          wallpaperObjRef.current = null
        }
        setWallpaperUrl(defaultWallpaper)
      }

      if (preset === 'custom' && posterBlob) {
        const nextPoster = URL.createObjectURL(posterBlob)
        if (posterObjRef.current) URL.revokeObjectURL(posterObjRef.current)
        posterObjRef.current = nextPoster
        setPosterUrl(nextPoster)
      } else {
        if (posterObjRef.current) {
          URL.revokeObjectURL(posterObjRef.current)
          posterObjRef.current = null
        }
        setPosterUrl(null)
      }

      if (avBlob) {
        const nextUrl = URL.createObjectURL(avBlob)
        if (avatarObjRef.current) URL.revokeObjectURL(avatarObjRef.current)
        avatarObjRef.current = nextUrl
        setAvatarUrl(nextUrl)
      } else {
        if (avatarObjRef.current) {
          URL.revokeObjectURL(avatarObjRef.current)
          avatarObjRef.current = null
        }
        setAvatarUrl(null)
      }
    }

    void loadAssets()
    return () => {
      cancelled = true
    }
  }, [hydrated, wallpaperVersion, avatarVersion])

  // Fetch Chrome profile email silently for the default avatar initial
  useEffect(() => {
    let cancelled = false
    void getChromeProfileEmail().then((email) => {
      if (!cancelled) setProfileEmail(email)
    })
    return () => {
      cancelled = true
    }
  }, [])

  // Revoke any active object URLs on unmount
  useEffect(() => {
    return () => {
      if (wallpaperObjRef.current) URL.revokeObjectURL(wallpaperObjRef.current)
      if (posterObjRef.current) URL.revokeObjectURL(posterObjRef.current)
      if (avatarObjRef.current) URL.revokeObjectURL(avatarObjRef.current)
    }
  }, [])

  const isLiveVideo = wallpaperPreset === 'custom' && wallpaperKind === 'video'
  // Unmount <video> completely when hidden/lite-mode/reduced-motion (with poster fallback)
  // so Chromium releases 40-150 MB of hardware decoder buffers in backgrounded tabs.
  const shouldUnmountVideo = isLiveVideo && (tabHidden || lowRamMode || reducedMotion)

  useEffect(() => {
    const video = videoRef.current
    if (!video || !isLiveVideo || shouldUnmountVideo) return
    if (wallpaperPaused) {
      video.pause()
    } else {
      void video.play().catch(() => {})
    }
    return () => {
      // Explicitly release decoder frame buffers on unmount
      video.pause()
    }
  }, [wallpaperPaused, isLiveVideo, shouldUnmountVideo, wallpaperUrl])

  const currentCacheKey =
    wallpaperPreset === 'custom'
      ? `custom:${wallpaperKind}:${customWallpaperKey ?? 'none'}`
      : 'default:v2'

  useEffect(() => {
    if (!hydrated) return
    let cancelled = false

    const updateTheme = async () => {
      if (wallpaperPreset === 'custom' && wallpaperUrl === defaultWallpaper) return

      const needsExtract = !extractedPalette || paletteCacheKey !== currentCacheKey
      const { buildThemeTokens, extractWallpaperPalette } = await import('./lib/themeExtractor')

      let palette = extractedPalette
      if (needsExtract) {
        // Use the lightweight poster image if available when extracting video colors
        const source = posterUrl ?? wallpaperUrl
        const kind = posterUrl ? 'image' : wallpaperPreset === 'custom' ? wallpaperKind : 'image'
        palette = await extractWallpaperPalette(source, kind)
        if (cancelled) return
        setExtractedPalette(palette, currentCacheKey)
      }

      if (!palette || cancelled) return
      const tokens = buildThemeTokens({
        palette,
        glassMode,
        colorScheme,
        autoTheme,
        manualAccent,
        tintStrength,
      })
      setThemeTokens(tokens)
      applyThemeTokens(tokens)
    }

    void updateTheme()
    return () => {
      cancelled = true
    }
  }, [
    hydrated,
    wallpaperUrl,
    posterUrl,
    wallpaperPreset,
    wallpaperKind,
    customWallpaperKey,
    currentCacheKey,
    extractedPalette,
    paletteCacheKey,
    glassMode,
    colorScheme,
    autoTheme,
    manualAccent,
    tintStrength,
    setExtractedPalette,
    setThemeTokens,
  ])

  // Wire Chrome extension quick-save inbox (public/background.js) into Bookmarks
  useEffect(() => {
    if (!hydrated) return
    const syncInbox = async () => {
      const entries = await drainQuickSaveInbox()
      if (entries.length === 0) return
      const added = importQuickSaves(entries)
      if (added > 0) {
        notify(`Saved ${added} ${added === 1 ? 'page' : 'pages'} to Bookmarks`)
      }
    }
    void syncInbox()
    const unsubscribe = subscribeToQuickSaveInbox(() => {
      void syncInbox()
    })
    const onFocus = () => {
      void syncInbox()
    }
    window.addEventListener('focus', onFocus)
    return () => {
      unsubscribe()
      window.removeEventListener('focus', onFocus)
    }
  }, [hydrated, importQuickSaves])

  const staticBgUrl = isLiveVideo ? (posterUrl ?? defaultWallpaper) : wallpaperUrl

  return (
    <div className="relative min-h-[100dvh] w-full overflow-x-hidden">
      {/* Full-bleed offline wallpaper layer (image, poster fallback, or live video) */}
      {isLiveVideo && !shouldUnmountVideo ? (
        <video
          ref={videoRef}
          key={wallpaperUrl}
          src={wallpaperUrl}
          poster={posterUrl ?? undefined}
          autoPlay={!wallpaperPaused}
          loop
          muted
          playsInline
          className="pointer-events-none fixed inset-0 -z-10 h-full w-full object-cover"
          aria-hidden="true"
        />
      ) : (
        <div
          className="pointer-events-none fixed inset-0 -z-10 bg-cover bg-center bg-no-repeat transition-[background-image] duration-300"
          style={{ backgroundImage: `url("${staticBgUrl}")` }}
          aria-hidden="true"
        />
      )}
      <div
        className="pointer-events-none fixed inset-0 -z-10"
        style={{
          background:
            'radial-gradient(circle at 50% 42%, rgba(0,0,0,0.06) 0%, rgba(0,0,0,0.22) 100%)',
        }}
        aria-hidden="true"
      />

      {/* Stacked shadcn/sonner notification & Undo toasts */}
      <Toaster />

      {/* Mathematically dead-center Search area on desktop */}
      <div className="pointer-events-none fixed inset-0 z-10 hidden items-center justify-center px-6 lg:flex">
        <div className="pointer-events-auto w-full max-w-[440px] -translate-y-8">
          <SearchCenter />
        </div>
      </div>

      {/* Main dashboard canvas */}
      <main className="relative flex min-h-[100dvh] w-full flex-col justify-between gap-5 p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:gap-6 sm:p-7">
        {/* Mobile header row: Profile (left) | compact Flip Clock (right) */}
        <div className="flex items-start justify-between gap-3 md:hidden">
          <ProfilePopover
            avatarUrl={avatarUrl}
            profileEmail={profileEmail}
            onWallpaperChanged={() => setWallpaperVersion((v) => v + 1)}
            onAvatarChanged={() => setAvatarVersion((v) => v + 1)}
          />
          <FlipClock />
        </div>

        {/* Search bar fallback for phone & tablet viewports */}
        <div className="flex justify-center py-2 lg:hidden">
          <SearchCenter />
        </div>

        {/* Top row: Tasks (left) | Bookmarks (right) */}
        <div className="flex flex-col items-stretch justify-between gap-4 md:flex-row md:items-start">
          <TasksPanel />
          <BookmarksPanel />
        </div>

        {/* Bottom row: true centered grid — Profile (left) | macOS Dock (dead-center) | Flip Clock (right) */}
        <div className="grid grid-cols-1 items-end gap-4 md:grid-cols-[1fr_auto_1fr]">
          <div className="hidden items-end justify-start md:flex">
            <ProfilePopover
              avatarUrl={avatarUrl}
              profileEmail={profileEmail}
              onWallpaperChanged={() => setWallpaperVersion((v) => v + 1)}
              onAvatarChanged={() => setAvatarVersion((v) => v + 1)}
            />
          </div>

          <div className="flex justify-center">
            <Dock />
          </div>

          <div className="hidden justify-end md:flex">
            <FlipClock />
          </div>
        </div>
      </main>
    </div>
  )
}

export default App
