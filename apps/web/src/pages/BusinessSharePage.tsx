import {useEffect,useState} from 'react'
import {useAuth} from '../features/auth/authContext'
import {publicMenuImageUrl} from '../features/menu/publicMenu'
import {legacyBusinessSlug} from '../config/platform'
import valhallaPoster from '../assets/brand/valhalla/valhalla-table-poster.webp'
import legacyLogo from '../assets/brand/valhalla/valhalla-logo-header.webp'
import {marketing} from '../marketing/config'
import {useBusiness} from '../features/business/businessContext'
import {businessPath,publicBusinessUrl} from '../features/business/businessRoutes'
import {
  defaultShareKitCopy,
  renderStaffPosterDataUrl,
  renderTablePosterDataUrl,
  type PosterInkMode,
} from '../features/business/shareKit'

export function BusinessSharePage(){
  const {business}=useBusiness()
  return <BusinessShareKit key={business.id} />
}

function BusinessShareKit(){
  const {business}=useBusiness(),url=publicBusinessUrl(business.slug,marketing.origin)
  const auth=useAuth()
  const artworkUrl=business.slug===legacyBusinessSlug ? valhallaPoster : undefined
  const logoPath=business.presentation.logo_path
  const logoUrl=logoPath ? publicMenuImageUrl(auth.store.getClient(),logoPath) : business.slug===legacyBusinessSlug ? legacyLogo : undefined
  const operarUrl=new URL(businessPath(business.slug,'operar'),url).href
  const canShare=business.isActive && business.isPublished
  const [qr,setQr]=useState(''),[operarQr,setOperarQr]=useState('')
  const [tablePoster,setTablePoster]=useState(''),[staffPoster,setStaffPoster]=useState('')
  const [inkMode,setInkMode]=useState<PosterInkMode>('brand')
  const [copyDraft,setCopyDraft]=useState(()=>defaultShareKitCopy(business))
  const [error,setError]=useState(false),[copied,setCopied]=useState(false)

  const [exporting,setExporting]=useState(false)
  const [sheetError,setSheetError]=useState(false)
  const [whatsappPoster,setWhatsappPoster]=useState('')

  async function downloadSheet(){
    if (!tablePoster || !canShare || exporting) return
    setExporting(true)
    setSheetError(false)
    try {
      const {renderPrintSheet}=await import('../features/business/shareSheet')
      const poster=await renderTablePosterDataUrl({business,url,qrDataUrl:qr,copy:copyDraft,inkMode,logoUrl,artworkUrl})
      const objectUrl=URL.createObjectURL(await renderPrintSheet(poster))
      const download=document.createElement('a')
      download.href=objectUrl
      download.download=`${business.slug}-carteles-a4.pdf`
      download.click()
      window.setTimeout(()=>URL.revokeObjectURL(objectUrl),30_000)
    } catch {
      setSheetError(true)
    } finally {
      setExporting(false)
    }
  }

  const copy=async()=>{try{await navigator.clipboard.writeText(url);setCopied(true)}catch{setError(true)}}

  useEffect(()=>{
    let active=true
    void import('qrcode').then(async m=>{
      const [publicData,staffData]=await Promise.all([
        canShare ? m.default.toDataURL(url,{width:640,margin:4,errorCorrectionLevel:'M',color:{dark:'#000000',light:'#ffffff'}}) : Promise.resolve(''),
        business.loyaltyEnabled
          ? m.default.toDataURL(operarUrl,{width:512,margin:4,errorCorrectionLevel:'M',color:{dark:'#000000',light:'#ffffff'}})
          : Promise.resolve(''),
      ])
      if(active){setQr(publicData);setOperarQr(staffData)}
    }).catch(()=>{if(active)setError(true)})
    return()=>{active=false}
  },[url,operarUrl,business.loyaltyEnabled,canShare])

  useEffect(()=>{
    if(!qr || !canShare)return
    let active=true
    void renderTablePosterDataUrl({business,url,qrDataUrl:qr,copy:copyDraft,inkMode,logoUrl,artworkUrl})
      .then(data=>{if(active)setTablePoster(data)})
      .catch(()=>{if(active)setError(true)})
    return()=>{active=false}
  },[business,url,qr,copyDraft,inkMode,canShare,logoUrl,artworkUrl])

  useEffect(()=>{
    if(!qr || !canShare)return
    let active=true
    void renderTablePosterDataUrl({business,url,qrDataUrl:qr,inkMode:'brand',logoUrl,artworkUrl,copy:artworkUrl ? defaultShareKitCopy(business) : {
      headline:'CARTA DIGITAL',
      subline:'',
      footerCta:'Escaneá para ver la carta',
    }}).then(data=>{if(active)setWhatsappPoster(data)})
      .catch(()=>{if(active)setError(true)})
    return()=>{active=false}
  },[business,url,qr,canShare,logoUrl,artworkUrl])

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
    {business.isActive && !business.isPublished && <p role="status">La carta está en borrador. Pedile al administrador de Cards que la publique para descargar el kit.</p>}
    {canShare && <>
    <p className="business-link"><a className="text-link" href={url} target="_blank" rel="noopener noreferrer">{url}</a></p>
    <div className="share-actions-row">
      <button className="button-secondary" type="button" onClick={()=>{void copy()}}>{copied?'Enlace copiado':'Copiar enlace'}</button>
      {qr&&<a className="button-secondary" href={qr} download={`${business.slug}-carta-qr.png`}>Descargar QR simple</a>}
    </div>
    </>}
    {error&&<p role="alert">Si no pudiste copiar o descargar, seleccioná el enlace y compartilo.</p>}

    <div className="share-kit-section">
      <h2>Kit imprimible para mesas y barra</h2>
      <p className="muted">Generado automáticamente para <strong>{business.name}</strong>. Descargalo en alta resolución para imprimir habladores, stickers o enviarlo a imprenta.</p>

      {canShare && <div className="share-kit-controls">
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
      </div>}

      <div className="share-kit-grid">
        {canShare && <article className="share-kit-card">
          <h3>Hablador de mesa / Sticker de barra</h3>
          <p className="muted">Ideal para apoyar en mesas, apoyar en la barra o pegar en la entrada.</p>
          {tablePoster
            ? <><img className="share-poster-preview" src={tablePoster} alt={`Cartel imprimible de ${business.name}`} /><a className="button-primary" href={tablePoster} download={`${business.slug}-cartel-mesa.png`}>Descargar cartel de mesa</a></>
            : <p role="status">Generando plantilla de mesa…</p>}
          <button className="button-secondary" type="button" disabled={!tablePoster || exporting} onClick={()=>{void downloadSheet()}}>{exporting ? "Preparando PDF…" : "Descargar A4 · 4 carteles"}</button>
          <p className="muted">Barra y mesas 1 a 3. Imprimí en A4 al 100 % y recortá por las líneas.</p>
          {sheetError && <p role="alert">No pudimos preparar el PDF. Volvé a intentar.</p>}
        </article>}

        {canShare && <article className="share-kit-card">
          <h3>Para compartir por WhatsApp</h3>
          <p className="muted">Mandá también el enlace para que puedan abrir la carta desde el mismo celular.</p>
          {whatsappPoster ? <a className="button-primary" href={whatsappPoster} download={`${business.slug}-whatsapp.png`}>Descargar PNG para WhatsApp</a> : <p role="status">Preparando imagen.</p>}
        </article>}

        {business.loyaltyEnabled&&(
          <article className="share-kit-card">
            <h3>Guía rápida para barra (Staff)</h3>
            <p className="muted">Guía para aceptar o rechazar pedidos, acreditar compras en barra y entregar premios.</p>
            {staffPoster
              ? <><img className="share-poster-preview" src={staffPoster} alt={`Guía rápida de barra para ${business.name}`} /><a className="button-primary" href={staffPoster} download={`${business.slug}-guia-barra.png`}>Descargar guía de barra</a></>
              : <p role="status">Generando guía de barra…</p>}
          </article>
        )}
      </div>
    </div>

    <p className="context-note">Para imprimirlo, conservá el borde y probá el QR con un celular antes de distribuirlo.</p>
    {canShare && <a className="text-link" href={url} target="_blank" rel="noopener noreferrer">Ver carta pública</a>}
  </section>
}
