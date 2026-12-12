# Admin authentication Phase 1

Implemented on `feature/admin-authentication`, based on `e6cfda3`. This milestone extends the shared .NET 8 Identity/JWT API. It does not add a separate Admin login, refresh tokens, browser persistence, account-management CRUD, password recovery, a real Admin workspace, or an audit backend.

## API behavior

| Endpoint | Behavior |
| --- | --- |
| `POST /api/auth/login` | Existing `{ username, password }` request and successful `{ message, accessToken, expiresAtUtc, user: { id, username, roles } }` response are preserved. Username whitespace is trimmed; passwords are not trimmed. |
| `GET /api/auth/me` | Requires a valid JWT and server session. Returns the current database-backed `{ id, username, roles }`. |
| `POST /api/auth/logout` | Requires a valid session, revokes it persistently, and returns `204`. Replaying that JWT, including another logout request, returns `401`. Other sessions remain valid. |
| `GET /api/admin/access` | Minimal `AdminAccess` policy check: `204` for an active authenticated Admin, `403` for another authenticated role, `401` without a valid session. It returns no Admin business data. |

Unknown users, wrong passwords, inactive/locked accounts, MFA-enabled accounts, and accounts without roles receive the same `401` message. The previous distinct no-role `403` is intentionally removed to avoid account-state disclosure. Invalid request shapes/lengths still receive validation errors. MFA-enabled accounts cannot log in until a supported MFA flow exists.

Identity retains its existing hasher, password policy, five-attempt lockout, and fifteen-minute lockout duration. Unknown/ineligible accounts perform a dummy password verification to reduce an obvious timing difference; this is not a constant-time guarantee.

Login permits ten requests per minute per remote IP per API process, with no queue. Excess requests receive `429` and `Retry-After`. Client-supplied forwarding headers are not trusted. Production reverse-proxy trust configuration and multi-instance/edge limiting remain deployment work.

JWT validation requires HS256, the configured issuer/audience, a valid signature, and expiration. The existing thirty-minute lifetime and one-minute JWT clock skew remain. Session expiry is additionally checked against UTC with no grace period. Signing configuration fails closed if the key is missing/under 32 UTF-8 bytes or issuer/audience is blank. Production keys must be cryptographically random and supplied outside source control. No bearer token is saved by the authentication handler.

## Server sessions and invalidation

`AuthenticationSessionService` creates a cryptographically random 32-byte `sid` in each JWT. PostgreSQL stores only its SHA-256 digest, along with the user FK, hashed Identity security stamp, canonical role-set digest, UTC creation/expiry, and optional revocation timestamp. It stores neither the bearer token nor plaintext passwords/session identifiers.

Every bearer-authenticated request checks the session and current user. Revoked/expired sessions, inactive/deleted/locked users, enabled MFA, empty roles, changed security stamps, or changed role sets are rejected. The authorization principal's name and roles are rebuilt from the database. `AdminAccess` requires the current `Admin` role through this validated bearer scheme; Admin is not a substitute for any other module role.

The shared context revokes sessions when tracked Identity writes change passwords/security stamps, active state, MFA, username, lockout end, role assignments, or role names/deletion. User changes and revocation writes share the same `SaveChanges` transaction. Both asynchronous and synchronous saves are covered. A deactivate/reactivate or role remove/re-add does not restore an old session. Ordinary failed attempts below lockout and new logins do not revoke existing sessions.

Future account code must use tracked Identity/context operations. Bulk `ExecuteUpdate`/`ExecuteDelete`, raw SQL, external database writers, and detached updates can bypass original-value tracking; coordinate explicit revocation through `RevokeAllAsync` in the account operation's transaction. Current-state/fingerprint validation remains a second check, but it cannot reconstruct unobserved changes that were subsequently undone. Already-authorized requests in flight are not retroactively cancelled.

Unexpected backend failures return generic problem responses, not successful authentication or a demo fallback. Auth responses are marked no-store. No authentication audit events or session-cleanup job are added.

