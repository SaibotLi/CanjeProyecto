import {useBusinessOptional} from '../../business/businessContext'
import { useState } from 'react'
import {PointsBadge} from '../../../components/PointsBadge'
import type { MenuItem } from '../types'
import { formatMenuPrice, previewMenuPoints } from '../presentation'

export function MenuItemCard({ item, currencyPerPoint, pointsEnabled = true, onEditPalette }: { item: MenuItem; currencyPerPoint: number; pointsEnabled?: boolean; onEditPalette?: () => void }) {
  const currency=useBusinessOptional()?.business.currency
  const [failedImageUrl, setFailedImageUrl] = useState<string>()
  const hasImage = item.imageUrl && item.imageUrl !== failedImageUrl
  return <article className={['drink-item', item.isFeatured ? 'drink-featured' : '', !item.isAvailable ? 'drink-unavailable' : ''].filter(Boolean).join(' ')}>
    <div className={item.imagePresentation === 'cutout' ? 'drink-media drink-media-cutout' : 'drink-media'}>
      {hasImage ? <img className="drink-image" src={item.imageUrl} alt={item.imageAlt ?? item.name} loading="lazy" decoding="async" width={item.isFeatured ? 640 : 88} height={item.isFeatured ? 360 : 88} onError={() => setFailedImageUrl(item.imageUrl)} /> : <div className="drink-image-placeholder" role="img" aria-label={`Sin imagen de ${item.name}`}><svg viewBox="0 0 80 80" aria-hidden="true"><path d="M24 19h32l-5 42H29zM29 32h22M39 32l7-20" /><path d="M34 40h9v9h-9z" /></svg></div>}
      {item.isFeatured && <p className="featured-label"><span aria-hidden="true">★</span> RECOMENDADO</p>}
    </div>
    <div className="drink-content">
      <div className="drink-title-row"><h3>{item.name}</h3>{!item.isAvailable && <span className="unavailable-label">AGOTADO</span>}</div>
      {item.description && <p className="drink-description">{item.description}</p>}
      <div className="drink-details"><strong className="drink-price">{formatMenuPrice(item.price,currency)}</strong>{pointsEnabled && <span className="drink-points" aria-label={`${previewMenuPoints(item.price, currencyPerPoint)} puntos estimados`}><PointsBadge>+{previewMenuPoints(item.price, currencyPerPoint)} PTS</PointsBadge></span>}</div>
      {onEditPalette && <button type="button" className="card-palette-edit" onClick={onEditPalette}>Editar apariencia</button>}
    </div>
  </article>
}
