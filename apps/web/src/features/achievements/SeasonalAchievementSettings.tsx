import {Icon} from '../../components/Icon'
import {ProfileFrameCard} from './ProfileFrameCard'
import {achievements, activeIds, bonusOf, eventIds, isSeasonalAchievementId, type AchievementSettings, type SeasonalAchievementId} from './achievementModel'

export function SeasonalAchievementSettings({settings, saved, onToggle, onActivateAll, disabled}: {
  settings: AchievementSettings
  saved: AchievementSettings | null
  onToggle: (id: SeasonalAchievementId, selected: boolean) => void
  onActivateAll: () => void
  disabled: boolean
}) {
  const selected = activeIds(settings)
  const savedCount = saved ? eventIds.filter(id => activeIds(saved).includes(id)).length : null
  return <section className="seasonal-achievement-settings" aria-labelledby="seasonal-achievements-title">
    <div className="seasonal-achievement-heading">
      <div><span className="eyebrow">COLECCIÓN ESTACIONAL</span><h3 id="seasonal-achievements-title">Celebraciones que dejan huella</h3>
        <p className="muted">Navidad y Año Nuevo se desbloquean con compras confirmadas en sus fechas o validación presencial. Noche Neón requiere validación del equipo.</p></div>
      <span className="outline-tag" role="status">{savedCount === null ? 'Sin confirmar' : `${savedCount} de 3 guardados`}</span>
    </div>
    {saved && savedCount !== 3 && <p className="achievement-notice">Los comercios que ya tenían su configuración conservan su selección anterior. Habilitá los eventos nuevos cuando estés listo.</p>}
    {saved && !saved.enabled && <p className="muted">El programa está apagado. Podés preparar los eventos, pero no se desbloquean para clientes hasta activar los logros del comercio.</p>}
    <div className="seasonal-achievement-grid">
      {achievements.filter(a => isSeasonalAchievementId(a.id)).map(a => {
        if (!isSeasonalAchievementId(a.id)) return null
        const id = a.id
        const isSelected = selected.includes(id)
        const isSaved = saved !== null && activeIds(saved).includes(id)
        return <article className="seasonal-achievement-card" key={id}>
          <div className="seasonal-achievement-preview" aria-label={`Vista previa del marco ${a.frame}`}>
            <ProfileFrameCard compact frame={id} avatar={<span className="user-avatar"><Icon name="user"/></span>} name="Tu cliente" title={a.title}/>
          </div>
          <div className="seasonal-achievement-info"><strong>{a.name}</strong><small>{a.frame} · +{bonusOf(id, settings)} PTS</small></div>
          <p>{a.description}</p>
          <label className="achievement-toggle"><input type="checkbox" checked={isSelected} disabled={disabled} onChange={e => onToggle(id,e.target.checked)}/>
            <span><strong>{isSelected ? 'Seleccionado' : 'Desactivado'}</strong><small>{saved === null ? 'Cargando configuración' : isSaved !== isSelected ? 'Cambio pendiente de guardar' : isSaved ? 'Guardado en el comercio' : 'No habilitado en el comercio'}</small></span>
          </label>
        </article>
      })}
    </div>
    <div className="seasonal-achievement-actions">
      <button type="button" className="button-primary" disabled={disabled || (savedCount === 3 && eventIds.every(id => selected.includes(id)))} onClick={onActivateAll}>Activar los 3 eventos y guardar</button>
      <small className="muted">Guarda también los cambios pendientes de este formulario. La validación manual requiere una compra confirmada y verificación del equipo. Las fechas se calculan en la zona horaria del comercio. La activación no entrega puntos.</small>
    </div>
  </section>
}
