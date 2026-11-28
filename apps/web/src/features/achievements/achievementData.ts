import type {SupabaseClient} from '@supabase/supabase-js'
import type {Database, Json} from '../../../../../supabase/types/database.types'
import type {AppClient} from '../auth/authData'
import {readAchievementProfile, validSettings, type AchievementId, type AchievementSettings} from './achievementModel'

type AchievementDatabase = Database & {
  public: {
    Functions: {
      achievement_profile: {Args: {target_business: string}; Returns: Json}
      equip_achievement: {Args: {target_business: string; selected_title: string | null; selected_frame: string | null}; Returns: Json}
      save_achievement_settings: {Args: {target_business: string; settings: Json}; Returns: Json}
      claim_achievement_bonus: {Args: {target_business: string; achievement_id: string}; Returns: Json}
    }
  }
}

const api = (client: AppClient) => client as unknown as SupabaseClient<AchievementDatabase>

export async function readAchievements(client: AppClient, businessId: string) {
  const {data, error} = await api(client).rpc('achievement_profile', {target_business: businessId})
  if (error) throw Error('No pudimos cargar los logros. Reintentá; si persiste, el comercio debe verificar su configuración.')
  return readAchievementProfile(data)
}

export async function equipAchievement(client: AppClient, businessId: string, title: AchievementId | null, frame: AchievementId | null) {
  const {data, error} = await api(client).rpc('equip_achievement', {target_business: businessId, selected_title: title, selected_frame: frame})
  if (error) throw Error('No pudimos equipar esa recompensa. Actualizá tus logros e intentá de nuevo.')
  return readAchievementProfile(data)
}

export async function saveAchievementSettings(client: AppClient, businessId: string, settings: AchievementSettings) {
  if (!validSettings(settings)) throw Error('Revisá las metas, los días, los bonus (0–500) y el horario (inicio anterior al fin).')
  const {data, error} = await api(client).rpc('save_achievement_settings', {target_business: businessId, settings: {...settings}})
  if (error) throw Error('No pudimos guardar la configuración de logros. Verificá tus permisos e intentá de nuevo.')
  return readAchievementProfile(data)
}

export async function claimAchievementBonus(client: AppClient, businessId: string, achievementId: AchievementId) {
  const {data, error} = await api(client).rpc('claim_achievement_bonus', {target_business: businessId, achievement_id: achievementId})
  if (error) throw Error('No pudimos acreditar los puntos del logro. Verificá haberlo desbloqueado con compras confirmadas.')
  return readAchievementProfile(data)
}
