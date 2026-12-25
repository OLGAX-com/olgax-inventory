# Backend upgrade to .NET 10

The upgrade branch starts at merge commit `555583c` and targets `net10.0` for the API and test project. Development validation uses the installed SDK 10.0.404 and the system ASP.NET Core/.NET runtime 10.0.15. The preceding target was `net8.0`, with EF Core 8.0.34 and a local ASP.NET Core 8.0.34 runtime.

## Dependencies

| Dependency | Before | After |
| --- | --- | --- |
| Microsoft.AspNetCore.Authentication.JwtBearer | 8.0.* (8.0.34 resolved) | 10.0.15 |
| Microsoft.AspNetCore.Identity.EntityFrameworkCore | 8.0.* (8.0.34 resolved) | 10.0.15 |
| Microsoft.EntityFrameworkCore.Design | 8.0.* (8.0.34 resolved) | 10.0.15 |
| Microsoft.EntityFrameworkCore.Sqlite | 8.0.* (8.0.34 resolved) | 10.0.15 |
| Microsoft.AspNetCore.Mvc.Testing | 8.0.* (8.0.34 resolved) | 10.0.15 |
| Npgsql.EntityFrameworkCore.PostgreSQL | 8.0.* (8.0.11 resolved) | 10.0.4 |
| Swashbuckle.AspNetCore | 6.6.2 | 10.3.1 |
| dotnet-ef | External 8.0.34 tool | Repository manifest, 10.0.15 |

Core, relational, abstractions and SQLite EF packages resolve together at 10.0.15. Microsoft.NET.Test.Sdk 17.14.1, xUnit 2.9.3 and its Visual Studio runner 3.1.0 retain their existing versions. The project uses exact stable package versions for the upgraded packages. The .NET tool manifest pins the EF tooling version independently of any globally installed tool.

The tracked repository previously had two project files and placeholder Docker/workflow directories. It contained no solution file, SDK pin, Directory.Build.props, Directory.Packages.props, NuGet config or lock file, Compose service, workflow, tool manifest or backend Dockerfile. Existing launch profiles and frontend proxy ports are retained.

## Compatibility review

- EF 9+ stores `AddDbContext` configuration callbacks separately. The test fixture removes `IDbContextOptionsConfiguration<ApplicationDbContext>` when replacing the production provider with SQLite, alongside the original context/options registrations. Production provider registration is unchanged.
- The original authentication tests continue to exercise Identity, generic failures, lockout, MFA rejection, JWT validation, sessions, revocation, roles, password/profile changes, audit contents and transactional rollback.
- Live loopback HTTP tests use the real Kestrel pipeline and isolated SQLite Identity data. They obtain Kestrel's assigned address explicitly and verify the existing Warehouse read/write permissions for all seven roles, Admin access and revoked JWT rejection. A Development HTTP test verifies Swagger document generation and the authentication, audit and Warehouse paths.
- EF 9's pending-model validation and migration transaction changes were reviewed. EF 10's query translation and parameter changes and Npgsql 10's array/network translation changes were reviewed against the actual model. The schema contains Identity, sessions and audit records and uses none of the affected network or JSON/array-column mappings.
- The application retains the existing JWT validation, audit handlers, rate limits and middleware ordering.

