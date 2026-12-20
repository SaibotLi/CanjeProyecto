import type {ReactNode} from 'react'
import type {DeliveryStatus} from './deliveryModel'

type TrackingStage = Extract<DeliveryStatus, 'pending' | 'preparing' | 'on_the_way' | 'delivered'>

const glyphs: Record<TrackingStage, ReactNode> = {
  pending: <>
    <path className="icon-tray" d="M3.5 14.5H7.5L9.2 16.8H14.8L16.5 14.5H20.5V19L18.8 20.8H5.2L3.5 19V14.5Z" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="miter"/>
    <g className="icon-ticket">
      <path d="M7.5 3.2H16.5V7.4L15 8.6L16.5 9.8V14.5H7.5V9.8L9 8.6L7.5 7.4V3.2Z" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="miter"/>
      <path d="M10.2 6.6H13.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square"/>
      <path d="M10.2 10.6H13" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square"/>
    </g>
    <path className="icon-sweep" d="M6 14.5H18" stroke="var(--delivery-icon-accent, var(--color-primary))" strokeWidth="1.9" strokeLinecap="square"/>
  </>,
  preparing: <>
    <path className="icon-tray" d="M3 18.8H21" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square"/>
    <path d="M4.5 18.8L5.8 16.5H18.2L19.5 18.8" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="miter"/>
    <g className="icon-cloche">
      <path d="M5.8 16.5V14.2C5.8 10.3 8.5 7.6 12 7.6C15.5 7.6 18.2 10.3 18.2 14.2V16.5" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="miter"/>
      <path d="M10.3 7.6V5.6H13.7V7.6" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="miter"/>
    </g>
    <g className="icon-steam">
      <path d="M7.6 5.2L6.2 3.2" stroke="var(--delivery-icon-accent, var(--color-primary))" strokeWidth="1.8" strokeLinecap="square"/>
      <path d="M12 3.8V2.2" stroke="var(--delivery-icon-accent, var(--color-primary))" strokeWidth="1.8" strokeLinecap="square"/>
      <path d="M16.4 5.2L17.8 3.2" stroke="var(--delivery-icon-accent, var(--color-primary))" strokeWidth="1.8" strokeLinecap="square"/>
    </g>
    <path className="icon-pulse" d="M4 11.4A8.7 8.7 0 0 1 7.2 6.8M20 11.4A8.7 8.7 0 0 0 16.8 6.8" stroke="var(--delivery-icon-accent, var(--color-primary))" strokeWidth="1.6" strokeLinecap="square"/>
  </>,
  on_the_way: <>
    <g className="icon-trails">
      <path d="M2.5 8.8H6.2" stroke="var(--delivery-icon-accent, var(--color-primary))" strokeWidth="1.8" strokeLinecap="square"/>
      <path d="M1.5 12.2H5.6" stroke="currentColor" strokeWidth="1.75" strokeLinecap="square"/>
      <path d="M3 15.6H6.2" stroke="var(--delivery-icon-accent, var(--color-primary))" strokeWidth="1.8" strokeLinecap="square"/>
    </g>
    <g className="icon-parcel">
      <path d="M10.4 6.2H19L21 8.2V16.4L19 18.4H10.4L8.4 16.4V8.2L10.4 6.2Z" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="miter"/>
      <path d="M14.7 6.2V9.8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="square"/>
      <path className="icon-sweep" d="M12.2 12.8H17.2M15.1 10.6L17.4 12.8L15.1 15" stroke="var(--delivery-icon-accent, var(--color-primary))" strokeWidth="1.85" strokeLinecap="square" strokeLinejoin="miter"/>
    </g>
  </>,
  delivered: <>
    <g className="icon-box">
      <path d="M18.8 11.4V7.2L16.3 4.7H7.3L4.8 7.2V16.8L7.3 19.3H11.2" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="miter" strokeLinecap="square"/>
      <path d="M4.8 8.6H18.8" stroke="currentColor" strokeWidth="1.7"/>
      <path d="M11.8 4.7V8.6" stroke="currentColor" strokeWidth="1.7"/>
    </g>
    <path className="icon-sweep" d="M7.8 4.7H15.8" stroke="var(--delivery-icon-accent, var(--color-primary))" strokeWidth="1.9" strokeLinecap="square"/>
    <path className="icon-check" d="M13.2 16.5L15.7 19L20.6 13.7" stroke="var(--delivery-icon-accent, var(--color-primary))" strokeWidth="2.15" strokeLinecap="square" strokeLinejoin="miter"/>
  </>,
}

export function DeliveryStageGlyph({stage}: {stage: TrackingStage}) {
  return <svg className="delivery-stage-glyph" data-glyph={stage} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    {glyphs[stage]}
  </svg>
}
