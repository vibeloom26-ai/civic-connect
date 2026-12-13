# Architecture

The citizen app (Expo) and administration portal (Next.js App Router) use one versioned NestJS API. The app shells render explanatory content even when the API is unavailable. Both request liveness on demand through the shared client. English, Telugu and Hindi strings and design tokens are shared. Each platform owns its own components.

```text
Expo / Next.js → api-client → NestJS /v1 → PostgreSQL + PostGIS + pgvector
                                 ├─────→ Redis ← BullMQ worker
                                 └─────→ S3-compatible object storage
```

PostgreSQL holds identities, grants, jurisdictions, sessions, migration checksums and an append-only-for-the-app audit table. Redis supports the verification queue. SeaweedFS provides authenticated local S3. Readiness probes the required database types and schema, Redis and the configured bucket. Liveness reports whether the API is serving HTTP. Services bind to loopback for demonstrations.

## Module ownership

The foundation lives in `apps/api/src`. `features/` records the interfaces between future product modules. New features should be implemented inside the modular API and added to the Nest application when functional. Background jobs use the existing worker. Optional provider contracts live in `providers.ts`. There are no configured AI adapters. A future citizen submission must succeed through conventional intake during a provider outage.

## Access

Every API controller requires a valid bearer session unless explicitly marked public. Role permissions and jurisdiction must match the same database assignment. The initial permission grants read-only synthetic directory access to a scoped department officer and corporator. The remaining roles are defined for future policy. A political oversight role confers no assignment action. Development session issuance requires a local operator key. The client accepts a token supplier so a future identity adapter can be integrated without bundling credentials in the apps.

## Operating boundary

Liveness, readiness and OpenAPI serve infrastructure needs. Development-only identity issuance and a scoped directory read demonstrate access control. The applications have no reporting, work-order, publishing, payment or messaging endpoint. The future feed may publish eligible redacted facts through separate review. Restricted case records remain internal.
