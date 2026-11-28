import { useRef, useState } from 'react'
import { useAuth } from './authContext'
import { AvatarImage } from './UserAvatar'
import { notifyAvatarChanged, useAvatar } from './useAvatar'
import { prepareAvatar, removeAvatar, uploadAvatar } from './avatarData'
import { AuthStatus } from './components/AuthStatus'

export function AvatarEditor() {
  const auth = useAuth(), avatar = useAvatar(), input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [error, setError] = useState(false)
  const submitting = useRef(false)
  async function change(file?: File) {
    const userId = auth.session?.user.id
    if (!userId || submitting.current) return
    submitting.current = true; setBusy(true); setMessage('')
    const current = () => auth.store.getSnapshot().session?.user.id === userId && !auth.store.getSnapshot().signingOut
    try {
      if (file) {
        const blob = await prepareAvatar(file)
        if (!current()) return
        await uploadAvatar(auth.store.getClient(), userId, blob)
      } else await removeAvatar(auth.store.getClient(), userId)
      if (!current()) return
      notifyAvatarChanged(userId); setError(false); setMessage(file ? 'Foto guardada.' : 'Foto eliminada.')
    } catch (failure) {
      if (current()) { setError(true); setMessage(failure instanceof Error ? failure.message : 'No pudimos actualizar tu foto.') }
    } finally { submitting.current = false; setBusy(false); if (input.current) input.current.value = '' }
  }
  return <section className="avatar-editor" aria-labelledby="avatar-title" aria-busy={busy}>
    <h2 id="avatar-title">Tu foto de perfil</h2><AvatarImage {...avatar} />
    <p className="muted" id="avatar-help">JPG, PNG o WebP, hasta 2 MB. Se recorta al centro.</p>
    <button type="button" className="button-primary avatar-file-button" disabled={busy} onClick={() => input.current?.click()}>{avatar.src ? 'Cambiar foto' : 'Elegir foto de mis archivos'}</button>
    <input ref={input} id="avatar-file" className="avatar-file-input" aria-label="Seleccionar foto de perfil" type="file" accept="image/jpeg,image/png,image/webp" aria-describedby="avatar-help" disabled={busy} onChange={e => { const file = e.target.files?.[0]; if (file) void change(file) }} />
    {avatar.src && <button type="button" className="button-secondary" disabled={busy} onClick={() => { void change() }}>Eliminar foto</button>}
    {busy && <AuthStatus message="Actualizando tu foto…" />}{message && <AuthStatus error={error} message={message} />}
  </section>
}
