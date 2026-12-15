import {ProfilePopover} from '../features/achievements/ProfileRewards'
import {BusinessBrand} from '../features/business/BusinessBrand'

export function SiteHeader({avatarOnly = false}: {avatarOnly?: boolean}) {
  return <header className="site-header">
    <div className="header-inner">
      <BusinessBrand />
      <ProfilePopover avatarOnly={avatarOnly} />
    </div>
  </header>
}
