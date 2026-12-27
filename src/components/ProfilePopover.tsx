import { Suspense, lazy, useState } from 'react'
import * as Popover from '@radix-ui/react-popover'
import { User } from '@phosphor-icons/react'
import { useDashboardStore } from '../store/useDashboardStore'

const LazyProfileContent = lazy(() => import('./ProfileContent'))

function preloadProfileContent() {
  void import('./ProfileContent')
}

interface ProfilePopoverProps {
  avatarUrl: string | null
  profileEmail: string | null
  onWallpaperChanged: () => void
  onAvatarChanged: () => void
}

export function ProfilePopover({
  avatarUrl,
  profileEmail,
  onWallpaperChanged,
  onAvatarChanged,
}: ProfilePopoverProps) {
  const name = useDashboardStore((s) => s.settings.name)
  const [open, setOpen] = useState(false)

  // Show first letter of custom name, else signed-in Chrome profile ID/email, else User icon
  const displaySource = name.trim() || profileEmail?.trim() || ''
  const avatarLetter = displaySource ? displaySource[0].toUpperCase() : null

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          onPointerEnter={preloadProfileContent}
          onFocus={preloadProfileContent}
          aria-label="Open profile and theme settings"
          className="glass-solid group relative flex h-11 w-11 cursor-pointer items-center justify-center overflow-hidden rounded-full transition-transform hover:scale-105 active:scale-95 focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:outline-none"
          style={{
            borderColor: 'var(--primary)',
            borderWidth: '1.5px',
          }}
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

      {open && (
        <Popover.Portal>
          <Suspense
            fallback={
              <Popover.Content
                side="top"
                align="start"
                sideOffset={14}
                className="glass-solid z-50 h-40 w-[min(332px,calc(100vw-2rem))] animate-pulse rounded-2xl p-4"
              />
            }
          >
            <LazyProfileContent
              avatarUrl={avatarUrl}
              avatarLetter={avatarLetter}
              profileEmail={profileEmail}
              onWallpaperChanged={onWallpaperChanged}
              onAvatarChanged={onAvatarChanged}
            />
          </Suspense>
        </Popover.Portal>
      )}
    </Popover.Root>
  )
}
