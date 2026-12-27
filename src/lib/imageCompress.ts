/**
 * Compresses oversized uploaded static wallpapers into crisp WebP Blobs
 * before saving to IndexedDB, keeping new-tab load and RAM usage lean.
 */
export async function compressWallpaperImage(
  file: File,
  maxDimension = 2560,
  quality = 0.84,
): Promise<Blob> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif' || file.type === 'image/svg+xml') {
    return file
  }
  try {
    const bitmap = await createImageBitmap(file)
    const maxSide = Math.max(bitmap.width, bitmap.height)
    const scale = maxSide > maxDimension ? maxDimension / maxSide : 1
    const width = Math.max(1, Math.round(bitmap.width * scale))
    const height = Math.max(1, Math.round(bitmap.height * scale))

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      bitmap.close()
      return file
    }
    ctx.drawImage(bitmap, 0, 0, width, height)
    bitmap.close()

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/webp', quality),
    )
    if (blob && blob.size < file.size) {
      return blob
    }
    return file
  } catch {
    return file
  }
}
