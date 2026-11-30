import { Link } from 'react-router-dom'
import { Icon } from '../../../components/Icon'

export function PointsOnboarding({ businessName='el comercio',rewardsPath='/rewards' }: { businessName?:string;rewardsPath?:string }) {
  return <aside className="menu-points-onboarding" aria-labelledby="menu-points-title"><p className="eyebrow"><span aria-hidden="true">⚡</span> {businessName} · PUNTOS</p><h2 id="menu-points-title">Cada consumo suma.</h2><p>Mostrá tu código al personal al pagar. Los puntos se calculan sobre cada consumo confirmado.</p><div className="menu-points-bottom"><Link to={rewardsPath} className="menu-points-link">Ver recompensas <Icon name="arrow" /></Link></div></aside>
}
