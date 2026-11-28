import {useEffect,useState} from 'react'
import {Link} from 'react-router-dom'
import {useBusiness} from '../features/business/businessContext'
import {businessPath,publicBusinessUrl} from '../features/business/businessRoutes'
import {
  defaultShareKitCopy,
  renderStaffPosterDataUrl,
  renderTablePosterDataUrl,
  type PosterInkMode,
} from '../features/business/shareKit'

export function BusinessSharePage(){
  const {business}=useBusiness(),url=publicBusinessUrl(business.slug,window.location.origin)
  const operarUrl=new URL(businessPath(business.slug,'operar'),new URL(url).origin).href
  const [qr,setQr]=useState(''),[operarQr,setOperarQr]=useState('')
  const [tablePoster,setTablePoster]=useState(''),[staffPoster,setStaffPoster]=useState('')
  const [inkMode,setInkMode]=useState<PosterInkMode>('brand')
  const [copyDraft,setCopyDraft]=useState(()=>defaultShareKitCopy(business))
  const [error,setError]=useState(false),[copied,setCopied]=useState(false)

  const copy=async()=>{try{await navigator.clipboard.writeText(url);setCopied(true)}catch{setError(true)}}

  useEffect(()=>{
    let active=true
    void import('qrcode').then(async m=>{
      const [publicData,staffData]=await Promise.all([
        m.default.toDataURL(url,{width:640,margin:3,errorCorrectionLevel:'M',color:{dark:'#000000',light:'#ffffff'}}),
        business.loyaltyEnabled
          ? m.default.toDataURL(operarUrl,{width:512,margin:3,errorCorrectionLevel:'M',color:{dark:'#000000',light:'#ffffff'}})
          : Promise.resolve(''),
      ])
      if(active){setQr(publicData);setOperarQr(staffData)}
    }).catch(()=>{if(active)setError(true)})
    return()=>{active=false}
  },[url,operarUrl,business.loyaltyEnabled])

  useEffect(()=>{
    if(!qr)return
    let active=true
    void renderTablePosterDataUrl({business,url,qrDataUrl:qr,copy:copyDraft,inkMode})
      .then(data=>{if(active)setTablePoster(data)})
      .catch(()=>{if(active)setError(true)})
    return()=>{active=false}
  },[business,url,qr,copyDraft,inkMode])

  useEffect(()=>{
    if(!business.loyaltyEnabled||!operarQr)return
    let active=true
    void renderStaffPosterDataUrl({business,operarUrl,operarQrDataUrl:operarQr})
      .then(data=>{if(active)setStaffPoster(data)})
      .catch(()=>{if(active)setError(true)})
    return()=>{active=false}
  },[business,operarUrl,operarQr])

  return <section className="admin-workspace"><h1>Compartí tu carta</h1><p>Este enlace y su QR abren la carta pública de {business.name}. Tus clientes no necesitan instalar una app.</p>
    {!business.isActive&&<p role="status">El comercio está inactivo: la carta pública todavía no está disponible.</p>}
    <p className="business-link"><a className="text-link" href={url} target="_blank" rel="noopener noreferrer">{url}</a></p>
    <div className="share-actions-row">
      <button className="button-secondary" type="button" onClick={()=>{void copy()}}>{copied?'Enlace copiado':'Copiar enlace'}</button>
      {qr&&<a className="button-secondary" href={qr} download={`${business.slug}-carta-qr.png`}>Descargar QR simple</a>}
    </div>
    {error&&<p role="alert">Si no pudiste copiar o descargar, seleccioná el enlace y compartilo.</p>}

    <div className="share-kit-section">
      <h2>Kit imprimible para mesas y barra</h2>
      <p className="muted">Generado automáticamente para <strong>{business.name}</strong>. Descargalo en alta resolución para imprimir habladores, stickers o enviarlo a imprenta.</p>

      <div className="share-kit-controls">
        <div className="share-kit-field">
          <label htmlFor="kit-headline">Título del cartel</label>
          <input id="kit-headline" maxLength={60} value={copyDraft.headline} onChange={e=>setCopyDraft(c=>({...c,headline:e.target.value}))} />
        </div>
        <div className="share-kit-field">
          <label htmlFor="kit-subline">Bajada / Call to action</label>
          <input id="kit-subline" maxLength={90} value={copyDraft.subline} onChange={e=>setCopyDraft(c=>({...c,subline:e.target.value}))} />
        </div>
        <div className="share-kit-mode" role="group" aria-label="Estilo de impresión">
          <button type="button" className={inkMode==='brand'?'button-primary':'button-secondary'} onClick={()=>setInkMode('brand')}>Color del comercio</button>
          <button type="button" className={inkMode==='print'?'button-primary':'button-secondary'} onClick={()=>setInkMode('print')}>Blanco (ahorro tinta)</button>
        </div>
      </div>

      <div className="share-kit-grid">
        <article className="share-kit-card">
          <h3>Hablador de mesa / Sticker de barra</h3>
          <p className="muted">Ideal para apoyar en mesas, apoyar en la barra o pegar en la entrada.</p>
          {tablePoster
            ? <><img className="share-poster-preview" src={tablePoster} alt={`Cartel imprimible de ${business.name}`} /><a className="button-primary" href={tablePoster} download={`${business.slug}-cartel-mesa.png`}>Descargar cartel de mesa</a></>
            : <p role="status">Generando plantilla de mesa…</p>}
        </article>

        {business.loyaltyEnabled&&(
          <article className="share-kit-card">
            <h3>Guía rápida para barra (Staff)</h3>
            <p className="muted">Pegala detrás de la barra para que cualquier bartender sume y entregue premios sin dudas.</p>
            {staffPoster
              ? <><img className="share-poster-preview" src={staffPoster} alt={`Guía rápida de barra para ${business.name}`} /><a className="button-primary" href={staffPoster} download={`${business.slug}-guia-barra.png`}>Descargar guía de barra</a></>
              : <p role="status">Generando guía de barra…</p>}
          </article>
        )}
      </div>
    </div>

    <p className="context-note">Para imprimirlo, conservá el borde y probá el QR con un celular antes de distribuirlo.</p>
    <Link className="text-link" to={businessPath(business.slug)}>Ver carta pública</Link>
  </section>
}
