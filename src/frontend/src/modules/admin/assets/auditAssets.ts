// Native exported SVG geometry from A09 Light 34:1186 and Dark 34:1342.
const local = (file: string, width: number) => ({
  src: `/figma-assets/admin/audit/${file}.svg`,
  width,
  height: width,
})
export const adminAuditAssets = {
  auditSearch: { light: local('41b3c', 19), dark: local('ae11a', 19) },
  auditFilter: { light: local('fa991', 19), dark: local('d54f4', 19) },
  auditFile: { light: local('7404f', 22), dark: local('31571', 22) },
} as const
export type AdminAuditIconName = keyof typeof adminAuditAssets
