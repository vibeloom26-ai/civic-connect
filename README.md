# Vijayawada Civic Connect

A corporator assigned this prototype to explore how Vijayawada residents could report a municipal problem and verify the work that follows. It is a local demonstration for discussion with the corporator, Mayor and VMC. Municipal approval and operating arrangements are still open.

## Explain it to the corporator

Imagine a resident sees an overflowing drain. In the proposed service they would describe it in Telugu and confirm the affected street. Approved service-area rules would send the ticket to the responsible team. The officer would record the repair and attach evidence. The resident could accept the outcome or reopen the same ticket if water was still backing up. A corporator could follow overdue work in their ward and request follow-up. An eligible public update would show the current status after privacy review. This example is fictional.

The question the project answers is **“After someone reports a problem, who is responsible, what happened, and did the fix work?”** The longer-term proposal also includes a local civic feed, assisted reporting, voice intake and operational reporting.

## Demonstrate Phase 0

1. Open the administration portal at `http://127.0.0.1:3000`. Read the project overview and switch between English, Telugu and Hindi.
2. Open **Connection** and select **Check connection**. This contacts the running API. The overview remains readable when the API is unavailable.
3. Open the citizen application through Expo. Show the same journey and connection check on the resident-facing screen.
4. For a technical audience, open `http://127.0.0.1:4100/v1/ready` to see actual database, Redis and storage checks. The access-control test demonstrates a fictional corporator reading their assigned ward and receiving a denial for a different ward.

Complaint submission, live officer assignment and verification are proposed workflows for later phases. No resident details or municipal accounts are needed for this demonstration.

## Run locally

From this repository, run the following in PowerShell with Node 24 and Docker Desktop running.

```powershell
corepack.cmd pnpm install --frozen-lockfile
node infrastructure/setup.mjs
docker compose up -d --build --wait
corepack.cmd pnpm run build
corepack.cmd pnpm run db:migrate
corepack.cmd pnpm run db:seed
```

Start each application in a separate terminal.

| Application           | PowerShell command                                   |
| --------------------- | ---------------------------------------------------- |
| API                   | `corepack.cmd pnpm run api`                          |
| Worker                | `corepack.cmd pnpm run worker`                       |
| Administration portal | `corepack.cmd pnpm run admin`                        |
| Citizen app           | `corepack.cmd pnpm run mobile` (press **w** for web) |

See [local development](docs/LOCAL-DEVELOPMENT.md) for verification, URLs, emulator networking, startup and shutdown. [Delivery report and repository inventory](PROGRESS.md) · [Architecture](docs/ARCHITECTURE.md) · [Engineering decisions](docs/DECISIONS.md) · [Complete PRD](docs/PRD.md) · [Requirements traceability](docs/REQUIREMENTS-TRACEABILITY.md).
