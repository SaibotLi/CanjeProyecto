import {useEffect, useRef, useState, type FormEvent} from 'react'
import {useAuth} from '../auth/authContext'
import {useBusiness} from '../business/businessContext'
import {defaultSettings, weekdayLabels, achievements, conditionText, type AchievementSettings} from './achievementModel'
import {readAchievements, saveAchievementSettings} from './achievementData'
import {notifyAchievements} from './useAchievements'
import './achievements.css'

export function AchievementSettingsPanel() {
  const auth = useAuth(), {business} = useBusiness()
  const [settings, setSettings] = useState<AchievementSettings>(defaultSettings)
  const [loaded, setLoaded] = useState(false), [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(''), [error, setError] = useState(false)
  const [revision, setRevision] = useState(0), inFlight = useRef(false)

  useEffect(() => {
    let active = true
    void readAchievements(auth.store.getClient(), business.id)
      .then(data => {
        if (active) {
          setSettings({...defaultSettings, ...data.settings})
          setLoaded(true)
          setMessage('')
          setError(false)
        }
      })
      .catch(cause => {
        if (active) {
          setError(true)
          setMessage(cause.message)
        }
      })
    return () => { active = false }
  }, [auth.store, business.id, revision])

  async function save(e: FormEvent) {
    e.preventDefault()
    if (inFlight.current || !loaded) return
    inFlight.current = true; setBusy(true); setMessage('')
    try {
      const result = await saveAchievementSettings(auth.store.getClient(), business.id, settings)
      setSettings({...defaultSettings, ...result.settings})
      setError(false)
      setMessage('Configuración de logros guardada.')
      notifyAchievements()
    } catch (cause) {
      setError(true)
      setMessage(cause instanceof Error ? cause.message : 'No pudimos guardar los logros.')
    } finally { inFlight.current = false; setBusy(false) }
  }

  return (
    <section className="admin-editor achievement-settings" aria-labelledby="achievement-settings-title">
      <h2 id="achievement-settings-title">Logros y puntos bonus</h2>
      <p className="muted">
        Títulos, marcos y puntos extra (se acreditan una única vez tras compras reales confirmadas). Recomendado mantener los bonus por debajo del primer premio para proteger tu caja.
      </p>
      {!business.loyaltyEnabled && (
        <p className="achievement-notice">Para registrar progreso necesitás el servicio de fidelización activo. Podés preparar las condiciones y mantener los logros apagados.</p>
      )}
      <form className="admin-form" onSubmit={e => void save(e)}>
        <fieldset disabled={!loaded || busy || !business.isActive}>
          <legend>Reglas de este comercio</legend>
          <label className="admin-check">
            <input
              type="checkbox"
              checked={settings.enabled}
              disabled={!business.loyaltyEnabled}
              onChange={e => setSettings(s => ({...s, enabled: e.target.checked}))}
            />
            Activar logros en este comercio
          </label>
          {achievements.map(a => (
            <div key={a.id} className="achievement-admin-row">
              <label>
                {a.name}: días necesarios
                <input
                  type="number"
                  min={1}
                  max={365}
                  required
                  value={settings[a.goal]}
                  onChange={e => setSettings(s => ({...s, [a.goal]: Number(e.target.value)}))}
                />
              </label>
              <label>
                Bonus (PTS, 0 = solo estético)
                <input
                  type="number"
                  min={0}
                  max={500}
                  required
                  value={settings[a.bonus] ?? 0}
                  onChange={e => setSettings(s => ({...s, [a.bonus]: Number(e.target.value)}))}
                />
              </label>
            </div>
          ))}
          <fieldset>
            <legend>Aliado de la calma: días a potenciar</legend>
            <div className="achievement-weekdays">
              {weekdayLabels.map((day, index) => (
                <label key={day}>
                  <input
                    type="checkbox"
                    checked={settings.quiet_days.includes(index)}
                    onChange={e => setSettings(s => ({
                      ...s,
                      quiet_days: e.target.checked ? [...s.quiet_days, index].sort() : s.quiet_days.filter(d => d !== index),
                    }))}
                  />
                  {day}
                </label>
              ))}
            </div>
          </fieldset>
          <label>
            Desde (hora local, incluida)
            <input type="number" min={0} max={23} required value={settings.quiet_start} onChange={e => setSettings(s => ({...s, quiet_start: Number(e.target.value)}))} />
          </label>
          <label>
            Hasta (hora local, excluida)
            <input type="number" min={1} max={24} required value={settings.quiet_end} onChange={e => setSettings(s => ({...s, quiet_end: Number(e.target.value)}))} />
          </label>
          <p className="muted">Zona: {business.timezone}. Elegí un intervalo dentro del mismo día.</p>
        </fieldset>
        <div className="achievement-rule-preview">
          {achievements.map(a => (
            <p key={a.id}>
              <strong>{a.name} (+{settings[a.bonus] ?? 0} PTS):</strong> {conditionText(a.id, settings)}
            </p>
          ))}
        </div>
        {message && <p role={error ? 'alert' : 'status'}>{message}</p>}
        {!loaded ? (
          <button type="button" className="button-secondary" onClick={() => setRevision(r => r + 1)}>Reintentar configuración</button>
        ) : (
          <button type="submit" className="button-primary" disabled={busy || !business.isActive}>
            {busy ? 'Guardando…' : 'Guardar logros'}
          </button>
        )}
      </form>
    </section>
  )
}
