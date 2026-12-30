import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import defaultWallpaper from './assets/base_image.webp'
import { BookmarksPanel } from './components/BookmarksPanel'
import { Dock } from './components/Dock'
import { FlipClock } from './components/FlipClock'
import { PagesBar } from './components/PagesBar'
import { ProfilePopover } from './components/ProfilePopover'
import { SearchCenter } from './components/SearchCenter'
import { TasksPanel } from './components/TasksPanel'
import { Toaster } from './components/ui/Sonner'
import {
  ensureFaviconsForUrls,
  evictFaviconMemo,
  pruneFaviconCache,
} from './lib/favicons'
import {
  drainQuickSaveInbox,
  getChromeApi,
  getChromeProfileEmail,
  subscribeToQuickSaveInbox,
  syncPageMetaToStorage,
} from './lib/inbox'
import { notify } from './lib/notify'
import { loadBlobAsset } from './lib/storage'
import { applyThemeTokens } from './lib/themeTokens'
import { WALLPAPER_CACHE_URL, hasSharedWallpaper } from './lib/wallpaperCache'
import { useDashboardStore } from './store/useDashboardStore'

const LazyOnboardingModal = lazy(() => import('./components/OnboardingModal'))

function App() {
  const hydrated = useDashboardStore((s) => s.hydrated)
  const onboardingCompleted = useDashboardStore((s) => s.settings.onboardingCompleted)
  const activePageId = useDashboardStore((s) => s.activePageId)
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
  const themeConfigKey = useDashboardStore((s) => s.themeConfigKey)
  const extractedPalette = useDashboardStore((s) => s.extractedPalette)
  const paletteCacheKey = useDashboardStore((s) => s.paletteCacheKey)
  const setThemeTokens = useDashboardStore((s) => s.setThemeTokens)
  const setExtractedPalette = useDashboardStore((s) => s.setExtractedPalette)
  const importQuickSaves = useDashboardStore((s) => s.importQuickSaves)

  const [wallpaperUrl, setWallpaperUrl] = useState<string>(defaultWallpaper)
  const [posterUrl, setPosterUrl] = useState<string | null>(null)
  const [loadedWallpaperKey, setLoadedWallpaperKey] = useState<string | null>(null)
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
  const tasksSlotRef = useRef<HTMLDivElement>(null)
  const bookmarksSlotRef = useRef<HTMLDivElement>(null)
  const dockSlotRef = useRef<HTMLDivElement>(null)
  const prevPageIdRef = useRef<string>(activePageId)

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
        wallpaperKind: kind,
        customWallpaperKey: wpKey,
        wallpaperPosterKey: pKey,
        avatarKey,
      } = useDashboardStore.getState().settings

      // For custom static wallpapers inside the extension, prefer the shared Cache API
      // URL so multiple open New Tabs deduplicate the decoded bitmap in RAM/VRAM.
      const chromeGetUrl = getChromeApi()?.runtime?.getURL
      const canUseSharedUrl = Boolean(
        preset === 'custom' && kind === 'image' && wpKey && chromeGetUrl && (await hasSharedWallpaper()),
      )

      const [wpBlob, posterBlob, avBlob] = await Promise.all([
        preset === 'custom' && wpKey && !canUseSharedUrl
          ? loadBlobAsset(wpKey)
          : Promise.resolve(null),
        preset === 'custom' && pKey ? loadBlobAsset(pKey) : Promise.resolve(null),
        avatarKey ? loadBlobAsset(avatarKey) : Promise.resolve(null),
      ])

      if (cancelled) return

      if (canUseSharedUrl && chromeGetUrl && wpKey) {
        if (wallpaperObjRef.current) {
          URL.revokeObjectURL(wallpaperObjRef.current)
          wallpaperObjRef.current = null
        }
        setWallpaperUrl(`${chromeGetUrl(WALLPAPER_CACHE_URL)}?k=${encodeURIComponent(wpKey)}`)
      } else if (preset === 'custom' && wpBlob) {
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

      const assetCacheKey =
        preset === 'custom' ? `custom:${kind}:${wpKey ?? 'none'}` : 'default:v2'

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
      setLoadedWallpaperKey(assetCacheKey)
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

  const currentThemeConfigKey = `${currentCacheKey}|${glassMode}|${colorScheme}|${autoTheme ? '1' : '0'}|${manualAccent}|${tintStrength}`

  useEffect(() => {
    if (!hydrated) return
    // Skip importing the 97 KB Material Color Utilities bundle when the exact
    // same wallpaper + theme configuration is already cached and painted.
    if (
      themeConfigKey === currentThemeConfigKey &&
      extractedPalette &&
      paletteCacheKey === currentCacheKey
    ) {
      return
    }
    let cancelled = false

    const updateTheme = async () => {
      const needsExtract = !extractedPalette || paletteCacheKey !== currentCacheKey
      // Wait until loadAssets() finishes updating wallpaperUrl/posterUrl for the
      // current key so we never extract colors from the previous wallpaper.
      if (needsExtract && loadedWallpaperKey !== currentCacheKey) return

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
      setThemeTokens(tokens, currentThemeConfigKey)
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
    loadedWallpaperKey,
    wallpaperPreset,
    wallpaperKind,
    customWallpaperKey,
    currentCacheKey,
    currentThemeConfigKey,
    themeConfigKey,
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

  // Prune orphaned/legacy favicon entries on startup and retry missing icons when reconnecting
  useEffect(() => {
    if (!hydrated) return
    const collectActiveUrls = () => {
      const { pages } = useDashboardStore.getState()
      return pages.flatMap((p) => [...p.bookmarks.map((b) => b.url), ...p.dockItems.map((d) => d.url)])
    }

    const idleId =
      typeof window.requestIdleCallback === 'function'
        ? window.requestIdleCallback(() => {
            void pruneFaviconCache(collectActiveUrls())
          })
        : window.setTimeout(() => {
            void pruneFaviconCache(collectActiveUrls())
          }, 1500)

    const onOnline = () => {
      void ensureFaviconsForUrls(collectActiveUrls())
    }
    window.addEventListener('online', onOnline)

    return () => {
      if (typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleId)
      } else {
        window.clearTimeout(idleId)
      }
      window.removeEventListener('online', onOnline)
    }
  }, [hydrated])

  // Mirror lightweight page metadata via store subscription so item edits never re-render App
  useEffect(() => {
    if (!hydrated) return
    const initial = useDashboardStore.getState()
    void syncPageMetaToStorage(initial.pages, initial.activePageId)

    let timer: number | null = null
    let lastPagesRef = initial.pages
    let lastActiveId = initial.activePageId

    const unsubscribe = useDashboardStore.subscribe((state) => {
      if (state.pages === lastPagesRef && state.activePageId === lastActiveId) return
      lastPagesRef = state.pages
      lastActiveId = state.activePageId
      if (timer !== null) window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        timer = null
        const cur = useDashboardStore.getState()
        void syncPageMetaToStorage(cur.pages, cur.activePageId)
      }, 150)
    })

    return () => {
      unsubscribe()
      if (timer !== null) window.clearTimeout(timer)
    }
  }, [hydrated])

  // Replay subtle entrance animation when switching pages without remounting panel trees
  useEffect(() => {
    if (prevPageIdRef.current === activePageId) return
    prevPageIdRef.current = activePageId
    const slots = [tasksSlotRef.current, bookmarksSlotRef.current, dockSlotRef.current]
    for (const el of slots) {
      if (!el) continue
      el.classList.remove('page-swap')
      void el.offsetWidth
      el.classList.add('page-swap')
    }
  }, [activePageId])

  // Wire Chrome extension quick-save inbox (public/background.js) into Bookmarks / Dock
  useEffect(() => {
    if (!hydrated) return
    const syncInbox = async () => {
      const entries = await drainQuickSaveInbox()
      if (entries.length === 0) return
      const added = importQuickSaves(entries)
      if (added > 0) {
        const targets = new Set(entries.flatMap((e) => e.targets ?? ['bookmark']))
        const dest =
          targets.has('bookmark') && targets.has('dock')
            ? 'Bookmarks & Dock'
            : targets.has('dock')
              ? 'Dock'
              : 'Bookmarks'
        notify(`Saved to ${dest}`, added > 1 ? `${added} additions` : undefined)
      }
    }
    void syncInbox()
    const unsubscribe = subscribeToQuickSaveInbox(() => {
      void syncInbox()
    })
    return () => {
      unsubscribe()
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
        <img
          src={staticBgUrl}
          alt=""
          decoding="async"
          fetchPriority="high"
          onError={() => {
            if (staticBgUrl !== defaultWallpaper) setWallpaperUrl(defaultWallpaper)
          }}
          className="pointer-events-none fixed inset-0 -z-10 h-full w-full object-cover"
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

      {/* Lazy first-run onboarding (0 KB loaded once completed) */}
      {hydrated && !onboardingCompleted && (
        <Suspense fallback={null}>
          <LazyOnboardingModal
            profileEmail={profileEmail}
            onWallpaperChanged={() => setWallpaperVersion((v) => v + 1)}
          />
        </Suspense>
      )}

      {/* Single-mount responsive dashboard grid (no duplicate Profile, Clock, or Search trees) */}
      <main className="dashboard-grid relative">
        <div className="area-profile">
          <ProfilePopover
            avatarUrl={avatarUrl}
            profileEmail={profileEmail}
            onWallpaperChanged={() => setWallpaperVersion((v) => v + 1)}
            onAvatarChanged={() => setAvatarVersion((v) => v + 1)}
          />
        </div>

        <div className="area-search">
          <SearchCenter />
        </div>

        <div className="area-pages">
          <PagesBar />
        </div>

        <div ref={tasksSlotRef} className="area-tasks">
          <TasksPanel />
        </div>

        <div ref={bookmarksSlotRef} className="area-bookmarks">
          <BookmarksPanel />
        </div>

        <div ref={dockSlotRef} className="area-dock">
          <Dock />
        </div>

        <div className="area-clock">
          <FlipClock />
        </div>
      </main>
    </div>
  )
}

export default App
