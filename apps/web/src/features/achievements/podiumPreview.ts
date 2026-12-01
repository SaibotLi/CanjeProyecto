import {achievements, type AchievementId, type AchievementProfile} from './achievementModel'

export function selectableFrames(profile: AchievementProfile | null | undefined): AchievementId[] {
  const frames = profile?.frame_unlocked ?? []
  return profile?.admin_preview === true
    ? [...new Set([...frames, ...achievements.filter(a => a.metric === 'ranking').map(a => a.id)])]
    : frames
}

export function isPodiumPreview(profile: AchievementProfile | null | undefined, id: AchievementId | null): boolean {
  return profile?.admin_preview === true && id !== null
    && achievements.some(a => a.id === id && a.metric === 'ranking')
    && !profile.frame_unlocked?.includes(id)
}
