const { test, before, after } = require("node:test"),
  assert = require("node:assert/strict");
const { createRequire } = require("node:module"),
  { resolve } = require("node:path"),
  { execFileSync, spawn } = require("node:child_process"),
  { randomUUID } = require("node:crypto");
process.loadEnvFile(".env");
const apiRequire = createRequire(resolve("apps/api/package.json")),
  workerRequire = createRequire(resolve("apps/worker/package.json"));
const { createApp } = require("../apps/api/dist/main"),
  { settings } = require("../packages/config/dist"),
  { database } = require("../packages/database/dist");
const { digest } = require("../apps/api/dist/access");
const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } =
    apiRequire("@aws-sdk/client-s3"),
  { Queue, QueueEvents } = workerRequire("bullmq");
const cfg = settings(),
  ward = "10000000-0000-4000-8000-000000000001",
  dept = "20000000-0000-4000-8000-000000000001";
let app, url, owner;
function cli(action) {
  execFileSync(process.execPath, ["packages/database/dist/cli.js", action], {
    stdio: "pipe",
  });
}
const request = (path, token, init = {}) =>
  fetch(url + "/v1/" + path, {
    ...init,
    headers: {
      ...(token ? { authorization: "Bearer " + token } : {}),
      ...init.headers,
    },
  });
const issue = (persona, extra = {}) =>
  request("development/session", undefined, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-development-key": cfg.demoKey,
    },
    body: JSON.stringify({ persona, ...extra }),
  });
