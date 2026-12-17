# Appendix 03 continued — Backend execution, API map and persistence

This addendum gives the backend-specific execution flow and key public contracts. Appendix 03 contains the generated per-file index for backend C# source, test-project config and Docker files, including direct using directives and detected public types.

## Composition root and request pipeline

`src/backend/Aurevix.Api/Program.cs` is the service composition root:

1. It inspects one-time command-line arguments and selects the database connection purpose through `DatabaseConnectionSelector`.
2. It registers `ApplicationDbContext` with Npgsql and ASP.NET Core Identity. Password length/character requirements and lockout settings are configured here.
3. It reads JWT settings from configuration, registers session/audit/recovery/email services, then configures bearer-token validation. Token validation checks issuer, audience, signing key, lifetime and HMAC-SHA256; the `OnTokenValidated` hook checks the server-side session and current account/role state.
4. It registers role/policy authorization and named rate limits, module services, shared chat, and the email outbox worker outside Testing.
5. Several explicit development/provisioning commands run and exit before normal web serving. Normal startup seeds the seven system roles. Admin/user/password bootstrap flags are Development-only.
6. The ordinary HTTP pipeline enables exception handling, Swagger only in Development, HTTPS/routing, authentication, rate limiting, authorization, then MVC controller mapping.

Review questions: Is each bootstrap path impossible in production? Does every protected controller have an API-side policy? Does the data source target match the intended environment? Startup does not automatically run EF migrations in the inspected normal path.

## Authentication, recovery and security services

- `Auth/Controllers/AuthController.cs` exposes login, branch/warehouse/supplier scoped session restoration, current-user, logout and password-change routes. Login is anonymous and rate-limited; authenticated routes use JWT. Scoped restore cookies are limited by route and require the restore header; restoration is revalidated server-side.
- `AuthenticationSessionService` creates session IDs and persists their digest with user/security-stamp/role-set hashes, expiry and revocation. It validates requests against current Identity/session state and supports revocation. JWT possession alone is not sufficient if the stored session is stale/revoked.
- `EmailVerificationController` plus `EmailVerificationService` and `VerificationCodeService` manage setup/verification challenges. `RecoveryController` and `RecoveryService` handle forgot-password requests and resets. `EmailAddressGuard` checks account/email eligibility. Request responses should avoid account enumeration; verify in code/tests rather than assume.
- `SmtpEmailSender`, `TestEmailSender` and `AuthenticationEmailTemplateBuilder` separate delivery from template content. SMTP settings are not reproduced in this report. Test sender is selected only in Testing.
- `AuditEventWriter`, `AuditEventQuery`, `AuditEvent`, and `AdminAuthorizationAuditHandler` record/query audit activity and denial events. Check transaction participation, failure behavior, event PII and paging limits.
- `AuthenticationPolicies.cs` centralizes policy names. `JwtSettings.cs` validates required configured values. No configuration secret values were read or copied into this report.

## Data layer and migration chain

`Data/ApplicationDbContext.cs` inherits `IdentityDbContext<ApplicationUser>` and exposes DbSets for Admin access/master data, Branch, Purchasing Drafts/quotations/preferences, Warehouse workflows, Supplier portal, chat, audit/session/verification and email outbox records. `OnModelCreating` applies Identity defaults, unique normalized email constraints, row concurrency/version fields, FKs/delete behavior and indexes; it also delegates Branch mapping. This is one shared relational context, not isolated databases per module.

`ApplicationDbContextFactory.cs` supports EF design-time tooling. `DatabaseConnectionSelector.cs` selects local/default versus explicit target and parses Neon URLs; do not infer where a live process connects without its runtime environment. `Data/Seeders/RoleSeeder.cs` and `AdminSeeder.cs` perform limited setup; `Data/Development/*` and Branch/Supplier development bootstrappers are explicit developer operations.

The migration directory has timestamped up/down migrations and `.Designer.cs` files plus `ApplicationDbContextModelSnapshot.cs`. The current filenames indicate schema areas: Identity, sessions, full name, audit, Admin provisioning/recovery, Admin master data, Purchasing Drafts/revisions/quotations/preferences, Branch workspace/employment, account setup, Warehouse Real Mode/profile/preferences/reports/adjustments, Admin user-role integration, shared Purchasing chat, Supplier portal, Purchasing email outbox, and chat clear cursor. Filenames are only labels; read the paired `Up`/`Down` and designer for exact constraints. This review does not establish application state of any database.

**Migration review checklist:** chronologically verify expected predecessor; inspect added/dropped columns/tables/indexes; validate FK/delete policy and data backfill; confirm idempotent deployment plan; back up shared data; never edit an already-applied migration to retrofit a contract.

## API and module map

### Admin

- `Modules/Admin/Controllers/AdminAccessController.cs`: Admin access/users/roles permissions endpoints (check detailed policies and permission persistence).
- `AdminAccountSettingsController.cs`: authenticated current Admin account profile/password-facing API. Profile updates must not accept email/username if those are intentionally read-only.
- `AdminAuditController.cs`: paged/filterable audit records and details; `Program` adds no-store for the audit route.
- `AdminUsersController.cs`: user management/setup/role/assignment API; inspect record-level checks and role assignment constraints.
- `Dashboard/AdminDashboardController.cs` + service/contracts: Admin dashboard projection.
- `MasterData/AdminMasterDataController.cs`: locations, products and reference lookup/update operations under `AdminAccess`; uses request validation, concurrency versions and audit writer. It is the owner boundary for master data.
- `Access/AdminAccessEntities.cs` and `MasterData/Models/MasterDataEntities.cs`: role permissions, user location assignment and catalogue entities.

