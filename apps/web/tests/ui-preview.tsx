// Development-only visual fixture. Not a Vite build entry and no backend calls.
import { createRoot } from 'react-dom/client'
import {useState} from 'react'
import { MemoryRouter } from 'react-router-dom'
import { ManagementNavigation } from '../src/features/admin/ManagementNavigation'
import { MenuItemCard } from '../src/features/menu/components/MenuItemCard'
import type { MenuItem } from '../src/features/menu/types'
import { cardPaletteStyle } from '../src/features/business/cardPalettes'
import { PointsBadge } from '../src/components/PointsBadge'
import { ProfileFrameCard } from '../src/features/achievements/ProfileFrameCard'
import { achievements, defaultSettings, activeIds, enableSeasonalAchievements, type AchievementSettings } from '../src/features/achievements/achievementModel'
import {SeasonalAchievementSettings} from '../src/features/achievements/SeasonalAchievementSettings'
import { Icon } from '../src/components/Icon'
import '../src/features/achievements/achievements.css'
import '../src/features/auth/avatar.css'
import { LoyaltyDashboard } from '../src/pages/BusinessMetricsPage'
import { metricsFixture } from './metrics-fixture.mjs'
import '../src/styles/global.css'
import '../src/features/business/business.css'
import '../src/features/menu/menu.css'
import '../src/features/business/cardPalette.css'
import '../src/features/admin/admin.css'
import '../src/features/loyalty/loyalty.css'

const product: MenuItem = {id:'fixture', businessId:'visual-qa', categoryId:'cat', name:'Limonada de la casa', description:'Menta, limón y hielo.', price:6500, imagePresentation:'cutout', isAvailable:true, isFeatured:true, displayOrder:0}

function SeasonalPreview(){
  const [saved,setSaved]=useState<AchievementSettings>({...defaultSettings,enabled:true,active_ids:['first','regular','quiet']})
  const [settings,setSettings]=useState(saved)
  return <section className="admin-workspace admin-form"><h1>Logros · QA</h1><SeasonalAchievementSettings settings={settings} saved={saved} disabled={false} onToggle={(id,selected)=>setSettings(s=>({...s,active_ids:selected?[...new Set([...activeIds(s),id])]:activeIds(s).filter(v=>v!==id)}))} onActivateAll={()=>{const next=enableSeasonalAchievements(settings);setSettings(next);setSaved(next)}}/></section>
}

function Preview() {
  const params = new URLSearchParams(globalThis.location.search)
  const screen = params.get('screen') === 'seasonal' ? 'seasonal' : params.get('screen') === 'frames' ? 'frames' : params.get('screen') === 'menu' ? 'menu' : 'metrics'
  const light = params.get('theme') === 'light'
  return <MemoryRouter initialEntries={[screen === 'menu' ? '/visual-qa' : '/visual-qa/admin/metrics']}>
    <div className="business-theme" data-template={light ? 'light' : 'night'} data-accent="amber" data-font="modern" data-text-tone="auto" style={cardPaletteStyle(light ? 'sand' : 'original')}>
      <div className={screen === 'menu' ? 'menu-app app-shell' : screen === 'frames' ? 'app-shell' : 'admin-shell'}>
        <header className="site-header"><div className="header-inner"><div className="brand-lockup"><span className="brand-initial">C</span><span className="brand-copy"><strong>Comercio visual QA</strong><small>Vista local · datos sintéticos</small></span></div><PointsBadge>+65 PTS</PointsBadge></div></header>
        <main className={`main-container ${screen === 'menu' ? 'menu-main' : ''}`}>
          {screen === 'seasonal' ? <SeasonalPreview/> : screen === 'frames' ? <section style={{display:'grid',gap:'1.5rem',maxWidth:'52rem',margin:'0 auto',padding:'1rem 0 2rem'}}><h1>Marcos de perfil · QA</h1>{achievements.filter(a=>a.frame).map(a=><div key={a.id} style={{display:'grid',gap:'.85rem',minWidth:0}}><p className="eyebrow">{a.frame} · {a.name}</p><ProfileFrameCard frame={a.id} avatar={<span className="user-avatar"><Icon name="user"/></span>} name="Alex Fernández" title={a.title} business="VALHALLA SPACE" badge={a.name}/><button type="button" className="header-profile-card" style={{width:'54%',maxWidth:'16rem',marginLeft:0}}><ProfileFrameCard compact frame={a.id} avatar={<span className="user-avatar"><Icon name="user"/></span>} name="Alex Fernández" title={a.title}/></button></div>)}</section> : screen === 'menu' ? <div className="digital-menu"><section className="drink-section"><div className="drink-section-heading"><h2>Bebidas</h2><span className="section-count">2 productos</span></div><div className="drink-grid"><MenuItemCard item={product} currencyPerPoint={100}/><MenuItemCard item={{...product,id:'fixture-2',name:'Café frío',price:3800,isFeatured:false}} currencyPerPoint={100}/></div></section></div> : <>
             <ManagementNavigation slug="visual-qa" loyaltyEnabled={true} role="admin"/>
             <section className="metrics-workspace"><header className="metrics-hero"><div><span className="eyebrow">VISUAL QA</span><h1>Métricas</h1><p>Actividad registrada y evolución de tu comercio.</p></div><div className="metrics-period"><span>Período de análisis</span><div className="metrics-segments"><button type="button" aria-pressed="true">7 días</button><button type="button">30 días</button><button type="button">90 días</button></div><button type="button" className="button-secondary">Actualizar datos</button></div></header><LoyaltyDashboard data={metricsFixture().loyalty} currency="ARS"/></section>
          </>}
        </main>
      </div>
    </div>
  </MemoryRouter>
}

if (import.meta.env.DEV || import.meta.env.MODE === 'visual-qa') createRoot(globalThis.document.getElementById('root')!).render(<Preview />)
