# Supplier Portal in Real Mode

The Supplier role uses the shared Identity sign-in, JWT validation and revocation service. Supplier endpoints scope every read and write to the user ID in the validated principal. The username stored in session storage is only a refresh hint. A Secure, HttpOnly cookie is limited to the Supplier restore route. The server revalidates the session, user and roles during restoration.

## Order handoff

1. A Purchasing Manager saves a draft with a real Supplier username, an active warehouse and an active master-data SKU in Create PO. Legacy development samples remain draft-only.
2. In Proposals, the owner can issue an eligible revision after entering LKR prices and confirming the recipient. This creates a separate grant on the immutable revision. It preserves the original Draft-only database constraint, removes the draft from the editable queue and keeps buyer notes out of Supplier responses.
3. The Supplier responds in Purchase Order and records shipment progress in Order Tracking. Only the server's allowed transitions are offered. Shipment updates do not post inventory.
4. The receiving user must have an active assignment to the order warehouse. The existing receiving action checks quantities and SKUs for published orders and records receipt, stock updates for matching stock rows, and the notification together. Only the assigned Warehouse Manager can report damaged or expired quantities. Return reporting has no automatic credit, replacement or inventory posting.
5. An accepted order with exact receipt quantities and no returns can be invoiced once. Issuance records the timestamp and notifies the buyer. Both participants can use the browser print dialog to save the issued document as a PDF. Totals use the agreed unit prices and quantities, without tax, freight or payment processing.

A Supplier can save a private offer draft or send it to a named Purchasing Manager. Only that manager can review it. A revision request allows another edit. Approval records the decision without creating an Admin product. Chat is restricted to active Supplier and Purchasing Manager counterparts. Profile and notification preferences are persisted. Registered email stays under the shared account security flow. The workspace refreshes on focus, after writes, manually and every 30 seconds.

## Development setup

Follow [the development database procedure](../../../../../docs/neon-development.md). Only after reviewing and approving the new migration, apply it through the direct development connection. No automatic migrations run. In a Development PowerShell session in the API project, with the development target selected and the project built, run the one-time bootstrap.

```powershell
$env:ASPNETCORE_ENVIRONMENT = 'Development'
$env:AUREVIX_DATABASE_TARGET = 'neon-development'
$env:AUREVIX_NEW_USERNAME = Read-Host 'Development supplier username'
dotnet run --no-launch-profile --no-build -- --provision-supplier
Remove-Item Env:AUREVIX_NEW_USERNAME -ErrorAction SilentlyContinue
```

Use an interactive terminal. Enter the password only at the hidden prompt. Identity checks the password policy and stores its hash. The command exits without opening a web listener. It leaves an existing active Supplier unchanged and refuses incompatible accounts. Existing passwords are never reset. Standard login is the password check. For isolated automated development checks, the bootstrap also accepts an explicit local loopback target. It rejects other targets and environments.

## API surface

All business operations use the existing bearer token. Write requests use JSON. Conflict responses require a refresh before retrying.

| Method | Path | Purpose |
| --- | --- | --- |
| POST | /api/auth/supplier-session | Resume using the scoped cookie and X-Aurevix-Restore header set to 1 |
| GET | /api/supplier/workspace | Own profile, counterparts, orders with lines, receipts, returns, proposals and events |
| PUT | /api/supplier/profile | Update contact, company, theme and notification preferences |
| POST | /api/supplier/proposals | Save draft, submit or revise an offer |
| POST | /api/supplier/orders/{id}/response | Respond to an issued order |
| POST | /api/supplier/orders/{id}/shipment | Confirm a shipment update |
| POST | /api/supplier/orders/{id}/invoice | Issue a receipt-backed invoice |
| POST | /api/supplier/messages | Message a Purchasing Manager |
| POST | /api/supplier/messages/{contactId}/read | Mark incoming messages read |
| POST | /api/supplier/notifications/{id}/dismiss | Dismiss an incoming notification |
| GET | /api/purchasing/supplier-portal | Request the buyer's inbox, eligible drafts and issued orders |
| POST | /api/purchasing/supplier-portal/orders/{id}/release | Publish an owned revision with line prices |
| POST | /api/purchasing/supplier-portal/proposals/{id}/review | Approve, reject or request revision |
| POST | /api/purchasing/supplier-portal/messages | Message a Supplier |
| GET | /api/warehouse/supplier-returns/receipts | List returnable receipt lines at the manager's assigned site |
| POST | /api/warehouse/supplier-returns | Record receiptLineId, quantity, reason (Damaged or Expired) and note |

The existing login, logout and password-change routes manage the new scoped cookie. The existing warehouse restoration handler shares validation with the new route. Purchasing reference choices include real accounts, sites and SKUs. Draft listing and editing exclude released orders. The warehouse workspace and inbound receiving endpoint use the assigned warehouse for released orders. Existing admin and branch dashboard routes are unchanged.

## Persistence

The additive AddSupplierPortal migration introduces SupplierProfiles, SupplierOrders, SupplierOrderPrices, SupplierProposals, SupplierEvents and SupplierReturns with foreign keys to existing identities, purchase orders, revision lines and warehouse receipt lines. There is no import of demo records. The expected previous migration is 20261213154758_IntegrateAdminUsersAndRolePermissions.

Use the API test project for access denial, cookie restoration, proposal privacy, concurrency and chat tests. The PostgreSQL lifecycle test needs the test suite's disposable local PostgreSQL environment. Never point its administrative test connection at Neon.
