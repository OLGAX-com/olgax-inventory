# P04 REAL Purchasing Pilot: Draft Order Contract Proposal

**Status:** Original proposal, retained as design history. Some file names below were planned but never created, and the addendum describes 4 December 2026. See the [Purchasing module README](../../src/frontend/src/modules/purchasing/README.md) for the current state. The current branch implements REAL draft create/read/update plus a draft dashboard and read-only draft details. The local setup task applied the Purchasing migration to the developer's `aurevix_db`; this does not establish the state of any other database.

## Implementation addendum — 2026-12-04

Implemented for the P04 pilot:

- API endpoints under `api/purchasing/purchase-orders`: `GET references`, `GET drafts`, `GET drafts/{id}`, `POST drafts`, and `PUT drafts/{id}?revision=...`.
- All endpoints require the `PurchasingManager` role. Draft records are restricted to the authenticated creator; another user's ID is returned as not found.
- Server-side validation checks reference IDs, quantities, notes and line counts. Updates use a revision concurrency token and replace header/line data in one transaction.
- Development and test environments use explicitly labelled fictional reference choices. Other environments return unavailable until Supplier, Warehouse and Product owners provide approved reference integrations. REAL mode never falls back to browser fixtures.
- REAL Purchasing Manager sessions can view their persisted Drafts on P01, create/edit them on P04, and inspect read-only Draft details on P05. P02, P03, and P06-P11 show explicit unavailable states in REAL mode; they do not use demo fixtures.
- Unit prices and calculated amounts are omitted from the REAL request and database model pending TBD-12.
- `20261204080609_PurchasingDraftOrders` adds `PurchaseOrders` and `PurchaseOrderLines`. It was applied to the local `aurevix_db` during the separately authorized local database setup; do not infer its status on another environment.
- Backend tests use an isolated SQLite test database. They do not replace PostgreSQL end-to-end checks.

Still unresolved: approved Supplier/Warehouse/Product reference APIs and identifiers, cross-user Draft visibility, audit expectations, date policy, and pricing/quote rules. P02, P03, P06-P11 also depend on agreed stock, report, quote, proposal, history, chat, account, shipment, receipt, and invoice contracts. Current Development sample references are not authoritative production master data.

Labels used below:

- **CONFIRMED** — verified in current source or current approved repository documentation.
- **PROPOSED** — a contract or design for owner/team review; not an existing API or team decision.
- **UNRESOLVED** — requires a decision from the named owner or team before dependent implementation.

## 1. Approved pilot scope

**CONFIRMED:** The pilot is Purchasing P04 in REAL Mode: create a Draft PO, retrieve it, edit an existing Draft, persist its header and lines in PostgreSQL, validate on both client and server, and require authentication plus Purchasing authorization.

Approval/rejection, supplier dispatch/acceptance, receiving, stock adjustments, broader lifecycle transitions, and financial calculations affected by TBD-12 are excluded. Preserve the current P04 layout and DEMO behavior. No supplier, warehouse, product, authentication, or other module is to be reimplemented here.

## 2. Existing P04 inventory

Verified in `src/frontend/src/modules/purchasing/pages/PurchaseOrderEditor.tsx`, `domain.ts`, `types.ts`, `utils/drafts.ts`, `services/workspaceService.ts`, and `PurchasingModule.tsx`.

