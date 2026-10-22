# UI and Figma references

The live [AUREVIX Figma design](https://www.figma.com/design/tMWWOQTDuH2XsolSOPMaKH) was accessible for metadata inspection. Its top-level pages are `00 Project Overview`, `01 User Flows & Navigation`, `02 Design Foundations`, `03 Component Library`, `04 Wireframes`, `05 Desktop UI Screens`, `06 Mobile UI Screens`, `07 Interactive Prototypes`, and `08 Developer Handoff`. This establishes **availability**, not implementation or final approval of every individual frame.

The SRS review baseline lists 39 screen groups across the five modules, designed for desktop/mobile and Light/Dark. The separate UI Appendix C exports only desktop Light figures and warns that metrics, sample orders and statuses are illustrative. The live Figma page also contains numerous variants and prototype states, so its frame count must not be interpreted as a new requirement count. [SRS §§1.4, 3.1, PDF pp. 7, 10–11; UI Appendix C introduction and Table C.1]

## Located design groups

| Area | Examples confirmed in live Figma metadata | Source counterpart |
| --- | --- | --- |
| Shared access | Login and Password Recovery, Light/Dark | UI Appendix C §C.2, Figs. C.1–C.2 |
| Admin | Dashboard, Roles and Permissions, User Accounts, catalogue, audit, reports | UI Appendix C §C.3; SRS Table 3.1 |
| Branch | Inventory, scan, request, history, exceptions | UI Appendix C §C.4; SRS Table 3.1 |
| Purchasing | P01–P08: order dashboard, low-stock center, reports, create/edit PO, details/approval, supplier comparison, suggestions/proposals, history/performance | UI Appendix C §C.5, Figs. C.17–C.24; SRS Table 3.1 |
| Warehouse | Stock dashboard, scan, adjustment, storage/bins, transfer, count, receiving, ledger | UI Appendix C §C.6; SRS Table 3.1 |
| Supplier | Portal, chat, order status, onboarding, profile/products, PO response, alerts/proposals, delivery/invoices | UI Appendix C §C.7; SRS Table 3.1 |

Useful verified Figma frame IDs: desktop Purchasing P01 `42:1300`, P02 `42:1610`, P04 `42:2274`, P05 `42:2610`; mobile Purchasing P01 `42:4432`, P02 `42:4720`, P04 `42:5308`, P05 `42:5590`. The `07 Interactive Prototypes` page lists flows A–G, including C (low-stock → PO create/edit → details/approval). The handoff page describes the technology baseline and design directories; it is a design artifact, not a settled package/version or working service.

Before implementing a screen, inspect its **current** Figma frame and the corresponding SRS requirement. Record any mismatch as a question. Do not infer validation rules, permissions, persisted transactions or successful backend integration from appearance or prototype interaction alone. A live Figma revision, design approvals and exact component tokens were not independently established during this inventory.
