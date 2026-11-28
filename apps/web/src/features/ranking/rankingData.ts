import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Json } from '../../../../../supabase/types/database.types'
import type { AppClient } from '../auth/authData'
import {
  rankingNickMaxLength,
  readBusinessRanking as parseBusinessRanking,
  validRankingSettings,
  type BusinessRankingPayload,
  type RankingPeriodKind,
  type RankingSettings,
} from './rankingModel'

type RankingDatabase = Database & {
  public: {
    Functions: {
      get_business_ranking: { Args: { business_id: string; period_kind: string }; Returns: Json }
      save_ranking_settings: { Args: { business_id: string; settings: Json }; Returns: Json }
      award_ranking_winners: { Args: { business_id: string; period_kind: string }; Returns: Json }
    }
    Tables: Database['public']['Tables'] & {
      profiles: {
        Row: Database['public']['Tables']['profiles']['Row'] & {
          ranking_nick?: string | null
          ranking_hidden?: boolean
        }
        Update: Database['public']['Tables']['profiles']['Update'] & {
          ranking_nick?: string | null
          ranking_hidden?: boolean
        }
      }
    }
  }
}

const api = (client: AppClient) => client as unknown as SupabaseClient<RankingDatabase>

export type RankingPrivacy = {
  rankingNick: string
  rankingHidden: boolean
}

export async function readRankingPrivacy(client: AppClient, userId: string): Promise<RankingPrivacy> {
  const { data, error } = await api(client)
    .from('profiles')
    .select('id,ranking_nick,ranking_hidden')
    .eq('id', userId)
    .single()
  if (error || !data || data.id !== userId) throw new Error('No pudimos cargar tu privacidad del ranking.')
  return {
    rankingNick: data.ranking_nick ?? '',
    rankingHidden: Boolean(data.ranking_hidden),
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
  const { data, error } = await api(client)
    .from('profiles')
    .update({ ranking_nick: nick || null, ranking_hidden: privacy.rankingHidden })
    .eq('id', userId)
    .select('id,ranking_nick,ranking_hidden')
    .single()
  if (error || !data || data.id !== userId) throw new Error('No pudimos guardar tu privacidad del ranking.')
  return {
    rankingNick: data.ranking_nick ?? '',
    rankingHidden: Boolean(data.ranking_hidden),
  }
}

export async function readBusinessRanking(
  client: AppClient,
  businessId: string,
  periodKind: RankingPeriodKind,
): Promise<BusinessRankingPayload> {
  const { data, error } = await api(client)
    .rpc('get_business_ranking', { business_id: businessId, period_kind: periodKind })
    .abortSignal(AbortSignal.timeout(15000))
  if (error) throw new Error('No pudimos cargar el ranking del comercio.')
  return parseBusinessRanking(data, businessId)
}

export async function saveRankingSettings(
  client: AppClient,
  businessId: string,
  settings: RankingSettings,
): Promise<BusinessRankingPayload> {
  if (!validRankingSettings(settings)) {
    throw new Error('Revisá los valores configurados para el ranking y sus premios.')
  }
  const { data, error } = await api(client)
    .rpc('save_ranking_settings', { business_id: businessId, settings: { ...settings } })
    .abortSignal(AbortSignal.timeout(15000))
  if (error) throw new Error('No pudimos guardar la configuración del ranking.')
  return parseBusinessRanking(data, businessId)
}

export async function awardRankingWinners(
  client: AppClient,
  businessId: string,
  periodKind: RankingPeriodKind,
): Promise<BusinessRankingPayload> {
  const { data, error } = await api(client)
    .rpc('award_ranking_winners', { business_id: businessId, period_kind: periodKind })
    .abortSignal(AbortSignal.timeout(15000))
  if (error) throw new Error('No pudimos acreditar los premios del cierre.')
  return parseBusinessRanking(data, businessId)
}
