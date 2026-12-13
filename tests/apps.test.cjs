const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  { resolve } = require("node:path"),
  { createRequire } = require("node:module"),
  { spawn } = require("node:child_process"),
  { createServer } = require("node:net"),
  { readdirSync } = require("node:fs");
const { setTimeout: delay } = require("node:timers/promises");
async function freePort() {
  const server = createServer();
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const port = server.address().port;
  await new Promise((r) => server.close(r));
  return port;
}
async function start(dir, entry, args, verify) {
  const port = await freePort(),
    cwd = resolve("apps", dir),
    lookup = createRequire(resolve(cwd, "package.json"));
  const child = spawn(
    process.execPath,
    [lookup.resolve(entry), ...args, String(port)],
    {
      cwd,
      env: {
        ...process.env,
        CI: "1",
        EXPO_OFFLINE: "1",
        EXPO_NO_TELEMETRY: "1",
        NEXT_TELEMETRY_DISABLED: "1",
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let output = "";
  for (const stream of [child.stdout, child.stderr])
    stream.on("data", (chunk) => {
      output = (output + chunk).slice(-3000);
    });
  try {
    const deadline = Date.now() + 90000;
    let response;
    while (Date.now() < deadline) {
      if (child.exitCode !== null) throw new Error(output);
      try {
        response = await fetch(
          (dir === "citizen-mobile"
            ? "http://localhost:"
            : "http://127.0.0.1:") + port,
          {
            headers: { accept: "text/html" },
            signal: AbortSignal.timeout(4000),
          },
        );
      } catch {
        await delay(300);
        continue;
      }
      if (response.ok) break;
      await delay(300);
    }
    assert.ok(response?.ok, output);
    await verify(await response.text(), port);
  } finally {
    child.kill();
  }
}
test("administration portal serves the overview and connection route", async () => {
  await start(
    "admin-web",
    "next/dist/bin/next",
    ["start", "-H", "127.0.0.1", "-p"],
    async (home, port) => {
      assert.match(home, /Vijayawada Civic Connect/);
      const connection = await fetch(
        "http://127.0.0.1:" + port + "/connection",
      );
      assert.equal(connection.status, 200);
      assert.match(await connection.text(), /Check connection/);
    },
  );
});
test("Expo Metro starts and serves the citizen web entry", async () => {
  assert.ok(
    readdirSync("apps/citizen-mobile/dist/_expo/static/js/web").some((n) =>
      n.endsWith(".js"),
    ),
  );
  await start(
    "citizen-mobile",
    "expo/bin/cli",
    ["start", "--localhost", "--port"],
    async (html) => {
      assert.match(html, /id="root"/);
    },
  );
});
