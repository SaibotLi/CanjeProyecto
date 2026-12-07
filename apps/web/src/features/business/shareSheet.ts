const a4Width = 210 * 72 / 25.4
const a4Height = 297 * 72 / 25.4

// A one-page PDF wrapping a print-resolution RGB JPEG, with byte-based xref offsets.
export function createA4Pdf(jpeg: Uint8Array<ArrayBuffer>, width: number, height: number): Blob {
  const encoder = new TextEncoder()
  const parts: BlobPart[] = []
  const offsets: number[] = [0]
  let position = 0
  function append(data: string | Uint8Array<ArrayBuffer>) {
    const bytes = typeof data === 'string' ? encoder.encode(data) : data
    parts.push(bytes)
    position += bytes.byteLength
  }
  function object(header: string, stream?: Uint8Array<ArrayBuffer>) {
    offsets.push(position)
    append(`${offsets.length - 1} 0 obj\n${header}\n`)
    if (stream) {
      append('stream\n')
      append(stream)
      append('\nendstream\n')
    }
    append('endobj\n')
  }

  append('%PDF-1.4\n')
  object('<< /Type /Catalog /Pages 2 0 R >>')
  object('<< /Type /Pages /Kids [3 0 R] /Count 1 >>')
  object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${a4Width} ${a4Height}] /Resources << /XObject << /Sheet 4 0 R >> >> /Contents 5 0 R >>`)
  object(`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>`, jpeg)
  const drawing = encoder.encode(`q\n${a4Width} 0 0 ${a4Height} 0 0 cm\n/Sheet Do\nQ\n`)
  object(`<< /Length ${drawing.length} >>`, drawing)
  const xref = position
  append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`)
  for (const offset of offsets.slice(1)) append(`${String(offset).padStart(10, '0')} 00000 n \n`)
  append(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`)
  return new Blob(parts, { type: 'application/pdf' })
}

export const placementLabels = ['Barra', 'Mesa 1', 'Mesa 2', 'Mesa 3'] as const

export async function renderPrintSheet(poster: string): Promise<Blob> {
  const image = new Image()
  image.src = poster
  await image.decode()

  const canvas = document.createElement('canvas')
  canvas.width = 2480
  canvas.height = 3508
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('No pudimos generar la hoja.')

  const margin = 118
  const gutter = 70
  const cellWidth = (canvas.width - 2 * margin - gutter) / 2
  const cellHeight = (canvas.height - 2 * margin - gutter) / 2
  const posterHeight = cellWidth * image.height / image.width
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '700 46px system-ui, sans-serif'
  ctx.strokeStyle = '#8b8b8b'
  ctx.lineWidth = 2
  ctx.setLineDash([15, 12])

  for (const [index, label] of placementLabels.entries()) {
    const x = margin + index % 2 * (cellWidth + gutter)
    const y = margin + Math.floor(index / 2) * (cellHeight + gutter)
    ctx.drawImage(image, x, y, cellWidth, posterHeight)
    ctx.strokeRect(x, y, cellWidth, cellHeight)
    ctx.fillStyle = '#202020'
    ctx.fillText(label, x + cellWidth / 2, y + (posterHeight + cellHeight) / 2)
  }

  const jpeg = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('No pudimos exportar la hoja.')), 'image/jpeg', 0.96)
  })
  return createA4Pdf(new Uint8Array(await jpeg.arrayBuffer()), canvas.width, canvas.height)
}
