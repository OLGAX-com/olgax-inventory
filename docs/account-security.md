# Account setup and recovery

## Previous flow at ae1cf82

The Admin API created an Identity user, assigned a role and tried to email a code immediately. Login checked credentials, lockout, MFA, roles and the security stamp, then issued a full 30-minute JWT backed by AuthenticationSessions. Branch roles also received a restoration cookie. The browser checked /me before role routing. The previous email send and verify contracts disagreed on challenge IDs. Recovery returned an intermediate reset ticket to the browser.

## Upgrade policy

One integer on AspNetUsers records AccountSetup. Existing users, including the bootstrap Admin, default to Complete (0). No email is automatically confirmed. Newly Admin-created accounts start at PasswordRequired (1), then EmailRequired (2), then Complete. Admin correction of a registered email clears confirmation, invalidates outstanding codes and requires verification of the corrected address. A pending temporary password must still be replaced first.

## Session and verification rules

The policy is shared by Admin, Branch Manager, Branch Staff, Purchasing Manager, Warehouse Manager, Warehouse Staff and Supplier. A restricted response includes an access token, expiry, user ID and username. Its roles array is empty. The signed setup step must match the database on every authenticated request. Only setup and logout endpoints accept restricted tokens. Both transitions rotate the session. The previous token fails even if it has time remaining. Only completed branch sessions can receive a restoration cookie. On refresh during setup, sign in again with the current password and resume the stored step.

The existing six-role Admin provisioning allowlist remains in force. No account-management request can grant Admin or demote the bootstrap administrator. A separately provisioned Admin in either pending state goes through the same setup. Existing development seeders are separate from the Admin creation API. The initial Admin still signs in normally. A bootstrap user without a verified email cannot recover by email. The existing Development-only Admin recovery utility remains available to the authorized operator. The CLI startup guards reject seed and reset commands outside Development. Never use those utilities against production.

An authenticated account with a previously unconfirmed registered address may use the email verification endpoints voluntarily. A pre-existing account is never forced into setup by the migration. An existing account with no valid Identity email can register its own address in Settings → Email & Security. The address is held only in the user's email-verification challenge and is not written to AspNetUsers until its six-digit code is accepted. A refreshed registration flow asks the user to re-enter the same address before resending or verifying. A verified address cannot be replaced through self-service Settings; only an authorized Admin can correct a managed user's registered email. Profile contact fields cannot authorize recovery. The Admin must give the user their username and temporary password through a secure channel. The application never emails a password.

Both code flows reuse VerificationChallenges, Identity and the existing SMTP sender. Each six-digit code lasts ten minutes, allows five failed attempts, has a 60-second resend cooldown and replaces older codes for the same purpose. Issuance defaults to five per account and purpose each hour, including failed deliveries. The shared IP limit is 30 code requests or submissions per five minutes per API instance. Password setup uses the existing password-change limiter. Email claims use a transaction-scoped PostgreSQL advisory lock shared with Admin account creation and email correction, then check NormalizedEmail uniqueness; no unique index or additional migration is required for this feature. Configure trusted proxy handling separately if deploying behind a reverse proxy.

The OTP itself is stored only as a keyed digest. The digest binds the random challenge ID, purpose, challenge's normalized address, account ID, Identity security stamp and code. PostgreSQL row locking serializes changes to each account. SMTP runs outside the transaction. Pending or failed deliveries cannot be redeemed. Successful verification uses Identity email confirmation. Successful recovery uses Identity password reset and invalidates old tickets, codes and sessions in one transaction. The Identity tokens stay inside the API. The old public ticket exchange has been removed. Codes and tickets issued by the old version must be discarded at rollout.

## Existing-account email registration

The full-session Settings endpoints support legacy accounts whose Identity `Email` is null or invalid:

- `GET /api/auth/email-verification/me` returns `emailRegistered: false` and a null `maskedEmail` until an OTP challenge has been issued. After issuance it returns the masked challenge address and `codePending`. It returns `verifiedEmail` only after Identity confirms the address; that full address is available only to the authenticated account owner.
- `POST /api/auth/email-verification/me/send` accepts `{}` for an existing unconfirmed Identity email, or `{ "email": "person@example.com" }` when the account has no valid registered email.
- `POST /api/auth/email-verification/me/verify` accepts `{ "code": "012345" }` for an existing registered address, or `{ "email": "person@example.com", "code": "012345" }` for self-service registration. The supplied address must normalize to the address on the current user's latest challenge.
- The pending address is not written to `AspNetUsers.Email` or `NormalizedEmail` when the code is sent. Successful OTP validation assigns it through ASP.NET Identity, confirms it, invalidates the previous session and returns a replacement session.
- After a refresh, a user registering a new address must re-enter the same address before resend or verification. A verified email cannot be changed through this endpoint.

