import {useEffect, useRef, useState, type FormEvent} from 'react'
import {useAuth} from '../auth/authContext'
import {useBusiness} from '../business/businessContext'
import {useAuthority} from '../authority/authorityContext'
import {defaultSettings, weekdayLabels, achievements, conditionText, activeIds, bonusOf, enableSeasonalAchievements, isSeasonalAchievementId, eventIds, type AchievementId, type AchievementSettings} from './achievementModel'
import {readAchievements, saveAchievementSettings} from './achievementData'
import {notifyAchievements} from './useAchievements'
import {SeasonalAchievementSettings} from './SeasonalAchievementSettings'
import './achievements.css'

export function AchievementSettingsPanel() {
  const auth = useAuth(), context = useBusiness(), {business} = context, authority = useAuthority()
  const [settings, setSettings] = useState<AchievementSettings>(defaultSettings)
  const [saved, setSaved] = useState<AchievementSettings | null>(null)
  const [loaded, setLoaded] = useState(false), [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(''), [error, setError] = useState(false)
  const [revision, setRevision] = useState(0), inFlight = useRef(false)
  const allowed = !!auth.session && !auth.signingOut && !auth.logoutError && authority.status === 'ready' && !authority.checking && !context.checking && !context.refreshError && business.isActive && authority.data?.tenant?.id === business.id && authority.data.tenant.isActive
  const disabled = !loaded || busy || !allowed

  useEffect(() => {
    let active = true
    void readAchievements(auth.store.getClient(), business.id)
      .then(data => {
        if (active) {
          setSettings({...defaultSettings, ...data.settings})
          setSaved(data.settings)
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

  async function persist(next: AchievementSettings, seasonal = false) {
    if (inFlight.current || disabled) return
    const owner = auth.session?.user.id
    inFlight.current = true; setBusy(true); setMessage('')
    try {
      const result = await saveAchievementSettings(auth.store.getClient(), business.id, next)
      if (auth.store.getSnapshot().session?.user.id !== owner) return
      setSettings({...defaultSettings, ...result.settings})
      setSaved(result.settings)
      if (seasonal && !eventIds.every(id => activeIds(result.settings).includes(id))) throw Error('No pudimos confirmar todos los eventos. Revis� la selecci�n guardada y reintent�.')
      setError(false)
      setMessage(seasonal ? 'Todos los eventos est�n guardados. Los eventos de calendario tienen fechas autom�ticas; todos admiten validaci�n presencial.' : 'Configuraci�n de logros guardada.')
      notifyAchievements()
    } catch (cause) {
      setError(true)
      setMessage(cause instanceof Error ? cause.message : 'No pudimos guardar los logros.')
    } finally { inFlight.current = false; setBusy(false) }
  }
  function save(e: FormEvent) {
    e.preventDefault()
    void persist(settings)
  }
  function toggle(id: AchievementId, checked: boolean) {
    setSettings(s => ({...s, active_ids: checked ? [...new Set([...activeIds(s), id])] : activeIds(s).filter(value => value !== id)}))
  }

  return (
    <section className="admin-editor achievement-settings" aria-labelledby="achievement-settings-title">
      <h2 id="achievement-settings-title">Logros y puntos bonus</h2>
      <p className="muted">
        T�tulos, marcos y puntos extra (se acreditan una �nica vez tras compras reales confirmadas). Recomendado mantener los bonus por debajo del primer premio para proteger tu caja.
      </p>
      {!business.loyaltyEnabled && (
        <p className="achievement-notice">Para registrar progreso necesit�s el servicio de fidelizaci�n activo. Pod�s preparar las condiciones y mantener los logros apagados.</p>
      )}
      <form className="admin-form" onSubmit={e => void save(e)}>
        <fieldset disabled={disabled}>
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
          <SeasonalAchievementSettings settings={settings} saved={saved} disabled={disabled || !business.loyaltyEnabled} onToggle={toggle} onActivateAll={() => void persist(enableSeasonalAchievements(settings),true)}/>
          <p className="muted">Ocho logros esenciales y rangos de fidelidad recomendados. Activ� los sociales solo si tu equipo puede verificarlos en barra.</p>
          <div className="achievement-toggle-grid">
            {achievements.filter(a => !isSeasonalAchievementId(a.id) && a.metric !== 'ranking').map(a => <label key={a.id} className="achievement-toggle">
              <input type="checkbox" checked={activeIds(settings).includes(a.id)} onChange={e => toggle(a.id,e.target.checked)}/>
              <span><strong>{a.name}</strong><small>{a.frame ? `Marco ${a.frame} � ` : ''}{a.metric === 'manual' ? 'Validaci�n manual � ' : ''}{bonusOf(a.id, settings)>0 ? `+${bonusOf(a.id, settings)} PTS` : a.frame ? 'Marco + t�tulo' : 'T�tulo'}</small></span>
            </label>)}
          </div>
          <details className="achievement-advanced">
            <summary>Personalizar metas y bonus existentes</summary>
            {(['first', 'regular', 'quiet'] as const).map(id => {
              const a = achievements.find(item => item.id === id)!
              const goal = `${id}_goal` as const, bonus = `${id}_bonus` as const
              return <div key={id} className="achievement-admin-row">
                <label>{a.name}: d�as necesarios
                  <input type="number" min={1} max={365} required value={settings[goal]} onChange={e => setSettings(s => ({...s, [goal]: Number(e.target.value)}))}/>
                </label>
                <label>Bonus (0-500 PTS)
                  <input type="number" min={0} max={500} required value={bonusOf(id, settings)} onChange={e => setSettings(s => ({...s, [bonus]: Number(e.target.value)}))}/>
                </label>
              </div>
            })}
          </details>
          <fieldset>
            <legend>Aliado de la calma: d�as a potenciar</legend>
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
          <p className="muted">Zona: {business.timezone}. Eleg� un intervalo dentro del mismo d�a.</p>
        </fieldset>
        <div className="achievement-rule-preview">
          {achievements.filter(a => activeIds(settings).includes(a.id)).map(a => (
            <p key={a.id}>
              <strong>{a.name} ({bonusOf(a.id, settings)>0 ? `+${bonusOf(a.id, settings)} PTS` : a.frame ? 'Marco + t�tulo' : 'T�tulo'}):</strong> {conditionText(a.id, settings)}
            </p>
          ))}
        </div>
        {message && <p role={error ? 'alert' : 'status'}>{message}</p>}
        {!loaded ? (
          <button type="button" className="button-secondary" onClick={() => setRevision(r => r + 1)}>Reintentar configuraci�n</button>
        ) : (
          <button type="submit" className="button-primary" disabled={disabled}>
            {busy ? 'Guardando.' : 'Guardar logros'}
          </button>
        )}
      </form>
    </section>
  )
}

export function AchievementSettingsPage() {
  const auth = useAuth(), {business} = useBusiness()
  return <section className="admin-workspace"><p className="eyebrow">{business.name} � FIDELIZACI�N</p><h1>Logros</h1><p className="muted">Eleg� qu� reconocimientos y marcos estar�n disponibles en tu comercio.</p><AchievementSettingsPanel key={`${business.id}:${auth.session?.user.id}`}/></section>
}
