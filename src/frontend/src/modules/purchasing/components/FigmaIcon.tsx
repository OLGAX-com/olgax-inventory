import type { Theme } from '../types/types'

const assets = import.meta.glob('../assets/*.svg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>
export function FigmaIcon({ name, theme, mobile = false, className = '' }: { name: string; theme: Theme; mobile?: boolean; className?: string }) {
  const file = `${mobile ? 'mobile-' : ''}${theme}-${name}.svg`
  const src = assets[`../assets/${file}`]
  if (!src) throw new Error(`Missing Purchasing design asset: ${file}`)
  return <img className={`p01-icon ${className}`} src={src} alt="" aria-hidden="true" />
}
