const { test, before, after } = require("node:test"),
  assert = require("node:assert/strict"),
  { randomUUID } = require("node:crypto");
process.loadEnvFile(".env");
const { createApp } = require("../apps/api/dist/main"),
  { settings } = require("../packages/config/dist");
const cfg = settings();
let app, base;
async function request(path, token, method = "GET", body, idem) {
  const response = await fetch(base + "/v1/" + path, {
    method,
    headers: {
      ...(token ? { authorization: "Bearer " + token } : {}),
      ...(body ? { "content-type": "application/json" } : {}),
      ...(idem ? { "Idempotency-Key": idem } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { response, body: await response.json() };
}
before(async () => {
  app = await createApp();
  await app.listen(0, "127.0.0.1");
  base = await app.getUrl();
});
after(async () => await app?.close());
test("citizen grievance to verification preserves timeline and ownership", async () => {
  let r;
  const issue = async (persona) => {
    const res = await fetch(base + "/v1/development/session", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-development-key": cfg.demoKey,
      },
      body: JSON.stringify({ persona }),
    });
    return (await res.json()).data.token;
  };
  const citizen = await issue("citizen"),
    officer = await issue("officer");
  const data = {
    categoryId: "50000000-0000-4000-8000-000000000003",
    title: "Synthetic blocked drain",
    description: "Synthetic water pooling after a blockage.",
    wardId: "10000000-0000-4000-8000-000000000001",
    landmark: "Example lane",
    locationSource: "manual",
  };
  const key = randomUUID();
  r = await request("grievances", citizen, "POST", data, key);
  assert.equal(r.response.status, 201, JSON.stringify(r.body));
  const created = r.body.data;
  assert.equal(created.state, "assigned");
  const id = created.id;
  const replay = await request("grievances", citizen, "POST", data, key);
  assert.equal(replay.body.data.id, id);
  async function action(token, type, note, attachment) {
    const result = await request(
      "grievances/" + id + "/actions",
      token,
      "POST",
      {
        type,
        ...(note ? { note } : {}),
        ...(attachment ? { attachment } : {}),
      },
      randomUUID(),
    );
    assert.equal(result.response.status, 201, JSON.stringify(result.body));
    return result.body.data;
  }
  await action(officer, "acknowledge");
  await action(officer, "inspect", "Inspected synthetic site");
  await action(officer, "progress", "Example team working");
  const pixel = (
    await require("../apps/api/node_modules/sharp")({
      create: { width: 2, height: 2, channels: 3, background: "#008080" },
    })
      .png()
      .toBuffer()
  ).toString("base64");
  await action(officer, "resolve", "Example repair completed", {
    mime: "image/png",
    content: pixel,
  });
  await action(citizen, "verify");
  const detail = await request("grievances/" + id, citizen);
  assert.equal(detail.body.data.state, "closed");
  assert.ok(detail.body.data.timeline.length >= 7);
});
