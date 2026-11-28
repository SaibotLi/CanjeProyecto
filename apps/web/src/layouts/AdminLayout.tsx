import {Link,Outlet} from 'react-router-dom'
import {useEffect} from 'react'
import {useAuthority} from '../features/authority/authorityContext'
import {useBusiness} from '../features/business/businessContext'
import {BusinessBrand} from '../features/business/BusinessBrand'
import {ProfilePopover} from '../features/achievements/ProfileRewards'
import '../features/admin/admin.css'
import {businessPath} from '../features/business/businessRoutes'
import {ManagementNavigation} from '../features/admin/ManagementNavigation'
export function AdminLayout(){
  const authority=useAuthority(),{business}=useBusiness(),path=(section='')=>businessPath(business.slug,section)
  useEffect(()=>{document.title=`${business.name} · Administración`},[business.name])
  return <div className="admin-shell"><a className="skip-link" href="#main-content">Saltar al contenido</a>
    <header className="site-header"><div className="header-inner"><BusinessBrand/><div className="admin-header-actions"><Link className="button-secondary" to={path()}>Ver carta</Link><ProfilePopover/></div></div></header>
    <main id="main-content" className="main-container"><ManagementNavigation slug={business.slug} loyaltyEnabled={business.loyaltyEnabled} role="admin"/>
      {!business.isActive&&<p className="admin-readonly" role="status">Negocio inactivo · Sólo lectura. Contactá a la plataforma para reactivarlo.</p>}
      {authority.checking&&<p role="status" className="muted">Actualizando permisos…</p>}
      <Outlet/>
    </main><footer className="site-footer">{business.loyaltyEnabled&&<Link to={path('operar')}>Acreditar consumos e historial</Link>}<span>{business.loyaltyEnabled?'Carta + Fidelización':'Carta Digital'}</span></footer>
  </div>
}
