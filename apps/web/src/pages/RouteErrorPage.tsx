import { Link } from 'react-router-dom'

/** Chunk/network errors never show raw diagnostics or fake successful data. */
export function RouteErrorPage() {
  return <main className="main-container"><section className="auth-panel" role="alert">
    <h1>No pudimos abrir esta sección</h1>
    <p>La conexión puede estar interrumpida o hay una actualización disponible. Volvé a intentar cuando recuperes conexión.</p>
    <button className="button-primary" type="button" onClick={() => window.location.reload()}>Reintentar</button>
    <Link className="button-secondary" to="/">Volver al inicio</Link>
  </section></main>
}
