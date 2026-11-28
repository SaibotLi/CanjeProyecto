import type {ReactNode} from 'react'
import type {AchievementId} from './achievementModel'
import './profile-frames.css'

type FrameKind = 'metal' | 'crystal' | 'moon' | 'new-year' | 'christmas' | 'neon'

function frameKind(frame: AchievementId | null): FrameKind | null {
  switch (frame) {
    case 'rank_diamond': case 'rank_emerald': return 'crystal'
    case 'quiet': return 'moon'
    case 'event_new_year': return 'new-year'
    case 'event_christmas': return 'christmas'
    case 'event_neon_night': return 'neon'
    case 'first': case 'regular': case 'ten_visits': case 'rank_gold': case 'rank_platinum': return 'metal'
    default: return null
  }
}

function Star({x, y, size = 1}: {x: number; y: number; size?: number}) {
  return <path transform={`translate(${x} ${y}) scale(${size})`} d="M0 -6 1.4 -1.4 6 0 1.4 1.4 0 6 -1.4 1.4 -6 0 -1.4 -1.4Z" fill="currentColor"/>
}

function Moon({x, y, size = 1}: {x: number; y: number; size?: number}) {
  return <path transform={`translate(${x} ${y}) scale(${size})`} d="M3 -8 A8 8 0 1 0 8 5 A7 7 0 0 1 3 -8Z" fill="currentColor"/>
}

function CrystalCluster({diamond}: {diamond: boolean}) {
  return <g strokeLinejoin="round" strokeWidth=".85">
    {diamond && <g className="frame-crystal-crown">
      <path className="frame-crystal-shadow" d="M12 22 9 -5 21 1 27 22 21 31Z"/>
      <path className="frame-crystal-light" d="M9 -5 21 1 17 16 12 22Z"/>
      <path className="frame-crystal-mid" d="M21 1 27 22 21 31 17 16Z"/>
    </g>}
    <path className="frame-crystal-shadow" d="M9 25 3 7 18 12 27 25 25 34 17 38Z"/>
    <path className="frame-crystal-light" d="M3 7 18 12 17 27 9 25Z"/>
    <path className="frame-crystal-mid" d="M18 12 27 25 25 34 17 27Z"/>
    <path className="frame-crystal-mid" d="M9 25 4 16 17 27 17 38Z"/>
    <path className="frame-crystal-shadow" d="M19 21 26 1 39 13 35 29 26 35Z"/>
    <path className="frame-crystal-light" d="M26 1 39 13 28 20 19 21Z"/>
    <path className="frame-crystal-mid" d="M28 20 39 13 35 29 26 35Z"/>
    <path className="frame-crystal-light" d="M11 33 0 40 12 43 24 35 17 28Z"/>
    <path className="frame-crystal-mid" d="M0 40 12 43 24 35 11 33Z"/>
    <path className="frame-crystal-shadow" d="M34 26 47 17 44 30 34 35 26 35Z"/>
    <path className="frame-crystal-light" d="M47 17 44 30 34 26Z"/>
    <path d="M3 7 17 27 25 34M26 1 28 20 26 35M0 40 11 33 24 35" fill="none" stroke="var(--frame-highlight)" strokeWidth=".75"/>
    <Star x={44} y={7} size={.8}/><Star x={8} y={49} size={.55}/>
  </g>
}

function Snowflake({x, y, size = 1}: {x: number; y: number; size?: number}) {
  return <g transform={`translate(${x} ${y}) scale(${size})`} stroke="currentColor" fill="none" strokeWidth="1.05" strokeLinecap="round">
    {[0,60,120].map(angle => <g key={angle} transform={`rotate(${angle})`}><path d="M0 -10V10M-3 -6 0 -3 3 -6M-3 6 0 3 3 6"/></g>)}
  </g>
}

