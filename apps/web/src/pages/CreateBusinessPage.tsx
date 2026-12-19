import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { cardPaletteStyle } from '../features/business/cardPalettes'
import { ThemeAppearanceEditor } from '../features/business/CardPaletteEditor'
import type { BusinessThemeValues } from '../features/business/themeCatalog'
import { MenuItemCard } from '../features/menu/components/MenuItemCard'
import { MenuSection } from '../features/menu/components/MenuSection'
import type { MenuCategory, MenuItem } from '../features/menu/types'
import { downloadMenuDraft, readMenuDraft, saveMenuDraft, type MenuDraft } from '../features/onboarding/menuDraft'
import { marketing, money } from '../marketing/config'
import '../features/business/business.css'
import '../features/business/cardPalette.css'
import '../features/menu/menu.css'
import './business-demo.css'

const sampleCategories = ['Comidas', 'Bebidas', 'Postres'].map((name, displayOrder): MenuCategory => ({
  id: String(displayOrder), slug: 'demo-categoria-' + displayOrder, name, displayOrder,
}))

const sampleProducts = [
  { categoryId: '0', name: 'Burger ahumada', description: 'Doble carne, panceta, cheddar y papas fritas.', price: 11500, image: 'comidas-hamburguesas-panceta-queso', isFeatured: true },
  { categoryId: '0', name: 'Pizza de muzzarella', description: 'Salsa de tomate, muzzarella y aceitunas.', price: 9800, image: 'comidas-pizzas-muzzarella' },
  { categoryId: '0', name: 'Empanadas de pollo', description: 'Empanadas al horno con pollo y verduras.', price: 4800, image: 'comidas-empanadas-pollo' },
  { categoryId: '1', name: 'Limonada de la casa', description: 'Limón fresco y hojas de menta.', price: 3500, image: 'bebidas-limonada' },
  { categoryId: '1', name: 'Café helado', description: 'Espresso con leche y hielo.', price: 3900, image: 'bebidas-cafe-helado' },
  { categoryId: '2', name: 'Brownie de chocolate', description: 'Chocolate intenso y centro húmedo.', price: 5200, image: 'postres-brownie' },
  { categoryId: '2', name: 'Ensalada de frutas', description: 'Fruta fresca de estación.', price: 4200, image: 'postres-ensalada-frutas' },
].map(({ image, isFeatured, ...product }, displayOrder): MenuItem => ({
  ...product, id: 'demo-producto-' + displayOrder, businessId: 'demo', displayOrder, isAvailable: true,
  isFeatured: !!isFeatured, imagePresentation: 'cutout', imageUrl: '/menu-library/' + image + '.webp',
}))

function restoreProductPhoto(product: MenuDraft['products'][number]) {
  if (product.previewImage === '') return undefined
  const sample = sampleProducts.find(item => product.previewImage === undefined
    ? item.name === product.name || item.description === product.description
    : item.imageUrl === product.previewImage)
  return sample?.imageUrl
}

