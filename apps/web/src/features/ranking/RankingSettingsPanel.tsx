import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../auth/authContext'
import { AuthStatus } from '../auth/components/AuthStatus'
import { useBusiness } from '../business/businessContext'
import { readBusinessRanking, saveRankingSettings } from './rankingData'
import { defaultRankingSettings, type RankingSettings } from './rankingModel'

export function RankingSettingsPanel() {
  const auth = useAuth()
  const { business } = useBusiness()
  const client = auth.store.getClient()
  const [settings, setSettings] = useState<RankingSettings>(defaultRankingSettings)
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState(false)

  useEffect(() => {
    if (!business.loyaltyEnabled) return
    let active = true
    void readBusinessRanking(client, business.id, 'monthly')
      .then(res => {
        if (active) {
          setSettings(res.settings)
          setLoaded(true)
        }
      })
      .catch(() => { if (active) setLoaded(true) })
    return () => { active = false }
  }, [client, business.id, business.loyaltyEnabled])

  if (!business.loyaltyEnabled) return null

  async function save(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setMessage('')
    try {
      const next = await saveRankingSettings(client, business.id, settings)
      setSettings(next.settings)
      setError(false)
      setMessage('Configuración del ranking guardada.')
    } catch (cause) {
      setError(true)
      setMessage(cause instanceof Error ? cause.message : 'No pudimos guardar el ranking.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="admin-form" onSubmit={save} aria-busy={busy}>
      <fieldset disabled={!loaded || busy}>
        <legend>Ranking semanal y mensual de puntos</legend>
        <p className="business-form-help">
          Muestra el Top de clientes según puntos sumados por compras reales. Podés desactivarlo si no querés regalar premios extra.
        </p>

        <label className="admin-check">
          <input
            type="checkbox"
            checked={settings.enabled}
            onChange={e => setSettings(s => ({ ...s, enabled: e.target.checked }))}
          />
          Activar ranking público y premios en este comercio
        </label>

        {settings.enabled && (
          <>
            <label className="admin-check">
              <input
                type="checkbox"
                checked={settings.monthly_enabled}
                onChange={e => setSettings(s => ({ ...s, monthly_enabled: e.target.checked }))}
              />
              Mostrar Ranking Mensual
            </label>
            <label htmlFor="rank-m1">Premio mensual Top 1 (PTS)</label>
            <input id="rank-m1" type="number" min={0} max={50000} value={settings.monthly_top1_points} onChange={e => setSettings(s => ({ ...s, monthly_top1_points: Number(e.target.value) }))} />
            <label htmlFor="rank-m2">Premio mensual Top 2 (PTS)</label>
            <input id="rank-m2" type="number" min={0} max={50000} value={settings.monthly_top2_points} onChange={e => setSettings(s => ({ ...s, monthly_top2_points: Number(e.target.value) }))} />
            <label htmlFor="rank-m3">Premio mensual Top 3 (PTS)</label>
            <input id="rank-m3" type="number" min={0} max={50000} value={settings.monthly_top3_points} onChange={e => setSettings(s => ({ ...s, monthly_top3_points: Number(e.target.value) }))} />
            <label htmlFor="rank-mnote">Nota de premio mensual (opcional)</label>
            <input id="rank-mnote" maxLength={160} placeholder="Ej. Top 1: 1.000 PTS + Botella a elección" value={settings.monthly_prize_note} onChange={e => setSettings(s => ({ ...s, monthly_prize_note: e.target.value }))} />

            <label className="admin-check">
              <input
                type="checkbox"
                checked={settings.weekly_enabled}
                onChange={e => setSettings(s => ({ ...s, weekly_enabled: e.target.checked }))}
              />
              Mostrar Ranking Semanal (Lun–Dom)
            </label>
            <label htmlFor="rank-w1">Premio semanal Top 1 (PTS)</label>
            <input id="rank-w1" type="number" min={0} max={20000} value={settings.weekly_top1_points} onChange={e => setSettings(s => ({ ...s, weekly_top1_points: Number(e.target.value) }))} />
            <label htmlFor="rank-w2">Premio semanal Top 2 (PTS)</label>
            <input id="rank-w2" type="number" min={0} max={20000} value={settings.weekly_top2_points} onChange={e => setSettings(s => ({ ...s, weekly_top2_points: Number(e.target.value) }))} />
            <label htmlFor="rank-w3">Premio semanal Top 3 (PTS)</label>
            <input id="rank-w3" type="number" min={0} max={20000} value={settings.weekly_top3_points} onChange={e => setSettings(s => ({ ...s, weekly_top3_points: Number(e.target.value) }))} />
            <label htmlFor="rank-wnote">Nota de premio semanal (opcional)</label>
            <input id="rank-wnote" maxLength={160} placeholder="Ej. Top 1: 250 PTS · Top 2: 120 PTS" value={settings.weekly_prize_note} onChange={e => setSettings(s => ({ ...s, weekly_prize_note: e.target.value }))} />
          </>
        )}
      </fieldset>
      {message && <AuthStatus error={error} message={message} />}
      <button className="button-secondary" type="submit" disabled={!loaded || busy}>
        {busy ? 'Guardando…' : 'Guardar configuración de ranking'}
      </button>
    </form>
  )
}