function CornerArtwork({kind, frame}: {kind: FrameKind; frame: AchievementId | null}) {
  if (kind === 'crystal') return <CrystalCluster diamond={frame === 'rank_diamond'}/>
  if (kind === 'moon') return <g><path d="M7 36V19Q7 7 19 7H39" fill="none" stroke="currentColor" strokeWidth=".75" opacity=".65"/><Moon x={17} y={17} size={1.3}/><Star x={36} y={8} size={.8}/><Star x={8} y={36} size={.65}/><circle cx="28" cy="27" r="1.2" fill="currentColor"/></g>
  if (kind === 'new-year') return <g fill="none" stroke="currentColor" strokeWidth="1"><path d="M5 43V5H43M10 35V10H35M15 26V15H26M5 22 22 5M5 32 32 5"/><g transform="translate(30 27)">{Array.from({length:9},(_,i)=><path key={i} transform={`rotate(${i*40})`} d="M0 -5V-13" strokeLinecap="round"/>)}</g><Star x={30} y={27} size={.75}/><Star x={42} y={43} size={.4}/></g>
  if (kind === 'christmas') return <g><path d="M5 41V16Q5 5 16 5H42" fill="none" stroke="#9bcdb3" strokeWidth="1.1"/><path d="M8 12 17 8 14 18M16 6 25 3 22 12M5 21 1 29 10 25" fill="none" stroke="#8dc8a5" strokeWidth="1.5"/><circle cx="14" cy="12" r="2.5" fill="#f9bd67"/><circle cx="25" cy="5" r="2.6" fill="#ffdc98"/><circle cx="5" cy="27" r="2.6" fill="#ffab78"/><Snowflake x={32} y={30} size={1}/><Snowflake x={11} y={42} size={.55}/></g>
  if (kind === 'neon') return <g fill="none" strokeLinecap="round" strokeLinejoin="round"><path d="M5 39V15L15 5H45" stroke="var(--frame-highlight)" strokeWidth="2.5"/><path d="M10 32V18L18 10H35" stroke="var(--frame-accent)" strokeWidth="1.6"/><path d="M18 32 28 22M31 18 39 10" stroke="#f6bafa"/><Star x={35} y={33} size={1.1}/><Star x={7} y={44} size={.65}/></g>
  if (frame === 'rank_platinum') return <g fill="none" stroke="currentColor" strokeWidth="1.15"><path d="M4 40V15L15 4H40M9 32V18L18 9H32"/><path d="M14 3 25 14 14 25 3 14Z" fill="var(--frame-metal-low)"/><path d="M14 3 25 14 14 17 3 14Z" fill="var(--frame-metal-hi)" stroke="var(--frame-highlight)"/><path d="M14 17V25M14 17 25 14 14 3" stroke="var(--frame-highlight)"/><Star x={37} y={7} size={.65}/><Star x={7} y={37} size={.5}/></g>
  if (frame === 'rank_gold') return <g fill="none" stroke="currentColor" strokeWidth="1.2"><path d="M5 39V17L17 5H39M10 32V20L20 10H32"/><path d="M13 5 19 11 13 17 7 11Z" fill="var(--frame-metal-hi)" stroke="var(--frame-highlight)"/><path d="M22 12 29 12M12 22V29" stroke="var(--frame-highlight)"/><Star x={36} y={8} size={.65}/><Star x={8} y={36} size={.45}/></g>
  if (frame === 'ten_visits') return <g fill="none" strokeWidth="1.25" stroke="currentColor"><path d="M5 37V19Q5 5 19 5H37M10 25V19Q10 10 19 10H25"/><path d="M11 6 18 11 11 16 6 11Z" fill="var(--frame-metal-hi)" stroke="var(--frame-highlight)"/><circle cx="35" cy="5" r="1.4" fill="var(--frame-highlight)"/></g>
  return <g fill="none" stroke="currentColor" strokeWidth="1.3"><path d="M6 36V15L15 6H36M9 25V17L17 9H25"/><path d="M9 9 14 4 19 9 14 14Z" fill="var(--frame-metal-hi)" stroke="var(--frame-highlight)"/><Star x={35} y={6} size={.45}/></g>
}

