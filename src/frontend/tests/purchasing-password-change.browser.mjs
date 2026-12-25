// Start the REAL-mode Vite dev server on port 5180 before running this script.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROME_PATH ?? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  args: ['--no-sandbox'],
})

try {
  const page = await browser.newPage()
  await page.goto('http://127.0.0.1:5180/tests/password-change.fixture.html')
  await page.getByRole('heading', { name: 'Change password' }).waitFor()

  const current = page.locator('input[name="current"]')
  const next = page.locator('input[name="new"]')
  const confirmation = page.locator('input[name="confirm"]')
  const submit = page.locator('button[type="submit"]')

  await current.fill('OldAa12!')
  await next.fill('NewAa12!')
  await confirmation.fill('DifferentAa12!')
  await submit.click()
  await page.getByRole('alert').getByText('The new passwords do not match.').waitFor()
  assert.equal(await page.evaluate(() => window.passwordTestCalls), 0)

  await confirmation.fill('NewAa12!')
  await page.getByRole('button', { name: 'Show current password' }).click()
  assert.equal(await current.getAttribute('type'), 'text')
  await page.getByRole('button', { name: 'Hide current password' }).click()
  assert.equal(await current.getAttribute('type'), 'password')

  await page.evaluate(() => {
    window.passwordTestMode = 'pending'
  })
  await submit.click()
  await page.getByRole('button', { name: 'Updating password…' }).waitFor()
  assert.equal(await submit.isDisabled(), true)
  assert.equal(await current.isDisabled(), true)
  await page.evaluate(() => window.passwordTestResolve?.())
  await page
    .getByRole('status')
    .getByText('Password changed. Sign in again with your new password.')
    .waitFor()
  assert.equal(await current.inputValue(), '')
  assert.equal(await next.inputValue(), '')
  assert.equal(await confirmation.inputValue(), '')
  assert.equal(await page.evaluate(() => window.passwordTestCalls), 1)

  await current.fill('OldAa12!')
  await next.fill('NewAa12!')
  await confirmation.fill('NewAa12!')
  await page.evaluate(() => {
    window.passwordTestMode = 'current'
  })
  await submit.click()
  await page.getByRole('alert').getByText('Current password is incorrect.').waitFor()
  assert.equal(await current.getAttribute('aria-invalid'), 'true')

  await page.evaluate(() => {
    window.passwordTestMode = 'policy'
  })
  await submit.click()
  await page
    .getByRole('alert')
    .getByText('The new password must be different and meet the account password requirements.')
    .waitFor()

  await page.evaluate(() => {
    window.passwordTestMode = 'failure'
  })
  await submit.click()
  await page
    .getByRole('alert')
    .getByText('Password could not be changed because the service is unavailable. Retry later.')
    .waitFor()

  console.log(
    'PASS P10 password form: policy/mismatch validation, show/hide, busy state, single submission, success clearing, current-password and service errors.',
  )
} finally {
  await browser.close()
}
