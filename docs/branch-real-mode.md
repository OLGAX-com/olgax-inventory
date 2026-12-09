# Branch Manager and Branch Staff on Kali Linux

## Open the feature checkout on New Volume

Mount New Volume at the path below before importing. The feature branch was developed locally from `cbd7553`. The following imports the local commit. Run it once from Zsh. If Git reports local changes or an existing feature branch, inspect those changes before switching.

```zsh
cd '/run/media/sandeepa/New Volume/olgax-inventory'
git status --short --branch
git fetch '/home/sandeepa/Documents/ChatGPT/OLGAX IMS/olgax-inventory' refs/heads/feature/branch-manager-staff-real-mode
git switch -c feature/branch-manager-staff-real-mode FETCH_HEAD
git log -1 --oneline
```

## Review the development migration

The forward migration creates `BranchMembers`, `BranchStocks`, and `BranchEntries`, their indexes, quantity constraints, and foreign keys. It reuses Identity users, locations and product SKUs. The tables start empty. EF records the new migration as number 11. Opening the app does not apply it.

Run these commands in a fresh Zsh terminal on Kali. They use the installed .NET 10 SDK and EF 10 tool. Leave existing User Secrets in place.

```zsh
cd '/run/media/sandeepa/New Volume/olgax-inventory'
export DOTNET_ROOT=/opt/dotnet PATH="/opt/dotnet:$PATH"
export NUGET_PACKAGES=/var/tmp/aurevix-dotnet-sandeepa/packages
export ASPNETCORE_ENVIRONMENT=Development AUREVIX_DATABASE_TARGET=neon-development
api=src/backend/Aurevix.Api/Aurevix.Api.csproj
ef=/var/tmp/aurevix-dotnet-sandeepa/home/.dotnet/tools/dotnet-ef
dotnet --version
"$ef" --version
dotnet build "$api"
"$ef" migrations script PurchasingUserPreferences AddBranchWorkspace --no-build --project "$api" --startup-project "$api" --output /tmp/aurevix-branch-review.sql
less /tmp/aurevix-branch-review.sql
```

Open the Neon console, select project `cool-dust-38068128`, branch `aurevix-development`, database `neondb`. Copy its **direct endpoint hostname** only. This check compares both configured development hosts to that hostname before connecting, performs read-only queries over both connections, and checks the migration count and latest ID. It prints no credentials. Run it before first application of this migration.

```zsh
read 'AUREVIX_DEV_HOST?Direct development hostname from Neon Console: '
export AUREVIX_DEV_HOST
python3 - <<'PY'
import json, os, pathlib, subprocess, urllib.parse
cfg = json.loads((pathlib.Path.home()/'.microsoft/usersecrets/9ffc4ee1-6a15-49bd-885d-b35311d3a014/secrets.json').read_text(encoding='utf-8-sig'))
host = os.environ['AUREVIX_DEV_HOST'].strip().lower()
assert host.endswith('.neon.tech') and '-pooler.' not in host
for key, expected in [('NeonDevelopment', host.replace('.', '-pooler.', 1)), ('NeonDevelopmentUnpooled', host)]:
    u = urllib.parse.urlsplit(cfg['ConnectionStrings:'+key])
    assert u.hostname == expected and u.path == '/neondb', 'Development endpoint mismatch'
    env = dict(os.environ, PGHOST=u.hostname, PGPORT=str(u.port or 5432), PGDATABASE='neondb', PGUSER=urllib.parse.unquote(u.username), PGPASSWORD=urllib.parse.unquote(u.password), PGSSLMODE='require', PGOPTIONS='-c default_transaction_read_only=on', PGCONNECT_TIMEOUT='10')
    sql = 'select count(*),max("MigrationId") from "__EFMigrationsHistory"'
    result = subprocess.run(['psql','-XAt','-v','ON_ERROR_STOP=1','-c',sql], env=env, capture_output=True, text=True)
    assert result.returncode == 0, key+' connection failed'
    assert result.stdout.strip() == '10|20261204150612_PurchasingUserPreferences', 'Migration history differs. Review before applying.'
    print(key, 'verified', u.hostname, 'neondb', result.stdout.strip())
PY
```

After the checks succeed and the team approves the SQL for the shared development branch, run the following in the same terminal. The existing EF design-time factory selects the **unpooled** development connection.

```zsh
AUREVIX_DATABASE_TARGET=neon-development "$ef" database update 20261208192735_AddBranchWorkspace --no-build --project "$api" --startup-project "$api"
AUREVIX_DATABASE_TARGET=neon-development "$ef" migrations list --no-build --project "$api" --startup-project "$api"
```

Expect 11 applied migrations ending in `20261208192735_AddBranchWorkspace`. Inspect the new tables in the Neon development SQL editor with this read-only query.

```sql
SELECT table_name FROM information_schema.tables
WHERE table_schema = 'public' AND table_name IN ('BranchMembers', 'BranchStocks', 'BranchEntries')
ORDER BY table_name;
```

## Provision the two accounts

