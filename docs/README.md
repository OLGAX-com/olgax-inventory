# AUREVIX project knowledge base

This is a source-traced guide to the **intended** AUREVIX Inventory Management System. It is not an implementation report or a substitute for an approved API, permission matrix, or physical database schema. Check current code and tests before claiming that a feature exists.

For the implemented manager portal, see [Warehouse Manager Real Mode](warehouse-manager-real-mode.md) for the API map, Windows setup and verification steps.

## Read in this order

1. [Requirements and roles](requirements.md) for scope, actors, and baseline behavior.
2. [Architecture and data](architecture-and-data.md) for planned layers, integrations, and ER relationships.
3. [Purchasing](purchasing.md) for the Purchasing Manager's scope and cross-module handoffs.
4. [Design references](design-references.md) for screen IDs and the live Figma file.
5. [Open decisions](open-decisions.md) before implementing workflows, permissions, or migrations.

## Evidence and status

The revised SRS calls itself **Version 1.0-RC, Stakeholder Review Candidate**. Its PDF page 2 says classes **B** (source-supported baseline) and **A** (recorded stakeholder planning decision) form the *current review baseline*; **V** diagram-derived details require reconciliation, **E** engineering elaborations need approval, and **OPEN** means a decision is missing. Formal sign-off is not evidenced. In these files, **baseline** means B/A in that review candidate, not that a feature is built or finally signed off. See SRS PDF pp. 1–2 and Appendix C, pp. 54–58.

Page citations below use **PDF page numbers starting at 1**, since printed page numbers differ. DOCX references use headings or figure captions because pagination depends on the viewer. Source IDs:

