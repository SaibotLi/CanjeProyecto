export type IconName = 'home' | 'menu' | 'points' | 'gift' | 'user' | 'arrow' | 'scan' | 'history' | 'settings' | 'trophy' | 'chart' | 'more' | 'dashboard' | 'sparkle' | 'calendar' | 'crown' | 'award'
const paths: Record<IconName, string> = {
  home: 'M3 10l9-7 9 7v10h-6v-6H9v6H3z',
  menu: 'M4 5h16M4 12h16M4 19h16',
  points: 'M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9z',
  gift: 'M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8C4 8 5 1 9 3c2 1 3 5 3 5s1-4 3-5c4-2 5 5-3 5',
  user: 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21v-2a8 8 0 0 1 16 0v2',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  scan: 'M8 3H3v5M16 3h5v5M3 16v5h5M21 16v5h-5M7 12h10',
  history: 'M3 11a9 9 0 1 1 2.6 7M3 4v7h7M12 7v5l3 2',
  settings: 'M4 6h16M4 12h16M4 18h16M8 3v6M16 9v6M10 15v6',
  trophy: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3',
  chart: 'M4 3v17h17M8 16v-5M13 16V7M18 16V4',
  more: 'M5 12h.01M12 12h.01M19 12h.01M4 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0M11 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0M18 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0',
  dashboard: 'M3 3h8v8H3zM13 3h8v5h-8zM13 10h8v11h-8zM3 13h8v8H3z',
  sparkle: 'M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z',
  calendar: 'M4 6h16v14H4zM8 3v4M16 3v4M4 10h16',
  crown: 'M3 18h18l-1.5-9-4.5 4-3-6-3 6-4.5-4zM5 21h14',
  award: 'M12 14a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM8.5 13.5L7 21l5-2.5L17 21l-1.5-7.5',
}
export function Icon({ name, className = '' }: { name: IconName; className?: string }) {
  return <svg className={className} width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>
}
