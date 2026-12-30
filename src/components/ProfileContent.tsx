import { useEffect, useRef, useState } from 'react'
import * as Popover from '@radix-ui/react-popover'
import {
  ArrowCounterClockwise,
  DownloadSimple,
  Image as ImageIcon,
  Palette,
  Pause,
  Play,
  UploadSimple,
  User,
  VideoCamera,
  X,
} from '@phosphor-icons/react'
import { compressWallpaperImage } from '../lib/imageCompress'
import { notify } from '../lib/notify'
import { deleteBlobAsset, saveBlobAsset } from '../lib/storage'
import { COLOR_SCHEME_OPTIONS } from '../lib/themeTokens'
import { SEARCH_ENGINE_LABELS } from '../lib/url'
import {
  cacheSharedWallpaper,
  captureVideoPoster,
  clearSharedWallpaper,
} from '../lib/wallpaperCache'
import { useDashboardStore } from '../store/useDashboardStore'
import type { BackupPayload, ColorSchemeVariant, GlassMode, SearchEngine } from '../types'
import { Select } from './ui/Select'
import { Switch } from './ui/Switch'

export interface ProfileContentProps {
  avatarUrl: string | null
  avatarLetter: string | null
  profileEmail: string | null
  onWallpaperChanged: () => void
  onAvatarChanged: () => void
}

const ACCENT_PRESETS = ['#3f3f46', '#2563eb', '#059669', '#d97706', '#e11d48', '#0891b2']

const ENGINE_OPTIONS = (Object.keys(SEARCH_ENGINE_LABELS) as SearchEngine[]).map((eng) => ({
  value: eng,
  label: SEARCH_ENGINE_LABELS[eng],
}))

