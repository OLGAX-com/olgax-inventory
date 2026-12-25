import type { DemoStorage } from '../types/domain.ts'
import type { Theme } from '../types/types.ts'
import { genders, initialAccount, provinces, type DemoAccount } from './model.ts'

export const ACCOUNT_STORAGE_PREFIX = 'aurevix.purchasing.account.demo.v1.'
export const validPhoto = (value: string) =>
  value === '' ||
  (value.length <= 7_000_000 && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(value))
const keys = Object.keys(initialAccount('', 'light')) as (keyof DemoAccount)[]
function restoredAccount(value: unknown): value is DemoAccount {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const candidate = value as Record<string, unknown>
  return (
    Object.keys(candidate).length === keys.length &&
    keys.every(
      (key) =>
        typeof candidate[key] === 'string' &&
        (candidate[key] as string).length <= (key === 'photo' ? 7_000_000 : 300),
    ) &&
    (candidate.theme === 'light' || candidate.theme === 'dark') &&
    validPhoto(candidate.photo as string) &&
    ['', ...genders].includes(candidate.gender as string) &&
    ['', ...provinces].includes(candidate.province as string)
  )
}
export function createDemoAccountService(
  identity: string,
  username: string,
  theme: Theme,
  storage?: DemoStorage,
) {
  const key = ACCOUNT_STORAGE_PREFIX + encodeURIComponent(identity)
  let account = initialAccount(username, theme)
  let warning = ''
  let blocked = false
  try {
    const raw = storage?.getItem(key)
    if (raw) {
      const envelope: unknown = JSON.parse(raw)
      if (
        !envelope ||
        typeof envelope !== 'object' ||
        !('version' in envelope) ||
        envelope.version !== 1 ||
        !('account' in envelope) ||
        !restoredAccount(envelope.account)
      )
        throw new Error('Invalid saved account')
      account = envelope.account
    }
  } catch {
    blocked = true
    warning =
      'Saved demo account could not be read. It was preserved. Reset this account to enable saving.'
  }
  return {
    read: () => ({ account: { ...account }, warning }),
    save(value: DemoAccount) {
      if (!restoredAccount(value)) throw new Error('Invalid demo account data.')
      account = { ...value }
      if (blocked) return { account: { ...account }, warning }
      try {
        if (!storage) throw new Error('Storage unavailable')
        storage.setItem(key, JSON.stringify({ version: 1, account }))
        warning = ''
      } catch {
        warning =
          'Browser storage is unavailable or full. Changes are kept only until you leave or reload.'
      }
      return { account: { ...account }, warning }
    },
    reset() {
      try {
        if (!storage) throw new Error('Storage unavailable')
        storage.removeItem(key)
      } catch {
        throw new Error('The saved demo account could not be removed. Nothing was reset.')
      }
      account = initialAccount(username, theme)
      warning = ''
      blocked = false
      return { account: { ...account }, warning }
    },
  }
}
export function browserAccountStorage(): DemoStorage | undefined {
  try {
    return window.localStorage
  } catch {
    return undefined
  }
}
