# AUREVIX project structure

This repository is a **single React SPA and a single ASP.NET Core modular API**. The seven application roles do not require seven copies of the same backend domain. Role-specific UI belongs in the frontend role module; shared business data and API behavior belong in the domain module that owns that data.

## Role-to-module map

| Application role | Frontend entry/module | Backend domain ownership |
|---|---|---|
| Admin | `src/frontend/src/modules/admin/` | `src/backend/Aurevix.Api/Modules/Admin/` plus cross-cutting `Auth/` |
| BranchManager | `src/frontend/src/modules/branch/` | `src/backend/Aurevix.Api/Modules/Branch/` |
| BranchStaff | `src/frontend/src/modules/branch-staff/` for Demo Mode; the shared Branch Real Mode workspace is in `src/frontend/src/modules/branch/real/` | `Modules/Branch/` (same branch membership, stock and activity domain as BranchManager) |
| PurchasingManager | `src/frontend/src/modules/purchasing/` | `src/backend/Aurevix.Api/Modules/Purchasing/` |
| WarehouseManager | `src/frontend/src/modules/warehouse/` | `src/backend/Aurevix.Api/Modules/Warehouse/` |
| WarehouseStaff | `src/frontend/src/modules/warehouse-staff/` | `Modules/Warehouse/` (shared warehouse domain; endpoint permissions still distinguish roles) |
| Supplier | `src/frontend/src/modules/supplier/` | `src/backend/Aurevix.Api/Modules/Supplier/` |

The rest of the frontend is shared by all roles:

| Folder in `src/frontend/src/` | Responsibility |
|---|---|
| `App.tsx` | Opens the login page or the portal that belongs to the role |
| `app/` | Login page, session (login, restore, expiry, logout), Demo/Real mode |
| `services/` | Login and account security, the warehouse API, reading of API errors |
| `shared/auth/` | Password rules, email rules and the account security page |
| `utils/` | Small helpers for dates, CSV files, search, focus and error text |

`src/frontend/src/modules/shared/` contains role-neutral presentation components and hooks. Role modules supply the data, authorized service adapters, and callbacks. Shared UI must not invent records, call a role's API directly, or grant access.

## Frontend role-module layout

Each role folder uses the same base categories where applicable:

```text
modules/
  admin/
  branch/
  branch-staff/
  purchasing/
  warehouse/
  warehouse-staff/
  supplier/
  shared/
```

Each role exposes a public `index.ts` entry point used by `App.tsx`. Import role entry points from outside the module; internal components should import their concrete dependencies to avoid barrel cycles.

The role modules use these standard folders:

| Folder | Responsibility |
|---|---|
| `components/` | Reusable UI pieces owned by that role/domain |
| `pages/` | Role pages and page-level compositions |
| `services/` | API adapters and role-owned service calls |
| `types/` | Role/domain TypeScript contracts |
| `styles/` | Role-level CSS; feature-specific styles may stay beside the feature |
| `data/` | Demo providers, stores and fixture collections |
| `assets/` | Typed asset maps and role-owned visual assets |
| `tests/` | Role-specific test fixtures and tests |

Optional `hooks/`, `utils/`, `chat/`, `delivery/`, `account/`, `real/`, and `mocks/` subfolders remain when they represent a real feature boundary. Do not create empty abstractions just to fill a folder. `real/` is retained where it clearly separates Real Mode adapters/workflows from Demo Mode data.

The shared presentation library lives separately:

```text
modules/shared/
  chat/
  navigation/
  profile/
  settings/
  styles/
```

The two staff modules use the shared `usePersistedTheme` hook, while each role retains its own storage key and theme callback.

## Backend modular-monolith layout

The backend is domain-oriented rather than a folder-per-role copy:

```text
Aurevix.Api/
  Auth/
    Configuration/
    Contracts/
    Controllers/
    Models/
    Services/
  Common/
    Validation/
  Data/
    Development/
    Migrations/
    Seeders/
  Modules/
    ModuleServices.cs
    Admin/
      Access/ Contracts/ Controllers/ Dashboard/ MasterData/ Services/ Validation/
    Branch/
      Contracts/ Controllers/ Development/ Models/ Rules/ Services/
    Purchasing/
      Notifications/ Opportunities/ Orders/ Preferences/ Quotations/
    Supplier/
      Contracts/ Controllers/ Models/ Rules/ Services/
    Warehouse/
      Contracts/ Controllers/ Domain/ Errors/ Kpi/ Rules/ Seeding/ Services/
  Shared/
    Chat/
    Email/
```

- `Auth/` is cross-cutting identity, sessions, verification and password recovery.
- `Data/` owns EF Core persistence, migrations, seeders and development-only utilities.
- `Modules/<Domain>/` owns domain endpoints and behavior. Controllers read the request, services change the data, and `Rules/` or `Validation/` classes hold business rules that can be tested without a database.
- `Modules/ModuleServices.cs` registers the services of all modules.
- Branch Manager and Branch Staff share `Modules/Branch/`; Warehouse Manager and Warehouse Staff share `Modules/Warehouse/`. Their authorization attributes/policies remain server-enforced.
- Purchasing capabilities are separated into Orders, Quotations, Preferences, Opportunities (shared low-stock requirements) and Notifications (email events).
- `Modules/Supplier/` owns the Supplier portal: offers, proposals, order responses, deliveries and invoices. Do not reuse another role's permissions there.
- EF migrations remain under `Data/Migrations/`; do not reorganize or rename migration IDs without a coordinated migration plan.

Controller and service file moves in this cleanup are organizational. Existing C# namespaces, route templates, DTOs, entity mappings and migration IDs are intentionally retained to avoid changing API or database behavior.

## Rules for future changes

1. Keep Demo Mode fixtures separate from Real Mode API adapters. Never fall back to Demo Mode after a Real Mode request fails.
2. Keep role-specific permissions in backend authorization and query filters; frontend navigation is not a security boundary.
3. Reuse `modules/shared/` for genuinely role-neutral presentation. Keep adapters and domain rules with the owning role/domain.
4. Do not duplicate Branch or Warehouse backend models/controllers for their Staff roles.
5. Add new endpoints only under the domain that owns the data and only against an agreed API contract.
6. Add EF migrations only for approved schema changes; never apply them to shared Neon/production databases as part of a folder refactor.
7. Preserve feature-specific styles or nested folders when they improve locality. Uniformity means predictable responsibility boundaries, not forcing every file into a flat directory.
