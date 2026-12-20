import { platformBrand } from '../config/platform'
import { commercialText, type CommercialLanguage } from './locale'
// Public commercial configuration. No credentials, tenant authority or billing rules.
export const marketing = {
  brand: platformBrand.name,
  origin: 'https://www.cards.com.ar',
  indexable: true, // The approved production domain is the canonical origin.
  whatsapp: '5493455436036',
  email: '',
  prices: { menu: 15000, loyalty: 35000 },
  associated: [
    {
      name: 'Valhalla Space',
      path: '/valhalla-space',
      label: 'Comercio en la plataforma',
    },
  ],
} as const

export const commercialPaths = [
  '/',
  '/planes/carta-digital',
  '/planes/fidelizacion',
  '/contacto',
  '/privacidad',
] as const
export type CommercialPath = (typeof commercialPaths)[number]
export type Plan = 'menu' | 'loyalty' | 'demo'
export function commercialPath(path: string): CommercialPath | null {
  const clean = path.replace(/\/$/, '') || '/'
  return commercialPaths.find((value) => value === clean) ?? null
}
export function contactLink(
  plan: Plan,
  config: { whatsapp: string; email: string } = marketing,
  language: CommercialLanguage = 'es',
): string | null {
  const topic =
    plan === 'menu'
      ? 'Carta Digital'
      : plan === 'loyalty'
        ? 'Carta + Fidelización'
        : 'conocer Cards'
  const message = language === 'en'
    ? `Hi, I’m interested in ${commercialText(language)(topic)}. My business is ____ in ____. Can we schedule a demo?`
    : `Hola, me interesa ${topic}. Mi comercio es ____, de ____. ¿Podemos coordinar una presentación?`
  if (/^[1-9][0-9]{7,14}$/.test(config.whatsapp))
    return `https://wa.me/${config.whatsapp}?text=${encodeURIComponent(message)}`
  if (/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(config.email))
    return `mailto:${config.email}?subject=${encodeURIComponent(language === 'en' ? `Cards inquiry: ${commercialText(language)(topic)}` : `Consulta ${topic}`)}&body=${encodeURIComponent(message)}`
  return null
}
export const money = (amount: number, language: CommercialLanguage = 'es') =>
  new Intl.NumberFormat(language === 'en' ? 'en' : 'es-AR', { maximumFractionDigits: 0 }).format(amount)

export function pageMetadata(path: CommercialPath, language: CommercialLanguage = 'es') {
  const data = {
    '/': [
      'Carta digital QR y puntos para tu comercio',
      'Actualizá productos y precios desde el celular. Carta con QR, puntos, premios y logros para tu comercio. Conocé Cards y coordiná una presentación.',
    ],
    '/planes/carta-digital': [
      'Carta digital QR para bares y cafeterías',
      'Tu carta con productos, fotos, precios y QR propio. Administración desde el celular y acceso sin registro para tus clientes. Alta asistida.',
    ],
    '/planes/fidelizacion': [
      'Puntos por consumos para tu comercio',
      'Sumá puntos por consumos, premios canjeables, logros y métricas a tu carta digital. Operadores autorizados, comprobantes QR e historial sin integrar tu caja.',
    ],
    '/contacto': [
      'Coordiná una presentación',
      'Contanos qué comercio tenés y de qué localidad sos. Conocé la carta digital y la modalidad con fidelización en una presentación personalizada.',
    ],
    '/privacidad': [
      'Privacidad de la web comercial',
      'Qué datos utiliza esta web comercial y cómo funciona el contacto por WhatsApp. Sin seguimiento publicitario ni formularios que guarden consultas.',
    ],
  } as const
  const [title, description] = data[path]
  return { title: `${commercialText(language)(title)} · ${marketing.brand}`, description }
}
