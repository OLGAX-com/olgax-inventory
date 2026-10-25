import type { ReactNode } from 'react'
import './dashboard-layout.css'

export type DashboardTheme = 'light' | 'dark'

type DashboardLayoutProps = {
  theme: DashboardTheme
  sidebar: ReactNode
  header: ReactNode
  children: ReactNode
  className?: string
  contentId: string
}

export function DashboardLayout({ theme, sidebar, header, children, className = '', contentId }: DashboardLayoutProps) {
  return (
    <div className={`av-dashboard-layout av-dashboard-layout--${theme} ${className}`}>
      <a className="av-dashboard-skip" href={`#${contentId}`}>Skip to dashboard content</a>
      <aside className="av-dashboard-sidebar" aria-label="Workspace sidebar">{sidebar}</aside>
      <div className="av-dashboard-workspace">
        <header className="av-dashboard-header">{header}</header>
        {children}
      </div>
    </div>
  )
}