## Migration and deployment

New migration: `20261127043020_AuthenticationSessions` (plus generated designer and updated snapshot).

- Adds non-null `AspNetUsers.IsActive` with database default `true`, preserving existing accounts.
- Creates `AuthenticationSessions`, its cascading user FK, expiry index, and user/revocation index.
- Previous migrations are unchanged. No existing or production database was migrated during this task.

Apply the reviewed migration to the intended database before running the updated API, using the team's external connection/JWT configuration:

```powershell
dotnet ef database update --project src/backend/Aurevix.Api
```

An EF Core 8 tool and .NET/ASP.NET Core 8 runtime are required. Startup still does not automatically apply migrations. All pre-Phase-1 JWTs lack a server session and will require sign-in again after deployment.

The frontend implementation is intentionally unchanged: logout currently clears local React state and does not call the new API. Wiring server logout, expiration handling, and real Admin routing belongs to Phase 2. Demo authentication remains entirely separate.

## Verification on 27 November 2026

Baseline, before backend changes:

- Backend build passed with zero warnings/errors; no backend test project previously existed.
- Frontend configured-mode build passed with the existing chunk-size warning.
- Full frontend unit suite had the requested stale access-test username failure plus twelve pre-existing Admin chat failures. After selecting the current Admin fixture in the access test, the full suite has 125 passed / 12 failed out of 137. No Admin chat source/tests were changed.
- Full frontend lint reports 21 errors in untouched Branch, Branch Staff, Supplier, Warehouse, and Warehouse Staff files.

Final backend tests: **52 passed, 0 failed, 2 skipped (54 total)**. These use the real HTTP middleware, JWT cryptography, Identity stores, and SQLite relational databases; no fake authentication scheme is installed. Coverage includes configuration validation, login/failures, lockout, MFA, missing roles, malformed/missing/expired/wrong-algorithm tokens, session revocation/expiry, logout replay, account/role/password changes, all seven roles, multiple roles, Admin isolation, throttling, and database-outage failure behavior. The PostgreSQL model snapshot is also checked without connecting to a server.

The two live PostgreSQL tests are separately skipped unless `AUREVIX_TEST_POSTGRES_CONNECTION` is supplied. They create fresh randomly named `aurevix_auth_test_*` databases, apply real migrations, test login/logout/replay and upgrading populated Identity data, then drop only their generated databases. The supplied connection's database is never migrated or deleted; its user needs permission to create/drop test databases. Keep the connection secret outside source control and use a dedicated local/test server. SQLite results do not prove PostgreSQL runtime behavior. Docker was not running, and no live PostgreSQL tests were executed.

Commands from the repository root:

```powershell
dotnet build src/backend/Aurevix.Api.Tests/Aurevix.Api.Tests.csproj --nologo
dotnet test src/backend/Aurevix.Api.Tests/Aurevix.Api.Tests.csproj --no-restore --nologo
```

On this machine, ASP.NET Core 8 was missing globally. Microsoft's runtime installer placed version 8.0.34 under ignored `artifacts/dotnet8`; tests used `$env:DOTNET_ROOT_X64 = 'D:/Inventory/olgax-inventory/artifacts/dotnet8'`. No target-framework upgrade or authentication relaxation was made. Initial sandbox runs could not access Windows Data Protection/event logging; tests subsequently ran with approved access and unchanged security configuration.

Frontend checks from `src/frontend`:

```powershell
node --test tests/auth.test.ts tests/admin-access.test.ts tests/admin-settings.test.ts tests/admin-audit.test.ts
npx.cmd --no-install eslint src/App.tsx src/app src/services tests/admin-access.test.ts
$env:VITE_APP_MODE = 'demo'
npm.cmd run build -- --outDir ../../artifacts/frontend-demo
$env:VITE_APP_MODE = 'real'
npm.cmd run build -- --outDir ../../artifacts/frontend-real
```

