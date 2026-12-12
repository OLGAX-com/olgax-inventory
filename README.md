# AUREVIX Inventory Management System

**Software Development Project – IN2901**  
**Team Lumina | Group 27**  
**University of Moratuwa**

AUREVIX is an Inventory Management System (IMS) designed to streamline inventory operations, purchasing activities, warehouse management, branch operations, and supplier interactions through a centralized platform.

The system provides role-based access control, secure authentication, inventory tracking, and operational management features through a modern web application.

---

## 1. Technology Stack

| Component | Technology |
|---|---|
| Frontend | React 19, TypeScript |
| Frontend Build Tool | Vite |
| Backend | ASP.NET Core Web API |
| Backend Framework | .NET 10 |
| Database | PostgreSQL |
| ORM | Entity Framework Core 10 |
| Authentication | ASP.NET Core Identity |
| Authorization | Role-Based Authorization |
| Token Authentication | JWT |
| API Communication | REST API |
| Testing | xUnit, TypeScript tests |

---

## 2. Main System Modules

The application consists of five primary business modules.

### 1. Administration
- User and role management
- Administrative dashboard
- Account management
- Authentication and authorization
- Audit events
- Administrative communication

### 2. Branch Operations
- Branch inventory management
- Stock requests
- Branch staff management
- Inventory history
- Stock exceptions
- Branch reports

### 3. Purchasing Management
- Purchasing operations
- Purchase request management
- Supplier-related operations
- Purchasing workflows
- Transaction monitoring

### 4. Warehouse Operations
- Warehouse inventory management
- Stock adjustments
- Warehouse locations and zones
- Request fulfillment
- Warehouse staff management
- Stock exception monitoring
- Warehouse reports and KPIs

### 5. Supplier Management
- Supplier workspace
- Supplier-related operations
- Purchasing and supply coordination

*Note: Module functionality and real API integration may differ by module. Check the current implementation before treating every screen as fully database-integrated.*

---

## 3. User Roles

The system supports the following application roles:

| Role | Description |
|---|---|
| Admin | System administration |
| BranchManager | Branch operations management |
| BranchStaff | Branch-level inventory operations |
| PurchasingManager | Purchasing operations |
| WarehouseManager | Warehouse management |
| WarehouseStaff | Warehouse operational tasks |
| Supplier | Supplier operations |

Access to protected functionality is controlled through role-based authorization.

---

## 4. Project Structure

The frontend is organized into seven role modules plus a shared presentation library. The backend is a modular API organized by business domain; Branch Manager/Staff and Warehouse Manager/Staff share their domain modules rather than duplicating data access and authorization code.

```text
olgax-inventory/
├── docs/
├── src/
│   ├── frontend/
│   │   ├── src/
│   │   │   ├── app/
│   │   │   ├── components/
│   │   │   ├── layouts/
│   │   │   ├── services/
│   │   │   └── modules/
│   │   │       ├── admin/
│   │   │       ├── branch/
│   │   │       ├── branch-staff/
│   │   │       ├── purchasing/
│   │   │       ├── warehouse/
│   │   │       ├── warehouse-staff/
│   │   │       ├── supplier/
│   │   │       └── shared/
│   │   └── tests/
│   └── backend/
│       ├── Aurevix.Api/
│       │   ├── Auth/
│       │   ├── Common/
│       │   ├── Data/
│       │   │   ├── Development/
│       │   │   ├── Migrations/
│       │   │   └── Seeders/
│       │   └── Modules/
│       │       ├── Admin/
│       │       ├── Branch/
│       │       ├── Purchasing/
│       │       ├── Supplier/
│       │       └── Warehouse/
│       └── Aurevix.Api.Tests/
└── README.md
```

See [Project Structure](docs/project-structure.md) for the role-to-domain map and folder responsibilities. See [Code Review & Structure Cleanup](docs/code-review-2026-12-12.md) for the changes and verification limits in this refactor.

---

# 5. Prerequisites

Install the following software before running the project.

| Software | Requirement |
|---|---|
| Git | Latest stable version |
| .NET SDK | .NET 10 |
| PostgreSQL | PostgreSQL 18 recommended |
| Node.js | Node.js 20.19+ or 22.12+ |
| npm | Included with Node.js |
| VS Code | Recommended IDE |

