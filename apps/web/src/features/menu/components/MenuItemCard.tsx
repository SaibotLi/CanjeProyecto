import {useBusinessOptional} from '../../business/businessContext'
import { useId, useLayoutEffect, useRef, useState } from 'react'
import {PointsBadge} from '../../../components/PointsBadge'
import type { MenuItem } from '../types'
import { formatMenuPrice, previewMenuPoints } from '../presentation'

export function MenuItemCard({ item, currencyPerPoint, pointsEnabled = true, onEditPalette, interactive = false, hideEmptyMedia = false, onEditProduct, thumbnailUrl, previewCurrency, locale, translate: t = text => text }: { item: MenuItem; currencyPerPoint: number; pointsEnabled?: boolean; onEditPalette?: () => void; interactive?: boolean; hideEmptyMedia?: boolean; onEditProduct?: () => void; thumbnailUrl?: string; previewCurrency?: string; locale?: string; translate?: (text: string) => string }) {
  const dialog=useRef<HTMLDialogElement>(null), titleId=useId()
  const [detailOpen, setDetailOpen] = useState(false)
  useLayoutEffect(() => {
    if (interactive && detailOpen) dialog.current?.showModal()
  }, [interactive, detailOpen])
  const business = useBusinessOptional()?.business
  const currency = previewCurrency ?? business?.currency
  const price = formatMenuPrice(item.price, currency, locale)
  const points = pointsEnabled ? previewMenuPoints(item.price, currencyPerPoint) : 0
  const [failedImageUrl, setFailedImageUrl] = useState<string>()
  const [failedThumbnail, setFailedThumbnail] = useState<string>()
  const cardImage = thumbnailUrl && thumbnailUrl !== failedThumbnail ? thumbnailUrl : item.imageUrl
  const hasImage = item.imageUrl && item.imageUrl !== failedImageUrl
  return <><article className={['drink-item', item.isFeatured ? 'drink-featured' : '', !item.isAvailable ? 'drink-unavailable' : '', interactive ? 'drink-interactive' : '', hideEmptyMedia && !hasImage ? 'drink-no-media' : ''].filter(Boolean).join(' ')}>
    {interactive&&<button type="button" className="drink-detail-trigger" aria-label={t("Ver detalles de ")+item.name} aria-haspopup="dialog" onClick={() => setDetailOpen(true)}/>}
    {(hasImage || !hideEmptyMedia) && <div className={item.imagePresentation === 'cutout' ? 'drink-media drink-media-cutout' : 'drink-media'}>
      {hasImage ? <img className="drink-image" src={cardImage} alt={item.imageAlt ?? item.name} loading="lazy" decoding="async" width={item.isFeatured ? 640 : 88} height={item.isFeatured ? 360 : 88} onError={() => {
        if (thumbnailUrl && cardImage === thumbnailUrl) setFailedThumbnail(thumbnailUrl)
        else setFailedImageUrl(item.imageUrl)
      }} /> : <div className="drink-image-placeholder" role="img" aria-label={locale === 'en-US' ? `No image for ${item.name}` : `Sin imagen de ${item.name}`}><svg viewBox="0 0 80 80" aria-hidden="true"><path d="M24 19h32l-5 42H29zM29 32h22M39 32l7-20" /><path d="M34 40h9v9h-9z" /></svg></div>}
      {item.isFeatured && <p className="featured-label"><span aria-hidden="true">★</span> {t("RECOMENDADO")}</p>}
    </div>}
    <div className="drink-content">
      {hideEmptyMedia && !hasImage && item.isFeatured && <p className="drink-inline-featured">{t("★ Recomendado")}</p>}
      <div className="drink-title-row"><h3>{item.name}</h3>{!item.isAvailable && <span className="unavailable-label">{t("AGOTADO")}</span>}</div>
      {item.description?.trim() && <p className="drink-description">{item.description}</p>}
      <div className="drink-details"><strong className="drink-price">{price}</strong>{pointsEnabled && <span className="drink-points" aria-label={`${points} ${t("puntos al confirmar el consumo")}`}><PointsBadge>+{points} PTS</PointsBadge></span>}</div>
      {onEditProduct && <button type="button" className="card-palette-edit demo-edit-product" onClick={onEditProduct} aria-label={t("Editar ") + item.name}>{t("Editar")}</button>}
      {onEditPalette && <button type="button" className="card-palette-edit" onClick={onEditPalette}>{t("Editar apariencia")}</button>}
    </div>
  </article>
  {interactive && detailOpen && <dialog ref={dialog} onClose={() => setDetailOpen(false)} className="drink-detail-dialog" aria-labelledby={titleId} onClick={e=>{if(e.target===e.currentTarget)dialog.current?.close()}}>
    <div className="drink-detail-body">
      <button type="button" className="drink-detail-close" aria-label={t("Cerrar detalles")} onClick={()=>dialog.current?.close()}>×</button>
      {hasImage?<img className="drink-detail-image" loading="lazy" decoding="async" src={item.imageUrl} alt={item.imageAlt??item.name} onError={()=>setFailedImageUrl(item.imageUrl)}/>:!hideEmptyMedia && <div className="drink-detail-placeholder">{t("Sin imagen disponible")}</div>}
      <h2 id={titleId}>{item.name}</h2>
      {(item.description?.trim() || !hideEmptyMedia) && <p>{item.description?.trim() || t("Sin descripción disponible.")}</p>}
      {!item.isAvailable&&<span className="unavailable-label">{t("AGOTADO")}</span>}
      <div className="drink-detail-summary"><strong>{price}</strong>{pointsEnabled&&<PointsBadge>+{points} PTS</PointsBadge>}</div>
      {pointsEnabled&&<small>{t("Sumás estos puntos al confirmar el consumo.")}</small>}
    </div>
  </dialog>}
  </>
}
