# Shared portal modules

## Architecture and scope

The public entry point is `src/frontend/src/modules/shared/index.ts`. Shared pages render caller-supplied values and invoke callbacks; authorization, account identity, persistence, demo fixtures and API calls remain role-owned. Importability alone is not a completed role integration. The table below describes the existing route wiring in this source snapshot, not a claim that every role has a live backend.

```text
src/frontend/src/modules/shared/
  navigation/ SharedSidebar.tsx, SharedTopbar.tsx, SharedNotifications.tsx, SharedSupport.tsx, PortalIcon.tsx, usePortalPageSearch.ts, navigation.css
  chat/       ChatPage.tsx, types.ts, chat.css
  profile/    ProfilePage.tsx, ReadOnlyDetailsGrid.tsx, types.ts
  settings/   SettingsPage.tsx, ChangePassword.tsx, AppearanceOptions.tsx, types.ts
  styles/     shared.css
  index.ts
```

Use the shared navigation components within the existing role shell and shared pages inside its content area. Shared styling maps existing role theme tokens at the page root. Business dashboard pages remain role-owned.

## Shared sidebar and topbar

Admin, Branch Manager, Branch Staff, Warehouse Manager, Warehouse Staff, Supplier and Purchasing Manager now use the same `SharedSidebar`, `SharedTopbar`, `SharedNotifications` and `SharedSupport` in their existing Demo and Real workspaces. The existing route and permission adapters remain responsible for which screens are exposed; loading/error states remain role-owned. Warehouse Staff retains all nine existing pages and its existing warehouse service.

The shared navigation establishes a 248px desktop sidebar, common branding, active-page styling, responsive drawer at 900px and below, theme controls, account menu, logout and shared chat unread badge. The topbar uses caller-provided search and notification adapters. All seven roles support page search. Warehouse Manager and Warehouse Staff retain their authorized inventory lookup; Purchasing and Supplier page suggestions supplement their existing business-list search behavior. Purchasing uses page-only search on screens without list filtering. The shared header displays the signed-in username and role; a saved display name and avatar remain available without overriding the login identity. Admin now displays active low-stock alerts from its authorized dashboard summary and unread private chat messages. Purchasing uses its existing authorized Supplier portal inbox and unread private chat messages in Real Mode; its Demo inbox stays fictional. Purchasing uses the shared drawer instead of its previous mobile bottom navigation.

For another role, supply its own typed menu items and callbacks, rather than modifying the shared components to hard-code role-specific pages:

```tsx
import { SharedSidebar, SharedTopbar, usePortalPageSearch } from '../shared'
import type { PortalNavigationItem } from '../shared'

// Within the existing role shell:
const items: PortalNavigationItem<Page>[] = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
]
const search = usePortalPageSearch(items, navigate, 'Search pages')

return <div className={`portal-chrome portal-chrome--${theme}`}>
  <SharedSidebar role={roleLabel} items={items} activePage={page}
    onNavigate={navigate} onLogout={logout}
    mobileOpen={menuOpen} onMobileClose={() => setMenuOpen(false)} />
  <div className="portal-main">
    <SharedTopbar title={roleLabel} role={roleLabel} username={username}
      theme={theme} onThemeChange={changeTheme} search={search}
      onMenuClick={() => setMenuOpen(true)} mobileOpen={menuOpen}
      onLogout={logout} />
    {/* Existing role-specific screens */}
  </div>
</div>
```

Pass a `SharedNotifications` adapter through `notifications`, identity-derived account information through `username` / `displayName`, and supported profile/settings actions through `accountActions`. The shared chrome grants no permissions and makes no new API requests of its own; the Purchasing role adapter reads its existing authorized Supplier portal endpoint, and the shared chat provider supplies the existing unread count. It requires no schema migration or new credentials.

To run the seven-role navigation regression, start the frontend in Demo Mode and then run from `src/frontend`:

```sh
# Terminal 1
VITE_APP_MODE=demo npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
# Terminal 2 (requires Playwright-compatible Chromium)
node tests/shared-navigation.browser.mjs
```

Optionally set `AUREVIX_BROWSER_PATH` to a compatible Chromium executable and `AUREVIX_SCREENSHOT_DIR` to an output directory. The test checks all 57 role navigation entries, responsive sidebar, theme, account/logout, page-search, notifications, working support dialogs and profile-menu navigation for each role, and asserts that Demo Mode does not call the backend.


### Shared controls follow-up

