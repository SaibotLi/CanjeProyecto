import type { AppClient } from '../auth/authData'
import {
  rankingNickMaxLength,
  readBusinessRanking as parseBusinessRanking,
  validRankingSettings,
  type BusinessRankingPayload,
  type RankingPeriodKind,
  type RankingSettings,
} from './rankingModel'

export type RankingPrivacy = {
  rankingNick: string
  rankingHidden: boolean
  rankingAvatarVisible: boolean
}

export async function readRankingPrivacy(client: AppClient, userId: string): Promise<RankingPrivacy> {
  const { data, error } = await client
    .from('profiles')
    .select('id,ranking_nick,ranking_hidden,ranking_avatar_visible')
    .eq('id', userId)
    .single()
  if (error || !data || data.id !== userId) throw new Error('No pudimos cargar tu privacidad del ranking.')
  return {
    rankingNick: data.ranking_nick ?? '',
    rankingHidden: Boolean(data.ranking_hidden),
    rankingAvatarVisible: Boolean(data.ranking_avatar_visible),
  }
}

export async function saveRankingPrivacy(
  client: AppClient,
  userId: string,
  privacy: RankingPrivacy,
): Promise<RankingPrivacy> {
  const nick = privacy.rankingNick.trim()
  if (nick.length > rankingNickMaxLength) {
    throw new Error(`Usá hasta ${rankingNickMaxLength} caracteres para tu nickname de ranking.`)
  }
  const { data, error } = await client
    .from('profiles')
    .update({ ranking_nick: nick || null, ranking_hidden: privacy.rankingHidden, ranking_avatar_visible: !privacy.rankingHidden && privacy.rankingAvatarVisible })
    .eq('id', userId)
    .select('id,ranking_nick,ranking_hidden,ranking_avatar_visible')
    .single()
  if (error || !data || data.id !== userId) throw new Error('No pudimos guardar tu privacidad del ranking.')
  return {
    rankingNick: data.ranking_nick ?? '',
    rankingHidden: Boolean(data.ranking_hidden),
    rankingAvatarVisible: Boolean(data.ranking_avatar_visible),
  }
}

export async function readBusinessRanking(
  client: AppClient,
  businessId: string,
  periodKind: RankingPeriodKind,
): Promise<BusinessRankingPayload> {
  const { data, error } = await client
    .rpc('get_business_ranking', { business_id: businessId, period_kind: periodKind })
    .abortSignal(AbortSignal.timeout(15000))
  if (error) throw new Error('No pudimos cargar el ranking del comercio.')
  return parseBusinessRanking(data, businessId, periodKind)
}

export async function saveRankingSettings(
  client: AppClient,
  businessId: string,
  settings: RankingSettings,
): Promise<BusinessRankingPayload> {
  if (!validRankingSettings(settings)) {
    throw new Error('Revisá los valores configurados para el ranking y sus premios.')
  }
  const { data, error } = await client
    .rpc('save_ranking_settings', { business_id: businessId, settings: { ...settings } })
    .abortSignal(AbortSignal.timeout(15000))
  if (error) throw new Error('No pudimos guardar la configuración del ranking.')
  return parseBusinessRanking(data, businessId, 'monthly')
}

export async function closeRankingPeriod(
  client: AppClient,
  businessId: string,
  periodKind: RankingPeriodKind,
  expectedPeriodKey: string,
): Promise<BusinessRankingPayload> {
  const { data, error } = await client
    .rpc('close_ranking_period', { business_id: businessId, period_kind: periodKind, expected_period_key: expectedPeriodKey })
    .abortSignal(AbortSignal.timeout(15000))
  if (error?.code === 'PT409') throw new Error('El período cambió. Actualizá el ranking antes de confirmar otro cierre.')
  if (error) throw new Error('No pudimos confirmar el cierre. Actualizá el ranking antes de reintentar.')
  const result = parseBusinessRanking(data, businessId, periodKind)
  if (!result.is_admin || result.previous_closed !== true || result.previous?.period_key !== expectedPeriodKey || result.newly_awarded === undefined) {
    throw new Error('No pudimos verificar el cierre. Actualizá el ranking antes de reintentar.')
  }
  return result
}
