# Architecture decision records

## ADR 001 · Local, synthetic prototype

**Context.** The corporator commissioned a prototype for discussion. Official data, permissions and funding have not been supplied.

**Decision.** Run on loopback, generate local credentials and demonstrate scopes with fictitious identities and polygons outside Vijayawada. Preserve the PRD as the source of future requirements.

**Consequence.** Work can progress locally. Production activation requires independent decisions on ownership, approved responsibility rules, boundaries, consent and publication.

## ADR 002 · Modular TypeScript workspace

**Decision.** Use pnpm workspaces and Turborepo, separate Expo and Next.js components, a single Nest API and a separate BullMQ worker. Share plain types, locale dictionaries, design tokens, validation, configuration and a client. Keep compiled package entry points usable by Node, Metro and Next.js.

**Consequence.** A change to a shared package must be built before consumers. Deployment units can evolve independently without creating additional network services.

## ADR 003 · Versioned SQL and local storage

**Decision.** Use transactional numbered SQL migrations with a database advisory lock and checksum tracking. Use a dedicated application role. The PostgreSQL 17 image combines pgvector and the matching PostGIS package. SeaweedFS provides the S3 API locally with a persistent volume and bootstrapped bucket.

**Consequence.** Database changes are auditable and concurrent migration commands serialize. Docker needs network access for the initial image build. Moving storage providers requires contract tests.

## ADR 004 · Development identity

**Decision.** Issue short-lived opaque tokens only for preseeded synthetic personas; store their hashes. API permission checks read current role assignments. Verification of official identity, MFA and OTP belongs to future identity providers. The local operator key stays off both clients.

**Consequence.** Changes to a role or an inactive account take effect on the next request. Production configuration rejects development issuance. A production identity adapter and trust policy are outstanding.

## Compatibility references

The lockfile records exact package resolutions. Expo SDK 58 supplies the React Native 0.88 compatibility baseline. Web uses its own React 19 patch. [Expo SDK 58](https://docs.expo.dev/versions/v58.0.0/) · [Next.js installation](https://nextjs.org/docs/app/getting-started/installation) · [Nest migration guide](https://docs.nestjs.com/migration-guide) · [pgvector](https://github.com/pgvector/pgvector) · [BullMQ connections](https://docs.bullmq.io/guide/connections) · [SeaweedFS](https://github.com/seaweedfs/seaweedfs#quick-start)

## ADR 005 · Versioned geographical decisions

**Decision.** Store every boundary and service polygon under an immutable release ID. Exchange WGS84 coordinates, use PostGIS `ST_Covers` for jurisdiction and geography distances for duplicate and nearby queries. Record the release, matched features, rule, officer and explanation on each case. Activation changes future matching only. Corrections create a separate audit row and preserve deadline dates.

**Consequence.** A boundary update cannot silently move a historical grievance. Shared edges and conflicting priorities require human review.

## ADR 006 · Prototype map and data authority

**Decision.** Use MapLibre for interactive prototype maps, with hosted demonstration tiles. Keep the synthetic release separate from official records and block its use by the production routing engine. Require a technical administrator to preview, approve and activate releases.

**Consequence.** Tiles need internet access. Official boundaries, department service areas, officer postings and approval references are still required for a municipal pilot. Native MapLibre requires a development build.

## ADR 007 · Zero-budget prototype

**Decision.** Use open-source and local services for development. Use Expo EAS Free for the infrequent Android APK build and stop if its free quota is exhausted. A local Android SDK and Gradle build is the fallback. No paid subscription, API credit, or billable service is authorized.

**Consequence.** Queue delays and free-tier limits can delay a device build. Production expenses are tracked separately in [the zero-budget policy](ZERO-BUDGET-POLICY.md) and do not block prototype work.
