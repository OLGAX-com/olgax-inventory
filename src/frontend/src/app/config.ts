export type AppMode = 'demo' | 'real'

export function parseAppMode(value: string | undefined): AppMode {
  if (value === undefined || value === '' || value === 'real') return 'real'
  if (value === 'demo') return 'demo'
  throw new Error('VITE_APP_MODE must be demo or real.')
}

export const appMode = parseAppMode(import.meta.env.VITE_APP_MODE)
