import { useState } from 'react'
import { menuLibrary } from '../menu-library/catalog'
import '../menu-library/illustration-grid.css'
import { DraftPhotoPreview } from './DraftPhotoPreview'
import { draftPhotoThumbnail, saveDraftPhoto } from './draftPhotos'
import { englishImageNames } from './englishImageNames'

const pageSize = 12

export function DraftPhotoPicker({ source, english, onChange }: {
  source?: string
  english: boolean
  onChange: (source?: string, cutout?: 'cutout') => void
}) {
  const [expanded, setExpanded] = useState(false)
  const [filter, setFilter] = useState('')
  const [visibleLimit, setVisibleLimit] = useState(pageSize)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const groupName = (group: string) => english ? ({ Bebidas: 'Drinks', Comidas: 'Food', Postres: 'Desserts' }[group] ?? group) : group
  const imageName = (image: typeof menuLibrary[number]) => english ? englishImageNames[image.id] ?? image.label : image.label
  const query = filter.trim().toLocaleLowerCase()
  const matches = expanded ? menuLibrary.filter(image =>
    (imageName(image) + ' ' + groupName(image.group)).toLocaleLowerCase().includes(query)) : []
  const groups = new Map<string, (typeof menuLibrary[number])[]>()
  for (const image of matches.slice(0, visibleLimit)) {
    const images = groups.get(image.group) ?? []
    images.push(image)
    groups.set(image.group, images)
  }

  return <fieldset className="demo-photo-picker">
    <legend>{english ? 'Product photo' : 'Foto del producto'}</legend>
    {source && <DraftPhotoPreview source={source}>{url => url
      ? <img className="demo-photo-selected" src={draftPhotoThumbnail(url) ?? url} alt={english ? 'Selected product photo' : 'Foto elegida del producto'} />
      : <p className="demo-muted">{english ? 'The photo is not available in this browser.' : 'La foto no está disponible en este navegador.'}</p>
    }</DraftPhotoPreview>}
    <div className="demo-photo-actions">
      <label className="demo-upload">{uploading ? (english ? 'Saving photo…' : 'Guardando foto…') : (english ? 'Upload a photo' : 'Subir una foto')}
        <input type="file" accept="image/png,image/jpeg,image/webp" disabled={uploading} onChange={async event => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          if (!file) return
          setError('')
          setUploading(true)
          try {
            onChange(await saveDraftPhoto(file))
          } catch {
            setError(english ? 'Could not save this photo. Use a PNG, JPG or WebP up to 5 MB and check browser storage.' : 'No pudimos guardar la foto. Usá PNG, JPG o WebP de hasta 5 MB y revisá el almacenamiento del navegador.')
          } finally {
            setUploading(false)
          }
        }} />
      </label>
      {source && <button type="button" className="demo-action-secondary" disabled={uploading} onClick={() => onChange()}>{english ? 'Remove photo' : 'Quitar foto'}</button>}
    </div>
    {error && <p role="alert">{error}</p>}
    <details onToggle={event => setExpanded(event.currentTarget.open)}>
      <summary>{english ? 'Choose from the illustration library' : 'Elegir de la biblioteca de ilustraciones'}</summary>
      {expanded && <>
        <label>{english ? 'Search illustrations' : 'Buscar ilustraciones'}
          <input type="search" value={filter} onChange={event => { setFilter(event.target.value); setVisibleLimit(pageSize) }} />
        </label>
        {!groups.size && <p role="status">{english ? 'No matching illustrations.' : 'No encontramos ilustraciones.'}</p>}
        <div className="demo-photo-library">
          {[...groups].map(([group, images]) => <section key={group}>
            <h4>{groupName(group)}</h4>
            <div className="demo-photo-grid">{images.map(image => <button type="button" key={image.id}
              aria-pressed={source === image.url} disabled={uploading} onClick={() => onChange(image.url, 'cutout')}>
              <img src={draftPhotoThumbnail(image.url)} alt="" loading="lazy" decoding="async" width="64" height="64" />
              <span>{imageName(image)}</span>
            </button>)}</div>
          </section>)}
        </div>
        {matches.length > visibleLimit && <button type="button" className="demo-action-secondary demo-photo-more"
          onClick={() => setVisibleLimit(limit => limit + pageSize)}>
          {english ? `Show more (${matches.length - visibleLimit})` : `Ver más (${matches.length - visibleLimit})`}
        </button>}
      </>}
    </details>
    <small className="demo-muted">{english ? 'Uploaded photos stay in this browser. Add your final photos in the dashboard before publishing.' : 'Las fotos subidas quedan en este navegador. Cargá las fotos definitivas en el panel antes de publicar.'}</small>
  </fieldset>
}
