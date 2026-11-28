import {useRef, useState} from 'react'
import {useAuth} from '../auth/authContext'
import {achievements, manualIds, type ManualAchievementId} from './achievementModel'
import {awardManualAchievement} from './achievementData'
import {readableCode} from '../loyalty/loyaltyData'

export function ManualAchievementPanel({businessId, code, name, disabled}: {businessId: string; code: string; name: string | null; disabled: boolean}) {
  const auth = useAuth()
  const [id, setId] = useState<ManualAchievementId>('follow_ig')
  const [verified, setVerified] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [failed, setFailed] = useState(false)
  const inFlight = useRef(false)

  async function approve() {
    if (inFlight.current || disabled || !verified) return
    const owner = auth.session?.user.id
    if (!owner) return
    inFlight.current = true; setBusy(true); setMessage('')
    try {
      const result = await awardManualAchievement(auth.store.getClient(), businessId, code, id)
      if (auth.store.getSnapshot().session?.user.id !== owner) return
      setFailed(false)
      setVerified(false)
      setMessage(result.alreadyAwarded ? 'El logro ya estaba aprobado. No se duplicó.' : 'Logro aprobado. El cliente puede reclamar los puntos desde su perfil.')
    } catch (cause) {
      setFailed(true)
      setMessage(cause instanceof Error ? cause.message : 'No pudimos aprobar el logro.')
    } finally {
      inFlight.current = false; setBusy(false)
    }
  }

  return <details className="achievement-manual">
    <summary>Validar un logro presencial</summary>
    <div className="achievement-manual-body">
      <p className="muted">Cliente: {name || 'Cuenta sin nombre'} · {readableCode(code)}. Verificá la acción en su celular. Esta aprobación no acredita puntos directamente.</p>
      <label>Logro
        <select value={id} disabled={disabled || busy} onChange={e => {setId(e.target.value as ManualAchievementId); setVerified(false); setMessage('')}}>
          {manualIds.map(value => <option key={value} value={value}>{achievements.find(a => a.id === value)?.name}</option>)}
        </select>
      </label>
      <label><input type="checkbox" checked={verified} disabled={disabled || busy} onChange={e => setVerified(e.target.checked)}/> Confirmo que vi la acción realizada por este cliente.</label>
      <button type="button" className="button-secondary" disabled={disabled || busy || !verified} onClick={() => void approve()}>{busy ? 'Confirmando…' : 'Aprobar logro'}</button>
      {message && <p role={failed ? 'alert' : 'status'}>{message}</p>}
      <small className="muted">Solo logros activos, una vez por comercio y cliente, con una compra confirmada.</small>
    </div>
  </details>
}