export function CreateBusinessPage() {
  const { plan } = useParams()
  const [loyalty, setLoyalty] = useState(plan === 'loyalty')
  const [saved] = useState(readMenuDraft)
  const [ownerEmail, setOwnerEmail] = useState('')
  const [savedLocally, setSavedLocally] = useState(true)
  const [name, setName] = useState(saved?.name ?? 'Casa Oliva')
  const [tagline, setTagline] = useState(saved?.tagline ?? 'Cocina de barrio')
  const [theme, setTheme] = useState<BusinessThemeValues>(saved?.theme ?? {
    template: 'sand', accent: 'terracotta', font_preset: 'editorial', card_palette: 'original', text_tone: 'auto',
  })
  const [categories, setCategories] = useState(saved?.categories.map((name, index) => ({ id: String(index), slug: 'demo-categoria-' + index, name, displayOrder: index })) ?? sampleCategories)
  const [products, setProducts] = useState(saved?.products.map((item, index): MenuItem => ({ ...item, id: 'demo-producto-' + index,
    businessId: 'demo', categoryId: String(item.category - 1), displayOrder: index, isAvailable: true, isFeatured: item.featured,
    imageUrl: restoreProductPhoto(item), imagePresentation: 'cutout',
  })) ?? sampleProducts)
  const [editorSection, setEditorSection] = useState<'identity' | 'catalog'>('identity')
  const [activeCategory, setActiveCategory] = useState('')
  const [editingId, setEditingId] = useState(sampleProducts[0].id)
  const [logo, setLogo] = useState<File | null>(null)
  const [logoUrl, setLogoUrl] = useState('')
  const [logoError, setLogoError] = useState('')
  const appearanceDialog = useRef<HTMLDialogElement>(null)
  const featured = products.find(product => product.isFeatured)
  const editing = products.find(product => product.id === editingId) ?? products[0]

  useEffect(() => {
    if (!logo) {
      setLogoUrl('')
      return
    }
    const url = URL.createObjectURL(logo)
    setLogoUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [logo])

  function updateProduct(changes: Partial<MenuItem>) {
    setProducts(current => current.map(product => product.id === editing.id ? { ...product, ...changes } : product))
  }

  function addCategory() {
    const id = crypto.randomUUID()
    setCategories(current => [...current, { id, slug: 'demo-categoria-' + id,
      name: 'Nueva categoría', displayOrder: current.length }])
  }

  function removeCategory(category: MenuCategory) {
    const remaining = categories.filter(item => item.id !== category.id)
    const destination = remaining[0]
    if (!destination) return

    const hasProducts = products.some(product => product.categoryId === category.id)
    const name = category.name.trim() || 'esta categoría'
    const message = hasProducts
      ? `¿Quitar «${name}»? Sus productos se moverán a «${destination.name.trim() || 'Categoría 1'}».`
      : `¿Quitar «${name}»?`
    if (!window.confirm(message)) return

    setCategories(remaining.map((item, displayOrder) => ({ ...item, displayOrder })))
    if (hasProducts) {
      setProducts(current => current.map(product =>
        product.categoryId === category.id ? { ...product, categoryId: destination.id } : product))
    }
    if (activeCategory === category.id) setActiveCategory(hasProducts ? destination.id : '')
  }

  function addProduct() {
    const id = crypto.randomUUID()
    setProducts(current => [...current, { id, businessId: 'demo', categoryId: activeCategory || categories[0].id,
      name: 'Nuevo producto', description: '', price: 0, displayOrder: current.length, isAvailable: true, isFeatured: false }])
    setEditingId(id)
    setEditorSection('catalog')
  }

  const draft = useMemo<MenuDraft>(() => ({
    version: 1, name, tagline, theme,
    categories: categories.map(category => category.name.trim()),
    products: products.map(product => ({
      category: categories.findIndex(category => category.id === product.categoryId) + 1,
      name: product.name.trim(), description: product.description ?? '', price: product.price, featured: product.isFeatured, previewImage: product.imageUrl ?? '',
    })),
  }), [name, tagline, theme, categories, products])
  useEffect(() => { setSavedLocally(saveMenuDraft(draft)) }, [draft])

  const displayName = name.trim() || 'Tu comercio'
  const planName = loyalty ? 'Carta + Fidelización' : 'Carta Digital'
  const monthlyPrice = money(marketing.prices[loyalty ? 'loyalty' : 'menu'])
  const paymentMessage = encodeURIComponent('Hola, quiero activar mi carta en Cards. Comercio: ' + displayName + ' · Plan: ' + planName + ' · Correo: ' + ownerEmail.trim())

  return <section className="business-demo">
    <header className="demo-intro">
      <Link to="/">← Volver al inicio</Link>
      <h1>Diseñá tu carta digital</h1>
      <p>Personalizá una carta de ejemplo y explorala como la verían tus clientes.</p>
      <div className="demo-intro-actions"><a className="demo-action" href="#demo-editor">Personalizar carta</a>
        <a className="demo-action demo-action-secondary" href="#demo-vista">Ver vista previa</a></div>
      <small role="status">{savedLocally ? 'El catálogo y la apariencia quedan guardados en este navegador.' : 'No pudimos guardar en este navegador. Descargá una copia para conservar los cambios.'}</small>
    </header>
    <div className="demo-workspace">
      <aside id="demo-editor" className="demo-editor" aria-label="Personalizar carta">
        <div className="demo-editor-nav" role="group" aria-label="Secciones del editor">
          <button type="button" aria-pressed={editorSection === 'identity'} onClick={() => setEditorSection('identity')}>Identidad</button>
          <button type="button" aria-pressed={editorSection === 'catalog'} onClick={() => setEditorSection('catalog')}>Catálogo</button>
        </div>
        {editorSection === 'identity' && <section className="demo-editor-panel">
          <h2>Identidad del comercio</h2>
          <div className="demo-fields">
            <label>Nombre<input maxLength={80} value={name} onChange={event => setName(event.target.value)} /></label>
            <label>Descripción breve<input maxLength={120} value={tagline} onChange={event => setTagline(event.target.value)} /></label>
            <label className="demo-upload">Elegir logo<input type="file" accept="image/png,image/jpeg,image/webp" onChange={event => {
              const file = event.currentTarget.files?.[0]
              event.currentTarget.value = ''
              if (!file) return
              if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
                setLogoError('Elegí un PNG, JPG o WebP de hasta 5 MB.')
                return
              }
              setLogoError('')
              setLogo(file)
            }} /></label>
            {logoError && <p role="alert">{logoError}</p>}
            {logo && <div className="demo-file"><span>{logo.name}</span><button type="button" onClick={() => { setLogo(null); setLogoError('') }}>Quitar</button></div>}
            <button type="button" className="demo-action demo-action-secondary" onClick={() => appearanceDialog.current?.showModal()}>Editar apariencia</button>
          </div>
        </section>}
        {editorSection === 'catalog' && <section className="demo-editor-panel">
          <h2>Categorías y productos</h2>
          <div className="demo-fields">
            {categories.map((category, index) => <div key={category.id}>
              <label>Categoría {index + 1}<input maxLength={50} value={category.name}
              onChange={event => {
                const value = event.target.value
                setCategories(current => current.map(entry => entry.id === category.id ? { ...entry, name: value } : entry))
              }} /></label>
              <button type="button" className="demo-remove" disabled={categories.length <= 1}
                aria-label={`Quitar categoría ${category.name.trim() || index + 1}`}
                onClick={() => removeCategory(category)}>Quitar categoría</button>
            </div>)}
            {categories.length === 1 && <small>La carta necesita al menos una categoría.</small>}
            <button type="button" className="demo-action demo-action-secondary" disabled={categories.length >= 30} onClick={addCategory}>+ Agregar categoría</button>
            <div className="demo-product-heading"><h3>Productos</h3>
              <button type="button" className="demo-action demo-action-secondary" disabled={products.length >= 200} onClick={addProduct}>+ Agregar</button></div>
            <label>Producto a editar<select value={editing.id} onChange={event => {
              const product = products.find(item => item.id === event.target.value)
              if (product) {
                setEditingId(product.id)
                setActiveCategory(product.isFeatured ? '' : product.categoryId)
              }
            }}>
              {products.map(product => <option key={product.id} value={product.id}>{product.name || 'Producto sin nombre'}</option>)}
            </select></label>
            <label>Categoría del producto<select value={editing.categoryId} onChange={event => {
              updateProduct({ categoryId: event.target.value })
              setActiveCategory(editing.isFeatured ? '' : event.target.value)
            }}>{categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
            <label>Nombre del producto<input maxLength={80} value={editing.name} onChange={event => updateProduct({ name: event.target.value })} /></label>
            <label>Descripción<textarea rows={2} maxLength={180} value={editing.description} onChange={event => updateProduct({ description: event.target.value })} /></label>
            <label>Precio en ARS<input type="number" inputMode="numeric" min={0} max={99999999} value={editing.price}
              onChange={event => updateProduct({ price: Math.max(0, Math.min(99999999, Number(event.target.value) || 0)) })} /></label>
            <label>Foto para la vista previa<select value={editing.imageUrl ?? ''} onChange={event => {
              updateProduct({ imageUrl: event.target.value || undefined, imagePresentation: 'cutout' })
            }}><option value="">Sin foto</option>
              {sampleProducts.map(product => <option key={product.id} value={product.imageUrl}>{product.name}</option>)}
            </select></label>
            <button type="button" className="demo-remove" disabled={products.length <= 1} onClick={() => {
              setProducts(current => current.filter(product => product.id !== editing.id))
              setEditingId('')
            }}>Quitar este producto</button>
          </div>
        </section>}
        <a className="demo-jump" href="#demo-vista">Ver vista previa ↓</a>
      </aside>
      <section id="demo-vista" className="demo-preview" aria-labelledby="demo-preview-title">
        <div className="demo-preview-bar"><h2 id="demo-preview-title">Así la ven tus clientes</h2><a href="#demo-editor">Volver al editor</a></div>
        <div className="business-theme demo-menu" data-template={theme.template} data-accent={theme.accent}
          data-font={theme.font_preset} data-text-tone={theme.text_tone} data-radius={theme.radius ?? 'soft'}
          data-backdrop={theme.backdrop ?? 'solid'} style={cardPaletteStyle(theme.card_palette)}>
          <header className="demo-brand">
            {logoUrl ? <img src={logoUrl} alt="" /> : <span aria-hidden="true">{Array.from(displayName)[0]?.toUpperCase()}</span>}
            <div><h2>{displayName}</h2>{tagline.trim() && <p>{tagline.trim()}</p>}</div>
          </header>
          <div className="digital-menu">
            <nav className="demo-categories" aria-label="Categorías de la demo">
              <button type="button" aria-pressed={!activeCategory} onClick={() => setActiveCategory('')}>Toda la carta</button>
              {categories.map(category => <button key={category.id} type="button" aria-pressed={activeCategory === category.id}
                onClick={() => setActiveCategory(category.id)}>{category.name.trim() || 'Categoría ' + (category.displayOrder + 1)}</button>)}
            </nav>
            {!activeCategory && featured && <section className="drink-section demo-recommended" aria-label="Recomendado">
              <div className="drink-grid">
                <MenuItemCard interactive item={{ ...featured, name: featured.name.trim() || 'Tu producto' }}
                  currencyPerPoint={100} pointsEnabled={loyalty} />
              </div>
            </section>}
            {categories.filter(category => !activeCategory || category.id === activeCategory).map(category =>
              <MenuSection key={category.id} category={{ ...category, name: category.name.trim() || 'Categoría ' + (category.displayOrder + 1) }}
                items={products.filter(product => !product.isFeatured && product.categoryId === category.id).map(product => ({ ...product, name: product.name.trim() || 'Tu producto' }))}
                currencyPerPoint={100} pointsEnabled={loyalty} />)}
          </div>
        </div>
      </section>
    </div>
    <dialog ref={appearanceDialog} className="card-palette-dialog theme-editor-dialog demo-appearance-dialog"
      aria-labelledby="demo-appearance-title" aria-describedby="demo-appearance-help">
      <ThemeAppearanceEditor businessId="demo" businessName={displayName} theme={theme} onChange={setTheme}
        item={featured} currencyPerPoint={100} pointsEnabled={loyalty} title="Apariencia de tu carta"
        titleId="demo-appearance-title" helpId="demo-appearance-help"
        helpText="Elegí un estilo o ajustá cada detalle. Los cambios se aplican al instante en esta demo." />
      <div className="card-palette-actions">
        <button type="button" className="button-primary" onClick={() => appearanceDialog.current?.close()}>Volver a la carta</button>
      </div>
    </dialog>
    <section className="demo-checkout" aria-labelledby="demo-checkout">
      <div><h2 id="demo-checkout">¿Querés una carta para tu comercio?</h2>
        <p>Coordiná el pago por WhatsApp. Una vez acreditado, habilitamos tu comercio para cargar y publicar tu carta.</p></div>
      <div className="demo-fields">
        <label>Plan<select value={loyalty ? 'loyalty' : 'menu'} onChange={event => setLoyalty(event.target.value === 'loyalty')}>
          <option value="menu">Carta Digital</option><option value="loyalty">Carta + Fidelización</option>
        </select></label>
        <p><strong>ARS {monthlyPrice} por mes</strong></p>
        <label>Correo del dueño<input type="email" value={ownerEmail} onChange={event => setOwnerEmail(event.target.value)} /></label>
        <button type="button" className="button-secondary" onClick={() => downloadMenuDraft(draft)}>Descargar copia de la carta</button>
        <small>La copia incluye catálogo y apariencia. Podés subir tu logo y fotos desde el panel después del alta.</small>
        <a className="demo-payment" href={`https://wa.me/${marketing.whatsapp}?text=${paymentMessage}`} target="_blank" rel="noopener noreferrer">Activar mi carta por WhatsApp</a>
      </div>
    </section>
  </section>
}
