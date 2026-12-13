# PRD traceability

## Phase 1 and 2 prototype update · 12 December 2026

| Requirement     | Current implementation and evidence                                                                                                                     | Remaining work                                                     |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| FR-01 and FR-02 | Synthetic role sessions, fictional phone verification, scoped API; citizen report, issue and notification screens                                       | Official identity, MFA, field accessibility and translation review |
| FR-03 and FR-04 | Category intake, evidence, idempotent submission, tracking, resident verification and reopen; grievance integration test                                | Field usability review                                             |
| FR-06 to FR-09  | Interactive MapLibre picker, PostGIS ward and service area matching, officer eligibility, decision records, correction API; geography integration tests | Official boundaries, approved rules and native device test         |
| FR-14 to FR-16  | Officer lifecycle, resolution evidence, SLA dates, worker reminders, verification                                                                       | Production delivery channels and policy approval                   |
| FR-17           | Spatial duplicate suggestions and reviewed shared incident links                                                                                        | Staff review interface and field validation                        |
| FR-21 to FR-23  | Scoped case queue, map, ward and department statistics, hotspots and versioned geography releases                                                       | Official source import and performance assessment at city scale    |
| FR-24           | In-app notices and deadline events                                                                                                                      | External notification providers and report exports                 |

The original Phase 0 mapping below is retained as a historical baseline. Later PRD functions outside Phase 2 remain open.

“Foundation” identifies supporting code. Product acceptance occurs in the applicable later phase. All requirements remain in [the source PRD](PRD.md).

| ID    | Requirement                   | Phase 0 evidence or outstanding work                                                                                                                     |
| ----- | ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FR-01 | Roles and permissions         | Scoped database grants, API guard, session and integration tests. Verified identity, OTP and MFA enrollment pending.                                     |
| FR-02 | Citizen navigation and access | Expo and web navigation, three locale dictionaries, scalable text and connection state. Full navigation, offline drafts and accessibility audit pending. |
| FR-03 | Complaint form                | Planned intake phase.                                                                                                                                    |
| FR-04 | Tracking                      | Planned lifecycle and citizen timeline.                                                                                                                  |
| FR-05 | Assisted and sensitive cases  | Planned intake operator workflow and case-level access.                                                                                                  |
| FR-06 | Location picker               | Mapping interface only.                                                                                                                                  |
| FR-07 | Jurisdiction lookup           | PostGIS polygon type and synthetic wards. Routing and official master data pending.                                                                      |
| FR-08 | Automatic routing             | Planned rules and triage module.                                                                                                                         |
| FR-09 | Corrections and workload      | Proposed department and jurisdiction schema. Assignment history pending.                                                                                 |
| FR-10 | Inbound helpline              | Speech and telephony interfaces only.                                                                                                                    |
| FR-11 | Call location                 | Planned verbal and map-confirmation flow.                                                                                                                |
| FR-12 | Outbound follow-up            | Telephony boundary only.                                                                                                                                 |
| FR-13 | Government assistant          | Language model and embeddings interfaces; vector extension. Approved corpus and answers pending.                                                         |
| FR-14 | Field operations              | Local object storage verified by integration suite. Field work and evidence UI pending.                                                                  |
| FR-15 | Service deadlines             | Planned policy engine and escalations.                                                                                                                   |
| FR-16 | Verified closure              | Explained in proposal. No closure workflow yet.                                                                                                          |
| FR-17 | Shared incidents              | Planned linking and human review.                                                                                                                        |
| FR-18 | Civic feed                    | Planned public feed and accessibility modes.                                                                                                             |
| FR-19 | Stories and actions           | Planned publication experience.                                                                                                                          |
| FR-20 | Publishing pipeline           | Planned redaction, approval and revisions.                                                                                                               |
| FR-21 | City and ward dashboards      | Staff portal shell only.                                                                                                                                 |
| FR-22 | Department workspace          | Scope checks only. Staff tasks pending.                                                                                                                  |
| FR-23 | GIS intelligence              | Spatial database foundation only.                                                                                                                        |
| FR-24 | Reports and notifications     | Working queue connectivity job. Reports and deliveries pending.                                                                                          |
| FR-25 | Existing systems              | No integration configured. Source of truth and permissions open.                                                                                         |
| FR-26 | Integration reliability       | Transactional migration and queue foundation. External sync and reconciliation pending.                                                                  |
| FR-27 | AI controls                   | Optional provider interfaces. Evaluation, provenance and fallback workflows pending.                                                                     |
| FR-28 | Privacy and security          | Local access controls, audit writes, configuration and error/log boundaries. Full baseline and pending controls in SECURITY-BASELINE.md.                 |
