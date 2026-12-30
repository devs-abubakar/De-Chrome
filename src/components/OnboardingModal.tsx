import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BookmarkSimple,
  Check,
  Image as ImageIcon,
  Keyboard,
  MagnifyingGlass,
  Sparkle,
  X,
} from '@phosphor-icons/react'
import { compressWallpaperImage } from '../lib/imageCompress'
import { notify } from '../lib/notify'
import { deleteBlobAsset, saveBlobAsset } from '../lib/storage'
import { SEARCH_ENGINE_LABELS } from '../lib/url'
import {
  cacheSharedWallpaper,
  captureVideoPoster,
  clearSharedWallpaper,
} from '../lib/wallpaperCache'
import { useDashboardStore } from '../store/useDashboardStore'
import type { GlassMode, SearchEngine } from '../types'

interface OnboardingModalProps {
  profileEmail: string | null
  onWallpaperChanged: () => void
}

const ENGINES = Object.keys(SEARCH_ENGINE_LABELS) as SearchEngine[]
const GLASS_MODES: GlassMode[] = ['auto', 'light', 'dark']

export default function OnboardingModal({
  profileEmail,
  onWallpaperChanged,
}: OnboardingModalProps) {
  const settings = useDashboardStore((s) => s.settings)
  const updateSettings = useDashboardStore((s) => s.updateSettings)
  const clearStarterContent = useDashboardStore((s) => s.clearStarterContent)
  const hasStarterIds = useDashboardStore(
    (s) =>
      s.tasks.some((t) => t.id === 'task-1') ||
      s.bookmarks.some((b) => b.id === 'bm-1') ||
      s.dockItems.some((d) => d.id === 'dock-1'),
  )

  const [step, setStep] = useState<0 | 1>(0)
  const [startBlank, setStartBlank] = useState(false)
  const [uploading, setUploading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const finish = (skipWorkspaceChoice = false) => {
    if (!skipWorkspaceChoice && startBlank && hasStarterIds) {
      clearStarterContent()
    }
    updateSettings({ onboardingCompleted: true })
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        updateSettings({ onboardingCompleted: true })
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [updateSettings])

  const handleWallpaperPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const isVideo = file.type.startsWith('video/')
    const isImage = file.type.startsWith('image/')
    if (!isVideo && !isImage) {
      notify('Unsupported file', 'Choose an image, MP4, or WebM file')
      return
    }
    setUploading(true)
    try {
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
    } finally {
      setUploading(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.24)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
    >
      <div className="glass-solid page-swap flex w-[min(420px,calc(100vw-2rem))] flex-col gap-5 rounded-3xl p-5 sm:p-6">
        {/* Top bar */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="./icon-128.png"
              alt="ReChrome"
              className="h-9 w-9 shrink-0 rounded-xl ring-1 ring-black/10"
            />
            <div>
              <h2
                id="onboarding-title"
                className="text-[15px] font-semibold leading-tight tracking-[-0.015em]"
                style={{ color: 'var(--text-primary)' }}
              >
                {step === 0 ? 'Welcome to ReChrome' : 'A few quick shortcuts'}
              </h2>
              <p className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                {step === 0
                  ? 'Everything stays offline. Changes preview live behind.'
                  : 'Save sites fast and keep separate boards.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => finish(true)}
            aria-label="Skip setup"
            title="Skip (Esc)"
            className="cursor-pointer rounded-lg p-1.5 opacity-60 transition hover:bg-[var(--hover-overlay)] hover:opacity-100 active:scale-95"
            style={{ color: 'var(--text-primary)' }}
          >
            <X size={15} weight="bold" />
          </button>
        </div>

        {/* Step body */}
        {step === 0 ? (
          <div className="flex flex-col gap-3.5">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="onboarding-name"
                className="px-0.5 text-[11px] font-medium"
                style={{ color: 'var(--text-muted)' }}
              >
                Name (optional)
              </label>
              <input
                id="onboarding-name"
                type="text"
                value={settings.name}
                onChange={(e) => updateSettings({ name: e.target.value })}
                placeholder={profileEmail || 'Used for your avatar initial'}
                className="glass-input rounded-xl px-3 py-2 text-xs font-medium"
                autoFocus
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <span
                className="px-0.5 text-[11px] font-medium"
                style={{ color: 'var(--text-muted)' }}
              >
                Search engine
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {ENGINES.map((engine) => {
                  const active = settings.searchEngine === engine
                  return (
                    <button
                      key={engine}
                      type="button"
                      onClick={() => updateSettings({ searchEngine: engine })}
                      className="cursor-pointer rounded-xl py-2 text-xs font-medium transition active:scale-95"
                      style={{
                        backgroundColor: active ? 'var(--primary)' : 'var(--surface-card)',
                        color: active ? 'var(--on-primary)' : 'var(--text-primary)',
                        border: `1px solid ${active ? 'transparent' : 'var(--border-subtle)'}`,
                      }}
                    >
                      {SEARCH_ENGINE_LABELS[engine]}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <span
                className="px-0.5 text-[11px] font-medium"
                style={{ color: 'var(--text-muted)' }}
              >
                Glass mode
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {GLASS_MODES.map((mode) => {
                  const active = settings.glassMode === mode
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => updateSettings({ glassMode: mode })}
                      className="cursor-pointer rounded-xl py-2 text-xs font-medium capitalize transition active:scale-95"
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
            </div>

            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="glass-subcard flex cursor-pointer items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-medium disabled:opacity-60 active:scale-[0.98]"
              style={{ color: 'var(--text-primary)' }}
            >
              <ImageIcon size={15} />
              {uploading
                ? 'Applying wallpaper…'
                : settings.wallpaperPreset === 'custom'
                  ? 'Change wallpaper (colors adapt automatically)'
                  : 'Pick a wallpaper or live video (optional)'}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,video/mp4,video/webm"
              onChange={handleWallpaperPick}
              className="hidden"
            />
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              <li className="glass-subcard flex items-start gap-3 rounded-2xl p-3">
                <span
                  className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                  style={{
                    backgroundColor: 'var(--primary-container)',
                    color: 'var(--on-primary-container)',
                  }}
                >
                  <BookmarkSimple size={15} weight="fill" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold">Right-click any site or link</p>
                  <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Pick <strong>Add to ReChrome</strong> to add to Bookmarks, Dock, or multiple
                    pages.
                  </p>
                </div>
              </li>

              <li className="glass-subcard flex items-start gap-3 rounded-2xl p-3">
                <span
                  className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                  style={{
                    backgroundColor: 'var(--primary-container)',
                    color: 'var(--on-primary-container)',
                  }}
                >
                  <Keyboard size={15} weight="bold" />
                </span>
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-xs font-semibold">
                    Quick-save active tab
                    <kbd
                      className="rounded px-1.5 py-0.5 text-[10px] font-medium"
                      style={{
                        backgroundColor: 'var(--hover-overlay)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      Alt+Shift+B
                    </kbd>
                  </p>
                  <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Or press the ReChrome toolbar icon to drop it into Bookmarks.
                  </p>
                </div>
              </li>

              <li className="glass-subcard flex items-start gap-3 rounded-2xl p-3">
                <span
                  className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                  style={{
                    backgroundColor: 'var(--primary-container)',
                    color: 'var(--on-primary-container)',
                  }}
                >
                  <MagnifyingGlass size={15} weight="bold" />
                </span>
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-xs font-semibold">
                    Search, drag & boards
                    <kbd
                      className="rounded px-1.5 py-0.5 text-[10px] font-medium"
                      style={{
                        backgroundColor: 'var(--hover-overlay)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      /
                    </kbd>
                  </p>
                  <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Drag panel headers to rearrange, and hover the top pill to add pages.
                  </p>
                </div>
              </li>
            </ul>

            {hasStarterIds && (
              <div className="flex flex-col gap-1.5 pt-1">
                <span
                  className="px-0.5 text-[11px] font-medium"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Starting workspace
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setStartBlank(false)}
                    className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium transition active:scale-95"
                    style={{
                      backgroundColor: !startBlank ? 'var(--primary)' : 'var(--surface-card)',
                      color: !startBlank ? 'var(--on-primary)' : 'var(--text-primary)',
                      border: `1px solid ${!startBlank ? 'transparent' : 'var(--border-subtle)'}`,
                    }}
                  >
                    {!startBlank && <Check size={12} weight="bold" />}
                    Keep starters
                  </button>
                  <button
                    type="button"
                    onClick={() => setStartBlank(true)}
                    className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium transition active:scale-95"
                    style={{
                      backgroundColor: startBlank ? 'var(--primary)' : 'var(--surface-card)',
                      color: startBlank ? 'var(--on-primary)' : 'var(--text-primary)',
                      border: `1px solid ${startBlank ? 'transparent' : 'var(--border-subtle)'}`,
                    }}
                  >
                    {startBlank && <Sparkle size={12} weight="fill" />}
                    Start blank
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <div className="flex items-center gap-1.5" aria-label={`Step ${step + 1} of 2`}>
            {[0, 1].map((idx) => (
              <span
                key={idx}
                className="h-1.5 rounded-full transition-all duration-200"
                style={{
                  width: step === idx ? 18 : 6,
                  backgroundColor: step === idx ? 'var(--primary)' : 'var(--outline-variant)',
                }}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {step === 0 ? (
              <button
                type="button"
                onClick={() => finish(true)}
                className="cursor-pointer rounded-xl px-3 py-2 text-xs font-medium opacity-75 transition hover:bg-[var(--hover-overlay)] hover:opacity-100 active:scale-95"
                style={{ color: 'var(--text-primary)' }}
              >
                Skip
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStep(0)}
                className="glass-subcard flex cursor-pointer items-center gap-1 rounded-xl px-3 py-2 text-xs font-medium active:scale-95"
                style={{ color: 'var(--text-primary)' }}
              >
                <ArrowLeft size={13} weight="bold" />
                Back
              </button>
            )}

            {step === 0 ? (
              <button
                type="button"
                onClick={() => setStep(1)}
                className="flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-transform active:scale-95"
                style={{ backgroundColor: 'var(--primary)', color: 'var(--on-primary)' }}
              >
                Continue
                <ArrowRight size={13} weight="bold" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => finish(false)}
                className="cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold transition-transform active:scale-95"
                style={{ backgroundColor: 'var(--primary)', color: 'var(--on-primary)' }}
              >
                Get started
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
