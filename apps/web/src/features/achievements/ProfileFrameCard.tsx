import {useState} from 'react'
import type {CSSProperties, ReactNode} from 'react'
import type {AchievementId} from './achievementModel'
import artwork from './frameArtwork'
import {PointsBadge} from '../../components/PointsBadge'
import {formatPoints} from '../loyalty/loyaltyData'
import './profile-frames.css'

export function ProfileFrameCard({frame, compact = false, avatar, name, title, business, badge, balance, onEditName, onEditAvatar}: {frame: AchievementId | null; compact?: boolean; avatar: ReactNode; name: string; title: string; business?: string; badge?: string; balance?: string | null; onEditName?:()=>void; onEditAvatar?:()=>void}) {
  const [failedArt,setFailedArt]=useState<string|null>(null)
  const artId = frame
  const art = artId && artId!==failedArt && Object.hasOwn(artwork, artId) ? artwork[artId as keyof typeof artwork] : null
  const style = art ? {
    '--art-ratio': art.width / art.height,
    '--avatar-x': art.avatarX + '%',
    '--avatar-y': art.avatarY + '%',
    '--avatar-size': art.avatarSize + '%',
    '--copy-x': art.copyX + '%',
    '--copy-right': art.copyRight + '%',
    '--copy-y': art.copyY + '%',
  } as CSSProperties : undefined
  const points = balance == null ? null : <span className="achievement-identity-points"><PointsBadge negative={balance.startsWith('-')}>{formatPoints(balance)} PTS</PointsBadge></span>
  const separatePoints = !!art && points !== null
  return <span style={style} className={`achievement-identity${compact ? ' achievement-identity-compact' : ''} reward-frame-${artId===failedArt ? 'default' : frame ?? 'default'}${art ? ' achievement-identity-framed' : ''}${art && frame === 'rank_diamond' ? ' achievement-identity-hexagon' : ''}${separatePoints ? ' achievement-identity-points-separated' : ''}`}>
    {art && <img className="frame-artwork" src={`/frames/${artId}.webp${artId?.startsWith("monthly_top_") ? "?v=565" : ""}`} alt="" aria-hidden="true" width={art.width} height={art.height} decoding="async" onError={()=>setFailedArt(artId)}/>}
    <span className="frame-avatar">{avatar}{onEditAvatar&&<button type="button" className="quick-profile-avatar" aria-label="Cambiar foto de perfil" onClick={onEditAvatar}/>}</span>
    <span className="achievement-identity-copy">
      {points}
      {!compact && <span className="eyebrow">{business ?? 'TU CUENTA'}</span>}
      {onEditName?<button type="button" className="achievement-user-name quick-profile-name" aria-label="Editar nombre o apodo" onClick={onEditName}>{name}</button>:<strong className="achievement-user-name">{name}</strong>}
      <span className="achievement-equipped-title">{title}</span>
      {badge && !compact && <span className="achievement-equipped-badge">{badge}</span>}
    </span>
  </span>
}
