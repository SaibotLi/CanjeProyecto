import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { cardPalettes, cardPaletteStyle } from '../features/business/cardPalettes'
import { themeAccents, themeFonts, themeTemplates, type BusinessThemeValues } from '../features/business/themeCatalog'
import { MenuSection } from '../features/menu/components/MenuSection'
import type { MenuCategory, MenuItem } from '../features/menu/types'
import { marketing, money } from '../marketing/config'
import '../features/business/business.css'
import '../features/business/cardPalette.css'
import '../features/menu/menu.css'
import './business-demo.css'

const sampleCategories = ['Para comer', 'Bebidas', 'Postres'].map((name, displayOrder): MenuCategory => ({
  id: String(displayOrder), slug: 'demo-categoria-' + displayOrder, name, displayOrder,
}))

const sampleProducts = [
  { categoryId: '0', name: 'Burger ahumada', description: 'Doble carne, panceta, cheddar y papas fritas.', price: 11500, image: 'comidas-hamburguesas-panceta-queso', isFeatured: true },
  { categoryId: '0', name: 'Pizza de muzzarella', description: 'Salsa de tomate, muzzarella y aceitunas.', price: 9800, image: 'comidas-pizzas-muzzarella' },
  { categoryId: '1', name: 'Limonada de la casa', description: 'Limón fresco y hojas de menta.', price: 3500, image: 'bebidas-limonada' },
  { categoryId: '1', name: 'Café helado', description: 'Espresso con leche y hielo.', price: 3900, image: 'bebidas-cafe-helado' },
  { categoryId: '2', name: 'Brownie de chocolate', description: 'Chocolate intenso y centro húmedo.', price: 5200, image: 'postres-brownie' },
  { categoryId: '2', name: 'Ensalada de frutas', description: 'Fruta fresca de estación.', price: 4200, image: 'postres-ensalada-frutas' },
].map(({ image, isFeatured, ...product }, displayOrder): MenuItem => ({
  ...product, id: 'demo-producto-' + displayOrder, businessId: 'demo', displayOrder, isAvailable: true,
  isFeatured: !!isFeatured, imageUrl: '/menu-library/' + image + '.webp',
}))

