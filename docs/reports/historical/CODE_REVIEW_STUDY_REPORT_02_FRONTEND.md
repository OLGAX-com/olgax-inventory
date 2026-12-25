# Appendix 02 — Frontend and Purchasing

Static per-file catalog. Imports and exported/public types are extracted from source text, not compiler output. Filename/path purpose is paired with direct import/symbol data. Tests and builds were not run.

## Code-flow notes

App.tsx is the SPA role/mode switch. Shared auth services/types feed role portals. PurchasingModule composes P01-P11 hash routes; Real service methods send authenticated API requests and expose errors, while Demo services use fictional data. The connected Real path goes from App to role entry to screen to adapter to API controller to service to EF context. See the main report for screen-specific scope and boundaries. Validate business transitions at the API, not only in UI controls.
