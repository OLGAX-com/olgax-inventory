import { useState } from 'react'
import { FieldValidationError, type FieldErrors } from '../utils/fieldErrors'

/** Runs one save at a time and keeps the messages that the form shows. */
export function useFormSave(fallbackMessage: string) {
  const [errors, setErrors] = useState<FieldErrors>({})
  const [saving, setSaving] = useState(false)

  const save = async (action: () => Promise<void>) => {
    if (saving) return
    setSaving(true)
    setErrors({})
    try {
      await action()
    } catch (error) {
      if (error instanceof FieldValidationError) setErrors(error.fields)
      else setErrors({ form: error instanceof Error ? error.message : fallbackMessage })
    } finally {
      setSaving(false)
    }
  }
  return { errors, setErrors, saving, save }
}
