import { createContext, useContext } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import type { StockRequest, Profile, Conversation, StaffMessage } from '../types/branchTypes'

export type BranchDemoStore = {
  requests: StockRequest[]
  setRequests: Dispatch<SetStateAction<StockRequest[]>>
  staffMessages: StaffMessage[]
  setStaffMessages: Dispatch<SetStateAction<StaffMessage[]>>
  profile: Profile
  setProfile: Dispatch<SetStateAction<Profile>>
  chats: Conversation[]
  setChats: Dispatch<SetStateAction<Conversation[]>>
}

export const BranchDemoContext = createContext<BranchDemoStore | null>(null)

export function useBranchDemo() {
  const value = useContext(BranchDemoContext)
  if (!value) throw new Error('BranchDemoProvider missing')
  return value
}
