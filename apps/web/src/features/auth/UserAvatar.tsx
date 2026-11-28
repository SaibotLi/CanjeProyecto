import { Link } from 'react-router-dom'
import { Icon } from '../../components/Icon'
import { useAuth } from './authContext'
import { useBusinessOptional } from '../business/businessContext'
import { businessPath } from '../business/businessRoutes'
import { useAvatar } from './useAvatar'
import './avatar.css'

export function AvatarImage({ src, onError }: { src: string | null; onError: () => void }) {
  return <span className="user-avatar" aria-hidden="true">{src ? <img src={src} alt="" onError={onError} /> : <Icon name="user" />}</span>
}
export function UserAvatarLink() {
  const avatar = useAvatar(), business = useBusinessOptional()?.business
  const auth = useAuth()
  return <Link className="user-avatar-link" to={business ? businessPath(business.slug, 'profile') : '/profile'} aria-label={auth.session ? 'Abrir mi perfil' : 'Ingresar o crear una cuenta'}><AvatarImage {...avatar} /></Link>
}
