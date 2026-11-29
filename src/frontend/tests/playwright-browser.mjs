import { pathToFileURL } from 'node:url'

export async function launchTestBrowser() {
  const entry = process.env.AUREVIX_PLAYWRIGHT_ENTRY
  if (!entry) throw new Error('Set AUREVIX_PLAYWRIGHT_ENTRY to the temporary Playwright index.mjs.')
  const { chromium } = await import(pathToFileURL(entry).href)
  return chromium.launch({ headless: true })
}
