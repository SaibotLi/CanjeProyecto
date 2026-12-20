import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { SiteHeaderFrame } from '../components/SiteHeader'
import { customerMenuSections } from '../components/customerMenuSections'
import { Icon } from '../components/Icon'
import { BusinessBrandContent } from '../features/business/BusinessBrand'
import { ProfileFrameCard } from '../features/achievements/ProfileFrameCard'
import { AvatarImage } from '../features/auth/UserAvatar'
import { cardPaletteStyle } from '../features/business/cardPalettes'
import { ThemeAppearanceEditor } from '../features/business/CardPaletteEditor'
import { normalizeBusinessTheme, type BusinessThemeValues } from '../features/business/themeCatalog'
import { MenuItemCard } from '../features/menu/components/MenuItemCard'
import type { MenuCategory, MenuItem } from '../features/menu/types'
import { DraftCatalog } from '../features/onboarding/DraftCatalog'
import { removeDraftCategory } from '../features/onboarding/categoryRemoval'
import { downloadMenuDraft, maxDraftBytes, parseMenuDraft, readMenuDraft, saveMenuDraft, type MenuDraft } from '../features/onboarding/menuDraft'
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

const defaultTheme: BusinessThemeValues = {
  template: 'sand', accent: 'terracotta', font_preset: 'editorial', card_palette: 'original', text_tone: 'auto',
}
const tabs = ['Local', 'Carta', 'Estilo', 'Activar'] as const
type EditorTab = typeof tabs[number]

function restoreCategories(draft: MenuDraft | null) {
  return draft?.categories.map((name, displayOrder) => ({
    id: String(displayOrder), slug: 'demo-categoria-' + displayOrder, name, displayOrder,
  })) ?? sampleCategories
}

function restoreProducts(draft: MenuDraft | null) {
  return draft?.products.map((item, displayOrder): MenuItem => ({
    id: 'demo-producto-' + displayOrder, businessId: 'demo', displayOrder,
    categoryId: String(item.category - 1), name: item.name, description: item.description, price: item.price,
    isAvailable: true, isFeatured: item.featured, imagePresentation: 'cutout', imageUrl: restoreProductPhoto(item),
  })) ?? sampleProducts
}

