import type {CSSProperties} from 'react'

export const cardPalettes = [
  {id:'original',name:'Estilo del comercio',description:'Conserva los colores del tema actual.'},
  {id:'night',name:'Noche',description:'Azul carbón y pizarra.',surface:'#10161d',media:'#243241',text:'#f5f3ec',muted:'#b8c3cf',border:'#45566a'},
  {id:'forest',name:'Bosque',description:'Verde profundo y salvia.',surface:'#102720',media:'#294d40',text:'#f2f8f2',muted:'#bfd1c5',border:'#527260'},
  {id:'wine',name:'Borgoña',description:'Vino oscuro y ciruela.',surface:'#2b1722',media:'#513044',text:'#fff3f7',muted:'#dbc0cd',border:'#795268'},
  {id:'ocean',name:'Marino',description:'Azul noche y azul acero.',surface:'#122237',media:'#294966',text:'#f0f6ff',muted:'#bed0e3',border:'#577590'},
  {id:'sand',name:'Arena',description:'Crema y arena cálida.',surface:'#fff5e6',media:'#e4d0b1',text:'#34261b',muted:'#68513c',border:'#b59a75'},
  {id:'sage',name:'Salvia',description:'Verde suave y fresco.',surface:'#f0f6ef',media:'#dce8de',text:'#16241a',muted:'#405846',border:'#a4b8a7'},
  {id:'espresso',name:'Espresso',description:'Café tostado.',surface:'#211914',media:'#392a21',text:'#faf0e6',muted:'#d1b9a5',border:'#80604b'},
  {id:'slate',name:'Grafito',description:'Gris nocturno.',surface:'#20252c',media:'#353e48',text:'#f7f9fc',muted:'#c5cbd4',border:'#697785'},
] as const
export type CardPalette = typeof cardPalettes[number]['id']
export function isCardPalette(value:unknown):value is CardPalette{return cardPalettes.some(p=>p.id===value)}
export function cardPaletteStyle(value:unknown):CSSProperties{
  const palette=cardPalettes.find(p=>p.id===value)
  if(!palette||!('surface' in palette))return {'--card-surface':'var(--color-surface)','--card-media':'var(--color-surface-elevated)','--card-text':'var(--color-text)','--card-muted':'var(--color-text-muted)','--card-border':'var(--color-border)'} as CSSProperties
  const pointsTone=(palette.id==='sand'||palette.id==='sage')?'light':'dark'
  return {'--card-surface':palette.surface,'--card-media':palette.media,'--card-text':palette.text,'--card-muted':palette.muted,'--card-border':palette.border,'--card-points-bg':`var(--points-${pointsTone}-bg)`,'--card-points-ink':`var(--points-${pointsTone}-ink)`,'--card-points-border':`var(--points-${pointsTone}-border)`} as CSSProperties
}
