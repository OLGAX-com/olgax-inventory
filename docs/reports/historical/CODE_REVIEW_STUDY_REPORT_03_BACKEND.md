# Appendix 03 — Backend, database and Docker

Static per-file catalog. Imports and exported/public types are extracted from source text, not compiler output. Filename/path purpose is paired with direct import/symbol data. Tests and builds were not run.

## Code-flow notes

Program.Main is the composition root. It registers Npgsql/EF Core, Identity, JWT and domain services; ordinary requests pass through authentication, rate limiting and authorization before controllers. Controllers call services; services use ApplicationDbContext; DTOs separate HTTP contracts from entities. Migrations were not applied. Development seed/reset helpers must remain environment-gated.