The command uses Identity and a transaction covering both accounts and their assignments. Existing accounts with the expected role, active status, and branch are retained. Conflicting assignments cause the command to stop. No password resets run. Store the two distinct passwords in your password manager. Use at least 12 characters, including uppercase, lowercase, a digit, and a symbol. The existing login API authenticates these users without an email verification override.

```zsh
dotnet run --no-build --no-launch-profile --project "$api" -- --branch-locations
read 'AUREVIX_BRANCH_CODE?Existing development branch code from the list: '
export AUREVIX_BRANCH_CODE
(
  read -rs 'AUREVIX_MANAGER_PASSWORD?Password for branchmanager_test: '; echo
  read -rs 'AUREVIX_STAFF_PASSWORD?Password for branchstaff_test: '; echo
  export AUREVIX_MANAGER_PASSWORD AUREVIX_STAFF_PASSWORD
  AUREVIX_DATABASE_TARGET=neon-development dotnet run --no-build --no-launch-profile --project "$api" -- --provision-branch-tests
)
```

An empty location list means development needs an active Branch location created through the existing authorized Admin flow. Warehouse requests similarly require an active Warehouse location. A manager can select an existing active catalog SKU and record an opening count and threshold under Inventory. Staff can then count or scan it. Empty branches show empty states.

## Terminal 1 — backend

```zsh
cd '/run/media/sandeepa/New Volume/olgax-inventory'
export DOTNET_ROOT=/opt/dotnet PATH="/opt/dotnet:$PATH"
export NUGET_PACKAGES=/var/tmp/aurevix-dotnet-sandeepa/packages
ASPNETCORE_ENVIRONMENT=Development AUREVIX_DATABASE_TARGET=neon-development dotnet run --no-launch-profile --project src/backend/Aurevix.Api -- --urls http://localhost:5201
```

## Terminal 2 — frontend

