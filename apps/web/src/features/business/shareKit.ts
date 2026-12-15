import type {Business} from './businessData'
import {legacyBusinessSlug, platformBrand} from '../../config/platform'
import {isThemeAccent, isThemeTemplate, isLightTemplate, themeAccents, themeTemplates} from './themeCatalog'

export type PosterInkMode = 'brand' | 'print'

export type ShareKitCopy = {
  headline: string
  subline: string
  footerCta: string
}

export function defaultShareKitCopy(business: Pick<Business, 'loyaltyEnabled'> & Partial<Pick<Business, 'slug'>>): ShareKitCopy {
  if (business.slug === legacyBusinessSlug) {
    return {
      headline: 'CARTA DIGITAL',
      subline: business.loyaltyEnabled ? '¡SUMÁ PUNTOS Y CANJEÁ LOGROS!' : 'CONSULTÁ LA CARTA CON TU CELULAR',
      footerCta: 'ESCANEÁ EL QR',
    }
  }
  if (business.loyaltyEnabled) {
    return {
      headline: 'ESCANEÁ LA CARTA Y SUMÁ PUNTOS',
      subline: 'Consultá tu saldo y los premios disponibles',
      footerCta: 'Apuntá con tu cámara · Sin descargar apps',
    }
  }
  return {
    headline: 'ESCANEÁ PARA VER LA CARTA',
    subline: 'Precios, promos y recomendados actualizados al instante',
    footerCta: 'Apuntá con tu cámara · Sin descargar apps',
  }
}

export function resolvePosterColors(business: Pick<Business, 'presentation'>, inkMode: PosterInkMode) {
  const tplId = isThemeTemplate(business.presentation.template) ? business.presentation.template : 'night'
  const accId = isThemeAccent(business.presentation.accent) ? business.presentation.accent : 'amber'
  const tpl = themeTemplates.find(t => t.id === tplId) ?? themeTemplates[0]
  const acc = themeAccents.find(a => a.id === accId) ?? themeAccents[0]
  const lightTemplate = isLightTemplate(tpl.id)

  if (inkMode === 'print') {
    return {
      bg: '#ffffff',
      surface: '#f8fafc',
      border: '#cbd5e1',
      text: '#0f172a',
      muted: '#475569',
      accent: acc.light,
      onAccent: '#ffffff',
    }
  }
  return {
    bg: tpl.bg,
    surface: tpl.surface,
    border: lightTemplate ? 'rgba(15,23,42,0.14)' : 'rgba(255,255,255,0.16)',
    text: lightTemplate ? '#111827' : '#f8fafc',
    muted: lightTemplate ? '#4b5563' : '#cbd5e1',
    accent: lightTemplate ? acc.light : acc.dark,
    onAccent: lightTemplate ? '#ffffff' : '#0b0f14',
  }
}

function drawRoundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + w - r, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + r)
  ctx.lineTo(x + w, y + h - r)
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  ctx.lineTo(x + r, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - r)
  ctx.lineTo(x, y + r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.closePath()
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let current = ''
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate
    } else {
      if (current) lines.push(current)
      current = word
    }
  }
  if (current) lines.push(current)
  return lines
}

function loadImage(src: string, useCors = false): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    if (useCors) img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('No pudimos cargar la imagen para la plantilla.'))
    img.src = src
  })
}

async function renderValhallaPoster(artworkUrl: string, qr: HTMLImageElement, copy: ShareKitCopy): Promise<string> {
  const artwork = await loadImage(artworkUrl)
  const canvas = document.createElement('canvas')
  canvas.width = artwork.naturalWidth
  canvas.height = artwork.naturalHeight
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas no disponible')
  ctx.drawImage(artwork, 0, 0)

  // Cover the original QR completely with the current public link and its quiet zone.
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(393, 711, 626, 618)
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(qr, 398, 712, 616, 616)
  ctx.imageSmoothingEnabled = true

  const bands = [
    {text: copy.headline, original: 'CARTA DIGITAL', x: 170, y: 402, width: 1108, height: 198, fontSize: 112},
    {text: copy.footerCta, original: 'ESCANEÁ EL QR', x: 170, y: 1424, width: 1108, height: 176, fontSize: 88},
    {text: copy.subline, original: '¡SUMÁ PUNTOS Y CANJEÁ LOGROS!', x: 64, y: 1720, width: 1320, height: 138, fontSize: 68},
  ]
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const {text, original, x, y, width, height, fontSize} of bands) {
    if (text === original) continue
    ctx.fillStyle = '#17110c'
    ctx.fillRect(x, y, width, height)
    ctx.fillStyle = '#f4d38e'
    ctx.font = `800 ${fontSize}px "Oswald Variable", Impact, system-ui, sans-serif`
    ctx.fillText(text, canvas.width / 2, y + height / 2, width - 48)
  }
  return canvas.toDataURL('image/png')
}

