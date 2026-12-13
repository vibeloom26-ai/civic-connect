const { test, before, after } = require("node:test"),
  assert = require("node:assert/strict"),
  { randomUUID } = require("node:crypto");
process.loadEnvFile(".env");
const { createApp } = require("../apps/api/dist/main"),
  { settings } = require("../packages/config/dist"),
  { database } = require("../packages/database/dist");
const cfg = settings(),
  pool = database(cfg.db);
let app, base;
const category = "50000000-0000-4000-8000-000000000003";
async function call(path, token, method = "GET", body) {
  const r = await fetch(base + "/v1/" + path, {
    method,
    headers: {
      ...(token ? { authorization: "Bearer " + token } : {}),
      ...(body
        ? {
            "Content-Type": "application/json",
            "Idempotency-Key": randomUUID(),
          }
        : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, data: await r.json() };
}
async function login(persona) {
  const r = await fetch(base + "/v1/development/session", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-development-key": cfg.demoKey,
    },
    body: JSON.stringify({ persona }),
  });
  assert.equal(r.status, 201);
  return (await r.json()).data.token;
}
before(async () => {
  app = await createApp();
  await app.listen(0, "127.0.0.1");
  base = await app.getUrl();
});
after(async () => {
  await app.close();
  await pool.end();
});
test("PostGIS resolves interior, shared edge, outside and MultiPolygon", async () => {
  const citizen = await login("citizen");
  const lookup = async (latitude, longitude) =>
    call(
      "geo/lookup?latitude=" +
        latitude +
        "&longitude=" +
        longitude +
        "&categoryId=" +
        category,
      citizen,
    );
  const inside = await lookup(0.5, 0.5);
  assert.equal(inside.status, 200);
  assert.equal(inside.data.data.outcome, "assigned");
  assert.equal(inside.data.data.wardId, "10000000-0000-4000-8000-000000000001");
  const edge = await lookup(0.5, 1);
  assert.equal(edge.data.data.reason, "ambiguous_ward");
  const outside = await lookup(20, 70);
  assert.equal(outside.data.data.reason, "outside_municipality");
  const multi = await lookup(0.5, 2.2);
  assert.equal(multi.data.data.wardId, "10000000-0000-4000-8000-000000000003");
  assert.equal(multi.data.data.reason, "missing_service_area");
  const boundaries = await call(
    "geo/boundaries?west=-1&south=-1&east=3&north=2",
    citizen,
  );
  assert.equal(boundaries.status, 200);
  assert.ok(
    boundaries.data.data.features.some((f) => f.properties.kind === "ward"),
  );
  assert.ok(
    boundaries.data.data.features.every(
      (f) => f.properties.kind !== "service_area",
    ),
  );
  assert.equal((await lookup(190, 0.5)).status, 400);
});
test("confirmed coordinate assigns, edge retains review, staff map and statistics are scoped", async () => {
  const citizen = await login("citizen"),
    manager = await login("manager"),
    corporator = await login("corporator");
  const report = (latitude, longitude) =>
    call("grievances", citizen, "POST", {
      categoryId: category,
      title: "Synthetic point report",
      description: "Example overflow at a training point.",
      landmark: "Example crossing",
      latitude,
      longitude,
      locationSource: "pin",
    });
  const inside = await report(0.55, 0.55);
  assert.equal(inside.status, 201, JSON.stringify(inside.data));
  assert.equal(inside.data.data.state, "assigned");
  const edge = await report(0.55, 1);
  assert.equal(edge.status, 201);
  assert.equal(edge.data.data.state, "under_review");
  const decisions = await pool.query(
    "SELECT reason,release_id FROM geo_decisions WHERE case_id=$1",
    [inside.data.data.id],
  );
  assert.equal(decisions.rows[0].reason, "approved_rule");
  assert.ok(decisions.rows[0].release_id);
  const map = await call("geo/map?west=0&south=0&east=1&north=1", manager);
  assert.equal(map.status, 200);
  assert.ok(map.data.data.items.some((x) => x.id === inside.data.data.id));
  assert.equal(
    (await call("geo/map?west=0&south=0&east=1&north=1", corporator)).status,
    403,
  );
  const stats = await call("geo/stats", manager);
  assert.equal(stats.status, 200);
  assert.ok(stats.data.data.groups.some((x) => x.total > 0));
  const nearby = await call("geo/nearby?latitude=.55&longitude=.55", citizen);
  assert.equal(nearby.status, 200);
  assert.deepEqual(nearby.data.data.items, []);
});

test("dataset preview, activation and rollback preserve historic case release", async () => {
  const admin = await login("technician"),
    citizen = await login("citizen");
  const original = (
    await pool.query("SELECT id FROM geo_releases WHERE status='active'")
  ).rows[0].id;
  const rows = await pool.query(
    "SELECT kind,external_id,label,ST_AsGeoJSON(geometry)::json geometry,ward_id,department_id,category_id,priority FROM geo_features WHERE release_id=$1",
    [original],
  );
  const features = rows.rows.map((f) => ({
    kind: f.kind,
    externalId: f.external_id,
    label: f.label,
    geometry: f.geometry,
    wardId: f.ward_id,
    departmentId: f.department_id,
    categoryId: f.category_id,
    priority: f.priority,
  }));
  const bad = await call("geo/datasets/preview", admin, "POST", {
    version: "bad-" + randomUUID(),
    source: "Synthetic test",
    sourceKind: "synthetic",
    effectiveFrom: "2026-01-01",
    features: features.map((f, i) =>
      i === 1
        ? {
            ...f,
            geometry: {
              type: "Polygon",
              coordinates: [
                [
                  [0, 0],
                  [1, 1],
                  [0, 1],
                  [1, 0],
                  [0, 0],
                ],
              ],
            },
          }
        : f,
    ),
  });
  assert.equal(bad.status, 400);
  const preview = await call("geo/datasets/preview", admin, "POST", {
    version: "test-" + randomUUID(),
    source: "Synthetic test",
    sourceKind: "synthetic",
    effectiveFrom: "2026-01-01",
    features,
  });
  assert.equal(preview.status, 201, JSON.stringify(preview.data));
  const release = preview.data.data.releaseId;
  assert.equal(
    (
      await call("geo/datasets/" + release + "/approve", admin, "POST", {
        reason: "Reviewed synthetic test release",
      })
    ).status,
    201,
  );
  assert.equal(
    (
      await call("geo/datasets/" + release + "/activate", admin, "POST", {
        reason: "Activate synthetic test release",
      })
    ).status,
    201,
  );
  const report = await call("grievances", citizen, "POST", {
    categoryId: category,
    title: "Release history sample",
    description: "A synthetic case under a versioned dataset.",
    landmark: "Example junction",
    latitude: 0.5,
    longitude: 0.5,
  });
  assert.equal(report.status, 201, JSON.stringify(report.data));
  const recorded = (
    await pool.query(
      "SELECT release_id FROM grievance_locations WHERE case_id=$1",
      [report.data.data.id],
    )
  ).rows[0].release_id;
  assert.equal(recorded, release);
  assert.equal(
    (
      await call("geo/datasets/" + original + "/activate", admin, "POST", {
        reason: "Rollback to original synthetic release",
      })
    ).status,
    201,
  );
  const after = (
    await pool.query(
      "SELECT release_id FROM grievance_locations WHERE case_id=$1",
      [report.data.data.id],
    )
  ).rows[0].release_id;
  assert.equal(after, release);
});

test("dashboard import resolves new ward and department IDs and validates official counts", async () => {
  const admin = await login("technician"),
    citizen = await login("citizen");
  const original = (
    await pool.query("SELECT id FROM geo_releases WHERE status='active'")
  ).rows[0].id;
  const rows = await pool.query(
    "SELECT kind,external_id,label,ST_AsGeoJSON(geometry)::json geometry,category_id,priority FROM geo_features WHERE release_id=$1",
    [original],
  );
  const features = rows.rows.map((f) => ({
    kind: f.kind,
    externalId: f.external_id,
    label: f.label,
    geometry: f.geometry,
    categoryId: f.category_id,
    priority: f.priority,
    ...(f.kind === "service_area"
      ? { departmentName: "Synthetic import department" }
      : {}),
  }));
  const invalidCount = await call("geo/datasets/preview", admin, "POST", {
    version: "count-" + randomUUID(),
    source: "Test source",
    sourceKind: "official",
    approvalReference: "Test approval reference",
    expectedWardCount: 86,
    effectiveFrom: "2026-01-01",
    features,
  });
  assert.equal(invalidCount.status, 400);
  const preview = await call("geo/datasets/preview", admin, "POST", {
    version: "import-" + randomUUID(),
    source: "Synthetic test import",
    sourceKind: "synthetic",
    effectiveFrom: "2026-01-01",
    features,
  });
  assert.equal(preview.status, 201, JSON.stringify(preview.data));
  const releaseId = preview.data.data.releaseId;
  const resolved = await call("geo/datasets/" + releaseId + "/features", admin);
  assert.equal(resolved.status, 200);
  assert.ok(resolved.data.data.some((f) => f.kind === "ward" && f.ward_id));
  assert.ok(
    resolved.data.data.some(
      (f) => f.kind === "service_area" && f.department_id,
    ),
  );
  assert.equal(
    (await call("geo/datasets/" + releaseId + "/features", citizen)).status,
    403,
  );
  const ids = resolved.data.data
    .filter((f) => f.kind === "ward")
    .map((f) => f.ward_id);
  const wards = await pool.query(
    "SELECT synthetic FROM wards WHERE id=ANY($1::uuid[])",
    [ids],
  );
  assert.ok(wards.rows.every((w) => w.synthetic));
});

test("correction keeps SLA and assignment history; duplicate and hotspot queries use case points", async () => {
  const citizen = await login("citizen"),
    manager = await login("manager");
  const report = async (latitude, longitude) => {
    const r = await call("grievances", citizen, "POST", {
      categoryId: category,
      title: "Synthetic recurring drain",
      description: "Repeated issue at a fictional point.",
      landmark: "Fictional junction",
      latitude,
      longitude,
    });
    assert.equal(r.status, 201, JSON.stringify(r.data));
    return r.data.data.id;
  };
  const a = await report(0.55, 0.55),
    b = await report(0.5501, 0.5501);
  await report(0.5502, 0.5502);
  const before = await pool.query(
    "SELECT milestone,due_at FROM case_deadlines WHERE case_id=$1 ORDER BY milestone",
    [a],
  );
  const suggestions = await call("geo/duplicates/" + a, manager);
  assert.equal(suggestions.status, 200, JSON.stringify(suggestions.data));
  assert.ok(suggestions.data.data.some((x) => x.id === b));
  const hotspot = await call("geo/hotspots?minimum=3&radiusM=3000", manager);
  assert.equal(hotspot.status, 200, JSON.stringify(hotspot.data));
  assert.ok(hotspot.data.data.items.some((x) => x.reports >= 3));
  const preview = await call(
    "geo/grievances/" + a + "/preview-correction",
    manager,
    "POST",
    { latitude: 0.6, longitude: 0.6 },
  );
  assert.equal(preview.status, 201);
  assert.equal(preview.data.data.outcome, "assigned");
  const corrected = await call(
    "geo/grievances/" + a + "/correct",
    manager,
    "POST",
    {
      latitude: 0.6,
      longitude: 0.6,
      landmark: "Corrected fictional junction",
      reason: "Resident clarified the issue point",
      approveAssignment: true,
    },
  );
  assert.equal(corrected.status, 201, JSON.stringify(corrected.data));
  const after = await pool.query(
    "SELECT milestone,due_at FROM case_deadlines WHERE case_id=$1 ORDER BY milestone",
    [a],
  );
  assert.deepEqual(after.rows, before.rows);
  const assignments = await pool.query(
    "SELECT count(*)::int n FROM case_assignments WHERE case_id=$1",
    [a],
  );
  assert.ok(assignments.rows[0].n >= 2);
  const history = await pool.query(
    "SELECT old_point IS NOT NULL previous,new_point IS NOT NULL current FROM location_corrections WHERE case_id=$1",
    [a],
  );
  assert.deepEqual(history.rows[0], { previous: true, current: true });
  assert.equal(
    (
      await call(
        "geo/grievances/" + a + "/preview-correction",
        citizen,
        "POST",
        { latitude: 0.7, longitude: 0.7 },
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await call("geo/nearby/" + a + "/review", citizen, "POST", {
        decision: "approved",
        summary: "Drain report",
        reason: "Looks safe for publication",
      })
    ).status,
    403,
  );
  const publicReview = await call(
    "geo/nearby/" + a + "/review",
    manager,
    "POST",
    {
      decision: "approved",
      summary: "Drain report near training junction",
      reason: "Reviewed for safe publication",
    },
  );
  assert.equal(publicReview.status, 201, JSON.stringify(publicReview.data));
  const nearby = await call(
    "geo/nearby?latitude=.6&longitude=.6&distanceM=1000",
    citizen,
  );
  assert.equal(nearby.status, 200);
  const item = nearby.data.data.items.find((x) => x.id === a);
  assert.equal(item.title, "Drain report near training junction");
  assert.equal(Number(item.latitude), 0.6);
  assert.equal(
    (await call("geo/nearby/" + a + "/follow", citizen, "POST", {})).status,
    201,
  );
  assert.equal(
    (await call("geo/nearby/" + a + "/follow", citizen, "POST", {})).status,
    201,
  );
});
