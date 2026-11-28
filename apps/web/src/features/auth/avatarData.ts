import type { AppClient } from './authData'

export const avatarBucket = 'user-avatars'
export const avatarMaxBytes = 2 * 1024 * 1024
export function avatarPath(userId: string) { return `${userId}/avatar.webp` }

// Decode and re-encode to strip metadata and disallow SVG/active content.
export async function prepareAvatar(file: File): Promise<Blob> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Elegí una imagen JPG, PNG o WebP.')
  if (!file.size || file.size > avatarMaxBytes) throw new Error('La imagen debe pesar hasta 2 MB.')
  const bitmap = await createImageBitmap(file)
  try {
    if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > 40000000) throw new Error('La imagen es demasiado grande.')
    const canvas = document.createElement('canvas')
    canvas.width = 512; canvas.height = 512
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('No pudimos preparar la imagen.')
    const side = Math.min(bitmap.width, bitmap.height)
    ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 512, 512)
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => {
      if (blob?.type === 'image/webp' && blob.size <= avatarMaxBytes) resolve(blob)
      else reject(new Error('No pudimos preparar la imagen.'))
    }, 'image/webp', 0.85))
  } finally { bitmap.close() }
}

export async function uploadAvatar(client: AppClient, userId: string, image: Blob) {
  const { error } = await client.storage.from(avatarBucket).upload(avatarPath(userId), image, { upsert: true, contentType: 'image/webp', cacheControl: '0' })
  if (error) throw new Error('No pudimos guardar tu foto. Intentá de nuevo.')
}
export async function removeAvatar(client: AppClient, userId: string) {
  const { error } = await client.storage.from(avatarBucket).remove([avatarPath(userId)])
  if (error) throw new Error('No pudimos eliminar tu foto. Intentá de nuevo.')
}