| Field/control | Current source and behavior | Required today in DEMO | REAL pilot treatment |
|---|---|---:|---|
| Supplier | `data.suppliers`; select by fixture ID | Yes | Requires Supplier-owned reference data; active-only selection is proposed |
| Destination warehouse | `data.warehouses`; select by fixture ID | Yes | Requires Warehouse-owned reference data; active-only selection is proposed |
| Expected delivery date | `expectedOn`; optional date input | No | Keep optional unless owner confirms otherwise |
| PO reference | Read-only; demo reference generated on save | N/A | Server-generated; never accept from client |
| Order date | Read-only current/demo record date | N/A | Server-generated creation timestamp/date; timezone/display policy to confirm |
| Currency | Read-only “LKR - fictional demo prices” | N/A | Keep existing presentation, but do not imply a final payable amount; currency policy unresolved |
| Product lines | `lines[]`: product ID, quantity, unit price | At least one line | Product ID and quantity are required. Product selection requires product owner’s contract |
| Quantity | Whole number; current UI limit 1–1,000,000 | Yes | Validate positive bounded quantity server-side; upper limit needs confirmation |
| Unit price | Required positive string; up to two decimals; `priceToCents` | Yes | **UNRESOLVED:** current UI requires it and calculates line subtotals, but final money/quotation policy is TBD-12. Do not calculate or persist final totals until decision. Preserve the DEMO behavior; decide whether REAL price is omitted, optional quotation evidence, or required before enabling REAL submit |
| Line subtotal / other charges / final payable total | Demo subtotal; other charges not calculated; final total unavailable | Derived in DEMO | No REAL calculation in this pilot |
| Notes | Optional, maximum 2,000 characters in current validation | No | Keep optional with agreed server limit |
| Source reference | Optional route-derived alert/proposal reference | No | **UNRESOLVED:** references DEMO proposal/alert records; do not submit fixture references to REAL APIs |
| Add/remove lines | One to 50 lines in UI; cannot remove last line | At least one line | Keep the interaction; server enforces agreed maximum and duplicate-product rule |
| Submit for approval | Disabled | N/A | Remains disabled/unavailable; pilot only saves Draft |

Current DEMO validation in `utils/drafts.ts` checks known fixture supplier/warehouse/product IDs, optional ISO date shape, notes/reference length, 1–50 lines, unique product per line, whole quantity 1–1,000,000, and positive LKR prices with at most two decimal places. `saveDraft` in `workspaceService.ts` validates again, limits saved drafts, and persists a versioned localStorage envelope. The REAL workspace adapter currently throws “Purchasing API is not connected. No demo data is used in REAL mode.”

## 3. Proposed Purchasing API contract

All routes below are **PROPOSED**, not implemented. The exact route convention should be checked against the API owner’s agreed conventions.

### Routes

| Method and route | Purpose | Access |
|---|---|---|
| `POST /api/purchasing/purchase-orders/drafts` | Create a Draft PO | Authenticated; proposed role policy `PurchasingManager` |
| `GET /api/purchasing/purchase-orders/{id}` | Retrieve a PO for P04 edit/review | Authenticated; proposed role policy `PurchasingManager`; enforce owner/tenant scope if policy requires it |
| `PUT /api/purchasing/purchase-orders/{id}/draft` | Replace editable Draft fields/lines | Authenticated; proposed role policy `PurchasingManager`; record-level access check; only Draft status |

**PROPOSED create/update request** (JSON):

```json
{
  "supplierId": "<owner-issued supplier ID>",
  "warehouseId": "<owner-issued warehouse ID>",
  "expectedDeliveryDate": "2027-01-15",
  "notes": "Optional purchasing note",
  "lines": [
    { "productId": "<owner-issued product ID>", "quantity": 12 }
  ]
}
```

`supplierId`, `warehouseId`, at least one line, each `productId`, and each positive quantity are proposed required fields. Date, notes and line maximum need confirmation. The request deliberately has no `id`, `reference`, `status`, `createdBy`, `updatedBy`, timestamps, role, approval, receipt, stock, or calculated amount fields.

**UNRESOLVED price treatment:** The existing editor requires a unit price. The pilot contract omits price until TBD-12 is resolved. Before REAL P04 is enabled, owners must decide whether to (a) retain the field but prevent REAL submission until a quote/price contract exists, (b) save an explicitly quoted unit price without computing totals, with an agreed source/precision, or (c) make price optional for Drafts. Do not silently present a derived subtotal as an approved financial amount.

**PROPOSED response** for create, retrieve, and update:

```json
{
  "id": "<server-generated ID>",
  "reference": "<server-generated reference>",
  "status": "Draft",
  "supplier": { "id": "<supplier ID>", "name": "<current display name>" },
  "warehouse": { "id": "<warehouse ID>", "name": "<current display name>" },
  "expectedDeliveryDate": "2027-01-15",
  "notes": "Optional purchasing note",
  "lines": [
    { "id": "<server-generated line ID>", "product": { "id": "<product ID>", "code": "<code>", "name": "<name>", "unit": "<unit>" }, "quantity": 12 }
  ],
  "createdAtUtc": "<server timestamp>",
  "updatedAtUtc": "<server timestamp>",
  "createdByUserId": "<authenticated user ID>"
}
```

