import { useState } from 'react'
import type { PortalSearch } from './SharedTopbar'

export function usePortalPageSearch<Page extends string>(
  items: readonly { id: Page; label: string }[],
  navigate: (page: Page) => void,
  label: string,
): PortalSearch {
  const [value, setValue] = useState('')
  const term = value.trim().toLowerCase()
  return {
    value,
    onChange: setValue,
    label,
    placeholder: 'Search workspace…',
    results: term
      ? items
          .filter((item) => item.label.toLowerCase().includes(term))
          .map((item) => ({
            id: item.id,
            label: item.label,
            onSelect: () => {
              navigate(item.id)
              setValue('')
            },
          }))
      : [],
  }
}
