import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useAuth } from '../auth/authContext'
import { AuthStatus } from '../auth/components/AuthStatus'
import { readRankingPrivacy, saveRankingPrivacy, type RankingPrivacy } from './rankingData'
import { rankingNickMaxLength } from './rankingModel'

export function RankingPrivacyForm() {
  const { store, session } = useAuth()
  const [privacy, setPrivacy] = useState<RankingPrivacy>({ rankingNick: '', rankingHidden: false, rankingAvatarVisible: false })
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState(false)
  const submitting = useRef(false)

  useEffect(() => {
    if (!session) return
    let active = true
    void readRankingPrivacy(store.getClient(), session.user.id)
      .then(data => {
        if (active) {
          setPrivacy(data)
          setLoaded(true)
        }
      })
      .catch(() => { if (active) setLoaded(true) })
    return () => { active = false }
  }, [store, session])

  if (!session) return null

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!session || submitting.current) return
    submitting.current = true
    setBusy(true)
    setMessage('')
    try {
      const saved = await saveRankingPrivacy(store.getClient(), session.user.id, privacy)
      setPrivacy(saved)
      setError(false)
      setMessage('Privacidad del ranking actualizada.')
    } catch (cause) {
      setError(true)
      setMessage(cause instanceof Error ? cause.message : 'No pudimos guardar tu configuración de ranking.')
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  return (
    <form className="auth-form ranking-privacy-box" onSubmit={submit} aria-busy={busy}>
      <h2>Privacidad en rankings</h2>
      <label htmlFor="ranking-nick">Nickname público para rankings (opcional)</label>
      <input
        id="ranking-nick"
        maxLength={rankingNickMaxLength}
        placeholder="Ej. TobiL (si queda vacío se usa iniciales)"
        disabled={!loaded || busy}
        value={privacy.rankingNick}
        onChange={e => setPrivacy(p => ({ ...p, rankingNick: e.target.value }))}
      />
      <label className="admin-check">
        <input
          type="checkbox"
          disabled={!loaded || busy}
          checked={privacy.rankingHidden}
          onChange={e => setPrivacy(p => ({ ...p, rankingHidden: e.target.checked, rankingAvatarVisible: e.target.checked ? false : p.rankingAvatarVisible }))}
        />
        Modo discreto: ocultar mi nombre y mostrar solo mis iniciales
      </label>
      <label className="admin-check">
        <input type="checkbox" disabled={!loaded || busy || privacy.rankingHidden}
          checked={privacy.rankingAvatarVisible}
          onChange={e => setPrivacy(p => ({ ...p, rankingAvatarVisible: e.target.checked }))} />
        Mostrar mi foto de perfil en el podio del ranking
      </label>
      <small className="muted">
        Si activás el modo discreto o no cargás un nickname, nunca mostramos tu apellido completo.
      </small>
      {message && <AuthStatus error={error} message={message} />}
      <button className="button-secondary" type="submit" disabled={!loaded || busy}>
        {busy ? 'Guardando…' : 'Guardar privacidad'}
      </button>
    </form>
  )
}
