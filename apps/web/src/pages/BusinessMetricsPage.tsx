import {useEffect, useState, type ReactNode} from 'react'
import {Link} from 'react-router-dom'
import {useAuth} from '../features/auth/authContext'
import {useAuthority} from '../features/authority/authorityContext'
import {useBusiness} from '../features/business/businessContext'
import {businessPath} from '../features/business/businessRoutes'
import {loadBusinessMetrics, metricPeriods, percent, summarizeMetrics, variation, type BusinessMetrics, type DailyMetric, type HeatCell, type LoyaltyMetrics, type MetricPeriod} from '../features/metrics/metricsData'
import '../features/metrics/metrics.css'

const numbers = new Intl.NumberFormat('es-AR', {maximumFractionDigits: 1})
const weekdays = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
const recurrenceLabels = ['1 visita', '2–3 visitas', '4+ visitas']
const fmt = (n: number) => numbers.format(n)
const ratio = (n: number, d: number) => {const p = percent(n, d); return p === null ? '—' : `${fmt(p)}%`}
const timeLabel = (hour: number) => `${String(hour).padStart(2, '0')}:00`
const shortDate = (d: string) => new Intl.DateTimeFormat('es-AR', {timeZone: 'UTC', day: 'numeric', month: 'short'}).format(new Date(d))

