import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { SiteHeaderFrame } from '../components/SiteHeader'
import { customerMenuSections } from '../components/customerMenuSections'
import { Icon } from '../components/Icon'
import { ProfileFrameCard } from '../features/achievements/ProfileFrameCard'
import { AvatarImage } from '../features/auth/UserAvatar'
import { cardPaletteStyle } from '../features/business/cardPalettes'
import { ThemeAppearanceEditor } from '../features/business/CardPaletteEditor'
import { normalizeBusinessTheme, type BusinessThemeValues } from '../features/business/themeCatalog'
import { MenuItemCard } from '../features/menu/components/MenuItemCard'
import type { MenuCategory, MenuItem } from '../features/menu/types'
import { builderLanguage, builderText } from '../features/onboarding/builderLocale'
import { DraftPhotoPreview } from '../features/onboarding/DraftPhotoPreview'
import { draftPhotoReference, draftPhotoThumbnail, isLocalDraftPhoto } from '../features/onboarding/draftPhotos'
import { DraftCatalog } from '../features/onboarding/DraftCatalog'
import { duplicateDraftProduct } from '../features/onboarding/catalogActions'
import { removeDraftCategory } from '../features/onboarding/categoryRemoval'
import { downloadMenuDraft, maxDraftBytes, menuDraftImportIssue, parseMenuDraft, readMenuDraft, saveMenuDraft, shouldConfirmDraftReplacement, type MenuDraft } from '../features/onboarding/menuDraft'
import { marketing, money } from '../marketing/config'
import '../features/business/business.css'
import '../features/business/cardPalette.css'
import '../features/menu/menu.css'
import './business-demo.css'

const sampleCategories = (t: (text: string) => string) => ['Comidas', 'Bebidas', 'Postres'].map((name, displayOrder): MenuCategory => ({
  id: String(displayOrder), slug: 'demo-categoria-' + displayOrder, name: t(name), displayOrder,
}))

const samplePricesUsd = [11.50, 9.80, 4.80, 3.50, 3.90, 5.20, 4.20]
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
  if (product.previewImage !== undefined) return draftPhotoReference(product.previewImage)
  return sampleProducts.find(item => item.name === product.name || item.description === product.description)?.imageUrl
}

const defaultTheme: BusinessThemeValues = {
  template: 'sand', accent: 'terracotta', font_preset: 'editorial', card_palette: 'original', text_tone: 'auto',
}
const tabs = ['Local', 'Carta', 'Estilo', 'Activar'] as const
type EditorTab = typeof tabs[number]

function restoreCategories(draft: MenuDraft | null, t: (text: string) => string) {
  return draft?.categories.map((name, displayOrder) => ({
    id: String(displayOrder), slug: 'demo-categoria-' + displayOrder, name, displayOrder,
  })) ?? sampleCategories(t)
}

function restoreProducts(draft: MenuDraft | null, english: boolean, t: (text: string) => string) {
  return draft?.products.map((item, displayOrder): MenuItem => ({
    id: 'demo-producto-' + displayOrder, businessId: 'demo', displayOrder,
    categoryId: String(item.category - 1), name: item.name, description: item.description, price: item.price,
    isAvailable: true, isFeatured: item.featured, imagePresentation: isLocalDraftPhoto(item.previewImage) ? undefined : 'cutout', imageUrl: restoreProductPhoto(item),
  })) ?? sampleProducts.map(product => english ? {
    ...product, name: t(product.name), description: t(product.description ?? ''), price: samplePricesUsd[product.displayOrder],
  } : product)
}

function DemoCustomerNav({ placement, t }: { placement: 'top' | 'bottom'; t: (text: string) => string }) {
  return <nav className={`customer-nav demo-customer-nav demo-customer-nav-${placement}`} aria-label={t("Navegación de ejemplo")}>
    {customerMenuSections.map(({ section, icon, label }) =>
      <span key={section} className={section ? 'nav-item' : 'nav-item is-active'} aria-current={section ? undefined : 'page'}>
        <Icon name={icon} /><span>{t(label)}</span>
      </span>)}
  </nav>
}

