import { businessPath } from '../business/businessRoutes'
import type { IconName } from '../../components/Icon'

export type ManagementRole = 'admin' | 'staff'
type WorkLink = { label: string; to: string; icon: IconName; section: string }

/** Presentation only: authorization remains in route guards and RPCs. */
export function managementNavigation(slug: string, loyaltyEnabled: boolean, role: ManagementRole) {
  const link = (section: string, label: string, icon: IconName): WorkLink => ({ section, label, icon, to: businessPath(slug, section) })
  const home: WorkLink = { section: '', label: 'Volver al inicio', icon: 'home', to: '/' }
  if (role === 'staff') return {
    primary: [home, link('operar', loyaltyEnabled ? 'Operar' : 'Historial', 'scan'), link('profile', 'Mi cuenta', 'user')],
    catalog: [], more: [],
  }
  return {
    primary: [
      home,
      ...(loyaltyEnabled ? [link('operar', 'Operar', 'scan')] : [link('admin', 'Panel', 'dashboard')]),
      link('admin/products', 'Carta', 'menu'),
      link('admin/metrics', 'Métricas', 'chart'),
    ],
    catalog: [link('admin/products', 'Productos', 'menu'), link('admin/categories', 'Categorías', 'menu')],
    more: [link('admin', 'Inicio del panel', 'dashboard'), link('admin/settings', 'Mi comercio', 'settings'), link('admin/achievements', 'Logros', 'trophy'), link('admin/share', 'Compartir QR', 'scan'), link('profile', 'Mi cuenta y comercios', 'user')],
  }
}
