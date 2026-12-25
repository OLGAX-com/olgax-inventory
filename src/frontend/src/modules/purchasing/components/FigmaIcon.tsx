import type { Theme } from '../types/types'

export function FigmaIcon({
  name,
  theme,
  mobile = false,
  className = '',
}: {
  name: string
  theme: Theme
  mobile?: boolean
  className?: string
}) {
  const file = `${mobile ? 'mobile-' : ''}${theme}-${name}.svg`
  const src = new URL(`../assets/${file}`, import.meta.url).href
  return <img className={`p01-icon ${className}`} src={src} alt="" aria-hidden="true" />
}