Amounts are intentionally absent pending the pricing decision. Include creator identity in the response only if approved by the shared identity/privacy owner. Use the repository’s existing API JSON conventions, which have not yet been specified for Purchasing.

### Status and error behavior

**PROPOSED:** `201 Created` with a Location header for POST; `200 OK` for GET/PUT; `400 ValidationProblemDetails` for invalid fields; `401` unauthenticated; `403` role/record scope denied; `404` unknown or inaccessible ID (avoid exposing another user’s records); `409 Conflict` if the record is no longer Draft or an optimistic concurrency token is stale; `500` generic safe error with correlation ID, never exception/secret details.

The API always assigns `Draft` at creation, generates ID/reference/timestamps, takes user identity from the validated JWT, and ignores/rejects unknown request properties according to a coordinated JSON policy. It never accepts status, approval actor, role, reference, price total, or stock values from the client. PUT updates only the approved Draft fields and reconciles lines transactionally. No approval, supplier notification, stock reservation, receiving, or stock update occurs.

**Concurrency proposal:** add a server-side concurrency token (PostgreSQL xmin/row version or an explicit version field) only after the team chooses the convention. Return 409 for stale edits. This is a proposal, not an existing pattern in Purchasing.

## 4. External reference-data dependencies

Current backend searches found no Supplier, Warehouse, or Product entity/catalog endpoints for P04. The Warehouse KPI routes are not reference-data APIs. Admin product documentation (`docs/admin-products.md`) says the Admin product/reference workspace is still fictional DEMO data and has no backend catalog. Admin product UI appears to own product catalog/reference presentation, but **product master-data authority must be confirmed**; this document does not grant Purchasing ownership.

### Supplier owner — proposed lookup contract

- **Need:** stable ID, display name, active/eligible status. Nothing else is required for P04 selection.
- **Actual endpoint:** none found in backend source.
- **PROPOSED:** authenticated `GET /api/suppliers?status=active&search=<text>&page=<n>&pageSize=<n>` returning `{ items: [{ id, name, isActive }], page, pageSize, total }`.
- **Owner questions:** what is the canonical ID type; is there an existing Supplier model elsewhere; which statuses permit a Purchasing Draft; can Purchasing see all active suppliers; should search/paging be shared conventions?

### Warehouse owner — proposed lookup contract

- **Need:** stable ID, display name and optionally warehouse code; active/selectable status.
- **Actual endpoint:** no Warehouse reference-data endpoint found. `GET /api/warehouse/kpi/dashboard` and related KPI endpoints do not provide this contract and are role-limited to Admin/Warehouse roles.
- **PROPOSED:** authenticated `GET /api/warehouses?status=active&search=<text>&page=<n>&pageSize=<n>` returning `{ items: [{ id, code, name, isActive }], page, pageSize, total }`.
- **Owner questions:** canonical ID and active criteria; which warehouses a Purchasing Manager may select; branch/location scope; should destination visibility vary by user?

### Product-data owner — proposed lookup contract

- **Need:** stable ID, product code/SKU, display name, unit of measure, active/orderable status.
- **Actual endpoint:** no backend product endpoint or entity found. `docs/admin-products.md` documents an Admin-owned fictional product/reference catalog without backend persistence. **UNRESOLVED:** confirm whether Administration owns the canonical product master or another designated owner does.
- **PROPOSED:** authenticated `GET /api/products?status=active&search=<text>&page=<n>&pageSize=<n>` returning `{ items: [{ id, code, name, unitCode, unitName, isActive }], page, pageSize, total }`.
- **Owner questions:** confirm product-data owner, ID type, active/orderable semantics, unit-of-measure source, and whether products are globally available or branch/warehouse scoped.

Do not create these endpoints in Purchasing or duplicate their entities. If owners expose a different approved contract, Purchasing should consume it.

## 5. Database design proposal

### Existing architecture

**CONFIRMED:** One ASP.NET Core API project, one `ApplicationDbContext`, PostgreSQL provider, and a single EF migration history. Existing `ApplicationDbContext` contains ASP.NET Identity, `AuthenticationSessions`, and `AuditEvents`; no purchasing/reference entities are present. Current migrations are authentication-focused. Current API target is `net10.0`; EF model snapshot annotation still says EF `8.0.34`, which should be investigated before generating the next migration.

