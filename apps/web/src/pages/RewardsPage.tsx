import { Link } from 'react-router-dom'
import { PageHeading } from '../components/PageHeading'
import { Icon } from '../components/Icon'
import { useBusiness } from '../features/business/businessContext'
import { businessPath } from '../features/business/businessRoutes'
import '../features/loyalty/rewards.css'

const examples = [
  { id: 'small', points: 100, amount: '$1.000', minimum: '$10.000', caption: 'Un detalle para tu próxima visita.' },
  { id: 'medium', points: 200, amount: '$2.000', minimum: '$20.000', caption: 'Volver tiene sus pequeños premios.' },
  { id: 'large', points: 300, amount: '$3.000', minimum: '$30.000', caption: 'Más encuentros, más motivos para volver.' },
] as const

export function RewardsPage() {
  const { business } = useBusiness()
  const pointsPath = businessPath(business.slug, 'points')
  if (!business.loyaltyEnabled) return <section className="auth-panel"><h1>Recompensas no disponibles</h1><p>Este comercio no tiene habilitada la sección de puntos.</p><Link className="button-secondary" to={businessPath(business.slug)}>Volver a la carta</Link></section>
  return <div className="rewards-workspace">
    <PageHeading eyebrow={business.name} title="Usar mis puntos" description="Un adelanto de los beneficios que podrían acompañar tu próxima visita." />
    <aside className="rewards-preview-notice" aria-labelledby="rewards-preview-title"><span className="rewards-preview-icon"><Icon name="gift" /></span><div><strong id="rewards-preview-title">Vista previa · canjes todavía no habilitados</strong><p>Los puntos, descuentos y condiciones de abajo son ejemplos. No son ofertas vigentes y no se descontará nada de tu saldo.</p></div></aside>
    <section className="rewards-preview-grid" aria-label="Ejemplos de recompensas">
      {examples.map((reward, index) => <article className="rewards-preview-card" key={reward.id}>
        <div className="rewards-preview-top"><span className="rewards-preview-icon"><Icon name="gift" /></span><span className="rewards-points">{reward.points} puntos · ejemplo</span></div>
        <span className="eyebrow">PARA TU PRÓXIMA COMPRA</span>
        <h2>{reward.amount}<span>menos</span></h2>
        <p className="rewards-caption">{reward.caption}</p>
        <div className="rewards-example-terms"><strong>Condiciones ilustrativas</strong><p>Compra mínima de {reward.minimum}.</p><p>Un beneficio por compra. No acumulable con promociones.</p></div>
        <button className="button-secondary" type="button" disabled aria-describedby={`reward-unavailable-${index}`}>Reclamar recompensa</button>
        <small id={`reward-unavailable-${index}`} className="muted">Próximamente · todavía no se puede reclamar</small>
      </article>)}
    </section>
    <section className="rewards-how"><h2>Así se verá el recorrido</h2><ol><li><strong>Acumulá puntos</strong><span>Consultá tus consumos confirmados desde Mis puntos.</span></li><li><strong>Elegí tu beneficio</strong><span>En el futuro podrás ver los premios disponibles y sus condiciones.</span></li><li><strong>Usalo en tu visita</strong><span>El canje y la validación por el personal se habilitarán más adelante.</span></li></ol></section>
    <Link className="button-secondary" to={pointsPath}>Volver a mis puntos</Link>
  </div>
}
