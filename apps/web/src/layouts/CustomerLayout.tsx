import {useEffect} from 'react'
import {Link,Outlet,useLocation,matchPath} from 'react-router-dom'
import {Navigation} from '../components/Navigation'
import {useAuthority} from '../features/authority/authorityContext'
import {useBusinessOptional} from '../features/business/businessContext'
import {BusinessBrand} from '../features/business/BusinessBrand'
import {businessPath} from '../features/business/businessRoutes'
import {platformBrand} from '../config/platform'
import {ProfilePopover} from '../features/achievements/ProfileRewards'
import {ManagementNavigation} from '../features/admin/ManagementNavigation'
import {BrandMark} from '../components/BrandMark'

export function CustomerLayout(){
  const authority=useAuthority(),context=useBusinessOptional(),business=context?.business
  const pathname=useLocation().pathname
  const isMenu=!!business&&!!matchPath({path:businessPath(business.slug),end:true},pathname)
  const currentOperator=authority.status==='ready'&&!authority.checking&&authority.data?.operatorTenant?.id===business?.id?authority.data?.operatorTenant:null
  const isWork=!!business&&!!currentOperator&&pathname===businessPath(business.slug,'operar')
  const isAdmin=authority.status==='ready'&&!authority.checking&&authority.data?.tenant?.id===business?.id&&!!business
  const p=business?.presentation
  useEffect(()=>{document.title=business?`${business.name} · Carta`:platformBrand.name},[business?.name,business])
  return <div className={isMenu?'app-shell menu-app':isWork?'app-shell work-shell':'app-shell'}>
    <a className="skip-link" href="#main-content">Saltar al contenido</a>
    <header className="site-header"><div className="header-inner"><BusinessBrand/>{business&&<span className="location-label">{[p?.city,p?.region].filter(Boolean).join(' · ')}</span>}<ProfilePopover editable={isMenu}/></div></header>
    {!isWork&&<Navigation/>}
    <main id="main-content" className={isMenu?'main-container menu-main':'main-container'}>{isWork&&<ManagementNavigation slug={business.slug} loyaltyEnabled={business.loyaltyEnabled} role={currentOperator.role}/>}<Outlet/></main>
    <footer className="site-footer business-footer">
      {business?<><strong>{business.name}</strong>{p?.address&&<span>{p.address}</span>}{p?.contact_phone&&<a href={`tel:${p.contact_phone.replace(/[^+0-9]/g,'')}`}>{p.contact_phone}</a>}{p?.instagram_handle&&<a href={`https://www.instagram.com/${p.instagram_handle}/`} target="_blank" rel="noopener noreferrer">Instagram</a>}{p?.website_url&&<a href={p.website_url} target="_blank" rel="noopener noreferrer">Sitio web</a>}{isAdmin&&<Link to={businessPath(business.slug,'admin')}>Administración de Carta</Link>}<Link to="/" className="platform-attribution"><BrandMark size={18}/>Conocé {platformBrand.name}</Link></>:<><Link to="/" className="platform-attribution"><BrandMark size={18}/>{platformBrand.name} · Cartas digitales</Link><Link to="/profile">Mi cuenta</Link></>}
    </footer>
  </div>
}