export function CreateBusinessPage() {
  const { plan } = useParams()
  const [language] = useState(builderLanguage)
  const english = language === 'en'
  const currency = english ? 'USD' : 'ARS'
  const locale = english ? 'en-US' : 'es-AR'
  const t = builderText(language)
  const [saved] = useState(() => {
    const previous = readMenuDraft(currency)
    // Older versions saved the sample identity even without an edit.
    return previous?.name === 'Casa Oliva' && previous.tagline === 'Cocina de barrio'
      ? { ...previous, name: '', tagline: '' }
      : previous
  })
  const [banner, setBanner] = useState(!!saved)
  const [loyalty, setLoyalty] = useState(plan === 'loyalty')
  const [ownerEmail, setOwnerEmail] = useState('')
  const [savedLocally, setSavedLocally] = useState(true)
  const [name, setName] = useState(saved?.name ?? '')
  const [tagline, setTagline] = useState(saved?.tagline ?? '')
  const [theme, setTheme] = useState(saved ? normalizeBusinessTheme(saved.theme) : defaultTheme)
  const [categories, setCategories] = useState(() => restoreCategories(saved, t))
  const [products, setProducts] = useState(() => restoreProducts(saved, english, t))
  const [editingId, setEditingId] = useState('')
  const [logo, setLogo] = useState<{ file: File; url: string }>()
  const [logoError, setLogoError] = useState('')
  const [tab, setTab] = useState<EditorTab>('Local')
  const [previewOnly, setPreviewOnly] = useState(false)
  const [device, setDevice] = useState<'phone' | 'desktop'>('phone')
  const [notice, setNotice] = useState<{ text: string; error?: boolean }>()
  const [pendingImport, setPendingImport] = useState<MenuDraft>()
  const importDialog = useRef<HTMLDialogElement>(null)
  const [catalogSearch, setCatalogSearch] = useState('')
  const [focusProduct, setFocusProduct] = useState('')
  const [previewCategory, setPreviewCategory] = useState('')
  const editor = useRef<HTMLDivElement>(null)
  const tabsRef = useRef<HTMLDivElement>(null)
  const preview = useRef<HTMLDivElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const resetDialog = useRef<HTMLDialogElement>(null)
  const previewToggle = useRef<HTMLButtonElement>(null)
  const editorScroll = useRef(0)
  const displayName = name.trim() || t("Tu comercio")
  const activePreviewCategory = categories.some(category => category.id === previewCategory) ? previewCategory : categories[0]?.id
  const planName = loyalty ? t("Carta + Fidelización") : t("Carta Digital")
  const monthlyPrice = money(marketing.prices[loyalty ? 'loyalty' : 'menu'])
  const paymentMessage = encodeURIComponent(english
    ? `Hi, I’d like to activate my Cards menu. Business: ${displayName} · Plan: ${planName} · Email: ${ownerEmail.trim()} · Menu currency: USD`
    : 'Hola, quiero activar mi carta en Cards. Comercio: ' + displayName + ' · Plan: ' + planName + ' · Correo: ' + ownerEmail.trim())
  const paymentUrl = `https://wa.me/${marketing.whatsapp}?text=${paymentMessage}`

  useEffect(() => () => { if (logo) URL.revokeObjectURL(logo.url) }, [logo])

  useEffect(() => {
    if (!focusProduct) return
    const frame = requestAnimationFrame(() => {
      const row = document.getElementById('edit-' + focusProduct)
      row?.scrollIntoView({ block: 'nearest' })
      row?.querySelector<HTMLInputElement>('.demo-product-fields input')?.focus({ preventScroll: true })
      setFocusProduct('')
    })
    return () => cancelAnimationFrame(frame)
  }, [focusProduct])

  const draft = useMemo<MenuDraft>(() => ({
    version: 1, ...(currency === 'USD' ? { currency } : {}), name, tagline, theme,
    categories: categories.map(category => category.name.trim()),
    products: products.map(product => ({
      category: categories.findIndex(category => category.id === product.categoryId) + 1,
      name: product.name.trim(), description: product.description ?? '', price: product.price, featured: product.isFeatured,
      previewImage: product.imageUrl ?? '',
    })),
  }), [currency, name, tagline, theme, categories, products])
  const [initialDraft] = useState(draft)
  const draftIssue = menuDraftImportIssue(draft)
  useEffect(() => {
    if (pendingImport && !importDialog.current?.open) importDialog.current?.showModal()
  }, [pendingImport])
  useEffect(() => {
    const timer = window.setTimeout(() => setSavedLocally(saveMenuDraft(draft)), 0)
    return () => window.clearTimeout(timer)
  }, [draft])

  function selectTab(next: EditorTab) {
    setTab(next)
    if (editor.current) editor.current.scrollTop = 0
  }

  function continueTo(next: EditorTab) {
    selectTab(next)
    tabsRef.current?.querySelector<HTMLButtonElement>('#demo-tab-' + next)?.focus()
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
    setCatalogSearch('')
    setEditingId(id)
    setTab('Carta')
    setFocusProduct(id)
  }

  function addProduct(categoryId: string) {
    const id = crypto.randomUUID()
    setProducts(current => [...current, { id, businessId: 'demo', categoryId, name: t("Nuevo producto"),
      description: '', price: 0, displayOrder: current.length, isAvailable: true, isFeatured: false }])
    openProduct(id)
  }

  function duplicateProduct(id: string) {
    const product = products.find(item => item.id === id)
    if (!product || products.length >= 200) return
    const newId = crypto.randomUUID()
    setProducts(current => [...current, duplicateDraftProduct(product, newId, current.length, language)])
    openProduct(newId)
  }

  function importDraft(next: MenuDraft) {
    applyDraft(next)
    setNotice({ text: t("Copia cargada. Ya podés seguir editando.") })
  }

  function applyDraft(next: MenuDraft | null) {
    setCatalogSearch('')
    setName(next?.name ?? '')
    setTagline(next?.tagline ?? '')
    setTheme(next ? normalizeBusinessTheme(next.theme) : defaultTheme)
    setCategories(restoreCategories(next, t))
    setProducts(restoreProducts(next, english, t))
    setEditingId('')
    setPreviewCategory('')
    setLogo(undefined)
    setLogoError('')
    setBanner(false)
    setPreviewOnly(false)
    selectTab('Local')
  }

  return <section className="business-demo" lang={language} data-preview-only={previewOnly} data-editor-tab={tab} aria-label={t("Crear tu carta")}>
    <header className="demo-top">
      <div className="demo-title"><Link to="/">← Cards</Link><h1>{displayName}</h1></div>
      <div className="demo-top-actions">
        <span role="status" className="demo-save">{savedLocally ? t("Guardado") : t("Sin guardar")}</span>
        <button ref={previewToggle} className="demo-action-secondary demo-mobile-toggle" type="button" onClick={togglePreview}>
          {previewOnly ? t("← Volver a editar") : t("Ver carta")}
        </button>
      </div>
    </header>

    <input ref={fileInput} type="file" accept=".json,application/json" hidden onChange={async event => {
      const file = event.currentTarget.files?.[0]
      event.currentTarget.value = ''
      if (!file) return
      try {
        if (file.size > maxDraftBytes) throw new Error(t("La copia supera los 100 KB."))
        const next = parseMenuDraft(await file.text())
        if ((next.currency ?? 'ARS') !== currency) {
          setNotice({ text: english ? 'This copy uses ARS. Open the Spanish editor to load it.' : 'Esta copia usa USD. Abrí el editor en inglés para cargarla.', error: true })
          return
        }
        if (shouldConfirmDraftReplacement(!!saved, initialDraft, draft, !!logo)) setPendingImport(next)
        else importDraft(next)
      } catch (error) {
        setNotice({ text: error instanceof Error && error.message === t("La copia supera los 100 KB.") ? error.message : t("Elegí una copia válida de Cards."), error: true })
      }
    }} />

    <div className="demo-workspace">
      <div className="demo-editor" ref={editor}>
        <p className="demo-editor-context">{t("Tu carta se guarda automáticamente en este navegador.")}</p>
        {!savedLocally && <p className="demo-notice demo-save-error" role="alert">{t("No pudimos guardar los cambios en este navegador. Descargá una copia desde Activar para conservarlos.")}</p>}
        {banner && <aside className="demo-resume">
          <p>{english ? `Continue your draft for ${saved?.name.trim() || t('Tu comercio')}` : `Retomamos tu borrador de «${saved?.name.trim() || t('Tu comercio')}»`}</p>
          <button type="button" className="demo-action" onClick={() => { setBanner(false); tabsRef.current?.querySelector<HTMLButtonElement>('[aria-selected=true]')?.focus() }}>{t("Seguir editando")}</button>
          <div className="demo-resume-links">
            <button type="button" className="demo-resume-link" onClick={() => fileInput.current?.click()}>{t("Cargar una copia")}</button>
            <button type="button" className="demo-resume-link" onClick={() => resetDialog.current?.showModal()}>{t("Usar carta de ejemplo")}</button>
          </div>
        </aside>}
        {notice && <p className="demo-notice" role={notice.error ? 'alert' : 'status'}>{notice.text}</p>}
        <div ref={tabsRef} className="demo-editor-nav" role="tablist" aria-label={t("Secciones del editor")}>
          {tabs.map((item, index) => <button key={item} type="button" role="tab" id={'demo-tab-' + item} aria-selected={tab === item}
            tabIndex={tab === item ? 0 : -1} aria-controls={'demo-panel-' + item} onClick={() => selectTab(item)} onKeyDown={event => {
              const next = event.key === 'ArrowRight' ? (index + 1) % tabs.length
                : event.key === 'ArrowLeft' ? (index + tabs.length - 1) % tabs.length
                : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : -1
              if (next < 0) return
              event.preventDefault()
              selectTab(tabs[next])
              tabsRef.current?.querySelectorAll('button')[next]?.focus()
            }}><span className="demo-step-number">{index + 1}.</span> {t(item)}</button>)}
        </div>
        <section role="tabpanel" id="demo-panel-Local" aria-labelledby="demo-tab-Local" hidden={tab !== 'Local'} className="demo-panel-content">
          <h2>{t("Tu local")}</h2>
          <div className="demo-fields">
            <label>{t("Nombre del comercio")}<input maxLength={80} placeholder={t("Ej. Lo de Pepe")} value={name} onChange={event => setName(event.target.value)} /></label>
            <label>{t("Descripción breve")}<input maxLength={120} placeholder={t("Ej. Rotisería y comidas caseras")} value={tagline} onChange={event => setTagline(event.target.value)} /></label>
            <label className="demo-upload">{logo ? t("Cambiar logo") : t("Elegir logo")}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={event => {
              const file = event.currentTarget.files?.[0]
              event.currentTarget.value = ''
              if (!file) return
              if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
                setLogoError(t("Elegí un PNG, JPG o WebP de hasta 5 MB."))
                return
              }
              setLogoError('')
              setLogo({ file, url: URL.createObjectURL(file) })
            }} /></label>
            {logoError && <p role="alert">{logoError}</p>}
            {logo && <div className="demo-file"><span>{logo.file.name}</span><button type="button" onClick={() => setLogo(undefined)}>{t("Quitar logo")}</button></div>}
            <button className="demo-action demo-next" type="button" onClick={() => continueTo('Carta')}>{t("Continuar a Carta →")}</button>
          </div>
        </section>
        <section role="tabpanel" id="demo-panel-Carta" aria-labelledby="demo-tab-Carta" hidden={tab !== 'Carta'}>
          <DraftCatalog categories={categories} products={products} language={language} currency={currency} translate={t} editingId={editingId}
            search={catalogSearch} onSearch={value => { setEditingId(''); setCatalogSearch(value) }}
            onEdit={id => setEditingId(current => current === id ? '' : id)} onAddCategory={addCategory} onAddProduct={addProduct} onDuplicate={duplicateProduct}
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
          <div className="demo-step-actions"><button className="demo-action demo-next" type="button" onClick={() => continueTo('Estilo')}>{t("Continuar a Estilo →")}</button></div>
        </section>
        <section role="tabpanel" id="demo-panel-Estilo" aria-labelledby="demo-tab-Estilo" hidden={tab !== 'Estilo'} className="demo-panel-content">
          <h2>{t("Estilo")}</h2>
          <ThemeAppearanceEditor embedded businessId="demo" businessName={displayName} theme={theme} onChange={setTheme}
            currencyPerPoint={english ? 1 : 100} pointsEnabled={loyalty} translate={t} />
          <button className="demo-action demo-next demo-next-style" type="button" onClick={() => continueTo('Activar')}>{t("Continuar a Activar →")}</button>
        </section>
        <section role="tabpanel" id="demo-panel-Activar" aria-labelledby="demo-tab-Activar" hidden={tab !== 'Activar'} className="demo-panel-content">
          <h2>{t("Activá tu carta")}</h2>
          <ol className="demo-activation-steps">
            <li><strong>{t("Guardá una copia si vas a usar otro dispositivo.")}</strong> {t("En este navegador, tu borrador se guarda automáticamente.")}</li>
            <li><strong>{t("Pedí la activación por WhatsApp.")}</strong> {t("Usá el correo de tu cuenta de Cards para que podamos darte acceso al comercio.")}</li>
            {english ? <li><strong>Review publication with our team.</strong> This draft uses USD. If your business panel uses ARS, we’ll help you prepare a compatible menu before publishing.</li>
              : <li><strong>Publicá tu carta desde el panel.</strong> Cuando te avisemos que tu comercio está habilitado, entrá a Administrar Carta, elegí <strong>Usar esta carta</strong> y revisala antes de publicar.</li>}
          </ol>
          <p className="demo-muted demo-activation-media">{t("Podés cargar el logo y las fotos definitivas en el panel.")}</p>
          <form className="demo-fields" onSubmit={event => {
            event.preventDefault()
            if (name.trim() && !draftIssue) window.open(paymentUrl, '_blank', 'noopener,noreferrer')
          }}>
            <label>{t("Plan")}<select value={loyalty ? 'loyalty' : 'menu'} onChange={event => setLoyalty(event.target.value === 'loyalty')}>
              <option value="menu">{t("Carta Digital")}</option><option value="loyalty">{t("Carta + Fidelización")}</option>
            </select></label>
            <p><strong>{english ? "Contact us for USD pricing" : `ARS ${monthlyPrice} por mes`}</strong></p>
            <div className="demo-backup">
              <button type="button" className="demo-action-secondary" onClick={() => downloadMenuDraft(draft)}>{t("Descargar una copia")}</button>
              <button type="button" className="demo-action-secondary" onClick={() => fileInput.current?.click()}>{t("Cargar una copia")}</button>
            </div>
            <label>{t("Correo de tu cuenta de Cards")}<input type="email" required maxLength={254} pattern=".+@.+[.].+" title={t("Ej. nombre@correo.com")} autoComplete="email" aria-describedby="demo-owner-help" value={ownerEmail} onChange={event => setOwnerEmail(event.target.value)} /></label>
            <small id="demo-owner-help">{t("Ingresá el correo que confirmaste al crear tu cuenta.")} <Link to="/register" target="_blank" rel="noopener noreferrer">{t("Crear cuenta")}</Link></small>
            {!name.trim() && <p className="demo-muted">{t("Para activar,")} <button className="demo-resume-link" type="button" onClick={() => continueTo('Local')}>{t("completá el nombre del comercio")}</button>.</p>}
            {draftIssue && <p className="demo-muted">{t(draftIssue)} <button className="demo-resume-link" type="button" onClick={() => continueTo('Carta')}>{t("Volver a Carta")}</button></p>}
            <button type="submit" className="demo-action" disabled={!name.trim() || !!draftIssue}>{t("Activar mi carta por WhatsApp")}</button>
          </form>
        </section>
      </div>
      <section className="demo-preview" aria-labelledby="demo-preview-title">
        <header className="demo-preview-bar">
          <h2 id="demo-preview-title">{t("Vista previa")}</h2>
          <div className="demo-device" role="group" aria-label={t("Tamaño de vista previa")}>
            <button type="button" aria-pressed={device === 'phone'} onClick={() => setDevice('phone')}>{t("Celular")}</button>
            <button type="button" aria-pressed={device === 'desktop'} onClick={() => setDevice('desktop')}>{t("PC")}</button>
          </div>
        </header>
        <div className="demo-preview-stage">
          <div className="business-theme demo-menu" data-device={device} data-template={theme.template} data-accent={theme.accent}
            data-font={theme.font_preset} data-text-tone={theme.text_tone} data-radius={theme.radius ?? 'soft'}
            data-backdrop={theme.backdrop ?? 'solid'} style={cardPaletteStyle(theme.card_palette)}>
            <div className="demo-preview-scroll" ref={preview}>
              <SiteHeaderFrame
                brand={<div className="brand-lockup">
                  {logo ? <img className="brand-logo" src={logo.url} alt="" width="44" height="44" />
                    : <span className="brand-initial" aria-hidden="true">{Array.from(displayName)[0]}</span>}
                  <span className="brand-copy">
                    <strong title={displayName}>{displayName}</strong>
                    <small className="demo-brand-phone">{tagline.trim() || t("Carta digital")}</small>
                    <small className="demo-brand-pc">{t("Carta digital")}</small>
                  </span>
                </div>}
                profile={<>
                  <div className="header-profile-card demo-profile-phone"><ProfileFrameCard frame={null} compact
                    avatar={<AvatarImage src={null} onError={() => {}} />}
                    name={t("Invitado")} title={t("Tocá acá para ingresar o crear cuenta")} /></div>
                  <div className="demo-profile-pc"><AvatarImage src={null} onError={() => {}} />
                    <strong>{t("Invitado")}</strong><span aria-hidden="true">·</span><span>{t("Ingresar")}</span>
                  </div>
                </>} />
              {loyalty && <DemoCustomerNav placement="top" t={t} />}
              <div className="demo-menu-content">
                <nav className="demo-categories" aria-label={t("Categorías de la carta")}>
                  {categories.map(category => <a key={category.id} href={'#' + category.slug}
                    aria-current={activePreviewCategory === category.id ? 'location' : undefined} onClick={event => {
                    event.preventDefault()
                    setPreviewCategory(category.id)
                    const target = document.getElementById(category.slug)
                    const pane = preview.current
                    if (target && pane) pane.scrollTop += target.getBoundingClientRect().top - pane.getBoundingClientRect().top - 12
                  }}>{category.name.trim() || t("Categoría sin nombre")}</a>)}
                </nav>
                {categories.map(category => {
                  const items = products.filter(product => product.categoryId === category.id)
                  return <section className="drink-section" key={category.id} id={category.slug} aria-labelledby={category.slug + '-title'}>
                    <div className="drink-section-heading"><h2 id={category.slug + '-title'}>{category.name.trim() || t("Categoría sin nombre")}</h2></div>
                    {items.length === 0 ? <p className="demo-empty-preview">{t("Esta categoría vacía se oculta al publicar.")}</p> : <div className="drink-grid">
                      {items.map(product => <DraftPhotoPreview key={product.id} source={product.imageUrl}>{url =>
                        <MenuItemCard item={{ ...product, imageUrl: url, name: product.name.trim() || t("Tu producto") }}
                          currencyPerPoint={english ? 1 : 100} previewCurrency={currency} thumbnailUrl={product.isFeatured ? undefined : draftPhotoThumbnail(url)} locale={locale} translate={t}
                          pointsEnabled={loyalty} interactive hideEmptyMedia onEditProduct={() => openProduct(product.id)} />
                      }</DraftPhotoPreview>)}
                    </div>}
                  </section>
                })}
              </div>
            </div>
            {loyalty && <DemoCustomerNav placement="bottom" t={t} />}
          </div>
        </div>
      </section>
    </div>
    {tab !== 'Activar' && !previewOnly && <footer className="demo-mobile-footer"><button type="button" className="demo-action" onClick={() => selectTab('Activar')}>{t("Activar por WhatsApp")}</button></footer>}
    <dialog ref={importDialog} className="demo-dialog" aria-labelledby="demo-import-title" onClose={() => setPendingImport(undefined)}>
      <h2 id="demo-import-title">{t("¿Reemplazar tu borrador?")}</h2>
      <p>{english ? `The copy for “${pendingImport?.name.trim() || t("Tu comercio")}” will replace the menu you’re editing in this browser.` : `La copia de «${pendingImport?.name.trim() || t("Tu comercio")}» reemplazará la carta que estás editando en este navegador.`}</p>
      <div className="demo-dialog-actions">
        <button type="button" className="demo-action-secondary" autoFocus onClick={() => importDialog.current?.close()}>{t("Cancelar")}</button>
        <button type="button" className="demo-danger" onClick={() => {
          if (pendingImport) importDraft(pendingImport)
          importDialog.current?.close()
        }}>{t("Reemplazar borrador")}</button>
      </div>
    </dialog>
    <dialog ref={resetDialog} className="demo-dialog" aria-labelledby="demo-reset-title">
      <h2 id="demo-reset-title">{t("¿Empezar con la carta de ejemplo?")}</h2>
      <p>{t("Esto reemplaza el borrador guardado en este navegador.")}</p>
      <div className="demo-dialog-actions">
        <button type="button" className="demo-action-secondary" autoFocus onClick={() => resetDialog.current?.close()}>{t("Cancelar")}</button>
        <button type="button" className="demo-danger" onClick={() => { applyDraft(null); resetDialog.current?.close() }}>{t("Reemplazar borrador")}</button>
      </div>
    </dialog>
  </section>
}
