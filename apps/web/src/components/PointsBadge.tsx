import type {ReactNode} from 'react'
import './points-badge.css'
export function PointsBadge({children,large=false,negative=false}:{children:ReactNode;large?:boolean;negative?:boolean}){return <span className={`points-badge${large?' points-badge-large':''}${negative?' points-badge-negative':''}`}><span className="points-badge-bolt" aria-hidden="true">⚡</span><span>{children}</span></span>}
