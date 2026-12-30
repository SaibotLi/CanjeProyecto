import {useCallback,useEffect,useMemo,useState,type ReactNode} from 'react'
import {Link,Outlet,useLocation,useParams} from 'react-router-dom'
import {useAuth} from '../auth/authContext'
import {AuthStatus} from '../auth/components/AuthStatus'
import {readBusiness,type Business} from './businessData'
import {BusinessContext} from './businessContext'
import {isBusinessSlug} from './businessRoutes'
import {cardPaletteStyle,type CardPalette} from './cardPalettes'
import {isThemeFont,isThemeRadius,isThemeBackdrop,isThemeTextTone,type BusinessThemeValues} from './themeCatalog'
import './business.css'
import {listenForVisibleRefresh} from '../../lib/visibleRefresh'

export function BusinessRoute(){const {businessSlug=''}=useParams();return <BusinessBoundary key={businessSlug} slug={businessSlug}><Outlet/></BusinessBoundary>}
function BusinessBoundary({slug,children}:{slug:string;children:ReactNode}){
  const auth=useAuth(),location=useLocation()
  const [state,setState]=useState<{business:Business|null;status:'loading'|'ready'|'missing'|'error';checking:boolean}>({business:null,status:'loading',checking:true})
  const [version,setVersion]=useState(0)
  const reload=useCallback(()=>setVersion(v=>v+1),[])
  const confirmCardPalette=useCallback((palette:CardPalette)=>{setState(s=>({...s,business:s.business?{...s.business,presentation:{...s.business.presentation,card_palette:palette}}:null}));reload()},[reload])
  const confirmTheme=useCallback((theme:BusinessThemeValues)=>{setState(s=>({...s,business:s.business?{...s.business,presentation:{...s.business.presentation,...theme}}:null}));reload()},[reload])
  const paletteStyle = useMemo(() => cardPaletteStyle(state.business?.presentation.card_palette), [state.business?.presentation.card_palette])
  const privateView=location.pathname.startsWith(`/${slug}/admin`)||location.pathname===`/${slug}/operar`||location.pathname===`/${slug}/points`
  const waitForAuth=privateView&&auth.initializing
  const privateRevision=privateView?auth.revision:undefined
  useEffect(()=>listenForVisibleRefresh(reload),[reload])
  useEffect(()=>{
    if(!isBusinessSlug(slug)||waitForAuth)return
    const controller=new AbortController()
    void Promise.resolve().then(async()=>{
      if(controller.signal.aborted)return
      setState(s=>({...s,checking:true}))
      try{
        const data=await readBusiness(auth.store.getClient(),slug,AbortSignal.any([controller.signal,AbortSignal.timeout(15000)]))
        if(!controller.signal.aborted)setState({business:data,status:data?'ready':'missing',checking:false})
      }catch{if(!controller.signal.aborted)setState(s=>({...s,status:'error',checking:false}))}
    })
    return()=>controller.abort()
  },[auth.store,waitForAuth,privateRevision,slug,version])
  if(!isBusinessSlug(slug)||state.status==='missing')return <section className="auth-panel"><h1>Comercio no disponible</h1><p>Revisá el enlace. El comercio puede estar inactivo.</p><Link to="/">Volver al inicio</Link></section>
  if(!state.business)return <section className="auth-panel">{state.status==='error'?<><AuthStatus error message="No pudimos cargar el comercio. Revisá tu conexión."/><button className="button-secondary" onClick={reload}>Reintentar</button></>:<AuthStatus message="Abriendo el comercio…"/>}</section>
  const business=state.business
  if((!business.isActive||!business.isPublished)&&!privateView)return <section className="auth-panel"><h1>Comercio no disponible</h1><p>La carta no está publicada en este momento.</p><Link to="/">Volver al inicio</Link></section>
  const fontPreset = isThemeFont(business.presentation.font_preset) ? business.presentation.font_preset : 'industrial'
  const textTone = isThemeTextTone(business.presentation.text_tone) ? business.presentation.text_tone : 'auto'
  return <BusinessContext.Provider value={{business,checking:state.checking,refreshError:state.status==='error',reload,confirmCardPalette,confirmTheme}}>
    <div className="business-theme" data-template={business.presentation.template} data-accent={business.presentation.accent} data-font={fontPreset} data-text-tone={textTone} data-radius={isThemeRadius(business.presentation.radius) ? business.presentation.radius : 'soft'} data-backdrop={isThemeBackdrop(business.presentation.backdrop) ? business.presentation.backdrop : 'solid'} style={paletteStyle}>
      {state.status==='error'&&<p className="business-warning" role="alert">No pudimos actualizar el comercio. Se muestra la última información confirmada. <button onClick={reload}>Reintentar</button></p>}
      {children}
    </div>
  </BusinessContext.Provider>
}