### Proposed Purchasing-owned records

All field names and limits here are **PROPOSED** and require schema review.

**PurchaseOrder**

- `Id`: server-generated UUID primary key (confirm project-wide key convention).
- `Reference`: server-generated unique human-readable identifier; format/sequence policy to decide.
- `Status`: required server-assigned enum/string, initially only `Draft`; check constraint or enum strategy to agree.
- `SupplierId`, `WarehouseId`: required external IDs; type must match owners’ canonical IDs.
- `ExpectedDeliveryDate`: nullable PostgreSQL `date`.
- `Notes`: nullable bounded text.
- `CreatedByUserId`: required FK to Identity user if shared database; derived from authenticated principal.
- `CreatedAtUtc`, `UpdatedAtUtc`: required UTC timestamps from server.
- `ConcurrencyVersion`: optional, based on team concurrency convention.
- Indexes: unique `Reference`; `(Status, UpdatedAtUtc)` for draft listing; `(CreatedByUserId, UpdatedAtUtc)` if user scoping is approved; indexes on external reference IDs.

**PurchaseOrderLine**

- `Id`: server-generated UUID primary key.
- `PurchaseOrderId`: required FK to PurchaseOrder with cascade-on-parent-delete only if hard delete is approved; otherwise restrict/soft-delete policy.
- `ProductId`: required external ID, type matches Product owner.
- `Quantity`: required positive integer/numeric; precision and maximum need business/owner confirmation.
- Unique `(PurchaseOrderId, ProductId)` only if one-line-per-product rule is approved beyond the current DEMO convention.
- **No final totals, tax, freight, discount, receipt, or stock fields** in this pilot. Unit-price persistence is blocked pending the decision in section 3.

### Shared versus separate database

**Recommendation based on current architecture:** use the existing shared PostgreSQL database and coordinated EF migration history because the repository currently has one API, one `ApplicationDbContext`, and one database configuration. If owner-controlled Supplier/Warehouse/Product tables are later mapped into this same database and their owners approve it, relational FKs can enforce references.

Do not add FKs to tables that do not exist. First align ID types, schema/table ownership, deletion semantics, and migration responsibility with each owner. If any reference data remains in another service/database, Purchasing should store the approved external ID and validate it through the owner’s API; no cross-database FK is possible. Avoid copying master data as a second source of truth. Decide what happens to a referenced supplier/product/warehouse that becomes inactive after a Draft is saved.

## 6. REAL Mode routing proposal

**CONFIRMED:** `App.tsx` currently mounts `PurchasingModule` only for a demo `PurchasingManager`. `PurchasingModule.tsx` composes all P01–P11 routes, so mounting it for REAL wholesale would expose unfinished screens even though adapters reject.

**PROPOSED:** keep the existing DEMO condition unchanged. Add a distinct REAL Purchasing entry gated by `session.mode === 'real'` and `session.user.roles.includes('PurchasingManager')`, but mount a narrow `RealPurchasingPilot`/P04-only route component. Permit only the P04 create/edit and P04-backed retrieval needed for editing. Direct navigation to other P01–P11 routes in REAL mode should render an explicit “not implemented” boundary, never DEMO fixtures. Backend authorization remains authoritative; frontend role checks are only navigation guards.

The login and JWT implementation should remain unchanged. Validate the request’s user ID from the authenticated principal. Do not trust role/owner values in the body.

## 7. Security requirements

- `[Authorize(Roles = "PurchasingManager")]` or a shared named policy approved by Administration; do not copy role/permission logic into a Purchasing-only authorization system.
- Validate role from signed claims and, if required by existing session policy, current active user/role state server-side.
- Enforce user/location/tenant record scope in the service; do not rely on hidden controls.
- For get/update, return 404 for unauthorized/inaccessible order IDs to avoid enumeration, if consistent with shared API conventions.
- Validate every external ID against its owning source and current selectable status server-side. Client-loaded option lists are not authorization.
- Bound payload size, note length, lines, and quantities; use DTOs and `ValidationProblemDetails` without leaking SQL/provider errors.
- Perform header/line writes in one DB transaction. Do not expose Identity hashes, stamps, or JWTs in order DTOs/logs.
- Record actor/timestamps server-side. Any audit-event integration must follow the Administration audit contract and must not invent a new shared audit shape.
- Do not persist data in localStorage in REAL Mode or fall back to fixture data when an API fails.

