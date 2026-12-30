import { memo } from 'react'
import type { MenuCategory, MenuItem } from '../types'
import { MenuItemCard } from './MenuItemCard'

export const MenuSection = memo(function MenuSection({ category, items, currencyPerPoint, pointsEnabled, paletteItemId, onEditPalette }: { category: MenuCategory; items: MenuItem[]; currencyPerPoint: number; pointsEnabled?: boolean; paletteItemId?: string; onEditPalette?: () => void }) {
  return <section className="drink-section" id={category.slug} aria-labelledby={`${category.slug}-title`} data-menu-section>
    <div className="drink-section-heading"><h2 id={`${category.slug}-title`}>{category.name}</h2><span className="section-count">{items.length} {items.length===1?'producto':'productos'}</span></div>
    <div className="drink-grid">{items.map(item => <MenuItemCard interactive key={item.id} item={item} currencyPerPoint={currencyPerPoint} pointsEnabled={pointsEnabled} onEditPalette={item.id === paletteItemId ? onEditPalette : undefined} />)}</div>
  </section>
})
