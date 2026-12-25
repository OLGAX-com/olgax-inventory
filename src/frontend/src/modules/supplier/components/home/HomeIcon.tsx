import type { ReactNode } from 'react'

const paths: Record<string, ReactNode> = {
  orders: (
    <>
      <path d="M8 3h8l4 4v14H4V3h4" />
      <path d="M14 3v5h6M8 12h8M8 16h8" />
    </>
  ),
  clipboard: (
    <>
      <rect x="5" y="5" width="14" height="17" rx="2" />
      <rect x="9" y="2" width="6" height="5" rx="1" />
      <path d="M9 12h6M9 16h6" />
    </>
  ),
  proposal: (
    <>
      <path d="M9 18h6M10 22h4M8.3 14.5a7 7 0 1 1 7.4 0c-.9.7-1.6 1.6-1.7 2.5h-4c-.1-.9-.8-1.8-1.7-2.5Z" />
    </>
  ),
  tracking: (
    <>
      <path d="M3 6h11v11H3zM14 10h4l3 4v3h-7M7 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM18 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" />
    </>
  ),
}

export function HomeIcon({ name, size = 22 }: { name: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {paths[name]}
    </svg>
  )
}