## 8. Test and acceptance plan

Use a disposable test PostgreSQL database or an approved isolated integration-test container/service. Do not use a teammate/shared database or the developer’s current `aurevix_db` for automated destructive tests. Existing backend tests use ASP.NET Core test infrastructure and SQLite; determine whether provider-specific PostgreSQL constraints require a separate disposable PostgreSQL integration suite.

Required cases:

1. Anonymous POST/GET/PUT returns 401.
2. Authenticated PurchasingManager can create, fetch, and update a Draft.
3. Authenticated non-Purchasing role is denied; user-supplied role/status has no effect.
4. Valid creation persists header/lines atomically; GET after refresh and API restart returns the same record.
5. Missing supplier/warehouse/product, inactive/unknown references, empty lines, invalid quantity, over-limit notes/lines and malformed date return field errors.
6. Update succeeds for a Draft; update of a non-Draft or stale version returns the agreed conflict response; GET/PUT for another user’s unauthorized record is not disclosed.
7. A failed line/reference write leaves no partial header or lines.
8. No approval, dispatch, Supplier notification, receipt, or stock movement is created.
9. REAL frontend sends only approved API DTOs, renders loading/success/validation/network/server errors, reloads persisted data, and never writes Purchasing REAL data to localStorage or uses fixtures.
10. Existing DEMO P04 create/edit/localStorage behavior and other role routes remain unchanged; DEMO makes no `/api` requests.
11. Run backend tests/build, Purchasing lint/typecheck, Node tests, DEMO/REAL builds, and real browser integration against disposable data. Do not claim manual database persistence until verified end-to-end.

## 9. Proposed implementation file plan

Exact repository locations to review before implementation; some are new and some are existing. No files were created/changed in these locations as part of this preparation except this proposal document.

**Backend, Purchasing-owned:**

- `src/backend/Aurevix.Api/Modules/Purchasing/Orders/Models/PurchaseOrder.cs` (new)
- `src/backend/Aurevix.Api/Modules/Purchasing/Orders/PurchaseOrderLine.cs` (new)
- `src/backend/Aurevix.Api/Modules/Purchasing/Orders/Services/PurchaseOrderService.cs` (new)
- `src/backend/Aurevix.Api/Modules/Purchasing/Orders/Controllers/PurchaseOrdersController.cs` (new)
- `src/backend/Aurevix.Api/Modules/Purchasing/Orders/Contracts/CreateDraftPurchaseOrderRequest.cs` (new)
- `src/backend/Aurevix.Api/Modules/Purchasing/Orders/Contracts/UpdateDraftPurchaseOrderRequest.cs` (new)
- `src/backend/Aurevix.Api/Modules/Purchasing/Orders/Contracts/PurchaseOrderResponse.cs` (new)
- `src/backend/Aurevix.Api/Data/ApplicationDbContext.cs` (existing shared context; coordinate before changing)
- `src/backend/Aurevix.Api/Data/Migrations/<timestamp>_PurchasingDraftOrders.cs` and generated designer/snapshot (new, only after approval)
- `src/backend/Aurevix.Api.Tests/Modules/Purchasing/PurchaseOrdersTests.cs` (new)
- If reference validation needs interfaces: `src/backend/Aurevix.Api/Modules/Purchasing/References/IReferenceDataValidator.cs` (new abstraction; implementations/contracts require owner agreement)

**Frontend, Purchasing-owned:**

- `src/frontend/src/modules/purchasing/pages/PurchaseOrderEditor.tsx` (existing; retain form/design and add REAL-aware saving/error states)
- `src/frontend/src/modules/purchasing/services/realPurchasingService.ts` (new unless shared service convention prefers a focused extension to an existing adapter)
- `src/frontend/src/modules/purchasing/types/domain.ts` (existing; DTO/input and pilot service types if needed)
- `src/frontend/src/modules/purchasing/PurchasingModule.tsx` (existing DEMO workspace; avoid routing REAL through its all-screen route table)
- `src/frontend/src/modules/purchasing/pages/RealPurchasingPilot.tsx` (new narrow REAL-only pilot shell/page route)
- `src/frontend/src/App.tsx` (shared route integration; requires shared-owner approval and smallest possible addition)
- `src/frontend/tests/purchasing-real.browser.mjs` (existing test harness; extend only with isolated real pilot scenarios)
- `src/frontend/tests/purchasing-real.test.ts` (new or existing typed service test as the harness supports)

