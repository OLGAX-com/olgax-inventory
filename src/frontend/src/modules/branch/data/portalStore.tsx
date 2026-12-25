import type { ReactNode } from 'react'
import { useStoredState } from '../../../utils/useStoredState'
import { BranchDemoContext } from './branchDemoStore'
import { seedStaffMessages } from './demo/exceptions'
import { seedChats, seedProfile, seedRequests } from './portalData'

export function BranchDemoProvider({ children }: { children: ReactNode }) {
  const [requests, setRequests] = useStoredState('aurevix-bm-requests-v1', seedRequests)
  const [staffMessages, setStaffMessages] = useStoredState(
    'aurevix-bm-staffmsgs-v1',
    seedStaffMessages,
  )
  const [profile, setProfile] = useStoredState('aurevix-bm-profile-v1', seedProfile)
  const [chats, setChats] = useStoredState('aurevix-bm-chats-v1', seedChats)
  return (
    <BranchDemoContext.Provider
      value={{
        requests,
        setRequests,
        staffMessages,
        setStaffMessages,
        profile,
        setProfile,
        chats,
        setChats,
      }}
    >
      {children}
    </BranchDemoContext.Provider>
  )
}
