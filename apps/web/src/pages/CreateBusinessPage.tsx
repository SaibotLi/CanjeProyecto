import {useEffect, useState} from 'react'
import {Link, useParams} from 'react-router-dom'
import {marketing, money} from '../marketing/config'
import './business-demo.css'

const themes = {
  natural: {surface: '#fff7e8', ink: '#40241b', accent: '#8b3d27'},
  bosque: {surface: '#eef5ed', ink: '#183121', accent: '#286142'},
  noche: {surface: '#22263a', ink: '#fff4df', accent: '#f6bc73'},
}

export function CreateBusinessPage() {
  const {plan} = useParams()
  const [loyalty, setLoyalty] = useState(plan === 'loyalty')
  const [name, setName] = useState('Café del Barrio')
  const [theme, setTheme] = useState<keyof typeof themes>('natural')
  const [category, setCategory] = useState('Cafetería')
  const [product, setProduct] = useState('Café con medialunas')
  const [price, setPrice] = useState('4500')
  const [logo, setLogo] = useState<File | null>(null)
  const [logoUrl, setLogoUrl] = useState('')
  const [logoError, setLogoError] = useState('')
  const colors = themes[theme]

  useEffect(() => {
    if (!logo) {
      setLogoUrl('')
      return
    }
    const url = URL.createObjectURL(logo)
    setLogoUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [logo])

  const planName = loyalty ? 'Carta + Fidelización' : 'Carta Digital'
  const monthlyPrice = money(marketing.prices[loyalty ? 'loyalty' : 'menu'])
  const paymentMessage = encodeURIComponent('Hola, quiero contratar el plan ' + planName + ' de Cards. ¿Cómo coordino el pago y el alta?')
  return <section className="business-demo">
    <Link className="button-secondary" to="/">Volver al inicio</Link>
    <header>
      <h1>Probá tu carta digital</h1>
      <p>Probá un nombre, un logo y un estilo. Los cambios se quedan en esta pestaña y se pierden al recargar.</p>
    </header>
    <div className="business-demo-grid">
      <section className="business-demo-editor" aria-labelledby="demo-editor">
        <p className="demo-step">PASO 1 · PERSONALIZÁ</p><h2 id="demo-editor">Así puede verse tu carta</h2><p className="muted">Editá los campos y mirá el resultado al instante.</p>
        <label>Nombre del comercio<input maxLength={80} value={name} onChange={event => setName(event.target.value)} /></label>
        <label>Logo
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={event => {
            const file = event.currentTarget.files?.[0]
            if (!file) return
            if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
              setLogoError('Elegí un PNG, JPG o WebP de hasta 5 MB.')
              event.currentTarget.value = ''
              return
            }
            setLogoError('')
            setLogo(file)
          }} />
        </label>
        {logoError && <p role="alert">{logoError}</p>}
        {logo && <button type="button" className="button-secondary" onClick={() => setLogo(null)}>Quitar logo</button>}
        <label>Estilo<select value={theme} onChange={event => setTheme(event.target.value as keyof typeof themes)}>
          <option value="natural">Natural</option><option value="bosque">Bosque</option><option value="noche">Noche</option>
        </select></label>
        <label>Categoría<input maxLength={50} value={category} onChange={event => setCategory(event.target.value)} /></label>
        <label>Producto de ejemplo<input maxLength={80} value={product} onChange={event => setProduct(event.target.value)} /></label>
        <label>Precio en ARS<input type="text" inputMode="numeric" maxLength={9} value={price} onChange={event => setPrice(event.target.value.replace(/[^0-9]/g, ''))} /></label>
      </section>
      <section aria-label="Vista previa en vivo de la carta" className="business-demo-preview" style={{backgroundColor: colors.surface, color: colors.ink}}>
        <div className="demo-preview-top"><span className="business-demo-caption">VISTA PREVIA EN VIVO</span><span className="demo-preview-device">Vista de cliente</span></div>
        <div className="demo-menu">
          <div className="demo-brand">{logoUrl ? <img src={logoUrl} alt="" /> : <span className="demo-brand-mark">{(name.trim()[0] || "C").toUpperCase()}</span>}<div><p>MENÚ DIGITAL</p><h2>{name.trim() || "Tu comercio"}</h2></div></div>
          <div className="demo-menu-rule" style={{backgroundColor: colors.accent}} />
          <h3 style={{color: colors.accent}}>{category.trim() || "Categoría"}</h3>
          <article><div><strong>{product.trim() || "Tu producto"}</strong><p>Preparado para disfrutar</p></div><span>$ {money(Number(price))}</span></article>
          <article><div><strong>Café de especialidad</strong><p>Una opción favorita de la casa</p></div><span>$ 3.800</span></article>
          <article><div><strong>Algo dulce</strong><p>Ideal para acompañar</p></div><span>$ 2.500</span></article>
          <p className="demo-preview-foot">CARTA DE {name.trim() || "TU COMERCIO"}</p>
        </div>
        <p className="demo-preview-note">Los productos secundarios son ejemplos visuales.</p>
      </section>
    </div>
    <section className="business-demo-checkout" aria-labelledby="demo-checkout">
      <h2 id="demo-checkout">Contratá tu carta</h2>
      <p>Coordiná el pago con Cards. Una vez acreditado, habilitamos tu comercio para que cargues tu carta real.</p>
      <label>Plan<select value={loyalty ? 'loyalty' : 'menu'} onChange={event => setLoyalty(event.target.value === 'loyalty')}>
        <option value="menu">Carta Digital</option><option value="loyalty">Carta + Fidelización</option>
      </select></label>
      <p><strong>ARS {monthlyPrice} por mes</strong> · Precio a confirmar por WhatsApp.</p>
      <a className="button-primary" href={`https://wa.me/${marketing.whatsapp}?text=${paymentMessage}`} target="_blank" rel="noopener noreferrer">Coordinar pago por WhatsApp</a>
    </section>
  </section>
}
