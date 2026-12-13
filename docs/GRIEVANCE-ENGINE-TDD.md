# Grievance engine technical design

Keep the Nest modular API, Expo citizen app, Next staff portal, Postgres and BullMQ worker. A command receives an authenticated actor, a client-generated request key and a validated input. Acquire an actor/key transaction lock, compare the request fingerprint, then lock the case before checking its current state. Commit assignment, case revision, evidence, timeline, audit event, notifications and replay result together. A repeated key with changed input returns 409.

A category and a manually confirmed synthetic ward identify candidate routing rules. A valid assignment requires exactly one rule and one eligible officer with an active profile, role, responsibility and jurisdiction. An unavailable preferred officer can be replaced by an eligible configured substitute. Zero or ambiguous matches enter manual review. Department transfers preserve all original dates. Optional future AI and GIS adapters may suggest a category or location.

Development OTP binds a one-use random challenge to a keyed digest of a fictional number. A completed challenge creates or authenticates the corresponding citizen. Uses the foundation’s hashed expiring bearer session and logout. Live identity, VMC data, production SLA approval and media malware scanning remain external dependencies.

Use private, size-bounded PostgreSQL binary attachments in this prototype so evidence and case changes commit together. This avoids orphan objects on rollback. The separately verified S3 service remains available for migration to a quarantine and scanning pipeline at production volumes. No public case lookup or media publication endpoint.
