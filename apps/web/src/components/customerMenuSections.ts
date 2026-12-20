import type { IconName } from './Icon'

type CustomerSection = { section: string; label: string; icon: IconName }

export const customerMenuSections: readonly CustomerSection[] = [
  { section: '', label: 'Carta', icon: 'menu' },
  { section: 'points', label: 'Puntos', icon: 'points' },
  { section: 'rewards', label: 'Premios', icon: 'gift' },
  { section: 'ranking', label: 'Ranking', icon: 'trophy' },
  { section: 'profile', label: 'Perfil', icon: 'user' },
]