export function CreateBusinessPage() {
  const { plan } = useParams()
  const [loyalty, setLoyalty] = useState(plan === 'loyalty')
  const [name, setName] = useState('Casa Oliva')
  const [tagline, setTagline] = useState('Cocina de barrio')
  const [theme, setTheme] = useState<BusinessThemeValues>({
    template: 'sand', accent: 'terracotta', font_preset: 'editorial', card_palette: 'original', text_tone: 'auto',
  })
  const [categories, setCategories] = useState(sampleCategories)
  const [products, setProducts] = useState(sampleProducts)
  const [activeCategory, setActiveCategory] = useState('')
  const [editingId, setEditingId] = useState(sampleProducts[0].id)
  const [logo, setLogo] = useState<File | null>(null)
  const [logoUrl, setLogoUrl] = useState('')
  const [logoError, setLogoError] = useState('')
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

  function updateTheme<Key extends keyof BusinessThemeValues>(key: Key, value: BusinessThemeValues[Key]) {
    setTheme(current => ({ ...current, [key]: value }))
  }

  function updateProduct(changes: Partial<MenuItem>) {
    setProducts(current => current.map(product => product.id === editing.id ? { ...product, ...changes } : product))
  }

  const displayName = name.trim() || 'Tu comercio'
  const planName = loyalty ? 'Carta + Fidelización' : 'Carta Digital'
  const monthlyPrice = money(marketing.prices[loyalty ? 'loyalty' : 'menu'])
  const paymentMessage = encodeURIComponent('Hola, quiero contratar el plan ' + planName + ' de Cards. ¿Cómo coordino el pago y el alta?')

  return <section className="business-demo">
    <header className="demo-intro">
      <Link to="/">← Volver al inicio</Link>
      <h1>Diseñá tu carta digital</h1>
      <p>Personalizá una carta de ejemplo y explorala como la verían tus clientes.</p>
      <small>Los cambios quedan en esta pestaña hasta que recargues o salgas.</small>
    </header>
    <div className="demo-workspace">
      <aside className="demo-editor" aria-label="Personalizar carta">
        <details open>
          <summary>Identidad del comercio</summary>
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
          </div>
        </details>
        <details>
          <summary>Apariencia</summary>
          <div className="demo-fields">
            <label>Fondo<select value={theme.template} onChange={event => updateTheme('template', event.target.value as BusinessThemeValues['template'])}>
              {themeTemplates.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
            </select></label>
            <label>Color de acento<select value={theme.accent} onChange={event => updateTheme('accent', event.target.value as BusinessThemeValues['accent'])}>
              {themeAccents.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
            </select></label>
            <label>Tipografía<select value={theme.font_preset} onChange={event => updateTheme('font_preset', event.target.value as BusinessThemeValues['font_preset'])}>
              {themeFonts.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
            </select></label>
            <label>Paleta de productos<select value={theme.card_palette} onChange={event => updateTheme('card_palette', event.target.value as BusinessThemeValues['card_palette'])}>
              {cardPalettes.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
            </select></label>
          </div>
        </details>
        <details>
          <summary>Categorías y productos</summary>
          <div className="demo-fields">
            {categories.map((category, index) => <label key={category.id}>Categoría {index + 1}<input maxLength={50} value={category.name}
              onChange={event => {
                const value = event.target.value
                setCategories(current => current.map(entry => entry.id === category.id ? { ...entry, name: value } : entry))
              }} /></label>)}
            <label>Producto a editar<select value={editingId} onChange={event => {
              const product = products.find(item => item.id === event.target.value)
              if (product) {
                setEditingId(product.id)
                setActiveCategory(product.categoryId)
              }
            }}>
              {products.map(product => <option key={product.id} value={product.id}>{product.name || 'Producto sin nombre'}</option>)}
            </select></label>
            <label>Nombre del producto<input maxLength={80} value={editing.name} onChange={event => updateProduct({ name: event.target.value })} /></label>
            <label>Descripción<textarea rows={2} maxLength={180} value={editing.description} onChange={event => updateProduct({ description: event.target.value })} /></label>
            <label>Precio en ARS<input type="number" inputMode="numeric" min={0} max={99999999} value={editing.price}
              onChange={event => updateProduct({ price: Math.max(0, Math.min(99999999, Number(event.target.value) || 0)) })} /></label>
          </div>
        </details>
        <a className="demo-jump" href="#demo-vista">Ver mi carta de ejemplo ↓</a>
      </aside>
      <section id="demo-vista" className="demo-preview" aria-labelledby="demo-preview-title">
        <div className="demo-preview-bar"><h2 id="demo-preview-title">Vista del cliente</h2><span>Demo</span></div>
        <div className="business-theme demo-menu" data-template={theme.template} data-accent={theme.accent}
          data-font={theme.font_preset} data-text-tone={theme.text_tone} style={cardPaletteStyle(theme.card_palette)}>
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
            {categories.filter(category => !activeCategory || category.id === activeCategory).map(category =>
              <MenuSection key={category.id} category={{ ...category, name: category.name.trim() || 'Categoría ' + (category.displayOrder + 1) }}
                items={products.filter(product => product.categoryId === category.id).map(product => ({ ...product, name: product.name.trim() || 'Tu producto' }))}
                currencyPerPoint={100} pointsEnabled={loyalty} />)}
          </div>
        </div>
      </section>
    </div>
    <section className="demo-checkout" aria-labelledby="demo-checkout">
      <div><h2 id="demo-checkout">¿Querés una carta para tu comercio?</h2>
        <p>Coordiná el pago por WhatsApp. Una vez acreditado, habilitamos tu comercio para cargar y publicar tu carta.</p></div>
      <div className="demo-fields">
        <label>Plan<select value={loyalty ? 'loyalty' : 'menu'} onChange={event => setLoyalty(event.target.value === 'loyalty')}>
          <option value="menu">Carta Digital</option><option value="loyalty">Carta + Fidelización</option>
        </select></label>
        <p><strong>ARS {monthlyPrice} por mes</strong> · Precio a confirmar</p>
        <a className="demo-payment" href={`https://wa.me/${marketing.whatsapp}?text=${paymentMessage}`} target="_blank" rel="noopener noreferrer">Coordinar pago por WhatsApp</a>
      </div>
    </section>
  </section>
}