The [EF 9 breaking changes](https://learn.microsoft.com/en-us/ef/core/what-is-new/ef-core-9.0/breaking-changes), [EF 10 breaking changes](https://learn.microsoft.com/en-us/ef/core/what-is-new/ef-core-10.0/breaking-changes), [Npgsql 10 release notes](https://www.npgsql.org/efcore/release-notes/10.0.html), and [Swashbuckle 10 migration guide](https://github.com/domaindrivendev/Swashbuckle.AspNetCore/blob/master/docs/migrating-to-v10.md) informed this review.

## Development commands

Use a .NET 10 SDK and ASP.NET Core 10 runtime. The old ignored `artifacts/dotnet8` installation may remain on disk. In the process used for upgraded commands, remove inherited overrides if they select that runtime.

```powershell
Remove-Item Env:DOTNET_ROOT, Env:DOTNET_ROOT_X64 -ErrorAction SilentlyContinue
dotnet restore src/backend/Aurevix.Api.Tests/Aurevix.Api.Tests.csproj
dotnet tool restore
dotnet build src/backend/Aurevix.Api/Aurevix.Api.csproj --no-restore
dotnet build src/backend/Aurevix.Api.Tests/Aurevix.Api.Tests.csproj --no-restore
dotnet test src/backend/Aurevix.Api.Tests/Aurevix.Api.Tests.csproj --no-build --no-restore
dotnet ef migrations has-pending-model-changes --project src/backend/Aurevix.Api
dotnet ef migrations script --idempotent --project src/backend/Aurevix.Api --output <review-output-path>
dotnet list src/backend/Aurevix.Api/Aurevix.Api.csproj package --vulnerable --include-transitive
dotnet list src/backend/Aurevix.Api.Tests/Aurevix.Api.Tests.csproj package --vulnerable --include-transitive
```

Supply the existing connection string and JWT configuration through local secrets or environment variables. Configure `AUREVIX_TEST_POSTGRES_CONNECTION` only for a dedicated disposable PostgreSQL 16 instance. Its six integration tests create their own databases and remove them on disposal. Without that variable, they are explicitly skipped.

## Migrations and deployment

The four migration source/designer files and model snapshot retain their original contents. EF 10's pending-model check reports no changes and idempotent PostgreSQL SQL generation succeeds. The generated script contains all four migration identities and the existing Identity, session and audit schema.

Final runtime validation used a dedicated PostgreSQL 16 container. EF 10 applied all four migrations to a fresh database. A second database was migrated using the `net8.0` API source at merge commit `555583c` and EF Core 8.0.34; its migration history recorded all four IDs with product version `8.0.34`. The upgraded .NET 10 image then started against that database without applying migrations at startup. Login, profile and audit APIs worked against this EF 8 schema. The nullable `AspNetUsers.FullName` column was verified at 120 characters. A profile, authentication session and audit events remained available across an API container restart. The four migration files compare unchanged with the baseline commit.

The new backend Dockerfile uses `mcr.microsoft.com/dotnet/sdk:10.0` and `mcr.microsoft.com/dotnet/aspnet:10.0`. Build from the repository root. Its Dockerfile-specific ignore rules limit the build context to API source and the shared email logo, and exclude local outputs and secret files. The runtime uses the image's non-root `APP_UID` and exposes its standard port 8080.

```powershell
docker build -f infrastructure/docker/backend.Dockerfile -t aurevix-api:net10-review .
```

The default .NET 10 Linux image uses Ubuntu 24.04. The image was built and started on Docker Engine 29.7.2 using its Linux engine. The actual runtime reported .NET 10.0.15. The [Microsoft container compatibility note](https://learn.microsoft.com/en-us/dotnet/core/compatibility/containers/10.0/default-images-use-ubuntu) documents the base-image change.

Provide existing configuration at runtime through the team's secret/configuration mechanism. Prepare a compatible PostgreSQL schema before starting the API, since startup seeds the seven roles. The image does not apply migrations automatically. The repository had no existing Compose topology or health endpoint to update.

Before deployment, review the destination image digest and an image vulnerability report, confirm the target and backup, and apply any required migrations through the team's approved deployment procedure. Retention and audit database permissions still require the approvals documented in Phase 4. Rollback consists of redeploying the previous API image/runtime and its matching configuration. This upgrade adds no application schema migration to reverse. Preserve a backup and verify interoperability before deploying into a shared environment.

## Validation on 30 November 2026

| Check | Result |
| --- | --- |
| Restore and EF tool restore | Passed. Stable 10.x versions restored from NuGet. |
| API and test-project builds | Passed with zero compiler warnings or errors. |
| Release publish | Passed using the system .NET 10 SDK. |
| Full backend suite | 73 passed, zero failed, zero skipped, including all six PostgreSQL integration tests against the dedicated PostgreSQL 16 container. |
| Live HTTP | All seven role scenarios and the Swagger check passed over real Kestrel loopback sockets using isolated SQLite data. Runtime assertions confirmed .NET 10. |
| NuGet vulnerability checks | API and test-project direct/transitive checks reported no known vulnerabilities at validation time. |
| EF model and SQL | No pending model changes. Idempotent PostgreSQL migration SQL generated successfully for all four migrations. Migration source/designer files and snapshot are unchanged from `555583c`. |
| Fresh PostgreSQL migration | Passed. All four migrations applied to a fresh PostgreSQL 16 database using EF 10. |
| Existing-schema compatibility | Passed. EF 8.0.34 from the `555583c` `net8.0` API source applied all four migrations to a separate PostgreSQL 16 database. Its history retained product version 8.0.34. The .NET 10 API started against it and served live authenticated requests without schema changes. |
| Schema and data preservation | Passed. `FullName` is nullable with maximum length 120. Identity user and role, profile, authentication session, and audit rows were read successfully; profile/session/audit data remained across container restart. |
| Docker image build | Passed after correcting a stray `+` in the Dockerfile publish command. Build context was the repository root with the Dockerfile-specific ignore file. |
| Docker container | Passed. The upgraded API started against disposable PostgreSQL; container runtime reported `Microsoft.NETCore.App 10.0.15` and `Microsoft.AspNetCore.App 10.0.15`. |
| PostgreSQL-backed HTTP | Passed. Nine live scenarios covered Admin login and identity, AdminAccess and anonymous denial, profile save/validation/read-only email, audit list/details, Warehouse Manager KPI permission, Purchasing Manager denial, restart persistence, logout and JWT replay rejection. Additional live checks against the EF 8-migrated database covered login, `/me`, profile, audit, restart persistence, logout and replay rejection. |
| NuGet vulnerability checks | API and test-project direct/transitive checks reported no known vulnerabilities at the earlier validation time. A Docker OS-image vulnerability scan was not run. |
| Focused frontend tests | 42 passed, zero failed. Includes authentication, Account Settings, audit and five Warehouse KPI cases. |
| Full frontend suite | 138 passed, 12 existing A11 Admin Chat failures, zero skipped. Matches the merged branch baseline. |
| Frontend lint | Scoped lint passed. Full lint reproduced 19 unrelated baseline errors. |
| Demo/Real builds | Passed with explicit application modes. The existing Vite large-bundle warning remains. |
| Whitespace and Git | Final `git diff --check` passed. The root `package-lock.json` remains untracked and its SHA-256 is unchanged. |

The test configuration fix addresses EF's provider callback registration. The first added Kestrel test setup also needed to connect to its assigned address instead of the default localhost port. Final image validation also exposed and corrected the stray `+` in the Dockerfile publish command. No production authentication, authorization, Warehouse logic or API contract required changes. The temporary container emitted expected data-protection key-ring persistence warnings; the tested JWT/session flows passed and did not rely on container-local key persistence.

No browser package was installed during this upgrade. The Kestrel tests used isolated SQLite; final PostgreSQL HTTP checks used the built Docker image and disposable PostgreSQL databases. These were live API checks, not browser UI tests.

The implementation has completed the requested Docker, PostgreSQL, migration and live API validation and is ready for commit review. Frontend results remain those from the preceding validation and were not rerun for this Docker-only milestone. Before any shared deployment, complete the image vulnerability review, confirm configuration and backup, and follow the team's approved migration procedure. All databases, accounts, containers, networks and test secrets created for this validation were disposable and have been removed.

## Exact changed files

```text
.config/dotnet-tools.json
README.md
docs/admin-authentication-phase4.md
docs/dotnet10-upgrade.md
infrastructure/docker/backend.Dockerfile
infrastructure/docker/backend.Dockerfile.dockerignore
src/backend/Aurevix.Api/Aurevix.Api.csproj
src/backend/Aurevix.Api.Tests/Aurevix.Api.Tests.csproj
src/backend/Aurevix.Api.Tests/AuthenticationFactory.cs
src/backend/Aurevix.Api.Tests/FrameworkUpgradeTests.cs
```
