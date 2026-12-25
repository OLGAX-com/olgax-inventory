// Exact visible A06 Figma SVG layers, with native root dimensions.
const local = (file: string, width: number) => ({
  src: `/figma-assets/admin/locations/${file}.svg`,
  width,
  height: width,
})
export const adminLocationAssets = {
  locationStructure: { light: local('b52b5', 27), dark: local('229a0', 27) },
  locationBranch: { light: local('b7cdf', 19), dark: local('20c72', 19) },
  locationWarehouse: { light: local('1b9b6', 19), dark: local('97898', 19) },
  locationRadioSelected: { light: local('dcabd', 12), dark: local('e9542', 12) },
  locationRadioEmpty: { light: local('6c73b', 12), dark: local('ff3a8', 12) },
} as const
export type AdminLocationIconName = keyof typeof adminLocationAssets
