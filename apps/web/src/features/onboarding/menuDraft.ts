import type { BusinessThemeValues } from '../business/themeCatalog'

const storageKey = 'cards.menu-draft.v1'
export const maxDraftBytes = 100_000

export type MenuDraft = {
  version: 1
  currency?: 'ARS' | 'USD'
  name: string
  tagline: string
  theme: BusinessThemeValues
  categories: string[]
  products: { category: number; name: string; description: string; price: number; featured: boolean; previewImage?: string }[]
}

export function parseMenuDraft(raw: string): MenuDraft {
  if (new TextEncoder().encode(raw).length > maxDraftBytes) throw new Error('La copia de la carta es demasiado grande.')
  const draft = JSON.parse(raw) as MenuDraft
  if (draft?.version !== 1 || (draft.currency !== undefined && draft.currency !== 'ARS' && draft.currency !== 'USD') || typeof draft.name !== 'string' || typeof draft.tagline !== 'string'
    || !draft.theme || Array.isArray(draft.theme) || typeof draft.theme !== 'object'
    || !Array.isArray(draft.categories) || draft.categories.length < 1 || draft.categories.length > 30
    || draft.categories.some(category => typeof category !== 'string')
    || !Array.isArray(draft.products) || draft.products.length > 200
    || draft.products.some(product => !product || typeof product.name !== 'string'
      || (product.previewImage !== undefined && typeof product.previewImage !== 'string')
      || typeof product.description !== 'string' || !Number.isInteger(product.category)
      || product.category < 1 || product.category > draft.categories.length
      || !Number.isFinite(product.price) || product.price < 0 || product.price > 99999999)) {
    throw new Error('Elegí una copia válida de Cards.')
  }
  return draft
}

export function serializeMenuDraft(draft: MenuDraft): string {
  return JSON.stringify(draft)
}

export function menuDraftImportIssue(draft: MenuDraft): string | undefined {
  if (draft.products.length === 0) return 'Agregá al menos un producto a tu carta.'
  if (draft.categories.some(name => !name.trim() || Array.from(name.trim()).length > 80)) {
    return 'Revisá que cada categoría tenga un nombre de hasta 80 caracteres.'
  }
  if (draft.products.some(product => !product.name.trim() || Array.from(product.name.trim()).length > 120)) {
    return 'Revisá que cada producto tenga un nombre de hasta 120 caracteres.'
  }
  if (draft.products.some(product => Array.from(product.description).length > 180)) {
    return 'Acortá las descripciones de los productos a 180 caracteres.'
  }
  if (new TextEncoder().encode(serializeMenuDraft(draft)).length > maxDraftBytes) {
    return 'La copia supera los 100 KB. Acortá el contenido de tu carta e intentá de nuevo.'
  }
}

export function shouldConfirmDraftReplacement(hasSavedDraft: boolean, initial: MenuDraft, current: MenuDraft, hasLogo: boolean): boolean {
  return hasSavedDraft || hasLogo || serializeMenuDraft(initial) !== serializeMenuDraft(current)
}

export function readMenuDraft(currency = 'ARS'): MenuDraft | null {
  try {
    const raw = localStorage.getItem(currency === 'USD' ? storageKey + '.usd' : storageKey)
    return raw ? parseMenuDraft(raw) : null
  } catch {
    return null
  }
}

export function saveMenuDraft(draft: MenuDraft): boolean {
  try {
    const raw = serializeMenuDraft(draft)
    if (new TextEncoder().encode(raw).length > maxDraftBytes) return false
    localStorage.setItem(draft.currency === 'USD' ? storageKey + '.usd' : storageKey, raw)
    return true
  } catch {
    return false
  }
}

export function downloadMenuDraft(draft: MenuDraft) {
  const url = URL.createObjectURL(new Blob([serializeMenuDraft(draft)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'mi-carta-cards.json'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
