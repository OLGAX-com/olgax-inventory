// Exact A10 exports at native dimensions. Shield and header assets already exist locally.
const local = (file: string) => ({
  src: `/figma-assets/admin/reports/${file}.svg`,
  width: 19,
  height: 19,
})
export const adminReportAssets = {
  reportsActive: { light: local('b4776'), dark: local('d05af') },
  reportClock: { light: local('1adcc'), dark: local('e29b0') },
  reportBuilding: { light: local('a267d'), dark: local('7b471') },
} as const
export type AdminReportIconName = keyof typeof adminReportAssets
