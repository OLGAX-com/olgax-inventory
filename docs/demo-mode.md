# Frontend demo mode (Milestone 1)

The existing React app supports `VITE_APP_MODE=demo|real`. Unset or empty means real; invalid values fail explicitly. No backend, PostgreSQL, or Docker is needed in demo mode.

From `src/frontend`, run in PowerShell:

```powershell
$env:VITE_APP_MODE = 'demo'
npm.cmd run dev
```

Demo login uses the same username/password form as real mode, with seven fictional accounts. Open "Fictional demo accounts" above the form for public demo credentials. It issues no JWT and makes no API requests. These credentials are presentation fixtures, not real secrets or a security mechanism. The existing account dashboard is the only destination; module workflows are not implemented. Sessions are held in memory and reset on refresh or logout; persistence is deferred.

For real mode, stop the dev server, set `$env:VITE_APP_MODE = 'real'`, and restart it. The original username/password POST `/api/auth/login`, bearer-token GET `/api/auth/me`, and API access verification remain. The existing Vite proxy must match the running API port. This branch's main baseline uses port 5000; the separate .NET 10 compatibility work uses 5201. Do not replace that unmerged work.

Production demo build and local static preview:

```powershell
$env:VITE_APP_MODE = 'demo'
npm.cmd run build
npm.cmd run preview
```

Vercel: root `src/frontend`, Vite preset, install `npm ci`, build `npm run build`, output `dist`, and `VITE_APP_MODE=demo` in both Preview and Production. This is build-time public configuration; never put credentials in `VITE_*`. Rebuild after changing modes. No backend rewrite or SPA rewrite is needed for the current state-based navigation. The dev proxy is not a production backend.

Verification: `npm.cmd run lint`, `npm.cmd run build`, and `node --test tests/auth.test.ts` (Node 24 supports the TypeScript service tests without extra packages). Tests use synthetic input and a mocked fetch, never real accounts or databases.
