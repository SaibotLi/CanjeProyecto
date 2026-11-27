import {useEffect,useRef,useState,type CSSProperties} from 'react'
import {useAuth} from '../auth/authContext'
import {useAuthority} from '../authority/authorityContext'
import {adminMessage} from '../admin/adminData'
import {MenuItemCard} from '../menu/components/MenuItemCard'
import type {MenuItem} from '../menu/types'
import type {Business} from './businessData'
import {cardPalettes,cardPaletteStyle,isCardPalette,type CardPalette} from './cardPalettes'
import {saveCardPalette} from './cardPaletteData'

export function CardPaletteEditor({business,item,currencyPerPoint,pointsEnabled,onClose,onSaved}:{business:Business;item?:MenuItem;currencyPerPoint:number;pointsEnabled:boolean;onClose:()=>void;onSaved:(palette:CardPalette)=>void}){
  const auth=useAuth(),authority=useAuthority(),dialog=useRef<HTMLDialogElement>(null)
  const [selected,setSelected]=useState<CardPalette>(isCardPalette(business.presentation.card_palette)?business.presentation.card_palette:'original')
  const [busy,setBusy]=useState(false),[error,setError]=useState('')
  const saving=useRef(false),mounted=useRef(false)
  useEffect(()=>{mounted.current=true;const element=dialog.current;element?.showModal();return()=>{mounted.current=false;element?.close()}},[])
  async function save(){
    if(saving.current)return
    saving.current=true;setBusy(true);setError('')
    try{
      const confirmed=await saveCardPalette(auth.store,authority.store,business.id,selected)
      if(mounted.current){onSaved(confirmed);onClose()}
    }catch(cause){if(mounted.current)setError(adminMessage(cause))}
    finally{saving.current=false;if(mounted.current)setBusy(false)}
  }
  return <dialog className="card-palette-dialog" ref={dialog} aria-labelledby="card-palette-title" aria-describedby="card-palette-help" onCancel={event=>{event.preventDefault();if(!saving.current)onClose()}}>
    <form onSubmit={event=>{event.preventDefault();void save()}}>
      <h2 id="card-palette-title">Paleta de las tarjetas</h2>
      <p id="card-palette-help">Se aplica a todas las tarjetas de <strong>{business.name}</strong>. Elegí una combinación y revisá la vista previa. Los puntos conservan su estilo.</p>
      <fieldset disabled={busy} className="card-palette-options"><legend>Combinaciones de colores</legend>
        {cardPalettes.map(palette=><label className="card-palette-option" key={palette.id}>
          <input type="radio" name="card-palette" value={palette.id} checked={selected===palette.id} onChange={()=>setSelected(palette.id)}/>
          <span className="card-palette-swatch" style={cardPaletteStyle(palette.id)} aria-hidden="true"><span/><span/></span>
          <span><strong>{palette.name}</strong><small>{palette.description}</small></span>
        </label>)}
      </fieldset>
      <div className="card-palette-preview" style={{'--card-surface':'var(--color-surface)','--card-media':'var(--color-surface-elevated)','--card-text':'var(--color-text)','--card-muted':'var(--color-text-muted)','--card-border':'var(--color-border)',...cardPaletteStyle(selected)} as CSSProperties}>
        <p>Vista previa · sin cambios hasta guardar</p>
        <MenuItemCard item={item??{businessId:business.id,displayOrder:0,id:'palette-preview',categoryId:'preview',name:'Producto de tu carta',description:'Así se verán el fondo, el texto y la imagen.',price:3500,isAvailable:true,isFeatured:false,imagePresentation:'cutout'}} currencyPerPoint={currencyPerPoint} pointsEnabled={pointsEnabled}/>
      </div>
      {error&&<p className="card-palette-error" role="alert">{error}</p>}
      <div className="card-palette-actions"><button type="button" className="button-secondary" disabled={busy} onClick={onClose}>Cancelar</button><button type="submit" className="button-primary" disabled={busy}>{busy?'Guardando…':'Guardar en todas las tarjetas'}</button></div>
    </form>
  </dialog>
}
