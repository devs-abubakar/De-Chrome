import { useEffect, useRef, useState } from 'react'
import defaultWallpaper from './assets/base_image.jpeg'
import { BookmarksPanel } from './components/BookmarksPanel'
import { Dock } from './components/Dock'
import { FlipClock } from './components/FlipClock'
import { ProfilePopover } from './components/ProfilePopover'
import { SearchCenter } from './components/SearchCenter'
import { TasksPanel } from './components/TasksPanel'
import { Toaster } from './components/ui/Sonner'
import {
  drainQuickSaveInbox,
  getChromeProfileEmail,
  subscribeToQuickSaveInbox,
} from './lib/inbox'
import { notify } from './lib/notify'
import { loadBlobAsset } from './lib/storage'
import { applyThemeTokens, extractThemeFromWallpaper } from './lib/themeExtractor'
import { useDashboardStore } from './store/useDashboardStore'

function App() {
  const hydrated = useDashboardStore((s) => s.hydrated)
  const settings = useDashboardStore((s) => s.settings)
  const themeTokens = useDashboardStore((s) => s.themeTokens)
  const setThemeTokens = useDashboardStore((s) => s.setThemeTokens)
  const importQuickSaves = useDashboardStore((s) => s.importQuickSaves)

  const [wallpaperUrl, setWallpaperUrl] = useState<string>(defaultWallpaper)
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  const [profileEmail, setProfileEmail] = useState<string | null>(null)
  const [assetVersion, setAssetVersion] = useState(0)

  const wallpaperObjRef = useRef<string | null>(null)
  const avatarObjRef = useRef<string | null>(null)
  const videoRef = useRef<HTMLVideoElement>(null)

  // Apply persisted tokens immediately to avoid unstyled flash on new-tab open
  useEffect(() => {
    applyThemeTokens(themeTokens)
  }, [themeTokens])

  // Load offline binary assets (custom wallpaper & avatar) once store hydrates
  useEffect(() => {
    if (!hydrated) return
    let cancelled = false

    const loadAssets = async () => {
      const { wallpaperPreset, customWallpaperKey, avatarKey } =
        useDashboardStore.getState().settings

      if (wallpaperPreset === 'custom' && customWallpaperKey) {
        const blob = await loadBlobAsset(customWallpaperKey)
        if (!cancelled && blob) {
          const nextUrl = URL.createObjectURL(blob)
          if (wallpaperObjRef.current) URL.revokeObjectURL(wallpaperObjRef.current)
          wallpaperObjRef.current = nextUrl
          setWallpaperUrl(nextUrl)
        }
      } else if (!cancelled) {
        if (wallpaperObjRef.current) {
          URL.revokeObjectURL(wallpaperObjRef.current)
          wallpaperObjRef.current = null
        }
        setWallpaperUrl(defaultWallpaper)
      }

      if (avatarKey) {
        const blob = await loadBlobAsset(avatarKey)
        if (!cancelled && blob) {
          const nextUrl = URL.createObjectURL(blob)
          if (avatarObjRef.current) URL.revokeObjectURL(avatarObjRef.current)
          avatarObjRef.current = nextUrl
          setAvatarUrl(nextUrl)
        }
      } else if (!cancelled) {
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
  }, [hydrated, assetVersion])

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
      if (avatarObjRef.current) URL.revokeObjectURL(avatarObjRef.current)
    }
  }, [])

  // Pause / resume live video wallpaper
  useEffect(() => {
    const video = videoRef.current
    if (!video || settings.wallpaperKind !== 'video') return
    if (settings.wallpaperPaused) {
      video.pause()
    } else {
      void video.play().catch(() => {})
    }
  }, [settings.wallpaperPaused, settings.wallpaperKind, wallpaperUrl])

  // Extract wallpaper-adaptive colors whenever wallpaper or theme prefs change
  useEffect(() => {
    if (!hydrated) return
    let cancelled = false
    const mediaKind =
      settings.wallpaperPreset === 'custom' ? settings.wallpaperKind : 'image'
    void extractThemeFromWallpaper({
      imageSrc: wallpaperUrl,
      mediaKind,
      glassMode: settings.glassMode,
      autoTheme: settings.autoTheme,
      manualAccent: settings.manualAccent,
      tintStrength: settings.tintStrength,
    }).then((tokens) => {
      if (!cancelled) {
        setThemeTokens(tokens)
        applyThemeTokens(tokens)
      }
    })
    return () => {
      cancelled = true
    }
  }, [
    hydrated,
    wallpaperUrl,
    settings.wallpaperPreset,
    settings.wallpaperKind,
    settings.glassMode,
    settings.autoTheme,
    settings.manualAccent,
    settings.tintStrength,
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

  const isLiveVideo =
    settings.wallpaperPreset === 'custom' && settings.wallpaperKind === 'video'

  return (
    <div className="relative min-h-[100dvh] w-full overflow-x-hidden">
      {/* Full-bleed offline wallpaper layer (image or looping video) */}
      {isLiveVideo ? (
        <video
          ref={videoRef}
          key={wallpaperUrl}
          src={wallpaperUrl}
          autoPlay={!settings.wallpaperPaused}
          loop
          muted
          playsInline
          className="pointer-events-none fixed inset-0 -z-10 h-full w-full object-cover"
          aria-hidden="true"
        />
      ) : (
        <div
          className="pointer-events-none fixed inset-0 -z-10 bg-cover bg-center bg-no-repeat transition-[background-image] duration-300"
          style={{ backgroundImage: `url("${wallpaperUrl}")` }}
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

      {/* Main dashboard canvas */}
      <main className="relative flex min-h-[100dvh] w-full flex-col justify-between gap-6 p-5 sm:p-7">
        {/* Top row: Tasks (left) | Bookmarks (right) */}
        <div className="flex flex-col items-start justify-between gap-4 md:flex-row">
          <TasksPanel />
          <div className="hidden flex-1 justify-center pt-16 lg:flex">
            <SearchCenter />
          </div>
          <BookmarksPanel />
        </div>

        {/* Search bar fallback for compact viewports */}
        <div className="flex justify-center lg:hidden">
          <SearchCenter />
        </div>

        {/* Bottom row: true centered grid — Profile (left) | macOS Dock (dead-center) | Flip Clock (right) */}
        <div className="grid grid-cols-1 items-end gap-4 md:grid-cols-[1fr_auto_1fr]">
          <div className="flex w-full items-end justify-between md:w-auto md:justify-start">
            <ProfilePopover
              avatarUrl={avatarUrl}
              profileEmail={profileEmail}
              onWallpaperChanged={() => setAssetVersion((v) => v + 1)}
              onAvatarChanged={() => setAssetVersion((v) => v + 1)}
            />
            <div className="md:hidden">
              <FlipClock />
            </div>
          </div>

          <div className="order-first flex justify-center md:order-none">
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