Focused tests pass **37/37**, scoped lint passes, and both mode builds pass with the existing large-bundle warning. Existing `.env.local` is untouched. No browser regression suite was run. The untracked root `package-lock.json` is untouched (SHA-256 before/after: `1A393FEC22FB3940B6EB383E710CB316D2BC207ACD1D1D974B3A6882F8328888`).

## Phase 2

Run the live PostgreSQL tests and review/apply the migration in a coordinated environment. Integrate frontend server logout and expiry handling, then agree on real Admin routes and account contracts. Plan MFA challenge/enrollment, production Admin provisioning, session retention/cleanup, trusted proxy/rate-limit deployment, and audit capture separately. Fine-grained permissions, other modules' resources, refresh tokens, and recovery email remain out of scope.

## Final validation before commit

Revalidated on 27 November 2026 against the actual working tree and locally available `origin/main` at `e6cfda3` (also the current HEAD). No branch switch, fetch, merge, stage, commit, push, or existing-database migration was performed. The root lockfile remains untracked with the same SHA-256 recorded above. All changed application code is in shared backend authentication; no teammate feature implementation changed.

### Security and migration findings

No additional functional authentication bypass, post-logout replay, or implicit Admin grant to another role was found within the reviewed Phase 1 paths. Identity hashing and lockout remain in use; MFA-required accounts are rejected; JWTs require HS256 and validated issuer/audience/signature/lifetime. Session lookup, current account state, security stamp, and role-set checks gate authenticated access. Only a digest of the random session identifier is persisted. `AdminAccess` is applied to the access-check controller. The existing anonymous weather sample is unchanged; future business endpoints still require explicit authorization.

Concurrency limits remain: authentication is checked at the request boundary, so an already-authorized request can finish after another request revokes its session. Login and account mutation are not one globally serialized operation; a concurrent mutation can make an issued token unusable on its next validation. Neither behavior grants access to a request that starts with a revoked session. Tracked mutations revoke sessions persistently, but raw/bulk SQL, detached updates and external writers must explicitly coordinate revocation as described above. Multi-process throttling, trusted-proxy configuration, cleanup/retention, MFA challenges and audit capture remain deployment or later-phase work. Frontend logout is still local until Phase 2.

The migration is additive: a default-true active flag plus an empty session table with required user FK, cascading deletion, UTC expiry/revocation columns, and lookup/expiry indexes. Its designer and snapshot agree with the current PostgreSQL model, and previous migrations are unchanged. An idempotent PostgreSQL upgrade script was generated offline and inspected: it adds the column/table/indexes and migration-history row, with no destructive upgrade operations. Constant defaults preserve existing users as active; this rollout decision and schema locks still require team/deployment review. Rollback removes session history and the active flag. Live PostgreSQL safety is **not certified** by SQLite or script generation; the two live integration tests remain unexecuted. No existing database was touched.

### Direct regression comparison

An ignored source export was created with `git archive origin/main src/frontend`, without checking out another branch. Both trees used the same installed Node/ESLint dependencies. Test failures were compared by name; lint diagnostics were compared by relative file, line, column, rule, severity and full message after normalizing only checkout paths and line endings.

| Check | Exported origin/main | Phase 1 working tree |
| --- | --- | --- |
| Full frontend unit tests | 124 passed, 13 failed / 137 | 125 passed, 12 failed / 137 |
| Admin Chat failures | Same 12 failing tests | Same 12 failing tests |
| Full frontend lint | 21 errors | Identical 21 diagnostics |

No new frontend failure was introduced. The single fixed test is the demo invitation/access test that previously hardcoded `demo.nethmi`. Chat tests still construct that old Admin identity while the registered fixture uses the current username, so the service correctly rejects it. Other stale chat expectations are outside this milestone. Their source and all lint-affected frontend files are byte-identical to `origin/main`.

Lint counts by file, under `src/frontend/src/modules/`:

