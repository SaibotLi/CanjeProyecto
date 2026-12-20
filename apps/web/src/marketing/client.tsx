import { createRoot, hydrateRoot } from 'react-dom/client'
import { CommercialSite } from './CommercialSite'
import { commercialPath } from './config'

const root = document.getElementById('root')!
const path = commercialPath(window.location.pathname) ?? '/'
const page = <CommercialSite path={path} />

if (root.querySelector('.marketing')) hydrateRoot(root, page)
else createRoot(root).render(page)

// If the user previously visited the SPA, refresh any existing SW before they follow a link to /onboarding or a menu.
if ('serviceWorker' in navigator) {
  void navigator.serviceWorker
    .getRegistration('/')
    .then((registration) => {
      void registration?.update()
    })
    .catch(() => {})
}
