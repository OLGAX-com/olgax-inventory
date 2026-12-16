# Shared REAL Private Chat

## Scope and contact policy

The shared REST chat service in `src/backend/Aurevix.Api/Shared/Chat` follows the approved Option B policy: any authenticated, active application user with completed account setup and at least one Identity role can search for and message any other eligible user. The caller is excluded from the contact directory. This policy does not depend on role, module, branch, warehouse, location or an existing business relationship. Temporarily locked-out accounts are not treated as deactivated by the chat eligibility query; normal authentication/session rules still apply.

The Chat navigation entries for Admin, Supplier, Branch Manager, Branch Staff, Warehouse Manager, Warehouse Staff and Purchasing Manager open the shared REAL workspace. Existing Supplier order messaging remains a separate business workflow in the Purchasing Supplier inbox. Earlier module-specific messages remain in their existing stores.

`ApplicationUser` supplies `IsActive`, `AccountSetup` and `FullName`. Identity roles supply role labels. The Supplier portal uses an Identity-linked `SupplierProfile`. Shared chat lists eligible Supplier users by their Identity username and display name, and the Supplier portal continues to use its existing order messaging.

DEMO Mode continues to use its fictional allowlist and identity-scoped browser storage. REAL Mode does not read demo fixtures or browser storage. The UI renders message bodies as plain text. The application does not claim end-to-end encryption, online presence, typing indicators, attachments, or delivery/read receipts beyond the stored read cursor.

## REST contract

All routes require an authenticated user. The service checks current Identity eligibility for each caller and recipient. Conversation and message routes require participant membership; inaccessible conversation IDs return 404 to avoid disclosing their existence. The sender is always taken from the authenticated claim. Contact search has a separate lower per-account rate limit than the other chat routes.

| Method and route | Behavior |
| --- | --- |
| `GET /api/chat/contacts?username=<query>&page=1&pageSize=20&role=<role>` | Search eligible users by username or display name; blank query browses the directory; optional `role` filters against Identity roles before pagination and accepts only canonical seeded role names. Omit `role` for all roles. Page size is 1–50. A one-character query returns no results. Results exclude the caller and include every assigned role label, but not email, phone or authentication fields. |
| `GET /api/chat/conversations` | Return the caller's conversations, peer display name/username, last-message preview, last sequence and unread count. |
| `POST /api/chat/conversations` | Body `{ "contactId": "<contact username>" }`. Use the contact directory's `id` field, which now carries the public username. Create or return the direct conversation (`201` new, `200` existing). |
| `GET /api/chat/conversations/{id}/messages?pageSize=50` | Return the latest page, ascending by sequence. `beforeSequence` pages older messages; `afterSequence` incrementally retrieves newer messages. Page size is 1–100. |
| `POST /api/chat/conversations/{id}/messages` | Body `{ "clientMessageId": "<UUID>", "body": "..." }`; persist a 1–2,000 character message (`201` new, `200` idempotent retry). |
| `POST /api/chat/conversations/{id}/read` | Body `{ "throughSequence": 0 }`; advance the caller's read cursor no farther than the message sequence received by that client. |

Each REAL session runs one visibility-aware poll for the navigation unread count and the open chat. The poll checks summaries about every five seconds and requests messages after the last known sequence when the selected conversation changes. Users can load older history on demand. Failed refreshes back off. Sending uses a stable client message ID across retries so a lost response cannot create a duplicate.

## Persistence and concurrency

Migration `20261215114805_PurchasingSharedPrivateChat` adds three tables: `ChatConversations`, `ChatParticipants`, and `ChatMessages`. Participants and senders reference `AspNetUsers.Id`; usernames are display/search data, not permanent foreign keys. A unique canonical pair key prevents duplicate direct conversations. Composite participant keys prevent duplicate membership. Unique message sequence and sender/client-message indexes support ordered history and idempotency. Conversation sequence updates use EF optimistic concurrency. Conversation deletion cascades to its messages and participants; Identity user deletion is restricted while referenced.

The migration adds the chat tables without seed data or changes to existing module tables. Participants reference `AspNetUsers.Id`. Verify the target's migration history before any update, since the chat migration may already be applied.

## Local verification and shared development update

For isolated API tests, set `AUREVIX_TEST_POSTGRES_CONNECTION` only to a local PostgreSQL administrative connection intended for test database creation. `AuthenticationFactory` creates and removes a uniquely named disposable test database. Do not point it at Neon or a shared database. SQLite-backed API tests run without that variable; the PostgreSQL-only concurrent conversation test is skipped unless it is explicitly configured.

Build the frontend with `VITE_APP_MODE=real` and run `node tests/shared-chat.browser.mjs` from `src/frontend` for the portal checks with intercepted API responses. Set `AUREVIX_CHAT_BROWSER_DIRECTORY` to the absolute frontend directory before running the backend suite to additionally test an authenticated Admin and Supplier exchange through Kestrel and disposable PostgreSQL. Set `AUREVIX_BROWSER_PATH` to the browser executable if Playwright's bundled Chromium is unavailable.

For `aurevix-development`, the EF design-time factory selects `ConnectionStrings:NeonDevelopmentUnpooled` when `AUREVIX_DATABASE_TARGET=neon-development`; the default remains local `DefaultConnection`. First review the script without executing it:

```powershell
$env:AUREVIX_DATABASE_TARGET = 'neon-development'
dotnet ef migrations script 20261213154758_IntegrateAdminUsersAndRolePermissions 20261215114805_PurchasingSharedPrivateChat `
  --project src/backend/Aurevix.Api/Aurevix.Api.csproj `
  --startup-project src/backend/Aurevix.Api/Aurevix.Api.csproj `
  --context ApplicationDbContext
```

Only after a separate review/approval and a verified development target, inspect pending migrations and apply the repository migration chain:

```powershell
dotnet ef migrations list `
  --project src/backend/Aurevix.Api/Aurevix.Api.csproj `
  --startup-project src/backend/Aurevix.Api/Aurevix.Api.csproj `
  --context ApplicationDbContext

dotnet ef database update `
  --project src/backend/Aurevix.Api/Aurevix.Api.csproj `
  --startup-project src/backend/Aurevix.Api/Aurevix.Api.csproj `
  --context ApplicationDbContext
```

Keep `AUREVIX_DATABASE_TARGET` in that PowerShell session set to `neon-development` for these commands, then clear it when finished. Never substitute `neon` (production), and do not put any database URL or password in this document, frontend configuration, or Git.
