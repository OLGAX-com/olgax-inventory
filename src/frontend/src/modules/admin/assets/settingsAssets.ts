// Exact A04 static exports; shared chrome and Save arrow reuse existing maps.
const local = (file: string, width: number, height = width) => ({
  src: `/figma-assets/admin/settings/${file}.svg`,
  width,
  height,
})
export const adminSettingsAssets = {
  settingsActive: { light: local('bad16', 19), dark: local('9c3c0', 19) },
  appearanceLight: { light: local('d54f8', 17), dark: local('0c989', 17) },
  appearanceDark: { light: local('35134', 17), dark: local('c0c36', 17) },
  appearanceSystem: { light: local('e553a', 17), dark: local('19a03', 17) },
  passwordPlus: { light: local('fa738', 16), dark: local('7e359', 16) },
  settingsSwitchOn: { light: local('d86ce', 42, 24), dark: local('22b1c', 42, 24) },
  settingsSwitchOff: { light: local('43f7d', 42, 24), dark: local('ab479', 42, 24) },
} as const
export type AdminSettingsIconName = keyof typeof adminSettingsAssets