| File | Errors |
| --- | ---: |
| `branchStaff/components/StaffNotifications.tsx` | 1 |
| `branchStaff/pages/Settings.tsx` | 1 |
| `branchStaff/staffDemo.tsx` | 2 |
| `branch/components/BranchNotifications.tsx` | 1 |
| `branch/components/BranchPopup.tsx` | 1 |
| `branch/components/BranchSidebar.tsx` | 1 |
| `branch/data/portalDemo.tsx` | 8 |
| `supplier/SupplierModule.tsx` | 1 |
| `supplier/SupplierRemainingPages.tsx` | 1 |
| `warehouseStaff/warehouseStaffDemo.tsx` | 1 |
| `warehouse/components/WarehousePopups.tsx` | 1 |
| `warehouse/components/WarehouseSidebar.tsx` | 1 |
| `warehouse/data/warehouseDemo.tsx` | 1 |

### Final check results and correction

| Check | Result |
| --- | --- |
| Backend/API test-project build | Passed, zero warnings/errors |
| Backend authentication tests | 52 passed, zero failed, two PostgreSQL tests skipped |
| Focused frontend authentication/access/settings/audit tests | 37 passed, zero failed |
| Demo and Real production builds | Both passed, existing large-bundle warning |
| Scoped authentication lint | Passed |
| Full frontend tests/lint | Pre-existing failures only, as compared above |
| Plain `git diff --check` | Passed after the line-ending correction |

The initial sandboxed backend run had 51 passed, one Windows event-log permission failure while deliberately simulating a database outage, and two skips. The same tests passed with approved Windows access; no security/test authentication settings were weakened. Browser tests were not run.

The only source correction during final validation was normalizing `Program.cs` to LF: its CRLF additions caused plain `git diff --check` to fail. The earlier per-command `cr-at-eol` accommodation is no longer necessary. No functional code or unrelated modules were changed during validation. Evidence logs, the main export and generated SQL are ignored artifacts under `artifacts/`.

The scoped Phase 1 change is ready for a reviewed commit with these baseline failures disclosed. Deployment still requires successful live PostgreSQL integration tests and a coordinated migration rollout. Phase 2 must first agree on frontend logout/expiry integration and Admin account contracts; it has not started.

### Exact intended changed-file manifest

The following nineteen paths include modified tracked files and new untracked Phase 1 files. The pre-existing untracked root `package-lock.json` is deliberately excluded from the change.

```text
docs/README.md
docs/admin-authentication-phase1.md
src/backend/Aurevix.Api/Auth/Models/ApplicationUser.cs
src/backend/Aurevix.Api/Auth/Configuration/AuthenticationPolicies.cs
src/backend/Aurevix.Api/Auth/Models/AuthenticationSession.cs
src/backend/Aurevix.Api/Auth/Services/AuthenticationSessionService.cs
src/backend/Aurevix.Api/Auth/Configuration/JwtSettings.cs
src/backend/Aurevix.Api/Auth/Services/LoginFailureWork.cs
src/backend/Aurevix.Api/Modules/Admin/Controllers/AdminAccessController.cs
src/backend/Aurevix.Api/Auth/Controllers/AuthController.cs
src/backend/Aurevix.Api/Data/ApplicationDbContext.cs
src/backend/Aurevix.Api/Data/Migrations/20261127043020_AuthenticationSessions.cs
src/backend/Aurevix.Api/Data/Migrations/20261127043020_AuthenticationSessions.Designer.cs
src/backend/Aurevix.Api/Data/Migrations/ApplicationDbContextModelSnapshot.cs
src/backend/Aurevix.Api/Program.cs
src/backend/Aurevix.Api.Tests/Aurevix.Api.Tests.csproj
src/backend/Aurevix.Api.Tests/AuthenticationFactory.cs
src/backend/Aurevix.Api.Tests/AuthenticationTests.cs
src/frontend/tests/admin-access.test.ts
```
