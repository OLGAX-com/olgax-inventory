# Warehouse Staff in Real Mode

Use the existing AUREVIX web application and API. This change is based on `ab6106d8c610393cf10a018dc13ed9581c20ba5e`, which already contains Warehouse Manager Real Mode. No additional packages, migrations, automatic account creation or warehouse data seeds are required.

## Apply in a clean worktree

In Windows PowerShell, start at the existing repository root. Change the patch path if you saved the file elsewhere. These steps leave other branches and pending edits in place.

```powershell
$patch = Join-Path $HOME 'Downloads\warehouse-staff-real-mode.patch'
$base = 'ab6106d8c610393cf10a018dc13ed9581c20ba5e'
git status --short --branch
git worktree add -b feature/warehouse-staff-real ..\olgax-staff $base
if ($LASTEXITCODE -ne 0) { throw 'Choose an unused worktree path and branch.' }
Set-Location ..\olgax-staff
git apply --check --whitespace=error-all "$patch"
if ($LASTEXITCODE -ne 0) { throw 'Check the patch path and base revision.' }
git apply "$patch"
if ($LASTEXITCODE -ne 0) { throw 'Patch application failed.' }
git diff --check
git status --short
```

The remaining commands start from the new repository root unless stated otherwise. Use .NET 10, Node.js and npm. Install frontend dependencies once with `npm.cmd ci --prefix src/frontend` and restore the API with `dotnet restore src/backend/Aurevix.Api`.

## Shared development

Use the existing `olgax-inventory` project, branch `aurevix-development`, database selector `neon-development`. Keep the current schema and configuration. See [Neon development](neon-development.md) and [Account setup and recovery](account-security.md).

Keep the following values in the API project's .NET User Secrets or the team's approved environment.

| Purpose | Configuration |
| --- | --- |
| Database | `ConnectionStrings:NeonDevelopment` for the pooled API connection. Reserve `ConnectionStrings:NeonDevelopmentUnpooled` for separately reviewed database administration. |
| Login | `Jwt:Issuer`, `Jwt:Audience` and the existing `Jwt:Key` of at least 32 UTF-8 bytes |
| One-time codes | An independent `Security:OtpHmacSecret` of at least 32 UTF-8 bytes. Preserve it across runs. |
| Delivery | `Email:Smtp:Host`, `Port`, `UseSsl`, `Username`, `Password`, `FromAddress` and `FromName` if configured, under the same SMTP section. Use an authorized sender and STARTTLS relay. |

Keep all secrets out of Vite settings, tracked files, patches and command history. Never point tests, reset tools or sample data scripts at a shared database. Have the team confirm that the existing Identity, security, shared chat, warehouse and supplier migrations are present. Missing tables need team review.

### Terminal 1 — API

```powershell
cd src\backend\Aurevix.Api
$env:ASPNETCORE_ENVIRONMENT = "Development"
$env:DOTNET_ENVIRONMENT = "Development"
$env:AUREVIX_DATABASE_TARGET = "neon-development"
$env:ASPNETCORE_URLS = "http://localhost:5201"
dotnet run --no-launch-profile
```

### Terminal 2 — Real frontend

```powershell
cd src\frontend
$env:VITE_APP_MODE = "real"
npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Visit [AUREVIX](http://127.0.0.1:5173). Vite proxies `/api` to the local API on port 5201. Use this same running API to provision and sign in. Keep the independent Branch Manager preview setting off.

### Demo frontend

Stop the existing Vite process. From the repository root in a fresh terminal run the following. The API can stay stopped.

```powershell
cd src\frontend
$env:VITE_APP_MODE = "demo"
npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Use the Warehouse Staff entry under **Fictional demo accounts**. Demo operations are labeled as simulated. The isolated Demo provider keeps the existing per-username browser fixtures. Account recovery and credential changes are unavailable in Demo.

## Provision a staff account

Use **one** route with team authorization. The Admin route includes first-login setup.

