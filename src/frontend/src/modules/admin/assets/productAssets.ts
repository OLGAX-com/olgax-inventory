// Exact A07 SVG exports, retaining their native dimensions. Other slots reuse accessAssets.
const local = (file: string, width: number) => ({
  src: `/figma-assets/admin/products/${file}.svg`,
  width,
  height: width,
})
export const adminProductAssets = {
  productsActive: { light: local('30a81', 19), dark: local('b7089', 19) },
  usersInactive: {
    light: { src: '/figma-assets/admin/1a2bf.svg', width: 19, height: 19 },
    dark: local('a13df', 19),
  },
  catalogFilterArrow: { light: local('ee76d', 16), dark: local('08cca', 16) },
  catalogPackage: { light: local('ea1c6', 21), dark: local('5c3a9', 21) },
} as const
export type AdminProductIconName = keyof typeof adminProductAssets
