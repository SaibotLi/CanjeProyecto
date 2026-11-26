import { menuLibrary } from './catalog'

// Only bundled assets can become library uploads. Paths never come from user input.
export async function libraryImageFile(id: string, request: typeof fetch = fetch): Promise<File> {
  const image = menuLibrary.find(entry => entry.id === id)
  if (!image) throw new Error('Ilustración no disponible.')
  const response = await request(image.url, { signal: AbortSignal.timeout(15000), redirect: 'error' })
  if (!response.ok) throw new Error('No pudimos cargar la ilustración. Reintentá cuando vuelva la conexión.')
  const blob = await response.blob()
  if (blob.type !== 'image/webp' || !blob.size || blob.size > 5 * 1024 * 1024) throw new Error('Ilustración no disponible.')
  return new File([blob], `${image.id}.webp`, { type: 'image/webp' })
}