export default function ProfileContent({
  avatarUrl,
  avatarLetter,
  profileEmail,
  onWallpaperChanged,
  onAvatarChanged,
}: ProfileContentProps) {
  const settings = useDashboardStore((s) => s.settings)
  const themeTokens = useDashboardStore((s) => s.themeTokens)
  const updateSettings = useDashboardStore((s) => s.updateSettings)
  const createBackup = useDashboardStore((s) => s.createBackup)
  const restoreBackup = useDashboardStore((s) => s.restoreBackup)
  const resetAll = useDashboardStore((s) => s.resetAll)

  const wallpaperInputRef = useRef<HTMLInputElement>(null)
  const avatarInputRef = useRef<HTMLInputElement>(null)
  const importInputRef = useRef<HTMLInputElement>(null)
  const confirmTimerRef = useRef<number | null>(null)
  const tintRafRef = useRef<number | null>(null)

  const [confirmReset, setConfirmReset] = useState(false)
  const [draftTint, setDraftTint] = useState<number | null>(null)
  const localTint = draftTint ?? Math.round(settings.tintStrength * 100)

  useEffect(() => {
    return () => {
      if (confirmTimerRef.current !== null) window.clearTimeout(confirmTimerRef.current)
      if (tintRafRef.current !== null) window.cancelAnimationFrame(tintRafRef.current)
    }
  }, [])

  const handleWallpaperUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const isVideo = file.type.startsWith('video/')
    const isImage = file.type.startsWith('image/')
    if (!isVideo && !isImage) {
      notify('Unsupported file', 'Choose an image, MP4, or WebM file')
      return
    }
    if (isVideo && file.size > 50 * 1024 * 1024) {
      notify('Large video file', 'Keep live videos under 50 MB for fast loads')
    }
    const maxSide = settings.lowRamMode ? 1280 : 1920
    const payload = isImage ? await compressWallpaperImage(file, maxSide, 0.82) : file
    const nonce = Date.now().toString(36)
    const key = `wallpaper-custom-${nonce}`
    const posterKey = isVideo ? `wallpaper-poster-${nonce}` : null
    const previousKey = settings.customWallpaperKey
    const previousPosterKey = settings.wallpaperPosterKey

    if (isVideo) {
      const posterBlob = await captureVideoPoster(file, 1280)
      await Promise.all([
        saveBlobAsset(key, payload),
        posterBlob && posterKey ? saveBlobAsset(posterKey, posterBlob) : Promise.resolve(),
      ])
      void clearSharedWallpaper()
    } else {
      await Promise.all([saveBlobAsset(key, payload), cacheSharedWallpaper(payload)])
    }

    if (previousKey && previousKey !== key) void deleteBlobAsset(previousKey)
    if (previousPosterKey && previousPosterKey !== posterKey) {
      void deleteBlobAsset(previousPosterKey)
    }

    updateSettings({
      wallpaperPreset: 'custom',
      wallpaperKind: isVideo ? 'video' : 'image',
      wallpaperPaused: false,
      customWallpaperKey: key,
      wallpaperPosterKey: isVideo ? posterKey : null,
    })
    onWallpaperChanged()
    notify(isVideo ? 'Live wallpaper saved offline' : 'Wallpaper saved offline')
  }

  const handleResetWallpaper = async () => {
    if (settings.customWallpaperKey) {
      await deleteBlobAsset(settings.customWallpaperKey)
    }
    if (settings.wallpaperPosterKey) {
      await deleteBlobAsset(settings.wallpaperPosterKey)
    }
    void clearSharedWallpaper()
    updateSettings({
      wallpaperPreset: 'default',
      wallpaperKind: 'image',
      wallpaperPaused: false,
      customWallpaperKey: null,
      wallpaperPosterKey: null,
    })
    onWallpaperChanged()
    notify('Default wallpaper restored')
  }

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !file.type.startsWith('image/')) return
    const compressed = await compressWallpaperImage(file, 256, 0.85)
    const key = 'avatar-custom'
    await saveBlobAsset(key, compressed)
    updateSettings({ avatarKey: key })
    onAvatarChanged()
    notify('Avatar updated')
  }

  const handleExport = () => {
    const payload = createBackup()
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `dechrome-backup-${new Date().toISOString().slice(0, 10)}.json`
    link.click()
    URL.revokeObjectURL(url)
    notify('Backup exported')
  }

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const text = await file.text()
      const parsed = JSON.parse(text) as BackupPayload
      if (parsed.version !== 1) throw new Error('Unsupported backup format')
      restoreBackup(parsed)
      notify('Backup restored')
    } catch {
      notify('Invalid backup file')
    }
  }

  const handleResetAll = async () => {
    if (!confirmReset) {
      setConfirmReset(true)
      if (confirmTimerRef.current !== null) window.clearTimeout(confirmTimerRef.current)
      confirmTimerRef.current = window.setTimeout(() => setConfirmReset(false), 3500)
      return
    }
    setConfirmReset(false)
    await resetAll()
    onWallpaperChanged()
    onAvatarChanged()
    notify('Defaults restored')
  }

  // Update CSS tokens smoothly at rAF cadence without spamming IndexedDB writes while dragging
  const handleTintPreview = (percent: number) => {
    setDraftTint(percent)
    if (tintRafRef.current !== null) window.cancelAnimationFrame(tintRafRef.current)
    tintRafRef.current = window.requestAnimationFrame(() => {
      const { extractedPalette, settings: s } = useDashboardStore.getState()
      if (!extractedPalette) return
      void Promise.all([
        import('../lib/themeExtractor'),
        import('../lib/themeTokens'),
      ]).then(([{ buildThemeTokens }, { applyThemeTokens }]) => {
        const preview = buildThemeTokens({
          palette: extractedPalette,
          glassMode: s.glassMode,
          colorScheme: s.colorScheme,
          autoTheme: s.autoTheme,
          manualAccent: s.manualAccent,
          tintStrength: percent / 100,
        })
        applyThemeTokens(preview)
      })
    })
  }

  const commitTint = (percent: number) => {
    setDraftTint(null)
    updateSettings({ tintStrength: percent / 100 })
  }

  const panelsMoved =
    settings.tasksOffset.x !== 0 ||
    settings.tasksOffset.y !== 0 ||
    settings.bookmarksOffset.x !== 0 ||
    settings.bookmarksOffset.y !== 0

  return (
    <Popover.Content
      side="top"
      align="start"
      sideOffset={14}
      collisionPadding={12}
      className="glass-solid z-50 flex max-h-[82dvh] w-[min(332px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl outline-none"
    >
      {/* Sticky Header so Close icon is always accessible */}
      <div
        className="flex shrink-0 items-center justify-between border-b px-4 py-3"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <h2 className="text-sm font-semibold">Profile & Appearance</h2>
        <Popover.Close
          aria-label="Close"
          className="cursor-pointer rounded-lg p-1 opacity-70 transition hover:bg-[var(--hover-overlay)] hover:opacity-100 active:scale-95"
        >
          <X size={15} weight="bold" />
        </Popover.Close>
      </div>

      {/* Scrollable Body */}
      <div className="glass-scroll flex-1 overflow-y-auto p-4">
        {/* Profile header */}
        <div className="glass-subcard mb-4 flex items-center gap-3 rounded-xl p-2.5">
          <button
            type="button"
            onClick={() => avatarInputRef.current?.click()}
            title="Change avatar image"
            className="relative flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border-[1.5px] active:scale-95"
            style={{ borderColor: 'var(--primary)', backgroundColor: 'var(--primary-container)' }}
          >
            {avatarUrl ? (
              <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
            ) : avatarLetter ? (
              <span className="text-sm font-semibold" style={{ color: 'var(--accent-text)' }}>
                {avatarLetter}
              </span>
            ) : (
              <User size={16} weight="bold" style={{ color: 'var(--accent-text)' }} />
            )}
          </button>
          <input
            ref={avatarInputRef}
            type="file"
            accept="image/*"
            onChange={handleAvatarUpload}
            className="hidden"
          />
          <div className="min-w-0 flex-1">
            <input
              type="text"
              value={settings.name}
              onChange={(e) => updateSettings({ name: e.target.value })}
              placeholder={profileEmail || 'Your name'}
              aria-label="Profile name"
              className="w-full border-0 bg-transparent text-xs font-semibold placeholder:opacity-60 focus:outline-none"
              style={{ color: 'var(--text-primary)' }}
            />
            <p className="truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {profileEmail || 'Stored offline in IndexedDB'}
            </p>
          </div>
        </div>

        {/* Wallpaper */}
        <div className="mb-4 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <div
              className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em]"
              style={{ color: 'var(--text-muted)' }}
            >
              {settings.wallpaperKind === 'video' ? (
                <VideoCamera size={13} />
              ) : (
                <ImageIcon size={13} />
              )}
              Wallpaper
            </div>
            {settings.wallpaperPreset === 'custom' && settings.wallpaperKind === 'video' && (
              <button
                type="button"
                onClick={() => updateSettings({ wallpaperPaused: !settings.wallpaperPaused })}
                className="glass-subcard flex cursor-pointer items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium active:scale-95"
              >
                {settings.wallpaperPaused ? (
                  <>
                    <Play size={10} weight="fill" />
                    Play
                  </>
                ) : (
                  <>
                    <Pause size={10} weight="fill" />
                    Pause
                  </>
                )}
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => wallpaperInputRef.current?.click()}
              className="glass-subcard flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium active:scale-[0.98]"
            >
              <ImageIcon size={14} />
              Pick a wallpaper
            </button>
            <button
              type="button"
              onClick={handleResetWallpaper}
              disabled={settings.wallpaperPreset === 'default'}
              className="glass-subcard cursor-pointer rounded-xl px-3 py-2 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-40 active:scale-[0.98]"
            >
              Default
            </button>
          </div>
          <p className="px-0.5 text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
            Supports images or looping MP4/WebM live wallpapers.
          </p>
          <input
            ref={wallpaperInputRef}
            type="file"
            accept="image/*,video/mp4,video/webm"
            onChange={handleWallpaperUpload}
            className="hidden"
          />
        </div>

        {/* Adaptive Theme */}
        <div className="mb-4 flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <span
              className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em]"
              style={{ color: 'var(--text-muted)' }}
            >
              <Palette size={13} />
              Adaptive Colors
            </span>
            <span className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
              <span
                className="h-3 w-3 rounded-full ring-1 ring-black/15"
                style={{ backgroundColor: themeTokens.primaryHex }}
                title={`Primary: ${themeTokens.primaryHex}`}
              />
              <span
                className="h-3 w-3 rounded-full ring-1 ring-black/15"
                style={{ backgroundColor: themeTokens.secondaryHex }}
                title={`Secondary: ${themeTokens.secondaryHex}`}
              />
              <span
                className="h-3 w-3 rounded-full ring-1 ring-black/15"
                style={{ backgroundColor: themeTokens.tertiaryHex }}
                title={`Tertiary: ${themeTokens.tertiaryHex}`}
              />
              <span
                className="h-3 w-3 rounded-full ring-1 ring-black/15"
                style={{ backgroundColor: themeTokens.sourceHex }}
                title={`Seed: ${themeTokens.sourceHex}`}
              />
            </span>
          </div>

          <div className="glass-subcard flex items-center justify-between rounded-xl px-3 py-2 text-xs">
            <label htmlFor="toggle-auto-theme" className="cursor-pointer font-medium">
              Match wallpaper colors
            </label>
            <Switch
              id="toggle-auto-theme"
              checked={settings.autoTheme}
              onCheckedChange={(checked) => updateSettings({ autoTheme: checked })}
            />
          </div>

          <div className="flex items-center justify-between gap-2 px-0.5">
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Scheme
            </span>
            <Select
              value={settings.colorScheme}
              onValueChange={(v) =>
                updateSettings({ colorScheme: v as ColorSchemeVariant })
              }
              options={COLOR_SCHEME_OPTIONS}
              ariaLabel="Color scheme variant"
              size="sm"
              className="w-[148px]"
            />
          </div>

          {!settings.autoTheme && (
            <div className="flex items-center justify-between px-0.5">
              <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Manual accent
              </span>
              <div className="flex items-center gap-1.5">
                {ACCENT_PRESETS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => updateSettings({ manualAccent: hex })}
                    aria-label={`Set accent ${hex}`}
                    className="h-5 w-5 cursor-pointer rounded-full ring-1 ring-black/10 transition active:scale-90"
                    style={{
                      backgroundColor: hex,
                      boxShadow:
                        settings.manualAccent.toLowerCase() === hex
                          ? '0 0 0 2px var(--text-primary)'
                          : 'none',
                    }}
                  />
                ))}
                <input
                  type="color"
                  value={settings.manualAccent}
                  onChange={(e) => updateSettings({ manualAccent: e.target.value })}
                  aria-label="Custom accent color"
                  className="h-5 w-5 cursor-pointer rounded border-0 bg-transparent p-0"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-3 gap-1.5">
            {(['auto', 'light', 'dark'] as GlassMode[]).map((mode) => {
              const active = settings.glassMode === mode
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => updateSettings({ glassMode: mode })}
                  className="cursor-pointer rounded-xl py-1.5 text-xs font-medium capitalize transition active:scale-95"
                  style={{
                    backgroundColor: active ? 'var(--primary)' : 'var(--surface-card)',
                    color: active ? 'var(--on-primary)' : 'var(--text-primary)',
                    border: `1px solid ${active ? 'transparent' : 'var(--border-subtle)'}`,
                  }}
                >
                  {mode}
                </button>
              )
            })}
          </div>

          <div className="flex flex-col gap-1 px-0.5">
            <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--text-muted)' }}>
              <span>Surface opacity</span>
              <span>{localTint}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={localTint}
              onChange={(e) => handleTintPreview(Number(e.target.value))}
              onPointerUp={() => commitTint(localTint)}
              onKeyUp={() => commitTint(localTint)}
              onBlur={() => commitTint(localTint)}
              className="w-full cursor-pointer accent-[var(--accent)]"
            />
          </div>
        </div>

        {/* Widgets */}
        <div className="mb-4 flex flex-col gap-2">
          <div
            className="text-[11px] font-semibold uppercase tracking-[0.08em]"
            style={{ color: 'var(--text-muted)' }}
          >
            Widgets
          </div>

          <div className="glass-subcard flex items-center justify-between rounded-xl px-3 py-2 text-xs">
            <label htmlFor="toggle-search" className="cursor-pointer font-medium">
              Search bar
            </label>
            <Switch
              id="toggle-search"
              checked={settings.showSearch}
              onCheckedChange={(checked) => updateSettings({ showSearch: checked })}
            />
          </div>

          {settings.showSearch && (
            <>
              <div className="glass-subcard flex items-center justify-between rounded-xl px-3 py-2 text-xs">
                <label htmlFor="toggle-wordmark" className="cursor-pointer font-medium">
                  Search wordmark
                </label>
                <Switch
                  id="toggle-wordmark"
                  checked={settings.showSearchWordmark}
                  onCheckedChange={(checked) => updateSettings({ showSearchWordmark: checked })}
                />
              </div>

              <div className="flex items-center justify-between gap-2 px-0.5">
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Engine
                </span>
                <Select
                  value={settings.searchEngine}
                  onValueChange={(v) => updateSettings({ searchEngine: v as SearchEngine })}
                  options={ENGINE_OPTIONS}
                  ariaLabel="Search engine"
                  size="sm"
                  className="w-[140px]"
                />
              </div>
            </>
          )}

          <div className="glass-subcard flex items-center justify-between rounded-xl px-3 py-2 text-xs">
            <label htmlFor="toggle-24h" className="cursor-pointer font-medium">
              24-hour flip clock
            </label>
            <Switch
              id="toggle-24h"
              checked={settings.use24Hour}
              onCheckedChange={(checked) => updateSettings({ use24Hour: checked })}
            />
          </div>

          <div className="glass-subcard flex items-center justify-between rounded-xl px-3 py-2 text-xs">
            <label htmlFor="toggle-tinted-dock" className="cursor-pointer font-medium">
              Tinted dock icons
            </label>
            <Switch
              id="toggle-tinted-dock"
              checked={settings.tintedDockIcons}
              onCheckedChange={(checked) => updateSettings({ tintedDockIcons: checked })}
            />
          </div>

          <div className="glass-subcard flex items-center justify-between rounded-xl px-3 py-2 text-xs">
            <label htmlFor="toggle-low-ram" className="cursor-pointer font-medium">
              Low-RAM / Lite mode
            </label>
            <Switch
              id="toggle-low-ram"
              checked={settings.lowRamMode}
              onCheckedChange={(checked) => updateSettings({ lowRamMode: checked })}
            />
          </div>

          {panelsMoved && (
            <button
              type="button"
              onClick={() => {
                updateSettings({
                  tasksOffset: { x: 0, y: 0 },
                  bookmarksOffset: { x: 0, y: 0 },
                })
                notify('Panels reset to corners')
              }}
              className="glass-subcard cursor-pointer rounded-xl py-1.5 text-[11px] font-medium active:scale-95"
            >
              Reset panel positions
            </button>
          )}
        </div>

        {/* Offline Data Backup */}
        <div
          className="flex flex-col gap-2 border-t pt-3"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleExport}
              className="glass-subcard flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-medium active:scale-95"
            >
              <DownloadSimple size={13} />
              Export
            </button>
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="glass-subcard flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-medium active:scale-95"
            >
              <UploadSimple size={13} />
              Import
            </button>
            <button
              type="button"
              onClick={handleResetAll}
              title={confirmReset ? 'Click again to reset all data' : 'Reset all data to defaults'}
              aria-label={confirmReset ? 'Confirm reset all data' : 'Reset all data'}
              className="glass-subcard flex cursor-pointer items-center justify-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-medium active:scale-95"
              style={{
                color: confirmReset ? 'var(--on-error)' : 'var(--danger-text)',
                backgroundColor: confirmReset ? 'var(--error)' : undefined,
              }}
            >
              <ArrowCounterClockwise size={13} />
              {confirmReset && <span>Confirm</span>}
            </button>
          </div>
          <input
            ref={importInputRef}
            type="file"
            accept="application/json"
            onChange={handleImport}
            className="hidden"
          />
          <Popover.Close asChild>
            <button
              type="button"
              onClick={() => updateSettings({ onboardingCompleted: false })}
              className="cursor-pointer rounded-xl py-1 text-[11px] font-medium opacity-70 transition hover:bg-[var(--hover-overlay)] hover:opacity-100 active:scale-95"
              style={{ color: 'var(--text-muted)' }}
            >
              Show welcome guide
            </button>
          </Popover.Close>
        </div>
      </div>
    </Popover.Content>
  )
}
