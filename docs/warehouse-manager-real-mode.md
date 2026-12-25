# Warehouse Manager Real Mode

This guide covers the Warehouse Manager portal in AUREVIX IMS. The patch targets commit `9dfac782d00f21d533104ed61a4c7c91b2460f0d`. It adds no dependencies, tables or migrations. Keep the existing single warehouse `WH_001`.

## Apply and inspect on Windows

Save `warehouse-manager-real-mode.patch` outside the checkout. In PowerShell open the repository root. Adjust the path if you saved the file elsewhere. Review existing work before creating the branch.

```powershell
$patch = Join-Path $HOME 'Downloads\warehouse-manager-real-mode.patch'
git status --short --branch
git rev-parse HEAD
if ((git rev-parse HEAD) -ne '9dfac782d00f21d533104ed61a4c7c91b2460f0d') { throw 'Check the source revision before applying.' }
if (git status --porcelain) { throw 'Preserve your changes and use a clean checkout.' }
git apply --stat "$patch"
git apply --check --whitespace=error-all "$patch"
if ($LASTEXITCODE -ne 0) { throw 'Patch did not match this checkout.' }
git switch -c feature/warehouse-manager-real
if ($LASTEXITCODE -ne 0) { throw 'Branch creation failed.' }
git apply "$patch"
if ($LASTEXITCODE -ne 0) { throw 'Application failed.' }
git diff --check
git status --short
```

A normal application leaves new files untracked. Use `git apply --stat` above to see every path. No commit or push is necessary to run the code.

## Start the application

Use the repository's .NET 10 SDK, Node.js and npm versions. Run the commands from the project root in separate PowerShell windows. Restart Vite when changing modes. Its proxy forwards `/api` to `127.0.0.1:5201`.

### Demo Mode

