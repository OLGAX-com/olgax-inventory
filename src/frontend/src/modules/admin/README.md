# Admin module

The Admin role manages users, roles, locations, the product catalog and its own account, and reads the dashboard, reports and audit history. The code works in two modes: Real Mode calls the API, Demo Mode uses sample data that disappears after a reload.

## Where to find a feature

| Screen                          | Page                                                                                          | Rules and limits                                      | API service                         | Backend                                                    |
| ------------------------------- | --------------------------------------------------------------------------------------------- | ----------------------------------------------------- | ----------------------------------- | ---------------------------------------------------------- |
| Dashboard (A02)                 | `pages/AdminOverviewPage.tsx`                                                                 | `services/dashboardResponse.ts` checks the API answer | `services/adminDashboardService.ts` | `Modules/Admin/Dashboard/`                                 |
| User accounts (A03)             | `pages/UserAccountsPage.tsx`, `components/AccountForm.tsx`                                    | `utils/accountRules.ts`                               | `services/adminAccessService.ts`    | `AdminUsersController`, `Validation/AdminUserValidator.cs` |
| Roles and permissions (A05)     | `pages/RolesPermissionsPage.tsx`, `components/RoleAccessForm.tsx`                             | `utils/access.ts`                                     | `services/adminAccessService.ts`    | `Modules/Admin/Access/`                                    |
| Account settings (A04)          | `pages/AdminAccountSettings.tsx`                                                              | `utils/settings.ts`                                   | `services/adminSettingsService.ts`  | `AdminAccountSettingsController`                           |
| Branches and warehouses (A06)   | `pages/AdminLocations.tsx`, `components/LocationForm.tsx`                                     | `utils/locations.ts`                                  | `services/adminLocationService.ts`  | `MasterData/`                                              |
| Products (A07)                  | `pages/AdminProductCatalog.tsx`, `components/ProductForm.tsx`, `components/VariantEditor.tsx` | `utils/products.ts`                                   | `services/adminProductService.ts`   | `MasterData/`, `ProductVariantService`                     |
| Categories, brands, units (A08) | `pages/AdminReferences.tsx`, `components/ReferenceForm.tsx`                                   | `utils/references.ts`                                 | `services/adminProductService.ts`   | `MasterData/`                                              |
| Audit logs (A09)                | `pages/AdminAuditLogs.tsx`, `hooks/useAuditLog.ts`                                            | `utils/audit.ts`                                      | `services/adminAuditService.ts`     | `Modules/Admin/Controllers/`                               |
| Reports (A10)                   | `pages/AdminReports.tsx`                                                                      | `utils/reports.ts`                                    | `services/adminReportService.ts`    | Demo Mode only                                             |
| Private chat (A11)              | `chat/SharedAdminChat.tsx`                                                                    | `purchasing/chat/limits.ts`                           | shared chat                         | `Shared/Chat/`                                             |

`pages/AdminDashboard.tsx` is the frame of the portal. It shows the menu and selects the page from the URL. The length limits of all forms are in `utils/adminLimits.ts`; the server checks the same limits.

## How a page works

1. The page asks its service for data through `hooks/useAdminData.ts`, which also handles loading, errors and Retry.
2. The user fills in a form component. A function in `utils/` checks the values and returns one message for each field.
3. `hooks/useFormSave.ts` sends the values and blocks a second click. Server messages are shown next to the matching field.
4. A 401 answer ends the session through `onSessionEnded`.

`services/demo/` and `data/mocks/` contain everything that belongs to Demo Mode. A failed Real request never falls back to it.

## Tests

From `src/frontend`:

```powershell
npx tsx --test tests/admin*.test.ts
```

The rules have their own tests in `tests/admin-rules.test.ts`. The API part is tested in `src/backend/Aurevix.Api.Tests` (`Admin*Tests.cs`).

## Icons

The icons are exports from the Figma file in `public/figma-assets/admin/`. Each map in `assets/` gives a file a name; `components/AdminIcon.tsx` draws it. Dashboard icons:

| SVG         | Original Figma layer(s)                             | Used by                      |
| ----------- | --------------------------------------------------- | ---------------------------- |
| `d91d2.svg` | `999:228` Logout icon                               | Sidebar footer               |
| `11309.svg` | `I25:6;13:60` layout-dashboard                      | Dashboard navigation         |
| `6182e.svg` | `I25:6;13:66` package                               | Products navigation          |
| `1a2bf.svg` | `I25:6;13:72` users                                 | Users & Roles navigation     |
| `13043.svg` | `I25:6;13:77` warehouse                             | Branches navigation          |
| `74765.svg` | `I25:6;13:81` chart-column                          | Reports navigation           |
| `2542f.svg` | `I25:6;13:87` settings                              | Settings navigation          |
| `b7741.svg` | `I25:6;978:229`, `972:3645` message-circle          | Chat navigation/action       |
| `254bc.svg` | `I25:51;13:99` search                               | Header search                |
| `4a2bb.svg` | `I25:51;13:103` Notification button                 | Header notifications         |
| `5bc4c.svg` | `I25:51;13:109` sun                                 | Theme control                |
| `ca120.svg` | `I25:51;13:116` chevron-down                        | Account menu                 |
| `72346.svg` | `25:91` shield                                      | Overview notice              |
| `39902.svg` | `25:100` package                                    | Total Products KPI           |
| `ab06a.svg` | `25:110` alert-triangle                             | Low-Stock KPI                |
| `5db8a.svg` | `25:119` shopping-cart                              | Pending POs KPI              |
| `28ec2.svg` | `25:128` arrow-left-right                           | Today's Movements KPI        |
| `f5d21.svg` | `25:135` wallet                                     | Active Branches KPI          |
| `0dc50.svg` | `I25:143;13:15` chevron-down                        | Illustrative period label    |
| `6d001.svg` | `I25:143;13:33` Illustrative stock trend line       | Movement plot                |
| `e0b1b.svg` | `25:176` activity                                   | Stock Flow                   |
| `8b179.svg` | `I25:184;12:35` State dot                           | Attention badge              |
| `638c5.svg` | `25:207` package                                    | First seller                 |
| `70a35.svg` | `25:218`, `25:229` package                          | Other sellers                |
| `619f4.svg` | `I25:242;13:39` package                             | Featured activity            |
| `fe343.svg` | `I25:242;13:46` clock                               | Featured activity time       |
| `9ce3e.svg` | `I25:242;13:50` arrow-up-right                      | Featured activity decoration |
| `cae9d.svg` | `25:258` shopping-cart                              | PO activity                  |
| `686a8.svg` | `25:265` shield                                     | Permissions activity         |
| `5fe58.svg` | `25:275` users                                      | Manage users action          |
| `f2608.svg` | `25:281/290/301/310/319`, `972:3643` arrow-up-right | Quick Action decorations     |
| `3e5fc.svg` | `25:285` building                                   | Manage branches action       |
| `bb93f.svg` | `25:294` package                                    | Product catalog action       |
| `76301.svg` | `25:305` shield                                     | Permissions action           |
| `7cc1c.svg` | `25:314` chart                                      | View reports action          |