1. Start both Real terminals. Open a separate PowerShell window and run `Start-Process 'http://127.0.0.1:5173/#/admin/users'`. Sign in as an authorized Admin and open **Users & Roles → Create user**.
2. Enter the person's full name, unique username and accessible work email. Choose **Warehouse Staff** (`WarehouseStaff`) and **Active**. Pick the active internal warehouse that receives the orders. Admin also supports a Storage location for general warehouse work.
3. Generate or enter and confirm a strong temporary password. Choose **Create user**. Share it privately through the approved channel. Account creation itself sends no OTP.
4. In another browser profile, sign in as that worker. Replace the temporary password and verify the work email with the six-digit code. The restricted setup sessions cannot open a role dashboard. Complete setup before the manager assigns a line.
5. Confirm the username and facility on Profile. To receive a supplier purchase order, the receiver needs the active **Warehouse** location matching the issued revision's destination. Storage or an unassigned account does not confer that site-specific access.

### Optional one-time development account

Only with explicit team authorization for this target, use the repository's DevUserSeeder for a new development-only account instead of the Admin steps. Stop the API first. Choose a unique username and a new password compliant with the shared policy. The seeder does not configure an email, employment details, location or a temporary-password challenge. Use Admin for location assignment and Settings for first email registration.

```powershell
cd src\backend\Aurevix.Api
$env:ASPNETCORE_ENVIRONMENT = "Development"
$env:DOTNET_ENVIRONMENT = "Development"
$env:AUREVIX_DATABASE_TARGET = "neon-development"
$env:ASPNETCORE_URLS = "http://localhost:5201"
try {
    $env:AUREVIX_NEW_USERNAME = Read-Host 'Approved new development username'
    $pw = Read-Host 'New development password' -AsSecureString
    $env:AUREVIX_NEW_PASSWORD = [System.Net.NetworkCredential]::new('', $pw).Password
    $env:AUREVIX_NEW_ROLE = 'WarehouseStaff'
    $env:AUREVIX_SEED_USER = '1'
    dotnet run --no-launch-profile
    if ($LASTEXITCODE -ne 0) { throw 'Check the provisioning result before retrying.' }
}
finally {
    Remove-Item Env:AUREVIX_SEED_USER, Env:AUREVIX_NEW_USERNAME, Env:AUREVIX_NEW_PASSWORD, Env:AUREVIX_NEW_ROLE -ErrorAction SilentlyContinue
    if ($pw) { $pw.Dispose() }
}
```

The one-time process exits. Restart the normal API in the same directory with `dotnet run --no-launch-profile`. Keep bootstrap flags out of startup profiles. Confirm the account in the Admin directory before attempting a second creation.

## How the two portals work together

The nine staff pages keep the existing shell, panels, dialog components and themes. `WarehouseStaffModule` selects the provider after the role and setup checks. The Real provider verifies the returned role and username, loads the authenticated workspace, refreshes after each accepted write and polls every 15 seconds while visible. The manager has its own refresh cycle. Manual refresh is available in the picking panel and Locations.

1. The manager reviews a synchronized branch request in Requests. Approval checks stock and reserves it by reducing the balance once. It creates picking lines when required. **Create Picking List** also handles an approved request without a list.
2. In **Request Fulfillment Management → Picking & Packing**, click the staff chip on each line, select a Warehouse Staff account and choose **Confirm Assignment**. New assignments store the immutable login in the existing field as `@username`. The server checks active status, completed setup and the Identity role. If a site is assigned it must be an active Warehouse or Storage location. Existing role-only accounts can work in the central workflow.
3. Staff see their assigned lines on **Home** and **Scan Product**. Start picking, scan or type the item barcode and confirm the **total units picked so far**. For example, after 3 units and another 2, enter 5. The server rejects an absent or different staff barcode, a repeated or excessive count, an expired batch or an invalid stage. A discrepancy records the note for the manager. Resume the task after resolving it.
4. The manager can review discrepancies and use **Verify Items** on a fully picked line. The existing verify action records an audit event and leaves the state at `Picked`. The approved workflow permits packing at that stage. It does not have a separate verification gate.
5. Staff start and complete packing. The manager marks packed lines ready for dispatch and completes them. The request becomes dispatched only after all lines complete. Staff cannot approve requests, assign workers, verify lines, authorize dispatch, review adjustments, resolve exceptions or sign off SOP findings.

