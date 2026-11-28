import type {AppClient} from '../auth/authData'
import {customerCode} from '../loyalty/loyaltyData'
import {readAchievementProfile, validSettings, isManualAchievementId, type AchievementId, type AchievementSettings, type ManualAchievementId} from './achievementModel'

export async function readAchievements(client: AppClient, businessId: string) {
  const {data, error} = await client.rpc('achievement_profile', {target_business: businessId})
  if (error) throw Error('No pudimos cargar los logros. Reintentá; si persiste, el comercio debe verificar su configuración.')
  return readAchievementProfile(data)
}

export async function equipAchievement(client: AppClient, businessId: string, title: AchievementId | null, frame: AchievementId | null) {
  const {data, error} = await client.rpc('equip_achievement', {target_business: businessId, selected_title: title, selected_frame: frame})
  if (error) throw Error('No pudimos equipar esa recompensa. Actualizá tus logros e intentá de nuevo.')
  return readAchievementProfile(data)
}

export async function saveAchievementSettings(client: AppClient, businessId: string, settings: AchievementSettings) {
  if (!validSettings(settings)) throw Error('Revisá las metas, los días, los bonus (0-500) y el horario (inicio anterior al fin).')
  const {data, error} = await client.rpc('save_achievement_settings', {target_business: businessId, settings: {...settings}})
  if (error) throw Error('No pudimos guardar la configuración de logros. Verificá tus permisos e intentá de nuevo.')
  return readAchievementProfile(data)
}

export async function claimAchievementBonus(client: AppClient, businessId: string, achievementId: AchievementId) {
  const {data, error} = await client.rpc('claim_achievement_bonus', {target_business: businessId, achievement_id: achievementId})
  if (error) throw Error('No pudimos acreditar los puntos del logro. Verificá haberlo desbloqueado con compras confirmadas.')
  return readAchievementProfile(data)
}

export async function awardManualAchievement(client: AppClient, businessId: string, code: string, id: ManualAchievementId) {
  if (!isManualAchievementId(id)) throw Error('Elegí un logro de validación presencial.')
  const {data, error} = await client.rpc('award_manual_achievement', {target_business: businessId, customer_code: customerCode(code), achievement_id: id})
  if (error) {
    if (error.message === 'self_award_forbidden') throw Error('No podés aprobar logros de tu propia cuenta.')
    if (error.message === 'purchase_required') throw Error('El cliente necesita al menos una compra confirmada antes de recibir este logro.')
    if (error.message === 'achievement_disabled') throw Error('Este logro no está activo. Un administrador puede habilitarlo en Mi comercio.')
    throw Error('No pudimos confirmar el logro. Revisá los permisos y volvé a intentar.')
  }
  if (!data || typeof data !== 'object' || Array.isArray(data) || data.achievement_id !== id || data.awarded !== true || typeof data.already_awarded !== 'boolean') {
    throw Error('No pudimos comprobar la aprobación. Reintentá la misma acción; no se duplicará.')
  }
  return {alreadyAwarded: data.already_awarded}
}
