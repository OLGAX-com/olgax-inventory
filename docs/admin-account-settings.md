# Admin A04 — Account Settings

Implemented on `feature/admin-account-settings` inside the existing React/Vite/TypeScript Admin workspace. The page is available through Settings at `#/admin/settings`. App's demo Admin entry, Purchasing-before-Admin role priority, existing real-session account destination and authentication are unchanged. A09 Audit Logs is not implemented.

## Inspected sources

All six screenshots and high-fidelity design contexts were read directly from [the AUREVIX Figma file](https://www.figma.com/design/tMWWOQTDuH2XsolSOPMaKH):

| View | Light | Dark |
| --- | --- | --- |
| Account Settings | `30:572` | `30:694` |
| Change Password expanded panel | `1135:3535` | `1135:3554` |
| Demo Save confirmation | `1156:3539` | `1156:3547` |

The main panels retain the Figma desktop geometry (529/555 px widths, 572 px heights at 1440 px), fonts, controls, shadows and colors. The original logo, local Inter fonts, shell, design tokens and shared SVGs are reused. The Dark frame contains a misplaced role-permissions note crossing the profile form; that unrelated overlay is omitted. A compact A04-specific fictional-data label and dirty-state controls explain actual behavior.

Native dialogs implement the expanded password panel and save confirmation. Responsive layouts stack the panels, keep forms usable and allow scrolling in short viewports. Required markers, validation/focus styling and the unavailable-password explanation adapt the static prototypes for accessible use.

## Profile and preferences

The current `User` contract exposes only ID, username and roles. It does not provide an authenticated full name, email or phone. Demo Settings therefore uses the clearly labeled fictional Figma values **Demo Administrator**, **admin@example.test**, and an empty phone. Editing these never changes the login account, JWT claims, directory records or another module's data.

Full name and work email are required. Optional phone validates a basic phone shape when entered. Local demo limits are name 120, email 254 and phone 30 characters; phone needs at least seven digits and accepts a leading plus, spaces, parentheses, dots and hyphens. These are frontend safeguards, not a finalized production profile contract. No email-uniqueness rule is invented.

Low Stock Alerts, Purchase Order Updates, User & Role Changes, and Email Notifications are labeled native buttons with `role="switch"`, `aria-checked`, descriptions and keyboard behavior. They start on/on/on/off, as illustrated, and participate in Save Changes. They do not send email, deliver notifications or modify the existing header notification control.

Save Changes is disabled while pristine or saving. Dirty detection covers profile, switches and appearance. Unsaved profile/preferences are held by the mounted Admin entry and survive navigation to Dashboard, Users/Roles, A07 or A08. Discard restores the saved snapshot, including its appearance choice. A successful **demo** save trims the profile, stores a cloned in-memory snapshot, clears dirty state and shows the inspected confirmation. Cancel/Escape never commits a password or profile draft. Logout/reload clears saved demo settings and retained drafts.

## Appearance

`useAdminAppearance` holds the Light/Dark/System preference for the current Admin session and sends the resolved **Light/Dark** value through App's existing `onThemeChange` callback. It does not introduce a second resolved-theme store, global CSS theme class or storage key.

System uses `matchMedia('(prefers-color-scheme: dark)')` and listens for changes while anywhere in Admin. The listener is removed on explicit Light/Dark selection or Admin unmount. The header toggle selects an explicit mode and overrides System. Appearance updates immediately and is included in the settings save workflow.

On Logout, profile/preferences and the Admin appearance selection reset. App retains its last resolved theme exactly as before; a new Admin session starts with that current theme. Reload still uses App's original Light default. Login and other team modules retain their existing theme behavior.

## Password and real-mode boundary

The inspected backend exposes `/api/auth/login` and `/api/auth/me`, but no profile/preferences update or authenticated password-change endpoint. The Development password-reset bootstrap is not a frontend account-settings capability. No new endpoint, auth contract or backend behavior is introduced.

The password panel visibly says it is a preview with unavailable changes and requests fictional values. It validates required Current/New/Confirm fields, exact confirmation, a different new password, and the Identity policy already configured in `Program.cs`: eight characters, uppercase/lowercase, a number and a symbol. It does **not** verify the current password.

Passwords stay only in the mounted panel's local input state. They are not trimmed, logged, persisted, added to saved settings or sent to a service. After valid local validation, inputs clear **before** calling the unavailable-capability method; its signature accepts no password argument and always rejects. The panel reports that no current password was verified and no password was changed. Close/Escape/navigation/logout unmount the panel and discard its inputs. There is no password-success state in either mode, and demo login credentials are never changed.

`createAdminSettingsService` requires the Admin role for every method. Demo reads/saves use an isolated cloned fixture and explicit allowed fields. Real reads/saves reject with an unavailable-persistence message and no fallback or fake success. The page has loading/error/Retry states without rendering fictional fields on an unavailable read. The existing real Admin destination remains the original account screen; enabling a real Settings route requires an agreed authenticated profile API. Frontend role checks are not server authorization.

## Files

Paths below are relative to `src/frontend/` unless noted.

| Files | Purpose |
| --- | --- |
| `src/modules/admin/AdminAccountSettings.tsx` | Page, profile/preferences, dirty/discard/save flow and unsupported state |
| `src/modules/admin/components/SettingsDialogs.tsx` | Password preview and Figma demo-save confirmation |
| `src/modules/admin/hooks/useAdminAppearance.ts` | Shared callback integration and System media listener |
| `src/modules/admin/settingsTypes.ts`, `mocks/settingsData.ts`, `utils/settings.ts` | Typed contracts, fictional defaults, profile/password validation and dirty/theme helpers |
| `src/modules/admin/services/adminSettingsService.ts` | Admin/mode boundaries and isolated demo saves; password capability always unavailable |
| `src/modules/admin/settings.css`, `settingsAssets.ts`, `public/figma-assets/admin/settings/*.svg` | Scoped layout/theme styles and fourteen exact local Figma exports |
| `src/modules/admin/AdminDashboard.tsx` | Session-scoped service, retained draft, Settings content handoff and appearance hook |
| `src/modules/admin/components/AdminChrome.tsx`, `AdminIcon.tsx`, `accessTypes.ts`, `utils/access.ts` | Enabled Settings route, correct active icons and sidebar state |
| `src/modules/admin/components/AccessUI.tsx` | Optional autocomplete attribute for shared fields; existing defaults preserved |
| `tests/admin-settings.test.ts`, `tests/admin-settings.browser.mjs` | New unit and browser coverage |
| `tests/admin.browser.mjs` | Three unavailable sidebar items remain after enabling Settings |
| `tests/purchasing-workspace.browser.mjs` | Removed one pre-existing duplicate import so the regression script can execute |
| Admin `README.md`, repository `docs/admin-account-settings.md` | Feature/verification documentation |

Exact Light/Dark asset pairs: active Settings `bad16`/`9c3c0` (19 px), Light appearance `d54f8`/`0c989`, Dark appearance `35134`/`c0c36`, System `e553a`/`19a03` (17 px), plus `fa738`/`7e359` (16 px), switch on `d86ce`/`22b1c`, off `43f7d`/`ab479` (42 × 24 px). Shared header/sidebar/Save arrow assets retain their existing local files. No temporary Figma URLs, screenshots as UI, image packages or other dependencies are added.

App, Login, DashboardLayout, auth services, backend, Purchasing/Branch/Branch Staff/Supplier source and package files are unchanged. The untracked root `package-lock.json` was present before this task and is untouched. No staging, branch changes, commits, push, merge or deployment occurred.

## Verification

From `src/frontend`, using existing dependencies:

```powershell
$env:VITE_APP_MODE = 'demo'
npm.cmd run build
npx.cmd --no-install eslint src/App.tsx src/layouts src/modules/admin
node --test
$env:VITE_APP_MODE = 'real'
npm.cmd run build -- --outDir node_modules/.tmp/admin-real-build
```

The requested scoped ESLint and both builds passed. `node --test` passed **74 tests, 0 failed, 0 skipped**, including thirteen new A04 tests. The current baseline also contains Purchasing P09 chat tests; the older A08 milestone's 52-test result is historical. Vite's existing >500 kB bundle warning remains (final main JS approximately 714.55 kB); it is not a build failure.

Browser suites run sequentially with isolated Chrome on debugging port 9227, a demo production preview on 4173 and a real preview on 4174:

```powershell
node tests/admin-settings.browser.mjs
node tests/admin.browser.mjs
node tests/admin-access.browser.mjs
node tests/admin-products.browser.mjs
node tests/admin-references.browser.mjs
node tests/purchasing.browser.mjs
node tests/purchasing-workspace.browser.mjs
node tests/purchasing-chat.browser.mjs
$env:AUREVIX_TEST_ROLE = 'Admin'
node tests/purchasing-real.browser.mjs
$env:AUREVIX_TEST_ROLE = 'PurchasingManager'
node tests/purchasing-real.browser.mjs
```

A04 passed navigation/history/skip/active Settings; required/email/phone validation; every switch and keyboard activation; dirty/discard and draft retention; demo confirmation and saved-state reset; System/OS changes on every Admin page; header override; password validation/unavailable handling, cleared inputs and no success; and storage isolation with zero API requests. Both themes passed at 320/390/600/768/900/901/1024/1280/1440, including Figma panel geometry, all fourteen SVG native sizes/proportions, and mobile/tablet dialog focus/Escape checks. Twenty-six screenshots are saved under `%TEMP%/aurevix-admin-settings-review/`; main Light/Dark, password, confirmation and narrow layouts were visually reviewed.

Verification corrected the password dialog's initial focus (Current Password now precedes Close in DOM order) and added a focus fallback after saving disables Save Changes. One test incorrectly assumed visual confirmation-text order equaled DOM order; its assertion now checks the labeled elements. The Purchasing workspace's duplicate demo-credential import existed in HEAD and was removed without changing its app implementation.

All listed browser suites passed, including existing Dashboard/Login, Users & Roles, A07, A08, Purchasing dashboard/seven-role destinations, its eight-screen workspace, P09 chat and both real-session role checks. No unresolved test failures remain.

Real authentication browser checks use intercepted synthetic responses and do not prove live ASP.NET/Identity integration. Backend settings persistence, real password change, verified profile fields and notification delivery remain unavailable.

For manual review, use the demo preview or run `$env:VITE_APP_MODE='demo'; npm.cmd run dev`, sign in with the displayed fictional Admin account, and select Settings.
