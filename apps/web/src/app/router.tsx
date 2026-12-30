import {CommercialPlansRedirect} from './CommercialPlansRedirect'
import { createBrowserRouter } from 'react-router-dom'
import { RouteScroll } from './RouteScroll'
import { CustomerLayout } from '../layouts/CustomerLayout'
import { MenuPage } from '../pages/MenuPage'
import { NotFoundPage } from '../pages/NotFoundPage'
import { RouteErrorPage } from '../pages/RouteErrorPage'
import { AuthRequired } from '../features/auth/AuthRequired'
import { googleCallbackPath, googleStartPath } from '../features/auth/googleOAuth'
import { BusinessAdminRequired } from '../features/authority/BusinessAdminRequired'
import { PlatformRequired } from '../features/authority/PlatformRequired'
import {BusinessRoute} from '../features/business/BusinessRoute'
import {PlatformHomePage} from '../pages/PlatformHomePage'
import {LegacyRoute} from '../features/business/LegacyRoute'

function loadAuth(mode: 'login' | 'register' | 'forgot') {
  return async () => {
    const { AuthPage } = await import('../pages/AuthPage')
    return { Component: () => <AuthPage key={mode} mode={mode} /> }
  }
}

// Keep auth/authorization wrappers intact while loading the feature on demand.
const loadProfile = async () => {
  const { ProfilePage } = await import('../pages/ProfilePage')
  return { Component: () => <AuthRequired><ProfilePage /></AuthRequired> }
}

const routes: Parameters<typeof createBrowserRouter>[0] = [
  { path: '/onboarding/:plan?', errorElement: <RouteErrorPage />,
    hydrateFallbackElement: <p className="auth-status" role="status">Abriendo el editor de cartas…</p>,
    lazy: async () => ({ Component: (await import('../pages/CreateBusinessPage')).CreateBusinessPage }),
  },
  {path:'/planes',element:<CommercialPlansRedirect/>},
  ...[googleStartPath, googleCallbackPath].map(path => ({
    path,
    lazy: async () => ({ Component: (await import('../pages/GoogleOAuthPage')).GoogleOAuthPage }),
  })),
  {
    element: <CustomerLayout />,
    errorElement: <RouteErrorPage />,
    hydrateFallbackElement: <p className="auth-status" role="status">Abriendo la sección…</p>,
    children: [
      { path: '/', element: <PlatformHomePage /> },
      { path: '/points', element: <LegacyRoute section="points" /> },
      { path: '/operar', element: <LegacyRoute section="operar" /> },
      { path: '/rewards', element: <LegacyRoute section="rewards" /> },
      { path: '/ranking', element: <LegacyRoute section="ranking" /> },
      { path: '/profile', lazy: loadProfile },
      { path: '/terms', lazy: async () => ({ Component: (await import('../pages/AccountInformationPage')).AccountInformationPage }) },
      { path: '/login', lazy: loadAuth('login') },
      { path: '/register', lazy: loadAuth('register') },
      { path: '/auth/forgot-password', lazy: loadAuth('forgot') },
      { path: '/auth/callback', lazy: async () => ({ Component: (await import('../pages/AuthCallbackPage')).AuthCallbackPage }) },
      { path: '/auth/recovery', lazy: async () => ({ Component: (await import('../pages/RecoveryPage')).RecoveryPage }) },
      { path: '/auth/mfa', lazy: async () => { const {MfaPage}=await import('../pages/MfaPage'); return {Component: () => <AuthRequired><MfaPage /></AuthRequired>} } },
      { path: '/platform', lazy: async () => { const {PlatformPage}=await import('../pages/PlatformPage'); return {Component: () => <AuthRequired><PlatformRequired><PlatformPage /></PlatformRequired></AuthRequired>} } },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
  ...['admin','admin/categories','admin/products','admin/settings','admin/share','admin/metrics','admin/achievements'].map(section=>({path:`/${section}`,element:<LegacyRoute section={section}/>})),
  {path:'/:businessSlug',element:<BusinessRoute/>,errorElement:<RouteErrorPage/>,hydrateFallbackElement:<p className="auth-status" role="status">Abriendo el comercio…</p>,children:[
    {element:<CustomerLayout/>,children:[
      {index:true,element:<MenuPage/>},
      {path:'profile',lazy:loadProfile},
      {path:'points',lazy:async()=>({Component:(await import('../pages/PointsPage')).PointsPage})},
      {path:'rewards',lazy:async()=>({Component:(await import('../pages/RewardsPage')).RewardsPage})},
      {path:'ranking',lazy:async()=>({Component:(await import('../pages/RankingPage')).RankingPage})},
      {path:'operar',lazy:async()=>{const {OperatorPage}=await import('../pages/OperatorPage');return {Component:()=> <AuthRequired><OperatorPage/></AuthRequired>}}},
      {path:'*',element:<NotFoundPage/>},
    ]},
    {path:'admin',lazy:async()=>{const {AdminLayout}=await import('../layouts/AdminLayout');return {Component:()=> <AuthRequired><BusinessAdminRequired><AdminLayout/></BusinessAdminRequired></AuthRequired>}},children:[
      {index:true,lazy:async()=>({Component:(await import('../pages/AdminPage')).AdminPage})},
      {path:'categories',lazy:async()=>{const {AdminCatalogPage}=await import('../pages/AdminCatalogPage');return {Component:()=> <AdminCatalogPage key="categories" section="categories"/>}}},
      {path:'products',lazy:async()=>{const {AdminCatalogPage}=await import('../pages/AdminCatalogPage');return {Component:()=> <AdminCatalogPage key="items" section="items"/>}}},
      {path:'settings',lazy:async()=>({Component:(await import('../pages/BusinessSettingsPage')).BusinessSettingsPage})},
      {path:'achievements',lazy:async()=>({Component:(await import('../features/achievements/AchievementSettingsPanel')).AchievementSettingsPage})},
      {path:'metrics',lazy:async()=>({Component:(await import('../pages/BusinessMetricsPage')).BusinessMetricsPage})},
      {path:'equipo',lazy:async()=>({Component:(await import('../pages/BusinessTeamPage')).BusinessTeamPage})},
      {path:'preview',element:<MenuPage/>},
      {path:'share',lazy:async()=>({Component:(await import('../pages/BusinessSharePage')).BusinessSharePage})},
    ]},
  ]},
]

export const router = createBrowserRouter([{element: <RouteScroll />, children: routes}])
