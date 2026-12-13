# Local development

Use Node 24.11.1, Corepack, the pinned pnpm version, Git and Docker Desktop with Linux containers. Commands run from the repository root. On Windows, `corepack.cmd pnpm` avoids PowerShell execution-policy issues and uses the project-pinned package manager. On Linux use `corepack pnpm`. Initial dependency and image downloads need internet access. Allow local ports 3000, 4100, 8081, 55432, 56379 and 59000 for their respective applications and services.

## Prepare the stack

```powershell
corepack.cmd pnpm install --frozen-lockfile
node infrastructure/setup.mjs
docker compose up -d --build --wait
corepack.cmd pnpm run build
corepack.cmd pnpm run db:migrate
corepack.cmd pnpm run db:seed
```

The setup command writes random local secrets only when .env is absent. Migrate uses the database owner, an advisory lock and checksums. Seed inserts fictional users, departments and polygons idempotently. The server uses the restricted application role. Named volumes survive `docker compose down`.

## Applications

Run one command per terminal. Stop an app with Ctrl+C. The API closes database, Redis and storage clients on shutdown. The worker stops claiming new jobs and waits for active work. Next.js and Expo manage their development servers.

| Command                                           | Entry point                                                     |
| ------------------------------------------------- | --------------------------------------------------------------- |
| `corepack.cmd pnpm run api`                       | `http://127.0.0.1:4100/v1/health`, `/v1/ready`, `/openapi.json` |
| `corepack.cmd pnpm run worker`                    | Local Redis queue named foundation                              |
| `corepack.cmd pnpm run admin`                     | `http://127.0.0.1:3000`                                         |
| `corepack.cmd pnpm run mobile`                    | Expo on localhost, normally port 8081. Press w for the browser. |
| `corepack.cmd pnpm --filter @vcc/admin-web start` | Serve the compiled portal after a production build              |

For Android with a compatible emulator or USB device, use `adb reverse tcp:4100 tcp:4100` and `adb reverse tcp:8081 tcp:8081` then open the SDK-compatible development client. An iOS simulator requires macOS. Web uses the same citizen application code. Optional `NEXT_PUBLIC_API_URL` and `EXPO_PUBLIC_API_URL` are client-visible base URLs supplied before building. Never put tokens or operator keys in these variables. For a custom browser port, add its exact origin to CORS_ORIGINS and restart the API.

## Standalone Android APK and physical phone

Run `eas build --platform android --profile preview --wait` from `apps/citizen-mobile` after authenticating EAS and linking the Expo project. The preview profile creates an internally distributed APK with the JavaScript bundle embedded; the development profile requires Metro. EAS manages the Android signing key for the linked project. Keep that signing key for updates to the same package.

For a local network demo, set `HOST=0.0.0.0` and `ALLOW_LAN_DEMO=true` in the backend `.env`, then restart the API. This explicit setting allows synthetic development authentication to bind outside loopback. Connect the computer and phone to the same private network, allow inbound TCP 4100 in the computer firewall, and confirm `http://<computer-LAN-IP>:4100/v1/health` loads in the phone browser. In the APK, enter that address under **Prototype backend** and tap **Test connection**. A hosted backend should use HTTPS. The address is saved on the device and can be changed without rebuilding the APK. Never expose the LAN demo API directly to the public internet.

## Checks

```powershell
corepack.cmd pnpm run build
corepack.cmd pnpm run typecheck
corepack.cmd pnpm run lint
corepack.cmd pnpm run format:check
corepack.cmd pnpm test
corepack.cmd pnpm run test:prd
corepack.cmd pnpm run test:integration
corepack.cmd pnpm run test:apps
```

Integration tests start temporary API listeners against the local stack, apply migrations and fixtures twice, check scoped permissions, verify S3 and execute a worker job. App smoke tests start temporary server processes and inspect responses. Use only the project's local synthetic environment when running integration tests.

## Troubleshooting

- A stopped Docker Desktop engine can produce either a named-pipe error or a refused database connection. Start Docker Desktop, run `docker compose up -d --wait`, then check `docker compose ps`.
- A readiness result of 503 identifies the failing dependency in the response. Confirm migrations, ports, generated credentials and the S3 bucket. Running API health alone checks only the HTTP service.
- If stored database credentials differ from .env, use the original local credentials or rotate the local role with its owner. Preserve the volume until its contents have been reviewed.
- After changing a shared package rebuild it before launching the apps directly. For production-shaped builds provide the client API URL before compiling.
- The root build and type-check commands use pnpm's dependency ordering on Windows. Windows Application Control blocked the Turborepo executable on the development machine. Linux and macOS use the configured Turborepo graph.

## Finish the session

Stop application terminals with Ctrl+C, then `docker compose stop` to pause the infrastructure. Use `docker compose up -d --wait` to resume. The production identity provider, municipal integrations, mobile signing and production deployment are outside Phase 0.
