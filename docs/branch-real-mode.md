# Branch Manager and Branch Staff Real Mode

## Existing development setup

The Neon development database already has all 11 migrations, including `AddBranchWorkspace`, and the active branches `BR-TEST-01` (Moratuwa Test Branch) and `BR-TEST-02` (Colombo Test Branch). The existing Branch Manager and Branch Staff accounts are assigned to `BR-TEST-01`.

Branch fixture commands never create, rename, reset, or reassign users or existing branches. The manager and staff are found by active `BranchMembers` rows and Identity role membership, not username. `BR-TEST-01` gets shared manager/staff requests, tasks, notifications, and private messages. `BR-TEST-02` is used for branch-isolation and inventory testing; no member history is fabricated there if it has no assigned manager/staff.

No migrations are added or applied by this workflow. No shared database writes have been run as part of this implementation.

## Build

From a fresh Kali Zsh terminal:

```zsh
cd '/run/media/sandeepa/New Volume/olgax-inventory'
export DOTNET_ROOT=/opt/dotnet PATH="/opt/dotnet:$PATH"
export NUGET_PACKAGES=/var/tmp/aurevix-dotnet-sandeepa/packages
dotnet --version
dotnet build src/backend/Aurevix.Api/Aurevix.Api.csproj
dotnet build src/backend/Aurevix.Api.Tests/Aurevix.Api.Tests.csproj
```

## Fixture Safety Gate

Read the exact **direct endpoint hostname** of the `aurevix-development` Neon branch from Neon Console. Do not use the pooler hostname. Set it in the command environment as `AUREVIX_EXPECTED_NEON_DEV_HOST`. The fixture CLI compares that exact hostname with the configured `NeonDevelopment` connection, requires the direct endpoint and database `neondb`, and requires both `Development` and `AUREVIX_DATABASE_TARGET=neon-development`. It rejects local/production targets and accepts only `BR-TEST-01` or `BR-TEST-02`.

```zsh
export ASPNETCORE_ENVIRONMENT=Development
export AUREVIX_DATABASE_TARGET=neon-development
read 'AUREVIX_EXPECTED_NEON_DEV_HOST?Direct development hostname from Neon Console: '
export AUREVIX_EXPECTED_NEON_DEV_HOST
api=src/backend/Aurevix.Api/Aurevix.Api.csproj
```

Do not set the expected host to a guessed value. Do not run these commands against a shared production endpoint. The CLI does not print connection strings or passwords.

## Seed Existing Branches

Seed manager/staff workflows on their shared branch:

```zsh
dotnet run --no-build --no-launch-profile --project "$api" -- --seed-branch-sample-data --branch-code BR-TEST-01
```

Seed separate inventory on the second test branch:

```zsh
dotnet run --no-build --no-launch-profile --project "$api" -- --seed-branch-sample-data --branch-code BR-TEST-02
```

Seed is transactional and idempotent. It inserts only deterministic fixture IDs that are missing. It creates fictional products, categories, variant SKUs/barcodes, mixed stock levels, stock movements, request decisions, damage/expiry reports, tasks, private messages, notification entries, report-export history, and a fallback `SAMPLE-WH-01` warehouse only when no active warehouse exists. It does not modify existing products, branches, accounts, memberships, profiles, passwords, or preferences.

## Dry Run, Reset, Reseed

Always preview one branch before resetting it. The preview is read-only and reports how many fixture rows are eligible, changed/preserved, or still referenced:

```zsh
dotnet run --no-build --no-launch-profile --project "$api" -- --reset-branch-sample-data --branch-code BR-TEST-01 --dry-run
dotnet run --no-build --no-launch-profile --project "$api" -- --reset-branch-sample-data --branch-code BR-TEST-02 --dry-run
```

After reviewing that preview, reset one branch at a time with the explicit confirmation flag:

```zsh
dotnet run --no-build --no-launch-profile --project "$api" -- --reset-branch-sample-data --branch-code BR-TEST-01 --confirm-reset
dotnet run --no-build --no-launch-profile --project "$api" -- --reset-branch-sample-data --branch-code BR-TEST-02 --confirm-reset
```

