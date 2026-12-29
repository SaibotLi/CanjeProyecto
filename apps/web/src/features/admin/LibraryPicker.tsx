import { useState } from 'react'
import { libraryThumbnail, menuLibrary } from '../menu-library/catalog'
import '../menu-library/illustration-grid.css'

export function LibraryPicker({ selected, onSelect }: { selected: string | null; onSelect: (id: string) => void }) {
  const [group, setGroup] = useState('Bebidas')
  const [search, setSearch] = useState('')
  const normalize = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const images = menuLibrary.filter(image => image.group === group && normalize(image.label).includes(normalize(search.trim())))
  return <details className="library-picker"><summary>Elegir una ilustración incluida</summary>
    <p className="muted">Imágenes orientativas. Podés reemplazarlas por una foto propia cuando quieras. Se guardan al confirmar el producto.</p>
    <label htmlFor="library-group">Tipo de producto</label><select id="library-group" value={group} onChange={e => setGroup(e.target.value)}>{['Bebidas', 'Comidas', 'Postres'].map(name => <option key={name}>{name}</option>)}</select>
    <label htmlFor="library-search">Buscar ilustración</label><input id="library-search" type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Ej.: cerveza, pizza, flan" />
    <div className="library-grid">{images.map(image => <button type="button" key={image.id} aria-pressed={selected === image.id} onClick={() => onSelect(image.id)}><img src={libraryThumbnail(image.url)} alt="" loading="lazy" width="96" height="96" onError={e=>{e.currentTarget.hidden=true}} /><span>{image.label}</span></button>)}</div>
    {!images.length && <p role="status">No hay ilustraciones con esa búsqueda.</p>}
  </details>
}
