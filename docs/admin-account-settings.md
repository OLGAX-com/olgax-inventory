# Admin A04 — Account Settings

Current A04 behavior and the Phase 3 API contracts are documented in [Admin Authentication Phase 3](admin-authentication-phase3.md).

This page previously described the pre-Phase 3 state, when Real Mode profile and password APIs were unavailable. That description is obsolete. The current implementation uses the authenticated Identity account for Real Mode profile reads and updates, and the Identity password-change endpoint revokes sessions by changing the security stamp. Demo profile edits remain fictional and in memory; Demo password changes remain unavailable.
