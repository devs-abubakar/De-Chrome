/**
 * Captures a lightweight WebP poster frame from a live video wallpaper
 * so backgrounded tabs can unmount the <video> decoder buffer completely
 * (freeing 40-150 MB RAM/VRAM per hidden tab) while showing an identical frame.
 */
export async function captureVideoPoster(videoFile: Blob, maxDimension = 1280): Promise<Blob | null> {
  const tempUrl = URL.createObjectURL(videoFile)
  try {
    return await new Promise<Blob | null>((resolve) => {
      const video = document.createElement('video')
      video.muted = true
      video.playsInline = true
      video.preload = 'auto'

      let settled = false
      const done = (blob: Blob | null) => {
        if (settled) return
        settled = true
        video.pause()
        video.removeAttribute('src')
        video.load()
        resolve(blob)
      }

      const draw = () => {
        const vw = video.videoWidth || 640
        const vh = video.videoHeight || 360
        const scale = Math.min(1, maxDimension / Math.max(vw, vh))
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.round(vw * scale))
        canvas.height = Math.max(1, Math.round(vh * scale))
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          done(null)
          return
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
        canvas.toBlob((blob) => done(blob), 'image/webp', 0.8)
      }

      video.onloadeddata = () => {
        const seekTo = Math.min(0.25, (video.duration || 0) * 0.12)
        if (seekTo > 0 && Number.isFinite(seekTo)) {
          video.currentTime = seekTo
        } else {
          draw()
        }
      }
      video.onseeked = draw
      video.onerror = () => done(null)
      video.src = tempUrl
    })
  } finally {
    URL.revokeObjectURL(tempUrl)
  }
}

const WALLPAPER_CACHE_NAME = 'dechrome-wallpapers-v1'
export const WALLPAPER_CACHE_URL = '/__dechrome_wallpaper__'

/**
 * Mirrors the active static wallpaper blob in Cache API under a fixed same-origin URL
 * so multiple open New Tabs can share Chromium's decoded image cache.
 */
export async function cacheSharedWallpaper(blob: Blob): Promise<void> {
  if (!('caches' in window)) return
  try {
    const cache = await caches.open(WALLPAPER_CACHE_NAME)
    await cache.put(
      WALLPAPER_CACHE_URL,
      new Response(blob, { headers: { 'Content-Type': blob.type || 'image/webp' } }),
    )
  } catch {
    // Fallback to IndexedDB blob URL silently
  }
}

export async function hasSharedWallpaper(): Promise<boolean> {
  if (!('caches' in window)) return false
  try {
    const cache = await caches.open(WALLPAPER_CACHE_NAME)
    const match = await cache.match(WALLPAPER_CACHE_URL)
    return Boolean(match)
  } catch {
    return false
  }
}

export async function clearSharedWallpaper(): Promise<void> {
  if (!('caches' in window)) return
  try {
    const cache = await caches.open(WALLPAPER_CACHE_NAME)
    await cache.delete(WALLPAPER_CACHE_URL)
  } catch {
    // Ignore
  }
}
