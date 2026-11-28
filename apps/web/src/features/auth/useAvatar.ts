import { useEffect, useState } from 'react'
import { useAuth } from './authContext'
import { avatarBucket, avatarPath } from './avatarData'
import { createInflightReads } from '../../lib/inflightReads'

const changedEvent = 'canje-avatar-changed'
const sharedDownload = createInflightReads<{data: Blob | null}>()
let changeEpoch = 0
export function notifyAvatarChanged(userId: string) { changeEpoch++; window.dispatchEvent(new CustomEvent(changedEvent, { detail: userId })) }

export function useAvatar() {
  const auth = useAuth(), userId = auth.session?.user.id
  const [version, setVersion] = useState(0)
  const [image, setImage] = useState<{ owner: string; url: string } | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const changed = (event: Event) => { if ((event as CustomEvent<string>).detail === userId) setVersion(v => v + 1) }
    window.addEventListener(changedEvent, changed)
    return () => window.removeEventListener(changedEvent, changed)
  }, [userId])
  useEffect(() => {
    if (!userId || auth.signingOut) return
    let active = true, objectUrl: string | undefined
    const client = auth.store.getClient(), key = JSON.stringify([userId, auth.revision, changeEpoch])
    void sharedDownload(client,key,()=>client.storage.from(avatarBucket).download(avatarPath(userId))).then(({ data }) => {
      if (!active) return
      if (data) { objectUrl = URL.createObjectURL(data); setImage({ owner: userId, url: objectUrl }) }
      else setImage(null)
      setFailed(false)
    }).catch(() => { if (active) setImage(null) })
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [auth.store, userId, auth.revision, auth.signingOut, version])
  return { src: !auth.signingOut && !failed && image && image.owner === userId ? image.url : null, onError: () => setFailed(true) }
}
