import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { currentClockTime } from '../../../utils/dateTime'
import { useStoredState } from '../../../utils/useStoredState'
import type { StaffActivity } from '../types/staffTypes'
import {
  seedActivities,
  seedChats,
  seedExceptions,
  seedNotifications,
  seedProducts,
  seedProfile,
  seedRequests,
  seedTasks,
} from './demo/workspace'
import { StaffContext, type StaffStore } from './staffStore'
import { staffStorageKey } from './staffStorage'

// The Demo staff username was renamed. The records of the old name are copied once.
const newPrefix = staffStorageKey('nimal.kariyawasam', '')
const oldPrefix = staffStorageKey('demo.ishara', '')

function copyRecordsOfOldUsername(key: string) {
  if (!key.startsWith(newPrefix)) return
  try {
    if (window.localStorage.getItem(key) !== null) return
    const saved = window.localStorage.getItem(oldPrefix + key.slice(newPrefix.length))
    if (saved !== null) window.localStorage.setItem(key, saved)
  } catch {
    /* Storage is optional in Demo mode. */
  }
}

function useStaffRecords<T>(username: string, name: string, initial: T) {
  const key = staffStorageKey(username, name)
  // Runs once, before useStoredState reads the key for the first time.
  useState(() => copyRecordsOfOldUsername(key))
  return useStoredState(key, initial)
}

/** Dismissed notifications stay away after a refresh, but come back after the next sign-in. */
function useSessionNotifications(username: string) {
  const key = staffStorageKey(username, 'notifications')
  const [notifications, setNotifications] = useState<string[]>(() => {
    try {
      const saved: unknown = JSON.parse(window.sessionStorage.getItem(key) ?? 'null')
      return Array.isArray(saved) && saved.every((item) => typeof item === 'string')
        ? saved
        : seedNotifications
    } catch {
      return seedNotifications
    }
  })
  useEffect(() => {
    try {
      window.sessionStorage.setItem(key, JSON.stringify(notifications))
    } catch {
      /* Storage is optional in Demo mode. */
    }
  }, [key, notifications])
  return [notifications, setNotifications] as const
}

export function StaffProvider({ username, children }: { username: string; children: ReactNode }) {
  const [products, setProducts] = useStaffRecords(username, 'products', seedProducts)
  const [requests, setRequests] = useStaffRecords(username, 'requests', seedRequests)
  const [exceptions, setExceptions] = useStaffRecords(username, 'exceptions', seedExceptions)
  const [activities, setActivities] = useStaffRecords(username, 'activities', seedActivities)
  const [tasks, setTasks] = useStaffRecords(username, 'tasks', seedTasks)
  const [chats, setChats] = useStaffRecords(username, 'chats', seedChats)
  const [profile, setProfile] = useStaffRecords(username, 'profile', seedProfile)
  const [notifications, setNotifications] = useSessionNotifications(username)

  const value = useMemo<StaffStore>(() => {
    const addActivity = (activity: Omit<StaffActivity, 'time'>) =>
      setActivities((all) => [{ ...activity, time: currentClockTime() }, ...all])
    return {
      products,
      requests,
      exceptions,
      activities,
      tasks,
      chats,
      profile,
      notifications,
      setProfile,
      setNotifications,
      addRequest(request) {
        setRequests((all) => [request, ...all])
        addActivity({
          id: request.id,
          product: request.product,
          sku: request.sku,
          action: 'Low-stock request',
          qty: request.qty,
          status: 'Submitted',
        })
      },
      addException(exception) {
        setExceptions((all) => [exception, ...all])
        addActivity({
          id: exception.id,
          product: exception.product,
          sku: exception.sku,
          action: `${exception.type} report`,
          qty: exception.qty,
          status: 'Submitted',
        })
      },
      updateProduct(sku, quantity) {
        const product = products.find((item) => item.sku === sku)
        if (!product) return
        setProducts((all) =>
          all.map((item) => (item.sku === sku ? { ...item, stock: quantity } : item)),
        )
        addActivity({
          id: `sc-${Date.now()}`,
          sku,
          product: product.name,
          action: 'Stock count updated',
          qty: quantity,
          status: 'Updated',
        })
      },
      changeTask(id) {
        setTasks((all) =>
          all.map((task) => {
            if (task.id !== id) return task
            return task.status === 'Completed'
              ? { ...task, status: 'Pending', tone: 'amber' }
              : { ...task, status: 'Completed', tone: 'green' }
          }),
        )
      },
      addChatMessage(id, body) {
        const message = { id: Date.now(), from: 'me' as const, body, time: currentClockTime() }
        setChats((all) =>
          all.map((chat) =>
            chat.id === id
              ? { ...chat, snippet: body, messages: [...chat.messages, message] }
              : chat,
          ),
        )
      },
      addChat(name, contactUsername, role) {
        const chat = {
          id: contactUsername.replace('@', ''),
          name,
          username: contactUsername,
          role,
          snippet: 'Start a conversation',
          messages: [],
        }
        setChats((all) =>
          all.some((item) => item.username === contactUsername) ? all : [chat, ...all],
        )
      },
    }
  }, [
    products,
    requests,
    exceptions,
    activities,
    tasks,
    chats,
    profile,
    notifications,
    setProducts,
    setRequests,
    setExceptions,
    setActivities,
    setTasks,
    setChats,
    setProfile,
    setNotifications,
  ])
  return <StaffContext.Provider value={value}>{children}</StaffContext.Provider>
}
