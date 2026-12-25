export type CsvValue = string | number | null

/** A cell that starts with = + @ or - could run as a formula in Excel, so it gets a leading '. */
const safeCell = (value: CsvValue) => {
  const text = value === null ? '' : String(value)
  return (/^\s*[=+@-]/.test(text) ? "'" + text : text).replaceAll('"', '""')
}

/** The first character tells Excel that the file is UTF-8. */
export function csvText(rows: CsvValue[][]): string {
  return (
    '\uFEFF' + rows.map((row) => row.map((cell) => `"${safeCell(cell)}"`).join(',')).join('\r\n')
  )
}

export function downloadCsv(filename: string, rows: CsvValue[][]) {
  const url = URL.createObjectURL(new Blob([csvText(rows)], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  // The browser needs a moment to start the download before the address is released.
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
