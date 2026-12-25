import { useState } from 'react'

export type BranchHomeIconName =
  | 'shield'
  | 'location'
  | 'phone'
  | 'manager'
  | 'staff'
  | 'clock'
  | 'products'
  | 'low-stock'
  | 'out-stock'
  | 'pending'
  | 'warning'
  | 'replenish'
  | 'requests'
  | 'exceptions'
  | 'calendar'
  | 'writeoff'
  | 'chevron'

const iconPaths: Record<Exclude<BranchHomeIconName, 'chevron'>, string> = {
  shield: '/branch-assets/branch-shield.svg',
  location: '/branch-assets/location.svg',
  phone: '/branch-assets/phone.svg',
  manager: '/branch-assets/manager.svg',
  staff: '/branch-assets/staff.svg',
  clock: '/branch-assets/clock.svg',
  products: '/branch-assets/products.svg',
  'low-stock': '/branch-assets/low-stock.svg',
  'out-stock': '/branch-assets/out-stock.svg',
  pending: '/branch-assets/pending.svg',
  warning: '/branch-assets/alert.svg',
  replenish: '/branch-assets/replenish.svg',
  requests: '/branch-assets/requests.svg',
  exceptions: '/branch-assets/exceptions.svg',
  calendar: '/branch-assets/calendar.svg',
  writeoff: '/branch-assets/writeoff.svg',
}

// Fallback shown when the downloadable Figma assets have not yet been installed.
const fallback: Record<BranchHomeIconName, string> = {
  shield: '♢',
  location: '⌖',
  phone: '♧',
  manager: '♙',
  staff: '♧',
  clock: '◷',
  products: '⬡',
  'low-stock': '!',
  'out-stock': '⬡',
  pending: '↟',
  warning: '!',
  replenish: '⬡',
  requests: '▤',
  exceptions: '!',
  calendar: '▦',
  writeoff: '▤',
  chevron: '›',
}

export function BranchHomeIcon({
  name,
  className = '',
  size = 24,
}: {
  name: BranchHomeIconName
  className?: string
  size?: number
}) {
  const [imageFailed, setImageFailed] = useState(false)
  if (name === 'chevron' || imageFailed) {
    return (
      <span
        className={`bm-home-icon-fallback ${className}`}
        aria-hidden="true"
        style={{ width: size, height: size, fontSize: size * 0.95 }}
      >
        {fallback[name]}
      </span>
    )
  }
  return (
    <img
      className={className}
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      src={iconPaths[name]}
      onError={() => setImageFailed(true)}
    />
  )
}