export async function renderTablePosterDataUrl(params: {
  business: Business
  url: string
  qrDataUrl: string
  copy: ShareKitCopy
  inkMode: PosterInkMode
  logoUrl?: string
  artworkUrl?: string
}): Promise<string> {
  const {business, url, qrDataUrl, copy, inkMode, logoUrl, artworkUrl} = params
  const qrImg = await loadImage(qrDataUrl)
  if (artworkUrl && inkMode === 'brand') return renderValhallaPoster(artworkUrl, qrImg, copy)
  const colors = resolvePosterColors(business, inkMode)
  const logo = logoUrl ? await loadImage(logoUrl, true).catch(() => null) : null

  const W = 1080
  const H = 1520
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas no disponible')

  // Background
  ctx.fillStyle = colors.bg
  ctx.fillRect(0, 0, W, H)

  // Outer frame
  drawRoundedRect(ctx, 44, 44, W - 88, H - 88, 42)
  ctx.fillStyle = colors.surface
  ctx.fill()
  ctx.lineWidth = 4
  ctx.strokeStyle = colors.border
  ctx.stroke()

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const name = business.name.trim().toUpperCase()
  ctx.font = '700 32px Inter, system-ui, sans-serif'
  if (logo) {
    const scale = Math.min(210 / logo.naturalWidth, 98 / logo.naturalHeight)
    const width = logo.naturalWidth * scale
    const height = logo.naturalHeight * scale
    ctx.drawImage(logo, (W - width) / 2, 68 + (98 - height) / 2, width, height)
    ctx.fillStyle = colors.text
    ctx.fillText(name, W / 2, 199, W - 200)
  } else {
    const pillW = Math.min(W - 180, ctx.measureText(name).width + 92)
    drawRoundedRect(ctx, (W - pillW) / 2, 108, pillW, 66, 33)
    ctx.fillStyle = colors.accent
    ctx.fill()
    ctx.fillStyle = colors.onAccent
    ctx.fillText(name, W / 2, 142, pillW - 44)
  }

  // Headline
  ctx.fillStyle = colors.text
  ctx.font = '800 66px Oswald, Impact, system-ui, sans-serif'
  const headLines = wrapLines(ctx, copy.headline, W - 200).slice(0, 3)
  let y = 264
  for (const line of headLines) {
    ctx.fillText(line, W / 2, y, W - 200)
    y += 68
  }

  // Subline
  ctx.fillStyle = colors.muted
  ctx.font = '600 31px Inter, system-ui, sans-serif'
  const subLines = wrapLines(ctx, copy.subline, W - 210).slice(0, 2)
  y += 4
  for (const line of subLines) {
    ctx.fillText(line, W / 2, y, W - 210)
    y += 36
  }

  // QR white card
  const qrBoxSize = 620
  const qrX = (W - qrBoxSize) / 2
  const qrY = 535
  drawRoundedRect(ctx, qrX, qrY, qrBoxSize, qrBoxSize, 36)
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.lineWidth = 6
  ctx.strokeStyle = colors.accent
  ctx.stroke()
  ctx.drawImage(qrImg, qrX + 42, qrY + 42, qrBoxSize - 84, qrBoxSize - 84)

  // CTA Pill below QR
  ctx.fillStyle = colors.text
  ctx.font = '700 32px Inter, system-ui, sans-serif'
  ctx.fillText(copy.footerCta, W / 2, 1245, W - 160)

  // URL strip
  const cleanUrl = url.replace(/^https?:\/\//, '')
  drawRoundedRect(ctx, 130, 1305, W - 260, 74, 20)
  ctx.fillStyle = colors.bg
  ctx.fill()
  ctx.lineWidth = 2
  ctx.strokeStyle = colors.border
  ctx.stroke()
  ctx.fillStyle = colors.accent
  ctx.font = '700 28px Inter, system-ui, sans-serif'
  ctx.fillText(cleanUrl, W / 2, 1343, W - 300)

  // Subtle footer
  ctx.fillStyle = colors.muted
  ctx.font = '500 22px Inter, system-ui, sans-serif'
  ctx.fillText(`Carta Digital QR · ${platformBrand.name}`, W / 2, 1434)

  return canvas.toDataURL('image/png')
}

export async function renderStaffPosterDataUrl(params: {
  business: Business
  operarUrl: string
  operarQrDataUrl: string
}): Promise<string> {
  const {business, operarUrl, operarQrDataUrl} = params
  const qrImg = await loadImage(operarQrDataUrl)
  const valhalla = business.slug === legacyBusinessSlug
  const dark = valhalla ? '#211911' : '#0f172a'
  const accent = valhalla ? '#f4cc7f' : '#f4c900'

  const W = 1080
  const H = 1520
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas no disponible')

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, W, H)

  drawRoundedRect(ctx, 40, 40, W - 80, H - 80, 36)
  ctx.fillStyle = '#f8fafc'
  ctx.fill()
  ctx.lineWidth = 4
  ctx.strokeStyle = '#cbd5e1'
  ctx.stroke()

  drawRoundedRect(ctx, 76, 76, W - 152, 150, 24)
  ctx.fillStyle = dark
  ctx.fill()
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = accent
  ctx.font = '700 26px Inter, system-ui, sans-serif'
  ctx.fillText(`GUÍA DE BARRA · ${business.name.toUpperCase()}`, 112, 124, W - 224)
  ctx.fillStyle = '#ffffff'
  ctx.font = '800 48px "Oswald Variable", Impact, system-ui, sans-serif'
  ctx.fillText('PEDIDOS, PUNTOS Y PREMIOS', 112, 176, W - 224)

  const steps = [
    ['Revisá el pedido', 'Si los pedidos están habilitados, el cliente envía su solicitud desde la carta. Abrí la bandeja y verificá el nombre, los productos, el total y la mesa si figura.'],
    ['Aceptá o rechazá', 'Confirmá el pago y tocá «Aceptar pago y acreditar». Los puntos se suman automáticamente. Si el pedido no corresponde, tocá «Rechazar».'],
    ['Acreditá en barra', 'Para una compra sin solicitud, cargá el importe en Operar. Mostrale al cliente el QR de compra o escaneá su QR personal y confirmá.'],
    ['Entregá el premio', 'Buscá el canje en «Entregar premios canjeados» o escaneá el QR del comprobante. Confirmá la entrega cuando des el premio.'],
  ]

  for (const [index, [title, description]] of steps.entries()) {
    const y = 250 + index * 216
    drawRoundedRect(ctx, 76, y, W - 152, 200, 24)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    ctx.lineWidth = 2.5
    ctx.strokeStyle = '#e2e8f0'
    ctx.stroke()

    ctx.beginPath()
    ctx.arc(143, y + 56, 32, 0, Math.PI * 2)
    ctx.fillStyle = dark
    ctx.fill()
    ctx.fillStyle = accent
    ctx.textAlign = 'center'
    ctx.font = '800 30px Inter, system-ui, sans-serif'
    ctx.fillText(String(index + 1), 143, y + 57)

    ctx.textAlign = 'left'
    ctx.fillStyle = dark
    ctx.font = '800 34px Inter, system-ui, sans-serif'
    ctx.fillText(title, 202, y + 49)
    ctx.fillStyle = '#475569'
    ctx.font = '500 28px Inter, system-ui, sans-serif'
    for (const [lineIndex, line] of wrapLines(ctx, description, W - 312).entries()) {
      ctx.fillText(line, 202, y + 94 + lineIndex * 32)
    }
  }

  drawRoundedRect(ctx, 76, 1124, W - 152, 310, 28)
  ctx.fillStyle = dark
  ctx.fill()
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(qrImg, 110, 1156, 246, 246)
  ctx.imageSmoothingEnabled = true

  ctx.textAlign = 'left'
  ctx.fillStyle = accent
  ctx.font = '700 26px Inter, system-ui, sans-serif'
  ctx.fillText('ACCESO STAFF', 390, 1198)
  ctx.fillStyle = '#ffffff'
  ctx.font = '700 36px Inter, system-ui, sans-serif'
  ctx.fillText('Escaneá para abrir Operar', 390, 1250, W - 490)
  ctx.fillStyle = '#cbd5e1'
  ctx.font = '500 25px Inter, system-ui, sans-serif'
  ctx.fillText('Ingresá con tu cuenta de Staff o Admin.', 390, 1302, W - 490)
  ctx.fillStyle = '#94a3b8'
  ctx.font = '600 22px Inter, system-ui, sans-serif'
  ctx.fillText(operarUrl.replace(/^https?:\/\//, ''), 390, 1355, W - 490)

  return canvas.toDataURL('image/png')
}
