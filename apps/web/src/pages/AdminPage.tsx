import { marketing } from '../marketing/config'
import { Link } from 'react-router-dom'
import { useAuthority } from '../features/authority/authorityContext'
import { useAdminCatalog } from '../features/admin/useAdminCatalog'
import { AuthStatus } from '../features/auth/components/AuthStatus'
import {useBusiness} from '../features/business/businessContext'
import {businessPath} from '../features/business/businessRoutes'

export function AdminPage() {
  const authority = useAuthority(), catalog = useAdminCatalog()
  const {business}=useBusiness(),path=(section='')=>businessPath(business.slug,section)
  const readyToPublish = catalog.data?.items.some(item => item.isActive
    && catalog.data?.categories.some(category => category.id === item.categoryId && category.isActive))
  const paymentMessage = encodeURIComponent(`Hola, quiero coordinar el pago para publicar mi carta de Cards. Comercio: ${business.name} · URL: /${business.slug}.`)
  return <section className="admin-workspace"><span className="eyebrow">{authority.data?.tenant?.name} · OPERACIÓN</span><h1>Administrar Carta</h1>
    <p className="muted">Categorías, productos y disponibilidad. Los cambios confirmados se reflejan en tu carta.</p>
    {!business.isPublished && <section className="admin-card business-summary">
      <h2>Tu carta está en borrador</h2>
      <p>Completá la identidad y cargá al menos un producto activo en una categoría activa. Cuando esté lista, coordiná el pago por WhatsApp. Cards revisará el pago y publicará tu carta.</p>
      <div className="admin-actions">
        <Link className="button-secondary" to={path('admin/settings')}>Editar nombre, logo y estilos</Link>
        <Link className="button-secondary" to={path('admin/preview')}>Previsualizar carta</Link>
        {readyToPublish ? <a className="button-primary" href={`https://wa.me/${marketing.whatsapp}?text=${paymentMessage}`} target="_blank" rel="noopener noreferrer">Pagar para publicar</a> : <span className="muted">Agregá un producto activo para habilitar el pago.</span>}
      </div>
    </section>}
    {catalog.status === 'loading' && <AuthStatus message="Cargando catálogo…" />}
    {catalog.refreshError && <><AuthStatus error message="No pudimos actualizar el resumen. Se muestra la última carga confirmada." /><button className="button-secondary" onClick={catalog.reload}>Reintentar</button></>}
    {catalog.status === 'error' && <AuthStatus error message="No pudimos cargar el resumen del catálogo." />}
    <div className="admin-grid"><article className="admin-card"><h2>Categorías</h2><p className="muted">{catalog.data ? `${catalog.data.categories.length} ${catalog.data.categories.length===1?'categoría, incluida inactiva':'categorías, incluidas inactivas'}.` : 'Organizá las secciones y su orden.'}</p><Link className="button-secondary" to={path('admin/categories')}>Ver categorías</Link></article><article className="admin-card"><h2>Productos</h2><p className="muted">{catalog.data ? `${catalog.data.items.length} ${catalog.data.items.length===1?'producto, incluido inactivo':'productos, incluidos inactivos'}.` : 'Precios, imágenes y estado de cada producto.'}</p><Link className="button-primary" to={path('admin/products')}>Ver productos</Link></article></div>
    <section className="admin-card metrics-entry"><span className="eyebrow">INTELIGENCIA COMERCIAL</span><h2>Conocé el pulso de tu comercio</h2><p className="muted">{business.loyaltyEnabled ? 'Consumos, recurrencia, puntos, premios y horarios de actividad en un mismo dashboard.' : 'Disponibilidad, categorías y destacados de tu carta en un solo lugar.'}</p><Link className="button-primary" to={path('admin/metrics')}>Ver métricas</Link></section>
    <section className="admin-card"><span className="eyebrow">FIDELIZACIÓN</span><h2>Logros y marcos de perfil</h2><p className="muted">Personalizá los rangos, las campañas estacionales y los reconocimientos de tu comercio.</p><Link className="button-secondary" to={path('admin/achievements')}>Administrar logros</Link></section>
    <section className="admin-card business-summary"><h2>{business.isPublished ? 'Tu carta, lista para compartir' : 'Prepará tu carta'}</h2><ol><li><Link className="text-link" to={path('admin/settings')}>Completá tu identidad y contacto</Link>.</li><li><Link className="text-link" to={path('admin/categories')}>Organizá categorías</Link> y <Link className="text-link" to={path('admin/products')}>cargá tus productos</Link>.</li>{business.isPublished && <li><Link className="text-link" to={path('admin/share')}>Copiá el enlace o descargá tu QR</Link>.</li>}</ol><p className="muted">Servicio: {business.loyaltyEnabled?'Carta + Fidelización':'Carta Digital'}. La plataforma gestiona la contratación.</p></section>
    <section className="admin-card"><h2>Equipo</h2><Link className="button-secondary" to={path('admin/equipo')}>Gestionar equipo</Link></section>
    {business.isPublished && <Link className="text-link" to={path()}>Ver Carta pública</Link>}
  </section>
}
