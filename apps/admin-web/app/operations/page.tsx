"use client";
import { useEffect, useRef, useState } from "react";
import type { Map as MapLibreMap } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
type CaseRow = {
  id: string;
  ticket: string;
  title: string;
  state: string;
  ward_id: string | null;
  department_id: string | null;
  overdue: boolean;
};
type PointRow = CaseRow & { longitude: number; latitude: number };
type Group = {
  ward_id: string | null;
  department_id: string | null;
  total: number;
  active: number;
  assigned: number;
  unassigned: number;
  overdue: number;
};
type Detail = CaseRow & {
  description: string;
  location: {
    latitude: number | null;
    longitude: number | null;
    landmark: string;
  };
  timeline: { id: number; kind: string; note: string; created_at: string }[];
  assignments: {
    new_officer: string;
    new_department: string;
    reason: string;
    at: string;
  }[];
  deadlines: { milestone: string; due_at: string }[];
};
type References = {
  wards: { id: string; name: string }[];
  departments: { id: string; name: string }[];
  officers: {
    user_id: string;
    display_name: string;
    department_id: string;
    ward_ids: string[];
    available: boolean;
  }[];
};
const api = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:4100";
const personas = [
  "officer",
  "manager",
  "coordinator",
  "corporator",
  "technician",
];
export default function Operations() {
  const [key, setKey] = useState(""),
    [persona, setPersona] = useState("manager"),
    [token, setToken] = useState(""),
    [role, setRole] = useState<string[]>([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<"queue" | "map" | "datasets">("queue"),
    [cases, setCases] = useState<CaseRow[]>([]),
    [selected, setSelected] = useState<Detail | null>(null),
    [refs, setRefs] = useState<References | null>(null),
    [stats, setStats] = useState<Group[]>([]),
    [points, setPoints] = useState<PointRow[]>([]),
    [bounds, setBounds] = useState<import("geojson").FeatureCollection | null>(
      null,
    ),
    [datasets, setDatasets] = useState<
      { id: string; version: string; status: string; source_kind: string }[]
    >([]);
  const [stateFilter, setStateFilter] = useState(""),
    [wardFilter, setWardFilter] = useState(""),
    [departmentFilter, setDepartmentFilter] = useState(""),
    [officerFilter, setOfficerFilter] = useState(""),
    [action, setAction] = useState("comment"),
    [note, setNote] = useState(""),
    [actionDepartment, setActionDepartment] = useState(""),
    [actionOfficer, setActionOfficer] = useState(""),
    [actionHours, setActionHours] = useState(24),
    [actionFile, setActionFile] = useState<{
      mime: string;
      content: string;
    } | null>(null),
    [newLat, setNewLat] = useState(""),
    [newLon, setNewLon] = useState(""),
    [landmark, setLandmark] = useState(""),
    [preview, setPreview] = useState<{
      reason: string;
      outcome: string;
    } | null>(null),
    [datasetText, setDatasetText] = useState(""),
    [version, setVersion] = useState(""),
    [source, setSource] = useState(""),
    [release, setRelease] = useState(""),
    [sourceKind, setSourceKind] = useState<"synthetic" | "official">(
      "synthetic",
    ),
    [approvalReference, setApprovalReference] = useState(""),
    [expectedWardCount, setExpectedWardCount] = useState(86),
    [configurationKind, setConfigurationKind] = useState<
      "department" | "officer" | "rule"
    >("rule"),
    [configurationText, setConfigurationText] = useState(""),
    [releaseFeatures, setReleaseFeatures] = useState<
      {
        kind: string;
        external_id: string;
        label: string;
        ward_id: string | null;
        department_id: string | null;
      }[]
    >([]),
    [datasetConflicts, setDatasetConflicts] = useState<
      { kind: string; left_id: string; right_id: string }[]
    >([]),
    [mapReady, setMapReady] = useState(false);
  const mapNode = useRef<HTMLDivElement>(null),
    map = useRef<MapLibreMap | null>(null);
  async function request<T>(
    path: string,
    method = "GET",
    body?: unknown,
    access = token,
  ): Promise<T> {
    const response = await fetch(api + "/v1/" + path, {
      method,
      headers: {
        ...(access ? { Authorization: "Bearer " + access } : {}),
        ...(method !== "GET"
          ? {
              "Content-Type": "application/json",
              "Idempotency-Key": crypto.randomUUID(),
            }
          : {}),
        ...(path === "development/session" ? { "x-development-key": key } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
    if (!response.ok) throw new Error(path + " returned " + response.status);
    return (await response.json()).data as T;
  }
  async function work(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed");
    } finally {
      setBusy(false);
    }
  }
  async function login() {
    await work(async () => {
      const result = await request<{ token: string }>(
        "development/session",
        "POST",
        { persona },
        "",
      );
      setToken(result.token);
      const session = await request<{ roles: string[] }>(
        "session",
        "GET",
        undefined,
        result.token,
      );
      setRole(session.roles);
      await refresh(result.token);
    });
  }
  async function refresh(access = token) {
    const [caseData, reference] = await Promise.all([
      request<{ items: CaseRow[] }>(
        "grievances?limit=100",
        "GET",
        undefined,
        access,
      ),
      request<References>("management", "GET", undefined, access).catch(
        () => null,
      ),
    ]);
    setCases(caseData.items);
    setRefs(reference);
    if (reference) {
      const result = await request<{ groups: Group[] }>(
        "geo/stats",
        "GET",
        undefined,
        access,
      ).catch(() => ({ groups: [] }));
      setStats(result.groups);
    }
  }
  async function openCase(id: string) {
    setSelected(await request<Detail>("grievances/" + id));
    setPreview(null);
    setTab("queue");
  }
  async function selectActionFile(file: File) {
    if (
      file.size > 3 * 1024 * 1024 ||
      !["image/png", "image/jpeg", "video/mp4"].includes(file.type)
    ) {
      setError("Choose a PNG, JPEG or MP4 under 3 MiB.");
      return;
    }
    const content = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
      reader.onerror = () => reject(new Error("Evidence could not be read."));
      reader.readAsDataURL(file);
    });
    setActionFile({ mime: file.type, content });
  }
  async function submitAction() {
    if (!selected) return;
    await work(async () => {
      await request("grievances/" + selected.id + "/actions", "POST", {
        type: actionChoice,
        note,
        ...(actionChoice === "resolve" ? { attachment: actionFile } : {}),
        ...(actionChoice === "assign"
          ? {
              officerId: actionOfficer,
              departmentId: actionDepartment,
              wardId: selected.ward_id,
            }
          : {}),
        ...(actionChoice === "extend" ? { hours: actionHours } : {}),
        ...(actionChoice === "request_assistance"
          ? { departmentIds: [actionDepartment] }
          : {}),
      });
      setNote("");
      setActionFile(null);
      await refresh();
      await openCase(selected.id);
    });
  }
  async function previewCorrection() {
    if (!selected) return;
    await work(async () => {
      setPreview(
        await request(
          "geo/grievances/" + selected.id + "/preview-correction",
          "POST",
          { latitude: Number(newLat), longitude: Number(newLon) },
        ),
      );
    });
  }
  async function correct() {
    if (!selected) return;
    await work(async () => {
      await request("geo/grievances/" + selected.id + "/correct", "POST", {
        latitude: Number(newLat),
        longitude: Number(newLon),
        landmark,
        reason: note,
        approveAssignment: preview?.outcome === "assigned",
      });
      await refresh();
      await openCase(selected.id);
    });
  }
  async function loadMap() {
    await work(async () => {
      const view = "west=-1&south=-1&east=2&north=2";
      const query = new URLSearchParams({
        west: "-1",
        south: "-1",
        east: "2",
        north: "2",
        limit: "300",
      });
      if (stateFilter) query.set("state", stateFilter);
      if (wardFilter) query.set("wardId", wardFilter);
      if (departmentFilter) query.set("departmentId", departmentFilter);
      if (officerFilter) query.set("officerId", officerFilter);
      const [p, b, s] = await Promise.all([
        request<{ items: PointRow[] }>("geo/map?" + query),
        request<import("geojson").FeatureCollection>("geo/boundaries?" + view),
        request<{ groups: Group[] }>("geo/stats"),
      ]);
      setPoints(p.items);
      setBounds(b);
      setStats(s.groups);
    });
  }
  useEffect(() => {
    if (tab !== "map" || !mapNode.current || map.current) return;
    let disposed = false;
    void import("maplibre-gl").then((lib) => {
      if (disposed || !mapNode.current) return;
      const instance = new lib.Map({
        container: mapNode.current,
        style: "https://demotiles.maplibre.org/style.json",
        center: [0.5, 0.5],
        zoom: 7,
      });
      map.current = instance;
      instance.on("load", () => {
        instance.addSource("boundaries", {
          type: "geojson",
          data: { type: "FeatureCollection", features: [] },
        });
        instance.addLayer({
          id: "ward-fill",
          type: "fill",
          source: "boundaries",
          filter: ["==", ["get", "kind"], "ward"],
          paint: { "fill-color": "#2b7664", "fill-opacity": 0.16 },
        });
        instance.addLayer({
          id: "ward-line",
          type: "line",
          source: "boundaries",
          paint: { "line-color": "#175a4b", "line-width": 1.5 },
        });
        setMapReady(true);
      });
    });
    return () => {
      disposed = true;
      map.current?.remove();
      map.current = null;
      setMapReady(false);
    };
  }, [tab]);
  useEffect(() => {
    const instance = map.current;
    if (!instance || !bounds || !mapReady) return;
    const update = () => {
      (
        instance.getSource("boundaries") as
          | import("maplibre-gl").GeoJSONSource
          | undefined
      )?.setData(bounds);
    };
    if (instance.isStyleLoaded()) update();
    else instance.once("load", update);
  }, [bounds, tab, mapReady]);
  useEffect(() => {
    const instance = map.current;
    if (!instance || !mapReady) return;
    const markers: import("maplibre-gl").Marker[] = [];
    void import("maplibre-gl").then((lib) => {
      if (!map.current) return;
      for (const p of points) {
        const el = document.createElement("button");
        el.className = "issue-marker";
        el.title = p.title + " - " + p.state;
        el.textContent = "●";
        el.onclick = () => void work(() => openCase(p.id));
        markers.push(
          new lib.Marker({ element: el })
            .setLngLat([p.longitude, p.latitude])
            .addTo(instance),
        );
      }
    });
    return () => markers.forEach((m) => m.remove());
  }, [points, tab, mapReady]);
  async function readDataset(file: File) {
    setDatasetText(await file.text());
    setSource(file.name);
  }
  async function previewDataset() {
    await work(async () => {
      const parsed = JSON.parse(datasetText) as {
        features: { properties: Record<string, unknown>; geometry: unknown }[];
      };
      const features = parsed.features.map((f, i) => ({
        kind: f.properties.kind,
        externalId: f.properties.externalId ?? String(i),
        label: f.properties.label,
        geometry: f.geometry,
        wardId: f.properties.wardId,
        departmentId: f.properties.departmentId,
        departmentName: f.properties.departmentName,
        categoryId: f.properties.categoryId,
        priority: f.properties.priority,
      }));
      const result = await request<{
        releaseId: string;
        conflicts: { kind: string; left_id: string; right_id: string }[];
      }>("geo/datasets/preview", "POST", {
        version,
        source,
        sourceKind,
        ...(sourceKind === "official" ? { approvalReference } : {}),
        ...(sourceKind === "official" ? { expectedWardCount } : {}),
        effectiveFrom: new Date().toISOString().slice(0, 10),
        features,
      });
      setRelease(result.releaseId);
      setDatasetConflicts(result.conflicts);
      await listDatasets();
    });
  }
  async function listDatasets() {
    setDatasets(await request("geo/datasets"));
  }
  async function showFeatures(id: string) {
    await work(async () => {
      setReleaseFeatures(await request("geo/datasets/" + id + "/features"));
      setRelease(id);
    });
  }
  async function saveConfiguration() {
    await work(async () => {
      await request(
        "management/" + configurationKind,
        "POST",
        JSON.parse(configurationText),
      );
      setConfigurationText("");
      await refresh();
    });
  }
  async function decide(id: string, verb: "approve" | "activate") {
    await work(async () => {
      await request("geo/datasets/" + id + "/" + verb, "POST", {
        reason:
          verb === "approve"
            ? "Reviewed synthetic preview"
            : "Activate reviewed synthetic release",
      });
      await listDatasets();
    });
  }
  const label = (
    id: string | null,
    items: { id: string; name: string }[] | undefined,
  ) => items?.find((v) => v.id === id)?.name ?? (id ? "Unknown" : "Unassigned");
  const isOfficer = role.some((r) =>
    ["department_officer", "field_worker"].includes(r),
  );
  const isSupervisor = role.some((r) =>
    ["department_head", "ward_secretariat", "commissioner"].includes(r),
  );
  const officerActions =
    selected?.state === "assigned" || selected?.state === "reopened"
      ? ["acknowledge"]
      : selected?.state === "acknowledged"
        ? ["inspect"]
        : selected?.state === "under_investigation"
          ? ["progress", "await_resources"]
          : selected?.state === "in_progress"
            ? ["progress", "await_resources", "resolve"]
            : selected?.state === "awaiting_resources"
              ? ["resume"]
              : [];
  const actionOptions = isOfficer
    ? [
        ...officerActions,
        "request_assistance",
        "request_reassignment",
        "comment",
      ]
    : isSupervisor
      ? [
          "assign",
          ...(selected?.state === "awaiting_verification" ? ["verify"] : []),
          "extend",
          "outside_jurisdiction",
          "comment",
        ]
      : [];
  const actionChoice = actionOptions.includes(action)
    ? action
    : (actionOptions[0] ?? "comment");
  const actionNeedsNote = !["acknowledge", "verify"].includes(actionChoice);
  const actionDisabled =
    busy ||
    !actionOptions.length ||
    (actionNeedsNote && !note.trim()) ||
    (actionChoice === "resolve" && !actionFile) ||
    (actionChoice === "assign" &&
      (!actionDepartment || !actionOfficer || !selected?.ward_id)) ||
    (actionChoice === "request_assistance" && !actionDepartment);
  return (
    <section className="ops">
      <p className="kicker">SYNTHETIC PROTOTYPE · LOCAL TRAINING DATA</p>
      <h1>Operations</h1>
      <p>
        Review case work, routing and geography with the access of the selected
        training role.
      </p>
      {error ? (
        <p className="ops-error" role="alert">
          {error}
        </p>
      ) : null}
      {!token ? (
        <div className="ops-entry">
          <div className="ops-login">
            <label>
              Training role
              <select
                value={persona}
                onChange={(e) => setPersona(e.target.value)}
              >
                {personas.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>
            <label>
              Local development key
              <input
                type="password"
                value={key}
                onChange={(e) => setKey(e.target.value)}
                autoComplete="off"
              />
            </label>
            <button disabled={busy || !key} onClick={() => void login()}>
              Open training workspace
            </button>
            <p>
              The key is read from your local .env file. It is kept in this
              browser tab only.
            </p>
          </div>
          <aside className="ops-entry-guide">
            <span className="guide-label">TRAINING WORKSPACE</span>
            <h2>See the work behind every report.</h2>
            <p>
              Use a synthetic role to inspect case history, review routing and
              manage versioned geography.
            </p>
            <div className="guide-step">
              <span>01</span>
              <p>Choose the role you want to demonstrate.</p>
            </div>
            <div className="guide-step">
              <span>02</span>
              <p>
                Use the local key kept in your untracked <code>.env</code> file.
              </p>
            </div>
            <div className="guide-step">
              <span>03</span>
              <p>Review only the cases and actions permitted for that role.</p>
            </div>
            <small>
              All displayed people and places are demonstration data.
            </small>
          </aside>
        </div>
      ) : (
        <>
          <div className="ops-toolbar">
            <span>{role.join(", ")}</span>
            <button
              onClick={() => {
                setToken("");
                setRole([]);
                setSelected(null);
              }}
            >
              Leave
            </button>
            <button disabled={busy} onClick={() => void work(() => refresh())}>
              Refresh
            </button>
          </div>
          {tab === "queue" ? (
            <div className="ops-stats" aria-label="Cases in your scope">
              <div className="ops-stat">
                <strong>{cases.length}</strong>
                <span>Visible cases</span>
              </div>
              <div className="ops-stat">
                <strong>
                  {cases.filter((item) => item.state === "assigned").length}
                </strong>
                <span>Assigned</span>
              </div>
              <div className="ops-stat">
                <strong>
                  {cases.filter((item) => item.state === "under_review").length}
                </strong>
                <span>Need review</span>
              </div>
              <div className="ops-stat">
                <strong>{cases.filter((item) => item.overdue).length}</strong>
                <span>Overdue</span>
              </div>
            </div>
          ) : null}
          <div className="ops-tabs">
            <button
              aria-current={tab === "queue"}
              onClick={() => setTab("queue")}
            >
              Case queue
            </button>
            {role.some((r) =>
              ["department_head", "ward_secretariat", "commissioner"].includes(
                r,
              ),
            ) ? (
              <button
                aria-current={tab === "map"}
                onClick={() => {
                  setTab("map");
                  void loadMap();
                }}
              >
                Map and statistics
              </button>
            ) : null}
            {role.includes("technical_admin") ? (
              <button
                aria-current={tab === "datasets"}
                onClick={() => {
                  setTab("datasets");
                  void work(listDatasets);
                }}
              >
                Datasets
              </button>
            ) : null}
          </div>
          {tab === "queue" ? (
            <div className="ops-grid">
              <div>
                <h2>Grievances</h2>
                {cases.map((item) => (
                  <button
                    className="ops-case"
                    key={item.id}
                    onClick={() => void work(() => openCase(item.id))}
                  >
                    <strong>
                      {item.ticket} · {item.title}
                    </strong>
                    <span>
                      {item.state.replaceAll("_", " ")}
                      {item.overdue ? " · overdue" : ""}
                    </span>
                  </button>
                ))}
                {!cases.length ? <p>No cases in this role's scope.</p> : null}
              </div>
              <div>
                {selected ? (
                  <>
                    <h2>{selected.ticket}</h2>
                    <h3>{selected.title}</h3>
                    <p>{selected.description}</p>
                    <p>
                      {selected.state.replaceAll("_", " ")} ·{" "}
                      {selected.location?.landmark}
                    </p>
                    <h3>Work action</h3>
                    <select
                      value={actionChoice}
                      onChange={(e) => setAction(e.target.value)}
                    >
                      {actionOptions.map((v) => (
                        <option key={v} value={v}>
                          {v.replaceAll("_", " ")}
                        </option>
                      ))}
                    </select>
                    {actionChoice === "assign" ||
                    actionChoice === "request_assistance" ? (
                      <select
                        value={actionDepartment}
                        onChange={(e) => {
                          setActionDepartment(e.target.value);
                          setActionOfficer("");
                        }}
                      >
                        <option value="">Choose department</option>
                        {refs?.departments.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    ) : null}
                    {actionChoice === "assign" ? (
                      <select
                        value={actionOfficer}
                        onChange={(e) => setActionOfficer(e.target.value)}
                      >
                        <option value="">Choose available officer</option>
                        {refs?.officers
                          .filter(
                            (o) =>
                              o.available &&
                              o.department_id === actionDepartment &&
                              !!selected.ward_id &&
                              o.ward_ids.includes(selected.ward_id),
                          )
                          .map((o) => (
                            <option key={o.user_id} value={o.user_id}>
                              {o.display_name}
                            </option>
                          ))}
                      </select>
                    ) : null}
                    {actionChoice === "extend" ? (
                      <label>
                        Additional hours
                        <input
                          type="number"
                          min="1"
                          max="168"
                          value={actionHours}
                          onChange={(e) =>
                            setActionHours(Number(e.target.value))
                          }
                        />
                      </label>
                    ) : null}
                    {actionChoice === "resolve" ? (
                      <label>
                        Resolution evidence
                        <input
                          type="file"
                          accept="image/png,image/jpeg,video/mp4"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) void selectActionFile(file);
                          }}
                        />
                        {actionFile ? <span>Evidence ready</span> : null}
                      </label>
                    ) : null}
                    <textarea
                      placeholder="Work note or reason"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                    />
                    <button
                      disabled={!!actionDisabled}
                      onClick={() => void submitAction()}
                    >
                      Submit action
                    </button>
                    <h3>Timeline</h3>
                    {selected.timeline.map((e) => (
                      <p className="ops-event" key={e.id}>
                        <strong>{e.kind.replaceAll("_", " ")}</strong>
                        <br />
                        {e.note}
                        <br />
                        <small>{new Date(e.created_at).toLocaleString()}</small>
                      </p>
                    ))}
                    <h3>Assignment history</h3>
                    {selected.assignments?.map((a, i) => (
                      <p key={i}>
                        {a.reason} · {a.new_officer ?? "review queue"}
                      </p>
                    ))}
                    <h3>SLA deadlines</h3>
                    {selected.deadlines.map((d) => (
                      <p key={d.milestone}>
                        {d.milestone}: {new Date(d.due_at).toLocaleString()}
                      </p>
                    ))}
                    {role.some((r) =>
                      [
                        "department_head",
                        "ward_secretariat",
                        "commissioner",
                      ].includes(r),
                    ) ? (
                      <>
                        <h3>Correct issue location</h3>
                        <div className="ops-coords">
                          <input
                            type="number"
                            step="any"
                            placeholder="Latitude"
                            value={newLat}
                            onChange={(e) => setNewLat(e.target.value)}
                          />
                          <input
                            type="number"
                            step="any"
                            placeholder="Longitude"
                            value={newLon}
                            onChange={(e) => setNewLon(e.target.value)}
                          />
                        </div>
                        <input
                          placeholder="Corrected landmark"
                          value={landmark}
                          onChange={(e) => setLandmark(e.target.value)}
                        />
                        <button
                          disabled={!newLat || !newLon || busy}
                          onClick={() => void previewCorrection()}
                        >
                          Preview routing
                        </button>
                        {preview ? (
                          <p>
                            {preview.outcome}: {preview.reason}
                          </p>
                        ) : null}
                        <button
                          disabled={
                            !preview || !landmark || note.length < 5 || busy
                          }
                          onClick={() => void correct()}
                        >
                          Apply with documented reason
                        </button>
                      </>
                    ) : null}
                  </>
                ) : (
                  <p>Select a grievance to inspect its history.</p>
                )}
              </div>
            </div>
          ) : null}
          {tab === "map" ? (
            <>
              <div className="ops-filters">
                <select
                  value={stateFilter}
                  onChange={(e) => setStateFilter(e.target.value)}
                >
                  <option value="">All states</option>
                  {[
                    "assigned",
                    "under_review",
                    "in_progress",
                    "awaiting_verification",
                    "closed",
                  ].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
                <select
                  value={wardFilter}
                  onChange={(e) => setWardFilter(e.target.value)}
                >
                  <option value="">All wards</option>
                  {refs?.wards.map((w) => (
                    <option value={w.id} key={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
                <select
                  value={departmentFilter}
                  onChange={(e) => setDepartmentFilter(e.target.value)}
                >
                  <option value="">All departments</option>
                  {refs?.departments.map((d) => (
                    <option value={d.id} key={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
                <select
                  value={officerFilter}
                  onChange={(e) => setOfficerFilter(e.target.value)}
                >
                  <option value="">All officers</option>
                  {refs?.officers.map((o) => (
                    <option value={o.user_id} key={o.user_id}>
                      {o.display_name}
                    </option>
                  ))}
                </select>
                <button disabled={busy} onClick={() => void loadMap()}>
                  Apply filters
                </button>
              </div>
              <div
                className="ops-map"
                ref={mapNode}
                aria-label="Synthetic grievance map"
              />
              <p>
                {points.length} visible grievance markers. Statistics reflect
                all cases in your authorized scope.
              </p>
              <table>
                <thead>
                  <tr>
                    <th>Ward</th>
                    <th>Department</th>
                    <th>Total</th>
                    <th>Active</th>
                    <th>Assigned</th>
                    <th>Overdue</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.map((g, i) => (
                    <tr key={i}>
                      <td>{label(g.ward_id, refs?.wards)}</td>
                      <td>{label(g.department_id, refs?.departments)}</td>
                      <td>{g.total}</td>
                      <td>{g.active}</td>
                      <td>{g.assigned}</td>
                      <td>{g.overdue}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          ) : null}
          {tab === "datasets" ? (
            <div className="ops-datasets">
              <h2>Geography releases</h2>
              <p>
                Upload a bounded GeoJSON FeatureCollection with kind, externalId
                and label on each feature. Ward records can be created during
                import; service areas need a department name or ID. Review
                conflicts and provenance before activation.
              </p>
              <input
                type="file"
                accept=".geojson,.json"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void readDataset(file);
                }}
              />
              <input
                placeholder="Release version"
                value={version}
                onChange={(e) => setVersion(e.target.value)}
              />
              <input
                placeholder="Source description"
                value={source}
                onChange={(e) => setSource(e.target.value)}
              />
              <label>
                Source class
                <select
                  value={sourceKind}
                  onChange={(e) =>
                    setSourceKind(e.target.value as "synthetic" | "official")
                  }
                >
                  <option value="synthetic">Synthetic training data</option>
                  <option value="official">
                    Official source with authorization
                  </option>
                </select>
              </label>
              {sourceKind === "official" ? (
                <>
                  <input
                    placeholder="Source authorization reference"
                    value={approvalReference}
                    onChange={(e) => setApprovalReference(e.target.value)}
                  />
                  <label>
                    Approved ward count
                    <input
                      type="number"
                      min="1"
                      max="200"
                      value={expectedWardCount}
                      onChange={(e) =>
                        setExpectedWardCount(Number(e.target.value))
                      }
                    />
                  </label>
                </>
              ) : null}
              <button
                disabled={
                  !datasetText ||
                  !version ||
                  !source ||
                  (sourceKind === "official" && !approvalReference) ||
                  busy
                }
                onClick={() => void previewDataset()}
              >
                Validate and preview
              </button>
              {release ? <p>Preview release: {release}</p> : null}
              {release ? (
                <p>
                  {datasetConflicts.length} overlap conflicts found in preview.
                </p>
              ) : null}
              {datasetConflicts.map((conflict, i) => (
                <p key={i}>
                  {conflict.kind}: {conflict.left_id} overlaps{" "}
                  {conflict.right_id}
                </p>
              ))}
              {datasets.map((d) => (
                <div className="ops-release" key={d.id}>
                  <strong>{d.version}</strong>
                  <span>
                    {d.source_kind} · {d.status}
                  </span>
                  <button onClick={() => void showFeatures(d.id)}>
                    View IDs
                  </button>
                  {d.status === "draft" ? (
                    <button onClick={() => void decide(d.id, "approve")}>
                      Approve
                    </button>
                  ) : null}
                  {["approved", "retired"].includes(d.status) ? (
                    <button onClick={() => void decide(d.id, "activate")}>
                      Activate
                    </button>
                  ) : null}
                </div>
              ))}
              {releaseFeatures.length ? (
                <div>
                  <h3>Release feature IDs</h3>
                  <table>
                    <thead>
                      <tr>
                        <th>Kind</th>
                        <th>External ID</th>
                        <th>Name</th>
                        <th>Ward ID</th>
                        <th>Department ID</th>
                      </tr>
                    </thead>
                    <tbody>
                      {releaseFeatures.map((f) => (
                        <tr key={f.kind + f.external_id}>
                          <td>{f.kind}</td>
                          <td>{f.external_id}</td>
                          <td>{f.label}</td>
                          <td>{f.ward_id ?? ""}</td>
                          <td>{f.department_id ?? ""}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
              <div>
                <h3>Configure department and routing</h3>
                <p>
                  Use the imported IDs above to save an approved department,
                  officer posting or routing rule. Supply JSON fields from the
                  API specification.
                </p>
                <select
                  value={configurationKind}
                  onChange={(e) =>
                    setConfigurationKind(
                      e.target.value as "department" | "officer" | "rule",
                    )
                  }
                >
                  <option value="department">Department</option>
                  <option value="officer">Officer posting</option>
                  <option value="rule">Routing rule</option>
                </select>
                <textarea
                  value={configurationText}
                  onChange={(e) => setConfigurationText(e.target.value)}
                  placeholder='{"categoryId":"...","wardId":"...","departmentId":"...","preferredOfficer":"..."}'
                />
                <button
                  disabled={!configurationText || busy}
                  onClick={() => void saveConfiguration()}
                >
                  Save configuration
                </button>
              </div>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
