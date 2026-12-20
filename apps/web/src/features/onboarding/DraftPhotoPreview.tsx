import { useEffect, useState, type ReactNode } from 'react'
import { isLocalDraftPhoto, readDraftPhoto } from './draftPhotos'

export function DraftPhotoPreview({ source, children }: {
  source?: string
  children: (url?: string) => ReactNode
}) {
  const [loaded, setLoaded] = useState<{ source: string; url: string }>()
  useEffect(() => {
    if (!isLocalDraftPhoto(source)) return
    let disposed = false
    let url: string | undefined
    void readDraftPhoto(source).then(blob => {
      if (!blob || disposed) return
      url = URL.createObjectURL(blob)
      setLoaded({ source, url })
    }).catch(() => {})
    return () => {
      disposed = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [source])
  return children(isLocalDraftPhoto(source) ? loaded?.source === source ? loaded.url : undefined : source)
}
