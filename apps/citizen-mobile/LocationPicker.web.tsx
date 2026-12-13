import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import "./picker.css";
import type { PickerProps, SelectedLocation } from "./LocationPicker.types";
const training: [number, number] = [0.5, 0.5];
export default function LocationPicker({
  initial,
  onConfirm,
  onCancel,
  apiBase,
  token,
}: PickerProps) {
  const node = useRef<HTMLDivElement | null>(null),
    map = useRef<maplibregl.Map | null>(null),
    searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null),
    reverseTimer = useRef<ReturnType<typeof setTimeout> | null>(null),
    abort = useRef<AbortController | null>(null),
    revision = useRef(0);
  const [point, setPoint] = useState<[number, number]>(
      initial ? [initial.longitude, initial.latitude] : training,
    ),
    [source, setSource] = useState<SelectedLocation["source"]>(
      initial?.source ?? "pin",
    ),
    [accuracy, setAccuracy] = useState<number | undefined>(initial?.accuracy),
    [label, setLabel] = useState(initial?.landmark ?? ""),
    [query, setQuery] = useState(""),
    [candidates, setCandidates] = useState<
      { label: string; longitude: number; latitude: number }[]
    >([]),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(
      "Move the map so the pin marks the issue.",
    );
  useEffect(() => {
    if (!node.current) return;
    const instance = new maplibregl.Map({
      container: node.current,
      style: "https://demotiles.maplibre.org/style.json",
      center: initial ? [initial.longitude, initial.latitude] : training,
      zoom: initial ? 13 : 7,
      attributionControl: {},
    });
    map.current = instance;
    instance.on("load", async () => {
      try {
        const response = await fetch(
          apiBase + "/v1/geo/boundaries?west=-1&south=-1&east=3&north=2",
          { headers: { Authorization: "Bearer " + token } },
        );
        if (!response.ok || map.current !== instance) return;
        const collection = (await response.json())
          .data as import("geojson").FeatureCollection;
        if (map.current !== instance) return;
        instance.addSource("training-boundaries", {
          type: "geojson",
          data: collection,
        });
        instance.addLayer({
          id: "training-wards",
          type: "fill",
          source: "training-boundaries",
          filter: ["==", ["get", "kind"], "ward"],
          paint: { "fill-color": "#4da489", "fill-opacity": 0.38 },
        });
        instance.addLayer({
          id: "training-outlines",
          type: "line",
          source: "training-boundaries",
          filter: ["==", ["get", "kind"], "ward"],
          paint: { "line-color": "#145c4c", "line-width": 2 },
        });
      } catch {
        setMessage(
          "Training boundaries unavailable. Move the map or enter coordinates.",
        );
      }
    });
    instance.on("moveend", () => {
      const c = instance.getCenter();
      setPoint([c.lng, c.lat]);
      setSource("pin");
      revision.current++;
      if (reverseTimer.current) clearTimeout(reverseTimer.current);
      const current = revision.current;
      reverseTimer.current = setTimeout(async () => {
        try {
          const r = await fetch(
            apiBase +
              "/v1/geo/reverse?longitude=" +
              c.lng +
              "&latitude=" +
              c.lat,
            { headers: { Authorization: "Bearer " + token } },
          );
          const data = (await r.json()).data;
          if (current === revision.current) setLabel(data.label ?? "");
        } catch {
          if (current === revision.current)
            setMessage("Address lookup unavailable. Enter a landmark.");
        }
      }, 500);
    });
    instance.on("error", () =>
      setMessage(
        "Map tiles unavailable. Enter coordinates and a landmark below.",
      ),
    );
    return () => {
      instance.remove();
      map.current = null;
      if (reverseTimer.current) clearTimeout(reverseTimer.current);
      if (searchTimer.current) clearTimeout(searchTimer.current);
      abort.current?.abort();
    };
  }, [apiBase, token]);
  function search(value: string) {
    setQuery(value);
    abort.current?.abort();
    if (searchTimer.current) clearTimeout(searchTimer.current);
    if (value.trim().length < 2) {
      setCandidates([]);
      return;
    }
    const current = ++revision.current;
    searchTimer.current = setTimeout(async () => {
      const controller = new AbortController();
      abort.current = controller;
      setBusy(true);
      try {
        const r = await fetch(
          apiBase + "/v1/geo/search?q=" + encodeURIComponent(value.trim()),
          {
            headers: { Authorization: "Bearer " + token },
            signal: controller.signal,
          },
        );
        const result = (await r.json()).data;
        if (current === revision.current) setCandidates(result);
      } catch {
        if (!controller.signal.aborted)
          setMessage(
            "Search is unavailable. Move the map or enter coordinates.",
          );
      } finally {
        if (current === revision.current) setBusy(false);
      }
    }, 350);
  }
  function locate() {
    if (!navigator.geolocation) {
      setMessage("This device cannot provide a location. Move the map.");
      return;
    }
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const coords: [number, number] = [
          p.coords.longitude,
          p.coords.latitude,
        ];
        map.current?.easeTo({ center: coords, zoom: 15 });
        setPoint(coords);
        setSource("gps");
        setAccuracy(p.coords.accuracy);
        setMessage(
          p.coords.accuracy > 100
            ? "Location is approximate. Adjust the pin before confirming."
            : "Device location found. Confirm the issue pin.",
        );
        setBusy(false);
      },
      () => {
        setMessage(
          "Location permission or GPS unavailable. Move the map or search.",
        );
        setBusy(false);
      },
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 0 },
    );
  }
  function submit() {
    if (!label.trim()) {
      setMessage("Enter a landmark before confirming.");
      return;
    }
    onConfirm({
      latitude: point[1],
      longitude: point[0],
      source,
      accuracy,
      landmark: label.trim(),
    });
  }
  return (
    <div className="picker">
      <div className="picker-top">
        <button onClick={onCancel}>Back</button>
        <strong>Choose issue location</strong>
      </div>
      <label>
        Search landmark
        <input
          value={query}
          onChange={(e) => search(e.target.value)}
          placeholder="Search training wards or localities"
        />
      </label>
      {busy && <p role="status">Looking up location…</p>}
      {candidates.map((item, i) => (
        <button
          className="candidate"
          key={i}
          onClick={() => {
            map.current?.easeTo({
              center: [item.longitude, item.latitude],
              zoom: 14,
            });
            setPoint([item.longitude, item.latitude]);
            setSource("search");
            setLabel(item.label);
            setCandidates([]);
            setQuery(item.label);
          }}
        >
          {item.label}
        </button>
      ))}
      <div className="map-wrap">
        <div className="map-canvas" ref={node} />
        <div className="centre-pin" aria-label="Selected issue point">
          ●
        </div>
        <button className="recenter" disabled={busy} onClick={locate}>
          Use my location
        </button>
      </div>
      <p role="status">{message}</p>
      <p className="coordinates">
        {point[1].toFixed(5)}, {point[0].toFixed(5)}{" "}
        {accuracy !== undefined ? " · ±" + Math.round(accuracy) + " m" : ""}
      </p>
      <label>
        Landmark or street
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Where is the problem?"
        />
      </label>
      <div className="coord-edit">
        <label>
          Latitude
          <input
            type="number"
            value={point[1]}
            onChange={(e) => {
              const lat = Number(e.target.value);
              if (Number.isFinite(lat) && lat >= -90 && lat <= 90) {
                setPoint([point[0], lat]);
                map.current?.jumpTo({ center: [point[0], lat] });
                setSource("manual");
              }
            }}
          />
        </label>
        <label>
          Longitude
          <input
            type="number"
            value={point[0]}
            onChange={(e) => {
              const lon = Number(e.target.value);
              if (Number.isFinite(lon) && lon >= -180 && lon <= 180) {
                setPoint([lon, point[1]]);
                map.current?.jumpTo({ center: [lon, point[1]] });
                setSource("manual");
              }
            }}
          />
        </label>
      </div>
      <button className="primary" onClick={submit}>
        Confirm issue location
      </button>
      <p className="hint">
        The issue pin can differ from your current location. Training geography
        is synthetic.
      </p>
    </div>
  );
}
