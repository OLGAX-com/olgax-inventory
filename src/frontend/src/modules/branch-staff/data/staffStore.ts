import { createContext, useContext } from 'react'
import type {
  StaffProduct,
  StaffRequest,
  StaffException,
  StaffActivity,
  StaffChat,
  StaffProfile,
  StaffTask,
} from '../types/staffTypes'

export type StaffStore = {
  products: StaffProduct[]
  requests: StaffRequest[]
  exceptions: StaffException[]
  activities: StaffActivity[]
  tasks: StaffTask[]
  chats: StaffChat[]
  profile: StaffProfile
  notifications: string[]
  setProfile: (value: StaffProfile) => void
  setNotifications: (value: string[]) => void
  addRequest: (value: StaffRequest) => void
  addException: (value: StaffException) => void
  updateProduct: (sku: string, quantity: number) => void
  changeTask: (id: string) => void
  addChatMessage: (id: string, body: string) => void
  addChat: (name: string, username: string, role: string) => void
}

export const StaffContext = createContext<StaffStore | null>(null)

export function useStaff() {
  const value = useContext(StaffContext)
  if (!value) throw new Error('Missing StaffProvider')
  return value
}
