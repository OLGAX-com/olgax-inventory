# Open decisions and source discrepancies

The SRS is a **1.0-RC stakeholder review candidate**. Its Appendix C explicitly holds decisions needed before final approval. IDs below are from SRS Appendix C, PDF pp. 54–58; they are not assigned implementation tasks.

| ID | Decision needed | Work affected |
| --- | --- | --- |
| TBD-01/02 | Formal approvers/sign-off and final project naming across older Olgax materials | Documentation baseline |
| TBD-03 | Full permissions for seven roles and any read-only users | Backend authorization, UI access |
| TBD-04 | Supplier application reviewer and notification route: Admin scope versus Purchasing notification in sequence | Onboarding |
| TBD-05/06 | `SENT`/`Ordered`, supplier `ACCEPTED`, rejection, amendment, cancellation, reopen and close rules | PO and supplier state machines |
| TBD-07 | Whether StockRequest is a separate record or maps to StockTransfer | Branch/warehouse data contract |
| TBD-08/09/10 | Reserved/available/expired stock, batch/expiry records and any early-expiry discount scope | Stock schema and POS boundary |
| TBD-11 | Replenishment formula for on-hand, incoming/open orders, reservations, thresholds and supplier availability | Purchasing requirement calculations |
| TBD-12/13 | Quote/price history, tax/freight/rounding; partial receipt, rejected goods and PO closure | Money and receiving transactions |
| TBD-14 | Supplier visibility into low-stock alerts and proposals | Supplier data isolation |
| TBD-15/16/17/18 | Auth/reset/email policy; measurable performance; hosting (runtime now resolved); backup, retention and privacy | Shared infrastructure |
| TBD-19/20/21/22 | Acceptance evidence; optional model constraints; purchasing expense record; report metrics and average-cost formula | Testing, ER model and reporting |

## Reconcile before implementing

- **PO vocabulary:** SRS §4.4 (PDF p. 20) gives six canonical PO states, while UML purchasing sequence pp. 3–4 uses `SENT` and `ACCEPTED`. Keep supplier response separate until TBD-05/06 is resolved.
- **Supplier approval:** ROLES and STORIES include Admin oversight, while supplier sequence material routes application notice to Purchasing; the final reviewer and handoff are not settled (TBD-04). [SRS Appendix C, PDF p. 55; UML p. 12]
- **Stock request and lots:** UML request/receiving flows include request status, reservations, batch IDs and expiry dates; the ER model does not clearly include a separate `StockRequest` or batch entity. No physical schema should be inferred yet. [SRS §8.4, PDF p. 44; TBD-07–09, p. 56]
- **Purchasing expenses:** UML purchasing cost sequence references transaction/expense storage; SRS ER dictionary primarily identifies POs, receipts and invoices. The accounting boundary and record are open (TBD-21). [UML p. 4; SRS PDF p. 58]
- **Login identifier:** UI Appendix C §C.2 describes an email/password sign-in image, while current frontend code submits a `username` and Identity searches by username. Align design, API and account policy before treating either as the final user-facing contract. [UI Fig. C.1; CODE `src/frontend/src/App.tsx` and `src/backend/Aurevix.Api/Controllers/AuthController.cs`]
- **Runtime version resolved:** PRES p. 10 proposed .NET 8 or 9, while the team confirmed .NET 10 on 2026-10-22. The API now targets `net10.0` with compatible EF Core 10 packages; hosting and deployment details under TBD-17 remain open. [SRS TBD-17, PDF p. 57; team decision supplied in chat]

Formal sign-off, a complete RBAC matrix, current Figma revision approval, detailed API routes/DTOs, physical database constraints, configured email/SignalR channels, hosting settings and verified end-to-end test results were not available in the reviewed material. Keep them as open inputs, not inferred requirements.
