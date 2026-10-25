import { adminAssets, type AdminIconName } from '../assets'

export function AdminIcon({ name, className = '' }: { name: AdminIconName; className?: string }) {
  const asset = adminAssets[name]
  return <img className={`av-admin-icon ${className}`} src={asset.src} width={asset.width} height={asset.height} alt="" aria-hidden="true" />
}
