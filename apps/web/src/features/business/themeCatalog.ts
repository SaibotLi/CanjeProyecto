import {isCardPalette, type CardPalette} from './cardPalettes'

export const themeTemplates = [
  {id: 'night', name: 'Noche Carbón', description: 'Negro azulado clásico · bares y pubs', bg: '#090d12', surface: '#10161d'},
  {id: 'obsidian', name: 'Negro Club', description: 'Negro profundo OLED · boliches y autor', bg: '#060709', surface: '#121419'},
  {id: 'forest', name: 'Bosque Profundo', description: 'Verde oscuro · cervecerías y patios', bg: '#071713', surface: '#102720'},
  {id: 'wine', name: 'Borgoña', description: 'Vino oscuro · vinotecas y resto-bares', bg: '#190c13', surface: '#2b1722'},
  {id: 'ocean', name: 'Marino Nocturno', description: 'Azul noche · bares modernos y terrazas', bg: '#091321', surface: '#122237'},
  {id: 'warm', name: 'Madera / Café', description: 'Marrón cálido · burgers y parrillas', bg: '#1b1714', surface: '#27201b'},
  {id: 'light', name: 'Papel Crema Claro', description: 'Claro limpio · cafés de día y heladerías', bg: '#f7f5f0', surface: '#ffffff'},
  {id: 'mist', name: 'Gris Nórdico', description: 'Gris Nórdico', bg: '#eef1f4', surface: '#ffffff'},
  {id: 'sage', name: 'Salvia Suave', description: 'Salvia Suave', bg: '#edf3ee', surface: '#ffffff'},
  {id: 'sand', name: 'Arena / Papel Café', description: 'Arena / Papel Café', bg: '#f6efe4', surface: '#fffaf2'},
  {id: 'blush', name: 'Rosa Empolvado', description: 'Rosa Empolvado', bg: '#f9eff2', surface: '#ffffff'},
  {id: 'midnight', name: 'Índigo Nocturno', description: 'Índigo Nocturno', bg: '#0c0b1d', surface: '#161430'},
  {id: 'espresso', name: 'Espresso Tostado', description: 'Espresso Tostado', bg: '#140f0c', surface: '#211914'},
  {id: 'carbon', name: 'Negro Puro', description: 'Negro Puro', bg: '#050506', surface: '#111215'},
] as const
export type ThemeTemplate = typeof themeTemplates[number]['id']
export const isThemeTemplate = (v: unknown): v is ThemeTemplate => themeTemplates.some(t => t.id === v)

export const isLightTemplate = (v: unknown) => ['light','mist','sage','sand','blush'].includes(String(v))
export const themeRadii = ['soft','editorial','pill'] as const
export const themeBackdrops = ['solid','glow'] as const
export const isThemeRadius = (v: unknown): v is typeof themeRadii[number] => themeRadii.some(x=>x===v)
export const isThemeBackdrop = (v: unknown): v is typeof themeBackdrops[number] => themeBackdrops.some(x=>x===v)
export const themeAccents = [
  {id: 'amber', name: 'Amarillo Valhalla', dark: '#f4c900', light: '#8a5e00'},
  {id: 'teal', name: 'Esmeralda', dark: '#4fd1b5', light: '#006e59'},
  {id: 'rose', name: 'Frambuesa', dark: '#f47299', light: '#a3224f'},
  {id: 'blue', name: 'Azul Eléctrico', dark: '#6ea8fe', light: '#1d56a5'},
  {id: 'terracotta', name: 'Brasa Terracota', dark: '#f9734b', light: '#b83b18'},
  {id: 'lime', name: 'Lima Cítrico', dark: '#a3e635', light: '#3f6212'},
  {id: 'violet', name: 'Violeta', dark: '#b6a1ff', light: '#6335a8'},
  {id: 'emerald', name: 'Esmeralda', dark: '#58e0aa', light: '#006c49'},
  {id: 'crimson', name: 'Carmesí / Vermouth', dark: '#ff829c', light: '#a41940'},
  {id: 'gold', name: 'Oro', dark: '#f5ce65', light: '#795000'},
] as const
export type ThemeAccent = typeof themeAccents[number]['id']
export const isThemeAccent = (v: unknown): v is ThemeAccent => themeAccents.some(a => a.id === v)

export const themeTextTones = [
  {id: 'auto', name: 'Equilibrado', description: 'Tono natural del fondo elegido.'},
  {id: 'crisp', name: 'Alto contraste', description: 'Blanco puro / negro intenso para máxima lectura.'},
  {id: 'warm', name: 'Cálido', description: 'Crema suave / sepia artesanal.'},
] as const
export type ThemeTextTone = typeof themeTextTones[number]['id']
export const isThemeTextTone = (v: unknown): v is ThemeTextTone => themeTextTones.some(t => t.id === v)

export const themeFonts = [
  {id: 'industrial', name: 'Industrial', description: 'Oswald + Inter · nocturna y con fuerza', displayFamily: "'Oswald Variable', 'Oswald', system-ui, sans-serif"},
  {id: 'modern', name: 'Moderna', description: 'Plus Jakarta Sans + Inter · limpia y actual', displayFamily: "'Plus Jakarta Sans Variable', 'Plus Jakarta Sans', system-ui, sans-serif"},
  {id: 'editorial', name: 'Editorial / Resto', description: 'Playfair Display + Inter · serif elegante', displayFamily: "'Playfair Display Variable', 'Playfair Display', Georgia, serif"},
  {id: 'bold', name: 'Urbana / Street', description: 'Space Grotesk + Inter · cervecerías y burgers', displayFamily: "'Space Grotesk Variable', 'Space Grotesk', system-ui, sans-serif"},
] as const
export type ThemeFont = typeof themeFonts[number]['id']
export const isThemeFont = (v: unknown): v is ThemeFont => themeFonts.some(f => f.id === v)

