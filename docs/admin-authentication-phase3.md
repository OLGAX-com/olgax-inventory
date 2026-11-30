# Admin Authentication Phase 3 — A04 Account Settings

This document describes the current Real and Demo Mode A04 behavior, its API contracts, and the Phase 3 validation status. A04 is available from the Admin workspace at `#/admin/settings`.

## API contracts

All Real Mode requests use the in-memory bearer token from the current authenticated session. Account profile endpoints require the `AdminAccess` policy, which checks the current active account and current Admin role assignment on the server. Responses are sent with no-store cache headers.

### Read the current profile

`GET /api/admin/account-settings` returns HTTP 200 with:

```json
{
  "fullName": "Current account name",
  "username": "current.username",
  "email": "current@example.test",
  "phoneNumber": "+94 77 100 2000"
}
```

The values come from the authenticated Identity user. Missing nullable values are returned as empty strings. A missing or inactive account returns 401; a user without current Admin access is denied by authorization.

### Update the current profile

`PUT /api/admin/account-settings/profile` accepts only:

```json
{
  "fullName": "Updated account name",
  "phoneNumber": "+94 77 100 2000"
}
```

`fullName` is required and limited to 1–120 characters. `phoneNumber` is optional, limited to 30 characters, and when present must contain at least seven digits and only the supported phone punctuation. Unknown JSON fields are rejected. Email and username are read-only and cannot be changed through this request. A successful update returns 204; validation errors return 400 and Identity concurrency conflicts return 409.

### Change the current password

`POST /api/auth/change-password` requires the current authenticated session and accepts:

```json
{
  "currentPassword": "the current password",
  "newPassword": "a new password"
}
```

Identity verifies the current password and enforces the configured password policy (at least eight characters, with uppercase, lowercase, digit, and non-alphanumeric characters). The endpoint is rate limited to five requests per account in a 15-minute window. Success returns 204; an incorrect current password or rejected new password returns 400; an invalidated session returns 401. Passwords are not returned or logged.

After a successful password update, Identity changes the security stamp. Existing server sessions tied to the prior stamp are rejected, including the token used for the password-change request. The frontend clears that local session immediately and returns to login without making a redundant logout request. A new login is required.

## Migration and deployment

The third migration is `20261128070000_AddAdminAccountFullName`. It adds nullable `AspNetUsers.FullName` as `character varying(120)` with a 120-character maximum. Nullable storage preserves existing user rows and allows accounts to complete their profile later. The prior `InitialIdentity` and `AuthenticationSessions` migrations are unchanged.

Before applying this migration in a shared environment, take and verify a database backup, confirm the target database and the migration history, and apply the complete EF Core migration chain through the team's approved deployment process. Confirm the new column and migration-history entry after application. Do not point a developer workstation or an ad hoc test command at a shared or production database. The disposable PostgreSQL validation database used for this review was isolated and removed after validation.

## Demo and Real Mode

- **Demo Mode** uses fictional profile data held in the current in-memory Admin session. Demo profile edits and preferences never call authentication or account APIs. Demo password changes remain unavailable and never alter fixture credentials.
- **Real Mode** loads the authenticated Identity profile and saves only full name and phone. Email is read-only. Notification preferences are explicitly unavailable; they are not represented as saved server settings. Appearance remains a session/UI choice.
- Real API errors never fall back to fictional data. Authentication failures end the current local session; authorization failures remain distinct. Real tokens and passwords are not written to browser storage or diagnostic logs.

## Validation record

### Backend and PostgreSQL

The established Phase 3 backend result supplied for this final validation was 60 passed, 0 failed, 0 skipped; four PostgreSQL integration tests passed; all three migrations were validated; existing users were preserved; the backend build had no warnings or errors. These suite results were not rerun during the browser review.

This review also ran live HTTP checks against a newly created local API instance and a disposable PostgreSQL 16 container, using a temporary account. Checks passed for login, `/me`, Admin access, profile read/update/readback, email remaining unchanged, phone validation, rejecting an attempted email field, wrong-current-password rejection, Identity password-policy rejection, successful password change, old JWT replay rejection, old-password login rejection, new-password login, logout, and replay rejection after logout. The disposable account, API, database container, and browser profile are removed after this review.

### Frontend

- Focused authentication and A04 unit tests: 23 passed, 0 failed.
- Scoped ESLint over the touched A04/auth files: passed with no findings.
- Full frontend suite: 132 passed, 12 failed, 0 skipped. The 12 failures are the established A11 Admin Chat failures; they are unchanged and outside this Phase 3 work.
- Full frontend lint: 21 existing errors in unrelated Branch, Branch Staff, Supplier, and Warehouse files; scoped lint passed.
- Demo and Real production builds: both passed with `VITE_APP_MODE=demo` and `VITE_APP_MODE=real` set explicitly. Vite's `--mode` option alone does not select the application's auth mode. The existing large-chunk warning remains.
- `git diff --check`: passed.

### Browser validation and CDP diagnosis

The project's browser scripts connect to a manually launched browser through the CDP JSON endpoint on port 9227. Earlier Chrome and Edge processes remained alive but did not create `DevToolsActivePort` or listen on that port; no browser crash event or saved launch error identified a cause. Browser validation was completed with Playwright launching its own isolated Chromium process and driving the page through Playwright's process pipe, without a listening CDP port.

The following browser suites passed:

- Live Admin Real Mode: login, `/me`, AdminAccess, A04 profile read/save/readback, read-only email, invalid phone, simulated 409 handling, unsaved discard, simulated 503/retry, profile persistence after reload/relogin, responsive widths, Light/Dark/System themes, notification unavailable state, wrong-password and confirmation errors, Identity password-policy rejection, 16 concurrent profile writes (one 204 and fifteen handled 409s), password change, old JWT replay rejection, old-password rejection, new-password login, local session clearing, protected-route rejection and server logout.
- Live Real Mode non-Admin roles: Purchasing Manager, Warehouse Manager, and Warehouse Staff each logged in against the disposable Identity/PostgreSQL API, received current `/me` identity, did not request Admin access, remained outside the Admin workspace, and logged out with a 204 server response.
- Demo Mode: Admin A04 settings and Admin navigation/history suites passed; the role isolation suite passed for Admin, Purchasing Manager, Warehouse Manager, and Warehouse Staff. It observed zero `/api/` requests.
- Synthetic Real Mode role suite: Purchasing Manager, Warehouse Manager, and Warehouse Staff passed the existing intercepted-response login, route-boundary, logout, and revoked-session UI scenarios. These API replies were simulated; the separate live-role checks above used the real API.

The test harness initially exposed two validation setup issues which were corrected: the first Real build inherited Demo mode because `VITE_APP_MODE` was not set, and the password-dialog test helper assigned a React-controlled input without the native value setter. The final Real build and complete live Admin browser suite passed after those corrections. No production code was changed for this validation run.

## Remaining limitations and next validation

- Real notification preference persistence/delivery is not implemented.
- Real Purchasing/Warehouse feature modules remain Demo-only in the existing frontend; the live role checks validate authentication, current identity, Admin isolation, and logout.
- The established 12 A11 unit failures and 21 full-lint errors remain unrelated baseline failures.
