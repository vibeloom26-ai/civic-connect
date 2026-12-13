const { test } = require("node:test"),
  assert = require("node:assert/strict");
const { settings } = require("../packages/config/dist"),
  { isDemoIdentity, port, uuid } = require("../packages/validation/dist");
const { roles, languages, labels } = require("../packages/shared-types/dist");
const { civicClient } = require("../packages/api-client/dist");
const env = {
  NODE_ENV: "development",
  HOST: "127.0.0.1",
  PORT: "4100",
  DEV_AUTH: "true",
  DEV_AUTH_KEY: "x".repeat(32),
  CORS_ORIGINS: "http://localhost:3000",
  PGHOST: "localhost",
  PGPORT: "5432",
  PGDATABASE: "demo",
  PGUSER: "demo",
  PGPASSWORD: "example-test",
  REDIS_HOST: "localhost",
  REDIS_PORT: "6379",
  REDIS_PASSWORD: "example-test",
  S3_REGION: "us-east-1",
  S3_ENDPOINT: "http://localhost:9000",
  S3_BUCKET: "demo",
  S3_ACCESS_KEY: "demo",
  S3_SECRET_KEY: "example-test",
};
test("configuration fails closed", () => {
  assert.equal(settings(env).port, 4100);
  assert.equal(
    settings({ ...env, HOST: "0.0.0.0", ALLOW_LAN_DEMO: "true" }).host,
    "0.0.0.0",
  );
  assert.throws(() =>
    settings({
      ...env,
      NODE_ENV: "production",
      HOST: "0.0.0.0",
      ALLOW_LAN_DEMO: "true",
    }),
  );
  for (const patch of [
    { NODE_ENV: "production" },
    { NODE_ENV: "typo" },
    { HOST: "0.0.0.0" },
    { DEV_AUTH_KEY: "short" },
    { DEV_AUTH: "yes" },
    { CORS_ORIGINS: "*" },
    { PGPASSWORD: "GENERATE_LOCALLY" },
    { PGPORT: "99999" },
    { S3_ENDPOINT: "file:///tmp" },
  ])
    assert.throws(() => settings({ ...env, ...patch }));
  const production = {
    ...env,
    NODE_ENV: "production",
    DEV_AUTH: "false",
    CORS_ORIGINS: "https://example.test",
    S3_ENDPOINT: "https://storage.example.test",
  };
  assert.equal(settings(production).demoKey, undefined);
});
test("input validation accepts only defined personas, ports and IDs", () => {
  assert.ok(isDemoIdentity({ persona: "corporator" }));
  for (const input of [
    { persona: "mayor" },
    { persona: ["citizen"] },
    { persona: "citizen", role: "mayor" },
    null,
    "",
  ])
    assert.equal(isDemoIdentity(input), false);
  assert.throws(() => port("1.1", "port"));
  assert.ok(uuid.test("10000000-0000-4000-8000-000000000001"));
  assert.equal(uuid.test("all"), false);
});
test("all nine proposed roles and three language dictionaries exist", () => {
  assert.equal(new Set(roles).size, 9);
  for (const lang of Object.keys(languages)) {
    assert.deepEqual(Object.keys(labels[lang]), Object.keys(labels.en));
    assert.equal(labels[lang].steps.length, 3);
  }
});
test("client attaches the supplied session only to its configured endpoint and propagates failure", async (t) => {
  const stub = t.mock.method(global, "fetch", async (url, opts) => {
    assert.equal(url, "http://prototype.test/v1/session");
    assert.equal(opts.headers.Authorization, "Bearer sample");
    return Response.json({ data: { userId: "sample" } });
  });
  const client = civicClient("http://prototype.test/", () => "sample");
  assert.deepEqual(await client.session(), { userId: "sample" });
  stub.mock.mockImplementation(async () => new Response("", { status: 503 }));
  await assert.rejects(client.health(), /503/);
});
