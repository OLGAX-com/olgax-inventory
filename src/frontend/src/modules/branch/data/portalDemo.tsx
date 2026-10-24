import { createContext, useContext, useEffect, useState } from 'react'
import type { Dispatch, ReactNode, SetStateAction } from 'react'

export type RequestStatus = 'Pending' | 'Approved' | 'Rejected'
export type StockLine = { sku: string; name: string; quantity: number }
export type StockRequest = { id: string; destination: string; date: string; items: StockLine[]; status: RequestStatus; actor: string }
export type StaffMember = { id: string; name: string; role: string; type: string; status: string; initials: string; age: string; nic: string; address: string; phone: string; email: string; joined: string; experience: string; salary: string }
export type Profile = { firstName: string; middleName: string; lastName: string; displayName: string; dob: string; nic: string; gender: string; hometown: string; age: string; email: string; phone: string; address: string; city: string; province: string; photo: string }
export type ChatMessage = { id: string; from: 'them' | 'me'; text: string; time: string }
export type Conversation = { id: string; name: string; username: string; role: string; initials: string; messages: ChatMessage[] }
export type StaffMessage = { id: string; type: string; subject: string; body: string; recipient: string; date: string }

export const inventoryProducts = [
  { sku: 'SKU-001', name: 'Milk', qty: 2 }, { sku: 'SKU-002', name: 'Rice', qty: 48 },
  { sku: 'SKU-003', name: 'Sugar', qty: 0 }, { sku: 'SKU-004', name: 'Tea', qty: 12 },
  { sku: 'SKU-005', name: 'Flour', qty: 6 }, { sku: 'SKU-006', name: 'Eggs', qty: 24 },
  { sku: 'SKU-007', name: 'Oil', qty: 0 },
]
const s = (sku: string, quantity: number): StockLine => ({ sku, name: inventoryProducts.find(x => x.sku === sku)?.name ?? sku, quantity })
export const seedRequests: StockRequest[] = [
  { id: 'REQ-0218', destination: 'Warehouse', date: '20 Oct 2026 · 09:15', items: [s('SKU-001',24),s('SKU-003',30)], status: 'Pending', actor: 'Sandeepa Dilmina' },
  { id: 'REQ-0217', destination: 'Warehouse', date: '19 Oct 2026 · 14:30', items: [s('SKU-005',20)], status: 'Pending', actor: 'Sandeepa Dilmina' },
  { id: 'REQ-0216', destination: 'Warehouse', date: '18 Oct 2026 · 10:05', items: [s('SKU-007',24),s('SKU-004',12)], status: 'Pending', actor: 'Sandeepa Dilmina' },
  { id: 'REQ-0215', destination: 'Warehouse', date: '17 Oct 2026 · 11:20', items: [s('SKU-002',48),s('SKU-006',24)], status: 'Approved', actor: 'Sandeepa Dilmina' },
  { id: 'REQ-0214', destination: 'Warehouse', date: '16 Oct 2026 · 15:45', items: [s('SKU-001',12)], status: 'Rejected', actor: 'Sandeepa Dilmina' },
  { id: 'REQ-0213', destination: 'Warehouse', date: '15 Oct 2026 · 12:00', items: [s('SKU-002',40)], status: 'Pending', actor: 'Sandeepa Dilmina' },
  { id: 'REQ-0212', destination: 'Warehouse', date: '14 Oct 2026 · 10:30', items: [s('SKU-004',20)], status: 'Approved', actor: 'Sandeepa Dilmina' },
  { id: 'REQ-0211', destination: 'Warehouse', date: '13 Oct 2026 · 09:40', items: [s('SKU-005',35)], status: 'Pending', actor: 'Sandeepa Dilmina' },
  { id: 'REQ-0210', destination: 'Warehouse', date: '12 Oct 2026 · 15:00', items: [s('SKU-007',12)], status: 'Pending', actor: 'Sandeepa Dilmina' },
  { id: 'REQ-0209', destination: 'Warehouse', date: '10 Oct 2026 · 13:10', items: [s('SKU-003',20)], status: 'Pending', actor: 'Sandeepa Dilmina' },
]
const names: Array<[string,string,string]> = [
  ['Sandeepa Dilmina','Branch Manager','Full time'], ['Amaya Perera','Assistant Manager','Full time'],
  ['Nuwan Kumara','Inventory Supervisor','Full time'], ['Kavindi Silva','Cashier','Full time'],
  ['Ravindu Jayasinghe','Sales Assistant','Part time'], ['Dilani Fernando','Storekeeper','Full time'],
  ['Tharindu Senanayake','Cashier','Part time'], ['Piumi Peiris','Sales Assistant','Full time'],
  ['Malith de Silva','Stock Clerk','Full time'], ['Hashini Rodrigo','Customer Support','Full time'],
  ['Wasana Iresha','Sales Assistant','Part time'], ['Akila Fernando','Storekeeper','Full time'],
]
export const staffMembers: StaffMember[] = names.map(([name,role,type],i) => ({
  id:`EMP-${String(i+1).padStart(3,'0')}`,name,role,type,status:'Active',initials:name.split(' ').map(w=>w[0]).slice(0,2).join(''),
  age:i===0?'22 years':`${23+i} years`,nic:i===0?'199712345678':`1998${String(1234567+i).padStart(7,'0')}`,
  address:i===0?'No. 18, Galle Road, Moratuwa':'Moratuwa, Western Province',phone:i===0?'+94 77 123 4567':`+94 77 234 ${String(5600+i).slice(-4)}`,
  email:i===0?'dilmina21@gmail.com':`${name.toLowerCase().replace(/\s+/g,'.')}@gmail.com`,joined:i===0?'15 March 2021':'12 June 2023',
  experience:i===0?'5 years, 7 months':'3 years',salary:i===0?'LKR 185,000':'LKR 85,000'
}))
export const seedProfile: Profile = {firstName:'Sandeepa',middleName:'',lastName:'Dilmina',displayName:'Sandeepa Dilmina',dob:'2004-09-20',nic:'199712345678',gender:'Male',hometown:'Moratuwa',age:'22',email:'dilmina21@gmail.com',phone:'+94 77 123 4567',address:'No. 18, Galle Road',city:'Moratuwa',province:'Western Province',photo:''}
const message = (id:string, from:'them'|'me', text:string, time:string):ChatMessage=>({id,from,text,time})
export const seedChats:Conversation[] = [
  {id:'nimal',name:'Nimal Kariyawasam',username:'@nimal.kariyawasam',role:'Branch Staff · Moratuwa',initials:'NK',messages:[message('n1','them','Good morning! Fresh Milk stock is down to 24 units.','09:18 AM'),message('n2','me','Thanks Nimal. I will review the low-stock request.','09:22 AM'),message('n3','them','I also isolated 2 damaged Cleaning Liquid bottles on Shelf B2 and sent an exception report.','09:27 AM'),message('n4','me','Good work. Keep those damaged units isolated until the removal is approved.','09:34 AM'),message('n5','them','Understood. The latest product scan is complete.','09:42 AM')]},
  {id:'himath',name:'Himath Kaveesha',username:'@himath.kaveesha',role:'Administrator',initials:'HK',messages:[message('h1','them','Access review completed.','Yesterday')]},
  {id:'amaya',name:'Amaya Perera',username:'@amaya.perera',role:'Assistant Manager',initials:'AP',messages:[message('a1','them','Thanks for the update.','Mon')]},
  {id:'supplier',name:'Demo Supplier',username:'@demo.supplier',role:'Supplier',initials:'DS',messages:[message('s1','them','Quotation details received.','Sun')]}
]
const seedStaffMessages:StaffMessage[] = [
  {id:'SM-001',type:'Offer at sell-first',subject:'Offer at sell-first · 8–12%',recipient:'Sales & Cashiers',body:'Please prioritize the short-expiry items today.',date:'20 Oct 2026 · 09:45'},
  {id:'SM-002',type:'Stop sale & remove',subject:'Stop sale & remove · 14 units',recipient:'Stock team',body:'Keep expired units isolated until the removal request is approved.',date:'19 Oct 2026 · 08:30'}
]
function getInitial<T>(key:string,fallback:T):T {try {const raw=localStorage.getItem(key);return raw?JSON.parse(raw) as T:fallback}catch{return fallback}}
function useDemoState<T>(key:string,initial:T):[T,Dispatch<SetStateAction<T>>]{
  const [state,setState]=useState<T>(()=>getInitial(key,initial))
  useEffect(()=>{try{localStorage.setItem(key,JSON.stringify(state))}catch{/* local storage can be unavailable */}},[key,state]);return [state,setState]
}
type DemoContext={requests:StockRequest[];setRequests:Dispatch<SetStateAction<StockRequest[]>>;staffMessages:StaffMessage[];setStaffMessages:Dispatch<SetStateAction<StaffMessage[]>>;profile:Profile;setProfile:Dispatch<SetStateAction<Profile>>;chats:Conversation[];setChats:Dispatch<SetStateAction<Conversation[]>>}
const Context=createContext<DemoContext|null>(null)
export function BranchDemoProvider({children}:{children:ReactNode}){
 const [requests,setRequests]=useDemoState('aurevix-bm-requests-v1',seedRequests)
 const [staffMessages,setStaffMessages]=useDemoState('aurevix-bm-staffmsgs-v1',seedStaffMessages)
 const [profile,setProfile]=useDemoState('aurevix-bm-profile-v1',seedProfile)
 const [chats,setChats]=useDemoState('aurevix-bm-chats-v1',seedChats)
 return <Context.Provider value={{requests,setRequests,staffMessages,setStaffMessages,profile,setProfile,chats,setChats}}>{children}</Context.Provider>
}
export function useBranchDemo(){const value=useContext(Context);if(!value)throw new Error('BranchDemoProvider missing');return value}
export function saveCsv(filename:string,rows:(string|number)[][]){
 const csv='\uFEFF'+rows.map(row=>row.map(c=>'"'+String(c).replace(/"/g,'""')+'"').join(',')).join('\r\n')
 const blob=new Blob([csv],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;a.click();URL.revokeObjectURL(url)
}
export const total=(r:StockRequest)=>r.items.reduce((sum,x)=>sum+x.quantity,0)
