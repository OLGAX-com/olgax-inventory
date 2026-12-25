const supplierDocumentPrintCss = `
  @page { size: A4; margin: 18mm; }
  * { box-sizing: border-box; }
  body { margin: 0; color: #172b46; font: 10.5pt/1.5 Arial, sans-serif; }
  .sup-print-document { width: 100%; overflow-wrap: anywhere; }
  .sup-print-brand { border-bottom: 2px solid #1d4ed8; padding: 0 0 12px; margin-bottom: 24px; }
  .sup-print-brand strong { display: block; color: #153e75; font-size: 20pt; letter-spacing: .12em; }
  .sup-print-brand small { color: #52647b; font-size: 8pt; letter-spacing: .08em; }
  .sup-print-document h1 { color: #102b4e; font-size: 22pt; margin: 0 0 18px; }
  .sup-print-meta { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 18px; margin: 0 0 22px; }
  .sup-print-meta div { border-bottom: 1px solid #d6deea; padding: 0 0 8px; }
  .sup-print-meta dt { color: #53657c; font-size: 8pt; font-weight: bold; text-transform: uppercase; }
  .sup-print-meta dd { margin: 3px 0 0; font-weight: 600; }
  .sup-print-lines { width: 100%; border-collapse: collapse; margin: 0 0 18px; }
  .sup-print-lines th { background: #edf3fb; color: #19395e; text-align: left; font-size: 8pt; }
  .sup-print-lines th, .sup-print-lines td { border-bottom: 1px solid #d6deea; padding: 9px 7px; vertical-align: top; }
  .sup-print-lines td:last-child, .sup-print-lines th:last-child { text-align: right; }
  .sup-print-lines small { display: block; color: #52647b; margin-top: 2px; }
  .sup-print-total { display: flex; justify-content: flex-end; gap: 28px; border-top: 2px solid #1d4ed8; padding-top: 12px; font-size: 14pt; font-weight: bold; }
  .sup-print-note { margin-top: 28px; padding: 12px; border: 1px solid #b7c5d8; background: #f6f8fb; font-size: 9pt; }
  .sup-print-document button { display: none !important; }
  @media print { .sup-print-document { break-inside: auto; } tr { break-inside: avoid; page-break-inside: avoid; } }
`

/** Prints only the document. A hidden frame keeps the rest of the page out of the print. */
export function printSupplierDocument(button: HTMLButtonElement, title: string) {
  const content = button.closest('article')?.cloneNode(true) as HTMLElement | undefined
  if (!content) return
  content.querySelectorAll('button').forEach((item) => item.remove())
  const frame = globalThis.document.createElement('iframe')
  frame.title = title + ' print view'
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;'
  globalThis.document.body.append(frame)
  const doc = frame.contentDocument
  const view = frame.contentWindow
  if (!doc || !view) {
    frame.remove()
    return
  }
  doc.open()
  doc.write(
    '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>' +
      supplierDocumentPrintCss +
      '</style></head><body></body></html>',
  )
  doc.close()
  doc.title = title
  doc.body.append(content)
  view.addEventListener('afterprint', () => frame.remove(), { once: true })
  view.print()
}