- `SharedNotifications` owns the uniform red badge, accessible popover, empty/loading messages, theme colors and mobile sizing. It distinguishes unread records, active operational alerts and read-only updates in the footer; the badge also includes unread private chat messages. It does not invent a read/dismiss API.
- Branch Manager and Branch Staff reuse the existing activity read endpoint in Real Mode; unresolved stock alerts remain active. Their demo read and dismissal state stays browser-local. Warehouse uses its current provider read/dismiss callbacks. Supplier uses its existing event dismissal endpoint and event read flags, retaining its notification preference. Purchasing demo inbox remains read-only. Admin Real Mode shows active low-stock alerts. Purchasing Real Mode shows incoming non-dismissed Supplier portal events as read-only updates (no buyer read/dismiss endpoint exists); the data refreshes on opening the bell. Neither fabricates a persisted notification inbox.
- The bell includes private chat unread counts from the existing authenticated chat provider. Open Chat navigates to the authorized role's chat page, which updates the read cursor through the existing API.
- `SharedSupport` opens a native help dialog and offers Open Chat when the role already has an enabled chat route. It creates no helpdesk ticket, exposes no invented contact details, and works in Demo Mode without API access.
- Each role's account dropdown displays the authenticated username and role and links to View Profile, Settings, Private Chat and Logout where those routes are available. Admin uses the existing combined profile/settings page. Purchasing Real Mode uses its existing P10 combined preferences/read-only identity route; no identity editing or password API is added. Demo reset remains a Purchasing-only action. No action is exposed when the corresponding route is unavailable.
- Existing business permission checks, notification preferences, schemas, routes and API authentication are unchanged. Unavailable feeds explicitly report their status instead of supplying fictional data.

## Actual route integration

| Role | Chat | Profile | Settings | Route adapter(s), relative to `src/frontend/src/modules` |
|---|---|---|---|---|
| Admin | Existing Demo UI; shared Real API not wired into this route | Combined account page (shared settings account fields) | Shared; retains Admin password dialog | `admin/chat/SharedAdminChat.tsx`, `admin/AdminAccountSettings.tsx` |
| Branch Manager | Shared Demo/Real | Shared Demo/Real; protected employment extension in Real | Shared Demo/Real; shared password form in Real | `branch/pages/ChatPage.tsx`, `branch/real/BranchChat.tsx`, `branch/pages/ProfilePage.tsx`, `branch/real/PersonalProfile.tsx`, `branch/pages/SettingsPage.tsx`, `branch/real/RealBranchSettings.tsx`, `branch/real/PasswordSettings.tsx` |
| Branch Staff | Shared Demo/Real | Shared Demo/Real | Shared Demo/Real; shared password form in Real | `branchStaff/pages/Chat.tsx`, `branch/real/BranchChat.tsx`, `branchStaff/pages/Profile.tsx`, `branch/real/PersonalProfile.tsx`, `branchStaff/pages/Settings.tsx`, `branch/real/RealStaffSettings.tsx` |
| Warehouse Manager | Shared Demo/Real | Shared Demo/Real with protected employment fields | Shared Demo/Real with email verification and password change in Real | `warehouse/pages/{ChatPage,ProfilePage,SettingsPage}.tsx` |
| Warehouse Staff | Shared Demo/Real | Shared Demo/Real with protected employment fields | Shared Demo/Real with verification and password change in Real | `warehouse-staff/pages/{Chat,Profile,Settings}.tsx` and the Real `warehouse/pages/ChatPage.tsx` adapter |
| Purchasing Manager | Shared Demo; Real uses the shared role-neutral REST API and application-wide active-user directory | Shared Demo; Real identity profile unavailable | Shared Demo; Real uses shared shell with existing revision-aware preferences form | `purchasing/chat/SharedPrivateChatPage.tsx`, `purchasing/account/{AccountPages,AccountWorkspace}.tsx`, `purchasing/pages/RealPurchasingPreferencesPage.tsx` |
| Supplier | Shared Demo and REAL order messaging through the Supplier API | REAL Supplier profile and Demo profile | Supplier portal settings | `supplier/SupplierModule.tsx`, `supplier/pages/SupplierSharedPages.tsx` |

[Warehouse Manager](warehouse-manager-real-mode.md), [Warehouse Staff](warehouse-staff-real-mode.md) and Purchasing P09 use the shared private-chat API, whose directory includes eligible active Identity users from every role and whose history requires conversation membership. Admin uses one combined profile and settings route. Purchasing REAL P10 uses its preferences controls, revision checks and validation as a shared settings extension.

## Backend integration (separate from UI)

| Role | Chat | Profile | Settings | Password | Outstanding |
|---|---|---|---|---|---|
| Admin | Demo UI; shared REST API available but not wired to Admin route | Existing account settings service (combined) | Existing account service; persisted Real notification preferences unavailable | Existing Admin service/dialog | Owner-coordinated shared chat UI adapter and notification preferences |
| Branch Manager | Branch workspace messages | Personal details and manager-only employment | Branch settings | `/api/branch/me/change-password` | HR record population and live end-to-end regression |
| Branch Staff | Branch workspace messages | Branch personal details | Branch settings | `/api/auth/change-password` | Live end-to-end regression |
| Warehouse Manager | Shared private API | Identity and warehouse profile | Account preferences and email verification | Shared auth | Per-user notification receipts require a persistence decision |
| Warehouse Staff | Shared private API | Identity and warehouse profile | Account preferences and email verification | Shared auth | Individual notification receipts and per-person shift checklists require a persistence decision |
| Purchasing Manager | Shared Demo; shared REST API for all eligible active roles | Demo account only | Real P10 preferences; Demo account | Unavailable | Other role-owned chat UI adapters, Real identity profile/password; notification delivery |
| Supplier | REAL order messages and local Demo messages | Identity-linked Supplier profile | Supplier portal settings | Shared account security | Shared private-chat UI adapter |

