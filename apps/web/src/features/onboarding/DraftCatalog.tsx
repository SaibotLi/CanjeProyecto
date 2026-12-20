import { useEffect, useId, useRef, useState } from 'react'
import { DraftPhotoPicker } from './DraftPhotoPicker'
import { formatMenuPrice } from '../menu/presentation'
import { filterDraftCatalog } from './catalogActions'
import type { MenuCategory, MenuItem } from '../menu/types'

type Props = {
  categories: MenuCategory[]
  products: MenuItem[]
  language: 'es' | 'en'
  currency: 'ARS' | 'USD'
  translate: (text: string) => string
  search: string
  onSearch: (value: string) => void
  editingId: string
  onEdit: (id: string) => void
  onAddCategory: (name: string) => void
  onRename: (id: string, name: string) => void
  onAddProduct: (categoryId: string) => void
  onChangeProduct: (id: string, changes: Partial<MenuItem>) => void
  onDuplicate: (id: string) => void
  onRemoveProduct: (id: string) => void
  onRemoveCategory: (id: string, destination: string | null) => void
}

export function DraftCatalog(props: Props) {
  const t = props.translate
  const priceId = useId()
  const maximumPrice = 99999999
  const step = props.currency === 'USD' ? 0.5 : 100
  const english = props.language === 'en'
  const [open, setOpen] = useState<string[]>([props.categories[0]?.id])
  const [newName, setNewName] = useState('')
  const [removing, setRemoving] = useState<MenuCategory>()
  const [mode, setMode] = useState<'move' | 'delete'>('move')
  const [destination, setDestination] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const activeCategory = props.products.find(product => product.id === props.editingId)?.categoryId
  const quantity = props.products.filter(item => item.categoryId === removing?.id).length
  const label = (category: MenuCategory) => category.name.trim() || t("Categoría sin nombre")

  const filtering = !!props.search.trim()
  const visibleCategories = filterDraftCatalog(props.categories, props.products, props.search, props.editingId)

  useEffect(() => {
    if (removing && !dialog.current?.open) dialog.current?.showModal()
  }, [removing])

  function askToRemove(category: MenuCategory) {
    setDestination(props.categories.find(item => item.id !== category.id)?.id ?? '')
    setMode('move')
    setRemoving(category)
  }

  return <div className="demo-panel-content">
    <h2>{t("Carta")}</h2>
    <label className="demo-catalog-search">{t("Buscar en la carta")}
      <input type="search" value={props.search} onChange={event => props.onSearch(event.target.value)} placeholder={t("Producto o categoría")} />
    </label>
    <form className="demo-add-category" onSubmit={event => {
      event.preventDefault()
      const name = newName.trim()
      if (!name || props.categories.length >= 30) return
      props.onAddCategory(name)
      setNewName('')
      props.onSearch('')
    }}>
      <label>{t("Nombre de la nueva categoría")}<input value={newName} maxLength={50} onChange={event => setNewName(event.target.value)} /></label>
      <button className="demo-action-secondary" type="submit" disabled={!newName.trim() || props.categories.length >= 30}>{t("+ Nueva categoría")}</button>
    </form>
    {visibleCategories.length === 0 && <p className="demo-muted" role="status">{t("No encontramos productos ni categorías que coincidan.")}</p>}
    {visibleCategories.map(({ category, items, visibleItems }) => {
      const expanded = filtering || open.includes(category.id) || activeCategory === category.id
      return <section key={category.id} className="demo-category-editor">
        <h3><button type="button" aria-expanded={expanded} aria-controls={'edit-' + category.id} disabled={filtering} onClick={() => {
          if (expanded && activeCategory === category.id) props.onEdit(props.editingId)
          setOpen(current => expanded ? current.filter(id => id !== category.id) : [...current, category.id])
        }}>
          <span>{label(category)}</span><small>{items.length} {items.length === 1 ? t("producto") : t("productos")} {expanded ? '▾' : '▸'}</small>
        </button></h3>
        <div id={'edit-' + category.id} hidden={!expanded} className="demo-fields">
          <label>{t("Nombre de la categoría")}<input value={category.name} maxLength={50} onChange={event => props.onRename(category.id, event.target.value)} /></label>
          {items.length === 0 && <p className="demo-muted">{t("Todavía no hay productos en esta categoría. Agregá el primero.")}</p>}
          {visibleItems.map(item => <div key={item.id} id={'edit-' + item.id} className="demo-product-editor">
            <button className="demo-product-row" type="button" aria-expanded={props.editingId === item.id} onClick={() => props.onEdit(item.id)}>
              <span>{item.name.trim() || t("Producto sin nombre")}</span><span>{formatMenuPrice(item.price, props.currency, english ? 'en-US' : 'es-AR')}</span>
            </button>
            {props.editingId === item.id && <div className="demo-fields demo-product-fields">
              <label>{t("Nombre del producto")}<input value={item.name} maxLength={80} onChange={event => props.onChangeProduct(item.id, { name: event.target.value })} /></label>
              <label>{t("Descripción")}<textarea rows={2} value={item.description ?? ''} maxLength={180} onChange={event => props.onChangeProduct(item.id, { description: event.target.value })} /></label>
              <div className="demo-price">
                <label htmlFor={priceId}>{english ? `Price in ${props.currency}` : `Precio en ${props.currency}`}</label>
                <div className="demo-price-field">
                  <input id={priceId} type="number" inputMode="decimal" min={0} max={maximumPrice} step=".01" value={item.price}
                    onChange={event => props.onChangeProduct(item.id, { price: Math.max(0, Math.min(maximumPrice, Number(event.target.value) || 0)) })} />
                  <div className="demo-price-adjust" role="group" aria-label={english ? 'Adjust price' : 'Ajustar precio'}>
                    <button type="button" disabled={item.price <= 0}
                      aria-label={english ? `Decrease price by ${step} ${props.currency}` : `Bajar precio en ${step} ${props.currency}`}
                      onClick={() => props.onChangeProduct(item.id, { price: Math.max(0, Math.round((item.price - step) * 100) / 100) })}>−</button>
                    <button type="button" disabled={item.price >= maximumPrice}
                      aria-label={english ? `Increase price by ${step} ${props.currency}` : `Subir precio en ${step} ${props.currency}`}
                      onClick={() => props.onChangeProduct(item.id, { price: Math.min(maximumPrice, Math.round((item.price + step) * 100) / 100) })}>+</button>
                  </div>
                </div>
              </div>
              <label>{t("Categoría del producto")}<select value={item.categoryId} onChange={event => props.onChangeProduct(item.id, { categoryId: event.target.value })}>
                {props.categories.map(option => <option key={option.id} value={option.id}>{label(option)}</option>)}
              </select></label>
              <DraftPhotoPicker source={item.imageUrl} english={english} onChange={(imageUrl, imagePresentation) =>
                props.onChangeProduct(item.id, { imageUrl, imagePresentation })} />
              <div className="demo-backup">
                <button type="button" className="demo-action-secondary" disabled={props.products.length >= 200} onClick={() => {
                  props.onDuplicate(item.id)
                }}>{t("Duplicar")}</button>
                <button type="button" className="demo-remove" onClick={() => props.onRemoveProduct(item.id)}>{t("Quitar este producto")}</button>
              </div>
            </div>}
          </div>)}
          <button className="demo-action-secondary" type="button" disabled={props.products.length >= 200} onClick={() => props.onAddProduct(category.id)}>{t("+ Agregar producto")}</button>
          <div className="demo-category-danger"><button className="demo-remove" type="button" disabled={props.categories.length <= 1} onClick={() => askToRemove(category)}>{t("Eliminar categoría")}</button>
          {props.categories.length <= 1 && <small>{t("La carta necesita al menos una categoría.")}</small>}</div>
        </div>
      </section>
    })}
    <dialog ref={dialog} className="demo-dialog" aria-labelledby="demo-remove-title" onClose={() => setRemoving(undefined)}>
      {removing && <form onSubmit={event => {
        event.preventDefault()
        props.onRemoveCategory(removing.id, quantity > 0 && mode === 'move' ? destination : null)
        dialog.current?.close()
      }}>
        <h2 id="demo-remove-title">{english ? `Delete “${label(removing)}”?` : `¿Eliminar la categoría «${label(removing)}»?`}</h2>
        {quantity > 0 && <>
          <p>{english ? `This category has ${quantity} ${quantity === 1 ? "product" : "products"}. Choose what to do before deleting it.` : <>Tiene {quantity} {quantity === 1 ? 'producto cargado' : 'productos cargados'}. Elegí qué querés hacer antes de quitarla.</>}</p>
          <fieldset className="demo-remove-options">
            <legend>{t("Productos de la categoría")}</legend>
            <label><input type="radio" name="remove-mode" checked={mode === 'move'} onChange={() => setMode('move')} />{t("Conservar y mover")} {quantity === 1 ? 'el producto' : 'los ' + quantity + ' productos'} a</label>
            <select aria-label={t("Categoría de destino")} value={destination} disabled={mode !== 'move'} onChange={event => setDestination(event.target.value)}>
              {props.categories.filter(category => category.id !== removing.id).map(category => <option key={category.id} value={category.id}>{label(category)}</option>)}
            </select>
            <label><input type="radio" name="remove-mode" checked={mode === 'delete'} onChange={() => setMode('delete')} />{t("Eliminar la categoría y")} {quantity === 1 ? 'su producto' : 'sus ' + quantity + ' productos'}</label>
          </fieldset>
        </>}
        <div className="demo-dialog-actions">
          <button className="demo-action-secondary" type="button" autoFocus onClick={() => dialog.current?.close()}>{t("Cancelar")}</button>
          <button className="demo-danger" type="submit">{t("Eliminar categoría")}</button>
        </div>
      </form>}
    </dialog>
  </div>
}