## REAL-mode email configuration

The checked-in `appsettings.json` intentionally leaves the OTP HMAC secret and SMTP credentials empty. In REAL mode, an empty or shorter-than-32-byte `Security:OtpHmacSecret` makes code issuance return HTTP 503 before SMTP is contacted. After setting that key, Gmail delivery also requires `Email:Smtp:Host=smtp.gmail.com`, port `587`, `UseSsl=true`, the Gmail account as both `Username` and `FromAddress`, and that account's Google app password as `Password`. Missing or rejected SMTP settings also return a generic 503; sanitized server logs distinguish OTP configuration failure from SMTP transport failure without recording addresses, credentials or codes.

For local development, set these values with .NET User Secrets or environment variables; never commit them or paste them into source control. Example non-secret settings:

```powershell
dotnet user-secrets set "Email:Smtp:Host" "smtp.gmail.com" --project .\src\backend\Aurevix.Api
dotnet user-secrets set "Email:Smtp:Port" "587" --project .\src\backend\Aurevix.Api
dotnet user-secrets set "Email:Smtp:UseSsl" "true" --project .\src\backend\Aurevix.Api
dotnet user-secrets set "Email:Smtp:Username" "<your Gmail account>" --project .\src\backend\Aurevix.Api
dotnet user-secrets set "Email:Smtp:FromAddress" "<the same Gmail account>" --project .\src\backend\Aurevix.Api
dotnet user-secrets set "Email:Smtp:Password" "<that account's Google app password>" --project .\src\backend\Aurevix.Api
```

Generate and store a private OTP key locally rather than using a checked-in or shared value:

```powershell
$bytes = New-Object byte[] 32
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
try {
    $rng.GetBytes($bytes)
    $otpSecret = [Convert]::ToBase64String($bytes)
    dotnet user-secrets set "Security:OtpHmacSecret" $otpSecret --project .\src\backend\Aurevix.Api
}
finally {
    $rng.Dispose()
    [Array]::Clear($bytes, 0, $bytes.Length)
    Remove-Variable otpSecret, bytes, rng -ErrorAction SilentlyContinue
}
```

Email verification codes use the existing SMTP sender synchronously, and are marked usable only after SMTP accepts the message. The Purchasing event outbox stores event metadata rather than message bodies; putting a verification code in that outbox would persist the plaintext secret, so it is intentionally not used for OTP delivery. No additional database migration is required for verification.

## HTTP contracts

All bodies are JSON. Use the current bearer token for every authenticated call. Successful setup operations return a fresh login response. No public request accepts a target user ID for verification or recovery.

| Method and path | Access and body | Expected result |
| --- | --- | --- |
| POST /api/admin/users | Admin with fullName, username, workEmail, role, temporaryPassword, confirmTemporaryPassword, accountStatus and optional locationId | 201 creates an unconfirmed account requiring password replacement. The UI requires a live active branch for branch roles. |
| GET /api/admin/users and GET /api/admin/users/{id} | Admin | Account details including emailVerified and locationId |
| PUT /api/admin/users/{id} | Admin with fullName, workEmail, role, accountStatus | Updates a managed account. An email correction invalidates verification and existing sessions. |
| POST /api/auth/login | Public with username, password | 200 returns accessToken, expiresAtUtc, user and optional setupStep of password or email. The email step includes maskedEmail when available. |
| POST /api/auth/setup/password | Password step with currentPassword, newPassword, confirmPassword | 200 rotates to the email step. The current password must be correct and different from the replacement. |
| POST /api/auth/email-verification/send | Signed in after password setup with email | 200 returns a message and resendCooldownSeconds. Delivery uses only the account's registered address. |
| POST /api/auth/email-verification/verify | Same account with email, code | 200 returns a full session after confirmation. Code is a six-character string, including any leading zero. |
| GET /api/auth/email-verification/me | Completed session | Returns masked registered/pending address, emailRegistered, confirmation state and cooldown. |
| POST /api/auth/email-verification/me/send | Completed session with optional email | Sends to the registered unconfirmed address, or issues a challenge for the caller's missing address. |
| POST /api/auth/email-verification/me/verify | Completed session with code and optional email | Confirms the registered address or registers the supplied address after OTP success; rotates the session. |
| GET /api/auth/me | Completed session | 200 returns the current identity and current roles. |
| POST /api/auth/logout | Full or restricted session | 204 revokes the session and clears the branch cookie. |
| POST /api/auth/forgot-password/request | Public with email | 200 gives the same generic message and cooldown for eligible, missing, locked, inactive or unverified accounts. Only an eligible verified address receives a code. All users see administrator contact guidance. |
| POST /api/auth/forgot-password/reset | Public with email, code, newPassword, confirmPassword | 200 returns the success message. A new normal login is required. |
| POST /api/auth/forgot-password/verify | Retired | 404. No client-side reset ticket. |

