export const achievementIds = ['first', 'regular', 'quiet'] as const
export type AchievementId = typeof achievementIds[number]
export type AchievementSettings = {
  enabled: boolean
  first_goal: number
  regular_goal: number
  quiet_goal: number
  quiet_days: number[]
  quiet_start: number
  quiet_end: number
  first_bonus?: number
  regular_bonus?: number
  quiet_bonus?: number
}
export const defaultSettings: AchievementSettings = {
  enabled: false,
  first_goal: 1,
  regular_goal: 3,
  quiet_goal: 3,
  quiet_days: [1, 2, 3, 4],
  quiet_start: 17,
  quiet_end: 20,
  first_bonus: 50,
  regular_bonus: 100,
  quiet_bonus: 80,
}
export const achievements = [
  {id: 'first', name: 'Primera huella', title: 'Alma recién llegada', icon: '✦', description: 'Todo gran vínculo empieza por una visita.', frame: 'Cobre · borde grabado y luz cálida', goal: 'first_goal', bonus: 'first_bonus'},
  {id: 'regular', name: 'De la casa', title: 'Parte del salón', icon: '◆', description: 'Volver convierte un lugar en tu lugar.', frame: 'Oro · doble línea y un pulso de luz', goal: 'regular_goal', bonus: 'regular_bonus'},
  {id: 'quiet', name: 'Aliado de la calma', title: 'Guardián del encuentro', icon: '✺', description: 'Elegís esos momentos en los que hay tiempo para compartir.', frame: 'Aurora · destellos turquesa y violeta', goal: 'quiet_goal', bonus: 'quiet_bonus'},
] as const
export type AchievementProfile = {
  admin_preview?: boolean
  enabled: boolean
  settings: AchievementSettings
  visits: number
  quiet_visits: number
  unlocked: AchievementId[]
  real_unlocked?: AchievementId[]
  claimed_bonuses?: AchievementId[]
  title: AchievementId | null
  frame: AchievementId | null
}
export function isAchievementId(value: unknown): value is AchievementId {
  return achievementIds.includes(value as AchievementId)
}
const validBonus = (n: number | undefined) => n === undefined || (Number.isInteger(n) && n >= 0 && n <= 500)
export function validSettings(s: AchievementSettings) {
  return typeof s.enabled === 'boolean'
    && [s.first_goal, s.regular_goal, s.quiet_goal].every(n => Number.isInteger(n) && n >= 1 && n <= 365)
    && s.regular_goal >= s.first_goal
    && Array.isArray(s.quiet_days) && s.quiet_days.length > 0 && s.quiet_days.length <= 7
    && s.quiet_days.every(d => Number.isInteger(d) && d >= 0 && d <= 6)
    && new Set(s.quiet_days).size === s.quiet_days.length
    && Number.isInteger(s.quiet_start) && Number.isInteger(s.quiet_end)
    && s.quiet_start >= 0 && s.quiet_end <= 24 && s.quiet_start < s.quiet_end
    && validBonus(s.first_bonus) && validBonus(s.regular_bonus) && validBonus(s.quiet_bonus)
}
export function readAchievementProfile(value: unknown): AchievementProfile {
  if (!value || typeof value !== 'object') throw Error('Respuesta de logros inválida.')
  const p = value as AchievementProfile
  if (
    (p.admin_preview !== undefined && typeof p.admin_preview !== 'boolean')
    || typeof p.enabled !== 'boolean'
    || !p.settings || !validSettings(p.settings)
    || !Array.isArray(p.unlocked) || !p.unlocked.every(isAchievementId)
    || (p.real_unlocked !== undefined && (!Array.isArray(p.real_unlocked) || !p.real_unlocked.every(isAchievementId)))
    || (p.claimed_bonuses !== undefined && (!Array.isArray(p.claimed_bonuses) || !p.claimed_bonuses.every(isAchievementId)))
    || ![p.visits, p.quiet_visits].every(n => Number.isInteger(n) && n >= 0)
  ) {
    throw Error('Respuesta de logros inválida.')
  }
  // Never render an equipped reward the server does not currently validate.
  return {
    ...p,
    real_unlocked: p.real_unlocked ?? (p.admin_preview ? [] : p.unlocked),
    claimed_bonuses: p.claimed_bonuses ?? [],
    title: (p.enabled || p.admin_preview === true) && p.unlocked.includes(p.title as AchievementId) ? p.title : null,
    frame: (p.enabled || p.admin_preview === true) && p.unlocked.includes(p.frame as AchievementId) ? p.frame : null,
  }
}
export const weekdayLabels = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
export function conditionText(id: AchievementId, settings: AchievementSettings) {
  const goal = settings[achievements.find(a => a.id === id)!.goal]
  return id === 'quiet'
    ? `${goal} días con una compra registrada, ${settings.quiet_days.map(d => weekdayLabels[d]).join(', ')} de ${settings.quiet_start}:00 a ${settings.quiet_end}:00.`
    : `${goal} ${goal === 1 ? 'día con una compra registrada' : 'días distintos con compras registradas'}.`
}
export function bonusOf(id: AchievementId, settings: AchievementSettings): number {
  const key = achievements.find(a => a.id === id)!.bonus
  return settings[key] ?? 0
}