```zsh
cd '/run/media/sandeepa/New Volume/olgax-inventory/src/frontend'
[[ -x node_modules/.bin/vite ]] || npm ci
VITE_APP_MODE=real npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open [the development app](http://127.0.0.1:5173). Sign in with `branchmanager_test` and its manager password. Use Logout before signing in with `branchstaff_test` and its staff password. Keep the same browser hostname for login and refresh. The Vite proxy forwards API requests to port 5201. Session restoration requires a browser that accepts secure loopback cookies.

Press Ctrl+C in each terminal to stop. To restart later, repeat the Terminal 1 and Terminal 2 blocks. Provisioning and migrations are one-time steps.

## Local verification

Run these with the API and Vite running to exercise both dashboards, page navigation, refresh, and logout. This smoke test does not create sample inventory or messages. It uses the installed Brave executable with Playwright.

```zsh
cd '/run/media/sandeepa/New Volume/olgax-inventory/src/frontend'
(
  read -rs 'AUREVIX_MANAGER_PASSWORD?Manager test password: '; echo
  read -rs 'AUREVIX_STAFF_PASSWORD?Staff test password: '; echo
  export AUREVIX_MANAGER_PASSWORD AUREVIX_STAFF_PASSWORD
  AUREVIX_BROWSER_PATH=/opt/brave.com/brave/brave node tests/branch-live.browser.mjs
)
```

For a persistence check, select a dedicated development SKU, record its opening count as the manager, and send a request from the staff account. Approve the staff request, assign a task, and send a message. Sign back in as staff, verify the decision, complete the task and check the message. Restart Terminal 1 and refresh. Compare the count, request decision, task status and message with the values you recorded. Approval of a warehouse request and physical goods receipt require a Warehouse integration.

Run the isolated regression suites separately. Keep `AUREVIX_TEST_POSTGRES_CONNECTION` unset for the default SQLite tests.

```zsh
cd '/run/media/sandeepa/New Volume/olgax-inventory'
export DOTNET_ROOT=/opt/dotnet PATH="/opt/dotnet:$PATH"
export NUGET_PACKAGES=/var/tmp/aurevix-dotnet-sandeepa/packages
env -u AUREVIX_TEST_POSTGRES_CONNECTION dotnet test src/backend/Aurevix.Api.Tests
cd src/frontend
npm test
npm run test:typecheck
VITE_APP_MODE=real npm run build
VITE_APP_MODE=demo npm run build
```

## Verification and boundaries

The .NET 10 backend and test projects built successfully. The full xUnit suite, including the PostgreSQL migration and authenticated branch workflow tests, passed on a disposable PostgreSQL 18 server. An additional HTTP check started the API, provisioned the dedicated accounts in an isolated database, signed in as both roles, saved a message and preference, restarted the API, and read both records back. The shared Neon migration, real credentials, and browser acceptance checks remain local steps. The browser test requires a working local browser process.

The manager and staff portals reuse the home dashboards, navigation, themes, and profile and chat views. Some secondary workflow forms use shared panels and tables. Real stock reports use SKU counts and recorded stock movements. The supplied schema has no historical valuation, duty-roster, salary, or per-batch expiry master data. Staff can report observed batch and expiry information. A manager's outbound warehouse request is persisted for the selected warehouse. Warehouse fulfillment and receiving require an owning-module integration. Branch chat searches active members of the assigned branch.

## Branch API

All endpoints require the existing authenticated session and an active branch assignment. The server resolves the branch from Identity. Staff can see their own workflow entries and assigned tasks. Messages are visible to sender and recipient. A manager can review staff requests and exceptions in their branch.

| Method | Path | Operation |
|---|---|---|
| GET | /api/branch/workspace | Branch, directory, catalog, stock and authorized workflow history |
| PUT | /api/branch/stock | Record a versioned physical count and its stock movement atomically |
| POST | /api/branch/entries | Send a shortage request, report an exception, record a scan, assign a task or message a member |
| PATCH | /api/branch/entries/{id} | Review a request or exception, approve a stock removal, or complete an assigned task |
| POST | /api/branch/warehouse-requests | Create a manager's multiline request addressed to an active warehouse |
| GET, PUT | /api/branch/personal-details | Read or update the caller's profile and photo |
| PUT | /api/branch/settings | Save the caller's theme |
| POST | /api/branch/report-exports | Record a report export request in branch history |
| PUT | /api/branch/notifications/read | Mark activity notifications read for the caller |
| POST | /api/auth/branch-session | Restore a validated branch session using the scoped HttpOnly cookie |

Password changes, sign-in, identity verification and logout use the existing authentication API. A profile contact email is separate from the Identity recovery address.

## Changed files

| Change | Repository path |
|---|---|
| Created | `docs/branch-real-mode.md` |
| Modified | `src/backend/Aurevix.Api.Tests/AuthenticationTests.cs` |
| Created | `src/backend/Aurevix.Api.Tests/BranchWorkspaceTests.cs` |
| Modified | `src/backend/Aurevix.Api/Controllers/AuthController.cs` |
| Modified | `src/backend/Aurevix.Api/Data/ApplicationDbContext.cs` |
| Created | `src/backend/Aurevix.Api/Data/Migrations/20261208192735_AddBranchWorkspace.Designer.cs` |
| Created | `src/backend/Aurevix.Api/Data/Migrations/20261208192735_AddBranchWorkspace.cs` |
| Modified | `src/backend/Aurevix.Api/Data/Migrations/ApplicationDbContextModelSnapshot.cs` |
| Created | `src/backend/Aurevix.Api/Modules/Branch/BranchController.cs` |
| Created | `src/backend/Aurevix.Api/Modules/Branch/BranchDevAccounts.cs` |
| Created | `src/backend/Aurevix.Api/Modules/Branch/BranchModel.cs` |
| Created | `src/backend/Aurevix.Api/Modules/Branch/BranchProfileController.cs` |
| Modified | `src/backend/Aurevix.Api/Program.cs` |
| Modified | `src/frontend/src/App.tsx` |
| Modified | `src/frontend/src/modules/branch/BranchManagerModule.tsx` |
| Modified | `src/frontend/src/modules/branch/components/BranchHeader.tsx` |
| Modified | `src/frontend/src/modules/branch/components/InventoryTrendChart.tsx` |
| Modified | `src/frontend/src/modules/branch/pages/ChatPage.tsx` |
| Modified | `src/frontend/src/modules/branch/pages/HomePage.tsx` |
| Modified | `src/frontend/src/modules/branch/pages/InventoryPage.tsx` |
| Modified | `src/frontend/src/modules/branch/pages/ProfilePage.tsx` |
| Modified | `src/frontend/src/modules/branch/pages/ReportsPage.tsx` |
| Modified | `src/frontend/src/modules/branch/pages/RequestsPage.tsx` |
| Created | `src/frontend/src/modules/branch/real/BranchChat.tsx` |
| Created | `src/frontend/src/modules/branch/real/BranchWorkflow.tsx` |
| Created | `src/frontend/src/modules/branch/real/BranchWorkspace.tsx` |
| Created | `src/frontend/src/modules/branch/real/CameraScan.tsx` |
| Created | `src/frontend/src/modules/branch/real/PasswordSettings.tsx` |
| Created | `src/frontend/src/modules/branch/real/PersonalProfile.tsx` |
| Created | `src/frontend/src/modules/branch/real/WarehouseRequest.tsx` |
| Created | `src/frontend/src/modules/branch/real/branchApi.ts` |
| Created | `src/frontend/src/modules/branch/real/real.css` |
| Modified | `src/frontend/src/modules/branchStaff/BranchStaffModule.tsx` |
| Modified | `src/frontend/src/modules/branchStaff/components/StaffChrome.tsx` |
| Modified | `src/frontend/src/modules/branchStaff/pages/Chat.tsx` |
| Modified | `src/frontend/src/modules/branchStaff/pages/Exceptions.tsx` |
| Modified | `src/frontend/src/modules/branchStaff/pages/Home.tsx` |
| Modified | `src/frontend/src/modules/branchStaff/pages/Profile.tsx` |
| Modified | `src/frontend/src/modules/branchStaff/pages/Requests.tsx` |
| Created | `src/frontend/tests/branch-live.browser.mjs` |
| Created | `src/frontend/tests/branch-real.test.ts` |