Invalid inputs, mismatched addresses and unusable codes return 400. Missing, revoked or insufficiently scoped tokens return 401. Unauthorized roles receive 403. Rate-limited requests can receive 429. On a temporary setup or mail outage, retry later or sign in again. A generic recovery response cannot confirm delivery. The public response deliberately does not distinguish an unverified address from an unknown address. Synchronous SMTP delivery may still affect response times; production deployments should address this with an asynchronous, abuse-controlled delivery architecture.

## Kali Linux and Zsh

### Review the patch

The patch was prepared against ae1cf82 on feature/branch-manager-staff-real-mode. Skip this block if you already applied it or are working in the implementation checkout. It leaves the changes unstaged.

```zsh
cd '/run/media/sandeepa/New Volume/olgax-inventory'
git status --short --branch
git log -1 --oneline
patch_file="$HOME/Documents/ChatGPT/OLGAX IMS/aurevix-account-security/aurevix-account-security.patch"
[[ -f "$patch_file" ]] || patch_file="$HOME/Downloads/aurevix-account-security.patch"
[[ "$(git branch --show-current)" == feature/branch-manager-staff-real-mode ]] &&
  git apply --check "$patch_file" &&
  git apply "$patch_file"
git status --short --branch
```

### Build and test without touching Neon

The .NET test factory uses SQLite by default. It only enables PostgreSQL tests when a separate disposable PostgreSQL server with database creation privileges is explicitly configured. Never point the test connection at Neon. Use the existing Node dependencies when present.

```zsh
cd '/run/media/sandeepa/New Volume/olgax-inventory'
df -h . "$HOME" /tmp
unset AUREVIX_TEST_POSTGRES_CONNECTION
AUREVIX_DATABASE_TARGET=local dotnet restore src/backend/Aurevix.Api.Tests
AUREVIX_DATABASE_TARGET=local dotnet build src/backend/Aurevix.Api.Tests --no-restore -c Release
AUREVIX_DATABASE_TARGET=local dotnet test src/backend/Aurevix.Api.Tests --no-build -c Release --filter 'FullyQualifiedName~AccountSecurityTests'
AUREVIX_DATABASE_TARGET=local dotnet test src/backend/Aurevix.Api.Tests --no-build -c Release
cd src/frontend
[[ -x node_modules/.bin/vite ]] || npm ci
node --import tsx --test tests/account-security.test.ts
node --import tsx --test tests/*.test.ts
npm run test:typecheck
npm run lint
VITE_APP_MODE=real npm run build
VITE_APP_MODE=demo npm run build
```

### Review the migration without applying it

Read docs/neon-development.md first. Verify project cool-dust-38068128, branch aurevix-development and database neondb with your team. The selector uses NeonDevelopmentUnpooled for EF and NeonDevelopment for API runtime. It does not change DefaultConnection. Keep all connection details in User Secrets. Check that the last applied migration is 20261210174814_AddBranchManagerEmployment and the only pending change is 20261212063036_RequireAccountSetup. If the live history differs, stop and review the difference with the team before any update.

```zsh
cd '/run/media/sandeepa/New Volume/olgax-inventory'
cat docs/neon-development.md
cd src/backend/Aurevix.Api
export ASPNETCORE_ENVIRONMENT=Development
export AUREVIX_DATABASE_TARGET=neon-development
dotnet ef migrations list
dotnet ef migrations has-pending-model-changes
dotnet ef migrations script AddBranchManagerEmployment RequireAccountSetup --output /tmp/RequireAccountSetup-review.sql
cat /tmp/RequireAccountSetup-review.sql
```

The reviewed SQL adds one non-null integer column called AccountSetup with default 0 and records the migration in the EF history. There is no data backfill, table recreation or removal. Coordinate the change and obtain approval before running the next block. Apply through EF once. Do not also execute the review SQL.

```zsh
cd '/run/media/sandeepa/New Volume/olgax-inventory/src/backend/Aurevix.Api'
export ASPNETCORE_ENVIRONMENT=Development
export AUREVIX_DATABASE_TARGET=neon-development
dotnet ef database update 20261212063036_RequireAccountSetup &&
  dotnet ef migrations list
```

### Configure mail

Keep the existing JWT and database secrets. Security:OtpHmacSecret must be a high-entropy secret of at least 32 UTF-8 bytes. Changing it invalidates outstanding codes. The following optional block configures development SMTP through hidden prompts and standard input. Use an authorized test mailbox and a STARTTLS-capable SMTP relay. Skip this if already configured. No secrets belong in the frontend.

