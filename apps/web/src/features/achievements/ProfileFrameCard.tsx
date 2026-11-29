import type {CSSProperties, ReactNode} from 'react'
import type {AchievementId} from './achievementModel'
import artwork from './frameArtwork'
import {PointsBadge} from '../../components/PointsBadge'
import {formatPoints} from '../loyalty/loyaltyData'
import './profile-frames.css'

export function ProfileFrameCard({frame, compact = false, avatar, name, title, business, badge, balance}: {frame: AchievementId | null; compact?: boolean; avatar: ReactNode; name: string; title: string; business?: string; badge?: string; balance?: string | null}) {
  const artId = frame === 'first' ? 'regular' : frame
  const art = artId && Object.hasOwn(artwork, artId) ? artwork[artId as keyof typeof artwork] : null
  const style = art ? {
    '--art-ratio': art.width / art.height,
    '--avatar-x': art.avatarX + '%',
    '--avatar-y': art.avatarY + '%',
    '--avatar-size': art.avatarSize + '%',
    '--copy-x': art.copyX + '%',
    '--copy-right': art.copyRight + '%',
    '--copy-y': art.copyY + '%',
  } as CSSProperties : undefined
  return <span style={style} className={`achievement-identity${compact ? ' achievement-identity-compact' : ''} reward-frame-${frame ?? 'default'}${art ? ' achievement-identity-framed' : ''}${frame === 'rank_diamond' ? ' achievement-identity-hexagon' : ''}`}>
    {art && <img className="frame-artwork" src={`/frames/${artId}.webp`} alt="" aria-hidden="true" width={art.width} height={art.height} decoding="async" draggable={false}/>}
    <span className="frame-avatar">{avatar}</span>
    <span className="achievement-identity-copy">
      {!compact && <span className="eyebrow">{business ?? 'TU CUENTA'}</span>}
      <strong className="achievement-user-name" title={name}>{name}</strong>
      <span className="achievement-equipped-title">{title}</span>
      {balance != null && <span className="achievement-identity-points"><PointsBadge negative={balance.startsWith('-')}>{formatPoints(balance)} PTS</PointsBadge></span>}
      {badge && !compact && <span className="achievement-equipped-badge">{badge}</span>}
    </span>
  </span>
}
