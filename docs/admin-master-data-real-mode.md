# Admin A06–A08 Real Mode Master Data

## Scope

A06 Locations, A07 Products and A08 Category/Brand/Unit References now use the authenticated Admin API in Real Mode. Demo Mode continues to use the existing fictional fixtures in session-scoped memory. Real Mode does not load or fall back to those fixtures. Supplier selection is disabled in Real Mode because this branch does not yet have an approved supplier master-data API or persistence contract. Supplier IDs are not stored on products.

All endpoints below require the existing `AdminAccess` policy and a valid current authentication session. Admin membership does not grant access to Purchasing, Warehouse, Branch or Supplier endpoints. Write requests are rate limited. Responses use no-store cache headers.

## API contracts

- `GET /api/admin/locations` returns locations with `id`, `code`, `name`, `type`, `status`, nullable `parentId`, `address`, `description` and optimistic `version`.
- `GET /api/admin/locations/{id}` returns one current location.
- `POST /api/admin/locations` creates a location. Empty code requests allocate the next `BR-###`, `WH-###` or `ST-###` code. Returns `201` and the created record.
- `PUT /api/admin/locations/{id}` updates a location and requires the current `version`; returns the updated record. A stale version or uniqueness race returns `409`.
- `POST /api/admin/locations/{id}/deactivation-review` returns dependency checks as unavailable and does not change location status. A deactivation workflow awaits inventory/request/staff dependency APIs and an approved policy.
- `GET /api/admin/products` returns products, categories, brands, units and an empty `suppliers` array.
- `GET /api/admin/products/{id}` returns one product and its variants.
- `POST /api/admin/products` and `PUT /api/admin/products/{id}` create or replace the product and its variants atomically. Updates require `version`. SKU uniqueness is case-insensitive across base products and variants. Barcodes remain optional and are not unique.
- `GET /api/admin/references/{categories|brands|units}` lists a reference kind; `GET /api/admin/references/{kind}/{id}` returns one row. `POST` creates, `PUT /api/admin/references/{kind}/{id}` updates with `version`, and `PATCH /api/admin/references/{kind}/{id}/status` changes status with `version`.

Validation errors return `400`, duplicate or stale concurrent writes return `409`, missing IDs return `404`, unauthenticated requests return `401`, and authenticated non-Admins receive `403`. Reference rows cannot be deactivated while any product refers to them. A unit's measurement type cannot change while used by a product. No master-data rows are hard deleted.

## Persistence and audit

The additive `20261203044912_AdminMasterData` migration follows all migrations already on the integrated main line, including Account Recovery:

1. `20261022070211_InitialIdentity`
2. `20261127043020_AuthenticationSessions`
3. `20261128070000_AddAdminAccountFullName`
4. `20261129091412_AuthenticationAuditEvents`
5. `20261130202858_AdminProvisioningAndRecovery`
6. `20261203044912_AdminMasterData`

It creates `Locations`, `LocationCodeCounters`, `Categories`, `Brands`, `Units`, `Products`, `ProductVariants` and `ProductSkus`; it also widens `AuditEvents.ChangedFields` from 32 to 256 characters so bounded business-field names fit. Existing Identity, recovery, session and audit records are not copied, reset or removed. Three location code counters are seeded. Previous migrations were not edited.

Normalized unique indexes protect location names/codes, reference names/codes and product/variant SKUs. Foreign keys protect product references and parent/variant ownership. Product and variant changes use a database transaction and commit their A09 business audit event in the same transaction. Audit records contain safe changed-field names and record IDs; they do not contain submitted field values, credentials, tokens or secrets. Events use the existing `catalog` and `locations` categories and appear in the existing A09 audit query.

## Validation status

Final validation used the installed .NET 10 SDK and a dedicated disposable PostgreSQL 16 container bound to localhost. The full backend suite passed **92 tests, 0 failed, 0 skipped**, including all **9 PostgreSQL integration tests**. The tests applied the six-migration chain to fresh databases and upgraded databases from both the original four-migration schema and the five-migration Account Recovery schema. They verified preservation of existing Identity users, profiles, sessions, audit events, verification challenges and password-reset tickets; Admin-only access against six non-Admin roles; master-data constraints, concurrency and audit rollback. The live browser-created Admin and catalog records were confined to the disposable database.

