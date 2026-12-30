import type { PublicMenuItemRow, PublicMenuRow } from './publicMenuQuery'
import type { MenuData, MenuItem } from './types'

type ImageUrlResolver = (path: string) => string
const byDisplayOrder = (a: { displayOrder: number; id: string }, b: { displayOrder: number; id: string }) =>
  a.displayOrder - b.displayOrder || a.id.localeCompare(b.id)

export function mapMenuItem(row: PublicMenuItemRow, publicImageUrl: ImageUrlResolver): MenuItem {
  if (!Number.isFinite(row.price_amount) || row.price_amount < 0) throw new Error('Invalid menu price')
  if (!['photo', 'cutout'].includes(row.image_presentation)) throw new Error('Invalid image presentation')
  return {
    id: row.id, businessId: row.business_id, categoryId: row.category_id,
    name: row.name, description: row.description ?? undefined, price: row.price_amount,
    imageUrl: row.image_path === null ? undefined : publicImageUrl(row.image_path),
    imageAlt: row.image_alt ?? undefined,
    imagePresentation: row.image_presentation === 'cutout' ? 'cutout' : undefined,
    isAvailable: row.is_available, isFeatured: row.is_featured, displayOrder: row.display_order,
  }
}

/** The mapper sorts both collections. Preserve category order when choosing the featured item. */
export function groupMenuItems(menu: MenuData) {
  const grouped = new Map<string, MenuItem[]>()
  for (const item of menu.items) {
    const group = grouped.get(item.categoryId)
    if (group) group.push(item)
    else grouped.set(item.categoryId, [item])
  }
  const sections = menu.categories.map(category => ({ category, items: grouped.get(category.id) ?? [] }))
  let paletteItem = sections[0]?.items[0]
  for (const section of sections) {
    const featured = section.items.find(item => item.isFeatured)
    if (featured) {
      paletteItem = featured
      break
    }
  }
  return { sections, paletteItem }
}

/** Explicit mapping, not a DB row cast. Empty categories are intentionally hidden. */
export function mapPublicMenu(row: PublicMenuRow, publicImageUrl: ImageUrlResolver): MenuData {
  const settings = row.loyalty_settings
  const contracted = row.business_entitlements?.loyalty_enabled === true
  if (!row.is_active || !row.business_entitlements || (contracted && (!settings || !Number.isFinite(settings.currency_per_point) || settings.currency_per_point <= 0))) {
    throw new Error('Invalid published menu settings')
  }
  const categories: MenuData['categories'] = []
  const items: MenuItem[] = []
  for (const category of row.menu_categories) {
    if (!category.is_active) continue
    const published = category.menu_items.filter(item => item.is_active)
    if (!published.length) continue
    if (published.some(item => item.business_id !== row.id || item.category_id !== category.id)) {
      throw new Error('Invalid menu tenant relation')
    }
    categories.push({ id: category.id, name: category.name, slug: category.slug, displayOrder: category.display_order })
    items.push(...published.map(item => mapMenuItem(item, publicImageUrl)))
  }
  return {
    categories: categories.sort(byDisplayOrder), items: items.sort(byDisplayOrder),
    previewCurrencyPerPoint: settings?.currency_per_point ?? 100, pointsEnabled: contracted && settings?.points_enabled === true,
  }
}
