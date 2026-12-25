import type { ReactNode } from 'react'
import './dashboard-layout.css'

export type DashboardTheme = 'light' | 'dark'

type DashboardLayoutProps = {
  theme: DashboardTheme
  sidebar: ReactNode
  header: ReactNode
  children: ReactNode
  className?: string
  sharedChrome?: boolean
  contentId: string
  onSkipToContent?: () => void
}

export function DashboardLayout({
  theme,
  sidebar,
  header,
  children,
  className = '',
  sharedChrome = false,
  contentId,
  onSkipToContent,
}: DashboardLayoutProps) {
  return (
    <div
      className={`${sharedChrome ? `portal-chrome portal-chrome--${theme} ` : ''}av-dashboard-layout av-dashboard-layout--${theme} ${className}`}
    >
      <a
        className="av-dashboard-skip"
        href={`#${contentId}`}
        onClick={(event) => {
          if (onSkipToContent) {
            event.preventDefault()
            onSkipToContent()
          }
        }}
      >
        Skip to dashboard content
      </a>
      {sharedChrome ? (
        sidebar
      ) : (
        <aside className="av-dashboard-sidebar" aria-label="Workspace sidebar">
          {sidebar}
        </aside>
      )}
      <div className="av-dashboard-workspace">
        {sharedChrome ? header : <header className="av-dashboard-header">{header}</header>}
        {children}
      </div>
    </div>
  )
}