External owners’ controllers/entities and shared auth files are not in the Purchasing implementation list. Obtain contracts/approval rather than editing those modules.

## 10. Team review requests

### Supplier owner

Please confirm the canonical supplier ID and source, active/selectable definition, Purchasing visibility scope, and whether an authenticated searchable/paged supplier lookup can return `{ id, name, isActive }`. Confirm whether a Supplier FK is appropriate in the shared database or Purchasing must validate the ID through an API. No Supplier entity or endpoint is assumed to exist.

### Warehouse owner

Please confirm the canonical warehouse ID, code/name fields, active/selectable semantics, and which warehouses a Purchasing Manager may choose. Review the proposed lookup response `{ id, code, name, isActive }` and whether shared-database FK or API validation is the supported boundary. This pilot does not receive goods or change stock.

### Product-data owner (to be confirmed)

`docs/admin-products.md` documents an Admin product/reference demo catalog but no backend catalog. Please confirm the authoritative Product owner, canonical product ID/code, unit-of-measure source, active/orderable status, and whether choices are branch/warehouse-scoped. Review a minimal `{ id, code, name, unitCode, unitName, isActive }` lookup. Purchasing will not duplicate Product entities.

### Administration/backend coordinator

Please confirm the role policy for Draft create/read/update, record visibility (creator-only vs Purchasing-wide), shared error/DTO/ID/concurrency conventions, and audit-event expectations. Confirm shared DB/migration ownership and external-reference FK strategy. Review REAL routing isolation so only P04 is exposed. Also reconcile the current EF model snapshot version annotation (`8.0.34`) with the current `.NET 10`/EF Core packages before a Purchasing migration is generated.

## 11. Open decisions and risks

- **UNRESOLVED TBD-03:** Which Purchasing users may create, see, or edit another user’s Draft?
- **UNRESOLVED TBD-12:** Is unit price required at Draft time? Can a price be stored without totals, and what quote/version/currency/precision rules apply?
- **UNRESOLVED reference ownership:** Product master-data owner and all canonical reference IDs/contracts.
- **UNRESOLVED schema boundary:** shared DB and owner-approved FKs versus separately validated service IDs; deletion/inactivation behavior.
- **UNRESOLVED validation:** maximum lines/quantity, duplicate products, notes limit, expected-date restrictions, reference format and concurrency behavior.
- **Risk:** current P04 line price/subtotal UI is demo-specific and cannot simply be wired into REAL mode without the pricing decision.
- **Risk:** existing database currently has no Purchasing tables. Adding them requires a reviewed migration and coordinated shared `ApplicationDbContext`/snapshot update.
- **Risk:** docs `architecture-and-data.md` and `open-decisions.md` contain historical `.NET 8` descriptions; source project now targets `net10.0`. Documentation should be reconciled separately by its owner.

## 12. Recommended implementation sequence

1. Obtain owner answers for Supplier, Warehouse, Product identity/lookup, Purchasing visibility, and P04 price treatment.
2. Agree route/DTO/error/auth/concurrency conventions with the backend/Admin coordinator; confirm the shared DB and migration strategy.
3. Review the proposed entity/FK design with all affected owners; update the shared ER model before coding.
4. Implement and test the API and migration on a disposable PostgreSQL database, including authorization, reference validation, transactional persistence, and Draft-only edit rules.
5. Add the narrow REAL P04 route and typed REAL adapter while leaving the existing DEMO path intact; REAL API failures must remain visible and never fall back to fixtures.
6. Run end-to-end tests and verify persisted data survives reload and API restart. Review the diff and documentation with the team.
7. Stop after P04 passes and request approval before enabling other Purchasing screens in REAL Mode.

**Readiness:** preparation is complete, but implementation is **blocked on owner review** of reference-data contracts/IDs, Purchasing record visibility, and REAL price treatment. The API and database design can proceed once those decisions are recorded. No code, migration, database record, or runtime behavior was changed by this proposal.
