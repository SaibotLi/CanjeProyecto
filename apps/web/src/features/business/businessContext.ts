import {createContext,useContext} from 'react'
import type {CardPalette} from './cardPalettes'
import type {Business} from './businessData'
import type {BusinessThemeValues} from './themeCatalog'

export type BusinessState = {
  business: Business
  checking: boolean
  refreshError: boolean
  reload: () => void
  confirmCardPalette: (palette: CardPalette) => void
  confirmTheme?: (theme: BusinessThemeValues) => void
}
export const BusinessContext = createContext<BusinessState | null>(null)
export const useBusinessOptional = () => useContext(BusinessContext)
export function useBusiness() {
  const value = useBusinessOptional()
  if (!value) throw new Error('Se requiere contexto de comercio.')
  return value
}
