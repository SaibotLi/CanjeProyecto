import type {AppClient} from '../auth/authData'

export const metricPeriods = [7, 30, 90] as const
export type MetricPeriod = typeof metricPeriods[number]
export type CatalogMetrics = {categories: number; active: number; available: number; sold_out: number; featured: number; hidden: number}
type PeriodTotals = {revenue: number; ticket: number; credits: number; clients: number; repeat_clients: number}
export type ExecutiveMetrics = PeriodTotals & {
  purchase_points: number; achievement_points: number; achievement_claims: number; ranking_points: number;
  points_spent: number; points_delivered: number; requested: number; delivered_from_requests: number;
  pending_from_requests: number; deliveries: number; pending_total: number
}
export type DailyMetric = {date: string; credits: number; revenue: number}
export type HeatCell = {day: number; hour: number; credits: number}
export type RewardMetric = {name: string; requested: number; delivered: number}
export type OperatorMetric = {name: string; credits: number; deliveries: number}
export type QrMetrics = {generated: number; claimed: number; cancelled: number; expired: number}
export type OperatorReconciliation = {
  operator_name: string; qr_revenue: number; qr_credits: number;
  request_revenue: number; request_credits: number; total_revenue: number
}
export type PurchaseAudit = {
  decisions: {id: string; decided_by_name: string; status: 'approved' | 'rejected'; decided_at: string}[];
  reconciliation?: OperatorReconciliation[]
}
export type LoyaltyMetrics = {
  kpis: ExecutiveMetrics; previous: PeriodTotals; recurrence: number[]; daily: DailyMetric[];
  weekdays: number[]; heatmap: HeatCell[]; rewards: RewardMetric[]; operators: OperatorMetric[]; qr: QrMetrics; purchase_audit?: PurchaseAudit
}
export type BusinessMetrics = {
  business_id: string; loyalty_enabled: boolean; period_days: MetricPeriod; currency: string;
  timezone: string; start_date: string; end_date: string; catalog: CatalogMetrics; loyalty: LoyaltyMetrics | null
}
const invalid = () => new Error('No pudimos comprobar los datos de métricas.')
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid()
  return value as Record<string, unknown>
}
function count(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) throw invalid()
  return value
}
function amount(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > Number.MAX_SAFE_INTEGER) throw invalid()
  return value
}
function string(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) throw invalid()
  return value
}
function date(value: unknown): string {
  const d = string(value)
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(d) || !Number.isFinite(Date.parse(d)) || new Date(d).toISOString().slice(0, 10) !== d) throw invalid()
  return d
}
function array<T>(value: unknown, mapper: (item: unknown) => T, max: number): T[] {
  if (!Array.isArray(value) || value.length > max) throw invalid()
  return value.map(mapper)
}
function periodTotals(value: unknown): PeriodTotals {
  const r = record(value)
  const totals = {revenue: amount(r.revenue), ticket: amount(r.ticket), credits: count(r.credits), clients: count(r.clients), repeat_clients: count(r.repeat_clients)}
  if (totals.repeat_clients > totals.clients || totals.clients > totals.credits) throw invalid()
  return totals
}
export function readPurchaseAudit(value:unknown):PurchaseAudit {
  const r=record(value)
  const decisions=array<PurchaseAudit["decisions"][number]>(r.decisions,item=>{
    const v=record(item), status=v.status
    if(status!=='approved'&&status!=='rejected')throw invalid()
    const decided_at=string(v.decided_at)
    if(!Number.isFinite(Date.parse(decided_at)))throw invalid()
    return {id:string(v.id),decided_by_name:string(v.decided_by_name),status,decided_at}
  },100)
  // Legacy alerts are intentionally ignored. Missing reconciliation is not zero activity.
  if(r.reconciliation==null)return {decisions}
  const reconciliation=array(r.reconciliation,item=>{
    const v=record(item)
    const row={operator_name:string(v.operator_name),qr_revenue:amount(v.qr_revenue),qr_credits:count(v.qr_credits),
      request_revenue:amount(v.request_revenue),request_credits:count(v.request_credits),total_revenue:amount(v.total_revenue)}
    // Total may include other confirmed channels; allow only floating-point rounding noise.
    const subtotal=row.qr_revenue+row.request_revenue
    if(!Number.isFinite(subtotal)||subtotal-row.total_revenue>Number.EPSILON*Math.max(1,subtotal,row.total_revenue)*4)throw invalid()
    return row
  },100)
  return {decisions,reconciliation}
}
export function isMetricPeriod(value: unknown): value is MetricPeriod { return metricPeriods.includes(value as MetricPeriod) }
export function readMetricsResponse(value: unknown, businessId: string, days: MetricPeriod): BusinessMetrics {
  const r = record(value)
  if (r.business_id !== businessId || r.period_days !== days || typeof r.loyalty_enabled !== 'boolean') throw invalid()
  const currency = string(r.currency), timezone = string(r.timezone)
  if (!/^[A-Z]{3}$/u.test(currency)) throw invalid()
  try { new Intl.DateTimeFormat('es-AR', {timeZone: timezone}); new Intl.NumberFormat('es-AR', {style: 'currency', currency}) } catch { throw invalid() }
  const start_date = date(r.start_date), end_date = date(r.end_date)
  if ((Date.parse(end_date) - Date.parse(start_date)) / 86400000 !== days - 1) throw invalid()
  const c = record(r.catalog)
  const catalog = {categories: count(c.categories), active: count(c.active), available: count(c.available), sold_out: count(c.sold_out), featured: count(c.featured), hidden: count(c.hidden)}
  if (catalog.available + catalog.sold_out !== catalog.active || catalog.featured > catalog.available) throw invalid()
  const base = {business_id: businessId, loyalty_enabled: r.loyalty_enabled, period_days: days, currency, timezone, start_date, end_date, catalog}
  if (!r.loyalty_enabled) {
    if (r.loyalty !== null) throw invalid()
    return {...base, loyalty: null}
  }
  const l = record(r.loyalty), k = record(l.kpis)
  const kpis = {...periodTotals(k), purchase_points: count(k.purchase_points), achievement_points: count(k.achievement_points),
    ranking_points: count(k.ranking_points),
    achievement_claims: count(k.achievement_claims), points_spent: count(k.points_spent), points_delivered: count(k.points_delivered),
    requested: count(k.requested), delivered_from_requests: count(k.delivered_from_requests), pending_from_requests: count(k.pending_from_requests),
    deliveries: count(k.deliveries), pending_total: count(k.pending_total)}
  if (kpis.delivered_from_requests + kpis.pending_from_requests !== kpis.requested || kpis.pending_from_requests > kpis.pending_total || kpis.delivered_from_requests > kpis.deliveries) throw invalid()
  const previous = periodTotals(l.previous)
  const recurrence = array(l.recurrence, count, 3)
  if (recurrence.length !== 3 || recurrence.reduce((sum, n) => sum + n, 0) !== kpis.clients || recurrence[1] + recurrence[2] !== kpis.repeat_clients) throw invalid()
  const daily = array(l.daily, item => {const v = record(item); return {date: date(v.date), credits: count(v.credits), revenue: amount(v.revenue)}}, days)
  if (daily.length !== days || daily.some((v, i) => Date.parse(v.date) !== Date.parse(start_date) + i * 86400000) || daily.reduce((sum, d) => sum + d.credits, 0) !== kpis.credits) throw invalid()
  const weekdays = array(l.weekdays, count, 7)
  if (weekdays.length !== 7 || weekdays.reduce((sum, n) => sum + n, 0) !== kpis.credits) throw invalid()
  const heatmap = array(l.heatmap, item => {const v = record(item); return {day: count(v.day), hour: count(v.hour), credits: count(v.credits)}}, 56)
  if (heatmap.length !== 56 || heatmap.some((v, i) => v.day !== Math.floor(i / 8) + 1 || v.hour !== i % 8 * 3) || heatmap.reduce((sum, v) => sum + v.credits, 0) !== kpis.credits) throw invalid()
  const rewards = array(l.rewards, item => {const v = record(item); return {name: string(v.name), requested: count(v.requested), delivered: count(v.delivered)}}, 8)
  const operators = array(l.operators, item => {const v = record(item); return {name: string(v.name), credits: count(v.credits), deliveries: count(v.deliveries)}}, 20)
  const q = record(l.qr)
  const qr = {generated: count(q.generated), claimed: count(q.claimed), cancelled: count(q.cancelled), expired: count(q.expired)}
  if (qr.claimed + qr.cancelled + qr.expired > qr.generated) throw invalid()
  return {...base, loyalty: {kpis, previous, recurrence, daily, weekdays, heatmap, rewards, operators, qr, ...(l.purchase_audit==null?{}:{purchase_audit:readPurchaseAudit(l.purchase_audit)})}}
}

