# Appendix 04 — Tests, documentation and root configuration

Static per-file catalog. Imports and exported/public types are extracted from source text, not compiler output. Filename/path purpose is paired with direct import/symbol data. Tests and builds were not run.

## .gitignore

- **File type:** gitignore
- **Purpose:** Root dependency/tooling configuration or placeholder; see source file.
- **Important imports/dependencies:** none detected (or declarative/config/leaf file)
- **Exported/public types detected:** none exported/public type detected
- **Connections / execution:** Imports/usings are direct dependencies; React components are composed by portals, ASP.NET controllers are convention-routed, CSS is linked by stylesheets, migrations are invoked by EF tooling, and tests by their runner. If no direct import appears, confirm framework/project references before removal.
- **Auth/validation/business rules/issues:** No behavior is inferred from filename alone; see deep dives in the main report and appendix. Styles/assets/config do not enforce API authorization. Test source describes intent, not a result from this review.

## AGENTS.md

- **File type:** md
- **Purpose:** Repository-specific coding, scope and workflow instructions.
- **Important imports/dependencies:** none detected (or declarative/config/leaf file)
- **Exported/public types detected:** none exported/public type detected
- **Connections / execution:** Imports/usings are direct dependencies; React components are composed by portals, ASP.NET controllers are convention-routed, CSS is linked by stylesheets, migrations are invoked by EF tooling, and tests by their runner. If no direct import appears, confirm framework/project references before removal.
- **Auth/validation/business rules/issues:** No behavior is inferred from filename alone; see deep dives in the main report and appendix. Styles/assets/config do not enforce API authorization. Test source describes intent, not a result from this review.

## neon.ts

- **File type:** ts
- **Purpose:** Neon branch policy configuration; no credentials are reported.
- **Important imports/dependencies:** @neon/config/v1
- **Exported/public types detected:** none exported/public type detected
- **Connections / execution:** Imports/usings are direct dependencies; React components are composed by portals, ASP.NET controllers are convention-routed, CSS is linked by stylesheets, migrations are invoked by EF tooling, and tests by their runner. If no direct import appears, confirm framework/project references before removal.
- **Auth/validation/business rules/issues:** No behavior is inferred from filename alone; see deep dives in the main report and appendix. Styles/assets/config do not enforce API authorization. Test source describes intent, not a result from this review.

## package.json

- **File type:** json
- **Purpose:** Root dependency/tooling configuration or placeholder; see source file.
- **Important imports/dependencies:** none detected (or declarative/config/leaf file)
- **Exported/public types detected:** none exported/public type detected
- **Connections / execution:** Imports/usings are direct dependencies; React components are composed by portals, ASP.NET controllers are convention-routed, CSS is linked by stylesheets, migrations are invoked by EF tooling, and tests by their runner. If no direct import appears, confirm framework/project references before removal.
- **Auth/validation/business rules/issues:** No behavior is inferred from filename alone; see deep dives in the main report and appendix. Styles/assets/config do not enforce API authorization. Test source describes intent, not a result from this review.

## package-lock.json

- **File type:** json
- **Purpose:** Root dependency/tooling configuration or placeholder; see source file.
- **Important imports/dependencies:** none detected (or declarative/config/leaf file)
- **Exported/public types detected:** none exported/public type detected
- **Connections / execution:** Imports/usings are direct dependencies; React components are composed by portals, ASP.NET controllers are convention-routed, CSS is linked by stylesheets, migrations are invoked by EF tooling, and tests by their runner. If no direct import appears, confirm framework/project references before removal.
- **Auth/validation/business rules/issues:** No behavior is inferred from filename alone; see deep dives in the main report and appendix. Styles/assets/config do not enforce API authorization. Test source describes intent, not a result from this review.

## README.md

- **File type:** md
- **Purpose:** Project/developer setup documentation; commands were not run.
- **Important imports/dependencies:** none detected (or declarative/config/leaf file)
- **Exported/public types detected:** none exported/public type detected
- **Connections / execution:** Imports/usings are direct dependencies; React components are composed by portals, ASP.NET controllers are convention-routed, CSS is linked by stylesheets, migrations are invoked by EF tooling, and tests by their runner. If no direct import appears, confirm framework/project references before removal.
- **Auth/validation/business rules/issues:** No behavior is inferred from filename alone; see deep dives in the main report and appendix. Styles/assets/config do not enforce API authorization. Test source describes intent, not a result from this review.

## skills-lock.json

- **File type:** json
- **Purpose:** Root dependency/tooling configuration or placeholder; see source file.
- **Important imports/dependencies:** none detected (or declarative/config/leaf file)
- **Exported/public types detected:** none exported/public type detected
- **Connections / execution:** Imports/usings are direct dependencies; React components are composed by portals, ASP.NET controllers are convention-routed, CSS is linked by stylesheets, migrations are invoked by EF tooling, and tests by their runner. If no direct import appears, confirm framework/project references before removal.
- **Auth/validation/business rules/issues:** No behavior is inferred from filename alone; see deep dives in the main report and appendix. Styles/assets/config do not enforce API authorization. Test source describes intent, not a result from this review.

## Code-flow notes

Tests express scenarios and assertions; none were executed here. Docs may be historical or branch-specific; current source takes precedence. Manifests declare dependencies/scripts and lockfiles pin versions. Private environment files were excluded. No Docker Compose file is in the inventory.