### Branch

`Modules/Branch/Controllers/BranchController.cs`, `BranchProfileController.cs` and `BranchManagerEmploymentController.cs` provide branch workspace, profile/settings and employment flows. `BranchModel` and `BranchManagerEmployment` define persistence models. `Development/BranchSampleData.cs` and `BranchDevAccounts.cs` are setup/test tools, not normal production user workflows. The Branch frontend can share Real workspace across Branch Manager/Staff; backend controllers must scope queries to the current assignment/role.

### Purchasing and P01–P11 endpoints

`Modules/Purchasing/Orders/Controllers/PurchaseOrdersController.cs` has the base route `/api/purchasing/purchase-orders` and requires `PurchasingManager`. Source declares GET stock positions, branch requests, receipts and references; GET/POST drafts; GET draft detail/revisions; PUT draft update. Actor IDs are taken from claims by the controller/service. `PurchaseOrderService` validates selectable supplier/warehouse/products, line count and quantity bounds, creates a Draft, increments revision and records immutable snapshots. Draft list/detail/revisions are owner-scoped. No Draft endpoint is an approval/close transition.

`PurchasingDemandService` reads Warehouse stock and joins active Admin location/product reference rows to expose stock positions. It reads Branch warehouse-request records grouped by request ID. The source comments explicitly avoid initializing/seeding the Warehouse workspace in this cross-module read. Review nullable/unmapped product IDs and warehouse IDs carefully; status is calculated by Warehouse logic.

`Modules/Purchasing/Quotations/PurchasingQuotationsController.cs` (base `/api/purchasing/quotations`) requires Purchasing Manager and exposes filtered list, create, detail, history, and optimistic-revision update. A quotation stores purchaser-entered external supplier/product IDs and snapshots. It does not make supplier identity or price verified.

`Modules/Purchasing/Preferences/PurchasingPreferencesController.cs` (base `/api/purchasing/preferences`) gets/saves preferences for the authenticated Purchasing Manager. Concurrency conflicts return 409. Profile and password remain outside this entity.

`PurchasingWarehouseReceiptService` returns linked receipt evidence for buyer-owned POs. It is a read projection, not authority to post receipts. `PurchasingEmailOutboxService` queues event notifications for existing supplier/workflow events and checks user role, active/setup/email status and preferences. The notification worker retries transient failures but SMTP is not mathematically exactly-once.

### Supplier

`Modules/Supplier/Controllers/SupplierController.cs` provides the Supplier and buyer route families. Supplier operations include workspace, profile, proposal submission, order response, shipment, invoice, messages and notifications; buyer endpoints include Supplier inbox, proposal review, order release and messages; Warehouse Manager routes expose/report returns. `SupplierPortalService` derives identity from the authenticated principal (via controller/service input), checks state transitions, joins Warehouse receipt/return data to produce views and records supplier events. Its code comments state that supplier actions never write warehouse receipt state or stock.

`SupplierDirectory` and `SupplierPurchasingCatalog` resolve supplier-side accounts/reference choices. Development fixtures may be used only in the intended Development/test environment. `Modules/Supplier/README.md` describes the intended live handoff; source code is authoritative and docs may be ahead/behind.

### Warehouse

- `WarehouseOperationsController` exposes overview, zones, shelf locations, inventory and stock update/initialization/bootstrap operations.
- `WarehouseWorkflowsController` exposes workspace/report, replenishment, purchase-order receipt, request approval/rejection, picking/packing/dispatch, relocation, adjustment, exception, SOP, notifications, role-specific chat, profile and preferences. It has a controller-wide Warehouse Manager/Staff role gate and narrower Manager-only action overrides.
- `WarehouseWorkspaceService` manages overview, zone/shelf and stock data. Check its development baseline seeding guard and whether GET paths can initialize baseline records.
- `WarehouseWorkflowService` and `WarehouseWorkflowSeeder` contain persisted task/state transitions and sample seed content. Seed values in source are not user actions.
- `WarehouseKpiController`, `WarehouseLiveKpiService`, and `WarehouseKpiCalculationService` provide KPI reads/targets/revision flows. Target writes are more restricted than reads.

### Shared chat and email

`Shared/Chat/ChatController.cs` requires authentication and exposes contacts, conversations, direct conversation creation, message paging/sending, read cursor and clear operations. `ChatService` enforces participant membership/current account checks and builds user-facing contact/conversation DTOs. Frontend chat polls the REST API; no SignalR hub is present in the inspected source.

`Shared/Email/EmailOutboxDeliveryWorker.cs` periodically dispatches due rows through a scoped service. Outbox rows are claimed with a lease/version to limit duplicate concurrent sends, recipients/preferences are rechecked and transient errors are retried with delay. An SMTP accept/crash ambiguity can cause at-least-once behavior; actual mail delivery was not verified.

## DTO and domain boundaries

Controllers accept request DTOs, validate shape/attributes, call services and return DTOs/errors. Services own business validation and query scope. Entities under `Models`/`Domain` are persistence-facing and should not be serialized directly without a deliberate contract. Frontend API types are a second contract definition; verify field names, enum/status strings, decimal serialization and nullable IDs match backend DTOs.