| ID | Source, purpose, version/status | Location relative to the project directory above `Code/` |
| --- | --- | --- |
| SRS | *AUREVIX Software Requirements Specification*: requirements, traceability, proposed architecture and data dictionary. Version **1.0-RC**, review candidate; revised DOCX and PDF are available. | `Document/AUREVIX_SRS_Editorially_Revised.pdf` |
| IR | *Interim Report, Level 2, AUREVIX*: project analysis, technology, UML and embedded SRS. No explicit version found; 198 PDF pages. Its implementation chapter is descriptive and does not establish tested completion. | `Document/Interim Documents/IT_27_Team Lumina.pdf` |
| PRES | *AUREVIX Inventory Management System*, Team Lumina interim presentation: scope, team allocation, tech stack and design samples. No explicit version found; 29 slides/PDF pages. | `Document/Interim Documents/Aurevix - IMS Project Presentation2_compressed.pdf` |
| STORIES | *Appendix E — User Stories*: role-specific intended functions. No declared release version; DOCX metadata revision 2. | `Document/AUREVIX_User_Stories_Appendix_E.docx` |
| UI | *Appendix C — User Interfaces*: desktop Light screenshots and captions for 39 screen groups; explicitly design evidence, not running software. No declared release version. | `Document/AUREVIX_Appendix_C_User_Interfaces_Full_Color.docx` |
| UML | *UML_Merged*: 26 pages of sequence, ER, class, use-case and activity diagrams. No explicit version found. | `UML/UML_Merged.pdf` |
| ER | *EDIT ER Diagram*: one-page, dense proposed ER model. No explicit version found. | `UML/ER/EDIT ER Diagram.pdf` |
| ROLES | *System Roles and Responsibilities*: two-page actor responsibility outline. No explicit version found. | `Roles/System Roles and Responsibilities.pdf` |
| WORK | *Team Work Distribution Chart* and *Frontend Work Distribution Chart*: five member/module assignments. No explicit versions found. | `Work distribution/Work_Distribution.pdf`; `Work distribution/Frontend_Work_Distribution_Chart.pdf` |
| FIGMA | Live AUREVIX design file, with overview, flows, foundations, components, wireframes, desktop/mobile screens, prototypes and handoff pages. It can change independently of the PDFs; no file version was established. | [Figma design](https://www.figma.com/design/tMWWOQTDuH2XsolSOPMaKH) |
| CODE | Repository at review time (`main`, `dcab646`): React/Vite login page with an ASP.NET Core Identity/JWT API and one Identity migration. All five business modules were added after that commit, so check the current source instead. | `Code/olgax-inventory/` |

The PDFs and DOCX files are **outside this Git repository** and are not copied here. Future teammates need access to those project materials to verify a citation. The OLGAX Git/GitHub/Docker handbook is available at project-root `Git_GitHub_Docker_Session_Handbook.pdf` for workflow advice; it is not a business-requirements source.

## Reading limits

- Text from UML pages 22–24 and the standalone one-page ER diagram is densely overlaid in PDF extraction. This guide uses only relationships also stated clearly in SRS §8.4 (PDF p. 44). Do not infer further keys, cardinalities, nullability, or constraints from the extracted drawing.
- The SRS embeds low-resolution overviews of the class/ER/use-case diagrams (PDF pp. 37, 40, 45, 51–52). Original standalone diagrams remain the place to inspect fine detail visually before database design.
- The UI DOCX contains desktop Light illustrations only; its own introduction says mobile screenshots are absent from that export. The live Figma file exposes mobile frames, but its exact revision and stakeholder sign-off were not verified.
- No final permission matrix, physical schema, API contract, measured test results, or formal SRS approval was supplied in the inspected sources.

The `admin-*.md` and `branch-manager-ui.md` files describe a feature on the day it was finished, so some file names in them have changed. For the current files, read [Project Structure](project-structure.md) and the README of the module.

For dated reports kept for reference, see `reports/historical/` (study notes from December 2026), `reports/supplier/` (Supplier completion reports) and [the team comparison of 17 December](reports/TEAM_DEVELOPMENT_COMPARISON.md). They describe the code on their own date.

For the separate frontend presentation mode, see [Demo mode](demo-mode.md). Real API and database requirements remain applicable to real mode.

For connecting the ASP.NET Core API to an explicitly selected Neon branch while keeping local PostgreSQL as the default, see [Neon development](neon-development.md).

For shared JWT session validation, server logout, Admin authorization and verification, see [Admin authentication Phase 1](admin-authentication-phase1.md).

For Real Mode A04 profile/password contracts, migration details and Phase 3 verification status, see [Admin authentication Phase 3](admin-authentication-phase3.md).

For A03 Users & Roles Real Mode contracts, latest-main reconciliation, migration and permission boundaries, see [A03 Users & Roles Real Mode](admin-users-permissions-real-mode.md).

For the implemented A06 frontend demo, its boundaries and verification commands, see [Admin Branches & Warehouses](admin-branches-warehouses.md).

For A06–A08 Real Mode API contracts, persistence and audit behavior, see [Admin Master Data Real Mode](admin-master-data-real-mode.md).

For the integrated reporting preview and data definitions, see [Admin Reports & Analytics](admin-reports-analytics.md).

For the session-only Admin messaging demo, registered recipients, privacy boundaries and verification, see [Admin Private Chat](admin-private-chat.md).

For the shared REAL private-chat API, approved cross-role contact policy, persistence, polling and migration instructions, see [Shared REAL Private Chat (Purchasing P09 integration)](purchasing-chat-real-mode.md).

For read-only fictional audit history and reciprocal Reports navigation, see [Admin Audit & Activity Logs](admin-audit-logs.md).

For reusable role-neutral portal UI, current role integration status, and safe adapter guidance, see [Shared Portal Modules](shared-portal-modules.md).

For the current code organization and role-to-domain mapping, see [Project Structure](project-structure.md).

For the source-archive review, duplicate-code findings, structural cleanup and verification limits, see [Code Review & Structure Cleanup](code-review-2026-12-12.md).

For the A02 Admin Dashboard Real Mode endpoint, data-source limits, authorization and Demo isolation, see [Admin Dashboard Real Mode](admin-dashboard-real-mode.md).
