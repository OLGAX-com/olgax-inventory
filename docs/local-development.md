# Local development setup

The API targets .NET 10 and runs on `http://localhost:5201` with its `http` launch profile. Vite proxies `/api` requests to that address. PostgreSQL is the only service in the Compose file; the API and frontend run on the host. These steps are for a local development database, not production.

## 1. Start PostgreSQL

Install [Docker Desktop for Windows](https://docs.docker.com/desktop/setup/install/windows-install/) with its WSL 2 backend, start it, and make sure `docker compose version` works. In PowerShell from the repository root:

```powershell
Set-Location infrastructure/docker
Copy-Item .env.example .env
```

Edit the new, Git-ignored `.env` and set `POSTGRES_PASSWORD` to a unique local password. Then run `docker compose up -d` from `infrastructure/docker`. The Compose service uses the official PostgreSQL 17 image, stores data in a named volume, and exposes port 5432 only on your computer. `docker compose ps` shows its health status. If port 5432 is already occupied, resolve that conflict before starting it.

The PostgreSQL image uses the password when it **first initializes an empty data volume**. Changing `.env` later does not change an existing database password. Do not delete a volume to fix a password mismatch without first checking whether it contains data you need.

## 2. Set private API configuration

The project already has a `UserSecretsId`. In Visual Studio, use **Manage User Secrets** on `Aurevix.Api`, or use `dotnet user-secrets set` with `--project src/backend/Aurevix.Api`. Set these keys locally:

| Key | Development value |
| --- | --- |
| `ConnectionStrings:DefaultConnection` | `Host=localhost;Port=5432;Database=aurevix_dev;Username=aurevix_dev;Password=<password from .env>` |
| `Jwt:Key` | A randomly generated local key of at least 32 UTF-8 bytes |
| `Jwt:Issuer` | A consistent local issuer, such as `Aurevix.Local` |
| `Jwt:Audience` | A consistent local audience, such as `Aurevix.Frontend.Local` |

Replace the angle-bracket placeholder locally; do not commit actual values, paste them into chat, or run `dotnet user-secrets list` in a shared terminal. User Secrets are for development and are not encrypted storage.

## 3. Apply the existing Identity migration and run the apps

The API seeds roles at startup and needs the Identity tables first. After PostgreSQL is healthy and the connection string is set, install a .NET 10 `dotnet-ef` tool if it is not available, then apply the **existing** migration:

```powershell
dotnet tool install --global dotnet-ef --version 10.0.13
$env:ASPNETCORE_ENVIRONMENT = 'Development'
dotnet ef database update --project src/backend/Aurevix.Api --startup-project src/backend/Aurevix.Api
dotnet run --project src/backend/Aurevix.Api --launch-profile http
```

Run the frontend in another terminal:

```powershell
Set-Location src/frontend
npm.cmd run dev
```

Open the URL printed by Vite. The API's Development Swagger page is at `http://localhost:5201/swagger`. No development user is created by these steps; obtain a team-approved test-account setup from the Admin owner before testing login. Do not enable the development bootstrap flags or create users without coordinating that account's scope and credentials.

The original Identity migration was generated before the .NET 10 upgrade. The API builds on .NET 10, but applying the migration to a real PostgreSQL container still needs verification once Docker is installed.