EF Core listed all six migrations in order and `has-pending-model-changes` reported no model drift. The Admin API built for `net10.0` with zero warnings or errors. Frontend unit tests passed **152/152** using Node 24's type stripping, the test TypeScript check passed, and scoped ESLint passed. Explicit Demo and Real production builds passed; Vite emitted its existing large-chunk warning.

Browser validation used Playwright 1.65.1 and its temporary Chromium 159 install outside the repository. Live Real Mode validation used the disposable PostgreSQL-backed ASP.NET API and a temporary Identity Admin account. It covered login, `/me`, `AdminAccess`, branch creation, category/brand/unit creation, product and variant creation, live A09 listing/filtering/details/pagination, theme toggle, responsive layout at 390px, server logout and rejection of the revoked JWT on replay. There were no browser page errors. Demo browser validation used the current fictional Admin fixture, visited A06/A07/A08/A09, checked fixture content, theme and responsive layout, and observed **zero API requests**. Other-role authorization regressions were validated by the PostgreSQL backend tests; a browser login for each non-Admin role was not performed. The temporary browser account, PostgreSQL container/database and browser profile are validation-only and are removed after the run.

The persistent local development database and Admin account were inspected but not migrated, reset or modified. Its configured User Secrets connection points to the local `aurevix_dev` database on `127.0.0.1:5432`; the persistent container and named volume remain in place. The pending Account Recovery and Admin Master Data migrations must only be applied to that local database after the developer takes and verifies a backup.

## Deployment and limitations

Before deploying, take the environment's normal PostgreSQL backup and apply the new migration through the approved deployment process. Review the generated SQL and confirm the application database role can create the new tables/indexes and widen the audit field. This migration is additive; it does not seed fictional catalog records. Existing catalog fixtures are not imported into Real Mode.

Inventory stock, purchase orders, supplier links, user-to-location assignments and safe deactivation dependency checks are not implemented by this phase. Their absence is reported rather than simulated. This work does not define a fine-grained permissions matrix or alter other roles' API grants.

## Persistent local development update (instructions only)

These commands have **not** been run against the persistent database. Confirm that Docker shows the expected `aurevix-postgres-dev` container and that the configured target remains `aurevix_dev` before executing them. Keep the backup outside the repository.

```powershell
$backup = Join-Path $env:TEMP 'aurevix_dev_pre_admin_master_data.dump'
docker exec aurevix-postgres-dev pg_dump -U aurevix_dev -d aurevix_dev -Fc -f /tmp/aurevix_dev_pre_admin_master_data.dump
docker cp aurevix-postgres-dev:/tmp/aurevix_dev_pre_admin_master_data.dump $backup
docker exec aurevix-postgres-dev pg_restore --list /tmp/aurevix_dev_pre_admin_master_data.dump
Get-FileHash -LiteralPath $backup -Algorithm SHA256
```

After reviewing the backup and confirming the target database, apply pending migrations with the existing development User Secrets configuration:

```powershell
$repo = 'D:\Inventory\olgax-inventory'
Push-Location (Join-Path $repo 'src\backend\Aurevix.Api')
$env:ASPNETCORE_ENVIRONMENT = 'Development'
dotnet ef database update --project Aurevix.Api.csproj --startup-project Aurevix.Api.csproj --context ApplicationDbContext
Pop-Location
```

For later local sessions, use the existing helper scripts; they preserve the persistent PostgreSQL named volume:

```powershell
$localDev = Join-Path $env:LOCALAPPDATA 'Aurevix\local-dev'
& (Join-Path $localDev 'start.ps1')       # PostgreSQL, API at http://localhost:5000, Real UI at http://localhost:5173
& (Join-Path $localDev 'verify-admin.ps1') # Real login, /me and AdminAccess smoke check
& (Join-Path $localDev 'stop.ps1')        # Stops only the tracked local services/container; keeps the volume
```
