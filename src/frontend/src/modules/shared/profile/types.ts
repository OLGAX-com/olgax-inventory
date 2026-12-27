import type { ReactNode } from 'react'

export type SharedProfileField = {
  key: string
  label: string
  value: string
  type?: 'text' | 'email' | 'tel' | 'date'
  required?: boolean
  readOnly?: boolean
  placeholder?: string
  options?: string[]
  suggestions?: readonly string[]
}

export type SharedProfileSection = {
  id: string
  title: string
  description?: string
  fields: SharedProfileField[]
}

export type SharedProfileState = 'loading' | 'error' | 'unavailable' | 'ready'

export type SharedProfileAdapter = {
  state: SharedProfileState
  account: { name: string; username?: string; role: string; status?: string; avatar?: string }
  sections: SharedProfileSection[]
  avatarEditable?: boolean
  onAvatarChange?: (avatar: string) => Promise<void> | void
  onSave?: (values: Record<string, string>) => Promise<void> | void
  onChange?: (values: Record<string, string>) => void
  onCancel?: () => void
  onRetry?: () => void
  message?: string
  extension?: ReactNode
}