export const productLayouts = ['vertical', 'horizontal'] as const
export type ProductLayout = typeof productLayouts[number]
export const isProductLayout = (value: unknown): value is ProductLayout => value === 'vertical' || value === 'horizontal'

export type BusinessThemeValues = {
  product_layout?: ProductLayout
  template: ThemeTemplate
  accent: ThemeAccent
  card_palette: CardPalette
  font_preset: ThemeFont
  text_tone: ThemeTextTone
  radius?: typeof themeRadii[number]
  backdrop?: typeof themeBackdrops[number]
}

export const themePresets: readonly {id: string; name: string; subtitle: string; values: BusinessThemeValues}[] = [
  {
    id: 'valhalla',
    name: 'Valhalla Nocturno',
    subtitle: 'Carbón · Amarillo · Industrial',
    values: {template: 'night', accent: 'amber', card_palette: 'original', font_preset: 'industrial', text_tone: 'auto', radius: 'soft', backdrop: 'solid'},
  },
  {
    id: 'brewery',
    name: 'Cervecería Bosque',
    subtitle: 'Bosque · Lima · Urbana',
    values: {template: 'forest', accent: 'lime', card_palette: 'forest', font_preset: 'bold', text_tone: 'crisp', radius: 'soft', backdrop: 'solid'},
  },
  {
    id: 'winebar',
    name: 'Vinoteca Borgoña',
    subtitle: 'Borgoña · Frambuesa · Editorial',
    values: {template: 'wine', accent: 'rose', card_palette: 'wine', font_preset: 'editorial', text_tone: 'warm', radius: 'soft', backdrop: 'solid'},
  },
  {
    id: 'daycafe',
    name: 'Café Claro',
    subtitle: 'Crema · Brasa · Moderna',
    values: {template: 'light', accent: 'terracotta', card_palette: 'sand', font_preset: 'modern', text_tone: 'warm', radius: 'soft', backdrop: 'solid'},
  },
  {id:'valhalla-classic', name:'Valhalla Clásico', subtitle:'light · terracotta · modern', values:{template:'light',accent:'terracotta',font_preset:'modern',text_tone:'auto',radius:'soft',backdrop:'solid',card_palette:'sand'}},
  {id:'bar-night', name:'Noche de Barra', subtitle:'midnight · amber · bold', values:{template:'midnight',accent:'amber',font_preset:'bold',text_tone:'auto',radius:'soft',backdrop:'glow',card_palette:'night'}},
  {id:'specialty', name:'Cafetería de Especialidad', subtitle:'sand · terracotta · editorial', values:{template:'sand',accent:'terracotta',font_preset:'editorial',text_tone:'warm',radius:'soft',backdrop:'solid',card_palette:'sand'}},
  {id:'nordic', name:'Nórdico Minimal', subtitle:'mist · blue · modern', values:{template:'mist',accent:'blue',font_preset:'modern',text_tone:'auto',radius:'editorial',backdrop:'solid',card_palette:'original'}},
  {id:'garden', name:'Jardín & Patio', subtitle:'sage · emerald · modern', values:{template:'sage',accent:'emerald',font_preset:'modern',text_tone:'auto',radius:'pill',backdrop:'solid',card_palette:'sage'}},
  {id:'brunch', name:'Pastelería / Brunch', subtitle:'blush · crimson · editorial', values:{template:'blush',accent:'crimson',font_preset:'editorial',text_tone:'auto',radius:'soft',backdrop:'solid',card_palette:'original'}},
  {id:'after', name:'After / Coctelería', subtitle:'carbon · violet · bold', values:{template:'carbon',accent:'violet',font_preset:'bold',text_tone:'auto',radius:'soft',backdrop:'glow',card_palette:'slate'}},
  {id:'tavern', name:'Taberna Espresso', subtitle:'espresso · gold · industrial', values:{template:'espresso',accent:'gold',font_preset:'industrial',text_tone:'warm',radius:'soft',backdrop:'solid',card_palette:'espresso'}},
]

export function normalizeBusinessTheme(source: {
  template?: unknown
  accent?: unknown
  card_palette?: unknown
  font_preset?: unknown
  text_tone?: unknown
  radius?: unknown
  product_layout?: unknown
  backdrop?: unknown
}): BusinessThemeValues {
  return {
    template: isThemeTemplate(source.template) ? source.template : 'night',
    accent: isThemeAccent(source.accent) ? source.accent : 'amber',
    card_palette: isCardPalette(source.card_palette) ? source.card_palette : 'original',
    font_preset: isThemeFont(source.font_preset) ? source.font_preset : 'industrial',
    text_tone: isThemeTextTone(source.text_tone) ? source.text_tone : 'auto',
    radius: isThemeRadius(source.radius) ? source.radius : 'soft',
    product_layout: isProductLayout(source.product_layout) ? source.product_layout : 'vertical',
    backdrop: isThemeBackdrop(source.backdrop) ? source.backdrop : 'solid',
  }
}
