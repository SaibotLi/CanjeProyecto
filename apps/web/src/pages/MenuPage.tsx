
import { Fragment, lazy, Suspense, useState } from 'react'
import { usePublicMenu } from '../features/menu/usePublicMenu'
import type { MenuCategory } from '../features/menu/types'
import { MenuSection } from '../features/menu/components/MenuSection'
import { CategoryNavigation } from '../features/menu/components/CategoryNavigation'
import { PointsOnboarding } from '../features/menu/components/PointsOnboarding'
import { MenuLoadState } from '../features/menu/components/MenuLoadState'
import { useActiveCategory } from '../features/menu/useActiveCategory'
import '../features/menu/menu.css'
import '../features/business/cardPalette.css'
import {useBusiness} from '../features/business/businessContext'
import {businessPath} from '../features/business/businessRoutes'

import {useAuth} from '../features/auth/authContext'
import {useAuthority} from '../features/authority/authorityContext'
import {canEditCardPalette} from '../features/business/cardPaletteData'

import {isGoogleMapsUrl} from '../features/business/googleMapsUrl'

const PurchaseBuilder = lazy(async()=>({default:(await import('../features/loyalty/PurchaseRequests')).PurchaseBuilder}))
const StaffShortcut = lazy(async()=>({default:(await import('../features/loyalty/PurchaseRequests')).StaffShortcut}))
const noCategories: MenuCategory[] = []
const CardPaletteEditor = lazy(async () => ({default: (await import('../features/business/CardPaletteEditor')).CardPaletteEditor}))

export function MenuPage() {
  const {business,confirmCardPalette,confirmTheme}=useBusiness()
  const auth=useAuth(),authority=useAuthority()
  const [editorOwner,setEditorOwner]=useState<string|null>(null)
  const [paletteSaved,setPaletteSaved]=useState(false)
  const canEdit=!auth.signingOut&&!auth.logoutError&&business.isActive&&canEditCardPalette(authority,business.id,auth.session?.user.id)
  const { state, retry } = usePublicMenu(business.slug)
  const menu = state.status === 'success' || state.status === 'empty' ? state.data : undefined
  const pointsEnabled=business.loyaltyEnabled&&menu?.pointsEnabled===true
  const categories = menu?.categories ?? noCategories
  const orderedItems = categories.flatMap(category => menu?.items.filter(item => item.categoryId === category.id) ?? [])
  const paletteItem = orderedItems.find(item => item.isFeatured) ?? orderedItems[0]
  const { activeSlug, navRef, selectCategory } = useActiveCategory(categories)
  return <div className="digital-menu">
    {editorOwner&&editorOwner===auth.session?.user.id&&<Suspense fallback={<p role="status">Cargando editor de apariencia…</p>}><CardPaletteEditor key={`${business.id}:${editorOwner}`} business={business} item={paletteItem} currencyPerPoint={menu?.previewCurrencyPerPoint??100} pointsEnabled={pointsEnabled} onClose={()=>setEditorOwner(null)} onSaved={palette=>{confirmCardPalette(palette);setPaletteSaved(true)}} onSavedTheme={theme=>{confirmTheme?.(theme);setPaletteSaved(true)}}/></Suspense>}
    {paletteSaved&&<p role="status">Apariencia guardada en tu carta.</p>}
    <h1 className="menu-accessible-title">Carta de {business.name}</h1>
    {business.presentation.description&&<p className="business-description">{business.presentation.description}</p>}
    {pointsEnabled&&menu&&<Suspense fallback={null}><StaffShortcut/><PurchaseBuilder key={business.id} items={menu.items} divisor={menu.previewCurrencyPerPoint}/></Suspense>}
    <MenuLoadState status={state.status} onRetry={retry} />
    {state.status === 'success' && <CategoryNavigation categories={categories} activeSlug={activeSlug} onSelect={selectCategory} navRef={navRef} />}
    {categories.map((category, index) => <Fragment key={category.id}>
      {menu && <MenuSection category={category} items={menu.items.filter(item => item.categoryId === category.id)} currencyPerPoint={menu.previewCurrencyPerPoint} pointsEnabled={pointsEnabled} paletteItemId={paletteItem?.id} onEditPalette={canEdit?()=>{setPaletteSaved(false);setEditorOwner(auth.session!.user.id)}:undefined} />}
      {index === 0 && menu&&pointsEnabled && <PointsOnboarding businessName={business.name} rewardsPath={businessPath(business.slug,'rewards')} />}
    </Fragment>)}
    {state.status === 'success' && <p className="menu-endnote">Precios en {business.currency}{pointsEnabled&&<> · Puntos estimados por producto, no un saldo.<br />La suma de estimaciones puede diferir de los puntos de un consumo total.</>}</p>}
    {business.presentation.google_maps_url && isGoogleMapsUrl(business.presentation.google_maps_url) && <footer className="menu-review"><a className="button-secondary" href={business.presentation.google_maps_url} target="_blank" rel="noopener noreferrer">Dejanos tu reseña en Google Maps</a></footer>}
  </div>
}

