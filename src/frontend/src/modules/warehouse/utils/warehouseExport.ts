/**
 * Shared CSV download & printable PDF report export utilities for Warehouse Manager.
 * Safely neutralizes spreadsheet formula injection prefixes (=, +, -, @).
 */
export function downloadWarehouseCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>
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
      </div>`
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

export type PackingSlipPdfPayload = {
  slipId: string
  requestId: string
  branchName: string
  productName: string
  sku: string
  quantity: number
  pickedQty: number
  expiryDate?: string
  staffName: string
  startedAt?: string
  completedAt?: string
  status?: string
}

function toAsciiPdfText(raw: string | number | undefined): string {
  const normalized = String(raw ?? '')
    .replaceAll('·', '-')
    .replaceAll('—', '-')
    .replaceAll('–', '-')
    .replaceAll('✓', 'OK')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return normalized
    .replaceAll('\\', '\\\\')
    .replaceAll('(', '\\(')
    .replaceAll(')', '\\)')
}

/**
 * Builds a standards-compliant A4 PDF 1.4 binary for a verified Warehouse Packing Slip.
 */
export function buildPackingSlipPdfBytes(payload: PackingSlipPdfPayload): Uint8Array {
  const lines: string[] = []
  const addText = (x: number, y: number, font: 'F1' | 'F2', size: number, text: string) => {
    lines.push(`BT /${font} ${size} Tf 1 0 0 1 ${x} ${y} Tm (${toAsciiPdfText(text)}) Tj ET`)
  }
  const addRule = (x: number, y: number, w: number) => {
    lines.push(`0.6 w 0.82 0.86 0.91 RG ${x} ${y} m ${x + w} ${y} l S`)
  }

  // Header band
  lines.push('0.96 0.97 0.99 rg 42 742 511 64 re f')
  lines.push('0.14 0.39 0.92 RG 1.2 w 42 742 511 64 re S')
  lines.push('0.06 0.09 0.16 rg')
  addText(56, 782, 'F2', 15, 'AUREVIX CENTRAL WAREHOUSE (WH_001)')
  addText(56, 762, 'F1', 10, 'OFFICIAL BRANCH DISPATCH PACKING SLIP')
  addText(415, 782, 'F2', 13, `SLIP: ${payload.slipId}`)
  addText(415, 762, 'F1', 9, `STATUS: ${payload.status || 'VERIFIED'}`)

  // Summary rows
  lines.push('0.06 0.09 0.16 rg')
  addText(42, 708, 'F2', 11, 'DISPATCH & TIMELINE DETAILS')
  addRule(42, 700, 511)

  const metaRows: Array<[string, string]> = [
    ['Packing Slip ID:', payload.slipId],
    ['Requisition Reference:', payload.requestId],
    ['Destination Branch:', payload.branchName],
    ['Packed By (Staff Member):', payload.staffName],
    ['Picking Started Date & Time:', payload.startedAt || 'Recorded'],
    ['Packing Completed Date & Time:', payload.completedAt || 'Recorded'],
  ]
  let yPos = 680
  for (const [label, val] of metaRows) {
    addText(46, yPos, 'F2', 10, label)
    addText(235, yPos, 'F1', 10, val)
    yPos -= 20
  }

  // Product table
  const tableTop = yPos - 14
  addText(42, tableTop + 18, 'F2', 11, 'PACKED CONSIGNMENT ITEMS')
  lines.push(`0.94 0.96 0.98 rg 42 ${tableTop - 16} 511 24 re f`)
  lines.push(`0.82 0.86 0.91 RG 0.8 w 42 ${tableTop - 16} 511 24 re S`)
  lines.push('0.06 0.09 0.16 rg')
  addText(50, tableTop - 8, 'F2', 9, 'PRODUCT NAME')
  addText(295, tableTop - 8, 'F2', 9, 'SKU')
  addText(385, tableTop - 8, 'F2', 9, 'PACKED QTY')
  addText(468, tableTop - 8, 'F2', 9, 'EXPIRY DATE')

  const rowY = tableTop - 42
  lines.push(`0.82 0.86 0.91 RG 0.8 w 42 ${rowY - 8} 511 34 re S`)
  addText(50, rowY + 6, 'F2', 10, payload.productName.slice(0, 42))
  addText(295, rowY + 6, 'F1', 10, payload.sku)
  addText(385, rowY + 6, 'F2', 10, `${payload.quantity} units`)
  addText(468, rowY + 6, 'F1', 10, payload.expiryDate || 'N/A')

  // Footer
  addRule(42, 130, 511)
  addText(42, 110, 'F1', 9, `Prepared & Verified By: ${payload.staffName}`)
  addText(42, 94, 'F1', 9, 'Authorized Dispatch Approval: Warehouse Manager - Central Warehouse')
  addText(42, 76, 'F1', 8, `Generated by Aurevix IMS on ${new Date().toISOString().slice(0, 19).replace('T', ' ')} UTC`)

  const streamContent = lines.join('\n')
  const encoder = new TextEncoder()
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    `6 0 obj\n<< /Length ${encoder.encode(streamContent).length} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
  ]

  const header = '%PDF-1.4\n'
  const parts: string[] = [header]
  const offsets: number[] = []
  let byteLength = encoder.encode(header).length

  for (const obj of objects) {
    offsets.push(byteLength)
    parts.push(obj)
    byteLength += encoder.encode(obj).length
  }

  const xrefOffset = byteLength
  parts.push(`xref\n0 ${objects.length + 1}\n`)
  parts.push('0000000000 65535 f \n')
  for (const offset of offsets) {
    parts.push(`${String(offset).padStart(10, '0')} 00000 n \n`)
  }
  parts.push(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`)

  return encoder.encode(parts.join(''))
}

/**
 * Generates and downloads a real PDF file for a Warehouse Packing Slip.
 */
export function downloadPackingSlipPdf(payload: PackingSlipPdfPayload): void {
  const bytes = buildPackingSlipPdfBytes(payload)
  const pdfCopy = new Uint8Array(bytes.length)
  pdfCopy.set(bytes)
  const blob = new Blob([pdfCopy.buffer], { type: 'application/pdf' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  const safeId = payload.slipId.replace(/[^A-Za-z0-9_-]/g, '') || 'PackingSlip'
  link.download = `Packing-Slip-${safeId}.pdf`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