Verify installations:

```bash
git --version
dotnet --version
node --version
npm --version
psql --version
```

---

# 6. Clone the Repository

Open a terminal:

```bash
git clone <YOUR_GITHUB_REPOSITORY_URL>

cd olgax-inventory
```

Replace `<YOUR_GITHUB_REPOSITORY_URL>` with the actual GitHub repository URL.

---

# 7. Database Setup – PostgreSQL

AUREVIX uses PostgreSQL as its primary relational database.

### Step 1 – Start PostgreSQL

On Kali Linux / Debian:

```bash
sudo systemctl start postgresql

sudo systemctl status postgresql
```

### Step 2 – Create the application database and user

Open PostgreSQL:

```bash
sudo -u postgres psql
```

Create the application role:

```sql
CREATE ROLE aurevix_app
WITH LOGIN
PASSWORD 'REPLACE_WITH_A_STRONG_UNIQUE_PASSWORD';
```

Create the database:

```sql
CREATE DATABASE aurevix_db
OWNER aurevix_app;
```

Exit:

```sql
\q
```

If the role or database already exists, do not create duplicates. Reuse the existing database setup.

### Step 3 – Verify the database

```bash
psql -h 127.0.0.1 \
-U aurevix_app \
-d aurevix_db
```

Check the connection:

```sql
SELECT current_database(), current_user;
```

---

# 8. Backend Configuration

The backend is built using ASP.NET Core Web API with .NET 10.

### Step 1 – Navigate to the backend project

```bash
cd src/backend/Aurevix.Api
```

### Step 2 – Configure User Secrets

Initialize User Secrets if the project has not already been initialized:

```bash
dotnet user-secrets init
```

Set the PostgreSQL connection string securely:

```bash
read -rsp "PostgreSQL password: " DB_PASSWORD
echo

dotnet user-secrets set \
"ConnectionStrings:DefaultConnection" \
"Host=127.0.0.1;Port=5432;Database=aurevix_db;Username=aurevix_app;Password=${DB_PASSWORD};Pooling=true;Timeout=15;Command Timeout=30"

unset DB_PASSWORD
```

### Step 3 – Configure JWT authentication

Generate a secure development signing key:

```bash
JWT_KEY="$(openssl rand -base64 48)"

dotnet user-secrets set "Jwt:Key" "$JWT_KEY"

unset JWT_KEY
```

Configure the issuer and audience:

```bash
dotnet user-secrets set "Jwt:Issuer" "Aurevix.Api"

dotnet user-secrets set "Jwt:Audience" "Aurevix.React"
```

The JWT signing key must satisfy the minimum key-length requirement configured by the backend.

**Security:** Never commit JWT signing keys, database passwords, or User Secrets to Git.

### Step 4 – Restore backend dependencies

From the repository root:

```bash
dotnet restore src/backend/Aurevix.Api/Aurevix.Api.csproj
```

### Step 5 – Apply Entity Framework migrations

Check available migrations:

```bash
dotnet ef migrations list \
--project src/backend/Aurevix.Api/Aurevix.Api.csproj \
--startup-project src/backend/Aurevix.Api/Aurevix.Api.csproj
```

Apply migrations:

```bash
dotnet ef database update \
--project src/backend/Aurevix.Api/Aurevix.Api.csproj \
--startup-project src/backend/Aurevix.Api/Aurevix.Api.csproj
```

This creates or updates the database schema according to the available EF Core migrations.

Back up an existing database before applying schema changes.

---

# 9. Run the Backend

Open Terminal 1.

Navigate to the repository root:

```bash
cd olgax-inventory
```

Set the development environment:

```bash
export ASPNETCORE_ENVIRONMENT=Development
```

Run the backend:

```bash
dotnet run --project src/backend/Aurevix.Api/Aurevix.Api.csproj
```

Expected output:

```text
Now listening on: http://localhost:5201

Application started.

Hosting environment: Development
```

**Backend URL:**

http://localhost:5201

Keep Terminal 1 running while using the application.

---

# 10. Run the Frontend

Open a second terminal (Terminal 2).

Navigate to the frontend directory:

