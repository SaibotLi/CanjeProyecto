import type {Business} from './businessData'
import {platformBrand} from '../../config/platform'
import {isThemeAccent, isThemeTemplate, isLightTemplate, themeAccents, themeTemplates} from './themeCatalog'

export type PosterInkMode = 'brand' | 'print'

export type ShareKitCopy = {
  headline: string
  subline: string
  footerCta: string
}

export function defaultShareKitCopy(business: Pick<Business, 'loyaltyEnabled'>): ShareKitCopy {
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

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('No pudimos cargar el QR para la plantilla.'))
    img.src = src
  })
}

export async function renderTablePosterDataUrl(params: {
  business: Business
  url: string
  qrDataUrl: string
  copy: ShareKitCopy
  inkMode: PosterInkMode
}): Promise<string> {
  const {business, url, qrDataUrl, copy, inkMode} = params
  const colors = resolvePosterColors(business, inkMode)
  const qrImg = await loadImage(qrDataUrl)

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

  // Top business pill
  const pillText = business.name.trim().toUpperCase()
  ctx.font = '700 32px Inter, system-ui, sans-serif'
  const pillW = Math.min(W - 180, ctx.measureText(pillText).width + 92)
  drawRoundedRect(ctx, (W - pillW) / 2, 108, pillW, 66, 33)
  ctx.fillStyle = colors.accent
  ctx.fill()
  ctx.fillStyle = colors.onAccent
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(pillText, W / 2, 142, pillW - 44)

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

  // Header banner
  drawRoundedRect(ctx, 76, 76, W - 152, 150, 24)
  ctx.fillStyle = '#0f172a'
  ctx.fill()
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#f4c900'
  ctx.font = '700 26px Inter, system-ui, sans-serif'
  ctx.fillText(`GUÍA RÁPIDA DE BARRA · ${business.name.toUpperCase()}`, 112, 124, W - 224)
  ctx.fillStyle = '#ffffff'
  ctx.font = '800 44px Oswald, Impact, system-ui, sans-serif'
  ctx.fillText('SUMÁ PUNTOS Y ENTREGÁ PREMIOS EN 2 SEG', 112, 178, W - 224)

  const steps = [
    ['1', 'COBRÁ NORMAL', 'Efectivo, débito o transferencia. No hace falta esperar acreditación bancaria.'],
    ['2', 'SUMÁ CON CALCULADORA RÁPIDA', 'Entrá a Operar, tocá los tragos o montos y elegí: Escanear cliente o mostrar QR de compra (90s).'],
    ['3', 'ENTREGÁ PREMIOS EN 1 TOQUE', 'En Bandeja de pendientes tocá "Entregar" cuando el cliente muestre su cupón. Queda quemado al instante.'],
  ]

  let sy = 276
  for (const [num, title, desc] of steps) {
    drawRoundedRect(ctx, 76, sy, W - 152, 224, 24)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    ctx.lineWidth = 2.5
    ctx.strokeStyle = '#e2e8f0'
    ctx.stroke()

    ctx.beginPath()
    ctx.arc(146, sy + 112, 38, 0, Math.PI * 2)
    ctx.fillStyle = '#0f172a'
    ctx.fill()
    ctx.textAlign = 'center'
    ctx.fillStyle = '#f4c900'
    ctx.font = '800 38px Oswald, sans-serif'
    ctx.fillText(num, 146, sy + 114)

    ctx.textAlign = 'left'
    ctx.fillStyle = '#0f172a'
    ctx.font = '800 32px Inter, system-ui, sans-serif'
    ctx.fillText(title, 212, sy + 70, W - 310)

    ctx.fillStyle = '#475569'
    ctx.font = '500 27px Inter, system-ui, sans-serif'
    const lines = wrapLines(ctx, desc, W - 320).slice(0, 3)
    let dy = sy + 120
    for (const line of lines) {
      ctx.fillText(line, 212, dy)
      dy += 38
    }
    sy += 250
  }

  // Bottom QR to /operar
  drawRoundedRect(ctx, 76, 1054, W - 152, 366, 28)
  ctx.fillStyle = '#0f172a'
  ctx.fill()

  drawRoundedRect(ctx, 114, 1094, 286, 286, 20)
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.drawImage(qrImg, 130, 1110, 254, 254)

  ctx.textAlign = 'left'
  ctx.fillStyle = '#f4c900'
  ctx.font = '700 26px Inter, system-ui, sans-serif'
  ctx.fillText('ACCESO DIRECTO STAFF', 436, 1144)
  ctx.fillStyle = '#ffffff'
  ctx.font = '700 36px Inter, system-ui, sans-serif'
  ctx.fillText('Escaneá para abrir Operar', 436, 1198, W - 540)
  ctx.fillStyle = '#cbd5e1'
  ctx.font = '500 25px Inter, system-ui, sans-serif'
  for (const [idx, line] of wrapLines(ctx, 'Iniciá sesión con tu cuenta de Staff o Admin para acreditar y entregar premios.', W - 540).entries()) {
    ctx.fillText(line, 436, 1254 + idx * 36)
  }
  ctx.fillStyle = '#94a3b8'
  ctx.font = '600 22px Inter, system-ui, sans-serif'
  ctx.fillText(operarUrl.replace(/^https?:\/\//, ''), 436, 1366, W - 540)

  return canvas.toDataURL('image/png')
}