async function token(persona) {
  const r = await issue(persona);
  assert.equal(r.status, 201);
  return (await r.json()).data.token;
}
before(async () => {
  assert.ok(cfg.devAuth && cfg.mode !== "production");
  cli("migrate");
  cli("seed");
  cli("migrate");
  cli("seed");
  owner = database({
    ...cfg.db,
    user: "civic_owner",
    password: process.env.MIGRATION_PASSWORD,
  });
  app = await createApp();
  await app.listen(0, "127.0.0.1");
  url = await app.getUrl();
});
after(async () => {
  await app?.close();
  await owner?.end();
});
test("live API, database extensions, Redis and S3 readiness", async () => {
  const r = await request("health");
  assert.equal(r.status, 200);
  const h = await r.json();
  assert.equal(h.data.status, "up");
  assert.equal(h.requestId, r.headers.get("x-request-id"));
  const ready = await request("ready");
  const report = await ready.json();
  assert.deepEqual(report.data, {
    ready: true,
    checks: { database: true, redis: true, storage: true },
  });
  assert.equal(ready.status, 200);
  const db = await owner.query(
    "SELECT extname,extversion FROM pg_extension WHERE extname IN ('postgis','vector') ORDER BY extname",
  );
  assert.equal(db.rowCount, 2);
  console.log(db.rows);
  const migrations = await owner.query(
    "SELECT count(*)::int AS total FROM schema_migrations",
  );
  assert.ok(migrations.rows[0].total >= 1);
  const perms = await owner.query(
    "SELECT has_table_privilege('civic_app','audit_events','DELETE') AS erase,has_table_privilege('civic_app','user_roles','UPDATE') AS grant_role",
  );
  assert.deepEqual(perms.rows[0], { erase: false, grant_role: false });
  const spec = await (await fetch(url + "/openapi.json")).json();
  assert.ok(spec.paths["/v1/health"]);
  assert.ok(spec.paths["/v1/session"]);
});
test("session validation, scoped read access, logout and audit", async () => {
  assert.equal((await request("session")).status, 401);
  assert.equal((await issue("officer", { role: "mayor" })).status, 400);
  assert.equal(
    (await request("development/session", null, { method: "POST" })).status,
    401,
  );
  const officer = await token("officer"),
    citizen = await token("citizen"),
    corporator = await token("corporator");
  try {
    assert.equal(
      (await request("directory/" + ward + "/" + dept, citizen)).status,
      403,
    );
    assert.equal(
      (await request("directory/" + ward + "/" + dept, officer)).status,
      200,
    );
    assert.equal(
      (
        await request(
          "directory/" + ward + "/" + dept.replace(/1$/, "2"),
          officer,
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await request(
          "directory/" + ward.replace(/1$/, "2") + "/" + dept,
          corporator,
        )
      ).status,
      403,
    );
    assert.equal(
      (await request("directory/" + ward + "/" + dept, corporator)).status,
      200,
    );
    assert.equal(
      (await request("directory/bad/" + dept, corporator)).status,
      400,
    );
    const logout = await request("session", officer, { method: "DELETE" });
    assert.equal(logout.status, 200);
    assert.equal((await request("session", officer)).status, 401);
    const event = await owner.query(
      "SELECT action FROM audit_events WHERE request_id=$1",
      [logout.headers.get("x-request-id")],
    );
    assert.equal(event.rows[0].action, "session.revoked");
    await owner.query(
      "UPDATE sessions SET expires_at=now()-interval '1 minute' WHERE token_hash=$1",
      [digest(citizen)],
    );
    assert.equal((await request("session", citizen)).status, 401);
  } finally {
    await owner.query("DELETE FROM sessions WHERE token_hash=ANY($1)", [
      [officer, citizen, corporator].map(digest),
    ]);
  }
});
test("degraded storage returns 503 while liveness remains available", async () => {
  const original = process.env.S3_ENDPOINT;
  process.env.S3_ENDPOINT = "http://127.0.0.1:1";
  let broken;
  try {
    broken = await createApp();
    await broken.listen(0, "127.0.0.1");
    const base = await broken.getUrl();
    const r = await fetch(base + "/v1/ready");
    assert.equal(r.status, 503);
    assert.equal((await r.json()).data.checks.storage, false);
    assert.equal((await fetch(base + "/v1/health")).status, 200);
  } finally {
    process.env.S3_ENDPOINT = original;
    await broken?.close();
  }
});
test("disabling demo auth rejects existing development sessions and removes issuance", async () => {
  const value = await token("citizen");
  const original = process.env.DEV_AUTH;
  process.env.DEV_AUTH = "false";
  let locked;
  try {
    locked = await createApp();
    await locked.listen(0, "127.0.0.1");
    const base = await locked.getUrl();
    assert.equal(
      (
        await fetch(base + "/v1/session", {
          headers: { authorization: "Bearer " + value },
        })
      ).status,
      401,
    );
    assert.equal(
      (await fetch(base + "/v1/development/session", { method: "POST" }))
        .status,
      404,
    );
  } finally {
    process.env.DEV_AUTH = original;
    await locked?.close();
    await owner.query("DELETE FROM sessions WHERE token_hash=$1", [
      digest(value),
    ]);
  }
});
test("object can be written and read using S3", async () => {
  const s3 = new S3Client({ ...cfg.storage, forcePathStyle: true }),
    params = { Bucket: cfg.storage.bucket, Key: "test/" + randomUUID() };
  try {
    await s3.send(new PutObjectCommand({ ...params, Body: "synthetic" }));
    const object = await s3.send(new GetObjectCommand(params));
    assert.equal(await object.Body.transformToString(), "synthetic");
  } finally {
    try {
      await s3.send(new DeleteObjectCommand(params));
    } finally {
      s3.destroy();
    }
  }
});
test(
  "BullMQ worker processes a connectivity job",
  { timeout: 25000 },
  async () => {
    const worker = spawn(process.execPath, ["apps/worker/dist/main.js"], {
        stdio: "ignore",
      }),
      queue = new Queue("foundation", { connection: cfg.redis }),
      events = new QueueEvents("foundation", { connection: cfg.redis });
    try {
      await events.waitUntilReady();
      const job = await queue.add(
        "connectivity",
        {},
        { removeOnComplete: true, removeOnFail: true },
      );
      assert.deepEqual(await job.waitUntilFinished(events, 12000), {
        status: "up",
      });
    } finally {
      worker.kill();
      await events.close();
      await queue.close();
    }
  },
);

test("official sessions require verified MFA and citizen identity cannot carry staff roles", async () => {
  const value = await token("officer"),
    hash = digest(value);
  try {
    await owner.query(
      "UPDATE sessions SET provider='official' WHERE token_hash=$1",
      [hash],
    );
    assert.equal((await request("session", value)).status, 401);
    await owner.query(
      "UPDATE sessions SET mfa_verified=true WHERE token_hash=$1",
      [hash],
    );
    assert.equal((await request("session", value)).status, 200);
    await owner.query(
      "UPDATE sessions SET provider='citizen_otp' WHERE token_hash=$1",
      [hash],
    );
    assert.equal((await request("session", value)).status, 401);
  } finally {
    await owner.query("DELETE FROM sessions WHERE token_hash=$1", [hash]);
  }
});
test("CORS restricts browser origins and excess requests are rate limited", async () => {
  const origin = "https://untrusted.example";
  const res = await request("health", undefined, { headers: { origin } });
  assert.equal(res.headers.get("access-control-allow-origin"), null);
  const allowed = await request("health", undefined, {
    headers: { origin: cfg.origins[0] },
  });
  assert.equal(
    allowed.headers.get("access-control-allow-origin"),
    cfg.origins[0],
  );
  let last = allowed;
  for (let i = 0; i < 101 && last.status !== 429; i++)
    last = await request("health");
  assert.equal(last.status, 429);
  assert.equal((await last.json()).error.code, "rate_limited");
});
