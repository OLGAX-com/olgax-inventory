export type SharedChatMessage = {
  id: string | number
  from: 'me' | 'them' | 'other'
  text: string
  time: string
}

export type SharedChatContact = {
  id: string
  name: string
  username: string
  role: string
  initials: string
  setupPending?: boolean
  active?: boolean
}

export type SharedChatContactPage = {
  items: SharedChatContact[]
  page: number
  pageSize: number
  totalCount: number
  hasMore: boolean
}

export const sharedChatRoleOptions = [
  { value: '', label: 'All Roles' },
  { value: 'Admin', label: 'Admin' },
  { value: 'Supplier', label: 'Supplier' },
  { value: 'BranchManager', label: 'Branch Manager' },
  { value: 'BranchStaff', label: 'Branch Staff' },
  { value: 'WarehouseManager', label: 'Warehouse Manager' },
  { value: 'WarehouseStaff', label: 'Warehouse Staff' },
  { value: 'PurchasingManager', label: 'Purchasing Manager' },
] as const

export type SharedChatRole = (typeof sharedChatRoleOptions)[number]['value']

export type SharedChatConversation = SharedChatContact & {
  messages: SharedChatMessage[]
  unread?: number
  preview?: string | null
  hasOlderMessages?: boolean
}

export type SharedChatService = {
  sendMessage: (contactId: string, text: string) => Promise<boolean>
  selectConversation?: (contactId: string) => Promise<void>
  addContact?: (contact: SharedChatContact) => void | Promise<void>
  searchContacts?: (
    username: string,
    page: number,
    role?: SharedChatRole,
    signal?: AbortSignal,
  ) => Promise<SharedChatContactPage>
  loadOlder?: (contactId: string) => void | Promise<void>
  clearConversation?: (contactId: string) => Promise<void>
}
