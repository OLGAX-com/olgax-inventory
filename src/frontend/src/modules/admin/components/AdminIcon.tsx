import type { DashboardTheme } from '../../../layouts/DashboardLayout'
import { adminAccessAssets } from '../assets/accessAssets'
import { adminAssets } from '../assets/assets'
import { adminAuditAssets } from '../assets/auditAssets'
import { adminLocationAssets } from '../assets/locationAssets'
import { adminProductAssets } from '../assets/productAssets'
import { adminReferenceAssets } from '../assets/referenceAssets'
import { adminReportAssets } from '../assets/reportAssets'
import { adminSettingsAssets } from '../assets/settingsAssets'

/** Icons with one file for the light and one for the dark theme. */
const themedAssets = {
  ...adminAccessAssets,
  ...adminProductAssets,
  ...adminReferenceAssets,
  ...adminLocationAssets,
  ...adminSettingsAssets,
  ...adminReportAssets,
  ...adminAuditAssets,
}
type ThemedIcon = keyof typeof themedAssets
type PlainIcon = keyof typeof adminAssets
export type AdminIconId = ThemedIcon | PlainIcon

function iconFile(name: AdminIconId, theme?: DashboardTheme) {
  const plain = adminAssets[name as PlainIcon]
  // Some navigation icons are in both lists. Without a theme the plain file is used.
  if (plain && (!theme || !(name in themedAssets))) return plain
  return themedAssets[name as ThemedIcon][theme ?? 'light']
}

export function AdminIcon({
  name,
  className = '',
  theme,
}: {
  name: AdminIconId
  className?: string
  theme?: DashboardTheme
}) {
  const file = iconFile(name, theme)
  return (
    <img
      className={`av-admin-icon ${className}`}
      src={file.src}
      width={file.width}
      height={file.height}
      alt=""
      aria-hidden="true"
    />
  )
}