```powershell
Set-Location src/frontend
npm.cmd ci
$env:VITE_BRANCH_MANAGER_UI_PREVIEW = 'false'
$env:VITE_APP_MODE = 'demo'
npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open [the login screen](http://127.0.0.1:5173). Expand **Fictional demo accounts** and use its Warehouse Manager entry and public demo password. The portal displays a simulation label. Demo fixtures, simulated chat, appearance and actions work with the API stopped. Recovery and authenticated password changes are unavailable here.

### Real Mode database and secrets

Use an existing local PostgreSQL database provisioned to the repository's migration history, through `20261215122902_AddSupplierPortal`, including Identity, sessions, verification challenges, warehouse workflows, supplier orders and shared chat. An active WarehouseManager account is required. An accepted supplier order also requires the receiver's active warehouse assignment. Use an authorized test account and isolated mailbox for manual testing.

The API uses .NET User Secrets in Development. Preserve existing values, particularly the JWT key and OTP HMAC secret. For a new local environment the following example reads sensitive values through hidden prompts. Replace the angle-bracket placeholders before running it. The database prompt expects a complete local Npgsql string such as `Host=127.0.0.1;Port=5432;Database=<local-db>;Username=<local-user>;Password=<local-secret>`. Supply independent high-entropy JWT and OTP secrets of at least 32 UTF-8 bytes each. Use an approved STARTTLS-capable SMTP relay. Adapt its port and authentication settings to your provider.

```powershell
function Read-WarehouseSecret([string] $Prompt) {
    $value = Read-Host $Prompt -AsSecureString
    return [System.Net.NetworkCredential]::new('', $value).Password
}
$api = 'src/backend/Aurevix.Api/Aurevix.Api.csproj'
@{
    'ConnectionStrings:DefaultConnection' = (Read-WarehouseSecret 'Local PostgreSQL connection')
    'Jwt:Issuer' = 'Aurevix.Api'
    'Jwt:Audience' = 'Aurevix.React'
    'Jwt:Key' = (Read-WarehouseSecret 'JWT signing key')
    'Security:OtpHmacSecret' = (Read-WarehouseSecret 'Independent OTP HMAC secret')
    'Email:Smtp:Host' = '<smtp-host>'
    'Email:Smtp:Port' = '587'
    'Email:Smtp:UseSsl' = 'true'
    'Email:Smtp:Username' = '<smtp-user>'
    'Email:Smtp:Password' = (Read-WarehouseSecret 'SMTP password')
    'Email:Smtp:FromAddress' = '<approved-sender-address>'
    'Email:Smtp:FromName' = '<sender-name>'
} | ConvertTo-Json -Compress | dotnet user-secrets set --project $api
```

Keep credentials out of Vite variables, tracked settings, patches, screenshots and logs. The mail sender is required for live verification and recovery. A delivery failure leaves the address unverified. See [account security](account-security.md) for the existing setup policy. For separately authorized shared development, [the Neon guide](neon-development.md) describes `neon-development` and `ConnectionStrings:NeonDevelopment`. The `neon` target is the production branch. Keep all automated tests on an isolated local instance.

### Real Mode API in window 1

Use a clean shell without any development account seeding or password reset flags.

```powershell
$env:ASPNETCORE_ENVIRONMENT = 'Development'
$env:AUREVIX_DATABASE_TARGET = 'local'
dotnet restore src/backend/Aurevix.Api.Tests
dotnet build src/backend/Aurevix.Api.Tests -c Release
dotnet run --project src/backend/Aurevix.Api -c Release --no-launch-profile --urls http://127.0.0.1:5201
```

### Real Mode frontend in window 2

```powershell
Set-Location src/frontend
npm.cmd ci
$env:VITE_BRANCH_MANAGER_UI_PREVIEW = 'false'
$env:VITE_APP_MODE = 'real'
npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open [the portal](http://127.0.0.1:5173) and sign in with the assigned account. Empty operational views are valid. Loading the workspace can synchronize real Branch requests. It no longer provisions sample shelves, stock, users, chat, requests or profile rows. The existing manager-only `POST /api/warehouse/bootstrap-baseline` is limited to Development with a local provider. Never invoke it on a shared database. Existing fixtures are preserved. The test harness seeds its own disposable data explicitly.

## How the portal works

`App.tsx` routes a completed, authenticated manager session through `PortalServices`. `WarehouseManagerModule.tsx` preserves the existing responsive shell, page layouts and themes. Demo uses `warehouseDemo.tsx`. Real uses `WarehouseRealProvider.tsx`, which validates the workspace username and role before showing the shell, maps API records into the same store interface and polls while the tab is visible. A loading error provides a retry and sign-out path. On a write the provider prevents overlapping submissions, awaits the API, then reloads the workspace. If the refresh fails after a confirmed save, use **Retry refresh** to reload the saved record. A 401 ends the current session. A 403 reports insufficient access.

The authenticated API uses Identity, JWT claims, role checks and the existing EF Core model. The service validates quantities, supported transitions, evidence, active contacts, record ownership and applicable versions. Stock leaves the available balance when a pending request is approved. Picking uses the recorded product, barcode and batch. Enter a barcode manually or with a keyboard scanner. Complete packing and mark each line ready, then dispatch. Only the last completed line marks the request dispatched and credits linked branch stock. Adjustments check the recorded balance again on approval. Approval roles for managers and existing staff operations remain separate.

Buyers release orders through the existing purchasing integration. The buyer's original purchase order stays in Draft state. Only accepted, issued revisions for the receiver's assigned site appear in the warehouse. The API derives line quantities and receipt progress from that revision and saved receipts, preserving private buyer notes. Replenishment requests, goods receipts, recurring supply requests and target revision requests use existing warehouse records. A submitted revision stays pending audit.

## API map

Paths in the first table are relative to `/api/warehouse`. Braces mark path parameters. Each listed command name is a separate suffix on the indicated route.

| Portal area | Methods and paths | Data or effect |
| --- | --- | --- |
| Dashboard, inventory, staff, history | GET `/workspace`, GET `/overview` | Stock, zones, shelves, operational lists, staff, recent audit entries, account fields and role notifications |
| Locations | GET `/zones`, GET `/locations`, POST `/locations` | Recorded locations and shelf creation |
| Requests | POST `/requests/{code}/approve`, `/reject`, `/picking-list` | Review, stock allocation and pick lists |
| Picking and packing | POST `/picking-tasks/{code}/` with `assign`, `start`, `confirm-qty`, `discrepancy`, `verify`, `start-packing`, `complete-packing`, `ready-dispatch`, `complete` | Task progression, packing slip and dispatch |
| Counts and supply | POST `/adjustments`, POST `/adjustments/{code}/approve` or `/reject`, POST `/supply-adjustments` | Count review, stock and future supply requests |
| Exceptions | POST `/exceptions/{code}/notes` or `/resolve` | Investigation notes and resolution |
| SOP | POST `/sop/findings/{code}/sign-off`, POST `/sop/follow-up` | Evidence review and audit follow-up |
| Inbound | POST `/replenishment-requests`, POST `/inbound-orders/receive` | Requisitions, partial receipts and stock updates where matching stock exists |
| KPI and reports | GET `/kpi/dashboard`, POST `/kpi/revision-requests`, GET `/reports` | Current scorecard, audit requests, filtered data for client-side CSV and print |
| Notifications | POST `/notifications/read-all`, DELETE `/notifications/{id}` | Read or dismiss within the role audience |
| Account | PUT `/profile`, PUT `/preferences` | Editable contact fields, photo, theme and notification preference |

## Shared account and messaging services

| Area | API and behavior |
| --- | --- |
| Login and setup | POST `/api/auth/login`, GET `/api/auth/me`. Temporary-password sessions go through the existing setup and email steps before role access. Session credentials stay out of local storage. |
| Profile | Shared ProfilePage and ReadOnlyDetailsGrid show Identity name, username, role, registered email, account status and available employment fields. Display name, warehouse phone, address and PNG/JPEG photo use the warehouse profile API. Identity owns security email. |
| Preferences | Shared SettingsPage and AppearanceOptions send one preferences update per change. Failed writes show an error. The warehouse alerts switch controls their display for this account. |
| Verify email | The shared EmailVerificationContext and EmailVerificationPanel use GET `/api/auth/email-verification/me`, POST `/api/auth/email-verification/me/send` and POST `/api/auth/email-verification/me/verify`. Confirm the registered address or register a first address when permitted. Enter the six-digit code. The shared flow controls masking, resend cooldown, failures and session replacement. The portal reloads using the new credential. |
| Change password | Shared ChangePassword submits the current and new passwords to POST `/api/auth/change-password` after strength and confirmation checks. Success revokes the old session and returns the user to login. |
| Forgot password | From the Real login select **Forgot Password**. POST `/api/auth/forgot-password/request` accepts the email with a generic response. For an eligible verified mailbox, enter the received code, new password and confirmation. POST `/api/auth/forgot-password/reset` consumes the challenge and revokes previous sessions. Sign in again. Existing expiry, retry, rate and reuse checks remain in place. |
| Private chat | GET `/api/chat/contacts`, GET and POST `/api/chat/conversations`, GET and POST `/api/chat/conversations/{id}/messages`, POST `/api/chat/conversations/{id}/read`. The warehouse reuses the shared chat screen, Purchasing's Real adapter, directory search, participant checks, pagination, unread/read tracking, polling, draft retention and send idempotency. The staff shortcut pre-fills contact search. Polling stops when the participant context unmounts. |

Existing warehouse-chat routes remain available to legitimate legacy clients. The workspace restricts legacy history to the two participants. Sending requires membership and an eligible recipient. The server resolves names and roles, and creates no greeting. Old messages stay in their original tables.

## Automated checks

From the checkout root use an isolated local PostgreSQL server with a role allowed to create temporary test databases. The repository's PostgreSQL test factory creates a separate database, runs the existing migration history there and cleans it up. The administrative connection must point to that disposable local server. Keep application connection strings and SMTP credentials out of the test environment. The security suite uses its own test sender.

```powershell
$env:ASPNETCORE_ENVIRONMENT = 'Testing'
$env:AUREVIX_DATABASE_TARGET = 'local'
$admin = Read-Host 'Disposable local PostgreSQL admin connection' -AsSecureString
$env:AUREVIX_TEST_POSTGRES_CONNECTION = [System.Net.NetworkCredential]::new('', $admin).Password
try {
    dotnet restore src/backend/Aurevix.Api.Tests
    dotnet build src/backend/Aurevix.Api.Tests -c Release
    dotnet test src/backend/Aurevix.Api.Tests -c Release --no-build
} finally {
    Remove-Item Env:AUREVIX_TEST_POSTGRES_CONNECTION -ErrorAction SilentlyContinue
}
```

Without `AUREVIX_TEST_POSTGRES_CONNECTION` the PostgreSQL-specific tests skip. Open a separate terminal for the frontend. The browser script uses Playwright with Chromium or a locally installed Chrome executable. It serves the compiled app from `dist`, intercepts all network requests and never uses a live account. Run each browser check immediately after its corresponding build.

```powershell
Set-Location src/frontend
npm.cmd ci
npm.cmd test
npm.cmd run test:typecheck
npm.cmd run lint
$env:VITE_BRANCH_MANAGER_UI_PREVIEW = 'false'
$chrome = Join-Path $env:ProgramFiles 'Google\Chrome\Application\chrome.exe'
if (Test-Path -LiteralPath $chrome) { $env:AUREVIX_BROWSER_PATH = $chrome }
foreach ($mode in @('real','demo')) {
    $env:VITE_APP_MODE = $mode
    npm.cmd run build
    if ($LASTEXITCODE -ne 0) { throw 'Build failed.' }
    node tests/warehouse-manager.browser.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Browser check failed.' }
}
```

## Manual verification

1. Open each Demo page, change theme, send a simulated message and confirm the Network panel shows no API calls. Restart in Real Mode with the API stopped and check the login error. Start the API, sign in and verify a blank warehouse contains no sample people or stock.
2. With approved local test data, approve one pending multi-line request. Check the inventory deduction once. Assign a worker, start picking, check a mismatching barcode, confirm valid quantities, pack, print a slip, stage and complete each line. Confirm the branch receives stock once on final dispatch. Test a separate rejection, expired batch and a stale count from another tab.
3. Review a count, create a storage location within a real zone, record an exception note and resolve it. Check evidence before SOP sign-off. Review the audit list, switch report periods and categories, then inspect CSV and print output. Request a KPI revision and check Pending Audit after re-login.
4. Issue a purchase order from an authorized local purchasing account and accept it as the supplier. Confirm the assigned manager can receive part, cannot over-receive, and can complete the remainder. Inspect the receipt and stock after reload. Check a separate replenishment reference and supply request.
5. Edit the profile, photo, theme and alert preference. Reload and sign in as a different user to check isolation. Test email verification and first registration with an approved local test mailbox. Exercise invalid, expired and reused codes, resend cooldown, interrupted delivery, password mismatch, incorrect current password, successful change and recovery. Confirm the replaced session is rejected.
6. Use separate browser profiles for two eligible accounts. Start a conversation, send both ways, load earlier messages, disconnect during a send and retry the preserved draft. Check unread clearing, a third account's denied access and no polling after logout. Repeat the existing Purchasing chat flow.

## Limits and decisions for the team

- History exposes the latest 50 audit records. Its CSV follows the selected activity filters. Report movement uses receipts by receipt date and stock issues by request date, in UTC. Only dispatched requests count as fulfilled. Quantities, valuation and exceptions reflect current records. Long-term snapshots, scheduled exports and dispatch-time service levels require additional sources.
- The current KPI calculator uses the available warehouse records, including reviewed adjustments for count accuracy. Missing denominators show no data. Financial turnover, 90-day inactivity, labor hours, supplier timeliness and unsupported trend periods require source ledgers. Persistent target administration and approval of proposed revisions remain with the responsible team.
- Warehouse notifications have shared read/dismiss state per stored notification and audience. The account preference is individual. Independent read receipts require a reviewed schema change. Historical sample records cannot be reliably distinguished from real operational records without provenance. No cleanup or legacy-chat migration is included.
- The single-site stock list uses `WH_001`. Supplier receipts respect the active assignment. Where the supplier workflow permits a receipt without a matching stock row, it records the receipt without inventing stock master data or a location. Confirm the mapping before operational deployment. Replenishment summaries are free text. Structured line matching, receiving tolerance, purchasing automation and any new approval steps need agreed contracts.
- A keyboard scanner or typed value is supported. Camera scanning, digital proof of delivery and generated consignment QR codes need separate integrations. Real SMTP delivery, shared Neon and production configuration require verification by the team in authorized environments.
