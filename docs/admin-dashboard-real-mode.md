# A02 Admin Dashboard Real Mode

## Status and access

`GET /api/admin/dashboard` provides the A02 dashboard summary for an authenticated user with current `AdminAccess`. The endpoint uses the shared Identity/JWT/session pipeline and is protected by `AuthenticationPolicies.AdminAccess`. Anonymous requests receive 401; authenticated non-Admins receive 403. The response is marked `Cache-Control: no-store`.

The Admin frontend calls this endpoint only for a Real Mode session and sends its in-memory bearer token. A 401 clears the current frontend session through the shared session-expiry callback. A 403 is shown as an authorization failure. Network, server and malformed-response failures remain visible with retry; Real Mode never falls back to Demo fixtures. Demo Mode returns a cloned fictional fixture and performs no API request.

## Response contract

All count and list metrics include `available`, `value`, and `note`. Unavailable values have `value: null`; available empty lists are represented by an empty array. List metrics may include a display `scale`.

The response contains `generatedAtUtc`, `totalProducts`, `activeUsers`, `activeBranches`, `activeWarehouses`, `pendingPurchaseOrders`, `lowStockItems`, `lowStockByLocation`, `todayMovements`, `stockFlowChangePercent`, `movementSamples`, `topSellers`, `recentActivity`, `recentActivityCoverage`, and `recentActivityNote`.

| Metric | Current source/meaning | Limitation |
| --- | --- | --- |
| Total products | Product master rows | Does not count variants or SKU registry rows. |
| Active users | Identity users with `IsActive` | Aggregate only; no account details are returned. |
| Active branches/warehouses | Active Admin `Location` rows with exact type | Catalog status is used. |
| Pending purchase orders | Draft purchase orders | Drafts are not submitted, approved, or completed orders. |
| Low-stock summary | Unavailable | Branch and Warehouse stock use separate sources that cannot currently be reconciled. |
| Inventory movement and stock-flow trend | Unavailable | There is no canonical enterprise movement ledger or comparable period baseline. |
| Top sellers | Unavailable | There is no authoritative sales ledger. |
| Recent activity | Up to five newest `AuditEvents` | Coverage is marked partial because module-specific logs may be outside this table. |

Recent activity exposes only an event ID, allow-listed generic title, allow-listed category/outcome and UTC timestamp. It does not return actor identity, target IDs, changed fields, email or other account data. Unknown event codes are rendered as a generic system activity. The endpoint is read-only and does not seed or mutate business data.

## Data and security boundaries

The aggregate intentionally does not infer stock, sales, completed purchasing, or reconciliation values from incomplete module data. Do not replace unavailable values with demo fixtures in Real Mode. The dashboard does not grant access to Purchasing, Supplier, Branch, or Warehouse APIs; those endpoints retain their own authorization policies.

No database schema changes or migrations are required. The implementation reads existing Identity, Admin master-data, Purchasing and audit tables through no-tracking EF queries. It does not read per-user settings as authorization and does not add a permission matrix.

## Verification

Unit/integration tests should cover Admin authorization, the response shape, metric availability, activity sanitization/order/limit, no-store headers, no writes, Real Mode auth/error handling and Demo's zero-network behavior. SQLite-backed API tests are isolated test-database checks and do not count as PostgreSQL integration. Live PostgreSQL validation requires an explicitly disposable test database; never point tests at local persistent or shared Neon databases.

Manual verification requires a Real Mode Admin session and backend containing representative records. Confirm the metrics against their stated sources and verify that unavailable metrics remain unavailable. Demo Mode should continue to show only the fictional fixture without backend requests.

### Implementation validation (2026-12-15)

- Frontend unit suite: 214 passed, 0 failed.
- Backend suite: 160 passed, 0 failed, 14 PostgreSQL-only tests skipped because no isolated PostgreSQL test connection or Docker test container was available. The dashboard authorization/response test ran against the isolated SQLite test database.
- Demo and Real frontend production builds passed. Vite reported the existing large-bundle advisory.
- Full frontend ESLint and test TypeScript typecheck passed.
- Backend Release build passed. NuGet vulnerability-feed lookup was unavailable (`NU1900`), so dependency vulnerability status was not verified.
- No live PostgreSQL validation, shared database access, application account login, or browser session was used. No migration was added or applied.
