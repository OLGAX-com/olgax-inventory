import { useState, type FormEvent } from 'react'
import { useWarehouse } from '../../data/warehouseStore'

export type TaskTone = 'blue' | 'amber' | 'green' | 'red'

/** Form that gives a shift task to the warehouse staff. */
export function useStaffTaskForm(onAssigned: (title: string) => void) {
  const { createStaffTask } = useWarehouse()
  const [isOpen, setIsOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [detail, setDetail] = useState('')
  const [tone, setTone] = useState<TaskTone>('blue')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const open = () => {
    setError('')
    setIsOpen(true)
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const task = { title: title.trim(), detail: detail.trim(), tone }
    if (!task.title || !task.detail) {
      setError('Task title and details are required.')
      return
    }
    setError('')
    setSaving(true)
    try {
      await createStaffTask(task)
      setIsOpen(false)
      setTitle('')
      setDetail('')
      onAssigned(task.title)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to assign shift task.')
    } finally {
      setSaving(false)
    }
  }

  return {
    isOpen,
    title,
    setTitle,
    detail,
    setDetail,
    tone,
    setTone,
    saving,
    error,
    open,
    close: () => setIsOpen(false),
    submit,
  }
}