export async function loadBusinessMetrics(client: AppClient, businessId: string, days: MetricPeriod, signal = AbortSignal.timeout(15000)) {
  if (!isMetricPeriod(days)) throw invalid()
  const {data, error} = await client.rpc('business_metrics', {target_business: businessId, period_days: days}).abortSignal(signal)
  if (error) throw new Error('No pudimos cargar las métricas. Verificá tus permisos y volvé a intentar.')
  return readMetricsResponse(data, businessId, days)
}
export const percent = (numerator: number, denominator: number): number | null => denominator > 0 ? numerator / denominator * 100 : null
export const variation = (current: number, previous: number): number | null => previous > 0 ? (current - previous) / previous * 100 : null
export function summarizeMetrics(m: BusinessMetrics) {
  const fmt = new Intl.NumberFormat('es-AR')
  const money = new Intl.NumberFormat('es-AR', {style: 'currency', currency: m.currency})
  const ratio = (a: number, b: number) => {const n = percent(a, b); return n === null ? 'sin datos' : `${fmt.format(Math.round(n))}%`}
  const lines = [`Métricas · ${m.start_date} a ${m.end_date}`, `Carta: ${m.catalog.available} productos disponibles · ${m.catalog.sold_out} agotados`]
  if (m.loyalty) {
    const k = m.loyalty.kpis
    lines.push(`Facturación registrada: ${money.format(k.revenue)} (${k.credits} acreditaciones)`,
      `Clientes únicos: ${k.clients} · recurrencia: ${ratio(k.repeat_clients, k.clients)}`,
      `Puntos por compras: ${fmt.format(k.purchase_points)} · por logros: ${fmt.format(k.achievement_points)} · ranking: ${fmt.format(k.ranking_points)} · gastados: ${fmt.format(k.points_spent)}`,
      `Premios entregados: ${k.deliveries} · pendientes totales: ${k.pending_total}`)
  }
  return lines.join('\n')
}
