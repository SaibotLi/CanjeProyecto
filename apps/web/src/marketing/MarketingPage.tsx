import { createContext, useContext, useState } from 'react'
import type { CommercialPath, Plan } from './config'
import { marketing, money, contactLink } from './config'
import { measureCommercial } from './measurement'
import { BrandMark } from '../components/BrandMark'
import { commercialText, type CommercialLanguage } from './locale'
import './marketing.css'

const LanguageContext = createContext<CommercialLanguage>('es')
const useCommercialText = () => commercialText(useContext(LanguageContext))

function Action({
  children,
  plan = 'demo',
  placement = 'hero',
}: {
  children?: string
  plan?: Plan
  placement?: 'hero' | 'plan' | 'footer'
}) {
  const t = useCommercialText()
  return (
    <a
      className="m-button"
      href={plan === 'demo' ? '/onboarding' : `/onboarding/${plan}`}
      onClick={() =>
        measureCommercial({ action: 'demo_view', placement, plan })
      }
    >
      {children ?? t("Probar una carta")}
      <span aria-hidden="true">↗</span>
    </a>
  )
}
const faq = [
  [
    '¿Mis clientes tienen que registrarse para ver la carta?',
    'No. Abren tu enlace o escanean el QR y consultan productos y precios desde el navegador. Para tener una cuenta de puntos sí necesitan registrarse.',
  ],
  [
    '¿Necesito cambiar mi sistema de caja?',
    'No. La carta funciona por su cuenta. En la modalidad con puntos, un operador autorizado ingresa el importe efectivamente pagado; no hay integración con caja ni procesamiento de pagos.',
  ],
  [
    '¿Puedo cambiar los precios desde el celular?',
    'Sí. Con tu cuenta de administración podés editar productos, categorías, precios, fotos y la apariencia del comercio.',
  ],
  [
    '¿Cómo se canjean los puntos por premios?',
    'Cada comercio configura su catálogo de premios y los clientes canjean puntos con un comprobante QR verificable por el personal. También pueden consultar sus logros y su historial.',
  ],
  [
    '¿Cómo se contrata?',
    'Coordinamos una presentación y te acompañamos en la configuración. Antes de contratar confirmamos el alcance, la modalidad y los precios con nuestro equipo.',
  ],
  [
    '¿Puedo usarlo si estoy en otra ciudad?',
    'Podemos mostrarte el producto y coordinar la configuración de forma remota. Primero revisamos juntos si lo disponible cubre la forma de trabajar de tu comercio.',
  ],
  [
    '¿Puedo sumar puntos más adelante?',
    'Sí. Podés mantener tu carta y coordinar con el equipo la activación de puntos, premios y las cuentas de tus clientes. La activación incluye la configuración del acceso por correo.',
  ],
] as const
function Plans() {
  const language = useContext(LanguageContext)
  const t = useCommercialText()
  return (
    <section id="planes" className="m-section m-plans">
      <div className="m-section-head">
        <p className="m-kicker">{t("CARTA DIGITAL Y FIDELIZACIÓN")}</p>
        <h2>{t("Una plataforma que acompaña el crecimiento de tu comercio.")}</h2>
        <p className="m-plan-subtitle">{t("Presentá tus productos. Fortalecé la relación con tus clientes.")}</p>
        <p>{t("Elegí las herramientas que mejor se adapten a tu negocio: comenzá con una carta digital profesional y ampliá las posibilidades de fidelización cuando estés listo.")}</p>
      </div>
      <div className="m-plan-grid">
        <article className="m-plan">
          <p className="m-kicker">{t("01 / PRESENTÁ TUS PRODUCTOS")}</p>
          <h3>{t("Carta Digital")}</h3>
          <p>{t("Presentá tus productos con una carta profesional y fácil de actualizar.")}</p>
          <p className="m-price">
            <span>ARS</span> {money(marketing.prices.menu, language)}
            <small>{t("/mes")}</small>
          </p>
          <p className="m-fine">{t("Precio orientativo · A confirmar antes de contratar.")}</p>
          <ul>
            <li>{t("Productos, categorías, precios y fotos")}</li>
            <li>{t("Identidad y apariencia de tu comercio")}</li>
            <li>{t("Enlace y QR propio para compartir")}</li>
            <li>{t("Administración desde el celular")}</li>
            <li>{t("Consulta de la carta sin registro")}</li>
          </ul>
          <Action plan="menu" placement="plan">{t("Probar Carta Digital")}</Action>
          <a className="m-text-link" href="/planes/carta-digital">{t("Conocer la modalidad →")}</a>
        </article>
        <article className="m-plan m-plan-dark">
          <p className="m-kicker">{t("02 / CONECTÁ CON TUS CLIENTES")}</p>
          <h3>{t("Carta + Fidelización")}</h3>
          <p>{t("Sumá puntos por consumos y ofrecé a tus clientes un espacio para consultar su actividad.")}</p>
          <p className="m-price">
            <span>ARS</span> {money(marketing.prices.loyalty, language)}
            <small>{t("/mes")}</small>
          </p>
          <p className="m-fine">{t("Precio orientativo · A confirmar antes de contratar.")}</p>
          <ul>
            <li>{t("Todo lo de Carta Digital")}</li>
            <li>{t("Puntos según el importe de cada consumo")}</li>
            <li>{t("Operadores con acceso autorizado")}</li>
            <li>{t("Código personal, saldo e historial para cada cliente")}</li>
            <li>{t("Premios canjeables en barra y logros de fidelidad")}</li>
            <li>{t("Métricas comerciales y reversión de consumos por administrador")}</li>
          </ul>
          <Action plan="loyalty" placement="plan">{t("Probar Carta + Fidelización")}</Action>
          <a className="m-text-link" href="/planes/fidelizacion">{t("Ver cómo funcionan los puntos →")}</a>
          <p className="m-plan-note">{t("Personalizá las reglas de puntos y tu catálogo de premios. Coordinamos con vos la configuración de las cuentas de tus clientes y el funcionamiento en barra.")}</p>
        </article>
      </div>
      <p className="m-plan-foot">{t("Configuración guiada, dominio personalizado y asistencia adicional: alcance y presupuesto por separado. No se incluyen pagos online, pedidos ni sistema de caja.")}</p>
    </section>
  )
}
function ProductDemo() {
  const t = useCommercialText()
  return (
    <section className="m-section m-demo" id="producto">
      <div>
        <p className="m-kicker">{t("TU CARTA, TU IDENTIDAD")}</p>
        <h2>{t("Conocé cómo puede verse tu carta digital.")}</h2>
        <p>{t("Una carta propia, con categorías claras y precios a mano. Vos decidís qué mostrar y lo actualizás desde tu cuenta.")}</p>
        <a
          className="m-text-link"
          href="/marketing/valhalla-bebidas.webp"
          target="_blank"
          rel="noopener noreferrer"
        >{t("Ampliar vista de Valhalla ↗")}</a>
        <div className="m-demo-detail">
          <span>01</span>
          <div>
            <h3>{t("Cambiá una vez. Compartí el mismo QR.")}</h3>
            <p>{t("Editar la carta no requiere reimprimir el código que apunta a tu enlace.")}</p>
          </div>
        </div>
        <div className="m-demo-detail">
          <span>02</span>
          <div>
            <h3>{t("Tu identidad, sin encargar otra web.")}</h3>
            <p>{t("Personalizá el logo, los datos y la apariencia de tu carta desde tu cuenta.")}</p>
          </div>
        </div>
      </div>
      <figure>
        <div className="m-demo-frame">
          <img
            src="/marketing/valhalla-bebidas.webp"
            width="536"
            height="1565"
            loading="lazy"
            decoding="async"
            alt={t("Vista de la carta de Valhalla Space: tragos y vinos con ilustraciones, precios y puntos.")} />
        </div>
        <a className="m-live-link" href="/valhalla-space">{t("Abrir carta en vivo")}</a>
        <figcaption>{t("Valhalla Space · Vista de su carta digital.")}</figcaption>
      </figure>
    </section>
  )
}
function Home() {
  const t = useCommercialText()
  return (
    <>
      <section className="m-hero">
        <div className="m-hero-copy">
          <p className="m-kicker">{t("CARTA DIGITAL + FIDELIZACIÓN")}</p>
          <h1>{t("Tu carta digital QR.") + " "}<span className="m-hero-benefit">{t("Clientes que vuelven.")}</span></h1>
          <p>{t("Actualizá productos y precios desde tu celular. Compartí tu carta con un QR propio y recompensá a quienes eligen volver a tu comercio.")}</p>
          <div className="m-hero-actions">
            <Action />
            <a className="m-quiet-link" href="/valhalla-space">{t("Ver una carta en vivo") + " "}<span aria-hidden="true">↗</span>
            </a>
          </div>
          <p className="m-hero-note">{t("Atención personalizada · Configuración guiada · Sin reemplazar tu sistema de cobro")}</p>
        </div>
        <div
          className="m-hero-art"
          aria-label={t("Carta digital de Valhalla Space")}
        >
          <span className="m-art-caption">{t("TU CARTA. TU IDENTIDAD.")}</span>
          <div className="m-showcase">
            <div className="m-phone-stack">
              <div className="m-phone">
                <span className="m-phone-speaker" aria-hidden="true" />
                <img
                  src="/marketing/valhalla-portada.jpg"
                  width="538"
                  height="1490"
                  fetchPriority="high"
                  alt={t("Captura de la carta de Valhalla Space con su marca, cervezas, precios y puntos.")} />
              </div>
              <a className="m-live-link" href="/valhalla-space">{t("Ver carta en vivo")}</a>
            </div>
            <div className="m-editorial">
              <span className="m-editorial-label">{t("TU NEGOCIO, A TU RITMO")}</span>
              <strong>{t("Actualizá. Compartí. Listo.")}</strong>
              <p>{t("Sin volver a imprimir tu carta.")}</p>
              <div className="m-editorial-detail"><span aria-hidden="true" />{" " + t("Un mismo QR, siempre actualizado.")}</div>
            </div>
          </div>
        </div>
      </section>
      <div className="m-audience">
        <span>{t("HECHO PARA EL DÍA A DÍA DE")}</span>
        <p>{t("Bares") + " "}<i>✳</i>{" " + t("Cafeterías") + " "}<i>✳</i>{" " + t("Restaurantes") + " "}<i>✳</i>{" " + t("Heladerías")}</p>
      </div>
      <ProductDemo />
      <section className="m-section m-process">
        <div className="m-section-head">
          <p className="m-kicker">{t("DEL PRIMER CONTACTO A TU CARTA")}</p>
          <h2>{t("Empezar puede ser simple.")}</h2>
        </div>
        <ol>
          <li>
            <span>01</span>
            <h3>{t("Conocemos tu comercio")}</h3>
            <p>{t("Nos contás sobre tu negocio y sus necesidades. Te mostramos las herramientas que mejor se adaptan a tu forma de trabajar.")}</p>
          </li>
          <li>
            <span>02</span>
            <h3>{t("Configuramos tu espacio")}</h3>
            <p>{t("Definimos la apariencia, las funcionalidades y la modalidad de implementación. Si necesitás asistencia adicional, evaluamos su alcance y presupuesto.")}</p>
          </li>
          <li>
            <span>03</span>
            <h3>{t("Tu carta, lista para compartir")}</h3>
            <p>{t("Accedés a tu carta digital mediante un enlace y un código QR. Luego podés administrar tus productos y mantener la información actualizada.")}</p>
          </li>
        </ol>
      </section>
      <Plans />
      <section className="m-section m-associated">
        <p className="m-kicker">{t("EN LA PLATAFORMA")}</p>
        <h2>{t("Una carta propia para cada comercio.")}</h2>
        {marketing.associated.map((b) => (
          <a key={b.path} href={b.path}>
            <span className="m-associated-identity">
              {b.path === '/valhalla-space' && <img className="m-associated-logo" src="/marketing/valhalla-logo.png" alt="" width="112" height="80" loading="lazy" decoding="async" />}
              <span><small>{t(b.label)}</small><strong>{b.name}</strong></span>
            </span>
            <span>{t("Ver carta real ↗")}</span>
          </a>
        ))}
        <p className="m-fine">{t("Cada comercio conserva su propia identidad, apariencia y enlace.")}</p>
      </section>
      <Faq />
      <section className="m-section m-about">
        <p className="m-kicker">{t("QUIÉNES ESTAMOS DETRÁS")}</p>
        <h2>{t("Software cercano")}<br />{t("al trabajo de tu comercio.")}</h2>
        <p>{t("Somos el equipo que desarrolla") + " "}{marketing.brand}{t(": cartas digitales y herramientas de fidelización para comercios. Te acompañamos desde la primera consulta hasta la configuración de tu espacio, para que puedas administrar tu carta con confianza.")}</p>
      </section>
      <Closing />
    </>
  )
}
function Faq() {
  const t = useCommercialText()
  return (
    <section className="m-section m-faq" id="preguntas">
      <div>
        <p className="m-kicker">{t("ANTES DE ESCRIBIRNOS")}</p>
        <h2>{t("Todo lo que necesitás saber.")}</h2>
        <p className="m-faq-intro">{t("Conocé cómo funciona Cards en tu comercio, desde la carta QR hasta los puntos y premios.")}</p>
      </div>
      <div className="m-faq-list">
        {faq.map(([q, a]) => (
          <details key={q}>
            <summary>
              {t(q)}
              <span aria-hidden="true">+</span>
            </summary>
            <p>{t(a)}</p>
          </details>
        ))}
      </div>
    </section>
  )
}
function Closing() {
  const t = useCommercialText()
  return (
    <section className="m-section m-closing">
      <p className="m-kicker">{t("VEAMOS SI ES PARA TU COMERCIO")}</p>
      <h2>{t("Tu próxima carta")}<br />{t("empieza con una charla.")}</h2>
      <Action placement="footer">{t("Probar una carta")}</Action>
      <p>{t("Conocé las herramientas de Cards y resolvé tus consultas antes de contratar.")}</p>
    </section>
  )
}
function Detail({ loyalty }: { loyalty: boolean }) {
  const t = useCommercialText()
  return (
    <>
      <section className="m-detail-hero m-section">
        <a className="m-text-link" href="/">{t("← Volver al inicio")}</a>
        <p className="m-kicker">
          {loyalty ? t("CARTA + FIDELIZACIÓN") : t("CARTA DIGITAL")}
        </p>
        <h1>
          {loyalty ? (
            <>{t("Cada consumo,")}<br />
              <em>{t("bien registrado.")}</em>
            </>
          ) : (
            <>{t("Tu carta al día.")}<br />
              <em>{t("En cada mesa.")}</em>
            </>
          )}
        </h1>
        <p>
          {loyalty
            ? t("Identificá al cliente por su código, ingresá el importe efectivamente pagado y confirmá. El sistema calcula los puntos y el cliente consulta su saldo e historial.")
            : t("Productos, fotos y precios bajo la identidad de tu comercio. Tus clientes abren el QR sin registrarse y vos actualizás el catálogo desde el celular.")}
        </p>
        <Action plan={loyalty ? 'loyalty' : 'menu'}>{t("Probar una carta")}</Action>
      </section>
      {loyalty ? (
        <section className="m-section m-loyalty-explain">
          <p className="m-kicker">{t("ASÍ SE SUMAN PUNTOS")}</p>
          <h2>{t("ARS 6.500 de consumo.")}<br />{t("65 puntos registrados.")}</h2>
          <p>{t("Con una regla de 1 punto entero por cada ARS 100 de una misma transacción. Los sobrantes de compras distintas no se acumulan. Cada comercio configura su propia regla de acreditación.")}</p>
          <ol>
            <li>{t("El cliente muestra su código público. El código identifica; no autoriza operaciones.")}</li>
            <li>{t("Un Admin u operador Staff autorizado ingresa el monto y confirma.")}</li>
            <li>{t("El cliente consulta su propio saldo e historial. Sólo un Admin puede revertir un consumo completo.")}</li>
          </ol>
          <p className="m-callout">{t("Configurá premios, verificá los canjes por QR y consultá las métricas de tu comercio. Cards no procesa pagos ni reemplaza tu sistema de caja. La configuración del acceso de clientes se coordina durante el alta.")}</p>
        </section>
      ) : (
        <ProductDemo />
      )}
      <Plans />
      <Faq />
      <Closing />
    </>
  )
}
function Contact() {
  const language = useContext(LanguageContext)
  const t = useCommercialText()
  const [copied, setCopied] = useState(false)
  const [copyFailed, setCopyFailed] = useState(false)
  const whatsapp = contactLink('demo', undefined, language)?.startsWith('https://wa.me/')
  const address = whatsapp ? `+${marketing.whatsapp}` : marketing.email
  return (
    <section className="m-section m-contact">
      <p className="m-kicker">{t("HABLEMOS DE TU COMERCIO")}</p>
      <h1>{t("Conocé Cards.")}<br />
        <em>{t("Después decidís.")}</em>
      </h1>
      <p>{t("Contanos el nombre de tu comercio, la localidad y si te interesa la carta sola o también los puntos. Podemos coordinar una presentación remota.")}</p>
      <div className="m-contact-options">
        {(['demo', 'menu', 'loyalty'] as const).map((plan) => {
          const href = contactLink(plan, undefined, language)
          return href ? (
            <a
              key={plan}
              className="m-button"
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() =>
                measureCommercial({
                  action: 'contact_open',
                  placement: 'contact',
                  plan,
                })
              }
            >
              {plan === 'demo'
                ? whatsapp
                  ? t("Consultar por WhatsApp")
                  : t("Consultar por email")
                : plan === 'menu'
                  ? t("Me interesa Carta Digital")
                  : t("Me interesa Carta + Puntos")}
              <span aria-hidden="true">↗</span>
            </a>
          ) : null
        })}
      </div>
      {contactLink('demo') ? (
        <>
          <p className="m-contact-note">{t("Se abre") + " "}{whatsapp ? 'WhatsApp' : t("tu aplicación de correo")}{" " + t("con un mensaje que podés editar. No se envía nada automáticamente. No compartas contraseñas ni datos de tus clientes.")}</p>
          <p>
            {whatsapp ? 'WhatsApp' : 'Email'}: <strong>{address}</strong>
          </p>
          <button
            className="m-copy"
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(address)
                setCopied(true)
                setCopyFailed(false)
              } catch {
                setCopied(false)
                setCopyFailed(true)
              }
            }}
          >
            {copied
              ? t("Contacto copiado")
              : whatsapp
                ? t("Copiar número")
                : t("Copiar email")}
          </button>
          <span role="status">
            {copied
              ? t(" Listo para pegar en tus contactos.")
              : copyFailed
                ? t(" No pudimos copiarlo. Podés seleccionar el contacto que aparece arriba.")
                : ''}
          </span>
        </>
      ) : (
        <p>{t("El canal de contacto comercial no está disponible en este momento.")}</p>
      )}
      <div className="m-contact-next">
        <h2>{t("¿Qué vamos a ver?")}</h2>
        <p>{t("Tu carta en el celular, cómo se modifica un producto, cómo se comparte el QR y, si te interesa, cómo se registra un consumo. Confirmamos el alcance y el precio antes del alta.")}</p>
      </div>
      <a className="m-text-link" href="/privacidad">{t("Cómo tratamos los datos de esta consulta →")}</a>
    </section>
  )
}
function Privacy() {
  const t = useCommercialText()
  return (
    <section className="m-section m-privacy">
      <p className="m-kicker">{t("WEB COMERCIAL · 27/10/2026")}</p>
      <h1>{t("Privacidad, sin vueltas.")}</h1>
      <h2>{t("Contacto voluntario")}</h2>
      <p>{t("Esta landing no guarda consultas en una base de datos. Al elegir WhatsApp, salís a un servicio de Meta: el mensaje se envía sólo cuando vos lo confirmás, bajo las condiciones de ese servicio. El equipo recibe los datos que decidas compartir para responder tu consulta y coordinar una presentación. Podés solicitar la eliminación de esa conversación por el mismo canal.")}</p>
      <h2>{t("Medición")}</h2>
      <p>{t("No instalamos píxeles de anuncios, analítica de terceros ni cookies de marketing. No recopilamos tu ubicación ni tus contactos. El alojamiento puede procesar información técnica necesaria para servir la web, como dirección IP y registros de solicitudes.")}</p>
      <h2>{t("Tu cuenta en un comercio")}</h2>
      <p>{t("Esta información describe la landing comercial. Las cuentas de la plataforma conservan su propia sesión al entrar y los accesos dependen de sus permisos. No uses el canal comercial para enviar contraseñas ni datos personales de clientes. Consultá con el equipo las condiciones y los avisos específicos del programa antes de activar cuentas de clientes.")}</p>
      <a className="m-text-link" href="/terms">{t("Información de la cuenta y los puntos →")}</a>
      <a className="m-text-link" href="/contacto">{t("Contactar al equipo →")}</a>
    </section>
  )
}
export function MarketingPage({
  path = '/',
  language = 'es',
  onLanguageChange,
}: {
  path?: CommercialPath
  language?: CommercialLanguage
  onLanguageChange?: (language: CommercialLanguage) => void
}) {
  const t = commercialText(language)
  return (
    <LanguageContext.Provider value={language}><div lang={language} className={`marketing${path === '/' ? ' marketing-home' : ''}`}>
      <a className="m-skip" href="#commercial-main">{t("Saltar al contenido")}</a>
      <header className="m-header">
        <a
          className="m-brand"
          href="/"
          aria-label={`${marketing.brand}, ${t("inicio")}`}
        >
          <BrandMark className="m-mark" />
          {marketing.brand}
        </a>
        <nav aria-label={t("Navegación comercial")}>
          <a href="/#producto">{t("Producto")}</a>
          <a href="/#planes">{t("Planes")}</a>
          <a href="/#preguntas">{t("Preguntas")}</a>
          <a href="/contacto">{t("Contacto")}</a>
        </nav>
        <div className="m-header-actions">
          <div className="m-language" role="group" aria-label={language === 'en' ? 'Language' : 'Idioma'}>
            <button type="button" lang="es" aria-label="Español" aria-pressed={language === 'es'} onClick={() => onLanguageChange?.('es')}>ES</button>
            <button type="button" lang="en" aria-label="English" aria-pressed={language === 'en'} onClick={() => onLanguageChange?.('en')}>EN</button>
          </div>
          <a className="m-account" href="/profile">{t("Mi comercio ↗")}</a>
        </div>
      </header>
      <main id="commercial-main">
        {path === '/' ? (
          <Home />
        ) : path === '/contacto' ? (
          <Contact />
        ) : path === '/privacidad' ? (
          <Privacy />
        ) : (
          <Detail loyalty={path === '/planes/fidelizacion'} />
        )}
      </main>
      <footer className="m-footer">
        <a className="m-brand" href="/">
          <BrandMark className="m-mark" />
          {marketing.brand}
        </a>
        <p>{t("Tu carta, siempre a mano.")}</p>
        <div>
          <a href="/planes/carta-digital">{t("Carta Digital")}</a>
          <a href="/planes/fidelizacion">{t("Carta + Puntos")}</a>
          <a href="/contacto">{t("Contacto")}</a>
          <a href="/privacidad">{t("Privacidad")}</a>
          <a href="/profile">{t("Ingresar a mi cuenta")}</a>
        </div>
        <small>{t("Contratación asistida · Precios en pesos argentinos · Carta digital y fidelización.")}</small>
      </footer>
    </div></LanguageContext.Provider>
  )
}
