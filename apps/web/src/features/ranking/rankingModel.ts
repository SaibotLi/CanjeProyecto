export type RankingPeriodKind = 'monthly' | 'weekly'

export type RankingSettings = {
  enabled: boolean
  monthly_enabled: boolean
  weekly_enabled: boolean
  monthly_top1_points: number
  monthly_top2_points: number
  monthly_top3_points: number
  weekly_top1_points: number
  weekly_top2_points: number
  weekly_top3_points: number
  monthly_prize_note: string
  weekly_prize_note: string
}

export type RankingEntry = {
  rank: number
  label: string
  points: string
  visits: number
  is_self: boolean
  frame?: string | null
  title?: string | null
  avatar_url?: string | null
}

export type RankingSnapshot = {
  metric?: 'redeemed_points'
  period_kind: RankingPeriodKind
  period_key: string
  period_label: string
  entries: RankingEntry[]
  self_entry: RankingEntry | null
}

export type RankingAwardRecord = {
  rank: number
  points_awarded: string
  created_at: string
}

export type BusinessRankingPayload = {
  business_id: string
  enabled: boolean
  is_admin: boolean
  settings: RankingSettings
  current?: RankingSnapshot
  previous?: RankingSnapshot | null
  previous_awards?: RankingAwardRecord[]
  previous_closed?: boolean
  pending_months?: string[]
  newly_awarded?: number
}

export const defaultRankingSettings: RankingSettings = {
  enabled: true,
  monthly_enabled: true,
  weekly_enabled: false,
  monthly_top1_points: 250,
  monthly_top2_points: 150,
  monthly_top3_points: 75,
  weekly_top1_points: 150,
  weekly_top2_points: 75,
  weekly_top3_points: 40,
  monthly_prize_note: 'Top 1: 250 PTS | Top 2: 150 PTS | Top 3: 75 PTS',
  weekly_prize_note: 'Top 1: 150 PTS | Top 2: 75 PTS | Top 3: 40 PTS',
}

export const rankingNickMaxLength = 20

export function rankingPeriodEnabled(settings: RankingSettings, kind: RankingPeriodKind): boolean {
  return kind === 'weekly' ? settings.weekly_enabled : settings.monthly_enabled
}

export function preferredRankingPeriod(settings: RankingSettings, requested: RankingPeriodKind): RankingPeriodKind {
  if (rankingPeriodEnabled(settings, requested)) return requested
  const other = requested === 'weekly' ? 'monthly' : 'weekly'
  return rankingPeriodEnabled(settings, other) ? other : requested
}

export function rankMedal(rank: number): string {
  if (rank === 1) return String.fromCodePoint(0x1F947)
  if (rank === 2) return String.fromCodePoint(0x1F948)
  if (rank === 3) return String.fromCodePoint(0x1F949)
  return `#${rank}`
}

const monthFormatter = new Intl.DateTimeFormat('es-AR', {month: 'long', year: 'numeric', timeZone: 'UTC'})

export function formatRankingPeriod(key: string): string {
  const [year, interval] = key.split('-')
  if (interval.startsWith('W')) return `Semana ${Number(interval.slice(1))} de ${year}`
  const month = monthFormatter.format(new Date(`${key}-01T00:00:00Z`))
  return month[0].toUpperCase() + month.slice(1)
}

export function prizeForRank(settings: RankingSettings, kind: RankingPeriodKind, rank: number): number {
  if (kind === 'weekly') {
    if (rank === 1) return settings.weekly_top1_points
    if (rank === 2) return settings.weekly_top2_points
    if (rank === 3) return settings.weekly_top3_points
    return 0
  }
  if (rank === 1) return settings.monthly_top1_points
  if (rank === 2) return settings.monthly_top2_points
  if (rank === 3) return settings.monthly_top3_points
  return 0
}

export function validRankingSettings(s: RankingSettings): boolean {
  const intInRange = (n: number, max: number) => Number.isInteger(n) && n >= 0 && n <= max
  return (
    typeof s.enabled === 'boolean'
    && typeof s.monthly_enabled === 'boolean'
    && typeof s.weekly_enabled === 'boolean'
    && intInRange(s.monthly_top1_points, 50000)
    && intInRange(s.monthly_top2_points, 50000)
    && intInRange(s.monthly_top3_points, 50000)
    && intInRange(s.weekly_top1_points, 20000)
    && intInRange(s.weekly_top2_points, 20000)
    && intInRange(s.weekly_top3_points, 20000)
    && typeof s.monthly_prize_note === 'string' && s.monthly_prize_note.trim().length <= 160
    && typeof s.weekly_prize_note === 'string' && s.weekly_prize_note.trim().length <= 160
  )
}

function parseEntry(raw: unknown): RankingEntry {
  if (!raw || typeof raw !== 'object') throw new Error('Fila de ranking inválida.')
  const r = raw as Record<string, unknown>
  if (
    typeof r.rank !== 'number' || !Number.isInteger(r.rank) || r.rank < 1
    || typeof r.label !== 'string' || !r.label.trim()
    || typeof r.points !== 'string' || !/^[0-9]+$/.test(r.points)
    || typeof r.visits !== 'number' || !Number.isInteger(r.visits) || r.visits < 0
    || typeof r.is_self !== 'boolean'
  ) {
    throw new Error('Fila de ranking inválida.')
  }
  return { rank: r.rank, label: r.label, points: r.points, visits: r.visits, is_self: r.is_self, frame: typeof r.frame === 'string' ? r.frame : null, title: typeof r.title === 'string' ? r.title : null, avatar_url: typeof r.avatar_url === 'string' && /^ranking-avatar:[0-9a-f-]{36}$/i.test(r.avatar_url) ? r.avatar_url : null }
}

