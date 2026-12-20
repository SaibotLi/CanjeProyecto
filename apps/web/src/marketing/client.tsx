import { createRoot, hydrateRoot } from 'react-dom/client'
import { CommercialSite } from './CommercialSite'
import { commercialPath } from './config'

const root = document.getElementById('root')!
const path = commercialPath(window.location.pathname) ?? '/'
const page = <CommercialSite path={path} />

if (root.querySelector('.marketing')) hydrateRoot(root, page)
else createRoot(root).render(page)