function Panel({eyebrow, title, description, children, wide = false}: {eyebrow: string; title: string; description?: string; children: ReactNode; wide?: boolean}) {
  return <article className={`metrics-panel${wide ? ' metrics-wide' : ''}`}>
    <span className="eyebrow">{eyebrow}</span><h2>{title}</h2>
    {description && <p className="metrics-description">{description}</p>}
    {children}
  </article>
}
function KPI({label, value, detail, change}: {label: string; value: string; detail: string; change?: number | null}) {
  return <article className="metrics-kpi"><span>{label}</span><strong>{value}</strong>
    {change !== undefined && <span className="metrics-change" data-direction={change === null || change === 0 ? 'neutral' : change > 0 ? 'up' : 'down'}>
      {change === null ? 'Sin base de comparación' : `${change > 0 ? '↑ +' : change < 0 ? '↓ ' : ''}${fmt(change)}% vs. anterior`}
    </span>}
    <small>{detail}</small>
  </article>
}
function Trend({daily, currency}: {daily: DailyMetric[]; currency: string}) {
  const [mode, setMode] = useState<'revenue' | 'credits'>('revenue')
  const format = mode === 'revenue' ? (n: number) => new Intl.NumberFormat('es-AR', {style: 'currency', currency, notation: 'compact', maximumFractionDigits: 1}).format(n) : fmt
  const values = daily.map(d => d[mode]), peak = Math.max(1, ...values)
  const width = 680, height = 180, left = 12, right = width - 12, baseline = height - 12
  const pts = values.map((n, i) => [left + i / Math.max(values.length - 1, 1) * (right - left), baseline - n / peak * (height - 28)])
  const path = pts.map(([x, y], i) => `${i ? 'L' : 'M'} ${x} ${y}`).join(' ')
  const best = daily[values.indexOf(Math.max(...values))]
  return <>
    <div className="metrics-chart-toolbar"><div className="metrics-segments" aria-label="Tipo de evolución">
      <button type="button" aria-pressed={mode === 'revenue'} onClick={() => setMode('revenue')}>Importe</button>
      <button type="button" aria-pressed={mode === 'credits'} onClick={() => setMode('credits')}>Acreditaciones</button>
    </div><small className="muted">Máximo diario: {format(Math.max(...values))}</small></div>
    {values.every(n => n === 0) ? <div className="metrics-empty">Todavía no hay actividad registrada en este período.</div> : <>
      <div className="metrics-trend">
        <div className="metrics-trend-axis" aria-hidden="true"><span>{format(peak)}</span><span>{format(peak / 2)}</span><span>{format(0)}</span></div>
        <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" aria-label={`Evolución diaria de ${mode === 'revenue' ? 'facturación registrada' : 'acreditaciones'}. Mayor actividad: ${shortDate(best.date)}, ${format(best[mode])}.`}>
          {[baseline, baseline - (height - 28) / 2, baseline - (height - 28)].map(y => <line key={y} x1={0} x2={width} y1={y} y2={y} className="metrics-gridline"/>)}
          <path d={`${path} L ${right} ${baseline} L ${left} ${baseline} Z`} className="metrics-area"/>
          <path d={path} className="metrics-line" vectorEffect="non-scaling-stroke"/>
          {pts.map(([x, y], i) => <circle key={daily[i].date} cx={x} cy={y} r={values.length > 30 ? 2 : 3.5} className="metrics-dot"><title>{`${shortDate(daily[i].date)}: ${format(values[i])}`}</title></circle>)}
        </svg>
      </div>
      <div className="metrics-axis-labels"><span>{shortDate(daily[0].date)}</span><span>{shortDate(daily[Math.floor(daily.length / 2)].date)}</span><span>{shortDate(daily[daily.length - 1].date)}</span></div>
      <p className="metrics-insight">Mejor fecha del período: <strong>{shortDate(best.date)}</strong> · {format(best[mode])}.</p>
    </>}
    <details className="metrics-details"><summary>Ver valores por fecha</summary><div className="metrics-data-list">
      {daily.map(d => <div key={d.date}><span>{shortDate(d.date)}</span><strong>{format(d[mode])}</strong></div>)}
    </div></details>
  </>
}
function Recurrence({values}: {values: number[]}) {
  const total = values.reduce((sum, n) => sum + n, 0)
  return <div className="metrics-donut-wrap">
    <svg viewBox="0 0 120 120" role="img" aria-label={`Clientes: ${values.map((n, i) => `${recurrenceLabels[i]}: ${n}`).join(', ')}`} className="metrics-donut">
      <circle cx="60" cy="60" r="44" fill="none" stroke="var(--color-border)" strokeWidth="17"/>
      {total > 0 && values.map((n, i) => {
        const span = n / total * 100, offset = values.slice(0, i).reduce((sum, v) => sum + v, 0) / total * 100
        return n > 0 && <circle key={i} cx="60" cy="60" r="44" fill="none" pathLength="100" strokeWidth="17" strokeDasharray={`${span} ${100 - span}`} strokeDashoffset={-offset} transform="rotate(-90 60 60)" className={`metrics-stroke-${i}`}/>
      })}
      <text x="60" y="59" textAnchor="middle" className="metrics-donut-number">{fmt(total)}</text><text x="60" y="74" textAnchor="middle" className="metrics-donut-label">clientes</text>
    </svg>
    <div className="metrics-legend">{values.map((n, i) => <div key={i}><span className={`metrics-key metrics-fill-${i}`}/><span>{recurrenceLabels[i]}</span><strong>{fmt(n)} <small>({ratio(n, total)})</small></strong></div>)}</div>
  </div>
}
function Bars({labels, values}: {labels: string[]; values: number[]}) {
  const max = Math.max(1, ...values)
  return <div className="metrics-bars">
    {values.map((n, i) => <div className="metrics-bar-row" key={labels[i]}>
      <span>{labels[i]}</span><div className="metrics-bar-track"><svg viewBox="0 0 100 10" preserveAspectRatio="none" role="img" aria-label={`${labels[i]}: ${fmt(n)}`}><rect x="0" y="0" width={n / max * 100} height="10" rx="1.5" className="metrics-fill-0"/></svg></div><strong>{fmt(n)}</strong>
    </div>)}
  </div>
}
function Heatmap({cells}: {cells: HeatCell[]}) {
  const peak = Math.max(0, ...cells.map(c => c.credits))
  const strongest = cells.find(c => c.credits === peak)
  const weakest = cells.filter(c => c.credits > 0).sort((a, b) => a.credits - b.credits)[0]
  return <>
    <div className="metrics-heatmap" role="table" aria-label="Acreditaciones por día local y franja de tres horas">
      <div role="row" className="metrics-heat-row"><span role="columnheader">Día</span>{Array.from({length: 8}, (_, i) => <span key={i} role="columnheader">{String(i * 3).padStart(2, '0')}h</span>)}</div>
      {weekdays.map((label, i) => <div key={label} role="row" className="metrics-heat-row"><span role="rowheader">{label}</span>
        {cells.filter(c => c.day === i + 1).map(c => <span key={c.hour} role="cell" title={`${label} ${timeLabel(c.hour)}–${timeLabel(c.hour + 3)}: ${fmt(c.credits)} acreditaciones`} className="metrics-heat-cell" data-intensity={c.credits === 0 ? 0 : Math.max(1, Math.ceil(c.credits / peak * 4))}>{fmt(c.credits)}</span>)}
      </div>)}
    </div>
    <div className="metrics-heat-legend"><span>Menos</span>{[0, 1, 2, 3, 4].map(n => <span key={n} className="metrics-heat-cell" data-intensity={n}/>)}<span>Más</span></div>
    {peak > 0 && strongest && <p className="metrics-insight">Mayor actividad: <strong>{weekdays[strongest.day - 1]} {timeLabel(strongest.hour)}–{timeLabel(strongest.hour + 3)}</strong> ({fmt(peak)} acreditaciones). {weakest && weakest.credits < peak && <>Franja activa con menos registros: <strong>{weekdays[weakest.day - 1]} {timeLabel(weakest.hour)}–{timeLabel(weakest.hour + 3)}</strong>.</>}</p>}
    <small className="muted">Las franjas con cero registros pueden corresponder a horarios de cierre. Compará con tu horario real antes de promocionarlas.</small>
  </>
}
function DoubleBars({rows, first, second}: {rows: {name: string; a: number; b: number}[]; first: string; second: string}) {
  if (!rows.length) return <div className="metrics-empty">Sin actividad en este período.</div>
  const max = Math.max(1, ...rows.flatMap(r => [r.a, r.b]))
  return <>
    <div className="metrics-inline-legend"><span><i className="metrics-key metrics-fill-0"/>{first}</span><span><i className="metrics-key metrics-fill-1"/>{second}</span></div>
    <div className="metrics-double-bars">{rows.map((r, i) => <div key={i} className="metrics-double-row">
      <strong>{r.name}</strong>
      <div className="metrics-dual-track"><svg viewBox="0 0 100 22" preserveAspectRatio="none" role="img" aria-label={`${r.name}: ${first} ${r.a}, ${second} ${r.b}`}><rect width={r.a / max * 100} height="9" rx="1" className="metrics-fill-0"/><rect y="13" width={r.b / max * 100} height="9" rx="1" className="metrics-fill-1"/></svg><span>{fmt(r.a)} / {fmt(r.b)}</span></div>
    </div>)}</div>
  </>
}
export function LoyaltyDashboard({data, currency}: {data: LoyaltyMetrics; currency: string}) {
  const {kpis: k, previous: p, qr} = data
  const money = (n: number) => new Intl.NumberFormat('es-AR', {style: 'currency', currency, maximumFractionDigits: 2}).format(n)
  const emitted = k.purchase_points + k.achievement_points + k.ranking_points, achievementShare = percent(k.achievement_points, emitted)
  const spentShare = percent(k.points_spent, emitted)
  return <>
    <section className="metrics-kpis" aria-label="Indicadores ejecutivos">
      <KPI label="Facturación registrada" value={money(k.revenue)} detail="Consumos acreditados, sin reversas." change={variation(k.revenue, p.revenue)}/>
      <KPI label="Ticket promedio" value={k.credits ? money(k.ticket) : '—'} detail="Importe por acreditación." change={variation(k.ticket, p.ticket)}/>
      <KPI label="Acreditaciones" value={fmt(k.credits)} detail="Operaciones de compra confirmadas." change={variation(k.credits, p.credits)}/>
      <KPI label="Clientes únicos" value={fmt(k.clients)} detail="Con al menos una compra registrada." change={variation(k.clients, p.clients)}/>
      <KPI label="Recurrencia" value={ratio(k.repeat_clients, k.clients)} detail={`${fmt(k.repeat_clients)} clientes con 2+ fechas distintas.`}/>
      <KPI label="Premios entregados" value={fmt(k.deliveries)} detail={`${fmt(k.pending_total)} pendientes acumulados.`}/>
    </section>
    <div className="metrics-chart-grid">
      <Panel eyebrow="01 · Evolución" title="Movimiento del comercio" description="Importes y acreditaciones por fecha local. No es la facturación total de caja." wide><Trend daily={data.daily} currency={currency}/></Panel>
      <Panel eyebrow="02 · Comunidad" title="¿Quiénes vuelven?" description="Frecuencia por cliente, máximo una visita por día local."><Recurrence values={data.recurrence}/></Panel>
      <Panel eyebrow="03 · Operación" title="Días con mayor actividad" description="Cantidad de acreditaciones registradas por día de semana."><Bars labels={weekdays} values={data.weekdays}/></Panel>
      <Panel eyebrow="04 · Horarios" title="Mapa de actividad" description="Franjas de 3 horas · horario local del comercio." wide><Heatmap cells={data.heatmap}/></Panel>
      <Panel eyebrow="05 · Fidelización" title="Economía de puntos" description="Composición de las emisiones y consumo de beneficios.">
        <div className="metrics-point-total"><strong>{fmt(emitted)} <small>PTS</small></strong><span>Emitidos durante el período</span></div>
        <div className="metrics-stacked" aria-label={`Compras: ${k.purchase_points} puntos, logros: ${k.achievement_points} puntos, ranking: ${k.ranking_points} puntos`} role="img">
          <span className="metrics-fill-0" style={{width: `${percent(k.purchase_points, emitted) ?? 0}%`}}/>
          <span className="metrics-fill-1" style={{width: `${achievementShare ?? 0}%`}}/>
          <span className="metrics-fill-2" style={{width: `${percent(k.ranking_points, emitted) ?? 0}%`}}/>
        </div>
        <div className="metrics-legend"><div><i className="metrics-key metrics-fill-0"/><span>Por compras</span><strong>{fmt(k.purchase_points)}</strong></div><div><i className="metrics-key metrics-fill-1"/><span>Por logros</span><strong>{fmt(k.achievement_points)} ({ratio(k.achievement_points, emitted)})</strong></div></div>
        {k.ranking_points > 0 && <div className="metrics-legend"><div><i className="metrics-key metrics-fill-2"/><span>Por ranking</span><strong>{fmt(k.ranking_points)}</strong></div></div>}
        <dl className="metrics-facts"><div><dt>Puntos gastados al pedir premios</dt><dd>{fmt(k.points_spent)} PTS</dd></div><div><dt>Puntos asociados a entregas</dt><dd>{fmt(k.points_delivered)} PTS</dd></div><div><dt>Gastados / emitidos</dt><dd>{spentShare === null ? '—' : `${fmt(spentShare)}%`}</dd></div><div><dt>Bonos reclamados</dt><dd>{fmt(k.achievement_claims)}</dd></div></dl>
        <p className="metrics-insight">La proporción de logros permite monitorear cuánto del programa proviene de incentivos. No presupone rentabilidad ni costo real de los premios.</p>
        <small className="muted">El gasto puede usar puntos de períodos anteriores y superar el 100%. No es breakage definitivo: no se puede suponer caducidad sin una regla de vencimiento.</small>
      </Panel>
      <Panel eyebrow="06 · Beneficios" title="Del pedido a la barra" description="Seguimiento de los premios solicitados dentro del período.">
        <div className="metrics-point-total"><strong>{ratio(k.delivered_from_requests, k.requested)}</strong><span>Tasa de entrega de pedidos del período</span></div>
        <div className="metrics-stacked" role="img" aria-label={`${k.delivered_from_requests} entregados de ${k.requested} premios pedidos`}>
          <span className="metrics-fill-0" style={{width: `${percent(k.delivered_from_requests, k.requested) ?? 0}%`}}/>
          <span className="metrics-fill-1" style={{width: `${percent(k.pending_from_requests, k.requested) ?? 0}%`}}/>
        </div>
        <dl className="metrics-facts"><div><dt>Pedidos</dt><dd>{fmt(k.requested)}</dd></div><div><dt>Entregados de esos pedidos</dt><dd>{fmt(k.delivered_from_requests)}</dd></div><div><dt>Pendientes de esos pedidos</dt><dd>{fmt(k.pending_from_requests)}</dd></div><div><dt>Pendientes históricos totales</dt><dd>{fmt(k.pending_total)}</dd></div></dl>
      </Panel>
      <Panel eyebrow="07 · Preferencias" title="Premios con más movimiento" description="Hasta 8 premios, por entregas. Pedidos y entregas son eventos del período; pueden corresponder a fechas distintas."><DoubleBars rows={data.rewards.map(r => ({name: r.name, a: r.requested, b: r.delivered}))} first="Pedidos" second="Entregas"/></Panel>
      <Panel eyebrow="08 · Equipo" title="Actividad de barra" description="Hasta 20 operadores con actividad confirmada. Solo nombre visible y totales."><DoubleBars rows={data.operators.map(r => ({name: r.name, a: r.credits, b: r.deliveries}))} first="Acreditaciones" second="Entregas"/></Panel>
      <Panel eyebrow="Auditoría" title="Conciliación por operador" description="Importes de consumos confirmados en el período, para comparar con el cierre real de caja. No representan dinero cobrado directamente por Cards." wide>
        {data.purchase_audit?.reconciliation===undefined?<p className="muted">La conciliación por operador todavía no está disponible.</p>:data.purchase_audit.reconciliation.length===0?<p className="muted">No hay acreditaciones confirmadas para conciliar en este período.</p>:<div className="metrics-reconciliation">
          <div className="metrics-reconciliation-head" aria-hidden="true"><span>Operador</span><span>QR presencial / escáner</span><span>Solicitudes remotas</span><span>Total acreditado</span></div>
          {data.purchase_audit.reconciliation.map((row,index)=><article className="metrics-reconciliation-row" key={index}>
            <strong className="metrics-reconciliation-name">{row.operator_name}</strong>
            <div><span className="metrics-reconciliation-label">QR presencial / escáner</span><strong>{money(row.qr_revenue)}</strong><small>{fmt(row.qr_credits)} acreditaciones</small></div>
            <div><span className="metrics-reconciliation-label">Solicitudes remotas</span><strong>{money(row.request_revenue)}</strong><small>{fmt(row.request_credits)} acreditaciones</small></div>
            <div className="metrics-reconciliation-total"><span className="metrics-reconciliation-label">Total acreditado</span><strong>{money(row.total_revenue)}</strong></div>
          </article>)}
          <small className="muted">El total puede incluir otros canales de acreditación confirmados.</small>
        </div>}
        {data.purchase_audit&&<details className="metrics-details"><summary>Historial de decisiones</summary><div className="metrics-data-list">{data.purchase_audit.decisions.map(d=><div key={d.id}><span>{d.decided_by_name} · {d.status==='approved'?'Aprobada':'Rechazada'}</span><strong>{new Date(d.decided_at).toLocaleString('es-AR')}</strong></div>)}</div>{!data.purchase_audit.decisions.length&&<p className="muted">Sin decisiones registradas.</p>}</details>}
      </Panel>
      <Panel eyebrow="09 · Flujo rápido" title="Conversión del QR de compra" description="Seguimiento de QR de 90 segundos generados durante el período." wide>
        <div className="metrics-qr-grid"><KPI label="Generados" value={fmt(qr.generated)} detail="QR de compra emitidos."/><KPI label="Reclamados" value={ratio(qr.claimed, qr.generated)} detail={`${fmt(qr.claimed)} acreditaciones reclamadas por QR.`}/><KPI label="Vencidos" value={fmt(qr.expired)} detail="Sin reclamar ni cancelar."/><KPI label="Cancelados / vigentes" value={`${fmt(qr.cancelled)} / ${fmt(qr.generated - qr.claimed - qr.cancelled - qr.expired)}`} detail="Estados restantes del período."/></div>
      </Panel>
    </div>
  </>
}
function MetricsContent({businessId}: {businessId: string}) {
  const auth = useAuth(), {business} = useBusiness()
  const [days, setDays] = useState<MetricPeriod>(30), [retry, setRetry] = useState(0)
  const [copyResult, setCopyResult] = useState('')
  const identity = `${businessId}:${auth.session?.user.id}:${auth.revision}:${days}:${retry}`
  const [result, setResult] = useState<{identity: string; data: BusinessMetrics | null; error: string}>()
  useEffect(() => {
    const ctrl = new AbortController()
    const signal = AbortSignal.any([ctrl.signal, AbortSignal.timeout(15000)])
    let live = true
    void loadBusinessMetrics(auth.store.getClient(), businessId, days, signal).then(data => {
      if (live) setResult({identity, data, error: ''})
    }).catch(cause => {
      if (live) setResult({identity, data: null, error: cause instanceof Error ? cause.message : 'Métricas no disponibles.'})
    })
    return () => {live = false; ctrl.abort()}
  }, [auth.store, businessId, days, identity])
  const current = result?.identity === identity ? result : undefined
  const data = current?.data
  async function copySummary() {
    if (!data) return
    try {await navigator.clipboard.writeText(summarizeMetrics(data)); setCopyResult('Resumen copiado.')} catch {setCopyResult('No se pudo copiar el resumen.')}
  }
  return <section className="metrics-workspace">
    <header className="metrics-hero">
      <div><span className="eyebrow">{business.name} · INTELIGENCIA COMERCIAL</span><h1>Métricas</h1><p>Actividad registrada y evolución de tu comercio.</p></div>
      <div className="metrics-period"><span>Período de análisis</span><div role="group" aria-label="Período de análisis" className="metrics-segments">
        {metricPeriods.map(n => <button key={n} type="button" aria-pressed={n === days} onClick={() => {setDays(n); setCopyResult('')}}>{n} días</button>)}
      </div><button className="button-secondary" type="button" onClick={() => {setRetry(r => r + 1); setCopyResult('')}}>Actualizar datos</button></div>
    </header>
    {!current && <div className="metrics-loading" role="status">Agregando datos del comercio… <div className="metrics-loading-bar"/></div>}
    {current?.error && <div role="alert" className="metrics-empty">{current.error} <button type="button" className="button-secondary" onClick={() => setRetry(r => r + 1)}>Reintentar</button></div>}
    {data && <>
      <div className="metrics-meta"><span>{shortDate(data.start_date)} – {shortDate(data.end_date)} · {data.timezone} · hoy hasta ahora</span><button type="button" className="button-secondary" onClick={() => void copySummary()}>Copiar resumen</button>{copyResult && <span role="status">{copyResult}</span>}</div>
      {data.loyalty ? <LoyaltyDashboard data={data.loyalty} currency={data.currency}/> : <div className="metrics-catalog-notice"><span className="eyebrow">CARTA DIGITAL</span><h2>Tu catálogo, en números.</h2><p>El programa de fidelización no está contratado. Estas métricas reflejan el estado actual de tu carta. Con fidelización podés medir consumos, recurrencia y premios desde el mismo panel.</p></div>}
      <Panel eyebrow="Catálogo · estado actual" title="Disponibilidad de tu carta" description="Estado actual, independiente del período de análisis." wide>
        <div className="metrics-catalog-grid">{([
          ['Categorías activas', data.catalog.categories], ['Productos activos', data.catalog.active],
          ['Disponibles', data.catalog.available], ['Agotados', data.catalog.sold_out],
          ['Destacados disponibles', data.catalog.featured], ['Ocultos', data.catalog.hidden],
        ] as const).map(([label, value]) => <div key={label}><span>{label}</span><strong>{fmt(value)}</strong></div>)}</div>
        <Link to={businessPath(business.slug, 'admin/products')} className="button-secondary">Administrar productos</Link>
      </Panel>
      <footer className="metrics-methodology"><strong>Cómo leer estos datos</strong><p>Las métricas solo incluyen actividad registrada en este sistema. Se excluyen compras revertidas y se cuentan visitas por fecha local. La comparación anterior usa las mismas fechas relativas y la misma hora de corte local. No se recogen clics de reseñas ni se infieren ventas por producto.</p></footer>
    </>}
  </section>
}
export function BusinessMetricsPage() {
  const auth = useAuth(), authority = useAuthority(), context = useBusiness(), {business} = context
  const tenant = authority.data?.tenant
  if (!auth.session || auth.signingOut || auth.logoutError || authority.status !== 'ready' || authority.checking || context.checking || context.refreshError) {
    return <section className="admin-workspace" role="status"><h1>Métricas</h1><p>Comprobando acceso administrativo actual.</p><button className="button-secondary" onClick={() => {void authority.store.reload(); context.reload()}}>Revisar acceso</button></section>
  }
  if (!business.isActive || tenant?.id !== business.id || !tenant.isActive) return <section className="admin-workspace"><h1>Métricas</h1><p>Necesitás una membresía administrativa vigente en un comercio activo para acceder a sus métricas.</p></section>
  return <MetricsContent key={`${auth.session.user.id}:${business.id}`} businessId={business.id}/>
}
