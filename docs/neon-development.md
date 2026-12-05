# Neon development connection

The API continues to use the existing local PostgreSQL `DefaultConnection` unless an explicit Neon target is selected. The Neon CLI links this repository to the configured Neon project and branch; its root `.env.local` contains Neon-provided values and is ignored by Git. Do not copy database URLs into frontend variables or source files.

## ASP.NET Core configuration

The API uses .NET User Secrets for local development. Keep `ConnectionStrings:DefaultConnection` unchanged. Use separate User Secrets for each Neon target:

| Target | API pooled connection | EF Core direct connection |
| --- | --- | --- |
| Production branch | `ConnectionStrings:Neon` | `ConnectionStrings:NeonUnpooled` |
| Development branch | `ConnectionStrings:NeonDevelopment` | `ConnectionStrings:NeonDevelopmentUnpooled` |

Select the production branch for one PowerShell session with:

```powershell
$env:AUREVIX_DATABASE_TARGET = 'neon'
dotnet run --project src/backend/Aurevix.Api/Aurevix.Api.csproj
```

Select the shared development branch with:

```powershell
$env:AUREVIX_DATABASE_TARGET = 'neon-development'
dotnet run --project src/backend/Aurevix.Api/Aurevix.Api.csproj
```

Configure the separate development secrets from an authenticated Neon CLI session. Keep the assignments so the URLs are captured by PowerShell rather than printed to the terminal:

```powershell
$projectId = 'cool-dust-38068128'
$pooled = (& neon.cmd connection-string aurevix-development --project-id $projectId --database-name neondb --pooled 2>$null | Out-String).Trim()
$direct = (& neon.cmd connection-string aurevix-development --project-id $projectId --database-name neondb 2>$null | Out-String).Trim()
if (-not $pooled.StartsWith('postgresql://') -or -not $direct.StartsWith('postgresql://')) { throw 'Neon did not return both connection URLs.' }
dotnet user-secrets set --project src/backend/Aurevix.Api/Aurevix.Api.csproj 'ConnectionStrings:NeonDevelopment' $pooled
dotnet user-secrets set --project src/backend/Aurevix.Api/Aurevix.Api.csproj 'ConnectionStrings:NeonDevelopmentUnpooled' $direct
Remove-Variable pooled,direct
```

The pooled URL is for API runtime traffic; the direct URL is for EF Core design-time tools. Do not paste either variable's contents into chat or source files.

Omit the selector, or set it to `local`, to keep using local PostgreSQL. The development target uses its pooled URL at runtime and its direct URL for EF Core design-time commands. Other selector values fail at startup. Do not set this selector in shared launch settings or deployment configuration unless that environment is intended to use the selected Neon branch.

## Branch and migration safety

The repository link targets the Neon project `olgax-inventory`; its default branch is `production`. Shared development uses the separate `aurevix-development` branch created from `production`. To inspect the link and branch parent, use `neon projects get <project-id>`, `neon branches list --project-id <project-id>`, and `neon branches get aurevix-development --project-id <project-id>`. Verify the project, branch name, and parent before using or recreating a branch. Keep production credentials and the local PostgreSQL connection separate from the development credentials.

The API selector only chooses a connection; it does not migrate a database. Review migration SQL and the target before running EF commands. Use the direct connection for migrations, not the pooled application connection. Apply routine development migrations only to `aurevix-development`; never run a development `database update` while `AUREVIX_DATABASE_TARGET=neon` selects `production`. Production migrations require a separate deployment review and explicit authorization.

For a reviewed development migration, set the target in the same PowerShell session, inspect pending migrations first, then update only after confirming the target branch:

```powershell
$env:AUREVIX_DATABASE_TARGET = 'neon-development'
$env:ASPNETCORE_ENVIRONMENT = 'Development'
dotnet ef migrations list --project src/backend/Aurevix.Api/Aurevix.Api.csproj --startup-project src/backend/Aurevix.Api/Aurevix.Api.csproj
# Review the list and generated SQL before applying:
dotnet ef database update --project src/backend/Aurevix.Api/Aurevix.Api.csproj --startup-project src/backend/Aurevix.Api/Aurevix.Api.csproj
Remove-Item Env:AUREVIX_DATABASE_TARGET,Env:ASPNETCORE_ENVIRONMENT
```

Do not use the `neon` target for development migration commands; it selects the production branch.

The development branch is shared: its data and schema changes are visible to every developer with access. Use fictional/test data, coordinate schema changes through reviewed EF migrations, and do not use it for private local test records. Branches inherit the parent state at creation time; the development branch must be inspected before its first migration. Back up data before any destructive maintenance. Keep database URLs in .NET User Secrets and never commit them.

Neon deploy configuration is managed by `neon.ts`. Run `neon config plan` and review the plan before `neon deploy`. A deployment that reports no changes only refreshes the local Neon environment file; it does not establish that the API can connect or that the application is production-ready.