```zsh
cd '/run/media/sandeepa/New Volume/olgax-inventory/src/backend/Aurevix.Api'
python3 - <<'PY' | dotnet user-secrets set
import getpass, json
def read(label):
    return getpass.getpass(label + ' (hidden) ')
host = read('SMTP host')
sender = read('Authorized from address')
user = read('SMTP username')
password = read('SMTP password or app password')
port = int(read('STARTTLS port, typically 587'))
if not host or not sender or not 1 <= port <= 65535:
    raise SystemExit('Incomplete SMTP configuration')
print(json.dumps({'Email:Smtp:Host': host, 'Email:Smtp:Port': str(port),
    'Email:Smtp:UseSsl': 'true', 'Email:Smtp:FromAddress': sender,
    'Email:Smtp:Username': user, 'Email:Smtp:Password': password}))
PY
```

### Terminal 1 for Real Mode

Run only after the required migration is present. The API starts on the shared development target and does not apply migrations at startup.

```zsh
cd '/run/media/sandeepa/New Volume/olgax-inventory/src/backend/Aurevix.Api'
unset AUREVIX_SEED_ADMIN AUREVIX_SEED_USER AUREVIX_RESET_PASSWORD AUREVIX_RESET_ADMIN_PASSWORD AUREVIX_RESET_EXISTING_USER
ASPNETCORE_ENVIRONMENT=Development AUREVIX_DATABASE_TARGET=neon-development dotnet run --no-launch-profile --urls http://localhost:5201
```

### Terminal 2 for Real Mode

```zsh
cd '/run/media/sandeepa/New Volume/olgax-inventory/src/frontend'
VITE_APP_MODE=real VITE_BRANCH_MANAGER_UI_PREVIEW=false npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

### Demo Mode

Stop the Real Mode frontend before reusing the port. Demo requires only the frontend. It must show the recovery-unavailable notice and make no verification or recovery requests.

```zsh
cd '/run/media/sandeepa/New Volume/olgax-inventory/src/frontend'
VITE_APP_MODE=demo npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open [AUREVIX](http://127.0.0.1:5173/). Stop each running service with Ctrl+C in its terminal. Restart with the same startup blocks. Do not repeat the migration or create another account just to restart.

### Existing-account email registration acceptance

Use a dedicated existing Real Mode account whose Identity `Email` and `NormalizedEmail` are both empty. Do not use an account with a verified address.

1. Sign in with that account and open **Settings → Email & Security**.
2. Confirm the panel displays an email input instead of administrator-contact-only text.
3. Enter a mailbox you control and request a code.
4. Before entering the code, confirm the account's `AspNetUsers.Email`, `NormalizedEmail` and `EmailConfirmed` values remain unchanged (`null`, `null`, `false` for a genuinely empty account).
5. Enter the same email address and six-digit code. A different address must not redeem the challenge.
6. Confirm the account now has the email, a normalized email and `EmailConfirmed = true`; the old session is replaced.
7. Sign out and use **Forgot Password** with that verified address. Confirm the code arrives, reset the password and sign in with the new password.
8. Repeat with an email already assigned to another account. The API must not send a code or disclose which account owns it.

No database migration is required for this feature; pending registration is held in the existing `VerificationChallenges` table.

### Live acceptance checks

Use an approved, dedicated test account and a mailbox you control. These checks change that account in the selected development database and send email.

1. Sign in as the existing Admin and open **Users & Roles → Create user**. Choose a non-Admin role, a unique username, a test email, an active branch for a branch role, an active status and a temporary password. Keep the password private. Sign out.
2. Before setup, choose **Forgot Password?** and submit that email. Expect the generic response with administrator contact guidance and no email.
3. Sign in with the temporary credentials. Check that the setup page appears. Try a wrong temporary password and a weak or mismatched replacement. Choose a different password meeting all five requirements.
4. Confirm the masked registered email. A mismatched address must fail. Send a code, check the countdown and enter the code received in that mailbox. A refresh during setup requires another login with the current password. Select **I already have a code** if delivery already succeeded.
5. Confirm the correct role page. Check profile and Settings where implemented. Sign out and use **Forgot Password?** again. Request a new code and enter it with a different password and matching confirmation. Check the success message and return to login. Verify the previous password fails and the new one works.
6. For an API-only run, create a fresh test user before running the interactive check supplied with the patch. Do not reuse an existing developer's account. The check refuses to change a user who is already through the password step. It prompts privately and exercises both real mail flows.

```zsh
python3 "$HOME/Documents/ChatGPT/OLGAX IMS/aurevix-account-security/check-account.py"
```

Existing Real Mode routes are preserved. [Warehouse Manager](warehouse-manager-real-mode.md) and [Warehouse Staff](warehouse-staff-real-mode.md) use the shared Settings verification panel and account password service after login. Supplier has a separate portal route. The Admin inventory overview still depends on its separate data service. Account management is available directly at [Users & Roles](http://127.0.0.1:5173/#/admin/users).
