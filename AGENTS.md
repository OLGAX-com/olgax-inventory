# AUREVIX — Instructions for Codex

> Scope: This file guides AI coding assistants working in the root of the `OLGAX-com/olgax-inventory` repository. Read it before proposing changes. Follow explicit user instructions and current repository files over outdated planning notes. Do not treat this file as proof that any planned feature has been implemented.

## 1. Project identity and goal

- Project: **AUREVIX Inventory Management System** (some older materials use **Olgax**).
- Academic context: **IN2901 Software Development Project**, Team Lumina / Group 27, Faculty of Information Technology, University of Moratuwa.
- Existing company repository: `https://github.com/OLGAX-com/olgax-inventory` (**do not create or rename the repository**).
- Goal: A role-based, multi-branch inventory system connecting branches, warehouses, purchasing, and external suppliers through shared data and workflows.
- Scope boundary: sales-related stock reductions are recorded; this project does **not** include a full point-of-sale or payment-processing system.

## 2. Source-of-truth hierarchy

Before implementation, use these in order:

1. **Current source code and tests in this repository** (inspect, don't assume).
2. **Team-approved decisions, issues, API contracts and documentation committed here**, if present.
3. **The final interim report / SRS, UML diagrams, roles/work-distribution documents, and approved Figma designs** supplied by the team.
4. **The OLGAX Git/GitHub/Docker session handbook** for workflow guidance.
5. Older proposal materials for historical context, not to override newer approved specifications.

Reference documents may not exist on disk or be accessible to Codex automatically. **If a needed document, diagram, or Figma frame is unavailable, request it or ask for a verified specification. Never claim to have inspected inaccessible sources.** Distinguish *confirmed requirement*, *proposed decision*, and *unresolved question*.

Start with [`docs/README.md`](docs/README.md) for the source register and citation limits. Its links cover requirements, architecture/data, Purchasing, design references, and open decisions. These summaries do not replace current code or final team-approved specifications.

Known reference names (not guaranteed present in this repository):
- `IT_27_Team Lumina.pdf` — interim report and embedded SRS.
- `Aurevix - IMS Project Presentation2_compressed.pdf` — project presentation.
- `UML_Merged.pdf` — design diagrams.
- `System Roles and Responsibilities.pdf`, `Work_Distribution.pdf`, `Frontend_Work_Distribution_Chart.pdf`.
- `Git_GitHub_Docker_Session_Handbook.pdf`.
- Figma design file: `https://www.figma.com/design/tMWWOQTDuH2XsolSOPMaKH` (access requires an available, authorized route).

## 3. Architecture and technology

- **Frontend:** React, Vite, TypeScript, single shared SPA with role-specific features.
- **Backend:** C# with ASP.NET Core Web API, one shared **modular** API (proposed foundation layout: `src/backend/Aurevix.Api`).
- **Database:** PostgreSQL with Entity Framework Core; one coordinated relational model and migration history.
- **Auth:** ASP.NET Core Identity, JWT, and backend-enforced role-based access control.
- **Planned integrations:** SignalR for supplier messaging/notifications; barcode scanning; dashboard charts; PDF/Excel/CSV reporting; Docker for repeatable environments.
- **Framework decision:** The team confirmed `.NET 10`/`net10.0` on 2026-10-22. The current API uses compatible EF Core 10 packages; coordinate later shared dependency changes with the team.
- Do not add infrastructure or large dependencies without explaining their purpose and obtaining approval.

Expected project organization (some directories currently contain only `.gitkeep`; verify state each time):

```text
src/
  frontend/
    src/
      app/ components/ layouts/ services/
      modules/{admin,branch,purchasing,warehouse,supplier}/
  backend/
    Aurevix.Api/
      Auth/ Common/ Data/
      Modules/{Admin,Branch,Purchasing,Warehouse,Supplier}/
    Aurevix.Api.Tests/
docs/
infrastructure/{docker,postgres}/
.github/workflows/
```

This is a **layout guide**, not evidence that frontend/backend apps, EF models, API endpoints, or Docker services already exist. Preserve the existing repository structure; propose migrations/renames before executing them.

## 4. Roles, domain ownership, and collaboration

System user roles include **Admin**, **Branch Manager**, **Purchasing Manager**, **Warehouse Manager**, **Branch Staff**, **Warehouse Staff**, and **Supplier**. Actual permissions need a team-approved matrix; never grant operations based only on UI visibility.

Module ownership:
- **Administration:** users, authentication, permissions, central oversight.
- **Branch:** branch inventory, branch stock requests, staff activity.
- **Purchasing:** purchasing needs, low-stock alerts, supplier comparisons, purchase orders, approvals, costs, and order tracking.
- **Warehouse:** warehouse stock, locations, adjustments, receiving/transfers.
- **Supplier:** supplier portal, purchase-order responses, delivery information, live chat.

The current user primarily develops **Purchasing** and coordinates the **shared ER/database diagram**. Treat other teammates' module implementations, screens, and business logic as **out of scope unless explicitly assigned**. Do not modify another teammate's module without explicit user approval. Shared authentication, database entities, cross-module DTOs, shared UI components, global navigation, and tooling require coordination with their owners before significant changes.

## 5. Purchasing module: supported requirements

The interim-report user stories describe these Purchasing Manager capabilities:

1. Monitor purchasing requirements using stock levels, reorder thresholds, and pending order quantities.
2. Review low-stock notifications and prioritize replenishment.
3. Compare suppliers by price, availability, and purchase history; communicate or request quotations.
4. Review purchasing suggestions and supplier proposals.
5. Create purchase orders with supplier, destination warehouse, and quantities.
6. Edit eligible draft purchase orders, approve eligible orders, and issue approved orders to suppliers.
7. Review supplier responses and delivery updates, and monitor purchasing costs, history, and reports.

Purchase-order stages mentioned in the report include **Draft, Approved, Ordered, Partially Received, Received, Closed**. **Do not invent or hard-code exceptional transitions, supplier acceptance behavior, or authority to approve** without a confirmed specification.

Important cross-module boundaries: Warehouse is responsible for receiving and physical stock changes; Supplier owns supplier-facing responses and delivery updates; Admin owns authorization conventions. The Purchasing module should integrate through agreed contracts rather than implementing those modules itself.

## 6. Important open decisions — ask, don't guess

The final SRS contains a TBD register. Examples requiring clarification before dependent implementation:

- **TBD-03:** complete role/permission matrix.
- **TBD-04:** who reviews supplier applications and the approval sequence.
- **TBD-05/06:** mapping `SENT` / `Ordered`, supplier `ACCEPTED`, rejection, amendments, cancellations, and closure conditions.
- **TBD-07:** identity and representation of stock requests vs transfers.
- **TBD-11:** low-stock/replenishment formula considering incoming, reserved, and open-order quantities.
- **TBD-12:** quotation revisions and tax/discount/freight/rounding policy.
- **TBD-13:** how partial receipts, damaged goods and stock posting affect PO closure.
- **TBD-14:** which supplier-facing data and alerts a supplier is allowed to see.

Do not turn suggested examples into official rules. Mark mock data and temporary UI states clearly, and don't present them as real persisted transactions.

## 7. Coding standards and security

- Use **TypeScript types** for frontend domain contracts and clear, reusable feature components.
- Keep **API/domain/business rules server-side**; frontend route guards are not a security boundary.
- Validate inputs and use consistent error responses; do not trust client-submitted user roles, approval states, product prices, or stock quantities.
- Keep configuration outside application code; never hard-code passwords, access tokens, connection strings, or secrets. Keep `.env`/secret config out of Git; maintain safe `.env.example` placeholders.
- Favor small changes, descriptive names, consistent formatting, and simple modular organization over premature complexity. Apply SOLID where appropriate, DRY, KISS, and separation of concerns; reuse existing components and services. Preserve compatibility with existing APIs and follow the approved AUREVIX architecture and documentation.
- Do not silently change database schemas or create EF migrations affecting another module. Coordinate entity naming, relationships, constraints, and migrations first.
- Match approved Figma designs and shared components when they are actually available; do not invent UI details and attribute them to Figma.
- Explain and verify any dependency installs. Avoid generating broad placeholder features that look complete but do not work.

## 8. Git and safe execution

- Before changes, inspect `git status`, the current branch, and relevant project files.
- Always create a **short-lived `feature/*` or `fix/*` task branch from the latest `main`** before making changes. Verify the base is current; if it cannot be verified, report that limitation before proceeding. Preserve existing uncommitted work; do not reset, discard, or move it to satisfy this rule.
- The shared foundation has previously been developed using `feature/project-foundation`; check current Git history rather than relying on that historical snapshot.
- **All changes to `main` must go through a Pull Request and require teammate review before merging**, in line with the OLGAX handbook. Never commit or push directly to `main`, merge directly into `main`, or bypass GitHub branch protections as part of the Codex workflow.
- **Require explicit user approval before committing, pushing, opening a PR, merging a PR, running destructive commands, discarding changes, deleting branches, or altering remote settings.** Approval for one action does not authorize another. A permitted PR merge still requires teammate review and passing required checks; never claim teammate approval without evidence.
- **Never force-push, reset, or rewrite shared branch history.** User approval for other Git operations does not waive this prohibition.
- Inspect `git diff` and, if files are staged, `git diff --cached` before requesting commit approval; explain the intended changes and exclude unrelated work.
- Do not modify unrelated modules or overwrite existing files merely to satisfy a prompt.
- Stage only intended files; give clear commit messages (e.g., `feat: ...`, `fix: ...`, `docs: ...`, `chore: ...`).

## 9. How to collaborate with the student using Codex

The user is learning software development. For each requested implementation task:

1. **Inspect** relevant files and summarize the current state.
2. **Plan** a small, testable change; highlight assumptions, impacts, and unresolved decisions.
3. **Implement** only the approved scope.
4. **Teach:** show the actual important terminal commands and code written, explaining what they do and why in beginner-friendly English. Explain errors clearly.
5. **Verify:** follow section 13, report real output, and distinguish unrun tests from passed tests; never claim success without verification.
6. **Summarize:** list files changed, branch, Git status, and next safe step.

Prefer one milestone at a time. If asked for planning or read-only inspection, **do not edit files, run installs, create commits, or push**.

## 10. What to do when starting Purchasing work

First check whether the shared React app, ASP.NET Core API, auth, and database infrastructure are actually initialized. If missing, explain the prerequisite and coordinate it; **do not independently create a competing second application**. Request the relevant Purchasing Figma frame/spec, SRS acceptance criteria, and approved API/DB contracts before building functional screens.

## 11. Frontend best practices

These are approved principles for shared frontend work. Specific library choices, API contracts, authentication details, and design tokens still need the relevant team agreement.

- **Reusable components:** Put UI elements used across modules in `src/frontend/src/components/` and shared page shells in `layouts/`. Keep feature-specific components with their owning module. Give components clear, typed props and avoid copying the same UI into several modules.
- **Shared design system:** Reuse approved colors, typography, spacing, controls, and interaction patterns through shared styles and components. Follow approved Figma designs when available, and coordinate new shared patterns before adding them.
- **Organized file structure:** Keep application setup and routing in `app/`, shared API code in `services/`, and each feature's pages, components, and types under its own `modules/<module>/` directory. Keep public interfaces clear when modules need to share data.
- **Clean code:** Use descriptive names, small focused components and functions, and TypeScript types for props and API data. Remove duplication when a shared abstraction is useful; do not add abstractions before they serve a real need.
- **Responsive design:** Make layouts work on mobile, tablet, and desktop screens. Use flexible sizing and layout rules, and check navigation, forms, tables, and dialogs at narrow widths.
- **Consistent coding standards:** Follow the project's existing React and TypeScript naming, formatting, and linting conventions. Agree on a new convention or tool with the team before applying it across shared code.
- **Routing:** Define shared routes and navigation in `app/`, with feature pages owned by their modules. Use role-aware route guards for the user experience while enforcing permissions in the backend.
- **State management:** Keep local UI state close to the component that owns it. Share state only where several parts of the app need it, and agree on a state-management library before adding one. Keep server data synchronized through the shared API layer.
- **Authentication:** Use a shared frontend flow for login state, protected routes, and expired sessions. Do not store secrets in frontend code or treat frontend checks as authorization; the API must validate JWTs and roles.
- **API integration:** Use a shared, typed service layer built with Fetch or Axios after the team chooses one. Centralize base URL configuration, request authentication, error handling, and response types. Match endpoints and data shapes to approved backend contracts.

## 12. Mandatory debugging and error fixes

- Reproduce the error before fixing it whenever practical. If reproduction is unavailable, explain why and distinguish a suspected cause from a confirmed root cause.
- Identify and explain the root cause and proposed fix before changing code. Check effects on other modules, shared contracts, and existing API compatibility; follow section 4 for ownership and coordination.
- Prefer the smallest safe change that addresses the cause. Do not rewrite working code unnecessarily or expand the task into unrelated refactoring.
- Do not hide errors with empty catch blocks, disabled validation, or unnecessary ignores. Use appropriate exception handling and logging without exposing secrets or sensitive data.
- Do not install packages without explaining why they are needed; follow section 3 for infrastructure and large-dependency approval and section 7 for install verification.
- Verify the fix with the relevant checks in section 13 and regression coverage for the changed behavior. Report any remaining failures or limitations honestly.

## 13. Mandatory testing and verification

- Run relevant checks after code changes. For frontend changes, run `npm run lint` and `npm run build` from `src/frontend` (use `npm.cmd` in PowerShell when needed).
- For backend changes, run `dotnet build` against the affected project or solution and `dotnet test` for applicable test projects. Inspect the current repository for their actual paths; do not assume a planned test project exists.
- Add or update tests for changed behavior, especially regression tests for error fixes. Do not invent passing results when a test harness or required environment is missing.
- Report the commands run, their actual outcomes, and any checks that could not be executed with the reason. Distinguish existing failures from failures caused by the change.
- For documentation-only changes, inspect the diff and run `git diff --check`; application builds and tests are not required unless the documentation change affects application behavior or tooling.
- Review the final diff for scope, accidental edits, and ownership impacts. Summarize files modified, the current branch, Git status, verification results, and the next safe step as required by section 9.
