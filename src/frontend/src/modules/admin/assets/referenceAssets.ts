// Exact A08 exports. Native dimensions are preserved at every callsite.
const local = (file: string, width: number) => ({
  src: `/figma-assets/admin/references/${file}.svg`,
  width,
  height: width,
})
export const adminReferenceAssets = {
  referenceBanner: { light: local('46fea', 19), dark: local('c1d39', 19) },
  referenceCategory: { light: local('cc03b', 23), dark: local('b4568', 23) },
  referenceBrand: { light: local('6fee8', 23), dark: local('b6273', 23) },
  referenceUnit: { light: local('9b563', 23), dark: local('384cb', 23) },
  referenceSearch: { light: local('445a3', 17), dark: local('611de', 17) },
  referenceRadioEmpty: { light: local('6c73b', 12), dark: local('ff3a8', 12) },
  referenceRadioSelected: { light: local('dcabd', 12), dark: local('e9542', 12) },
} as const
export type AdminReferenceIconName = keyof typeof adminReferenceAssets
