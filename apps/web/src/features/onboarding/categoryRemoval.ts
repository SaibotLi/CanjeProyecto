import type { MenuCategory, MenuItem } from '../menu/types'

export function removeDraftCategory(
  categories: MenuCategory[], products: MenuItem[], source: string, destination: string | null,
) {
  const remaining = categories.filter(category => category.id !== source)
  if (!remaining.length || remaining.length === categories.length) return null
  if (destination !== null && !remaining.some(category => category.id === destination)) return null
  return {
    categories: remaining.map((category, displayOrder) => ({ ...category, displayOrder })),
    products: destination === null
      ? products.filter(product => product.categoryId !== source)
      : products.map(product => product.categoryId === source ? { ...product, categoryId: destination } : product),
  }
}