```bash
cd olgax-inventory/src/frontend
```

Install frontend dependencies:

```bash
npm ci
```

### Run in Real Mode

```bash
VITE_APP_MODE=real npm run dev -- --host 127.0.0.1
```

The frontend should be available at:

http://localhost:5173

### Run in Demo Mode

For demonstration and sample-data testing:

```bash
VITE_APP_MODE=demo npm run dev -- --host 127.0.0.1
```

**Important:** Real Mode selects the real application mode, but does not imply that every module is fully connected to backend APIs. Verify individual module integrations.

---

# 11. Running the Complete Application

Two terminals must remain open.

| Terminal | Application | URL |
|---|---|---|
| Terminal 1 | ASP.NET Core Backend | http://localhost:5201 |
| Terminal 2 | React + Vite Frontend | http://localhost:5173 |

Recommended startup order:

1. Start PostgreSQL.
2. Start the backend.
3. Start the frontend.
4. Open the frontend URL.
5. Sign in using an existing provisioned account.

---

# 12. Authentication and Security

The application uses:

- ASP.NET Core Identity for user management.
- JWT for authenticated API requests.
- Role-based authorization.
- Password hashing through ASP.NET Core Identity.
- Authentication session management.
- Account lockout and failed-login handling.
- Audit event recording.

Passwords must never be stored or manually modified as plaintext database values.

Use the supported Identity APIs for account creation and password resets.

Development-only bootstrap and password-reset mechanisms must never be enabled in production.

---

# 13. Running Tests

### Backend tests

From the repository root:

```bash
dotnet test src/backend/Aurevix.Api.Tests/Aurevix.Api.Tests.csproj
```

### Backend build

```bash
dotnet build src/backend/Aurevix.Api/Aurevix.Api.csproj
```

### Frontend unit tests

```bash
cd src/frontend

npm test
```

### Frontend TypeScript test checks

```bash
npm run test:typecheck
```

### Frontend lint

```bash
npm run lint
```

### Frontend production build

```bash
npm run build
```

### Real Mode production build

```bash
VITE_APP_MODE=real npm run build
```

### Demo Mode production build

```bash
VITE_APP_MODE=demo npm run build
```

---

# 14. Troubleshooting

### PostgreSQL connection error

Check whether PostgreSQL is running:

```bash
sudo systemctl status postgresql
```

Verify database connectivity:

```bash
psql -h 127.0.0.1 -U aurevix_app -d aurevix_db
```

Check that the connection string is configured correctly in User Secrets.

### Database column does not exist

Check migration history:

```bash
dotnet ef migrations list \
--project src/backend/Aurevix.Api/Aurevix.Api.csproj \
--startup-project src/backend/Aurevix.Api/Aurevix.Api.csproj
```

Apply pending migrations after reviewing them:

```bash
dotnet ef database update \
--project src/backend/Aurevix.Api/Aurevix.Api.csproj \
--startup-project src/backend/Aurevix.Api/Aurevix.Api.csproj
```

### Frontend cannot communicate with backend

Verify that the backend is listening on port 5201.

Check the Vite API proxy configuration in:

```text
src/frontend/vite.config.ts
```

Ensure the backend is running before testing API functionality.

### Port already in use

Check running services:

```bash
ss -ltnp | grep -E ':5201|:5173'
```

Stop the previous development process if necessary.

### Login unsuccessful

Check:

- Correct username and password.
- User account exists in PostgreSQL.
- User is active and not locked out.
- Correct role is assigned.
- Backend is connected to the intended database.

The login implementation uses usernames rather than assuming email-based authentication.

---

# 15. Development Notes

- Keep frontend and backend running in separate terminals.
- Use PostgreSQL for persistent application data.
- Use EF Core migrations for schema changes.
- Keep secrets in .NET User Secrets or environment variables.
- Do not commit `.env` files or local credentials.
- Test changes before merging them into the main branch.
- Do not use production credentials in local development.

---

# 16. Documentation

Additional technical documentation:

- [.NET 10 Upgrade Report](docs/dotnet10-upgrade.md)

---

# 17. Team Information

**Project:** AUREVIX Inventory Management System

**Course:** IN2901 – Software Development Project

**Team:** Team Lumina

**Group:** 27

