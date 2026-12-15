# Code review and structure cleanup — 12 December 2026

## Review scope and evidence

Reviewed the uploaded `olgax-inventory` source archive, including frontend role modules, shared components, backend API modules, EF Core files, tests, project configuration and existing architecture guidance. The archive did not include `.git/`, `node_modules/`, .NET build outputs, or a live database connection. Therefore this review cannot establish the Git branch/commit state or claim a live integration test.

## Findings

### 1. Shared UI already exists, but role adapters are intentionally different

- The shared presentation library already provides Chat, Profile, Settings, Change Password and read-only detail components.
- Admin, Branch Manager, Branch Staff, Purchasing Manager, Warehouse Manager, Warehouse Staff and Supplier have role-owned adapters with different service/data contracts.
- These adapters are not duplicate UI implementations: they translate each role's authorized data and actions into the shared component contract. They were retained.
- Branch Manager and Branch Staff share one Real Mode Branch workspace and API adapter. This is a domain-level reuse point, not a reason to duplicate the backend module.
- Warehouse Manager and Warehouse Staff share the Warehouse backend domain, with role-specific authorization on endpoints.

### 2. Confirmed duplication consolidated

- Branch Staff and Warehouse Staff had separate copies of the same local theme load/save behavior. This now lives in `modules/shared/settings/usePersistedTheme.ts`; each role keeps its existing username-scoped storage key and callback.
- `AppearanceOptions` existed but was not used by `SettingsPage`, which contained a second copy of the appearance-option markup. `SettingsPage` now uses the shared component, including support for the configured `system` option.
- No byte-identical `.ts`, `.tsx`, `.cs`, `.css` or `.json` source files were found in the source scan (empty placeholders and binary assets excluded). Similar file names were not treated as proof of duplication.

### 3. Frontend structure normalized

- Role folder names now consistently use lowercase/kebab-case: `branch-staff` and `warehouse-staff` replace the previous camelCase names.
- Admin pages, role-level styles, typed asset maps, types and demo mocks now live in their respective `pages/`, `styles/`, `assets/`, `types/` and `data/mocks/` folders.
- Branch, Purchasing, Warehouse, Warehouse Staff and Supplier role-level styles/data/pages/types were moved into their standard responsibility folders where appropriate.
- Every role has an `index.ts` public entry point used by `App.tsx`. Each role folder has a predictable base set of `components/`, `pages/`, `services/`, `types/`, `styles/`, `data/`, `assets/` and `tests/` directories. Empty folders are marked with `.gitkeep`; optional feature folders remain only where the feature needs them.
- Relative imports and CSS asset URLs were recalculated after file moves. A static scan found no unresolved relative import statements in the frontend source.

### 4. Backend structure normalized without changing contracts

- Admin controllers are grouped under `Modules/Admin/Controllers/`; Master Data controllers/models are under `Modules/Admin/MasterData/`.
- Branch controllers, models and development-only seed/reset tools are grouped under `Modules/Branch/Controllers`, `Models` and `Development`.
- Purchasing Orders, Preferences and Quotations each use `Controllers`, `Contracts`, `Models` and `Services`.
- Warehouse KPI code uses `Controllers`, `Models` and `Services`, with a reserved `Contracts` folder.
- Authentication controllers, contracts, models, services and configuration are grouped under `Auth/`.
- EF Core migrations remain in `Data/Migrations/`; seeders and development-only commands are separated under `Data/Seeders` and `Data/Development`.
- Existing C# namespaces, route templates, authorization attributes, DTOs, entity mappings, connection selection and migration IDs were retained. This is a physical organization change, not an API/schema migration.
- The Supplier backend module contains an explicit README stating that no Supplier API is implemented in this source baseline. No placeholder endpoints were fabricated.

### 5. Safe cleanup

- Removed the unused ASP.NET Core WeatherForecast sample controller/model; there were no application references to them. Updated the obsolete sample `.http` request to an existing authenticated endpoint (401 expected without a token).
- Removed an accidental root-level file containing terminal `less` help text.
- Removed redundant `.gitkeep` placeholders from directories that already contain source.

## Maintainability risks retained for a separate milestone

These files are unusually large and should be decomposed in focused, tested changes rather than automatically split during a structural refactor:

- `src/frontend/src/modules/warehouse/styles/warehouse-manager.css`
- `src/frontend/src/modules/warehouse-staff/styles/warehouseStaff.css`
- `src/frontend/src/modules/warehouse/data/warehouseDemo.tsx`
- `src/frontend/src/modules/warehouse/components/RequestFulfillmentManagement.tsx`
- `src/frontend/src/modules/warehouse/pages/KpiPage.tsx`
- `src/backend/Aurevix.Api/Data/ApplicationDbContext.cs`
- `src/backend/Aurevix.Api/Program.cs`
- `src/backend/Aurevix.Api/Modules/Branch/Development/BranchSampleData.cs`

The two Warehouse stylesheets are not exact or near-identical duplicates; they style different role experiences. They were not merged.

## Verification

| Check | Result |
|---|---|
| Exact duplicate source scan | 0 byte-identical source-file pairs |
| Frontend relative import and static file-path scan | Passed; no unresolved paths found |
| Frontend TS/TSX/JS syntax parse | Passed using available TypeScript 5.8.3 parser (not a typecheck) |
| Architecture tests | 2 passed, 0 failed (Node built-in test runner, no dependencies) |
| Full frontend unit tests/typecheck/lint/build | Not run: offline npm install failed (uncached dependency); registry DNS lookup also failed |
| Backend build/tests | Not run: .NET SDK is not installed in the review runtime |
| Live browser / Neon / PostgreSQL | Not run; no live database or browser session was used |
| C# source comparison | 100 remaining C# files byte-identical to baseline, 2 unused template files removed |
| EF migrations | Unchanged; no database was contacted or modified |
| Git status / commit / push | Original Git history unavailable; temporary local Git baseline used only to generate and check the patch; no user repository commit or push |

## Safety boundary

No production/development database was contacted. No EF migration was generated or applied. No credentials were read or added. No commit, push, merge, deployment or destructive database action was performed on the user repository. The temporary review repository was used only for generating the patch.

The static scan and targeted consolidation do not constitute an exhaustive semantic or security audit. Full regression suites and team review are required before merging the folder moves into main.
