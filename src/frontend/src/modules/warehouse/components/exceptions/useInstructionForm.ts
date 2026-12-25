import type { Dispatch, FormEvent } from 'react'
import { useState } from 'react'
import type { PageNotice } from '../../types/warehouseTypes'

/** Form that sends an instruction to the warehouse staff. */
export function useInstructionForm({
  createManagerInstruction,
  setNotice,
}: {
  createManagerInstruction: (input: {
    title: string
    product: string
    detail: string
    tag?: string
    actionLabel?: string
    tone?: 'blue' | 'amber' | 'red'
    note?: string
  }) => Promise<void>
  setNotice: Dispatch<PageNotice | null>
}) {
  const [isOpen, setIsOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [product, setProduct] = useState('')
  const [detail, setDetail] = useState('')
  const [tone, setTone] = useState<'amber' | 'red' | 'blue'>('amber')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const open = (productName: string) => {
    setError('')
    setProduct(productName)
    setIsOpen(true)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim() || !product.trim() || !detail.trim()) {
      setError('Title, product, and instruction details are required.')
      return
    }
    setError('')
    setSaving(true)
    try {
      await createManagerInstruction({
        title: title.trim(),
        product: product.trim(),
        detail: detail.trim(),
        tone,
      })
      setIsOpen(false)
      setTitle('')
      setDetail('')
      setNotice({
        title: 'Staff Instruction Issued',
        desc: `Sent operational directive "${title.trim()}" to Warehouse Staff.`,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to issue instruction.')
    } finally {
      setSaving(false)
    }
  }

  return {
    isOpen,
    close: () => setIsOpen(false),
    title,
    setTitle,
    product,
    setProduct,
    detail,
    setDetail,
    tone,
    setTone,
    saving,
    error,
    setError,
    open,
    submit,
  }
}
