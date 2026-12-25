type SupplierChatContact = {
  id: string
  name: string
  username: string
  initials: string
  role: string
}
export const sampleContacts: SupplierChatContact[] = [
  {
    id: 'sahiru.sheyan',
    name: 'Sahiru Sheyan',
    username: '@sahiru.sheyan',
    initials: 'SS',
    role: 'Purchasing Manager',
  },
  {
    id: 'himath.kaveesha',
    name: 'Himath Kaveesha',
    username: '@himath.kaveesha',
    initials: 'HK',
    role: 'Admin',
  },
  {
    id: 'sandeepa.dilmina',
    name: 'Sandeepa Dilmina',
    username: '@sandeepa.dilmina',
    initials: 'SD',
    role: 'Branch Manager',
  },
  {
    id: 'kapila.gamage',
    name: 'Kapila Gamage',
    username: '@kapila.gamage',
    initials: 'KG',
    role: 'Warehouse Manager',
  },
]

type SupplierMessage = { id: number; from: 'me' | 'them'; text: string; time: string }
export const sampleMessages: SupplierMessage[] = [
  {
    id: 1,
    from: 'them',
    text: 'Hi Amaya, can you confirm quantities for PO-2401?',
    time: '09:18 AM',
  },
  { id: 2, from: 'me', text: 'We can supply all 240 Fresh Milk units.', time: '09:22 AM' },
  { id: 3, from: 'them', text: 'Can you arrange dispatch by 24 October?', time: '09:27 AM' },
]