**University:** University of Moratuwa

---

## License

Developed as an academic software development project for the University of Moratuwa.

---

# 20. Admin Account Provisioning and Password Recovery

## Provision real accounts

Use an authenticated JWT session for an existing `Admin` account and call:

```http
POST /api/admin/users
Authorization: Bearer <admin-access-token>
Content-Type: application/json

{
  "fullName": "Example Staff",
  "username": "example.staff",
  "workEmail": "example.staff@company.example",
  "role": "BranchStaff",
  "temporaryPassword": "<temporary-password>",
  "confirmTemporaryPassword": "<temporary-password>",
  "accountStatus": "Active"
}
```

Allowed non-Admin roles are `BranchManager`, `BranchStaff`, `PurchasingManager`, `WarehouseManager`, `WarehouseStaff`, and `Supplier`. `Admin` is never assigned through ordinary account creation.

List and update accounts with:

```text
GET /api/admin/users
GET /api/admin/users/{id}
PUT /api/admin/users/{id}
```

## Configure SMTP and OTP secrets

Configure secrets with dotnet User Secrets; never commit credentials:

```bash
cd src/backend/Aurevix.Api

dotnet user-secrets set "Email:Smtp:Host" "smtp.example.com"
dotnet user-secrets set "Email:Smtp:Port" "587"
dotnet user-secrets set "Email:Smtp:UseSsl" "true"
dotnet user-secrets set "Email:Smtp:Username" "smtp-user@example.com"
dotnet user-secrets set "Email:Smtp:Password" "<smtp-password>"
dotnet user-secrets set "Email:Smtp:FromAddress" "noreply@example.com"
dotnet user-secrets set "Email:Smtp:FromName" "AUREVIX IMS"
dotnet user-secrets set "Security:OtpHmacSecret" "<random-base64-or-long-random-secret>"
```

For deployment use secure environment variables, for example:

```text
Email__Smtp__Host
Email__Smtp__Port
Email__Smtp__UseSsl
Email__Smtp__Username
Email__Smtp__Password
Email__Smtp__FromAddress
Email__Smtp__FromName
Security__OtpHmacSecret
```

## Verify an email and recover a password

After Admin provisioning or email assignment, the user signs in and calls the authenticated send endpoint:

```http
POST /api/auth/email-verification/send
Authorization: Bearer <user-access-token>

POST /api/auth/email-verification/verify
Authorization: Bearer <user-access-token>
Content-Type: application/json

{"challengeId":"<opaque-challenge-id>","code":"123456"}
```

Forgot-password flow:

```http
POST /api/auth/forgot-password/request
{"email":"example.staff@company.example"}

POST /api/auth/forgot-password/verify
{"challengeId":"<opaque-challenge-id>","code":"123456"}

POST /api/auth/forgot-password/reset
{"resetTicket":"<short-lived-reset-ticket>","newPassword":"<new-password>","confirmPassword":"<new-password>"}
```

The OTP is six digits, expires in five minutes, has a 60-second resend cooldown and five verification attempts. Reset tickets expire in five minutes and are single-use. Password reset revokes existing authentication sessions.

## Existing database duplicate-email remediation

Back up PostgreSQL before migrating. Generate review SQL without applying it:

```bash
dotnet ef migrations script \
  --project src/backend/Aurevix.Api/Aurevix.Api.csproj \
  --startup-project src/backend/Aurevix.Api/Aurevix.Api.csproj \
  --idempotent --output /tmp/aurevix-admin-recovery.sql
```

If duplicate normalized emails exist, the migration stops with a clear remediation error. Review the accounts in a PostgreSQL transaction and resolve duplicate ownership by updating or assigning correct unique work emails. Do not delete accounts or merge identities automatically. Existing users with null/blank email addresses remain unchanged and cannot use password recovery until an Admin assigns and verifies a unique email.

Apply only after explicit approval:

```bash
dotnet ef database update \
  --project src/backend/Aurevix.Api/Aurevix.Api.csproj \
  --startup-project src/backend/Aurevix.Api/Aurevix.Api.csproj
```

Expired challenge and reset-ticket rows should be deleted by a scheduled cleanup job. No cleanup job is included yet; this is a documented remaining operational task.
