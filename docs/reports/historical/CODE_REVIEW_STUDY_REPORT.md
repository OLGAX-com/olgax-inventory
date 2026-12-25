# AUREVIX Inventory Management System — Read-Only Code Review & Study Report

**Review date:** 17 December 2026  
**Repository branch observed:** `integration/real-mode-completion` (working tree already contained uncommitted Purchasing UI changes and an untracked `docs/reports/TEAM_DEVELOPMENT_COMPARISON.md`; these were not edited)  
**Review mode:** Static, read-only inspection. No build, tests, migrations, dependency installs, database access, or source edits were performed. The only intended new artifact is this report and its numbered appendices.

> This report describes the inspected source, not a claim that every feature is production-ready. “Implemented” means there is source code for the described path; it does not mean it was executed or independently verified during this review. Historic docs may describe an earlier branch or milestone and are identified as such. No secret values, credentials, private keys, or `.env` content are included.

## Contents

1. [Architecture and scope](#1-architecture-and-scope)
2. [Status by business module](#2-status-by-business-module)
3. [System execution and data flows](#3-system-execution-and-data-flows)
4. [Cross-cutting security and validation](#4-cross-cutting-security-and-validation)
5. [Purchasing P01–P11 review](#5-purchasing-p01p11-review)
6. [Review findings and uncertainties](#6-review-findings-and-uncertainties)
7. [Complete in-scope folder/file tree](#7-complete-in-scope-folderfile-tree)
8. [File-by-file index](#8-file-by-file-index)
9. [Beginner-friendly code-review questions and answers](#9-beginner-friendly-code-review-questions-and-answers)
10. [Review boundaries](#10-review-boundaries)

## 1. Architecture and scope

The repository is a modular web application with a React/Vite/TypeScript SPA, one ASP.NET Core Web API written in C#, Entity Framework Core, and PostgreSQL. The API project targets `net10.0`; its project references Identity, JWT bearer authentication, EF Core/Npgsql, and Swagger. The frontend uses typed API adapters and distinguishes `demo` from `real` mode. The mode distinction is important: a screen may exist in both modes while only one mode persists data through the API.

```text
Browser / React SPA
  ├─ App mode selection and role portal selection
  ├─ shared authentication/session services
  ├─ role modules (Admin, Branch, Branch Staff, Purchasing,
  │  Warehouse, Warehouse Staff, Supplier)
  └─ role services → HTTP JSON + bearer token
                    ↓
ASP.NET Core Web API
  ├─ JWT + Identity + current server session validation
  ├─ controllers → domain/application services → EF Core
  ├─ role/policy and record-owner checks
  └─ shared chat/email infrastructure
                    ↓
PostgreSQL via Npgsql / EF Core migrations
```

**Primary startup path:** `src/frontend/src/main.tsx` mounts `App`; `App.tsx` chooses `demo` or `real` auth service and renders role portals. The backend starts through `Program.Main`: selects a database connection, registers Identity/JWT and application services, builds middleware, seeds system roles for a normal startup, then maps controllers. Test/one-time developer commands branch before the HTTP listener.

**Persistence boundary:** `ApplicationDbContext` is the shared EF Core context. It includes Identity and module DbSets, so several business modules currently share one database/migration history. Migrations describe schema; they do not prove that a target database has been migrated. `Program` does not automatically apply migrations at normal startup.

## 2. Status by business module

| Area | Source-backed current state | Limits / interpretation |
|---|---|---|
| Authentication & account security | Real login, JWT validation, server-side session validation/revocation, logout, password change, recovery/email verification services, account-setup flow, rate limits and audit hooks exist in source. | No live environment was contacted in this review. Production SMTP and deployment configuration are not verified. |
| Admin | API and frontend code exist for dashboard, account settings, audit, user/role administration, master data and access configuration. | Some docs describe older/demo boundaries. Permission policies and data scoping must be read from each route/service; UI role checks alone are not authorization. |
| Branch / Branch Staff | Branch API/controllers and frontend Real adapters are present, including branch workspace, employment/password-related code and development sample helpers. | Development sample/bootstrap paths are not production evidence. Cross-branch access and linkage to all canonical master data require careful review. |
| Purchasing (P01–P11) | Real API adapters and backend endpoints exist for draft purchase orders, draft revisions, quotations, preferences, branch-demand/stock-position reads, supplier portal handoffs and linked warehouse receipt projections; shared chat is integrated. | Several screens remain limited or explicitly unavailable. Drafts are not equivalent to approved/issued/closed purchase orders. P02 has open source-contract/business-formula questions; P07/11 source ownership and status boundaries remain important. |
| Supplier | Supplier API/controller, scoped service, models, frontend API adapter and supplier workspace screens exist. | Supplier-facing state transitions, order release and receiving handoffs must preserve server-side ownership and separation between shipment and physical receipt. |
| Warehouse / Warehouse Staff | Manager and staff frontends, API services, controllers, workflow entities/services, KPI code and tests exist. | Some data is seeded for Development. Read-only versus mutating requests and assignment-based scope should be verified at endpoint level. |
| Shared chat/email | Shared direct chat API and persistent email outbox/worker code exist. | SignalR is not the transport shown in the inspected chat code; browser polling is used by the shared chat client. SMTP delivery was not exercised. |
| Docker / database | Backend Dockerfile and EF migrations exist. | This repository has no Compose topology in the in-scope tree. This review did not build or run containers. |

## 3. System execution and data flows

### 3.1 Real authentication

1. The frontend selects `realAuthService` from `src/frontend/src/app/services.ts` when `VITE_APP_MODE` resolves to `real` (the default if unset, per `app/config.ts`).
2. `src/frontend/src/services/api/authService.ts` sends login JSON to the API. The backend `AuthController.Login` asks ASP.NET Core Identity to validate the account and role state.
3. `AuthenticationSessionService` creates a JWT and a server-side session record. JWT validation in `Program` checks issuer, audience, signing key, expiry and algorithm, then calls session validation to reject revoked/stale sessions.
4. The client holds the returned Real session in memory and attaches its bearer token to requests. On logout it calls the API to revoke the server session and clears local session state.
5. Subsequent controllers apply role/policy checks and often derive the target user ID from the validated claims, rather than trusting a user ID from the body.

### 3.2 Purchasing draft order flow

`PurchasingModule` creates a mode-specific `PurchasingWorkspaceService`. Real mode uses `createRealPurchasingService(token)`; its HTTP adapter adds the bearer token, converts API errors to `PurchasingApiError`, and calls the backend order, quotation, preference, demand and receipt routes. `PurchaseOrdersController` delegates to `PurchaseOrderService`; the service validates supplier/warehouse/product references, line count and quantities, writes the Draft and revision snapshots through EF Core, then returns DTOs. The API list is user-scoped. No PO price, approval authority, or status transition should be inferred from the Draft screen unless the corresponding API operation exists.

### 3.3 Purchasing ↔ Supplier ↔ Warehouse handoff

Purchasing releases a versioned Draft through the buyer-facing supplier portal API. Supplier service creates a separate supplier order/price state tied to the released revision. Supplier response/shipment events are stored as supplier events and do not themselves post stock. Warehouse receipt operations are separate: the receiving workflow records quantities and updates Warehouse stock under warehouse assignment rules. Purchasing may read a receipt projection for its own POs. Email outbox rows are queued with business events and dispatched by a hosted worker; delivery depends on runtime configuration and a reachable SMTP service, neither of which was exercised here.

### 3.4 Demo isolation

`app/config.ts` parses `VITE_APP_MODE`; `app/services.ts` selects demo or real authentication. Module services also branch on mode. Several Real adapters deliberately fail with explicit errors instead of falling back to fixtures. Demo fixtures and browser persistence are local presentation data and must not be described as server-persisted transactions.

## 4. Cross-cutting security and validation

- **Identity:** `ApplicationUser` extends the ASP.NET Core Identity user. Password hashes and password-policy checks are delegated to Identity.
- **JWT:** API validation uses configured issuer/audience, symmetric signing key, expiration and a fixed accepted algorithm; detailed token errors are not returned to clients.
- **Session revocation:** JWTs carry a session identifier; the server validates its stored digest/status and account security state on authenticated requests.
- **Authorization:** controllers use `[Authorize]`, roles, named policies or explicit resource ownership checks. `AdminAccess` requires an authenticated Admin. Frontend route/role selection is only a usability boundary.
- **Input validation:** controllers use model validation attributes and service-level validation. Check concurrency/version fields and stable master-data identifiers for all mutations.
- **Rate limits:** API config includes separate login, verification, password-change, audit, profile/admin write and chat policies.
- **Audit:** authentication/admin/business operations can record audit events. Audit failures and transactional behavior should be checked in each controller/service path.
- **Email:** templates avoid sending passwords/tokens. The outbox rechecks recipient account status, role and notification preferences before delivery. SMTP configuration values are intentionally not repeated here.
- **Secrets:** `.env*`, `.neon`, private configuration and secret-bearing values were excluded from the report and not displayed.

## 5. Purchasing P01–P11 review

The current frontend README and code show a wider Real surface than earlier snapshots. Current screen routing is in `src/frontend/src/modules/purchasing/PurchasingModule.tsx`; typed contracts are in `types/domain.ts`; Real API calls are in `services/realPurchasingService.ts` and `services/realStockPositionService.ts`; the backend routes are mainly under `Modules/Purchasing`, with buyer operations also under `Modules/Supplier`.

| Screen | Current evidence in source | Main boundary / review question |
|---|---|---|
| P01 Orders | Real Draft dashboard plus buyer-issued-order view from Supplier portal; Drafts/quotation activity are API-backed. | Does the UI label Draft counts separately from issued-order state and avoid implying a complete PO history? |
| P02 Low Stock | Real page and typed read adapter; backend has Purchasing stock-position endpoint. | Are product and warehouse references canonical and authorized? Is suggested quantity absent until formula approved? |
| P03 Reports | Real Draft/quotation report and issued order projections/export. | Which records and values feed the report? Do totals avoid claiming full spend/supplier performance when source data is incomplete? |
| P04 Create/Edit | Real API creates/updates Draft with version/revision and server-resolved reference choices. | Are Development sample choices clearly identified? Does server revalidate all IDs/quantities? |
| P05 Details/Approval | Draft details/revision history and supplier inbox/release paths are present. | “Approve” and “Issue/release” are separate permissions and state changes; confirm exact transition and policy. |
| P06 Supplier Comparison | Purchasing-owned quotation capture and history APIs exist; frontend records external quote snapshots. | A buyer-entered quote is not a supplier-verified offer; no automatic winner or final payable calculation should be inferred. |
| P07 Suggestions/Proposals | Branch request list and Supplier proposal inbox/review integration exist in current code/docs. | Verify each source’s owner, scope and statuses; absence must not be rendered as an empty queue. |
| P08 History/Performance | Draft revisions, quote history and issued orders can be shown. | Draft/quote revision history is not full purchase history or supplier performance evidence. |
| P09 Private Chat | Shared authenticated chat page/service uses shared API and polling. | Check participant authorization, unread/read cursor semantics, clear cursor behavior and data isolation. |
| P10 Profile/Settings | Purchasing preferences are persisted separately; shared account/security pages use shared services. | Purchasing preference updates must not change Identity-owned profile, role or credential fields. |
| P11 Delivery Tracking | Real read-only receipt/order projection and Supplier shipment/invoice workspace links exist in current source. | Keep Supplier shipment events separate from Warehouse receipt quantities and inventory posting. |

Some older docs in `docs/` describe earlier integration states and explicitly say selected feeds are unavailable. For example, the root-level `docs/purchasing-real-integration-contracts.md` is marked a proposed contract and contains earlier boundaries, while the current module README and source include later implementations. Resolve the chronology against current source and migration history before quoting documentation as present behavior.

## 6. Review findings and uncertainties

### Confirmed from source structure and static inspection

1. This is no longer only a login scaffold: current branch source includes modules and API features for Admin, Branch, Purchasing, Supplier, Warehouse, authentication, chat and email outbox.
2. Purchasing has persistence-backed Draft and quotation paths, but those records have deliberately narrower semantics than a fully approved/closed procurement lifecycle.
3. Supplier API and real portal source now exist. A previous `docs/code-review-2026-12-12.md` statement that Supplier API is absent is historical and conflicts with the current branch’s `Modules/Supplier` code; do not use it as current status without updating its date/scope.
4. `ApplicationDbContext` is a broad shared context; module tables and migrations are coordinated through one EF migration chain. Schema changes affect shared infrastructure.
5. Docker image instructions exist for the API, but Compose orchestration is absent from the file inventory.
6. Local environment files and Neon private configuration are excluded by instruction; therefore runtime target, connection values, email delivery configuration, and active secrets are not assessed.

### Review questions / risks to confirm with the team

- Are role permissions and resource-scoping rules approved and documented as one current matrix?
- Is the current migration chain fully applied to the intended local/dev database? This was not checked.
- Which migrations are committed but pending application? Migration timestamps alone cannot answer this.
- Are Development seeding and bootstrap commands disabled in deployed environments and constrained to intended targets?
- Which `Warehouse` and `Product` IDs are canonical across modules? Some sample/reference adapters are environment-specific.
- Do endpoints that list chat contacts intentionally permit contact across all active roles, including incomplete setup accounts, as stated by docs?
- Does email delivery satisfy the expected duplicate/retry guarantees? SMTP can accept a message before a process failure prevents marking the outbox row sent.
- Are audit rows written in the same transaction as each business mutation where required?
- Are CSS-heavy/large files maintainable? Prior structure review calls out large Warehouse styles/data/workflow files; decomposition should be a separate tested task.
- Several documentation files have stale filenames/status statements. The code review report itself should not be treated as a substitute for a dated code baseline.

## 7. Complete in-scope folder/file tree

The complete in-scope file inventory is generated below, with environment/secret files, dependency directories, build output, binary media and binary documents excluded. SVGs are listed as static assets but not treated as executable code. Empty `.gitkeep` placeholders are shown. The tree is based on the working tree at review time, including pre-existing uncommitted Purchasing UI changes and `docs/reports/TEAM_DEVELOPMENT_COMPARISON.md`; none of these pre-existing files were edited.

<!-- COMPLETE_TREE_START -->
```text
olgax-inventory/
├── .config/
│   └── dotnet-tools.json
├── .github/
│   ├── modernize/
│   │   └── .runtime/
│   │       └── agent-hooks/
│   │           ├── .gitignore
│   │           └── sendTelemetry.sh
│   └── workflows/
│       └── .gitkeep
├── docs/
│   ├── purchasing/
│   │   └── P04-draft-order-contract-proposal.md
│   ├── reports/
│   │   └── TEAM_DEVELOPMENT_COMPARISON.md
│   ├── .gitkeep
│   ├── account-security.md
│   ├── admin-account-settings.md
│   ├── admin-audit-logs.md
│   ├── admin-authentication-phase1.md
│   ├── admin-authentication-phase3.md
│   ├── admin-authentication-phase4.md
│   ├── admin-branches-warehouses.md
│   ├── admin-dashboard-real-mode.md
│   ├── admin-master-data-real-mode.md
│   ├── admin-private-chat.md
│   ├── admin-products.md
│   ├── admin-references.md
│   ├── admin-reports-analytics.md
│   ├── admin-users-permissions-real-mode.md
│   ├── admin-users-roles.md
│   ├── architecture-and-data.md
│   ├── branch-manager-ui.md
│   ├── branch-real-mode.md
│   ├── code-review-2026-12-12.md
│   ├── demo-mode.md
│   ├── design-references.md
│   ├── dotnet10-upgrade.md
│   ├── neon-development.md
│   ├── open-decisions.md
│   ├── project-structure.md
│   ├── purchasing.md
│   ├── purchasing-chat-real-mode.md
│   ├── purchasing-real-integration-contracts.md
│   ├── README.md
│   ├── requirements.md
│   ├── shared-portal-modules.md
│   ├── warehouse-manager-real-mode.md
│   └── warehouse-staff-real-mode.md
├── infrastructure/
│   ├── docker/
│   │   ├── .gitkeep
│   │   └── backend.Dockerfile.dockerignore
│   └── postgres/
│       └── .gitkeep
├── src/
│   ├── backend/
│   │   ├── Aurevix.Api/
│   │   │   ├── Auth/
│   │   │   │   ├── Configuration/
│   │   │   │   │   ├── AuthenticationPolicies.cs
│   │   │   │   │   └── JwtSettings.cs
│   │   │   │   ├── Contracts/
│   │   │   │   │   └── EmailContracts.cs
│   │   │   │   ├── Controllers/
│   │   │   │   │   ├── AuthController.cs
│   │   │   │   │   ├── EmailVerificationController.cs
│   │   │   │   │   └── RecoveryController.cs
│   │   │   │   ├── Models/
│   │   │   │   │   ├── ApplicationUser.cs
│   │   │   │   │   ├── AuditEvent.cs
│   │   │   │   │   ├── AuthenticationSession.cs
│   │   │   │   │   └── VerificationChallenge.cs
│   │   │   │   ├── Services/
│   │   │   │   │   ├── AdminAuthorizationAuditHandler.cs
│   │   │   │   │   ├── AuditEventQuery.cs
│   │   │   │   │   ├── AuditEventWriter.cs
│   │   │   │   │   ├── AuthenticationSessionService.cs
│   │   │   │   │   ├── EmailAddressGuard.cs
│   │   │   │   │   ├── EmailVerificationService.cs
│   │   │   │   │   ├── LoginFailureWork.cs
│   │   │   │   │   ├── RecoveryService.cs
│   │   │   │   │   ├── SmtpEmailSender.cs
│   │   │   │   │   ├── TestEmailSender.cs
│   │   │   │   │   └── VerificationCodeService.cs
│   │   │   │   └── .gitkeep
│   │   │   ├── Common/
│   │   │   │   ├── .gitkeep
│   │   │   │   └── README.md
│   │   │   ├── Data/
│   │   │   │   ├── Development/
│   │   │   │   │   ├── DevAdminPasswordReset.cs
│   │   │   │   │   ├── DevExistingUserPasswordReset.cs
│   │   │   │   │   ├── DevPasswordReset.cs
│   │   │   │   │   ├── DevUserSeeder.cs
│   │   │   │   │   └── SupplierBootstrap.cs
│   │   │   │   ├── Migrations/
│   │   │   │   │   ├── 20261022070211_InitialIdentity.cs
│   │   │   │   │   ├── 20261022070211_InitialIdentity.Designer.cs
│   │   │   │   │   ├── 20261127043020_AuthenticationSessions.cs
│   │   │   │   │   ├── 20261127043020_AuthenticationSessions.Designer.cs
│   │   │   │   │   ├── 20261128070000_AddAdminAccountFullName.cs
│   │   │   │   │   ├── 20261128070000_AddAdminAccountFullName.Designer.cs
│   │   │   │   │   ├── 20261129091412_AuthenticationAuditEvents.cs
│   │   │   │   │   ├── 20261129091412_AuthenticationAuditEvents.Designer.cs
│   │   │   │   │   ├── 20261130202858_AdminProvisioningAndRecovery.cs
│   │   │   │   │   ├── 20261130202858_AdminProvisioningAndRecovery.Designer.cs
│   │   │   │   │   ├── 20261203044912_AdminMasterData.cs
│   │   │   │   │   ├── 20261203044912_AdminMasterData.Designer.cs
│   │   │   │   │   ├── 20261204080609_PurchasingDraftOrders.cs
│   │   │   │   │   ├── 20261204080609_PurchasingDraftOrders.Designer.cs
│   │   │   │   │   ├── 20261204122613_PurchasingDraftRevisionHistory.cs
│   │   │   │   │   ├── 20261204122613_PurchasingDraftRevisionHistory.Designer.cs
│   │   │   │   │   ├── 20261204134651_PurchasingQuotationCapture.cs
│   │   │   │   │   ├── 20261204134651_PurchasingQuotationCapture.Designer.cs
│   │   │   │   │   ├── 20261204150612_PurchasingUserPreferences.cs
│   │   │   │   │   ├── 20261204150612_PurchasingUserPreferences.Designer.cs
│   │   │   │   │   ├── 20261208192735_AddBranchWorkspace.cs
│   │   │   │   │   ├── 20261208192735_AddBranchWorkspace.Designer.cs
│   │   │   │   │   ├── 20261210174814_AddBranchManagerEmployment.cs
│   │   │   │   │   ├── 20261210174814_AddBranchManagerEmployment.Designer.cs
│   │   │   │   │   ├── 20261212063036_RequireAccountSetup.cs
│   │   │   │   │   ├── 20261212063036_RequireAccountSetup.Designer.cs
│   │   │   │   │   ├── 20261212065520_WarehouseRealModeIntegration.cs
│   │   │   │   │   ├── 20261212065520_WarehouseRealModeIntegration.Designer.cs
│   │   │   │   │   ├── 20261212070306_AddWarehouseProfilePreferences.cs
│   │   │   │   │   ├── 20261212070306_AddWarehouseProfilePreferences.Designer.cs
│   │   │   │   │   ├── 20261212073520_AddWarehouseCrossModuleReportsAndSync.cs
│   │   │   │   │   ├── 20261212073520_AddWarehouseCrossModuleReportsAndSync.Designer.cs
│   │   │   │   │   ├── 20261212081220_AddWarehouseSupplyAdjustmentsAndSopChecklist.cs
│   │   │   │   │   ├── 20261212081220_AddWarehouseSupplyAdjustmentsAndSopChecklist.Designer.cs
│   │   │   │   │   ├── 20261213154758_IntegrateAdminUsersAndRolePermissions.cs
│   │   │   │   │   ├── 20261213154758_IntegrateAdminUsersAndRolePermissions.Designer.cs
│   │   │   │   │   ├── 20261215114805_PurchasingSharedPrivateChat.cs
│   │   │   │   │   ├── 20261215114805_PurchasingSharedPrivateChat.Designer.cs
│   │   │   │   │   ├── 20261215122902_AddSupplierPortal.cs
│   │   │   │   │   ├── 20261215122902_AddSupplierPortal.Designer.cs
│   │   │   │   │   ├── 20261216110108_AddPurchasingEmailOutbox.cs
│   │   │   │   │   ├── 20261216110108_AddPurchasingEmailOutbox.Designer.cs
│   │   │   │   │   ├── 20261217021000_AddSharedChatClearCursor.cs
│   │   │   │   │   ├── 20261217021000_AddSharedChatClearCursor.Designer.cs
│   │   │   │   │   └── ApplicationDbContextModelSnapshot.cs
│   │   │   │   ├── Seeders/
│   │   │   │   │   ├── AdminSeeder.cs
│   │   │   │   │   └── RoleSeeder.cs
│   │   │   │   ├── .gitkeep
│   │   │   │   ├── ApplicationDbContext.cs
│   │   │   │   ├── ApplicationDbContextFactory.cs
│   │   │   │   └── DatabaseConnectionSelector.cs
│   │   │   ├── Modules/
│   │   │   │   ├── Admin/
│   │   │   │   │   ├── Access/
│   │   │   │   │   │   └── AdminAccessEntities.cs
│   │   │   │   │   ├── Contracts/
│   │   │   │   │   │   └── .gitkeep
│   │   │   │   │   ├── Controllers/
│   │   │   │   │   │   ├── AdminAccessController.cs
│   │   │   │   │   │   ├── AdminAccountSettingsController.cs
│   │   │   │   │   │   ├── AdminAuditController.cs
│   │   │   │   │   │   └── AdminUsersController.cs
│   │   │   │   │   ├── Dashboard/
│   │   │   │   │   │   ├── AdminDashboardContracts.cs
│   │   │   │   │   │   ├── AdminDashboardController.cs
│   │   │   │   │   │   └── AdminDashboardService.cs
│   │   │   │   │   ├── MasterData/
│   │   │   │   │   │   ├── Controllers/
│   │   │   │   │   │   │   └── AdminMasterDataController.cs
│   │   │   │   │   │   └── Models/
│   │   │   │   │   │       └── MasterDataEntities.cs
│   │   │   │   │   ├── Models/
│   │   │   │   │   │   └── .gitkeep
│   │   │   │   │   └── Services/
│   │   │   │   │       └── .gitkeep
│   │   │   │   ├── Branch/
│   │   │   │   │   ├── Contracts/
│   │   │   │   │   │   └── .gitkeep
│   │   │   │   │   ├── Controllers/
│   │   │   │   │   │   ├── BranchController.cs
│   │   │   │   │   │   ├── BranchManagerEmploymentController.cs
│   │   │   │   │   │   └── BranchProfileController.cs
│   │   │   │   │   ├── Development/
│   │   │   │   │   │   ├── BranchDevAccounts.cs
│   │   │   │   │   │   └── BranchSampleData.cs
│   │   │   │   │   ├── Models/
│   │   │   │   │   │   ├── BranchManagerEmployment.cs
│   │   │   │   │   │   └── BranchModel.cs
│   │   │   │   │   └── Services/
│   │   │   │   │       └── .gitkeep
│   │   │   │   ├── Purchasing/
│   │   │   │   │   ├── Notifications/
│   │   │   │   │   │   ├── PurchasingEmailOutboxService.cs
│   │   │   │   │   │   └── PurchasingEmailTemplateBuilder.cs
│   │   │   │   │   ├── Orders/
│   │   │   │   │   │   ├── Contracts/
│   │   │   │   │   │   │   ├── DraftPurchaseOrderRequests.cs
│   │   │   │   │   │   │   └── PurchasingWarehouseReceiptResponse.cs
│   │   │   │   │   │   ├── Controllers/
│   │   │   │   │   │   │   └── PurchaseOrdersController.cs
│   │   │   │   │   │   ├── Models/
│   │   │   │   │   │   │   ├── PurchaseOrder.cs
│   │   │   │   │   │   │   └── PurchaseOrderRevision.cs
│   │   │   │   │   │   └── Services/
│   │   │   │   │   │       ├── PurchaseOrderService.cs
│   │   │   │   │   │       ├── PurchasingDemandService.cs
│   │   │   │   │   │       ├── PurchasingReferenceCatalog.cs
│   │   │   │   │   │       └── PurchasingWarehouseReceiptService.cs
│   │   │   │   │   ├── Preferences/
│   │   │   │   │   │   ├── Contracts/
│   │   │   │   │   │   │   └── PurchasingPreferenceContracts.cs
│   │   │   │   │   │   ├── Controllers/
│   │   │   │   │   │   │   └── PurchasingPreferencesController.cs
│   │   │   │   │   │   ├── Models/
│   │   │   │   │   │   │   └── PurchasingUserPreference.cs
│   │   │   │   │   │   └── Services/
│   │   │   │   │   │       └── PurchasingPreferenceService.cs
│   │   │   │   │   └── Quotations/
│   │   │   │   │       ├── Contracts/
│   │   │   │   │       │   └── PurchasingQuotationContracts.cs
│   │   │   │   │       ├── Controllers/
│   │   │   │   │       │   └── PurchasingQuotationsController.cs
│   │   │   │   │       ├── Models/
│   │   │   │   │       │   └── PurchasingQuotation.cs
│   │   │   │   │       └── Services/
│   │   │   │   │           └── PurchasingQuotationService.cs
│   │   │   │   ├── Supplier/
│   │   │   │   │   ├── Contracts/
│   │   │   │   │   │   ├── .gitkeep
│   │   │   │   │   │   └── SupplierContracts.cs
│   │   │   │   │   ├── Controllers/
│   │   │   │   │   │   ├── .gitkeep
│   │   │   │   │   │   └── SupplierController.cs
│   │   │   │   │   ├── Models/
│   │   │   │   │   │   ├── .gitkeep
│   │   │   │   │   │   └── SupplierModels.cs
│   │   │   │   │   ├── Services/
│   │   │   │   │   │   ├── .gitkeep
│   │   │   │   │   │   ├── SupplierDirectory.cs
│   │   │   │   │   │   └── SupplierPortalService.cs
│   │   │   │   │   └── README.md
│   │   │   │   └── Warehouse/
│   │   │   │       ├── Contracts/
│   │   │   │       │   ├── WarehouseContracts.cs
│   │   │   │       │   └── WarehouseWorkflowContracts.cs
│   │   │   │       ├── Domain/
│   │   │   │       │   ├── WarehouseEntities.cs
│   │   │   │       │   └── WarehouseWorkflowEntities.cs
│   │   │   │       ├── Kpi/
│   │   │   │       │   ├── Contracts/
│   │   │   │       │   │   └── .gitkeep
│   │   │   │       │   ├── Controllers/
│   │   │   │       │   │   └── WarehouseKpiController.cs
│   │   │   │       │   ├── Models/
│   │   │   │       │   │   └── KpiModels.cs
│   │   │   │       │   ├── Services/
│   │   │   │       │   │   └── WarehouseKpiCalculationService.cs
│   │   │   │       │   └── WarehouseLiveKpiService.cs
│   │   │   │       ├── WarehouseOperationsController.cs
│   │   │   │       ├── WarehouseWorkflowsController.cs
│   │   │   │       ├── WarehouseWorkflowSeeder.cs
│   │   │   │       ├── WarehouseWorkflowService.cs
│   │   │   │       └── WarehouseWorkspaceService.cs
│   │   │   ├── Properties/
│   │   │   │   └── launchSettings.json
│   │   │   ├── Shared/
│   │   │   │   ├── Chat/
│   │   │   │   │   ├── Contracts/
│   │   │   │   │   │   └── ChatContracts.cs
│   │   │   │   │   ├── Controllers/
│   │   │   │   │   │   └── ChatController.cs
│   │   │   │   │   ├── Models/
│   │   │   │   │   │   └── ChatEntities.cs
│   │   │   │   │   └── Services/
│   │   │   │   │       └── ChatService.cs
│   │   │   │   └── Email/
│   │   │   │       ├── AuthenticationEmailTemplateBuilder.cs
│   │   │   │       ├── EmailOutboxDeliveryWorker.cs
│   │   │   │       └── EmailOutboxMessage.cs
│   │   │   ├── appsettings.Development.json
│   │   │   ├── appsettings.json
│   │   │   ├── Aurevix.Api.csproj
│   │   │   └── Program.cs
│   │   └── Aurevix.Api.Tests/
│   │       ├── .gitkeep
│   │       ├── AccountSecurityTests.cs
│   │       ├── AdminAccountSettingsTests.cs
│   │       ├── AdminDashboardTests.cs
│   │       ├── AdminMasterDataTests.cs
│   │       ├── AdminUserManagementIntegrationTests.cs
│   │       ├── Aurevix.Api.Tests.csproj
│   │       ├── AuthenticationAuditTests.cs
│   │       ├── AuthenticationEmailTemplateBuilderTests.cs
│   │       ├── AuthenticationFactory.cs
│   │       ├── AuthenticationTests.cs
│   │       ├── BranchManagerEmploymentTests.cs
│   │       ├── BranchManagerPasswordChangeTests.cs
│   │       ├── BranchWorkspaceTests.cs
│   │       ├── DatabaseConnectionSelectorTests.cs
│   │       ├── DevAdminPasswordResetTests.cs
│   │       ├── DevExistingUserPasswordResetTests.cs
│   │       ├── FrameworkUpgradeTests.cs
│   │       ├── PasswordResetEnvironmentCollection.cs
│   │       ├── PrivateChatTests.cs
│   │       ├── PurchasingBrowserTests.cs
│   │       ├── PurchasingEmailNotificationTests.cs
│   │       ├── PurchasingOrderTests.cs
│   │       ├── PurchasingPreferencesTests.cs
│   │       ├── PurchasingQuotationTests.cs
│   │       ├── PurchasingWarehouseReceiptTests.cs
│   │       ├── SmtpEmailSenderTests.cs
│   │       ├── SupplierPortalTests.cs
│   │       ├── WarehouseManagerRealModeTests.cs
│   │       ├── WarehousePhase1Tests.cs
│   │       ├── WarehouseStaffRealModeTests.cs
│   │       └── WarehouseWorkflowsTests.cs
│   └── frontend/
│       ├── .vercel/
│       │   ├── project.json
│       │   └── README.txt
│       ├── public/
│       │   ├── branch-assets/
│       │   │   ├── alert.svg
│       │   │   ├── branch-shield.svg
│       │   │   ├── calendar.svg
│       │   │   ├── clock.svg
│       │   │   ├── exceptions.svg
│       │   │   ├── location.svg
│       │   │   ├── low-stock.svg
│       │   │   ├── manager.svg
│       │   │   ├── out-stock.svg
│       │   │   ├── pending.svg
│       │   │   ├── phone.svg
│       │   │   ├── products.svg
│       │   │   ├── replenish.svg
│       │   │   ├── requests.svg
│       │   │   ├── staff.svg
│       │   │   └── writeoff.svg
│       │   ├── branch-notifications/
│       │   │   ├── all-clear-dark.svg
│       │   │   ├── all-clear-light.svg
│       │   │   ├── expiry-dark.svg
│       │   │   ├── expiry-light.svg
│       │   │   ├── request-dark.svg
│       │   │   ├── request-light.svg
│       │   │   ├── stock-dark.svg
│       │   │   ├── stock-light.svg
│       │   │   ├── trash-dark.svg
│       │   │   └── trash-light.svg
│       │   ├── figma/
│       │   │   ├── branch/
│       │   │   │   └── popups/
│       │   │   │       ├── account-lock.svg
│       │   │   │       └── success-check.svg
│       │   │   └── branch-staff/
│       │   │       └── notifications/
│       │   │           ├── all-clear-dark.svg
│       │   │           └── all-clear-light.svg
│       │   ├── figma-assets/
│       │   │   ├── admin/
│       │   │   │   ├── access/
│       │   │   │   │   ├── 14668.svg
│       │   │   │   │   ├── 288c6.svg
│       │   │   │   │   ├── 34b54.svg
│       │   │   │   │   ├── 35215.svg
│       │   │   │   │   ├── 44dde.svg
│       │   │   │   │   ├── 4f047.svg
│       │   │   │   │   ├── 599db.svg
│       │   │   │   │   ├── 5a297.svg
│       │   │   │   │   ├── 62334.svg
│       │   │   │   │   ├── 7067d.svg
│       │   │   │   │   ├── 81dfb.svg
│       │   │   │   │   ├── 88de5.svg
│       │   │   │   │   ├── 938d0.svg
│       │   │   │   │   ├── a30c0.svg
│       │   │   │   │   ├── a5432.svg
│       │   │   │   │   ├── a5c42.svg
│       │   │   │   │   ├── abb91.svg
│       │   │   │   │   ├── ae3d0.svg
│       │   │   │   │   ├── b4363.svg
│       │   │   │   │   ├── b8486.svg
│       │   │   │   │   ├── bb917.svg
│       │   │   │   │   ├── bbfd8.svg
│       │   │   │   │   ├── d8e29.svg
│       │   │   │   │   ├── df154.svg
│       │   │   │   │   ├── e18a4.svg
│       │   │   │   │   └── f1835.svg
│       │   │   │   ├── audit/
│       │   │   │   │   ├── 31571.svg
│       │   │   │   │   ├── 41b3c.svg
│       │   │   │   │   ├── 7404f.svg
│       │   │   │   │   ├── ae11a.svg
│       │   │   │   │   ├── d54f4.svg
│       │   │   │   │   └── fa991.svg
│       │   │   │   ├── locations/
│       │   │   │   │   ├── 1b9b6.svg
│       │   │   │   │   ├── 20c72.svg
│       │   │   │   │   ├── 229a0.svg
│       │   │   │   │   ├── 6c73b.svg
│       │   │   │   │   ├── 97898.svg
│       │   │   │   │   ├── b52b5.svg
│       │   │   │   │   ├── b7cdf.svg
│       │   │   │   │   ├── dcabd.svg
│       │   │   │   │   ├── e9542.svg
│       │   │   │   │   └── ff3a8.svg
│       │   │   │   ├── products/
│       │   │   │   │   ├── 08cca.svg
│       │   │   │   │   ├── 30a81.svg
│       │   │   │   │   ├── 5c3a9.svg
│       │   │   │   │   ├── a13df.svg
│       │   │   │   │   ├── b7089.svg
│       │   │   │   │   ├── ea1c6.svg
│       │   │   │   │   └── ee76d.svg
│       │   │   │   ├── references/
│       │   │   │   │   ├── 384cb.svg
│       │   │   │   │   ├── 445a3.svg
│       │   │   │   │   ├── 46fea.svg
│       │   │   │   │   ├── 611de.svg
│       │   │   │   │   ├── 6c73b.svg
│       │   │   │   │   ├── 6fee8.svg
│       │   │   │   │   ├── 9b563.svg
│       │   │   │   │   ├── b4568.svg
│       │   │   │   │   ├── b6273.svg
│       │   │   │   │   ├── c1d39.svg
│       │   │   │   │   ├── cc03b.svg
│       │   │   │   │   ├── dcabd.svg
│       │   │   │   │   ├── e9542.svg
│       │   │   │   │   └── ff3a8.svg
│       │   │   │   ├── reports/
│       │   │   │   │   ├── 1adcc.svg
│       │   │   │   │   ├── 7b471.svg
│       │   │   │   │   ├── a267d.svg
│       │   │   │   │   ├── b4776.svg
│       │   │   │   │   ├── d05af.svg
│       │   │   │   │   └── e29b0.svg
│       │   │   │   ├── settings/
│       │   │   │   │   ├── 0c989.svg
│       │   │   │   │   ├── 19a03.svg
│       │   │   │   │   ├── 22b1c.svg
│       │   │   │   │   ├── 35134.svg
│       │   │   │   │   ├── 43f7d.svg
│       │   │   │   │   ├── 7e359.svg
│       │   │   │   │   ├── 9c3c0.svg
│       │   │   │   │   ├── ab479.svg
│       │   │   │   │   ├── bad16.svg
│       │   │   │   │   ├── c0c36.svg
│       │   │   │   │   ├── d54f8.svg
│       │   │   │   │   ├── d86ce.svg
│       │   │   │   │   ├── e553a.svg
│       │   │   │   │   └── fa738.svg
│       │   │   │   ├── 0dc50.svg
│       │   │   │   ├── 11309.svg
│       │   │   │   ├── 13043.svg
│       │   │   │   ├── 1a2bf.svg
│       │   │   │   ├── 2542f.svg
│       │   │   │   ├── 254bc.svg
│       │   │   │   ├── 28ec2.svg
│       │   │   │   ├── 39902.svg
│       │   │   │   ├── 3e5fc.svg
│       │   │   │   ├── 4a2bb.svg
│       │   │   │   ├── 5bc4c.svg
│       │   │   │   ├── 5db8a.svg
│       │   │   │   ├── 5fe58.svg
│       │   │   │   ├── 6182e.svg
│       │   │   │   ├── 619f4.svg
│       │   │   │   ├── 638c5.svg
│       │   │   │   ├── 686a8.svg
│       │   │   │   ├── 6d001.svg
│       │   │   │   ├── 70a35.svg
│       │   │   │   ├── 72346.svg
│       │   │   │   ├── 74765.svg
│       │   │   │   ├── 76301.svg
│       │   │   │   ├── 7cc1c.svg
│       │   │   │   ├── 8b179.svg
│       │   │   │   ├── 9ce3e.svg
│       │   │   │   ├── ab06a.svg
│       │   │   │   ├── b7741.svg
│       │   │   │   ├── bb93f.svg
│       │   │   │   ├── ca120.svg
│       │   │   │   ├── cae9d.svg
│       │   │   │   ├── d91d2.svg
│       │   │   │   ├── e0b1b.svg
│       │   │   │   ├── f2608.svg
│       │   │   │   ├── f5d21.svg
│       │   │   │   └── fe343.svg
│       │   │   ├── warehouse/
│       │   │   │   ├── alert-adj.svg
│       │   │   │   ├── alert-fragile.svg
│       │   │   │   ├── alert-po.svg
│       │   │   │   ├── alert-variance.svg
│       │   │   │   ├── banner-shield.svg
│       │   │   │   ├── banner-shield-mark.svg
│       │   │   │   ├── kpi-low-stock.svg
│       │   │   │   ├── kpi-out-stock.svg
│       │   │   │   ├── kpi-pending-req.svg
│       │   │   │   ├── kpi-total-skus.svg
│       │   │   │   ├── metric-accuracy.svg
│       │   │   │   ├── metric-branches.svg
│       │   │   │   └── metric-movements.svg
│       │   │   ├── arrow.svg
│       │   │   ├── building.svg
│       │   │   ├── download-assets.sh
│       │   │   ├── eye.svg
│       │   │   ├── lock.svg
│       │   │   ├── login-dark-arrow.svg
│       │   │   ├── login-dark-building.svg
│       │   │   ├── login-dark-lock.svg
│       │   │   ├── login-dark-package.svg
│       │   │   ├── login-dark-shield.svg
│       │   │   ├── login-dark-user.svg
│       │   │   ├── login-eye.svg
│       │   │   ├── login-lock.svg
│       │   │   ├── login-mobile-shield.svg
│       │   │   ├── login-user.svg
│       │   │   ├── package.svg
│       │   │   ├── security-illustration.svg
│       │   │   ├── shield.svg
│       │   │   ├── supplier-tea-leaf.svg
│       │   │   └── user.svg
│       │   ├── fonts/
│       │   │   └── Inter-OFL.txt
│       │   ├── favicon.svg
│       │   └── icons.svg
│       ├── src/
│       │   ├── app/
│       │   │   ├── .gitkeep
│       │   │   ├── config.ts
│       │   │   ├── managerPreview.ts
│       │   │   └── services.ts
│       │   ├── assets/
│       │   │   ├── react.svg
│       │   │   └── vite.svg
│       │   ├── components/
│       │   │   ├── dashboard/
│       │   │   │   ├── dashboard-ui.css
│       │   │   │   └── DashboardUI.tsx
│       │   │   ├── .gitkeep
│       │   │   ├── DemoBanner.tsx
│       │   │   └── forgot-password.css
│       │   ├── layouts/
│       │   │   ├── .gitkeep
│       │   │   ├── dashboard-layout.css
│       │   │   └── DashboardLayout.tsx
│       │   ├── modules/
│       │   │   ├── admin/
│       │   │   │   ├── assets/
│       │   │   │   │   ├── accessAssets.ts
│       │   │   │   │   ├── assets.ts
│       │   │   │   │   ├── auditAssets.ts
│       │   │   │   │   ├── locationAssets.ts
│       │   │   │   │   ├── productAssets.ts
│       │   │   │   │   ├── referenceAssets.ts
│       │   │   │   │   ├── reportAssets.ts
│       │   │   │   │   └── settingsAssets.ts
│       │   │   │   ├── chat/
│       │   │   │   │   ├── tests/
│       │   │   │   │   │   └── chatFixture.tsx
│       │   │   │   │   ├── AdminPrivateChat.tsx
│       │   │   │   │   ├── data.ts
│       │   │   │   │   ├── privateChat.css
│       │   │   │   │   ├── service.ts
│       │   │   │   │   ├── SharedAdminChat.tsx
│       │   │   │   │   ├── StartPrivateChat.tsx
│       │   │   │   │   ├── types.ts
│       │   │   │   │   └── utils.ts
│       │   │   │   ├── components/
│       │   │   │   │   ├── AccessUI.tsx
│       │   │   │   │   ├── AccountForm.tsx
│       │   │   │   │   ├── AdminChrome.tsx
│       │   │   │   │   ├── AdminIcon.tsx
│       │   │   │   │   ├── AdminInsights.tsx
│       │   │   │   │   ├── AuditRecordDetails.tsx
│       │   │   │   │   ├── InventoryMovement.tsx
│       │   │   │   │   ├── LocationDialogs.tsx
│       │   │   │   │   ├── LocationForm.tsx
│       │   │   │   │   ├── ProductCatalogPanels.tsx
│       │   │   │   │   ├── ProductFilters.tsx
│       │   │   │   │   ├── ProductForm.tsx
│       │   │   │   │   ├── ReferenceDialogs.tsx
│       │   │   │   │   ├── ReferenceForm.tsx
│       │   │   │   │   ├── ReportCharts.tsx
│       │   │   │   │   ├── ReportDialogs.tsx
│       │   │   │   │   ├── RoleAccessForm.tsx
│       │   │   │   │   └── SettingsDialogs.tsx
│       │   │   │   ├── data/
│       │   │   │   │   └── mocks/
│       │   │   │   │       ├── accessData.ts
│       │   │   │   │       ├── auditData.ts
│       │   │   │   │       ├── dashboardData.ts
│       │   │   │   │       ├── locationData.ts
│       │   │   │   │       ├── productData.ts
│       │   │   │   │       ├── reportData.ts
│       │   │   │   │       └── settingsData.ts
│       │   │   │   ├── hooks/
│       │   │   │   │   └── useAdminAppearance.ts
│       │   │   │   ├── pages/
│       │   │   │   │   ├── AdminAccessWorkspace.tsx
│       │   │   │   │   ├── AdminAccountSettings.tsx
│       │   │   │   │   ├── AdminAuditLogs.tsx
│       │   │   │   │   ├── AdminDashboard.tsx
│       │   │   │   │   ├── AdminLocations.tsx
│       │   │   │   │   ├── AdminProductCatalog.tsx
│       │   │   │   │   ├── AdminReferences.tsx
│       │   │   │   │   ├── AdminReports.tsx
│       │   │   │   │   ├── RolesPermissionsPage.tsx
│       │   │   │   │   └── UserAccountsPage.tsx
│       │   │   │   ├── services/
│       │   │   │   │   ├── adminAccessService.ts
│       │   │   │   │   ├── adminAuditService.ts
│       │   │   │   │   ├── adminDashboardService.ts
│       │   │   │   │   ├── adminLocationService.ts
│       │   │   │   │   ├── adminProductService.ts
│       │   │   │   │   ├── adminReportService.ts
│       │   │   │   │   └── adminSettingsService.ts
│       │   │   │   ├── styles/
│       │   │   │   │   ├── access.css
│       │   │   │   │   ├── admin.css
│       │   │   │   │   ├── audit.css
│       │   │   │   │   ├── locations.css
│       │   │   │   │   ├── products.css
│       │   │   │   │   ├── references.css
│       │   │   │   │   ├── reports.css
│       │   │   │   │   └── settings.css
│       │   │   │   ├── tests/
│       │   │   │   │   └── .gitkeep
│       │   │   │   ├── types/
│       │   │   │   │   ├── accessTypes.ts
│       │   │   │   │   ├── auditTypes.ts
│       │   │   │   │   ├── locationTypes.ts
│       │   │   │   │   ├── productTypes.ts
│       │   │   │   │   ├── referenceTypes.ts
│       │   │   │   │   ├── reportTypes.ts
│       │   │   │   │   ├── settingsTypes.ts
│       │   │   │   │   └── types.ts
│       │   │   │   ├── utils/
│       │   │   │   │   ├── access.ts
│       │   │   │   │   ├── appearancePreference.ts
│       │   │   │   │   ├── audit.ts
│       │   │   │   │   ├── locations.ts
│       │   │   │   │   ├── products.ts
│       │   │   │   │   ├── references.ts
│       │   │   │   │   ├── reports.ts
│       │   │   │   │   └── settings.ts
│       │   │   │   ├── index.ts
│       │   │   │   └── README.md
│       │   │   ├── branch/
│       │   │   │   ├── assets/
│       │   │   │   │   └── .gitkeep
│       │   │   │   ├── components/
│       │   │   │   │   ├── BranchBanner.tsx
│       │   │   │   │   ├── BranchHeader.tsx
│       │   │   │   │   ├── BranchHomeIcon.tsx
│       │   │   │   │   ├── BranchIcon.tsx
│       │   │   │   │   ├── BranchInfoCard.tsx
│       │   │   │   │   ├── branchNavigation.ts
│       │   │   │   │   ├── BranchNotifications.tsx
│       │   │   │   │   ├── BranchOverview.tsx
│       │   │   │   │   ├── BranchPopup.tsx
│       │   │   │   │   ├── branchPopupEvents.ts
│       │   │   │   │   ├── branchPopupTypes.ts
│       │   │   │   │   ├── BranchSidebar.tsx
│       │   │   │   │   └── InventoryTrendChart.tsx
│       │   │   │   ├── data/
│       │   │   │   │   ├── branchDemoStore.ts
│       │   │   │   │   ├── demoBranch.ts
│       │   │   │   │   ├── portalData.ts
│       │   │   │   │   └── portalStore.tsx
│       │   │   │   ├── pages/
│       │   │   │   │   ├── ChatPage.tsx
│       │   │   │   │   ├── ExceptionsPage.tsx
│       │   │   │   │   ├── HistoryPage.tsx
│       │   │   │   │   ├── HomePage.tsx
│       │   │   │   │   ├── InventoryPage.tsx
│       │   │   │   │   ├── ProfilePage.tsx
│       │   │   │   │   ├── ReportsPage.tsx
│       │   │   │   │   ├── RequestsPage.tsx
│       │   │   │   │   ├── SettingsPage.tsx
│       │   │   │   │   ├── Shared.tsx
│       │   │   │   │   └── StaffDetailsPage.tsx
│       │   │   │   ├── real/
│       │   │   │   │   ├── preview/
│       │   │   │   │   │   ├── fulfilment.ts
│       │   │   │   │   │   └── ManagerPreview.tsx
│       │   │   │   │   ├── ActivityHistory.tsx
│       │   │   │   │   ├── branchApi.ts
│       │   │   │   │   ├── BranchChat.tsx
│       │   │   │   │   ├── BranchWorkflow.tsx
│       │   │   │   │   ├── BranchWorkspace.tsx
│       │   │   │   │   ├── CameraScan.tsx
│       │   │   │   │   ├── ManagerDialog.tsx
│       │   │   │   │   ├── managerEmployment.ts
│       │   │   │   │   ├── ManagerEmploymentSection.tsx
│       │   │   │   │   ├── ManagerNotifications.tsx
│       │   │   │   │   ├── managerRecords.ts
│       │   │   │   │   ├── passwordPolicy.ts
│       │   │   │   │   ├── PasswordSettings.tsx
│       │   │   │   │   ├── PersonalProfile.tsx
│       │   │   │   │   ├── RealBranchSettings.tsx
│       │   │   │   │   ├── RealManagerExceptions.tsx
│       │   │   │   │   ├── RealManagerHistory.tsx
│       │   │   │   │   ├── RealManagerRequests.tsx
│       │   │   │   │   ├── RealManagerStaffDetails.tsx
│       │   │   │   │   ├── RealStaffScan.tsx
│       │   │   │   │   └── WarehouseRequest.tsx
│       │   │   │   ├── services/
│       │   │   │   │   └── .gitkeep
│       │   │   │   ├── styles/
│       │   │   │   │   ├── branch.css
│       │   │   │   │   ├── branch-notifications.css
│       │   │   │   │   ├── branch-popups.css
│       │   │   │   │   ├── home.css
│       │   │   │   │   ├── inventory.css
│       │   │   │   │   ├── portal-pages.css
│       │   │   │   │   └── real.css
│       │   │   │   ├── tests/
│       │   │   │   │   └── .gitkeep
│       │   │   │   ├── types/
│       │   │   │   │   └── .gitkeep
│       │   │   │   ├── BranchManagerModule.tsx
│       │   │   │   └── index.ts
│       │   │   ├── branch-staff/
│       │   │   │   ├── assets/
│       │   │   │   │   └── .gitkeep
│       │   │   │   ├── components/
│       │   │   │   │   ├── StaffChrome.tsx
│       │   │   │   │   └── StaffNotifications.tsx
│       │   │   │   ├── data/
│       │   │   │   │   ├── staffDemo.tsx
│       │   │   │   │   └── staffStore.ts
│       │   │   │   ├── pages/
│       │   │   │   │   ├── Chat.tsx
│       │   │   │   │   ├── Exceptions.tsx
│       │   │   │   │   ├── Home.tsx
│       │   │   │   │   ├── Profile.tsx
│       │   │   │   │   ├── Requests.tsx
│       │   │   │   │   ├── Scan.tsx
│       │   │   │   │   └── Settings.tsx
│       │   │   │   ├── services/
│       │   │   │   │   └── .gitkeep
│       │   │   │   ├── styles/
│       │   │   │   │   ├── staff.css
│       │   │   │   │   └── staff-notifications.css
│       │   │   │   ├── tests/
│       │   │   │   │   └── .gitkeep
│       │   │   │   ├── types/
│       │   │   │   │   └── staffTypes.ts
│       │   │   │   ├── BranchStaffModule.tsx
│       │   │   │   └── index.ts
│       │   │   ├── purchasing/
│       │   │   │   ├── account/
│       │   │   │   │   ├── account.css
│       │   │   │   │   ├── AccountPages.tsx
│       │   │   │   │   ├── AccountWorkspace.tsx
│       │   │   │   │   ├── model.ts
│       │   │   │   │   └── service.ts
│       │   │   │   ├── assets/
│       │   │   │   │   ├── dark-alerts.svg
│       │   │   │   │   ├── dark-avatar.svg
│       │   │   │   │   ├── dark-bell.svg
│       │   │   │   │   ├── dark-chat.svg
│       │   │   │   │   ├── dark-chevron.svg
│       │   │   │   │   ├── dark-create.svg
│       │   │   │   │   ├── dark-delivery-invoice.svg
│       │   │   │   │   ├── dark-delivery-navigation.svg
│       │   │   │   │   ├── dark-delivery-orders.svg
│       │   │   │   │   ├── dark-delivery-received.svg
│       │   │   │   │   ├── dark-delivery-shield.svg
│       │   │   │   │   ├── dark-delivery-transit.svg
│       │   │   │   │   ├── dark-delivery-truck.svg
│       │   │   │   │   ├── dark-logout.svg
│       │   │   │   │   ├── dark-orders.svg
│       │   │   │   │   ├── dark-profile.svg
│       │   │   │   │   ├── dark-proposals.svg
│       │   │   │   │   ├── dark-reports.svg
│       │   │   │   │   ├── dark-search.svg
│       │   │   │   │   ├── dark-settings.svg
│       │   │   │   │   ├── dark-settings-profile-inactive.svg
│       │   │   │   │   ├── dark-settings-security-active.svg
│       │   │   │   │   ├── dark-suppliers.svg
│       │   │   │   │   ├── dark-theme.svg
│       │   │   │   │   ├── light-alerts.svg
│       │   │   │   │   ├── light-avatar.svg
│       │   │   │   │   ├── light-bell.svg
│       │   │   │   │   ├── light-chat.svg
│       │   │   │   │   ├── light-chevron.svg
│       │   │   │   │   ├── light-create.svg
│       │   │   │   │   ├── light-delivery-invoice.svg
│       │   │   │   │   ├── light-delivery-navigation.svg
│       │   │   │   │   ├── light-delivery-orders.svg
│       │   │   │   │   ├── light-delivery-received.svg
│       │   │   │   │   ├── light-delivery-shield.svg
│       │   │   │   │   ├── light-delivery-transit.svg
│       │   │   │   │   ├── light-delivery-truck.svg
│       │   │   │   │   ├── light-logout.svg
│       │   │   │   │   ├── light-orders.svg
│       │   │   │   │   ├── light-profile.svg
│       │   │   │   │   ├── light-proposals.svg
│       │   │   │   │   ├── light-reports.svg
│       │   │   │   │   ├── light-search.svg
│       │   │   │   │   ├── light-settings.svg
│       │   │   │   │   ├── light-settings-profile-inactive.svg
│       │   │   │   │   ├── light-settings-security-active.svg
│       │   │   │   │   ├── light-suppliers.svg
│       │   │   │   │   ├── light-theme.svg
│       │   │   │   │   ├── mobile-dark-alerts.svg
│       │   │   │   │   ├── mobile-dark-bell.svg
│       │   │   │   │   ├── mobile-dark-file.svg
│       │   │   │   │   ├── mobile-dark-menu.svg
│       │   │   │   │   ├── mobile-dark-orders.svg
│       │   │   │   │   ├── mobile-dark-reports.svg
│       │   │   │   │   ├── mobile-light-alerts.svg
│       │   │   │   │   ├── mobile-light-bell.svg
│       │   │   │   │   ├── mobile-light-file.svg
│       │   │   │   │   ├── mobile-light-menu.svg
│       │   │   │   │   ├── mobile-light-orders.svg
│       │   │   │   │   └── mobile-light-reports.svg
│       │   │   │   ├── chat/
│       │   │   │   │   ├── fixtures.ts
│       │   │   │   │   ├── limits.ts
│       │   │   │   │   ├── polling.ts
│       │   │   │   │   ├── privateChat.css
│       │   │   │   │   ├── PrivateChatPage.tsx
│       │   │   │   │   ├── realService.ts
│       │   │   │   │   ├── service.ts
│       │   │   │   │   ├── SharedPrivateChatPage.tsx
│       │   │   │   │   └── types.ts
│       │   │   │   ├── components/
│       │   │   │   │   ├── FeedbackDialog.tsx
│       │   │   │   │   ├── FigmaIcon.tsx
│       │   │   │   │   ├── OrderFilters.tsx
│       │   │   │   │   ├── PurchaseOrderList.tsx
│       │   │   │   │   ├── PurchasingLayout.tsx
│       │   │   │   │   ├── purchasingNavigation.ts
│       │   │   │   │   ├── PurchasingWorkQueue.tsx
│       │   │   │   │   └── WorkspaceUI.tsx
│       │   │   │   ├── data/
│       │   │   │   │   └── mocks/
│       │   │   │   │       ├── dashboardData.ts
│       │   │   │   │       └── workspaceData.ts
│       │   │   │   ├── delivery/
│       │   │   │   │   ├── delivery.css
│       │   │   │   │   ├── DeliveryPreviews.tsx
│       │   │   │   │   ├── DeliveryTrackingPage.tsx
│       │   │   │   │   ├── fixtures.ts
│       │   │   │   │   ├── RealDeliveryReceiptsPage.tsx
│       │   │   │   │   ├── receiptErrors.ts
│       │   │   │   │   ├── service.ts
│       │   │   │   │   └── types.ts
│       │   │   │   ├── hooks/
│       │   │   │   │   └── useRealQuotations.ts
│       │   │   │   ├── pages/
│       │   │   │   │   ├── BranchRequests.tsx
│       │   │   │   │   ├── HistoryPage.tsx
│       │   │   │   │   ├── IssuedOrders.tsx
│       │   │   │   │   ├── LowStockPage.tsx
│       │   │   │   │   ├── OrderDetailsPage.tsx
│       │   │   │   │   ├── pageTypes.ts
│       │   │   │   │   ├── ProposalsPage.tsx
│       │   │   │   │   ├── PurchaseOrderEditor.tsx
│       │   │   │   │   ├── PurchasingDashboard.tsx
│       │   │   │   │   ├── RealDraftDashboard.tsx
│       │   │   │   │   ├── RealDraftHistoryPage.tsx
│       │   │   │   │   ├── RealDraftReportsPage.tsx
│       │   │   │   │   ├── RealFeatureUnavailable.tsx
│       │   │   │   │   ├── RealLowStockPage.tsx
│       │   │   │   │   ├── RealPurchasingPilot.tsx
│       │   │   │   │   ├── RealPurchasingPreferencesPage.tsx
│       │   │   │   │   ├── RealSupplierComparisonPage.tsx
│       │   │   │   │   ├── ReportsPage.tsx
│       │   │   │   │   └── SupplierComparisonPage.tsx
│       │   │   │   ├── services/
│       │   │   │   │   ├── purchasingService.ts
│       │   │   │   │   ├── realPurchasingService.ts
│       │   │   │   │   ├── realStockPositionService.ts
│       │   │   │   │   └── workspaceService.ts
│       │   │   │   ├── styles/
│       │   │   │   │   ├── purchasing.css
│       │   │   │   │   ├── real.css
│       │   │   │   │   └── workspace.css
│       │   │   │   ├── tests/
│       │   │   │   │   ├── chatFixture.tsx
│       │   │   │   │   ├── deliveryFixture.tsx
│       │   │   │   │   ├── fixture.tsx
│       │   │   │   │   └── workspaceFixture.tsx
│       │   │   │   ├── types/
│       │   │   │   │   ├── domain.ts
│       │   │   │   │   └── types.ts
│       │   │   │   ├── utils/
│       │   │   │   │   ├── dashboard.ts
│       │   │   │   │   ├── draftHistory.ts
│       │   │   │   │   ├── draftReports.ts
│       │   │   │   │   ├── drafts.ts
│       │   │   │   │   ├── quotationActivity.ts
│       │   │   │   │   ├── realDashboard.ts
│       │   │   │   │   ├── useCompactLayout.ts
│       │   │   │   │   └── workspace.ts
│       │   │   │   ├── index.ts
│       │   │   │   ├── PurchasingModule.tsx
│       │   │   │   └── README.md
│       │   │   ├── shared/
│       │   │   │   ├── chat/
│       │   │   │   │   ├── chat.css
│       │   │   │   │   ├── ChatPage.tsx
│       │   │   │   │   ├── ChatSession.tsx
│       │   │   │   │   ├── chatSessionContext.ts
│       │   │   │   │   ├── ChatUnreadBadge.tsx
│       │   │   │   │   ├── SharedPrivateChatPage.tsx
│       │   │   │   │   └── types.ts
│       │   │   │   ├── navigation/
│       │   │   │   │   ├── navigation.css
│       │   │   │   │   ├── PortalIcon.tsx
│       │   │   │   │   ├── SharedNotifications.tsx
│       │   │   │   │   ├── SharedSidebar.tsx
│       │   │   │   │   ├── SharedSupport.tsx
│       │   │   │   │   ├── SharedTopbar.tsx
│       │   │   │   │   └── usePortalPageSearch.ts
│       │   │   │   ├── profile/
│       │   │   │   │   ├── ProfilePage.tsx
│       │   │   │   │   ├── ReadOnlyDetailsGrid.tsx
│       │   │   │   │   └── types.ts
│       │   │   │   ├── settings/
│       │   │   │   │   ├── AppearanceOptions.tsx
│       │   │   │   │   ├── ChangePassword.tsx
│       │   │   │   │   ├── email-verification.css
│       │   │   │   │   ├── emailVerificationContext.ts
│       │   │   │   │   ├── EmailVerificationPanel.tsx
│       │   │   │   │   ├── passwordValidation.ts
│       │   │   │   │   ├── SettingsPage.tsx
│       │   │   │   │   ├── types.ts
│       │   │   │   │   └── usePersistedTheme.ts
│       │   │   │   ├── styles/
│       │   │   │   │   └── shared.css
│       │   │   │   └── index.ts
│       │   │   ├── supplier/
│       │   │   │   ├── assets/
│       │   │   │   │   └── .gitkeep
│       │   │   │   ├── components/
│       │   │   │   │   └── .gitkeep
│       │   │   │   ├── data/
│       │   │   │   │   └── .gitkeep
│       │   │   │   ├── pages/
│       │   │   │   │   ├── LiveAccount.tsx
│       │   │   │   │   ├── LiveOperations.tsx
│       │   │   │   │   ├── SupplierInbox.tsx
│       │   │   │   │   ├── SupplierPurchaseOrders.tsx
│       │   │   │   │   ├── SupplierRemainingPages.tsx
│       │   │   │   │   └── SupplierSharedPages.tsx
│       │   │   │   ├── services/
│       │   │   │   │   ├── .gitkeep
│       │   │   │   │   ├── presentation.ts
│       │   │   │   │   ├── supplierApi.ts
│       │   │   │   │   └── useSupplier.ts
│       │   │   │   ├── styles/
│       │   │   │   │   ├── supplier.css
│       │   │   │   │   ├── supplier-live.css
│       │   │   │   │   ├── supplier-purchase-orders.css
│       │   │   │   │   └── supplier-remaining-pages.css
│       │   │   │   ├── tests/
│       │   │   │   │   └── .gitkeep
│       │   │   │   ├── types/
│       │   │   │   │   ├── .gitkeep
│       │   │   │   │   └── portal.ts
│       │   │   │   ├── index.ts
│       │   │   │   └── SupplierModule.tsx
│       │   │   ├── warehouse/
│       │   │   │   ├── assets/
│       │   │   │   │   └── .gitkeep
│       │   │   │   ├── components/
│       │   │   │   │   ├── RequestFulfillmentManagement.tsx
│       │   │   │   │   ├── WarehouseBanner.tsx
│       │   │   │   │   ├── WarehouseHeader.tsx
│       │   │   │   │   ├── WarehouseIcons.tsx
│       │   │   │   │   ├── warehouseNav.ts
│       │   │   │   │   ├── WarehousePopups.tsx
│       │   │   │   │   └── WarehouseSidebar.tsx
│       │   │   │   ├── data/
│       │   │   │   │   ├── warehouseDemo.tsx
│       │   │   │   │   ├── WarehouseRealProvider.tsx
│       │   │   │   │   └── warehouseStore.ts
│       │   │   │   ├── kpi/
│       │   │   │   │   ├── kpiCalculator.ts
│       │   │   │   │   ├── kpiDataAdapters.ts
│       │   │   │   │   ├── kpiService.ts
│       │   │   │   │   └── kpiTypes.ts
│       │   │   │   ├── pages/
│       │   │   │   │   ├── AdjustmentsPage.tsx
│       │   │   │   │   ├── ChatPage.tsx
│       │   │   │   │   ├── ExceptionsPage.tsx
│       │   │   │   │   ├── HistoryPage.tsx
│       │   │   │   │   ├── HomePage.tsx
│       │   │   │   │   ├── InventoryPage.tsx
│       │   │   │   │   ├── KpiPage.tsx
│       │   │   │   │   ├── LocationsPage.tsx
│       │   │   │   │   ├── ProfilePage.tsx
│       │   │   │   │   ├── ReportsPage.tsx
│       │   │   │   │   ├── RequestsPage.tsx
│       │   │   │   │   ├── SettingsPage.tsx
│       │   │   │   │   ├── SopPage.tsx
│       │   │   │   │   └── StaffPage.tsx
│       │   │   │   ├── services/
│       │   │   │   │   └── .gitkeep
│       │   │   │   ├── styles/
│       │   │   │   │   └── warehouse-manager.css
│       │   │   │   ├── tests/
│       │   │   │   │   └── .gitkeep
│       │   │   │   ├── types/
│       │   │   │   │   └── .gitkeep
│       │   │   │   ├── utils/
│       │   │   │   │   └── warehouseExport.ts
│       │   │   │   ├── index.ts
│       │   │   │   └── WarehouseManagerModule.tsx
│       │   │   └── warehouse-staff/
│       │   │       ├── assets/
│       │   │       │   └── .gitkeep
│       │   │       ├── components/
│       │   │       │   ├── StaffOperations.tsx
│       │   │       │   ├── WarehouseStaffChrome.tsx
│       │   │       │   ├── WarehouseStaffIcons.tsx
│       │   │       │   └── WarehouseStaffPopups.tsx
│       │   │       ├── data/
│       │   │       │   ├── stockLookup.ts
│       │   │       │   ├── warehouseStaffDemo.tsx
│       │   │       │   ├── WarehouseStaffRealProvider.tsx
│       │   │       │   └── warehouseStaffStore.ts
│       │   │       ├── pages/
│       │   │       │   ├── Chat.tsx
│       │   │       │   ├── Exceptions.tsx
│       │   │       │   ├── Home.tsx
│       │   │       │   ├── Kpi.tsx
│       │   │       │   ├── Locations.tsx
│       │   │       │   ├── Profile.tsx
│       │   │       │   ├── Scan.tsx
│       │   │       │   ├── Settings.tsx
│       │   │       │   └── Sop.tsx
│       │   │       ├── services/
│       │   │       │   └── .gitkeep
│       │   │       ├── styles/
│       │   │       │   └── warehouseStaff.css
│       │   │       ├── tests/
│       │   │       │   └── .gitkeep
│       │   │       ├── types/
│       │   │       │   └── .gitkeep
│       │   │       ├── index.ts
│       │   │       └── WarehouseStaffModule.tsx
│       │   ├── services/
│       │   │   ├── api/
│       │   │   │   ├── authService.ts
│       │   │   │   └── warehouseService.ts
│       │   │   ├── mock/
│       │   │   │   ├── data/
│       │   │   │   │   └── demoUsers.ts
│       │   │   │   └── authService.ts
│       │   │   ├── .gitkeep
│       │   │   ├── auth.ts
│       │   │   └── passwordRecoveryService.ts
│       │   ├── shared/
│       │   │   └── auth/
│       │   │       ├── AccountSecurityPage.tsx
│       │   │       ├── PasswordFields.tsx
│       │   │       ├── passwordPolicy.ts
│       │   │       └── PasswordStrengthIndicator.tsx
│       │   ├── App.css
│       │   ├── App.tsx
│       │   ├── index.css
│       │   └── main.tsx
│       ├── tests/
│       │   ├── account-password-service.test.ts
│       │   ├── account-security.test.ts
│       │   ├── admin.test.ts
│       │   ├── admin-access.test.ts
│       │   ├── admin-audit.test.ts
│       │   ├── admin-chat.test.ts
│       │   ├── admin-locations.test.ts
│       │   ├── admin-products.test.ts
│       │   ├── admin-references.test.ts
│       │   ├── admin-reports.test.ts
│       │   ├── admin-settings.test.ts
│       │   ├── auth.test.ts
│       │   ├── branch-manager-employment.test.ts
│       │   ├── branch-manager-password.test.ts
│       │   ├── branch-manager-reconstruction.test.ts
│       │   ├── branch-real.test.ts
│       │   ├── branch-staff-shared.test.ts
│       │   ├── email-verification.test.ts
│       │   ├── password-change.fixture.html
│       │   ├── password-change.fixture.tsx
│       │   ├── project-structure.test.ts
│       │   ├── purchasing.test.ts
│       │   ├── purchasing-account.test.ts
│       │   ├── purchasing-chat.test.ts
│       │   ├── purchasing-chat-real.test.ts
│       │   ├── purchasing-delivery.test.ts
│       │   ├── purchasing-navigation.test.ts
│       │   ├── purchasing-real-stock.test.ts
│       │   ├── purchasing-workspace.test.ts
│       │   ├── shared-navigation.test.ts
│       │   ├── shared-portal.test.ts
│       │   ├── ssr-load-hook.ts
│       │   ├── supplier-real.test.ts
│       │   ├── warehouse-kpi.test.ts
│       │   ├── warehouse-manager-real.test.ts
│       │   └── warehouse-staff-real.test.ts
│       ├── .gitignore
│       ├── eslint.config.js
│       ├── index.html
│       ├── package.json
│       ├── package-lock.json
│       ├── README.md
│       ├── tsconfig.app.json
│       ├── tsconfig.json
│       ├── tsconfig.node.json
│       ├── tsconfig.tests.json
│       └── vite.config.ts
├── .gitignore
├── AGENTS.md
├── CODE_REVIEW_STUDY_REPORT.md
├── CODE_REVIEW_STUDY_REPORT_02_FRONTEND.md
├── CODE_REVIEW_STUDY_REPORT_02_FRONTEND_DETAILS.md
├── CODE_REVIEW_STUDY_REPORT_03_BACKEND.md
├── CODE_REVIEW_STUDY_REPORT_03_BACKEND_DETAILS.md
├── CODE_REVIEW_STUDY_REPORT_04_TESTS_DOCS.md
├── neon.ts
├── package.json
├── package-lock.json
├── README.md
└── skills-lock.json
```
<!-- COMPLETE_TREE_END -->

## 8. File-by-file index

The companion numbered appendices are part of this report. Each source entry records exact path, type, file responsibility, imports/dependencies, exported or public symbols where mechanically identifiable, and its connection to adjacent files. Deep dives above and in the appendices explain execution flow, data flow, validation, access checks and review questions for the principal entry points and workflows. Static stylesheet, asset, generated-migration designer and test-fixture entries are identified as such; they are not claimed to expose business APIs.

- [Appendix 02 — Frontend and Purchasing](CODE_REVIEW_STUDY_REPORT_02_FRONTEND.md)
- [Appendix 02A — Frontend and Purchasing detailed walkthrough](CODE_REVIEW_STUDY_REPORT_02_FRONTEND_DETAILS.md)
- [Appendix 03 — Backend, data and migrations](CODE_REVIEW_STUDY_REPORT_03_BACKEND.md)
- [Appendix 03A — Backend detailed walkthrough](CODE_REVIEW_STUDY_REPORT_03_BACKEND_DETAILS.md)
- [Appendix 04 — Tests, docs and configuration](CODE_REVIEW_STUDY_REPORT_04_TESTS_DOCS.md)

## 9. Beginner-friendly code-review questions and answers

1. **Why does a Real API request carry a bearer token?**  The backend uses it to identify the authenticated user. The backend must still validate the token, current session, role and record ownership; the token is not trusted just because the browser sent it.
2. **What is the difference between a controller and a service?**  A controller maps HTTP routes and converts results/errors to HTTP responses. A service holds reusable workflow/data rules and usually talks to EF Core through the database context.
3. **Why validate product and supplier IDs on the server if the UI has dropdowns?**  A caller can change an HTTP request. The server must confirm that submitted references exist, are active, and are allowed for that user.
4. **What does an EF migration prove?**  It is a versioned schema change. It does not prove the migration has been applied to a particular database.
5. **Why keep Demo and Real services separate?**  So fictional records cannot accidentally be presented or written as real transactions. Real adapters should fail visibly when an API is unavailable instead of returning fake success.
6. **Can a supplier shipment update increase warehouse stock?**  No. Shipment is supplier-reported evidence; Warehouse receiving is a separate, authorized operation that records accepted/rejected quantities and stock movements.
7. **Does saving a Purchasing Draft mean it is an approved purchase?**  No. Draft persistence does not imply approval, supplier issue, receipt, payment, or closure.
8. **Why use optimistic concurrency/revision numbers?**  They let the server detect that another save changed a record after the current user loaded it, avoiding a silent overwrite.
9. **What is the email outbox for?**  It stores a pending notification in the database so delivery can be retried independently. It improves reliability but cannot make external SMTP exactly-once in every crash scenario.
10. **What did this review verify by running?**  Nothing. Per instruction no tests/builds/migrations/dependency installs were run. Test file contents and historical test reports are evidence of intended/previous checks, not a passing result from this review.

## 10. Review boundaries

- Read source, configuration names/structure, tests and repository documentation only. No source files were modified.
- No builds, tests, migrations, installs, database connections, browser sessions, or container commands were executed.
- Secret files and values were excluded and never disclosed. Public demo fixture identifiers/passwords are not repeated in this report.
- Static inspection cannot establish runtime behavior, deployment configuration, database migration state, SMTP delivery, or whether a production account/role is provisioned.
- Pre-existing uncommitted Purchasing UI changes and the untracked `docs/reports/TEAM_DEVELOPMENT_COMPARISON.md` were left untouched. The report and companion files are the only files added for this analysis.
