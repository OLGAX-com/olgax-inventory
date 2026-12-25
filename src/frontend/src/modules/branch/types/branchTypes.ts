export type RequestStatus = 'Pending' | 'Approved' | 'Rejected'
export type StockLine = { sku: string; name: string; quantity: number }
export type StockRequest = {
  id: string
  destination: string
  date: string
  items: StockLine[]
  status: RequestStatus
  actor: string
}
export type StaffMember = {
  id: string
  name: string
  role: string
  type: string
  status: string
  initials: string
  age: string
  nic: string
  address: string
  phone: string
  email: string
  joined: string
  experience: string
  salary: string
}
export type Profile = {
  firstName: string
  middleName: string
  lastName: string
  displayName: string
  dob: string
  nic: string
  gender: string
  hometown: string
  age: string
  email: string
  phone: string
  address: string
  city: string
  province: string
  photo: string
}
export type ChatMessage = { id: string; from: 'them' | 'me'; text: string; time: string }
export type Conversation = {
  id: string
  name: string
  username: string
  role: string
  initials: string
  messages: ChatMessage[]
}
export type StaffMessage = {
  id: string
  type: string
  subject: string
  body: string
  recipient: string
  date: string
}
