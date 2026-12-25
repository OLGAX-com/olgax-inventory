import type { ReactNode } from 'react'

export type PortalIconName =
  | 'home'
  | 'inventory'
  | 'scan'
  | 'requests'
  | 'history'
  | 'exceptions'
  | 'reports'
  | 'staff'
  | 'profile'
  | 'settings'
  | 'chat'
  | 'help'
  | 'logout'
  | 'search'
  | 'bell'
  | 'sun'
  | 'moon'
  | 'menu'
  | 'close'
  | 'chevron'

const paths: Record<PortalIconName, ReactNode> = {
  home: (
    <>
      <path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z" />
    </>
  ),
  inventory: (
    <>
      <path d="m12 2 9 5-9 5-9-5 9-5Z" />
      <path d="M3 7v10l9 5 9-5V7M12 12v10" />
    </>
  ),
  scan: (
    <>
      <path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5M7 8v8m3-8v8m4-8v8m3-8v8M2 12h20" />
    </>
  ),
  requests: (
    <>
      <path d="M7 3h8l4 4v14H5V3h2Z" />
      <path d="M15 3v5h4M8 12h8M8 16h8" />
    </>
  ),
  history: (
    <>
      <path d="M3 9a9 9 0 1 1 0 6M3 4v5h5" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  exceptions: (
    <>
      <path d="M10.3 4.2 2 19h20L13.7 4.2a2 2 0 0 0-3.4 0Z" />
      <path d="M12 10v4m0 4h.01" />
    </>
  ),
  reports: (
    <>
      <path d="M4 3v18h17M7 16l4-5 4 2 5-7" />
    </>
  ),
  staff: (
    <>
      <circle cx="9" cy="7" r="3" />
      <path d="M3 20v-3a6 6 0 0 1 12 0v3M17 4a3 3 0 0 1 0 6M18 14a5 5 0 0 1 3 5v1" />
    </>
  ),
  profile: (
    <>
      <circle cx="12" cy="12" r="10" />
      <circle cx="12" cy="9" r="3" />
      <path d="M5.5 19a7 7 0 0 1 13 0" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path
        d="M10 2h4l.7 2.4 2.2.9 2.2-1.2 2.8 2.8-1.2 2.2.9 2.2L24 12l-2.4 1-.9 2.2 1.2 2.2-2.8 2.8-2.2-1.2-2.2.9L14 22h-4l-.7-2.4-2.2-.9-2.2 1.2-2.8-2.8 1.2-2.2-.9-2.2L0 12l2.4-.7.9-2.2-1.2-2.2L4.9 4l2.2 1.2 2.2-.9z"
        transform="translate(1 0) scale(.92 1)"
      />
    </>
  ),
  chat: (
    <>
      <path d="M21 11a8 8 0 0 1-8 8H8l-5 3v-7a8 8 0 1 1 18-4Z" />
      <path d="M8 11h.01M12 11h.01M16 11h.01" strokeWidth="2.5" />
    </>
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="10" />
      <path d="M9.5 9a2.5 2.5 0 0 1 5 0c0 2-2.5 2-2.5 4M12 17h.01" />
    </>
  ),
  logout: (
    <>
      <path d="M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h5M14 7l5 5-5 5M19 12H9" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m16 16 5 5" />
    </>
  ),
  bell: (
    <>
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </>
  ),
  moon: (
    <>
      <path d="M20.5 14.3A9 9 0 0 1 9.7 3.5 9 9 0 1 0 20.5 14.3Z" />
    </>
  ),
  menu: (
    <>
      <path d="M4 7h16M4 12h16M4 17h16" />
    </>
  ),
  close: (
    <>
      <path d="M5 5 19 19M19 5 5 19" />
    </>
  ),
  chevron: (
    <>
      <path d="m6 9 6 6 6-6" />
    </>
  ),
}

export function PortalIcon({ name, size = 20 }: { name: PortalIconName; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  )
}
