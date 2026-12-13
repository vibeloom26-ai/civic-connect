import { useEffect, useRef, useState, type ComponentProps } from "react";
import { View, Text, TextInput, Pressable, StyleSheet } from "react-native";
import {
  Map,
  Camera,
  GeoJSONSource,
  Layer,
  type MapRef,
  type CameraRef,
} from "@maplibre/maplibre-react-native";
import * as Location from "expo-location";
import type { PickerProps, SelectedLocation } from "./LocationPicker.types";
const mapStyle = "https://demotiles.maplibre.org/style.json";
export default function LocationPicker({
  initial,
  onConfirm,
  onCancel,
  apiBase,
  token,
}: PickerProps) {
  const map = useRef<MapRef>(null),
    camera = useRef<CameraRef>(null),
    [point, setPoint] = useState<[number, number]>(
      initial ? [initial.longitude, initial.latitude] : [0.5, 0.5],
    ),
    [source, setSource] = useState<SelectedLocation["source"]>(
      initial?.source ?? "pin",
    ),
    [accuracy, setAccuracy] = useState<number | undefined>(initial?.accuracy),
    [label, setLabel] = useState(initial?.landmark ?? ""),
    [query, setQuery] = useState(""),
    [results, setResults] = useState<
      { label: string; longitude: number; latitude: number }[]
    >([]),
    [message, setMessage] = useState(
      "Move the map until the pin marks the issue.",
    ),
    [busy, setBusy] = useState(false),
    [boundaries, setBoundaries] = useState<
      ComponentProps<typeof GeoJSONSource>["data"] | null
    >(null);
  const counter = useRef(0),
    timer = useRef<ReturnType<typeof setTimeout> | null>(null),
    abort = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    void fetch(apiBase + "/v1/geo/boundaries?west=-1&south=-1&east=3&north=2", {
      headers: { Authorization: "Bearer " + token },
      signal: controller.signal,
    })
      .then(async (response) => {
        if (response.ok) setBoundaries((await response.json()).data);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setMessage(
            "Training boundaries unavailable. Move the map or enter coordinates.",
          );
      });
    return () => controller.abort();
  }, [apiBase, token]);
  async function reverse(coords: [number, number]) {
    const current = ++counter.current;
    try {
      const r = await fetch(
        apiBase +
          "/v1/geo/reverse?longitude=" +
          coords[0] +
          "&latitude=" +
          coords[1],
        { headers: { Authorization: "Bearer " + token } },
      );
      const value = (await r.json()).data;
      if (current === counter.current) setLabel(value.label ?? "");
    } catch {
      setMessage("Address lookup unavailable. Enter a landmark.");
    }
  }
  function search(value: string) {
    setQuery(value);
    abort.current?.abort();
    if (timer.current) clearTimeout(timer.current);
    if (value.trim().length < 2) {
      setResults([]);
      return;
    }
    const current = ++counter.current;
    timer.current = setTimeout(async () => {
      const controller = new AbortController();
      abort.current = controller;
      setBusy(true);
      try {
        const response = await fetch(
          apiBase + "/v1/geo/search?q=" + encodeURIComponent(value),
          {
            headers: { Authorization: "Bearer " + token },
            signal: controller.signal,
          },
        );
        const candidates = (await response.json()).data;
        if (current === counter.current) setResults(candidates);
      } catch {
        if (!controller.signal.aborted)
          setMessage("Search unavailable. Move the map or enter a landmark.");
      } finally {
        if (current === counter.current) setBusy(false);
      }
    }, 350);
  }
  async function locate() {
    setBusy(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        setMessage("Location permission denied. Search or move the map.");
        return;
      }
      const current = await Promise.race([
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("timeout")), 10000),
        ),
      ]);
      const coords: [number, number] = [
        current.coords.longitude,
        current.coords.latitude,
      ];
      camera.current?.easeTo({ center: coords, duration: 350 });
      setPoint(coords);
      setSource("gps");
      setAccuracy(current.coords.accuracy ?? undefined);
      setMessage(
        (current.coords.accuracy ?? 0) > 100
          ? "Location is approximate. Adjust the pin."
          : "Device location found. Confirm the issue pin.",
      );
    } catch {
      setMessage("GPS unavailable. Move the map or search.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={s.container}>
      <Pressable onPress={onCancel} style={s.button}>
        <Text>Back</Text>
      </Pressable>
      <Text style={s.title}>Choose issue location</Text>
      <TextInput
        accessibilityLabel="Search landmark"
        placeholder="Search training places"
        value={query}
        onChangeText={search}
        style={s.input}
      />
      {results.map((r, i) => (
        <Pressable
          key={i}
          style={s.button}
          onPress={() => {
            const coords: [number, number] = [r.longitude, r.latitude];
            camera.current?.easeTo({ center: coords, duration: 350 });
            setPoint(coords);
            setLabel(r.label);
            setSource("search");
            setResults([]);
          }}
        >
          <Text>{r.label}</Text>
        </Pressable>
      ))}
      <View style={s.map}>
        <Map
          ref={map}
          mapStyle={mapStyle}
          style={s.map}
          onRegionDidChange={async () => {
            const center = await map.current?.getCenter();
            if (center) {
              setPoint(center);
              setSource("pin");
              void reverse(center);
            }
          }}
          onDidFailLoadingMap={() =>
            setMessage("Map unavailable. Enter coordinates and landmark.")
          }
        >
          <Camera ref={camera} initialViewState={{ center: point, zoom: 7 }} />
          {boundaries ? (
            <GeoJSONSource id="training-boundaries" data={boundaries}>
              <Layer
                id="training-wards"
                type="fill"
                filter={["==", ["get", "kind"], "ward"]}
                paint={{ "fill-color": "#4da489", "fill-opacity": 0.38 }}
              />
              <Layer
                id="training-outlines"
                type="line"
                filter={["==", ["get", "kind"], "ward"]}
                paint={{ "line-color": "#145c4c", "line-width": 2 }}
              />
            </GeoJSONSource>
          ) : null}
        </Map>
        <View pointerEvents="none" style={s.pin}>
          <Text style={s.pinText}>●</Text>
        </View>
      </View>
      <Pressable onPress={() => void locate()} disabled={busy} style={s.button}>
        <Text>Use my location</Text>
      </Pressable>
      <Text accessibilityLiveRegion="polite">{message}</Text>
      <Text>
        {point[1].toFixed(5)}, {point[0].toFixed(5)}{" "}
        {accuracy ? " ±" + Math.round(accuracy) + " m" : ""}
      </Text>
      <TextInput
        accessibilityLabel="Landmark or street"
        placeholder="Landmark or street"
        value={label}
        onChangeText={setLabel}
        style={s.input}
      />
      <View style={s.row}>
        <TextInput
          accessibilityLabel="Latitude"
          keyboardType="decimal-pad"
          value={String(point[1])}
          onChangeText={(v) => {
            const n = Number(v);
            if (Number.isFinite(n) && n >= -90 && n <= 90) {
              setPoint([point[0], n]);
              camera.current?.easeTo({ center: [point[0], n], duration: 200 });
              setSource("manual");
            }
          }}
          style={[s.input, s.half]}
        />
        <TextInput
          accessibilityLabel="Longitude"
          keyboardType="decimal-pad"
          value={String(point[0])}
          onChangeText={(v) => {
            const n = Number(v);
            if (Number.isFinite(n) && n >= -180 && n <= 180) {
              setPoint([n, point[1]]);
              camera.current?.easeTo({ center: [n, point[1]], duration: 200 });
              setSource("manual");
            }
          }}
          style={[s.input, s.half]}
        />
      </View>
      <Pressable
        style={s.primary}
        onPress={() =>
          label.trim()
            ? onConfirm({
                latitude: point[1],
                longitude: point[0],
                source,
                accuracy,
                landmark: label.trim(),
              })
            : setMessage("Enter a landmark before confirming.")
        }
      >
        <Text style={{ color: "white" }}>Confirm issue location</Text>
      </Pressable>
      <Text>
        Issue location may differ from current location. Training geography is
        synthetic.
      </Text>
    </View>
  );
}
const s = StyleSheet.create({
  container: { flex: 1, padding: 16, gap: 10 },
  title: { fontSize: 23, fontWeight: "600" },
  map: { height: 330, flex: 1, position: "relative" },
  pin: {
    position: "absolute",
    left: "50%",
    top: "50%",
    transform: [{ translateX: -9 }, { translateY: -18 }],
  },
  pinText: { fontSize: 34, color: "#116553" },
  input: {
    borderWidth: 1,
    borderColor: "#859c90",
    borderRadius: 6,
    padding: 10,
    minHeight: 44,
  },
  button: {
    borderWidth: 1,
    borderColor: "#859c90",
    borderRadius: 6,
    padding: 10,
    minHeight: 44,
    alignSelf: "flex-start",
  },
  primary: {
    backgroundColor: "#116553",
    padding: 14,
    borderRadius: 6,
    alignItems: "center",
  },
  row: { flexDirection: "row", gap: 8 },
  half: { flex: 1 },
});
