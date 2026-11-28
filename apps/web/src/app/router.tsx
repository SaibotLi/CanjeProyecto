import { createBrowserRouter } from 'react-router-dom'
import { CustomerLayout } from '../layouts/CustomerLayout'
import { AdminLayout } from '../layouts/AdminLayout'
import { MenuPage } from '../pages/MenuPage'
import { RewardsPage } from '../pages/RewardsPage'
import { PointsPage } from '../pages/PointsPage'
import { ProfilePage } from '../pages/ProfilePage'
import { AdminPage } from '../pages/AdminPage'
import { NotFoundPage } from '../pages/NotFoundPage'
import { AuthRequired } from '../features/auth/AuthRequired'
import { AuthPage } from '../pages/AuthPage'
import { AuthCallbackPage } from '../pages/AuthCallbackPage'
import { RecoveryPage } from '../pages/RecoveryPage'
import { MfaPage } from '../pages/MfaPage'
import { BusinessAdminRequired } from '../features/authority/BusinessAdminRequired'
import { AdminCatalogPage } from '../pages/AdminCatalogPage'
import { PlatformRequired } from '../features/authority/PlatformRequired'
import { PlatformPage } from '../pages/PlatformPage'
import { OperatorPage } from '../pages/OperatorPage'
import {BusinessRoute} from '../features/business/BusinessRoute'
import {BusinessSettingsPage} from '../pages/BusinessSettingsPage'
import {BusinessSharePage} from '../pages/BusinessSharePage'
import {PlatformHomePage} from '../pages/PlatformHomePage'
import {LegacyRoute} from '../features/business/LegacyRoute'

export const router = createBrowserRouter([
  {
    element: <CustomerLayout />,
    children: [
      { path: '/', element: <PlatformHomePage /> },
      { path: '/points', element: <LegacyRoute section="points" /> },
      { path: '/operar', element: <LegacyRoute section="operar" /> },
      { path: '/rewards', element: <LegacyRoute section="rewards" /> },
      { path: '/ranking', element: <LegacyRoute section="ranking" /> },
      { path: '/profile', element: <AuthRequired><ProfilePage /></AuthRequired> },
      { path: '/login', element: <AuthPage key="login" mode="login" /> },
      { path: '/register', element: <AuthPage key="register" mode="register" /> },
      { path: '/auth/forgot-password', element: <AuthPage key="forgot" mode="forgot" /> },
      { path: '/auth/callback', element: <AuthCallbackPage /> },
      { path: '/auth/recovery', element: <RecoveryPage /> },
      { path: '/auth/mfa', element: <AuthRequired><MfaPage /></AuthRequired> },
      { path: '/platform', element: <AuthRequired><PlatformRequired><PlatformPage /></PlatformRequired></AuthRequired> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
  ...['admin','admin/categories','admin/products','admin/settings','admin/share','admin/metrics'].map(section=>({path:`/${section}`,element:<LegacyRoute section={section}/>})),
  {path:'/:businessSlug',element:<BusinessRoute/>,children:[
    {element:<CustomerLayout/>,children:[
      {index:true,element:<MenuPage/>},
      {path:'profile',element:<AuthRequired><ProfilePage/></AuthRequired>},
      {path:'points',element:<PointsPage/>},
      {path:'rewards',element:<RewardsPage/>},
      {path:'ranking',lazy:async()=>({Component:(await import('../pages/RankingPage')).RankingPage})},
      {path:'operar',element:<AuthRequired><OperatorPage/></AuthRequired>},
      {path:'*',element:<NotFoundPage/>},
    ]},
    {path:'admin',element:<AuthRequired><BusinessAdminRequired><AdminLayout/></BusinessAdminRequired></AuthRequired>,children:[
      {index:true,element:<AdminPage/>},
      {path:'categories',element:<AdminCatalogPage key="categories" section="categories"/>},
      {path:'products',element:<AdminCatalogPage key="items" section="items"/>},
      {path:'settings',element:<BusinessSettingsPage/>},
      {path:'metrics',lazy:async()=>({Component:(await import('../pages/BusinessMetricsPage')).BusinessMetricsPage})},
      {path:'share',element:<BusinessSharePage/>},
    ]},
  ]},
])
