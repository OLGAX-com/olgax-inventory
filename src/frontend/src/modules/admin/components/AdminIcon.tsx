import { adminAssets, type AdminIconName } from '../assets'
import { adminAccessAssets, type AdminAccessIconName } from '../accessAssets'
import type { DashboardTheme } from '../../../layouts/DashboardLayout'

export function AdminIcon({ name, className = '', theme }: { name: AdminIconName | AdminAccessIconName; className?: string; theme?: DashboardTheme }) {
  const asset = theme && name in adminAccessAssets ? adminAccessAssets[name as AdminAccessIconName][theme]
    : name in adminAssets ? adminAssets[name as AdminIconName] : adminAccessAssets[name as AdminAccessIconName].light
  return <img className={`av-admin-icon ${className}`} src={asset.src} width={asset.width} height={asset.height} alt="" aria-hidden="true" />
}
