export const achievements = [
  {id: 'account_verified', name: 'Ya est�s adentro', title: 'Reci�n llegado', icon: '?', description: 'Tu cuenta confirmada y tu primera compra abren tu historia.', metric: 'visits', target: 1, points: 15, recommended: true, frame: null},
  {id: 'first', name: 'Primera huella', title: 'Alma reci�n llegada', icon: '?', description: 'Todo gran v�nculo empieza por una visita.', metric: 'visits', target: 1, points: 35, recommended: true, frame: 'C�mic Pop Art'},
  {id: 'second_visit', name: 'Se ve que te gust�', title: 'Reincidente', icon: '?', description: 'Ya no fue casualidad: est�s de vuelta.', metric: 'visits', target: 2, points: 40, recommended: true, frame: 'Perrito'},
  {id: 'three_visits', name: '�Lo de siempre?', title: 'Habitual', icon: '?', description: 'Empezamos a conocer tus favoritos.', metric: 'visits', target: 3, points: 0, recommended: true, frame: 'Gatito'},
  {id: 'regular', name: 'De la casa', title: 'Parte del sal�n', icon: '?', description: 'Volver convierte un lugar en tu lugar.', metric: 'visits', target: 5, points: 50, recommended: true, frame: 'Bronce'},
  {id: 'ten_visits', name: 'Ya ten�s tu mesa', title: 'De la casa', icon: '?', description: 'Tu presencia ya es parte de la identidad del lugar.', metric: 'visits', target: 10, points: 0, recommended: true, frame: 'Plata'},
  {id: 'streak_4_weeks', name: 'Asistencia perfecta', title: 'Presente, profe', icon: '?', description: 'Cuatro semanas seguidas haciendo espacio para encontrarnos.', metric: 'weeks', target: 4, points: 75, recommended: true, frame: 'Demonio'},
  {id: 'quiet', name: 'Aliado de la calma', title: 'Guardi�n del encuentro', icon: '?', description: 'Eleg�s los momentos en los que hay tiempo para compartir.', metric: 'quiet', target: 3, points: 60, recommended: true, frame: 'Lun�tico'},
  {id: 'first_redemption', name: 'La primera invita la casa. de puntos', title: 'Estrenando beneficios', icon: '?', description: 'Disfrut� tu primer premio entregado en el comercio.', metric: 'redemptions', target: 1, points: 25, recommended: false, frame: null},
  {id: 'follow_ig', name: 'Ahora nos seguimos', title: 'En la misma sinton�a', icon: '?', description: 'Mostr� al equipo que segu�s la red oficial del local.', metric: 'manual', target: 1, points: 20, recommended: false, frame: 'Fantasma'},
  {id: 'story_mention', name: 'Salimos en tu historia', title: 'Cronista del sal�n', icon: '?', description: 'Mostr� al equipo una historia original en la que etiquetaste al local.', metric: 'manual', target: 1, points: 60, recommended: false, frame: 'Graffiti'},
  {id: 'rank_gold', name: 'Rango Oro', title: 'Nombre conocido', icon: '?', description: 'Una conexi�n que se hace notar.', metric: 'visits', target: 20, points: 0, recommended: true, frame: 'Oro'},
  {id: 'rank_platinum', name: 'Rango Platino', title: 'Referente del sal�n', icon: '?', description: 'Tu constancia habla por vos.', metric: 'visits', target: 35, points: 0, recommended: true, frame: 'Platino'},
  {id: 'rank_emerald', name: 'Rango Esmeralda', title: 'Guardi�n de la casa', icon: '?', description: 'Una historia que dej� su marca.', metric: 'visits', target: 50, points: 0, recommended: true, frame: 'Esmeralda'},
  {id: 'rank_diamond', name: 'Rango Diamante', title: 'Leyenda de la casa', icon: '?', description: 'El m�ximo reconocimiento a tu fidelidad.', metric: 'visits', target: 75, points: 0, recommended: true, frame: 'Diamante'},
  {id: 'event_new_year', name: 'Brindis de A�o Nuevo', title: 'Gala Dorada', icon: '?', description: 'Celebr� el a�o nuevo con una compra confirmada del 30 de diciembre al 2 de enero, inclusive, o una acreditaci�n del equipo.', metric: 'manual', target: 1, points: 0, recommended: true, frame: 'A�o Nuevo'},
  {id: 'event_christmas', name: 'Esp�ritu Navide�o', title: 'Invierno Festivo', icon: '?', description: 'Compart� las fiestas con una compra confirmada del 23 al 26 de diciembre, inclusive, o una acreditaci�n del equipo.', metric: 'manual', target: 1, points: 0, recommended: true, frame: 'Navidad'},
  {id: 'event_neon_night', name: 'Aniversario del Local', title: 'Noche Ne�n', icon: '?', description: 'Particip� en una noche especial y ped� al equipo que confirme tu visita.', metric: 'manual', target: 1, points: 0, recommended: true, frame: 'Noche Ne�n'},
  {id: 'redemptions_3', name: 'Maestro Cervecero', title: 'Maestro Cervecero', icon: '?', description: 'Tres premios entregados en barra.', metric: 'redemptions', target: 3, points: 0, recommended: true, frame: 'Maestro Cervecero'},
  {id: 'redemptions_5', name: 'Modo Arcade', title: 'Jugador Arcade', icon: '?', description: 'Cinco premios entregados en barra.', metric: 'redemptions', target: 5, points: 0, recommended: true, frame: 'Arcade'},
  {id: 'event_sakura', name: 'Primavera en el local', title: 'Esp�ritu de primavera', icon: '?', description: 'Compra del 20 al 23 de septiembre o validaci�n presencial.', metric: 'manual', target: 1, points: 0, recommended: true, frame: 'Sakura'},
  {id: 'event_halloween', name: 'Noche Espectral', title: 'Sombra de la noche', icon: '?', description: 'Compra del 29 de octubre al 1 de noviembre o validaci�n presencial.', metric: 'manual', target: 1, points: 0, recommended: true, frame: 'Noche Espectral'},
  {id: 'event_rubi', name: 'Brindis Especial', title: 'Coraz�n rub�', icon: '?', description: 'Compra el 14 de febrero o el 20 de julio o validaci�n presencial.', metric: 'manual', target: 1, points: 0, recommended: true, frame: 'Rub�'},
  {id: 'rank_retro', name: 'Cl�sico de la casa', title: 'Cl�sico de la casa', icon: '?', description: 'Quince fechas distintas con compras confirmadas.', metric: 'visits', target: 15, points: 0, recommended: true, frame: 'Retrotoon'},
  {id: 'rank_cyber', name: 'Noche Cyber', title: 'Viajero Cyber', icon: '?', description: 'Treinta fechas distintas con compras confirmadas.', metric: 'visits', target: 30, points: 0, recommended: true, frame: 'Cyber'},
  {id: 'rank_imperial', name: 'Edici�n Imperial', title: 'Honor imperial', icon: '?', description: 'Cuarenta fechas distintas con compras confirmadas.', metric: 'visits', target: 40, points: 0, recommended: true, frame: 'Imperial'},
  {id: 'founder_vip', name: 'Fundador', title: 'Fundador', icon: '?', description: 'Reconocimiento presencial del comercio a clientes pioneros.', metric: 'manual', target: 1, points: 0, recommended: true, frame: 'Fundador'},
  {id: 'monthly_top_1', name: 'Campe�n mensual', title: 'Campe�n del mes', icon: '??', description: 'Finaliz� primero en el ranking mensual del comercio.', metric: 'ranking', target: 1, points: 0, recommended: true, frame: 'Campe�n mensual'},
  {id: 'monthly_top_2', name: 'Subcampe�n mensual', title: 'Subcampe�n del mes', icon: '??', description: 'Finaliz� segundo en el ranking mensual del comercio.', metric: 'ranking', target: 1, points: 0, recommended: true, frame: 'Subcampe�n mensual'},
  {id: 'monthly_top_3', name: 'Podio mensual', title: 'Tercer puesto del mes', icon: '??', description: 'Finaliz� tercero en el ranking mensual del comercio.', metric: 'ranking', target: 1, points: 0, recommended: true, frame: 'Podio mensual'},
] as const
export type AchievementId = typeof achievements[number]['id']
export const achievementIds = achievements.map(a => a.id)
export const rankIds: AchievementId[] = ['regular', 'ten_visits', 'rank_retro', 'rank_gold', 'rank_cyber', 'rank_platinum', 'rank_imperial', 'rank_emerald', 'rank_diamond']
export const eventIds = ['event_new_year', 'event_christmas', 'event_neon_night', 'event_sakura', 'event_halloween', 'event_rubi'] as const
export type SeasonalAchievementId = typeof eventIds[number]
export const manualIds = ['follow_ig', 'story_mention', 'founder_vip', ...eventIds] as const
export type ManualAchievementId = typeof manualIds[number]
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
  active_ids?: AchievementId[]
}
export const defaultSettings: AchievementSettings = {
  enabled: false,
  first_goal: 1,
  regular_goal: 5,
  quiet_goal: 3,
  quiet_days: [1, 2, 3, 4],
  quiet_start: 17,
  quiet_end: 20,
  first_bonus: 35,
  regular_bonus: 50,
  quiet_bonus: 60,
  active_ids: achievements.filter(a => a.recommended).map(a => a.id),
}
export type AchievementProfile = {
  admin_preview?: boolean
  enabled: boolean
  claims_enabled?: boolean
  balance?: string | null
  settings: AchievementSettings
  visits: number
  quiet_visits: number
  progress?: Partial<Record<AchievementId, number>>
  unlocked: AchievementId[]
  frame_unlocked?: AchievementId[]
  real_unlocked?: AchievementId[]
  claimed_bonuses?: AchievementId[]
  claimed_bonus_points?: Partial<Record<AchievementId, number>>
  title: AchievementId | null
  frame: AchievementId | null
}
export function isAchievementId(value: unknown): value is AchievementId {
  return achievementIds.includes(value as AchievementId)
}
export function isManualAchievementId(value: unknown): value is ManualAchievementId {
  return manualIds.includes(value as ManualAchievementId)
}
export function isSeasonalAchievementId(value: unknown): value is SeasonalAchievementId {
  return eventIds.some(id => id === value)
}
const validBonus = (n: number | undefined) => n === undefined || (Number.isInteger(n) && n >= 0 && n <= 500)
const validIds = (v: unknown): v is AchievementId[] => Array.isArray(v) && v.every(isAchievementId) && new Set(v).size === v.length
const natural = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0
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
    && (s.active_ids === undefined || validIds(s.active_ids))
}
export function activeIds(settings: AchievementSettings): AchievementId[] {
  return settings.active_ids ?? defaultSettings.active_ids!
}
/** Add the new catalog selections without enabling the program, changing
 * bonus rules, or reactivating any other achievement the merchant disabled. */
