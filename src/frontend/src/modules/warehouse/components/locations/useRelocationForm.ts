import type { Dispatch, FormEvent, SetStateAction } from 'react'
import { useState } from 'react'
import type { WarehouseProduct, WarehouseShelfRow } from '../../types/warehouseTypes'

/** Form that asks a staff member to move stock to another shelf. */
export function useRelocationForm({
  products,
  rows,
  assignableStaff,
  setLocationError,
  createRelocationTask,
  setNotice,
}: {
  products: WarehouseProduct[]
  rows: WarehouseShelfRow[]
  assignableStaff: { username: string; displayName: string }[]
  setLocationError: Dispatch<SetStateAction<string>>
  createRelocationTask: (input: {
    sku: string
    destLocationCode: string
    qty: number
    assignedStaff: string
    title?: string
    priorityTone?: 'blue' | 'amber'
  }) => Promise<void>
  setNotice: Dispatch<SetStateAction<{ title: string; desc: string } | null>>
}) {
  const [isOpen, setIsOpen] = useState(false)
  const [sku, setSku] = useState('')
  const [destination, setDestination] = useState('')
  const [quantity, setQuantity] = useState('1')
  const [staff, setStaff] = useState('')
  const [tone, setTone] = useState<'blue' | 'amber'>('blue')
  const [saving, setSaving] = useState(false)

  const open = () => {
    const usableShelf = rows.find((row) => row.status !== 'Unavailable / Maintenance') ?? rows[0]
    setLocationError('')
    setSku((products.find((product) => product.stock > 0) ?? products[0])?.sku || '')
    setDestination(usableShelf?.locationCode || '')
    setStaff(assignableStaff[0] ? `@${assignableStaff[0].username}` : '')
    setQuantity('1')
    setIsOpen(true)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const selectedSku = sku || products[0]?.sku || ''
    const dest = destination || rows[0]?.locationCode || ''
    const staffUser = staff || (assignableStaff[0] ? `@${assignableStaff[0].username}` : '')
    const qty = Number(quantity)
    if (!selectedSku || !dest || !staffUser || !Number.isInteger(qty) || qty < 1) {
      setLocationError('Select a SKU, destination shelf, valid quantity, and staff account.')
      return
    }
    setLocationError('')
    setSaving(true)
    try {
      await createRelocationTask({
        sku: selectedSku,
        destLocationCode: dest,
        qty,
        assignedStaff: staffUser,
        priorityTone: tone,
      })
      setIsOpen(false)
      setNotice({
        title: 'Relocation Task Assigned',
        desc: `Assigned ${staffUser} to move ${qty}x ${selectedSku} to shelf ${dest}.`,
      })
    } catch (err) {
      setLocationError(err instanceof Error ? err.message : 'Unable to assign relocation task.')
    } finally {
      setSaving(false)
    }
  }

  return {
    isOpen,
    setIsOpen,
    sku,
    setSku,
    destination,
    setDestination,
    quantity,
    setQuantity,
    staff,
    setStaff,
    tone,
    setTone,
    saving,
    open,
    submit,
  }
}
