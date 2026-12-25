/**
 * Saves first and then reloads the list. If only the reload fails, the record is already saved, so the
 * page must not tell the user that the save failed. An error from the save itself is passed to the caller.
 */
export async function saveThenRefresh<T>(
  save: () => Promise<T>,
  refresh: () => Promise<void>,
): Promise<{ result: T; refreshFailed: boolean }> {
  const result = await save()
  try {
    await refresh()
    return { result, refreshFailed: false }
  } catch {
    return { result, refreshFailed: true }
  }
}
