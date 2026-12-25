import { useEffect, useState } from 'react'
import type { Dispatch, ReactNode, SetStateAction } from 'react'
import type { StaffMessage } from './portalData'
import { seedRequests, seedProfile, seedChats } from './portalData'
import { BranchDemoContext } from './branchDemoStore'

const staffSeedMessages: StaffMessage[] = [
  {
    id: 'SM-001',
    type: 'Offer at sell-first',
    subject: 'Offer at sell-first · 8–12%',
    recipient: 'Sales & Cashiers',
    body: 'Please prioritize the short-expiry items today.',
    date: '20 Oct 2026 · 09:45',
  },
  {
    id: 'SM-002',
    type: 'Stop sale & remove',
    subject: 'Stop sale & remove · 14 units',
    recipient: 'Stock team',
    body: 'Keep expired units isolated until removal is approved.',
    date: '19 Oct 2026 · 08:30',
  },
]

function getInitial<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function useDemoState<T>(key: string, initial: T): [T, Dispatch<SetStateAction<T>>] {
  const [state, setState] = useState<T>(() => getInitial(key, initial))
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(state))
    } catch {
      /* storage optional */
    }
  }, [key, state])
  return [state, setState]
}

export function BranchDemoProvider({ children }: { children: ReactNode }) {
  const [requests, setRequests] = useDemoState('aurevix-bm-requests-v1', seedRequests)
  const [staffMessages, setStaffMessages] = useDemoState(
    'aurevix-bm-staffmsgs-v1',
    staffSeedMessages,
  )
  const [profile, setProfile] = useDemoState('aurevix-bm-profile-v1', seedProfile)
  const [chats, setChats] = useDemoState('aurevix-bm-chats-v1', seedChats)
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
