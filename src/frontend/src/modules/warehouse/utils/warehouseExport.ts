/** Adds today's date, for example warehouse-requests-2026-11-28.csv */
export function datedFileName(name: string) {
  return `${name}-${new Date().toISOString().slice(0, 10)}.csv`
}

/**
 * Shared CSV download & printable PDF report export utilities for Warehouse Manager.
 * Safely neutralizes spreadsheet formula injection prefixes (=, +, -, @).
 */
export function downloadWarehouseCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>,
): void {
  const escapeCell = (raw: string | number | boolean | null | undefined) => {
    const str = raw === null || raw === undefined ? '' : String(raw)
    const safe = /^\s*[=+@-]/.test(str) ? `'${str}` : str
    return `"${safe.replaceAll('"', '""')}"`
  }

  const csvContent = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ].join('\n')

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export function openPrintableWarehouseReport(params: {
  title: string
  subtitle: string
  metrics: Array<{ label: string; value: string }>
  headers: string[]
  rows: Array<Array<string | number | null | undefined>>
}): boolean {
  const win = window.open('', '_blank', 'width=960,height=720')
  if (!win) return false

  const escapeHtml = (val: string | number | null | undefined) =>
    String(val ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')

  const cardsHtml = params.metrics
    .map(
      (m) => `
      <div class="card">
        <div class="label">${escapeHtml(m.label)}</div>
        <div class="val">${escapeHtml(m.value)}</div>
      </div>`,
    )
    .join('')

  const headHtml = params.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')
  const rowsHtml = params.rows
    .map((r) => `<tr>${r.map((c) => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`)
    .join('')

  win.document.write(`<!doctype html>
<html>
<head>
  <title>${escapeHtml(params.title)}</title>
  <style>
    body { font-family: Inter, Arial, sans-serif; padding: 28px; color: #0f172a; }
    h1 { margin: 0 0 6px; font-size: 22px; }
    p { margin: 0 0 18px; color: #475469; font-size: 13px; }
    .cards { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-bottom: 20px; }
    .card { border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px; background: #f8fafc; }
    .label { font-size: 11px; text-transform: uppercase; color: #64748b; font-weight: 700; }
    .val { font-size: 18px; font-weight: 800; margin-top: 4px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border: 1px solid #e2e8f0; padding: 8px 10px; text-align: left; }
    th { background: #f1f5f9; font-weight: 700; }
  </style>
</head>
<body>
  <h1>${escapeHtml(params.title)}</h1>
  <p>${escapeHtml(params.subtitle)} · Generated ${escapeHtml(new Date().toLocaleString())}</p>
  <div class="cards">${cardsHtml}</div>
  <table>
    <thead><tr>${headHtml}</tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
</body>
</html>`)
  win.document.close()
  win.focus()
  win.print()
  return true
}
