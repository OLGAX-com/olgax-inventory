export type StaffPage =
  'home' | 'scan' | 'requests' | 'exceptions' | 'profile' | 'settings' | 'chat'
export type StaffProduct = {
  sku: string
  name: string
  category: string
  barcode: string
  supplier: string
  stock: number
  batch: string
  expiry: string
  price: string
}
export type StaffRequest = {
  review?: { actor: string; date: string; comment: string | null }
  id: string
  sku: string
  product: string
  qty: number
  priority: string
  date: string
  status: string
  note: string
}
export type StaffException = {
  id: string
  sku: string
  product: string
  type: string
  qty: number
  date: string
  status: string
  batch: string
  note: string
}
export type StaffActivity = {
  id: string
  product: string
  sku: string
  action: string
  qty: number
  time: string
  status: string
}
export type StaffChatMessage = { id: number; from: 'me' | 'other'; body: string; time: string }
export type StaffChat = {
  id: string
  name: string
  username: string
  role: string
  snippet: string
  messages: StaffChatMessage[]
}
export type StaffProfile = {
  firstName: string
  middleName: string
  lastName: string
  displayName: string
  birth: string
  nic: string
  gender: string
  homeTown: string
  age: string
  email: string
  mobile: string
  address: string
  city: string
  province: string
  photo: string
}
export type StaffTask = {
  id: string
  title: string
  detail: string
  tone: 'blue' | 'amber' | 'green' | 'red'
  status: string
}
