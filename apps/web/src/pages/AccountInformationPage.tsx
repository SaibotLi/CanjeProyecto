import { Link } from 'react-router-dom'
import { platformBrand } from '../config/platform'
import { googleAuthEnabled } from '../lib/env'

/** Factual account notice, separate from the commercial privacy page. */
export function AccountInformationPage() {
  return <section className="auth-panel" aria-labelledby="account-info-title">
    <span className="eyebrow">{platformBrand.name} · INFORMACIÓN DE TU CUENTA</span>
    <h1 id="account-info-title">Tu cuenta, tus datos y tus puntos</h1>
    <p>Podés consultar una carta sin registrarte. La cuenta te permite participar en los programas de fidelización de los comercios que los tienen habilitados.</p>
    <section>
      <h2>Qué información usa la plataforma</h2>
      <p>El correo permite identificar y recuperar tu cuenta. Podés personalizar tu nombre, avatar y perfil. La actividad de fidelización incluye el código personal, consumos confirmados, puntos, logros, canjes y premios. La sesión y los registros técnicos permiten mantener el acceso y operar el servicio.</p>
    </section>
    <section>
      {googleAuthEnabled && <><h2>Ingreso con Google</h2><p>Si elegís continuar con Google, Cards recibe el identificador de tu cuenta de Google, tu correo y datos básicos de perfil como el nombre y la imagen. Usa estos datos para identificar tu cuenta e iniciar sesión. Los permisos sobre cada comercio se administran en Cards.</p></>}
      <h2>Quién puede ver la actividad</h2>
      <p>La actividad y el saldo corresponden a cada comercio. El personal autorizado puede validar operaciones de ese comercio y su administración consultar los datos necesarios para gestionar el programa. El ranking, cuando está habilitado, muestra puntos por compras y un alias o nombre abreviado a otros usuarios con cuenta; desde tu perfil podés elegir un apodo o mostrar iniciales.</p>
    </section>
    <section>
      <h2>Cómo funcionan los puntos</h2>
      <p>Las reglas, premios y disponibilidad dependen del comercio. Los puntos no son dinero ni un medio de pago de Cards. Solo cuentan las operaciones que el sistema confirma; los ajustes y reversas quedan registrados. Antes de canjear, revisá el costo y las condiciones del premio.</p>
      <p>Una reseña en Google Maps es voluntaria y no genera puntos ni premios.</p>
    </section>
    <section>
      <h2>Consultas y cambios</h2>
      <p>Desde tu perfil podés modificar los datos editables y configurar seguridad adicional. Para consultar por acceso, corrección o eliminación de datos, contactá al equipo de Cards. No envíes por mensajería contraseñas, códigos de verificación ni comprobantes que contengan datos de otras personas.</p>
      <a className="text-link" href="/contacto">Contacto de Cards</a>
    </section>
    <div className="auth-links"><Link to="/login">Ingresar</Link><Link to="/register">Crear cuenta</Link><a href="/privacidad">Privacidad comercial</a></div>
  </section>
}
