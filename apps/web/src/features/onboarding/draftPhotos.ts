import { libraryThumbnail, menuLibrary } from '../menu-library/catalog'

const photoTypes = ['image/png', 'image/jpeg', 'image/webp']
const localPhoto = /^draft-photo:[a-f0-9-]{36}$/
const galleryPaths = new Set(menuLibrary.map(image => image.url))
// Keep old drafts readable after an illustration is retired from the picker.
galleryPaths.add('/menu-library/bebidas-cerveza-botella.webp')

export function draftPhotoReference(value?: string) {
  return value && (galleryPaths.has(value) || localPhoto.test(value)) ? value : undefined
}

export function draftPhotoThumbnail(source?: string) {
  return source && galleryPaths.has(source) ? libraryThumbnail(source) : undefined
}

function openPhotos(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('cards-menu-draft-photos', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('photos')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export async function saveDraftPhoto(file: File): Promise<string> {
  if (!photoTypes.includes(file.type) || !file.size || file.size > 5 * 1024 * 1024) {
    throw new Error('invalid_photo')
  }
  const bitmap = await createImageBitmap(file)
  bitmap.close()
  const key = 'draft-photo:' + crypto.randomUUID()
  const db = await openPhotos()
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('photos', 'readwrite')
      transaction.oncomplete = () => resolve()
      transaction.onabort = () => reject(transaction.error)
      transaction.objectStore('photos').put(file, key)
    })
    return key
  } finally {
    db.close()
  }
}

export async function readDraftPhoto(key: string): Promise<Blob | undefined> {
  const db = await openPhotos()
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction('photos').objectStore('photos').get(key)
      request.onsuccess = () => resolve(request.result instanceof Blob ? request.result : undefined)
      request.onerror = () => reject(request.error)
    })
  } finally {
    db.close()
  }
}

export function isLocalDraftPhoto(value?: string): value is string {
  return !!value && localPhoto.test(value)
}
