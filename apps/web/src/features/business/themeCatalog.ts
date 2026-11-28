import type {CardPalette} from './cardPalettes'

export const themeTemplates = [
  {id: 'night', name: 'Noche Carbón', description: 'Negro azulado clásico · bares y pubs', bg: '#090d12', surface: '#10161d'},
  {id: 'obsidian', name: 'Negro Club', description: 'Negro profundo OLED · boliches y autor', bg: '#060709', surface: '#121419'},
  {id: 'forest', name: 'Bosque Profundo', description: 'Verde oscuro · cervecerías y patios', bg: '#071713', surface: '#102720'},
  {id: 'wine', name: 'Borgoña', description: 'Vino oscuro · vinotecas y resto-bares', bg: '#190c13', surface: '#2b1722'},
  {id: 'ocean', name: 'Marino Nocturno', description: 'Azul noche · bares modernos y terrazas', bg: '#091321', surface: '#122237'},
  {id: 'warm', name: 'Madera / Café', description: 'Marrón cálido · burgers y parrillas', bg: '#1b1714', surface: '#27201b'},
  {id: 'light', name: 'Papel Crema Claro', description: 'Claro limpio · cafés de día y heladerías', bg: '#f7f5f0', surface: '#ffffff'},
] as const
export type ThemeTemplate = typeof themeTemplates[number]['id']
export const isThemeTemplate = (v: unknown): v is ThemeTemplate => themeTemplates.some(t => t.id === v)

export const themeAccents = [
  {id: 'amber', name: 'Amarillo Valhalla', dark: '#f4c900', light: '#8a5e00'},
  {id: 'teal', name: 'Esmeralda', dark: '#4fd1b5', light: '#006e59'},
  {id: 'rose', name: 'Frambuesa', dark: '#f47299', light: '#a3224f'},
  {id: 'blue', name: 'Azul Eléctrico', dark: '#6ea8fe', light: '#1d56a5'},
  {id: 'terracotta', name: 'Brasa Terracota', dark: '#f9734b', light: '#b83b18'},
  {id: 'lime', name: 'Lima Cítrico', dark: '#a3e635', light: '#3f6212'},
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

export type BusinessThemeValues = {
  template: ThemeTemplate
  accent: ThemeAccent
  card_palette: CardPalette
  font_preset: ThemeFont
  text_tone: ThemeTextTone
}

export const themePresets: readonly {id: string; name: string; subtitle: string; values: BusinessThemeValues}[] = [
  {
    id: 'valhalla',
    name: 'Valhalla Nocturno',
    subtitle: 'Carbón · Amarillo · Industrial',
    values: {template: 'night', accent: 'amber', card_palette: 'original', font_preset: 'industrial', text_tone: 'auto'},
  },
  {
    id: 'brewery',
    name: 'Cervecería Bosque',
    subtitle: 'Bosque · Lima · Urbana',
    values: {template: 'forest', accent: 'lime', card_palette: 'forest', font_preset: 'bold', text_tone: 'crisp'},
  },
  {
    id: 'winebar',
    name: 'Vinoteca Borgoña',
    subtitle: 'Borgoña · Frambuesa · Editorial',
    values: {template: 'wine', accent: 'rose', card_palette: 'wine', font_preset: 'editorial', text_tone: 'warm'},
  },
  {
    id: 'daycafe',
    name: 'Café Claro',
    subtitle: 'Crema · Brasa · Moderna',
    values: {template: 'light', accent: 'terracotta', card_palette: 'sand', font_preset: 'modern', text_tone: 'warm'},
  },
]
