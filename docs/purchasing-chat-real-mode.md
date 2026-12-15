# Shared REAL Private Chat (first UI integration: Purchasing P09)

## Scope and contact policy

The shared REST chat service in `src/backend/Aurevix.Api/Shared/Chat` follows the approved Option B policy: any authenticated, active application user with completed account setup and at least one Identity role can search for and message any other eligible user. The caller is excluded from the contact directory. This policy does not depend on role, module, branch, warehouse, location or an existing business relationship. Temporarily locked-out accounts are not treated as deactivated by the chat eligibility query; normal authentication/session rules still apply.

The shared chat API is integrated into the Purchasing P09 page. Existing Admin, Branch, Warehouse and Supplier chat pages have not been replaced or rewired in this milestone. Their users can be participants through the shared API, but those portals still need owner-coordinated UI adapters before they can use this shared history in their own pages.

`ApplicationUser` currently supplies `IsActive`, `AccountSetup` and `FullName`; Identity roles supply safe role labels. There is no Supplier-specific API or Supplier-master-to-Identity association in the repository, so a genuine active Identity account with the `Supplier` role can appear under its Identity username/full name, but the directory cannot show a linked Supplier master name. It does not fabricate Supplier accounts or contacts.

DEMO Mode continues to use its fictional allowlist and identity-scoped browser storage. REAL Mode does not read demo fixtures or browser storage. The UI renders message bodies as plain text. The application does not claim end-to-end encryption, online presence, typing indicators, attachments, or delivery/read receipts beyond the stored read cursor.

## REST contract

All routes require an authenticated user. The service checks current Identity eligibility for each caller and recipient. Conversation and message routes require participant membership; inaccessible conversation IDs return 404 to avoid disclosing their existence. The sender is always taken from the authenticated claim. Contact search has a separate lower per-account rate limit than the other chat routes.

| Method and route | Behavior |
| --- | --- |
| `GET /api/chat/contacts?username=<query>&page=1&pageSize=20` | Search eligible users by username or display name; blank query browses the directory; page size is 1–50. A one-character query returns no results. Results exclude the caller and include role labels, but not email, phone or authentication fields. |
| `GET /api/chat/conversations` | Return the caller's conversations, peer display name/username, last-message preview, last sequence and unread count. |
| `POST /api/chat/conversations` | Body `{ "contactId": "<Identity user ID>" }`; create or return the direct conversation (`201` new, `200` existing). |
| `GET /api/chat/conversations/{id}/messages?pageSize=50` | Return the latest page, ascending by sequence. `beforeSequence` pages older messages; `afterSequence` incrementally retrieves newer messages. Page size is 1–100. |
| `POST /api/chat/conversations/{id}/messages` | Body `{ "clientMessageId": "<UUID>", "body": "..." }`; persist a 1–2,000 character message (`201` new, `200` idempotent retry). |
| `POST /api/chat/conversations/{id}/read` | Body `{ "throughSequence": 0 }`; advance the caller's read cursor no farther than the message sequence received by that client. |

The P09 UI polls the conversation list and selected conversation about every five seconds while visible, requests messages after its last sequence, loads older history on demand, and backs off after temporary failures. Requests are cancelled when the page is left. Sending uses a stable client message ID across retries so a lost response cannot create a duplicate.

## Persistence and concurrency

Migration `20261215114805_PurchasingSharedPrivateChat` adds three tables: `ChatConversations`, `ChatParticipants`, and `ChatMessages`. Participants and senders reference `AspNetUsers.Id`; usernames are display/search data, not permanent foreign keys. A unique canonical pair key prevents duplicate direct conversations. Composite participant keys prevent duplicate membership. Unique message sequence and sender/client-message indexes support ordered history and idempotency. Conversation sequence updates use EF optimistic concurrency. Conversation deletion cascades to its messages and participants; Identity user deletion is restricted while referenced.

The migration is additive and contains no seed data or edits to Branch, Warehouse, Administration, or Purchasing tables. It has not been applied. No schema change is needed for the cross-role policy or contact pagination; the existing participants reference arbitrary `AspNetUsers.Id` values. The generated SQL should be reviewed before a shared database update.

## Local verification and shared development update

For isolated API tests, set `AUREVIX_TEST_POSTGRES_CONNECTION` only to a local PostgreSQL administrative connection intended for test database creation. `AuthenticationFactory` creates and removes a uniquely named disposable test database. Do not point it at Neon or a shared database. SQLite-backed API tests run without that variable; the PostgreSQL-only concurrent conversation test is skipped unless it is explicitly configured.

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