The existing workflow service filters assigned picking, packing, relocation and SOP records on reads and checks ownership again on mutations. Legacy roster names work only with a unique name mapped to the signed-in username. Matching a display name grants no access. Unassigned lines need a manager assignment. Existing legacy relocation and SOP assignments without a reliable mapping need team reconciliation. Changing a profile name cannot repair that mapping.

## API reference

The following routes are relative to `/api/warehouse`. The browser sends the current bearer credential through the existing service. The role comes from authenticated claims.

| Area | HTTP actions and behavior |
| --- | --- |
| Home, inventory, history | GET `/workspace` includes overview, zones, shelves, products, shared shift tasks, authorized work, alerts and account details. GET `/overview` also limits staff history to their latest 50 audit records. |
| Shift tasks and moves | POST `/staff-tasks/{code}/toggle`, `/relocations/{code}/confirm`. Duties linked to individually assigned work inherit its visibility. A physical move uses the current SKU, batch, quantity and recorded destination shelf. |
| Pick and pack | POST `/picking-tasks/{code}/start`, `confirm-qty` with `pickedQty` and `barcode`, `discrepancy`, `start-packing` or `complete-packing` under the same task path. |
| Management | POST `/requests/{code}/approve`, `reject` or `picking-list`. POST `/picking-tasks/{code}/assign`, `verify`, `ready-dispatch` or `complete`. These require Warehouse Manager. The manager workspace adds eligible Identity accounts without replacing its roster. |
| Scan Product | Exact SKU or barcode lookup uses authenticated inventory. PATCH `/inventory/{sku}/stock` sends the resulting stock balance, captured version and optional shelf. A stale selection needs another scan. Use the receipt action for inbound deliveries. |
| Inbound | POST `/inbound-orders/receive` with a valid linked reference, supplier and received lines. Accepted purchase orders enforce site, issued lines and remaining quantities. Existing replenishment records use text summaries, so check outstanding units against the receiving paperwork. |
| Adjustments | POST `/adjustments` submits recorded and counted quantities for review. An adjustment changes the balance only on manager approval. Staff see their own requests. |
| Exceptions | POST `/exceptions` reports a condition. The returned case ID, status and manager action appear in the employee's history. POST `/instructions/{code}/acknowledge` records acknowledgement. |
| SOP | POST `/sop/findings/{code}/acknowledge`, `/sop/findings/{code}/evidence` and `/sop/checklist/{code}/toggle`. Staff supply text evidence. The manager sign-off remains restricted. |
| KPI | GET `/kpi/dashboard?warehouseId=WH_001` returns current metrics. Missing sources and empty trend data are identified. CSV and print exports use the loaded figures. |
| Notifications | POST `/notifications/read-all` and DELETE `/notifications/{id}` apply to the authorized inbox. The personal alert switch controls display. |
| Profile and Settings | PUT `/profile` saves authorized personal details, contact fields and a PNG/JPEG photo up to 5 MB. PUT `/preferences` saves appearance and notification choices. Identity supplies the registered email, display name, role and status. Missing employment fields remain empty. |

A busy guard prevents overlapping warehouse writes. On a rejected write, inspect the server message and correct the form. When a write succeeds but refreshing fails, use **Retry refresh** before another change. Never repeat a receipt just to reload the page. For an interrupted connection with unknown outcome, check the record history before resubmitting. Unauthorized sessions return to login. A permission denial displays an error.

## Shared identity and communications

The staff route uses the same Settings access wrapper as Warehouse Manager. `ProfilePage`, `ReadOnlyDetailsGrid`, `SettingsPage`, `AppearanceOptions`, `ChangePassword`, `EmailVerificationContext` and `EmailVerificationPanel` remain shared across portals. Employment, warehouse, zones, employee ID, role, status, username and registered email are protected. Ordinary profile updates cannot replace the Identity email.

