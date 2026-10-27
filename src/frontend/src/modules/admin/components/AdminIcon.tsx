import { adminAssets, type AdminIconName } from '../assets'
import { adminAccessAssets, type AdminAccessIconName } from '../accessAssets'
import { adminProductAssets, type AdminProductIconName } from '../productAssets'
import { adminReferenceAssets, type AdminReferenceIconName } from '../referenceAssets'
import { adminSettingsAssets, type AdminSettingsIconName } from '../settingsAssets'
import type { DashboardTheme } from '../../../layouts/DashboardLayout'
import { adminLocationAssets, type AdminLocationIconName } from '../locationAssets'

export function AdminIcon({ name, className = '', theme }: { name: AdminIconName | AdminAccessIconName | AdminProductIconName | AdminReferenceIconName | AdminSettingsIconName | AdminLocationIconName; className?: string; theme?: DashboardTheme }) {
  const asset = name in adminSettingsAssets ? adminSettingsAssets[name as AdminSettingsIconName][theme ?? 'light']
    : name in adminLocationAssets ? adminLocationAssets[name as AdminLocationIconName][theme ?? 'light']
    : name in adminReferenceAssets ? adminReferenceAssets[name as AdminReferenceIconName][theme ?? 'light']
    : name in adminProductAssets ? adminProductAssets[name as AdminProductIconName][theme ?? 'light']
    : theme && name in adminAccessAssets ? adminAccessAssets[name as AdminAccessIconName][theme]
    : name in adminAssets ? adminAssets[name as AdminIconName] : adminAccessAssets[name as AdminAccessIconName].light
  return <img className={`av-admin-icon ${className}`} src={asset.src} width={asset.width} height={asset.height} alt="" aria-hidden="true" />
}
