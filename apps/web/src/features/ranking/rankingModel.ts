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
}

export type RankingSnapshot = {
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
  newly_awarded?: number
}

export const defaultRankingSettings: RankingSettings = {
  enabled: true,
  monthly_enabled: true,
  weekly_enabled: true,
  monthly_top1_points: 1000,
  monthly_top2_points: 500,
  monthly_top3_points: 250,
  weekly_top1_points: 250,
  weekly_top2_points: 120,
  weekly_top3_points: 60,
  monthly_prize_note: 'Top 1: 1.000 PTS · Top 2: 500 PTS · Top 3: 250 PTS',
  weekly_prize_note: 'Top 1: 250 PTS · Top 2: 120 PTS · Top 3: 60 PTS',
}

export const rankingNickMaxLength = 20

export function rankMedal(rank: number): string {
  if (rank === 1) return '🥇'
  if (rank === 2) return '🥈'
  if (rank === 3) return '🥉'
  return `#${rank}`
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
  return { rank: r.rank, label: r.label, points: r.points, visits: r.visits, is_self: r.is_self }
}

function parseSnapshot(raw: unknown): RankingSnapshot {
  if (!raw || typeof raw !== 'object') throw new Error('Snapshot de ranking inválido.')
  const s = raw as Record<string, unknown>
  if (
    (s.period_kind !== 'monthly' && s.period_kind !== 'weekly')
    || typeof s.period_key !== 'string'
    || typeof s.period_label !== 'string'
    || !Array.isArray(s.entries)
  ) {
    throw new Error('Snapshot de ranking inválido.')
  }
  return {
    period_kind: s.period_kind,
    period_key: s.period_key,
    period_label: s.period_label,
    entries: s.entries.map(parseEntry),
    self_entry: s.self_entry ? parseEntry(s.self_entry) : null,
  }
}

export function readBusinessRanking(raw: unknown, expectedBusinessId: string): BusinessRankingPayload {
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
  if (!validRankingSettings(settings)) throw new Error('Configuración de ranking inválida.')

  const awards: RankingAwardRecord[] = Array.isArray(d.previous_awards)
    ? d.previous_awards.map(item => {
        const a = item as Record<string, unknown>
        if (typeof a.rank !== 'number' || typeof a.points_awarded !== 'string' || typeof a.created_at !== 'string') {
          throw new Error('Registro de premio inválido.')
        }
        return { rank: a.rank, points_awarded: a.points_awarded, created_at: a.created_at }
      })
    : []

  return {
    business_id: d.business_id,
    enabled: d.enabled,
    is_admin: d.is_admin,
    settings,
    current: d.current ? parseSnapshot(d.current) : undefined,
    previous: d.previous ? parseSnapshot(d.previous) : null,
    previous_awards: awards,
    newly_awarded: typeof d.newly_awarded === 'number' ? d.newly_awarded : undefined,
  }
}
