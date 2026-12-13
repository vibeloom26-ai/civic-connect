# Vijayawada Civic Connect

A corporator-assigned prototype for reporting civic problems, routing them to the responsible team and checking whether work was completed. It is a synthetic local demonstration for discussion, not an approved Vijayawada Municipal Corporation service.

The resident app supports category and location selection, optional evidence, report review, a ticket receipt, case history, notifications and resident verification. The staff portal supports role-scoped work, maps and statistics. A technical administrator can preview, approve, activate and roll back versioned geography releases, with uncertain assignments sent to manual review. Feed and Explore show only reviewer-approved public summaries. The current people and boundaries are fictional; official 86-ward and department jurisdiction data remain unavailable.

## See the prototype

- [Frontend design and screenshots](docs/FRONTEND-DESIGN.md)
- [Step-by-step local walkthrough](docs/DEMO-WALKTHROUGH.md)
- [Android APK and physical phone setup](docs/LOCAL-DEVELOPMENT.md#standalone-android-apk-and-physical-phone)

## Run locally

Use Node 24, Corepack, Docker Desktop and the pinned pnpm version. From this repository:

```powershell
corepack.cmd pnpm install --frozen-lockfile
node infrastructure/setup.mjs
docker compose up -d --build --wait
corepack.cmd pnpm run build
corepack.cmd pnpm run db:migrate
corepack.cmd pnpm run db:seed
```

Start each application in a separate terminal:

| Application  | Command                        | Local address                      |
| ------------ | ------------------------------ | ---------------------------------- |
| API          | `corepack.cmd pnpm run api`    | `http://127.0.0.1:4100/v1/ready`   |
| Worker       | `corepack.cmd pnpm run worker` | Background jobs                    |
| Staff portal | `corepack.cmd pnpm run admin`  | `http://127.0.0.1:3000/operations` |
| Citizen app  | `corepack.cmd pnpm run mobile` | `http://localhost:8081`            |

The local `.env` contains a generated development key for the staff training roles. It is never committed. The citizen app accepts the reachable local API address on its connection screen.

See [local development](docs/LOCAL-DEVELOPMENT.md) for checks and troubleshooting; [progress](PROGRESS.md) for verified outcomes; [architecture](docs/ARCHITECTURE.md), [PRD](docs/PRD.md) and [requirements traceability](docs/REQUIREMENTS-TRACEABILITY.md) for scope; and the [zero-budget policy](docs/ZERO-BUDGET-POLICY.md) for service choices.