function FrameField({kind}: {kind: FrameKind}) {
  return <span className="frame-field" aria-hidden="true">
    <svg viewBox="0 0 480 160" preserveAspectRatio="xMidYMid slice" className="frame-texture" focusable="false">
      {kind === 'crystal' && <g className="frame-facets">
        <path d="M0 0 145 0 94 71 0 111Z"/><path d="M145 0 255 0 231 49 94 71Z" opacity=".45"/><path d="M480 0 359 0 303 88 417 68Z"/><path d="M480 0 417 68 480 142Z" opacity=".7"/><path d="M0 111 94 71 150 160H0Z" opacity=".4"/><path d="M303 88 417 68 480 142 480 160 353 160Z"/><path d="M231 49 303 88 353 160 150 160 94 71Z" opacity=".25"/>
        <path className="frame-facet-lines" d="M0 111 94 71 145 0M94 71 231 49 255 0M94 71 150 160M231 49 303 88 359 0M303 88 417 68 480 0M417 68 480 142M303 88 353 160"/>
      </g>}
      {kind === 'moon' && <g opacity=".65"><Moon x={411} y={36} size={3.2}/><Moon x={75} y={130} size={1.15}/><Star x={365} y={22}/><Star x={448} y={95} size={1.2}/><Star x={20} y={44} size={.7}/><Star x={135} y={15} size={.75}/></g>}
      {kind === 'new-year' && <g opacity=".45" fill="none" stroke="currentColor">{[45,99,385,437].map((x,i)=><g key={x} transform={`translate(${x} ${i%2?126:24})`}>{Array.from({length:8},(_,j)=><path key={j} transform={`rotate(${j*45})`} d="M0 -7V-24" strokeWidth=".9"/>)}</g>)}</g>}
      {kind === 'christmas' && <g opacity=".44"><Snowflake x={425} y={34} size={2.3}/><Snowflake x={386} y={119} size={1.4}/><Snowflake x={42} y={117} size={1.2}/><Snowflake x={101} y={13}/></g>}
      {kind === 'neon' && <g fill="none" opacity=".4" stroke="currentColor"><path d="M-35 159 125 -1M-18 159 142 -1M330 160 490 0M357 160 517 0" strokeWidth="1.4"/><path d="M-25 160 135 0M340 160 500 0" strokeWidth="8" opacity=".16"/></g>}
      {kind !== 'metal' && <g opacity=".5">{[[18,17],[66,49],[104,135],[181,20],[249,140],[323,18],[359,124],[401,69],[462,136],[461,12]].map(([x,y],i)=><circle key={i} cx={x} cy={y} r={i%3===0?1.5:.8} fill="currentColor"/>)}<Star x={465} y={55} size={.55}/><Star x={38} y={103} size={.4}/></g>}
    </svg>
  </span>
}

export function ProfileFrameCard({frame, compact = false, avatar, name, title, business, badge}: {frame: AchievementId | null; compact?: boolean; avatar: ReactNode; name: string; title: string; business?: string; badge?: string}) {
  const kind = frameKind(frame)
  return <span className={`achievement-identity${compact ? ' achievement-identity-compact' : ''} reward-frame-${frame ?? 'default'}${kind ? ' achievement-identity-framed' : ''}${kind === 'crystal' ? ' achievement-identity-crystal' : ''}`}>
    {kind && <><FrameField kind={kind}/><span className={`frame-ornaments frame-ornaments-${kind}`} aria-hidden="true">{['tl','tr','bl','br'].map(corner=><svg key={corner} className={`frame-corner frame-corner-${corner}`} viewBox="0 0 52 52" focusable="false"><CornerArtwork kind={kind} frame={frame}/></svg>)}</span></>}
    <span className="frame-avatar">{avatar}</span>
    <span className="achievement-identity-copy">
      {!compact && <span className="eyebrow">{business ?? 'TU CUENTA'}</span>}
      <strong className="achievement-user-name">{name}</strong>
      <span className="achievement-equipped-title">{title}</span>
      {badge && !compact && <span className="achievement-equipped-badge">{badge}</span>}
    </span>
  </span>
}
