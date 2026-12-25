import { adminAssets, type AdminIconName } from '../assets/assets'
import { adminAccessAssets, type AdminAccessIconName } from '../assets/accessAssets'
import { adminProductAssets, type AdminProductIconName } from '../assets/productAssets'
import { adminReferenceAssets, type AdminReferenceIconName } from '../assets/referenceAssets'
import { adminSettingsAssets, type AdminSettingsIconName } from '../assets/settingsAssets'
import type { DashboardTheme } from '../../../layouts/DashboardLayout'
import { adminLocationAssets, type AdminLocationIconName } from '../assets/locationAssets'
import { adminReportAssets, type AdminReportIconName } from '../assets/reportAssets'
import { adminAuditAssets, type AdminAuditIconName } from '../assets/auditAssets'

export function AdminIcon({
  name,
  className = '',
  theme,
}: {
  name:
    | AdminIconName
    | AdminAccessIconName
    | AdminProductIconName
    | AdminReferenceIconName
    | AdminSettingsIconName
    | AdminLocationIconName
    | AdminReportIconName
    | AdminAuditIconName
  className?: string
  theme?: DashboardTheme
}) {
  const asset =
    name in adminAuditAssets
      ? adminAuditAssets[name as AdminAuditIconName][theme ?? 'light']
      : name in adminReportAssets
        ? adminReportAssets[name as AdminReportIconName][theme ?? 'light']
        : name in adminSettingsAssets
          ? adminSettingsAssets[name as AdminSettingsIconName][theme ?? 'light']
          : name in adminLocationAssets
            ? adminLocationAssets[name as AdminLocationIconName][theme ?? 'light']
            : name in adminReferenceAssets
              ? adminReferenceAssets[name as AdminReferenceIconName][theme ?? 'light']
              : name in adminProductAssets
                ? adminProductAssets[name as AdminProductIconName][theme ?? 'light']
                : theme && name in adminAccessAssets
                  ? adminAccessAssets[name as AdminAccessIconName][theme]
                  : name in adminAssets
                    ? adminAssets[name as AdminIconName]
                    : adminAccessAssets[name as AdminAccessIconName].light
  return (
    <img
      className={`av-admin-icon ${className}`}
      src={asset.src}
      width={asset.width}
      height={asset.height}
      alt=""
      aria-hidden="true"
    />
  )
}