export function enableSeasonalAchievements(settings: AchievementSettings): AchievementSettings {
  return {...settings, active_ids: [...new Set([...activeIds(settings), ...eventIds])]}
}
export function readAchievementProfile(value: unknown): AchievementProfile {
  if (!value || typeof value !== 'object') throw Error('Respuesta de logros inv�lida.')
  const p = value as AchievementProfile
  if (
    (p.admin_preview !== undefined && typeof p.admin_preview !== 'boolean')
    || typeof p.enabled !== 'boolean'
    || (p.claims_enabled !== undefined && typeof p.claims_enabled !== 'boolean')
    || (p.balance !== undefined && p.balance !== null && (typeof p.balance !== 'string' || !/^-?[0-9]+$/.test(p.balance)))
    || !p.settings || !validSettings(p.settings)
    || !validIds(p.unlocked)
    || (p.real_unlocked !== undefined && !validIds(p.real_unlocked))
    || (p.claimed_bonuses !== undefined && !validIds(p.claimed_bonuses))
    || (p.frame_unlocked !== undefined && !validIds(p.frame_unlocked))
    || ![p.visits, p.quiet_visits].every(natural)
    || (p.progress !== undefined && (!p.progress || typeof p.progress !== 'object' || Array.isArray(p.progress) || !Object.entries(p.progress).every(([id, n]) => isAchievementId(id) && natural(n))))
    || (p.claimed_bonus_points !== undefined && (!p.claimed_bonus_points || typeof p.claimed_bonus_points !== 'object' || Array.isArray(p.claimed_bonus_points) || !Object.entries(p.claimed_bonus_points).every(([id, n]) => isAchievementId(id) && natural(n) && n > 0 && n <= 500 && p.claimed_bonuses?.includes(id))))
  ) throw Error('Respuesta de logros inv�lida.')
  const unlocked = (p.enabled || p.admin_preview === true) ? p.unlocked : []
  // Old servers exposed three cosmetic frames; a Phase 1 server authorizes them independently.
  const frames = (p.frame_unlocked ?? p.unlocked.filter(id => id === 'regular' || (['first', 'quiet'].includes(id) && p.frame === id)))
    .filter(id => unlocked.includes(id) && (id === 'first' || achievements.some(a => a.id === id && a.frame !== null)))
  return {
    ...p,
    unlocked,
    real_unlocked: p.real_unlocked ?? (p.admin_preview ? [] : unlocked),
    claimed_bonuses: p.claimed_bonuses ?? [],
    frame_unlocked: frames,
    title: unlocked.includes(p.title as AchievementId) ? p.title : null,
    frame: frames.includes(p.frame as AchievementId) ? p.frame : null,
  }
}
export const weekdayLabels = ['Dom', 'Lun', 'Mar', 'Mi�', 'Jue', 'Vie', 'S�b']
export function goalOf(id: AchievementId, settings: AchievementSettings): number {
  if (id === 'first') return settings.first_goal
  if (id === 'regular') return settings.regular_goal
  if (id === 'quiet') return settings.quiet_goal
  return achievements.find(a => a.id === id)!.target
}
export function progressOf(id: AchievementId, profile: AchievementProfile): number {
  const metric = achievements.find(a => a.id === id)!.metric
  return profile.progress?.[id] ?? (metric === 'quiet' ? profile.quiet_visits : metric === 'visits' ? profile.visits : 0)
}
export function progressUnit(id: AchievementId): string {
  if (isSeasonalAchievementId(id) && id !== 'event_neon_night') return 'celebraciones'
  const metric = achievements.find(a => a.id === id)!.metric
  if (metric === 'ranking') return 'podios confirmados'
  return metric === 'weeks' ? 'semanas' : metric === 'redemptions' ? 'entregas' : metric === 'manual' ? 'validaciones' : 'd�as'
}
export function conditionText(id: AchievementId, settings: AchievementSettings) {
  const goal = goalOf(id, settings)
  if (id.startsWith('monthly_top_')) return 'Finaliz� en el puesto ' + id.slice(-1) + ' del ranking mensual y esper� el cierre oficial.'
  if (id === 'quiet') return `${goal} d�as con una compra registrada, ${settings.quiet_days.map(d => weekdayLabels[d]).join(', ')} de ${settings.quiet_start}:00 a ${settings.quiet_end}:00.`
  if (id === 'streak_4_weeks') return 'Compras en cuatro semanas consecutivas (lunes a domingo).'
  if (id === 'first_redemption') return 'Un premio efectivamente entregado en barra.'
  if (id === 'account_verified') return 'Cuenta verificada y primera compra confirmada.'
  if (id === 'event_christmas') return 'Una compra confirmada del 23 al 26 de diciembre (hora local), o validaci�n presencial del equipo con una compra confirmada.'
  if (id === 'event_new_year') return 'Una compra confirmada del 30 de diciembre al 2 de enero (hora local), o validaci�n presencial del equipo con una compra confirmada.'
  if (id === 'event_sakura' || id === 'event_halloween' || id === 'event_rubi') return achievements.find(a => a.id === id)!.description + ' (hora local del comercio).'
  if (id === 'redemptions_3' || id === 'redemptions_5') return `${goal} premios efectivamente entregados en barra.`
  if (isManualAchievementId(id)) return 'Una compra confirmada y validaci�n presencial del equipo.'
  return `${goal} ${goal === 1 ? 'd�a con una compra registrada' : 'd�as distintos con compras registradas'}.`
}
export function bonusOf(id: AchievementId, settings: AchievementSettings): number {
  if (id === 'first') return settings.first_bonus ?? 35
  if (id === 'regular') return settings.regular_bonus ?? 50
  if (id === 'quiet') return settings.quiet_bonus ?? 60
  return achievements.find(a => a.id === id)!.points
}
export function frameName(id: AchievementId) {
  return achievements.find(a => a.id === id)?.frame ?? (id === 'first' ? 'Cobre (cl�sico)' : id === 'quiet' ? 'Aurora (cl�sico)' : null)
}
export function visibleAchievements(profile: AchievementProfile) {
  const active = activeIds(profile.settings)
  return achievements.filter(a => active.includes(a.id) || profile.claimed_bonuses?.includes(a.id))
}