export function CreateBusinessPage() {
  const { plan } = useParams()
  const [saved] = useState(readMenuDraft)
  const [banner, setBanner] = useState(!!saved)
  const [loyalty, setLoyalty] = useState(plan === 'loyalty')
  const [ownerEmail, setOwnerEmail] = useState('')
  const [savedLocally, setSavedLocally] = useState(true)
  const [name, setName] = useState(saved?.name ?? 'Casa Oliva')
  const [tagline, setTagline] = useState(saved?.tagline ?? 'Cocina de barrio')
  const [theme, setTheme] = useState(saved ? normalizeBusinessTheme(saved.theme) : defaultTheme)
  const [categories, setCategories] = useState(() => restoreCategories(saved))
  const [products, setProducts] = useState(() => restoreProducts(saved))
  const [editingId, setEditingId] = useState('')
  const [logo, setLogo] = useState<{ file: File; url: string }>()
  const [logoError, setLogoError] = useState('')
  const [tab, setTab] = useState<EditorTab>('Local')
  const [previewOnly, setPreviewOnly] = useState(false)
  const [device, setDevice] = useState<'phone' | 'desktop'>('desktop')
  const [notice, setNotice] = useState<{ text: string; error?: boolean }>()
  const [focusProduct, setFocusProduct] = useState('')
  const [previewCategory, setPreviewCategory] = useState('')
  const editor = useRef<HTMLDivElement>(null)
  const tabsRef = useRef<HTMLDivElement>(null)
  const preview = useRef<HTMLDivElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const resetDialog = useRef<HTMLDialogElement>(null)
  const previewToggle = useRef<HTMLButtonElement>(null)
  const editorScroll = useRef(0)
  const displayName = name.trim() || 'Tu comercio'
  const activePreviewCategory = categories.some(category => category.id === previewCategory) ? previewCategory : categories[0]?.id
  const editing = products.find(product => product.id === editingId)
  const backTarget = tab === 'Carta' && editing ? editing.name.trim() || 'Producto' : tab
  const planName = loyalty ? 'Carta + Fidelización' : 'Carta Digital'
  const monthlyPrice = money(marketing.prices[loyalty ? 'loyalty' : 'menu'])
  const paymentMessage = encodeURIComponent('Hola, quiero activar mi carta en Cards. Comercio: ' + displayName + ' · Plan: ' + planName + ' · Correo: ' + ownerEmail.trim())
  const paymentUrl = `https://wa.me/${marketing.whatsapp}?text=${paymentMessage}`

  useEffect(() => () => { if (logo) URL.revokeObjectURL(logo.url) }, [logo])

  useEffect(() => {
    if (!focusProduct) return
    const frame = requestAnimationFrame(() => {
      const row = document.getElementById('edit-' + focusProduct)
      row?.scrollIntoView({ block: 'nearest' })
      row?.querySelector('button')?.focus({ preventScroll: true })
      setFocusProduct('')
    })
    return () => cancelAnimationFrame(frame)
  }, [focusProduct])

  const draft = useMemo<MenuDraft>(() => ({
    version: 1, name, tagline, theme,
    categories: categories.map(category => category.name.trim()),
    products: products.map(product => ({
      category: categories.findIndex(category => category.id === product.categoryId) + 1,
      name: product.name.trim(), description: product.description ?? '', price: product.price, featured: product.isFeatured,
      previewImage: product.imageUrl ?? '',
    })),
  }), [name, tagline, theme, categories, products])
  useEffect(() => {
    const timer = window.setTimeout(() => setSavedLocally(saveMenuDraft(draft)), 0)
    return () => window.clearTimeout(timer)
  }, [draft])

  function selectTab(next: EditorTab) {
    setTab(next)
    if (editor.current) editor.current.scrollTop = 0
  }

  function togglePreview() {
    if (previewOnly) {
      setPreviewOnly(false)
      requestAnimationFrame(() => {
        if (editor.current) editor.current.scrollTop = editorScroll.current
        previewToggle.current?.focus()
      })
      return
    }
    editorScroll.current = editor.current?.scrollTop ?? 0
    setPreviewOnly(true)
    requestAnimationFrame(() => previewToggle.current?.focus())
  }

  function addCategory(categoryName: string) {
    const id = crypto.randomUUID()
    setCategories(current => [...current, { id, slug: 'demo-categoria-' + id, name: categoryName, displayOrder: current.length }])
  }

  function openProduct(id: string) {
    setEditingId(id)
    setTab('Carta')
    setFocusProduct(id)
  }

  function addProduct(categoryId: string) {
    const id = crypto.randomUUID()
    setProducts(current => [...current, { id, businessId: 'demo', categoryId, name: 'Nuevo producto',
      description: '', price: 0, displayOrder: current.length, isAvailable: true, isFeatured: false }])
    openProduct(id)
  }

  function applyDraft(next: MenuDraft | null) {
    setName(next?.name ?? 'Casa Oliva')
    setTagline(next?.tagline ?? 'Cocina de barrio')
    setTheme(next ? normalizeBusinessTheme(next.theme) : defaultTheme)
    setCategories(restoreCategories(next))
    setProducts(restoreProducts(next))
    setEditingId('')
    setPreviewCategory('')
    setLogo(undefined)
    setLogoError('')
    setBanner(false)
    setPreviewOnly(false)
    selectTab('Local')
  }

  return <section className="business-demo" data-preview-only={previewOnly} aria-label="Crear tu carta">
    <header className="demo-top">
      <div className="demo-title"><Link to="/">← Cards</Link><h1>{displayName}</h1></div>
      <div className="demo-top-actions">
        <span role="status" className="demo-save">{savedLocally ? 'Guardado' : 'Sin guardar'}</span>
        <button ref={previewToggle} className="demo-action demo-mobile-toggle" type="button" onClick={togglePreview}>
          {previewOnly ? '← Volver a editar (' + backTarget + ')' : 'Ver carta'}
        </button>
      </div>
    </header>

    <input ref={fileInput} type="file" accept=".json,application/json" hidden onChange={async event => {
      const file = event.currentTarget.files?.[0]
      event.currentTarget.value = ''
      if (!file) return
      try {
        if (file.size > maxDraftBytes) throw new Error('La copia supera los 100 KB.')
        applyDraft(parseMenuDraft(await file.text()))
        setNotice({ text: 'Copia cargada. Ya podés seguir editando.' })
      } catch (error) {
        setNotice({ text: error instanceof Error && error.message.startsWith('La copia') ? error.message : 'Elegí una copia válida de Cards.', error: true })
      }
    }} />

    <div className="demo-workspace">
      <div className="demo-editor" ref={editor}>
        {banner && <aside className="demo-resume">
          <p>Retomamos tu borrador de «{saved?.name.trim() || 'Tu comercio'}»</p>
          <div>
            <button type="button" className="demo-action" onClick={() => { setBanner(false); tabsRef.current?.querySelector<HTMLButtonElement>('[aria-selected=true]')?.focus() }}>Seguir editando</button>
            <button type="button" className="demo-action-secondary" onClick={() => fileInput.current?.click()}>Cargar una copia</button>
            <button type="button" className="demo-resume-reset" onClick={() => resetDialog.current?.showModal()}>Usar carta de ejemplo</button>
          </div>
        </aside>}
        {notice && <p className="demo-notice" role={notice.error ? 'alert' : 'status'}>{notice.text}</p>}
        <div ref={tabsRef} className="demo-editor-nav" role="tablist" aria-label="Secciones del editor">
          {tabs.map((item, index) => <button key={item} type="button" role="tab" id={'demo-tab-' + item} aria-selected={tab === item}
            tabIndex={tab === item ? 0 : -1} aria-controls={'demo-panel-' + item} onClick={() => selectTab(item)} onKeyDown={event => {
              const next = event.key === 'ArrowRight' ? (index + 1) % tabs.length
                : event.key === 'ArrowLeft' ? (index + tabs.length - 1) % tabs.length
                : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : -1
              if (next < 0) return
              event.preventDefault()
              selectTab(tabs[next])
              tabsRef.current?.querySelectorAll('button')[next]?.focus()
            }}>{item}</button>)}
        </div>
        <section role="tabpanel" id="demo-panel-Local" aria-labelledby="demo-tab-Local" hidden={tab !== 'Local'} className="demo-panel-content">
          <h2>Tu local</h2>
          <div className="demo-fields">
            <label>Nombre del comercio<input maxLength={80} value={name} onChange={event => setName(event.target.value)} /></label>
            <label>Descripción breve<input maxLength={120} value={tagline} onChange={event => setTagline(event.target.value)} /></label>
            <label className="demo-upload">{logo ? 'Cambiar logo' : 'Elegir logo'}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={event => {
              const file = event.currentTarget.files?.[0]
              event.currentTarget.value = ''
              if (!file) return
              if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
                setLogoError('Elegí un PNG, JPG o WebP de hasta 5 MB.')
                return
              }
              setLogoError('')
              setLogo({ file, url: URL.createObjectURL(file) })
            }} /></label>
            {logoError && <p role="alert">{logoError}</p>}
            {logo && <div className="demo-file"><span>{logo.file.name}</span><button type="button" onClick={() => setLogo(undefined)}>Quitar logo</button></div>}
            <button className="demo-action" type="button" onClick={() => selectTab('Carta')}>Editar categorías y productos</button>
          </div>
        </section>
        <section role="tabpanel" id="demo-panel-Carta" aria-labelledby="demo-tab-Carta" hidden={tab !== 'Carta'}>
          <DraftCatalog categories={categories} products={products} samples={sampleProducts} editingId={editingId}
            onEdit={id => setEditingId(current => current === id ? '' : id)} onAddCategory={addCategory} onAddProduct={addProduct}
            onRename={(id, categoryName) => setCategories(current => current.map(category => category.id === id ? { ...category, name: categoryName } : category))}
            onChangeProduct={(id, changes) => setProducts(current => current.map(product => product.id === id ? { ...product, ...changes } : product))}
            onRemoveProduct={id => setProducts(current => current.filter(product => product.id !== id))}
            onRemoveCategory={(id, destination) => {
              const result = removeDraftCategory(categories, products, id, destination)
              if (result) {
                setCategories(result.categories)
                setProducts(result.products)
              }
            }} />
        </section>
        <section role="tabpanel" id="demo-panel-Estilo" aria-labelledby="demo-tab-Estilo" hidden={tab !== 'Estilo'} className="demo-panel-content">
          <h2>Estilo</h2>
          <ThemeAppearanceEditor embedded businessId="demo" businessName={displayName} theme={theme} onChange={setTheme}
            currencyPerPoint={100} pointsEnabled={loyalty} />
        </section>
        <section role="tabpanel" id="demo-panel-Activar" aria-labelledby="demo-tab-Activar" hidden={tab !== 'Activar'} className="demo-panel-content">
          <h2>Activá tu carta</h2>
          <div className="demo-fields">
            <label>Plan<select value={loyalty ? 'loyalty' : 'menu'} onChange={event => setLoyalty(event.target.value === 'loyalty')}>
              <option value="menu">Carta Digital</option><option value="loyalty">Carta + Fidelización</option>
            </select></label>
            <p><strong>ARS {monthlyPrice} por mes</strong></p>
            <label>Correo del dueño<input type="email" value={ownerEmail} onChange={event => setOwnerEmail(event.target.value)} /></label>
            <div className="demo-backup">
              <button type="button" className="demo-action-secondary" onClick={() => downloadMenuDraft(draft)}>Descargar una copia</button>
              <button type="button" className="demo-action-secondary" onClick={() => fileInput.current?.click()}>Cargar una copia</button>
            </div>
            <small>La copia incluye catálogo y apariencia. El logo y las fotos definitivas se cargan en el panel después del alta.</small>
            <a className="demo-action" href={paymentUrl} target="_blank" rel="noopener noreferrer">Activar mi carta por WhatsApp</a>
          </div>
        </section>
      </div>
      <section className="demo-preview" aria-labelledby="demo-preview-title">
        <header className="demo-preview-bar">
          <h2 id="demo-preview-title">Vista previa</h2>
          <div className="demo-device" role="group" aria-label="Tamaño de vista previa">
            <button type="button" aria-pressed={device === 'phone'} onClick={() => setDevice('phone')}>Celular</button>
            <button type="button" aria-pressed={device === 'desktop'} onClick={() => setDevice('desktop')}>PC</button>
          </div>
        </header>
        <div className="demo-preview-scroll" ref={preview}>
          <div className="business-theme demo-menu" data-device={device} data-template={theme.template} data-accent={theme.accent}
            data-font={theme.font_preset} data-text-tone={theme.text_tone} data-radius={theme.radius ?? 'soft'}
            data-backdrop={theme.backdrop ?? 'solid'} style={cardPaletteStyle(theme.card_palette)}>
            <SiteHeaderFrame
              brand={<div className="brand-lockup"><BusinessBrandContent name={displayName} tagline={tagline.trim() || 'Carta digital'}
                mark={logo ? <img className="brand-logo" src={logo.url} alt="" width="44" height="44" />
                  : <span className="brand-initial" aria-hidden="true">{Array.from(displayName)[0]}</span>} /></div>}
              profile={<div className="header-profile-card"><ProfileFrameCard frame={null} compact
                avatar={<AvatarImage src={null} onError={() => {}} />}
                name="Invitado" title="Tocá acá para ingresar o crear cuenta" /></div>} />
            <nav className="customer-nav demo-customer-nav" aria-label="Navegación de ejemplo"
              style={{ gridTemplateColumns: loyalty ? 'repeat(5, minmax(0, 1fr))' : '1fr' }}>
              {customerMenuSections.slice(0, loyalty ? undefined : 1).map(({ section, icon, label }) =>
                <span key={section} className={section ? 'nav-item' : 'nav-item is-active'} aria-current={section ? undefined : 'page'}>
                  <Icon name={icon} /><span>{label}</span>
                </span>)}
            </nav>
            <div className="demo-menu-content">
            <nav className="demo-categories" aria-label="Categorías de la carta">
              {categories.map(category => <a key={category.id} href={'#' + category.slug}
                aria-current={activePreviewCategory === category.id ? 'location' : undefined} onClick={event => {
                event.preventDefault()
                setPreviewCategory(category.id)
                const target = document.getElementById(category.slug)
                const pane = preview.current
                if (target && pane) pane.scrollTop += target.getBoundingClientRect().top - pane.getBoundingClientRect().top - 12
              }}>{category.name.trim() || 'Categoría sin nombre'}</a>)}
            </nav>
            {categories.map(category => {
              const items = products.filter(product => product.categoryId === category.id)
              return <section className="drink-section" key={category.id} id={category.slug} aria-labelledby={category.slug + '-title'}>
                <div className="drink-section-heading"><h2 id={category.slug + '-title'}>{category.name.trim() || 'Categoría sin nombre'}</h2></div>
                {items.length === 0 ? <p className="demo-empty-preview">Esta categoría vacía se oculta al publicar.</p> : <div className="drink-grid">
                  {items.map(product => <MenuItemCard key={product.id} item={{ ...product, name: product.name.trim() || 'Tu producto' }}
                    currencyPerPoint={100} pointsEnabled={loyalty} interactive hideEmptyMedia onOpen={() => {
                      if (window.matchMedia('(max-width: 900px)').matches) return false
                      openProduct(product.id)
                      return true
                    }} />)}
                </div>}
              </section>
            })}
            </div>
          </div>
        </div>
      </section>
    </div>
    <footer className="demo-mobile-footer"><a className="demo-action" href={paymentUrl} target="_blank" rel="noopener noreferrer">Activar por WhatsApp</a></footer>
    <dialog ref={resetDialog} className="demo-dialog" aria-labelledby="demo-reset-title">
      <h2 id="demo-reset-title">¿Empezar con la carta de ejemplo?</h2>
      <p>Esto reemplaza el borrador guardado en este navegador.</p>
      <div className="demo-dialog-actions">
        <button type="button" className="demo-action-secondary" autoFocus onClick={() => resetDialog.current?.close()}>Cancelar</button>
        <button type="button" className="demo-danger" onClick={() => { applyDraft(null); resetDialog.current?.close() }}>Reemplazar borrador</button>
      </div>
    </dialog>
  </section>
}