Reseed with the corresponding seed commands above. There is intentionally no “reset all” command.

Reset removes only deterministic sample entries whose kind, note, status, quantity, and SKU still match the seeded baseline, and sample stock rows whose concurrency version is still unchanged. User-reviewed or otherwise changed fixture entries and stock are retained. Catalog SKUs/products/categories/units and the reserved warehouse are removed only if no branch record or modeled foreign key references them. Retained references are reported. Manually created records and all account, role, membership, profile, theme, Admin, Purchasing, Warehouse, and Supplier data are preserved. Never use broad SQL cleanup or truncate tables.

## Start Backend and Frontend

Backend terminal:

```zsh
cd '/run/media/sandeepa/New Volume/olgax-inventory'
export DOTNET_ROOT=/opt/dotnet PATH="/opt/dotnet:$PATH"
export NUGET_PACKAGES=/var/tmp/aurevix-dotnet-sandeepa/packages
ASPNETCORE_ENVIRONMENT=Development AUREVIX_DATABASE_TARGET=neon-development dotnet run --no-launch-profile --project src/backend/Aurevix.Api -- --urls http://localhost:5201
```

Frontend terminal:

```zsh
cd '/run/media/sandeepa/New Volume/olgax-inventory/src/frontend'
[[ -x node_modules/.bin/vite ]] || npm ci
VITE_APP_MODE=real npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open `http://127.0.0.1:5173`. Log in with your existing Branch Manager credentials, log out, then log in with your existing Branch Staff credentials. Use the same browser hostname for login and refresh; session restoration uses secure loopback cookies. No usernames or passwords are provided or changed by this workflow.

The existing API enforces the role and derives branch scope from the authenticated user’s `BranchMembers` assignment. BR-TEST-01 manager/staff actions remain within their shared branch. BR-TEST-02 can verify that the other branch sees no BR-TEST-01 stock or history.

## Verify

```zsh
cd '/run/media/sandeepa/New Volume/olgax-inventory'
export DOTNET_ROOT=/opt/dotnet PATH="/opt/dotnet:$PATH"
export NUGET_PACKAGES=/var/tmp/aurevix-dotnet-sandeepa/packages
env -u AUREVIX_TEST_POSTGRES_CONNECTION dotnet test src/backend/Aurevix.Api.Tests/Aurevix.Api.Tests.csproj
cd src/frontend
npm test
npm run test:typecheck
VITE_APP_MODE=real npm run build
VITE_APP_MODE=demo npm run build
```

Backend tests use isolated SQLite unless `AUREVIX_TEST_POSTGRES_CONNECTION` is explicitly supplied. For PostgreSQL integration tests, provide a disposable local PostgreSQL connection only; never use the shared Neon development connection as the disposable test database. The live browser smoke test is `src/frontend/tests/branch-live.browser.mjs`; it needs the two existing account passwords supplied through its interactive prompt and a local browser executable.

## Demo and Real UI Parity

Demo Mode remains isolated on its existing local demo stores. Real Mode keeps the existing shell, sidebars, navigation, responsive styles, profile/chat views, and shared forms. The Real pages retain the Home banner/image and full summary-card structure, Inventory branch overview/KPIs, original Staff Scan layout, manager request/history/exception/directory page structure, Settings theme previews, and the Reports chart/category/download bands. Numeric dashboard and chart values are derived from persisted branch stocks and entries, not hardcoded dashboard totals.

The current schema does not contain employee salary/HR/contact fields or product batch/expiry/supplier/price fields. Real Mode displays these as unavailable and uses staff-reported exception notes, rather than borrowing fictional Demo Mode employee or batch details. CSV exports are generated from current API data. Export requests are persisted in branch history; PDF uses browser print. Warehouse approval/fulfillment and receipt posting remain owned by the Warehouse module.

## Sample-Only Boundaries

Seeded history, requests, stock movements, exceptions, chat, tasks, and notifications are explicitly fictional development fixtures. They are stored as ordinary branch records with deterministic fixture identifiers and `[DEVELOPMENT SAMPLE]` notes. The fixture service does not seed real personal information or credentials. Existing profile details and theme preferences are real user-owned records and are never overwritten by seed/reset.