The shared chat REST API enforces active-user eligibility and conversation membership on the server. It uses Identity display names for directory results. Supplier profiles link to Identity, and Supplier order messages remain in the Supplier portal.

## Integration examples

These are examples of caller-supplied values, not new API contracts. Use the authenticated role's existing service or explicit Demo adapter. Do not pass fabricated values into genuine Real Mode. Mount role/account adapters with a stable account-specific key when the authenticated identity changes.

```tsx
import { ChatPage, ProfilePage, SettingsPage } from '../../shared'
import type { SharedProfileAdapter, SharedSettingsAdapter } from '../../shared'

<ChatPage
  conversations={authorizedConversations}
  contacts={authorizedContacts}
  deliveryMode="live"
  service={{ sendMessage: (id, text) => roleChatService.send(id, text) }}
/>

const profileAdapter: SharedProfileAdapter = {
  state: 'ready',
  account: { name: currentAccount.name, role: currentAccount.role },
  sections: [{ id: 'personal', title: 'Personal information', fields: [
    { key: 'name', label: 'Full name', value: currentAccount.name, required: true },
  ] }],
  avatarEditable: false,
  onSave: async values => { await roleProfileService.save({ name: values.name }) },
}
<ProfilePage adapter={profileAdapter}/>

const settingsAdapter: SharedSettingsAdapter = {
  account: [{ key: 'username', label: 'Username', value: currentAccount.username, readOnly: true }],
  theme: { value: theme, options: ['light', 'dark'], supported: true, onChange: saveTheme },
  password: { supported: false, unavailableMessage: 'No authorized password service is available.' },
}
<SettingsPage adapter={settingsAdapter}/>
```

- Chat: role-owned adapters must supply only data permitted by their API. The shared `/api/chat` adapter instead uses the approved application-wide active-user directory and participant-only conversation access; it has no role, location or business-relationship filter. `deliveryMode` defaults to `local`; set `live` only for a real delivery operation. Loading and unavailable states hide the composer and new-chat action. A failed send preserves the draft. Optional select/add callbacks are role-owned. A callback returning `false` is not a successful send.
- Profile: use `state` (`loading`, `error`, `unavailable`, `ready`), `sections`, and an authorized `onSave`. Mark unsupported fields read-only or omit them. Set `avatarEditable: false` if the adapter does not persist images. Optional `onChange`/`onAvatarChange` support an owning page's draft guard. Throw on failed persistence; do not resolve a failed save as success. `ReadOnlyDetailsGrid` and `extension` support protected employment information without exposing a new endpoint.
- Settings: use account fields, theme, notification capabilities, password adapter and optional role-specific `extension`. `onChangeAccount` receives the complete current field draft; use one atomic update. `dirtyMessage` is owned by the role, not globally tied to Admin. Throw on unsuccessful saves. An unsupported password service must not provide a simulated successful callback.
- ChangePassword: `supported`, an authorized `changePassword(current, next)` callback, optional rules/strength and `signsOut`. Branch Manager passes the manager-specific backend; other roles must not call that endpoint unless explicitly authorized. The callback owns session changes and must reject errors. The UI does not store passwords in fixtures or local storage.

For another role: verify its permission contract, adapt its existing service, keep its route/shell, add tests for field permissions, session ownership, unavailable behavior and persistence. Shared component changes then apply to those routes using the component. Keep Demo fixtures local; never automatically fall back to them in Real Mode.

## Verification commands

From `src/frontend`:

```sh
npm test
npm run test:typecheck
npm run lint
VITE_APP_MODE=real npm run build
VITE_APP_MODE=demo npm run build
```

In separate terminals, start a local Vite Real dev server and run the mocked browser tests with an installed Playwright-compatible Chromium. All `/api/**` traffic in these tests is intercepted; do not point them at shared Neon.

```sh
VITE_APP_MODE=real npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
AUREVIX_FRONTEND_URL=http://127.0.0.1:5173 AUREVIX_BROWSER_PATH=/usr/bin/chromium node tests/branch-manager-layout.browser.mjs
AUREVIX_FRONTEND_URL=http://127.0.0.1:5173 AUREVIX_BROWSER_PATH=/usr/bin/chromium node tests/branch-manager-password.browser.mjs
```

Use the actual executable path or omit `AUREVIX_BROWSER_PATH` to use a locally installed Playwright Chromium. The layout fixture uses domain/path cookie parameters with Secure, HttpOnly and SameSite Strict, and verifies the restore request carries the fixture cookie. No production auth security is weakened. Browser results must be reported separately from compilation and SSR/component tests. Backend regression tests require a disposable local test database and the project .NET SDK; never use the shared Neon connection for automated tests.
