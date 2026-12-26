// Run against the Real production build (VITE_APP_MODE=real npm run build).
// The built SPA is rendered with in-memory API fixtures; no API or database is contacted.
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const assets = new URL('../dist/assets/', import.meta.url)
const files = await readdir(assets)
const js = await readFile(
  new URL(
    files.find((name) => /^index-.*\.js$/.test(name)),
    assets,
  ),
  'utf8',
)
const css = await readFile(
  new URL(
    files.find((name) => /^index-.*\.css$/.test(name)),
    assets,
  ),
  'utf8',
)
const browser = await chromium.launch({
  ...(process.env.AUREVIX_BROWSER_PATH ? { executablePath: process.env.AUREVIX_BROWSER_PATH } : {}),
})
const widths = [1440, 820, 390]
let count = 0
try {
  for (const width of widths)
    for (const theme of ['light', 'dark']) {
      const context = await browser.newContext({ viewport: { width, height: 900 } })
      try {
        const page = await context.newPage()
        await page.route('**/*', (route) => route.abort()) // No network, including images.
        await page.setContent(
          '<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div></body></html>',
        )
        await page.addStyleTag({ content: css })
        await page.evaluate((theme) => {
          const user = { id: 'staff', username: 'qa-staff', roles: ['BranchStaff'] }
          const member = {
            name: 'Staff test branch',
            code: 'BR-QA',
            address: '',
            fullName: 'QA Staff',
            locationId: 'branch',
            notificationsReadUtc: null,
            theme,
          }
          const members = [
            { ...user, name: 'QA Staff' },
            { id: 'manager', username: 'qa-manager', name: 'QA Manager', roles: ['BranchManager'] },
          ]
          let details = {
            firstName: 'QA',
            middleName: '',
            lastName: 'Staff',
            displayName: 'QA Staff',
            dob: '',
            nic: '',
            gender: '',
            hometown: '',
            age: '',
            email: 'staff@example.test',
            phone: '',
            address: '',
            city: '',
            province: '',
            photo: '',
          }
          const entries = [
            {
              id: 'message',
              kind: 'Message',
              actorId: 'manager',
              recipientId: 'staff',
              note: 'Fixture message',
              createdUtc: '2026-12-01T10:00:00Z',
              status: 'Recorded',
            },
          ]
          let password = 'FixtureOld1!'
          const calls = []
          window.__fixtureCalls = calls
          const json = (data, status = 200) =>
            new Response(JSON.stringify(data), {
              status,
              headers: { 'Content-Type': 'application/json' },
            })
          window.fetch = async (input, init = {}) => {
            const path = String(input)
            const method = init.method ?? 'GET'
            calls.push(method + ' ' + path)
            const body = init.body ? JSON.parse(init.body) : {}
            if (path === '/api/auth/login')
              return body.username === user.username && body.password === password
                ? json({
                    accessToken: 'fixture-token',
                    expiresAtUtc: new Date(Date.now() + 600000).toISOString(),
                  })
                : json({}, 401)
            if (path === '/api/auth/me') return json(user)
            if (path === '/api/auth/me/settings')
              return json({ ...user, fullName: member.fullName, email: details.email })
            if (path === '/api/branch/workspace')
              return json({
                member,
                members,
                entries: [...entries].reverse(),
                stocks: [],
                catalog: [],
                warehouses: [],
              })
            if (path === '/api/branch/personal-details') {
              if (method === 'PUT') {
                details = body
                return new Response(null, { status: 204 })
              }
              return json({ details, displayName: details.displayName })
            }
            if (path === '/api/branch/settings' && method === 'PUT') {
              member.theme = body.theme
              return new Response(null, { status: 204 })
            }
            if (
              path === '/api/branch/entries' &&
              method === 'POST' &&
              body.recipientId === 'manager'
            ) {
              entries.push({
                ...entries[0],
                id: 'sent',
                actorId: 'staff',
                recipientId: 'manager',
                note: body.note,
              })
              return new Response(null, { status: 204 })
            }
            if (path === '/api/auth/change-password') {
              if (body.currentPassword !== password)
                return json({ message: 'Current password is incorrect.' }, 400)
              password = body.newPassword
              return new Response(null, { status: 204 })
            }
            return json({ message: 'Unexpected fixture request' }, 403)
          }
        }, theme)
        await page.addScriptTag({ content: js, type: 'module' })
        const login = async (password) => {
          await page.locator('#username').fill('qa-staff')
          await page.locator('#password').fill(password)
          await page.getByRole('button', { name: 'Sign in', exact: true }).click()
        }
        await login('FixtureOld1!')
        const shell = page.locator('.bs-shell--' + theme)
        await shell.waitFor()
        await shell.getByRole('button', { name: 'Refresh', exact: true }).waitFor()
        const nav = async (label) => {
          const menu = page.locator('.bs-shell').getByRole('button', { name: 'Open navigation' })
          if (await menu.isVisible()) await menu.click()
          await page.locator('.bs-nav').getByRole('button', { name: label, exact: true }).click()
        }
        const checkLayout = async (selector) => {
          await page.locator(selector).waitFor()
          const bounds = await page.locator(selector).evaluate((el) => ({
            width: el.clientWidth,
            scroll: el.scrollWidth,
            page: document.documentElement.scrollWidth,
            viewport: innerWidth,
          }))
          assert.ok(
            bounds.scroll <= bounds.width + 2 && bounds.page <= bounds.viewport + 2,
            JSON.stringify({ width, theme, selector, bounds }),
          )
          count++
        }
        await nav('Profile')
        await checkLayout('.sp-profile-page')
        assert.equal(
          await page.getByLabel('Branch', { exact: true }).inputValue(),
          'Staff test branch · BR-QA',
        )
        assert.equal(await page.getByLabel('Monthly salary').count(), 0)
        assert.equal(
          await page
            .getByLabel('First name', { exact: true })
            .evaluate((el) => getComputedStyle(el).fontSize),
          '14px',
        )
        await page.getByLabel('First name', { exact: true }).fill('Updated')
        await page.getByRole('button', { name: 'Save Changes' }).click()
        await page.getByText('Profile saved.', { exact: true }).waitFor()
        await nav('Chat')
        await checkLayout('.sp-chat-page')
        await page.getByText('Fixture message', { exact: true }).last().waitFor()
        assert.equal(
          await page
            .locator('.sp-chat-bubble p')
            .first()
            .evaluate((el) => getComputedStyle(el).fontSize),
          '15px',
        )
        await page.getByLabel('Type a message').fill('Staff fixture reply')
        await page.getByRole('button', { name: 'Send ➤' }).click()
        await page
          .locator('.sp-chat-history')
          .getByText('Staff fixture reply', { exact: true })
          .waitFor()
        await nav('Settings')
        await checkLayout('.sp-settings-page')
        const form = page.locator('.sp-password-form')
        assert.equal(await form.evaluate((el) => getComputedStyle(el).display), 'grid')
        assert.equal(
          await form
            .locator('input')
            .first()
            .evaluate((el) => getComputedStyle(el).fontSize),
          '14px',
        )
        assert.equal(
          await page
            .locator('.sp-password-form .sp-button-primary')
            .evaluate((el) => getComputedStyle(el).backgroundColor),
          'rgb(37, 99, 235)',
        )
        await page
          .getByRole('button', { name: theme === 'dark' ? 'Light' : 'Dark', exact: false })
          .filter({
            hasText: theme === 'dark' ? 'Bright, clean interface' : 'Easy on the eyes at night',
          })
          .click()
        await page.locator('.bs-shell--' + (theme === 'dark' ? 'light' : 'dark')).waitFor()
        await form.locator('[name=current]').fill('WrongFixture1!')
        await form.locator('[name=new]').fill('FixtureNew1_')
        await form.locator('[name=confirm]').fill('Mismatch1!')
        await form.getByRole('button', { name: 'Update password' }).click()
        await form.getByText('The new passwords do not match.').waitFor()
        assert.equal(
          await page.evaluate(
            () => window.__fixtureCalls.filter((call) => call.includes('change-password')).length,
          ),
          0,
        )
        await form.locator('[name=confirm]').fill('FixtureNew1_')
        await form.getByRole('button', { name: 'Update password' }).click()
        await form.getByText('Current password is incorrect.').waitFor()
        await form.locator('[name=current]').fill('FixtureOld1!')
        await form.getByRole('button', { name: 'Update password' }).click()
        await page
          .getByText('Password changed. Sign in with your new password.', { exact: true })
          .waitFor()
        await login('FixtureOld1!')
        await page.getByText('Invalid username or password.', { exact: true }).waitFor()
        await login('FixtureNew1_')
        await page.locator('.bs-shell').waitFor()
        const calls = await page.evaluate(() => window.__fixtureCalls)
        assert.ok(calls.includes('POST /api/auth/change-password'))
        assert.ok(!calls.some((call) => call.includes('/api/branch/me/')))
      } finally {
        await context.close()
      }
    }
  console.log(
    `Verified ${count} shared page layouts across three widths and both themes, plus Staff profile save, chat, theme and password interactions with mocked APIs.`,
  )
} finally {
  await browser.close()
}
