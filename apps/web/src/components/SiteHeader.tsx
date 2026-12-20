import type { ReactNode } from 'react'
import {ProfilePopover} from '../features/achievements/ProfileRewards'
import {BusinessBrand} from '../features/business/BusinessBrand'

export function SiteHeaderFrame({ brand, profile }: { brand: ReactNode; profile: ReactNode }) {
  return <header className="site-header">
    <div className="header-inner">
      {brand}
      {profile}
    </div>
  </header>
}

export function SiteHeader({ avatarOnly = false }: { avatarOnly?: boolean }) {
  return <SiteHeaderFrame brand={<BusinessBrand />} profile={<ProfilePopover avatarOnly={avatarOnly} />} />
}
