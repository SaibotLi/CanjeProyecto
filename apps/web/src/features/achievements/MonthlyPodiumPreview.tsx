import {useState, type ReactNode} from 'react'
import {achievements} from './achievementModel'
import {ProfileFrameCard} from './ProfileFrameCard'

const podium = achievements.filter(a => a.metric === 'ranking')

export function MonthlyPodiumPreview({adminPreview, avatar, name, business, balance}: {
  adminPreview: boolean
  avatar: ReactNode
  name: string
  business?: string
  balance?: string | null
}) {
  const [selected, setSelected] = useState(0)
  if (!adminPreview) return null
  const achievement = podium[selected]
  return <section className="monthly-podium-preview" aria-label="Vista previa administrativa del podio">
    <h3>Marcos exclusivos del ranking mensual</h3>
    <p className="muted">Probá los tres diseños con tu tarjeta. Esta vista previa no modifica tu marco equipado ni otorga logros o puntos.</p>
    <div className="monthly-podium-preview-options" role="group" aria-label="Puesto a previsualizar">
      {podium.map((a, index) => <button key={a.id} type="button" className="button-secondary" aria-pressed={selected === index} onClick={() => setSelected(index)}>#{index + 1} {['Oro', 'Plata', 'Bronce'][index]}</button>)}
    </div>
    <ProfileFrameCard frame={achievement.id} avatar={avatar} name={name} title={achievement.title} business={business} balance={balance}/>
  </section>
}
