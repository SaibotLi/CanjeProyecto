import type { MenuCategory, MenuItem } from '../menu/types'

function catalogSearchMatches(name: string, search: string): boolean {
  const normalize = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()
  return normalize(name).includes(normalize(search))
}

export function duplicateDraftProduct(product: MenuItem, id: string, displayOrder: number, language = 'es'): MenuItem {
  return { ...product, id, displayOrder, name: (product.name.trim() || (language === 'en' ? 'Product' : 'Producto')).slice(0, 72) + (language === 'en' ? ' (copy)' : ' (copia)'), isFeatured: false }
}

export function filterDraftCatalog(categories: MenuCategory[], products: MenuItem[], search: string, editingId = '') {
  return categories.flatMap(category => {
    const items = products.filter(item => item.categoryId === category.id)
    const matchesCategory = catalogSearchMatches(category.name, search)
    const visibleItems = matchesCategory ? items : items.filter(item => item.id === editingId || catalogSearchMatches(item.name, search))
    return matchesCategory || visibleItems.length > 0 ? [{ category, items, visibleItems }] : []
  })
}
