# A03 Users & Roles Real Mode — Main Integration

This note records the reconciliation of the Admin user-management work from Phase 2 with the current `main` branch. It is an implementation record, not approval of the project's still-open fine-grained permission matrix.

## Branches and migration divergence

- Original implementation: `feature/admin-users-permissions-real-mode`, commit `ad0208d` (`feat(admin): integrate real-mode user management and persistent role settings`). That branch and commit were left unchanged.
- Integration base: `origin/main` at `351c04c` (PR #37: Branch Manager and Branch Staff Real Mode). Work is on `feature/admin-phase2-main-integration`, created from that commit.
- The old Phase 2 migration `20261208112813_AdminUserAssignmentsAndRolePermissions` was not in latest main and was not applied to the known persistent `aurevix_dev` database when its migration history was checked read-only. No shared or production environment was inspected, so deployment history there is unknown. Do not assume the old migration is globally unpublished.
- Main's migrations are canonical. The Phase 2 migration was not renamed, edited, or copied into this branch. Its two additive tables were regenerated as `20261213154758_IntegrateAdminUsersAndRolePermissions`, after all latest-main migrations.

Latest-main work already includes `BranchMembers`, `BranchManagerEmployment`, the Branch workspace, and `ApplicationUser.AccountSetup`. These are not equivalent to the old migration's user-location table. Branch membership is already the canonical Branch assignment and is also the parent of Branch Manager employment records. Creating a second Branch assignment would duplicate this relationship and risk disagreeing with Branch profile/employment data.

## API contracts

All routes below are on the existing Identity/JWT API. They require the existing `AdminAccess` policy and a currently valid server-side session. Responses are `no-store`. There is no second Admin login system.

| Method and route | Behavior |
| --- | --- |
| `GET /api/admin/users` | Returns database-backed Identity accounts with `id`, `fullName`, `username`, `workEmail`, `phoneNumber`, `role`, `accountStatus`, `emailVerified`, `locationId`, `locationName`, `locationType`, `concurrencyStamp`, and `setupRequired`. The existing array response shape is preserved. |
| `GET /api/admin/users/{id}` | Returns the same representation for one account. |
| `POST /api/admin/users` | Creates through `UserManager` and configured Identity password validation. Request: `fullName`, `username`, `workEmail`, optional `phoneNumber`, `role`, `temporaryPassword`, `confirmTemporaryPassword`, `accountStatus` (`Active` or `Inactive`), and optional `locationId`. Only the six non-Admin system roles are assignable. The response never includes a password. |
| `PUT /api/admin/users/{id}` | Updates `fullName`, `workEmail`, optional `phoneNumber`, `role`, `accountStatus`, and optional `locationId`. The frontend sends `expectedConcurrencyStamp`; stale supplied values receive `409 Conflict`. The API still accepts an omitted stamp for existing-client compatibility. Email changes reset confirmation/setup state as applicable and invalidate verification/recovery challenges. |
| `GET /api/admin/users/roles` | Returns the seven existing Identity roles, assignment eligibility, and the eight supported saved settings with revisions. Admin is visible but not assignable. |
| `PUT /api/admin/users/roles/{roleName}/permissions` | Persists exactly one setting for each of `userAccounts`, `productCatalog`, `purchaseOrders`, `branchInventory`, `stockRequests`, `stockAdjustments`, `warehouseTransfers`, and `reportsAudit`. Levels are unset (`null`), `No Access`, `View Only`, `Create & View`, or `Request Only`. Stale revisions receive `409 Conflict`. |

There is no separate status `PATCH` endpoint in this controller; status changes use the existing full `PUT` contract. Editing a target Admin account is forbidden by the current main-branch policy. Admin accounts are never provisioned by this API, so the last-active-Admin safeguard is not weakened.

## Account setup and provisioning

User creation continues to use Identity's password hasher, validators, normalized username/email and role manager. A provisioned account is `PasswordRequired`, has an unconfirmed email, and reports `setupRequired: true`. Creating an account does not send email. The account must complete the existing account-setup and email-verification flow; this controller does not bypass `RequireAccountSetup`, issue a JWT, or create a new provisioning/recovery flow. The Admin UI explicitly tells the operator to deliver the temporary password through a secure out-of-band channel.

Deactivation, role change, email change, and assignment change invalidate relevant verification codes and server sessions through the existing Identity/session transaction behavior. Full-name and phone-only edits do not change authentication state. Audit records include changed field names, not submitted values or credentials.

A09 supports these audit events through its existing `accounts` and `access` category filters. A05 changes appear as “Role permission settings changed”; account status, role, and location updates have distinct titles. Details expose whitelisted field names only.

## Assignment and authorization boundaries

- Branch Manager and Branch Staff assignments use `BranchMembers.LocationId`. Existing membership rows remain in place when a person changes to a non-Branch role because the row may anchor Branch profile or HR data. Branch workspace roster and recipient queries now require a current Branch role, so retained rows do not make former Branch users active workspace members.
- Warehouse Manager and Warehouse Staff assignments use the new `UserLocationAssignments` table and must point to an active `Warehouse` or `Storage` location. Other roles cannot receive a directory location assignment. A location is optional.
- These directory assignments are not complete row-level isolation. Branch/Warehouse data endpoints must continue to enforce their existing role and ownership rules.
- `RolePermissionSettings` is persistent A05 configuration only. Identity role policies remain authoritative. These values do not grant access to Admin, Purchasing, Supplier, Branch, or Warehouse APIs. No dynamic permission mapping or unapproved permission matrix was introduced.
- The existing Warehouse KPI controller explicitly lists Admin among its allowed roles. That pre-existing controller policy is unchanged and is not caused by A05 settings; the Warehouse owner/team should confirm that exception against the approved cross-module policy.
- The seven Identity roles are preserved: Admin, Branch Manager, Branch Staff, Purchasing Manager, Warehouse Manager, Warehouse Staff, and Supplier.

## Migration `20261213154758_IntegrateAdminUsersAndRolePermissions`

EF Core generated this migration, its designer metadata, and the updated model snapshot from the reconciled model. Its `Up` operations create only:

- `UserLocationAssignments`: `UserId` primary key and cascading user FK; `LocationId` restrictive FK and index; `AssignedAtUtc`.
- `RolePermissionSettings`: composite `(RoleId, PermissionKey)` primary key, cascading Identity role FK, nullable bounded `Level`, and integer `Revision` configured as a concurrency token.

It does not alter or drop any existing table, column, index, or data. It inserts no assignments or permission values for existing users. The old Phase 2 migration, the main migrations, and earlier designer files were not modified. The model snapshot contains both new entities, with no modeled changes expected after the new migration.

Migration order on this branch:

1. `20261022070211_InitialIdentity`
2. `20261127043020_AuthenticationSessions`
3. `20261128070000_AddAdminAccountFullName`
4. `20261129091412_AuthenticationAuditEvents`
5. `20261130202858_AdminProvisioningAndRecovery`
6. `20261203044912_AdminMasterData`
7. `20261204080609_PurchasingDraftOrders`
8. `20261204122613_PurchasingDraftRevisionHistory`
9. `20261204134651_PurchasingQuotationCapture`
10. `20261204150612_PurchasingUserPreferences`
11. `20261208192735_AddBranchWorkspace`
12. `20261210174814_AddBranchManagerEmployment`
13. `20261212063036_RequireAccountSetup`
14. `20261213154758_IntegrateAdminUsersAndRolePermissions`

Do not modify historical main migrations or manually edit `__EFMigrationsHistory`. Before a local/shared deployment, take and verify a database backup, inspect the generated SQL for the intended target, apply through the project's approved migration process, and verify the resulting migration history and Admin account. This integration task has not applied a migration to persistent `aurevix_dev`.

For a future approved local deployment, first confirm `AUREVIX_DATABASE_TARGET=local` and that the API's `ConnectionStrings:DefaultConnection` User Secret points only to the dedicated local development database. From the backend project, review the pending script before applying anything:

```powershell
dotnet ef migrations list
dotnet ef migrations script 20261212063036_RequireAccountSetup 20261213154758_IntegrateAdminUsersAndRolePermissions
```

Apply only after a timestamped backup has been restored successfully to a separate disposable database and the intended local target has been verified. Then run `dotnet ef database update` against that explicitly verified local target and query `__EFMigrationsHistory`. If any environment already contains `20261208112813_AdminUserAssignmentsAndRolePermissions`, stop and plan a history/data reconciliation with the database owner; do not apply this new migration as though the old tables were absent.

## Demo and Real Mode

- Demo mode keeps fictional users and role data in the existing session-local in-memory service. It makes no authentication or Admin account API requests, creates no JWT, and does not fall back to live data.
- Real mode loads only server-returned users, Identity roles, and active-location catalog data. It requires the current in-memory Real session and has no Demo-fixture fallback on errors.
- Real mode cannot add Identity roles. It can save A05 values for the seven fixed roles. Existing styling, theme, navigation, and Demo data behavior are retained.

## Validation and browser checklist

Validation completed on the integration branch:

- Backend build: passed, 0 errors. NuGet emitted `NU1900` because the environment cannot reach `api.nuget.org` for vulnerability-feed refresh; this did not block restore/build from the existing local package cache.
- Full backend suite: **169 passed, 0 failed, 0 skipped**. All **14 PostgreSQL tests executed** against a dedicated loopback-only PostgreSQL 16 container; each harness database was disposable. The harness database count was 0 before the container was removed.
- Migration path A (fresh): the fresh-database PostgreSQL tests applied the complete 14-migration chain and verified the final applied history/model.
- Migration path B (Phase 1 to latest main): the upgrade test began at `InitialIdentity`, advanced through `AdminMasterData`, seeded existing Identity/authentication/recovery and master-data records, then advanced through latest main. User, session, audit, recovery, location, and product records remained present.
- Migration path C (latest main to integration): that test paused at `RequireAccountSetup`, seeded Branch membership, Branch Manager employment, Branch stock and Purchasing order data, then applied the integration migration. Those records remained present; both new tables were empty for existing users/roles.
- `dotnet ef migrations has-pending-model-changes`: **no changes**. Generated SQL from `RequireAccountSetup` to the new migration contains only the two `CREATE TABLE` statements, three foreign keys, the location index, migration-history insert, and transaction. No `ALTER`, `DROP`, or data rewrite is present.
- Frontend: **211/211 tests passed**, test TypeScript check passed, scoped and full ESLint passed, and explicit Demo and Real production builds passed. Vite emitted the existing large-chunk warning (about 1.44 MB minified JavaScript); no bundle changes were made.
- Browser tests were **not run**. The previously documented Windows Chrome/Edge GPU-process access-denied failure remains the known blocker; this run did not redownload browsers, disable browser sandboxing, or claim browser validation.
- The persistent local database, volume, User Secrets, and Admin account were not migrated or modified. The root `package-lock.json` is unchanged.

Manual browser checks, using a disposable PostgreSQL database and temporary accounts:

1. In Real Mode, sign in as an Admin and verify A03 users, roles, and locations load from the API; confirm email/username are displayed consistently and no Demo rows appear.
2. Create a user and verify the account is marked for required first-login setup; confirm no provisioning email is sent. Test duplicate usernames/emails, incompatible/inactive locations, an Admin role request, and invalid password input.
3. Edit name, phone, email, role, status, and location. Verify a stale concurrency stamp is rejected, sensitive changes revoke the target's JWT, and the existing account-setup/recovery behavior remains intact.
4. Assign Branch roles to a Branch and Warehouse roles to an active Warehouse/Storage location. Verify former Branch-role users do not appear as current workspace roster/message recipients while preserved HR/profile rows remain intact.
5. Save an A05 value, reload it, then call Admin/Purchasing/Warehouse endpoints as a role that lacks their Identity policy. Confirm the saved display value did not grant access.
6. Inspect A09 for account, role, status, assignment, and permission changes. Confirm logs expose changed field names only, without passwords, bearer tokens, or changed field values.
7. Switch to Demo Mode and verify all visible accounts/role changes are fictional and no `/api` request is made. Repeat relevant forms and navigation in Light, Dark, and System themes and at narrow viewport widths.

The A05 matrix (TBD-03), meaning of each level, endpoint mapping, and complete branch/warehouse row-scope rules still need team approval before permission settings can become authorization rules.
