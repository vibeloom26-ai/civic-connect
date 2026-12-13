# Zero-budget development policy

This prototype uses only free-tier services, open-source components, and local infrastructure. Do not activate subscriptions, paid API credits, paid build resources, or billable overages without the user's explicit approval. A provider's Free-plan quota is a hard stop for that provider; use a local alternative where feasible and keep development moving.

| Need                         | Prototype choice                        | Free fallback                                              |
| ---------------------------- | --------------------------------------- | ---------------------------------------------------------- |
| Android APK                  | Expo EAS Free, preview APK profile      | Local Expo prebuild and Gradle with Android SDK and JDK    |
| Maps                         | MapLibre and public demonstration tiles | Local/offline tiles with documented attribution and source |
| Database and spatial routing | Local PostgreSQL, PostGIS, pgvector     | Same local stack                                           |
| Jobs and object storage      | Local Redis, BullMQ, SeaweedFS          | Same local stack                                           |
| API and staff portal         | Local NestJS and Next.js                | Same local stack                                           |
| Geographical data            | Clearly labelled synthetic fixtures     | Import authorized municipal data when supplied             |

Minimize native rebuilds: validate TypeScript, web bundle, native prebuild, and tests before an EAS submission; use the standalone preview build only when native dependencies or configuration change. EAS Free's queue and quota may delay APK delivery. Do not upgrade automatically.

## Production expenses to decide later

Deployment hosting, domain and TLS, transactional SMS or other verified identity, reliable tile hosting, backups, monitoring, security review, app store registration, and official data procurement or licensing may incur costs. None is required to run the local prototype. A production budget and municipal authorization require separate decisions.