- **Login** uses POST `/api/auth/login` and GET `/api/auth/me`. A full session can be restored with POST `/api/auth/warehouse-session` using the existing HttpOnly cookie and tab username check. JWTs, passwords and OTPs stay out of local storage.
- **Email & Security** reads GET `/api/auth/email-verification/me`, then POSTs to `/api/auth/email-verification/me/send` and `/api/auth/email-verification/me/verify`. Eligible accounts without email may register one. An existing address is masked during verification. Verification rechecks uniqueness and replaces the session. Admin handles registered-address corrections.
- **Change Password** uses POST `/api/auth/change-password`. Supply the current password, new password and matching confirmation. Follow the displayed policy. On success sign in with the new password.
- **Forgot Password** on Real login uses POST `/api/auth/forgot-password/request`. Enter the verified email. The generic response protects account privacy. For an eligible account, enter the six-digit code and both new password fields. POST `/api/auth/forgot-password/reset` invalidates previous sessions. Sign in again. Both OTP flows retain expiry, cooldown, retry and single-use controls. Check SMTP delivery separately with an approved mailbox.
- **Chat** uses the existing warehouse adapter and shared private chat view and service. It searches active Identity contacts through GET `/api/chat/contacts`. GET and POST `/api/chat/conversations` and `/api/chat/conversations/{id}/messages` list or create threads and page or send messages. POST `/api/chat/conversations/{id}/read` tracks reads. The shared client handles polling, duplicate sends and unsent drafts. Session changes and logout unmount the old client. Conversation membership is enforced on the server. The Real interface uses no legacy warehouse chat actions.

## Verification

Run the backend suite in a separate test-only terminal. Use a disposable **local** PostgreSQL administrator connection with permission to create isolated test databases. Keep all Neon credentials out of this terminal. The test factory owns its temporary databases. Without the dedicated test connection the PostgreSQL tests skip.

```powershell
$env:AUREVIX_DATABASE_TARGET = 'local'
$env:ASPNETCORE_ENVIRONMENT = 'Testing'
$env:DOTNET_ENVIRONMENT = 'Testing'
$connection = Read-Host 'Disposable local PostgreSQL test connection' -AsSecureString
try {
    $env:AUREVIX_TEST_POSTGRES_CONNECTION = [System.Net.NetworkCredential]::new('', $connection).Password
    dotnet restore src/backend/Aurevix.Api.Tests
    dotnet build src/backend/Aurevix.Api.Tests -c Release
    dotnet test src/backend/Aurevix.Api.Tests -c Release
}
finally {
    Remove-Item Env:AUREVIX_TEST_POSTGRES_CONNECTION -ErrorAction SilentlyContinue
    $connection.Dispose()
}
```

Use a separate terminal for frontend tests. The browser checks serve the built files with Playwright and intercept application APIs. Set the browser path to an installed Chrome executable or use Playwright's installed Chromium.

```powershell
cd src\frontend
npm.cmd ci
npm.cmd test
npm.cmd run test:typecheck
npm.cmd run lint
$env:VITE_BRANCH_MANAGER_UI_PREVIEW = 'false'
$env:AUREVIX_BROWSER_PATH = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
foreach ($mode in 'real', 'demo') {
    $env:VITE_APP_MODE = $mode
    npm.cmd run build
    if ($LASTEXITCODE -ne 0) { throw 'Build failed' }
    node tests/warehouse-staff.browser.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Staff browser test failed' }
    node tests/warehouse-manager.browser.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Manager browser test failed' }
}
```

Check the workflow above with two staff accounts and one manager on isolated data. Confirm the second employee cannot see or change the first employee's work, even after copying the display name. Check the balance after approval, a stale stock update, a partial receipt, adjustment review and a reload. Test two-way chat from separate browser profiles. Use the test mail sender for automated code delivery. An approved live mailbox is required for a separate SMTP smoke test.

## Limits and team decisions

- The existing operational store uses the central `WH_001` record set. Issued supplier orders use their own destination checks. Multi-site operational partitioning and management of roster, shift, employment and zone data require team decisions.
- General shift duties, instructions and checklists are shared records. Notification read and dismissal flags belong to the targeted record, including role-wide and All records. Individual completion or read receipts would need a reviewed persistence design.
- The current inventory model has one recorded location per SKU. A move updates that location without splitting the balance across bins. Confirm any split-pallet or partial-replenishment rules with the team.
- Scanner input accepts a keyboard reader or typed value. Camera capture, photo evidence uploads, printed quarantine manifests, historical KPI series and persistent KPI alert acknowledgements require additional contracts. Demo simulations stay in Demo.
- Synchronization uses polling and refresh. Cross-device changes may take a refresh cycle. Real SMTP delivery and shared development data are outside the isolated automated checks.
