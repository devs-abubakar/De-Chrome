import { useRef, useState } from 'react'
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
import { deleteBlobAsset, saveBlobAsset } from '../lib/storage'
import { SEARCH_ENGINE_LABELS } from '../lib/url'
import { useDashboardStore } from '../store/useDashboardStore'
import type { BackupPayload, GlassMode, SearchEngine } from '../types'
import { Select } from './ui/Select'
import { Switch } from './ui/Switch'

interface ProfilePopoverProps {
  avatarUrl: string | null
  profileEmail: string | null
  onWallpaperChanged: () => void
  onAvatarChanged: () => void
}

const ACCENT_PRESETS = ['#3f3f46', '#2563eb', '#059669', '#d97706', '#e11d48', '#0891b2']

const ENGINE_OPTIONS = (Object.keys(SEARCH_ENGINE_LABELS) as SearchEngine[]).map((eng) => ({
  value: eng,
  label: SEARCH_ENGINE_LABELS[eng],
}))

export function ProfilePopover({
  avatarUrl,
  profileEmail,
  onWallpaperChanged,
  onAvatarChanged,
}: ProfilePopoverProps) {
  const settings = useDashboardStore((s) => s.settings)
  const themeTokens = useDashboardStore((s) => s.themeTokens)
  const updateSettings = useDashboardStore((s) => s.updateSettings)
  const createBackup = useDashboardStore((s) => s.createBackup)
  const restoreBackup = useDashboardStore((s) => s.restoreBackup)
  const resetAll = useDashboardStore((s) => s.resetAll)

  const wallpaperInputRef = useRef<HTMLInputElement>(null)
  const avatarInputRef = useRef<HTMLInputElement>(null)
  const importInputRef = useRef<HTMLInputElement>(null)
  const [statusMsg, setStatusMsg] = useState<string | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)

  const flashStatus = (msg: string) => {
    setStatusMsg(msg)
    window.setTimeout(() => setStatusMsg(null), 2600)
  }

  const handleWallpaperUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const isVideo = file.type.startsWith('video/')
    const isImage = file.type.startsWith('image/')
    if (!isVideo && !isImage) {
      flashStatus('Choose an image, MP4, or WebM file')
      return
    }
    if (isVideo && file.size > 50 * 1024 * 1024) {
      flashStatus('Tip: keep live videos under 50 MB for fast loads')
    }
    const key = 'wallpaper-custom'
    await saveBlobAsset(key, file)
    updateSettings({
      wallpaperPreset: 'custom',
      wallpaperKind: isVideo ? 'video' : 'image',
      wallpaperPaused: false,
      customWallpaperKey: key,
    })
    onWallpaperChanged()
    flashStatus(isVideo ? 'Live wallpaper saved offline' : 'Wallpaper saved offline')
  }

  const handleResetWallpaper = async () => {
    if (settings.customWallpaperKey) {
      await deleteBlobAsset(settings.customWallpaperKey)
    }
    updateSettings({
      wallpaperPreset: 'default',
      wallpaperKind: 'image',
      wallpaperPaused: false,
      customWallpaperKey: null,
    })
    onWallpaperChanged()
    flashStatus('Default wallpaper restored')
  }

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !file.type.startsWith('image/')) return
    const key = 'avatar-custom'
    await saveBlobAsset(key, file)
    updateSettings({ avatarKey: key })
    onAvatarChanged()
    flashStatus('Avatar updated')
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
    flashStatus('Backup exported')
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
      flashStatus('Backup restored')
    } catch {
      flashStatus('Invalid backup file')
    }
  }

  const handleResetAll = async () => {
    if (!confirmReset) {
      setConfirmReset(true)
      window.setTimeout(() => setConfirmReset(false), 3500)
      return
    }
    setConfirmReset(false)
    await resetAll()
    onWallpaperChanged()
    onAvatarChanged()
    flashStatus('Defaults restored')
  }

  const panelsMoved =
    settings.tasksOffset.x !== 0 ||
    settings.tasksOffset.y !== 0 ||
    settings.bookmarksOffset.x !== 0 ||
    settings.bookmarksOffset.y !== 0

  // Show first letter of custom name, else signed-in Chrome profile ID/email, else User icon
  const displaySource = settings.name.trim() || profileEmail?.trim() || ''
  const avatarLetter = displaySource ? displaySource[0].toUpperCase() : null

  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          type="button"
          aria-label="Open profile and theme settings"
          className="glass-solid group relative flex h-11 w-11 cursor-pointer items-center justify-center overflow-hidden rounded-full transition-transform hover:scale-105 active:scale-95 focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:outline-none"
        >
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={displaySource || 'Profile'}
              className="h-full w-full object-cover"
            />
          ) : avatarLetter ? (
            <span
              className="flex h-full w-full items-center justify-center text-sm font-semibold"
              style={{ color: 'var(--text-primary)' }}
            >
              {avatarLetter}
            </span>
          ) : (
            <User size={19} weight="bold" style={{ color: 'var(--text-primary)' }} />
          )}
        </button>
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Content
          side="top"
          align="start"
          sideOffset={14}
          className="glass-solid z-50 flex max-h-[80dvh] w-[332px] flex-col overflow-hidden rounded-2xl outline-none"
        >
          {/* Sticky Header so Close icon is always accessible */}
          <div
            className="flex shrink-0 items-center justify-between border-b px-4 py-3"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <h2 className="text-sm font-semibold">Profile & Appearance</h2>
            <Popover.Close
              aria-label="Close"
              className="cursor-pointer rounded-lg p-1 opacity-70 transition hover:bg-black/5 hover:opacity-100 active:scale-95"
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
                className="relative flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border active:scale-95"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--accent-soft)' }}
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
                    onClick={() =>
                      updateSettings({ wallpaperPaused: !settings.wallpaperPaused })
                    }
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
                    style={{ backgroundColor: themeTokens.sourceHex }}
                    title={`Extracted source: ${themeTokens.sourceHex}`}
                  />
                  <span
                    className="h-3 w-3 rounded-full ring-1 ring-black/15"
                    style={{ backgroundColor: themeTokens.accentHex }}
                    title={`Active accent: ${themeTokens.accentHex}`}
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
                        backgroundColor: active ? 'var(--accent)' : 'var(--surface-card)',
                        color: active ? '#ffffff' : 'var(--text-primary)',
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
                  <span>Color tint strength</span>
                  <span>{Math.round(settings.tintStrength * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(settings.tintStrength * 100)}
                  onChange={(e) => updateSettings({ tintStrength: Number(e.target.value) / 100 })}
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
                      onCheckedChange={(checked) =>
                        updateSettings({ showSearchWordmark: checked })
                      }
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

              {panelsMoved && (
                <button
                  type="button"
                  onClick={() => {
                    updateSettings({
                      tasksOffset: { x: 0, y: 0 },
                      bookmarksOffset: { x: 0, y: 0 },
                    })
                    flashStatus('Panels reset to corners')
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
                    color: confirmReset ? '#ffffff' : 'var(--danger-text)',
                    backgroundColor: confirmReset ? '#dc2626' : undefined,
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
              {statusMsg && (
                <p className="text-center text-[11px] font-medium" style={{ color: 'var(--accent-text)' }}>
                  {statusMsg}
                </p>
              )}
            </div>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
