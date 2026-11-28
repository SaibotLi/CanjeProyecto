import { useId, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { Icon } from '../../components/Icon'
import { managementNavigation, type ManagementRole } from './managementNavigationModel'
import './management-navigation.css'

export function ManagementNavigation({slug, loyaltyEnabled, role}: {slug: string; loyaltyEnabled: boolean; role: ManagementRole}) {
  const {pathname} = useLocation()
  return <ManagementLinks key={pathname} slug={slug} loyaltyEnabled={loyaltyEnabled} role={role} pathname={pathname} />
}

function ManagementLinks({slug, loyaltyEnabled, role, pathname}: {slug: string; loyaltyEnabled: boolean; role: ManagementRole; pathname: string}) {
  const [expanded, setExpanded] = useState(false)
  const moreButton = useRef<HTMLButtonElement>(null)
  const panelId = useId()
  const {primary, catalog, more} = managementNavigation(slug, loyaltyEnabled, role)
  const catalogActive = catalog.some(link => link.to === pathname)
  const moreActive = more.some(link => link.to === pathname) && !primary.some(link => link.to === pathname)
  return <nav className="management-nav" aria-label={role === 'admin' ? 'Administración del comercio' : 'Herramientas de barra'}>
    <div className="management-nav-primary" style={{gridTemplateColumns: `repeat(${primary.length + (more.length ? 1 : 0)}, minmax(0,1fr))`}}>
      {primary.map(link => <Link key={link.to} to={link.to}
        className={`management-nav-item${pathname === link.to || (link.section === 'admin/products' && catalogActive) ? ' is-active' : ''}`}
        aria-current={pathname === link.to || (link.section === 'admin/products' && catalogActive) ? 'page' : undefined}>
        <Icon name={link.icon}/><span>{link.label}</span>
      </Link>)}
      {more.length > 0 && <button ref={moreButton} type="button" className={`management-nav-item${moreActive || expanded ? ' is-active' : ''}`} aria-expanded={expanded} aria-controls={panelId} onClick={() => setExpanded(value => !value)}>
        <Icon name="more"/><span>Más</span>
      </button>}
    </div>
    {catalogActive && <div className="management-nav-catalog" aria-label="Editar carta">{catalog.map(link => <NavLink key={link.to} to={link.to} end>{link.label}</NavLink>)}</div>}
    {more.length > 0 && <div className="management-nav-more" id={panelId} hidden={!expanded} onKeyDown={event => {if (event.key === 'Escape') {setExpanded(false); moreButton.current?.focus()}}}>
      {more.map(link => <NavLink key={link.to} to={link.to} end><Icon name={link.icon}/><span>{link.label}</span><Icon name="arrow"/></NavLink>)}
    </div>}
  </nav>
}
