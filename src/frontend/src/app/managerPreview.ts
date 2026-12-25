/** Resolved by Vite when starting the server or building the bundle. */
export function enableManagerPreview(
  command: string,
  mode: string,
  servingBuild: boolean,
  appMode: string | undefined,
  flag: string | undefined,
) {
  return (
    command === 'serve' &&
    mode === 'development' &&
    !servingBuild &&
    (appMode === 'real' || !appMode) &&
    flag === 'true'
  )
}