function parseSnapshot(raw: unknown, expectedPeriod?: RankingPeriodKind): RankingSnapshot {
  if (!raw || typeof raw !== 'object') throw new Error('Snapshot de ranking inválido.')
  const s = raw as Record<string, unknown>
  if (
    (s.period_kind !== 'monthly' && s.period_kind !== 'weekly')
    || (expectedPeriod !== undefined && s.period_kind !== expectedPeriod)
    || typeof s.period_key !== 'string'
    || typeof s.period_label !== 'string'
    || !Array.isArray(s.entries) || s.entries.length > 10
  ) {
    throw new Error('Snapshot de ranking inválido.')
  }
  if (!(s.period_kind === 'weekly' ? /^\d{4}-W(?:0[1-9]|[1-4]\d|5[0-3])$/ : /^\d{4}-(?:0[1-9]|1[0-2])$/).test(s.period_key)) throw new Error('Período de ranking inválido.')
  const entries = s.entries.map(parseEntry)
  const self = s.self_entry ? parseEntry(s.self_entry) : null
  if (entries.some((entry, index) => entry.rank !== index + 1) || (self && !self.is_self)) throw new Error('Posiciones de ranking inválidas.')
  return {
    metric: s.metric === 'redeemed_points' ? s.metric : undefined,
    period_kind: s.period_kind,
    period_key: s.period_key,
    period_label: s.period_label,
    entries,
    self_entry: self,
  }
}

export function readBusinessRanking(raw: unknown, expectedBusinessId: string, expectedPeriod?: RankingPeriodKind): BusinessRankingPayload {
  if (!raw || typeof raw !== 'object') throw new Error('Respuesta de ranking inválida.')
  const d = raw as Record<string, unknown>
  if (
    d.business_id !== expectedBusinessId
    || typeof d.enabled !== 'boolean'
    || typeof d.is_admin !== 'boolean'
    || !d.settings || typeof d.settings !== 'object'
  ) {
    throw new Error('Respuesta de ranking inválida.')
  }
  const settings = d.settings as RankingSettings
  if (!validRankingSettings(settings) || d.enabled !== settings.enabled) throw new Error('Configuración de ranking inválida.')

  const awards: RankingAwardRecord[] = Array.isArray(d.previous_awards)
    ? d.previous_awards.map(item => {
        if (!item || typeof item !== 'object') throw new Error('Registro de premio inválido.')
        const a = item as Record<string, unknown>
        if (typeof a.rank !== 'number' || !Number.isInteger(a.rank) || a.rank < 1 || a.rank > 3 || typeof a.points_awarded !== 'string' || !/^[1-9]\d*$/.test(a.points_awarded) || BigInt(a.points_awarded) > 50000n || typeof a.created_at !== 'string' || !Number.isFinite(Date.parse(a.created_at))) {
          throw new Error('Registro de premio inválido.')
        }
        return { rank: a.rank, points_awarded: a.points_awarded, created_at: a.created_at }
      })
    : []

  if (awards.length > 3 || new Set(awards.map(a => a.rank)).size !== awards.length || (!d.is_admin && (d.previous || awards.length || d.previous_closed || d.newly_awarded !== undefined))) throw new Error('Cierre de ranking inválido.')
  if (d.previous_closed !== undefined && typeof d.previous_closed !== 'boolean') throw new Error('Cierre de ranking inválido.')
  if (d.newly_awarded !== undefined && (typeof d.newly_awarded !== 'number' || !Number.isInteger(d.newly_awarded) || d.newly_awarded < 0 || d.newly_awarded > 3)) throw new Error('Cierre de ranking inválido.')

  const months = d.pending_months ?? []
  if (!Array.isArray(months) || months.some(m => typeof m !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(m)) || new Set(months).size !== months.length || (months.length > 0 && (!d.is_admin || expectedPeriod !== 'monthly'))) throw new Error('Períodos pendientes inválidos.')
  return {
    business_id: d.business_id,
    enabled: d.enabled,
    is_admin: d.is_admin,
    settings,
    current: d.current ? parseSnapshot(d.current, expectedPeriod) : undefined,
    previous: d.previous ? parseSnapshot(d.previous, expectedPeriod) : null,
    previous_awards: awards,
    pending_months: months as string[],
    previous_closed: typeof d.previous_closed === 'boolean' ? d.previous_closed : undefined,
    newly_awarded: typeof d.newly_awarded === 'number' ? d.newly_awarded : undefined,
  }
}

/** A tie does not guarantee entry because the earliest confirmed delivery wins. */
export function pointsToPodium(snapshot: RankingSnapshot): string | null {
  if (snapshot.self_entry && snapshot.self_entry.rank <= 3) return '0'
  const third = snapshot.entries[2]
  if (!third) return null
  const needed = BigInt(third.points) - BigInt(snapshot.self_entry?.points ?? '0') + 1n
  return String(needed > 0n ? needed : 1n)
}