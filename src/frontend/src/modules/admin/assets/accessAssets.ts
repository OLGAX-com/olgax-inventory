// Exact visible SVG layers from 33:558 / 33:699 and 30:314 / 30:476.
// Shared Light assets reuse the dashboard's existing local exports.
const local = (file: string, width: number) => ({
  src: `/figma-assets/admin/access/${file}.svg`,
  width,
  height: width,
})
const shared = (file: string, width: number) => ({
  src: `/figma-assets/admin/${file}.svg`,
  width,
  height: width,
})
export const adminAccessAssets = {
  dashboardInactive: { light: local('34b54', 19), dark: local('b8486', 19) },
  usersActive: { light: local('5a297', 19), dark: local('599db', 19) },
  products: { light: shared('6182e', 19), dark: local('a30c0', 19) },
  branches: { light: shared('13043', 19), dark: local('ae3d0', 19) },
  reports: { light: shared('74765', 19), dark: local('4f047', 19) },
  settings: { light: shared('2542f', 19), dark: local('a5432', 19) },
  chat: { light: shared('b7741', 20), dark: local('14668', 20) },
  search: { light: shared('254bc', 19), dark: local('b4363', 19) },
  notifications: { light: shared('4a2bb', 44), dark: local('bbfd8', 44) },
  theme: { light: shared('5bc4c', 21), dark: local('35215', 21) },
  accountChevron: { light: shared('ca120', 17), dark: local('abb91', 17) },
  logout: { light: shared('d91d2', 21), dark: local('a5c42', 21) },
  forwardArrow: { light: local('f1835', 16), dark: local('938d0', 16) },
  directorySearch: { light: local('e18a4', 20), dark: local('288c6', 20) },
  roleAdmin: { light: shared('72346', 18), dark: local('df154', 18) },
  roleBranch: { light: local('62334', 18), dark: local('81dfb', 18) },
  rolePurchasing: { light: shared('cae9d', 18), dark: local('d8e29', 18) },
  roleWarehouse: { light: local('bb917', 18), dark: local('88de5', 18) },
  rolePeople: { light: local('7067d', 18), dark: local('44dde', 18) },
} as const
export type AdminAccessIconName = keyof typeof adminAccessAssets
