import { useState } from 'react'
import { useWarehouse } from '../../data/warehouseStore'
import type { PageNotice, WarehouseException } from '../../types/warehouseTypes'

type CaseDraft = {
  note: string
  status: WarehouseException['status']
  action: string
}

/** Unsaved investigation text. Each case has its own draft, so notes cannot reach another case. */
export function useCaseForm(
  selected: WarehouseException | undefined,
  notify: (notice: PageNotice) => void,
) {
  const { addExceptionNote, isRealMode } = useWarehouse()
  const [drafts, setDrafts] = useState<Record<string, Partial<CaseDraft>>>({})

  const draft: CaseDraft = {
    note: '',
    status: selected?.status ?? 'Open',
    action: selected?.actionRequired ?? '',
    ...(selected && drafts[selected.id]),
  }

  const change = (changes: Partial<CaseDraft>) => {
    if (!selected) return
    setDrafts((current) => ({ ...current, [selected.id]: { ...current[selected.id], ...changes } }))
  }

  const save = async () => {
    if (!selected) return
    const note = draft.note.trim() || (isRealMode ? '' : selected.notes)
    if (!note) return
    if ((await addExceptionNote(selected.id, note, draft.status, draft.action)) === false) return
    setDrafts((current) => ({ ...current, [selected.id]: {} }))
    notify({
      title: 'Investigation Notes Saved',
      desc: isRealMode
        ? 'Investigation notes and case status were saved.'
        : `Updated investigation notes and next action ("${draft.action}") for ${selected.id}.`,
    })
  }

  return { draft, change, save }
}
