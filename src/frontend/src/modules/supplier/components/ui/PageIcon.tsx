import type { ReactNode } from 'react'

/** Icons of the proposal, history and tracking pages. An unknown name shows the file icon. */
export function PageIcon({ name, size = 20 }: { name: string; size?: number }) {
  const paths: Record<string, ReactNode> = {
    clipboard: (
      <>
        <rect x="5" y="4" width="14" height="18" rx="2" />
        <rect x="9" y="2" width="6" height="5" rx="1" />
        <path d="M9 12h6M9 16h6" />
      </>
    ),
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
    check: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="m8 12 3 3 5-6" />
      </>
    ),
    truck: (
      <>
        <path d="M3 5h11v12H3zM14 9h4l3 4v4h-7" />
        <circle cx="7" cy="19" r="2" />
        <circle cx="18" cy="19" r="2" />
      </>
    ),
    file: (
      <>
        <path d="M7 2h8l5 5v14H4V2h3m8 0v6h5M8 12h8M8 16h8" />
      </>
    ),
    idea: (
      <>
        <path d="M9 18h6M10 22h4M9 15a7 7 0 1 1 6 0l-1 2h-4z" />
      </>
    ),
    arrow: <path d="M4 12h16m-6-6 6 6-6 6" />,
    close: <path d="M6 6l12 12M18 6 6 18" />,
    search: (
      <>
        <circle cx="11" cy="11" r="7" />
        <path d="m16 16 5 5" />
      </>
    ),
    chat: (
      <path d="M21 11a8.5 8.5 0 0 1-8.5 8.5 9 9 0 0 1-4-.9L3 21l1.9-5.5A8.5 8.5 0 1 1 21 11Z" />
    ),
    lock: (
      <>
        <rect x="5" y="10" width="14" height="12" rx="2" />
        <path d="M8 10V7a4 4 0 0 1 8 0v3" />
      </>
    ),
    user: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21c0-4 3-7 8-7s8 3 8 7" />
      </>
    ),
    back: <path d="m15 5-7 7 7 7" />,
    info: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v6M12 7h.01" />
      </>
    ),
    send: (
      <>
        <path d="m22 2-7 20-3-9-10-4 20-7ZM12 13l10-11" />
      </>
    ),
    save: (
      <>
        <path d="M4 3h14l3 3v15H3V3h1Zm4 0v6h8V3M7 21v-8h10v8" />
      </>
    ),
    box: (
      <>
        <rect x="4" y="4" width="16" height="16" rx="2" />
        <path d="M4 9h16m-8-5v16" />
      </>
    ),
    download: (
      <>
        <path d="M12 2v13m-5-5 5 5 5-5M4 18v4h16v-4" />
      </>
    ),
    receipt: (
      <>
        <rect x="5" y="2" width="14" height="20" rx="2" />
        <path d="M8 7h8M8 11h8M8 15h5" />
      </>
    ),
    history: (
      <>
        <path d="M3 12a9 9 0 1 0 3-6.7M3 4v5h5M12 7v5l3 2" />
      </>
    ),
    shield: (
      <>
        <path d="M12 2 3 6v6c0 6 4 9 9 10 5-1 9-4 9-10V6Z" />
        <path d="m8 12 3 3 5-6" />
      </>
    ),
    edit: (
      <>
        <path d="M4 20h16M6 15 16 5l3 3L9 18H6v-3Z" />
      </>
    ),
    chevron: <path d="m9 6 6 6-6 6" />,
  }
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name] || paths.file}
    </svg>
  )
}
