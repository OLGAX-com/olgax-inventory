/** True when one of the values contains the search text. Empty text matches everything. */
export function matchesSearch(search: string, values: string[]): boolean {
  const text = search.trim().toLowerCase()
  return values.some((value) => value.toLowerCase().includes(text))
}
