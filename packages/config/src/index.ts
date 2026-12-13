import { port, httpUrl } from "@vcc/validation";
export function settings(env: NodeJS.ProcessEnv = process.env) {
  const read = (key: string) => {
    const value = env[key]?.trim();
    if (!value || value === "GENERATE_LOCALLY")
      throw new Error("Missing " + key);
    return value;
  };
  const mode = read("NODE_ENV");
  if (!["test", "development", "production"].includes(mode))
    throw new Error("Invalid NODE_ENV");
  if (!["true", "false"].includes(read("DEV_AUTH")))
    throw new Error("Invalid DEV_AUTH");
  const devAuth = env.DEV_AUTH === "true";
  const host = read("HOST");
  const lanDemo = env.ALLOW_LAN_DEMO === "true";
  if (lanDemo && (mode !== "development" || !devAuth || host !== "0.0.0.0"))
    throw new Error(
      "LAN demo requires development auth and explicit wildcard binding",
    );
  if (
    devAuth &&
    (mode === "production" ||
      (!lanDemo && !["127.0.0.1", "::1", "localhost"].includes(host)))
  )
    throw new Error("Development auth requires local development binding");
  const demoKey = devAuth ? read("DEV_AUTH_KEY") : undefined;
  if (demoKey && demoKey.length < 32) throw new Error("Weak DEV_AUTH_KEY");
  const origins = read("CORS_ORIGINS")
    .split(",")
    .map((v) => {
      const u = httpUrl(v.trim(), "CORS_ORIGINS");
      if (
        u.pathname !== "/" ||
        (mode === "production" && u.protocol !== "https:")
      )
        throw new Error("Invalid CORS_ORIGINS");
      return u.origin;
    });
  const endpoint = httpUrl(read("S3_ENDPOINT"), "S3_ENDPOINT");
  if (mode === "production" && endpoint.protocol !== "https:")
    throw new Error("HTTPS storage required");
  return {
    mode,
    host,
    port: port(env.PORT, "PORT"),
    origins,
    devAuth,
    demoKey,
    db: {
      host: read("PGHOST"),
      port: port(env.PGPORT, "PGPORT"),
      database: read("PGDATABASE"),
      user: read("PGUSER"),
      password: read("PGPASSWORD"),
      connectionTimeoutMillis: 2500,
      statement_timeout: 4000,
    },
    redis: {
      host: read("REDIS_HOST"),
      port: port(env.REDIS_PORT, "REDIS_PORT"),
      password: read("REDIS_PASSWORD"),
    },
    storage: {
      endpoint: endpoint.origin,
      region: read("S3_REGION"),
      bucket: read("S3_BUCKET"),
      credentials: {
        accessKeyId: read("S3_ACCESS_KEY"),
        secretAccessKey: read("S3_SECRET_KEY"),
      },
    },
  };
}
export type Settings = ReturnType<typeof settings>;
export function log(
  event: string,
  fields: Record<string, string | number | boolean> = {},
) {
  console.log(
    JSON.stringify({ time: new Date().toISOString(), event, ...fields }),
  );
}
