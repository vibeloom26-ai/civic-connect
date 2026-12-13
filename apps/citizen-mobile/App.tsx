import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  useWindowDimensions,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import * as Crypto from "expo-crypto";
import * as DocumentPicker from "expo-document-picker";
import { readAsStringAsync } from "expo-file-system/legacy";
import { languages, type Language } from "@vcc/shared-types";
import { tokens as c } from "@vcc/design-tokens";
import LocationPicker from "./LocationPicker";
import type { SelectedLocation } from "./LocationPicker.types";
import { base, call, setBase } from "./api";
import {
  readToken,
  saveToken,
  clearToken,
  readApiUrl,
  saveApiUrl,
} from "./session";
import { copy } from "./citizen-copy";
type Category = { id: string; name: string };
type Catalog = {
  categories: Category[];
  wards: { id: string; name: string }[];
};
type Summary = {
  id: string;
  ticket: string;
  title: string;
  state: string;
  created_at: string;
  overdue: boolean;
  synthetic: boolean;
};
type Detail = {
  id: string;
  ticket: string;
  title: string;
  description: string;
  state: string;
  location: {
    landmark: string;
    latitude: number | null;
    longitude: number | null;
  };
  timeline: { id: number; kind: string; note: string; created_at: string }[];
  media: { id: string; media_type: string; size: number; kind: string }[];
  deadlines: { milestone: string; due_at: string }[];
  verification: string | null;
};
type Notice = {
  id: string;
  kind: string;
  case_id: string;
  created_at: string;
  read_at: string | null;
};
type NearbyItem = {
  id: string;
  title: string;
  state: string;
  distance_m: number;
  synthetic: boolean;
};
const initial = {
  title: "",
  description: "",
  categoryId: "",
  wardId: "",
  landmark: "",
  location: null as SelectedLocation | null,
  attachment: null as { mime: string; content: string } | null,
};
function Button({
  title,
  onPress,
  disabled = false,
  active = false,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  active?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled, selected: active }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.button,
        active && styles.active,
        disabled && styles.disabled,
      ]}
    >
      <Text style={[styles.buttonText, active && styles.activeText]}>
        {title}
      </Text>
    </Pressable>
  );
}
function Input({
  label,
  value,
  onChange,
  multiline = false,
  keyboardType,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  multiline?: boolean;
  keyboardType?: "phone-pad" | "number-pad";
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChange}
        multiline={multiline}
        keyboardType={keyboardType}
        style={[styles.input, multiline && styles.multiline]}
      />
    </View>
  );
}
export default function App() {
  const { width: windowWidth } = useWindowDimensions();
  const [language, setLanguage] = useState<Language>("en"),
    t = copy[language],
    [token, setToken] = useState<string | null>(null),
    [ready, setReady] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  const [phone, setPhone] = useState("+990"),
    [apiAddress, setApiAddress] = useState(base),
    [challenge, setChallenge] = useState(""),
    [demoCode, setDemoCode] = useState(""),
    [code, setCode] = useState("");
  const [screen, setScreen] = useState<
      | "feed"
      | "explore"
      | "profile"
      | "report"
      | "issues"
      | "notices"
      | "detail"
      | "review"
      | "picker"
      | "confirmation"
    >("feed"),
    [catalog, setCatalog] = useState<Catalog | null>(null),
    [issues, setIssues] = useState<Summary[]>([]),
    [notices, setNotices] = useState<Notice[]>([]),
    [nearby, setNearby] = useState<NearbyItem[]>([]),
    [detail, setDetail] = useState<Detail | null>(null),
    [draft, setDraft] = useState(initial),
    [reason, setReason] = useState(""),
    [confirmation, setConfirmation] = useState(""),
    draftKey = useRef<string | null>(null);
  useEffect(() => {
    void (async () => {
      try {
        const savedAddress = await readApiUrl();
        if (savedAddress) setApiAddress(setBase(savedAddress));
        const stored = await readToken();
        if (stored && base) {
          await call("session", stored);
          setToken(stored);
        }
      } catch {
        await clearToken();
      } finally {
        setReady(true);
      }
    })();
  }, []);
  async function connectBackend() {
    await run(async () => {
      const address = setBase(apiAddress);
      const response = await fetch(address + "/v1/health", {
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw new Error("Backend health check failed.");
      await saveApiUrl(address);
      setApiAddress(address);
      setMessage("Backend connected.");
    });
  }
  useEffect(() => {
    if (!token) return;
    void loadCatalog();
    void loadNearby(token);
  }, [token]);
  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await work();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function loadCatalog() {
    try {
      setCatalog(await call<Catalog>("catalog", token));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Categories unavailable.");
    }
  }
  async function loadIssues() {
    const result = await call<{ items: Summary[] }>("grievances", token);
    setIssues(result.items);
    setScreen("issues");
  }
  async function loadNotices() {
    setNotices(await call<Notice[]>("notifications", token));
    setScreen("notices");
  }
  async function loadNearby(sessionToken: string) {
    try {
      const result = await call<{ items: NearbyItem[] }>(
        "geo/nearby?latitude=0.5&longitude=0.5&distanceM=5000",
        sessionToken,
      );
      setNearby(result.items);
    } catch {
      setNearby([]);
    }
  }
  async function openCase(caseId: string) {
    setDetail(await call<Detail>("grievances/" + caseId, token));
    setScreen("detail");
  }
  async function begin() {
    await run(async () => {
      const result = await call<{ challengeId: string; demoCode: string }>(
        "citizens/challenges",
        null,
        "POST",
        { phone },
      );
      setChallenge(result.challengeId);
      setDemoCode(result.demoCode);
      setMessage("Prototype code: " + result.demoCode);
    });
  }
  async function login() {
    await run(async () => {
      const result = await call<{ token: string }>(
        "citizens/verify",
        null,
        "POST",
        { challengeId: challenge, code, language, consent: true },
      );
      await saveToken(result.token);
      setToken(result.token);
      setScreen("feed");
      setMessage("Signed in.");
    });
  }
  async function logout() {
    await run(async () => {
      if (token) await call("session", token, "DELETE");
      await clearToken();
      setToken(null);
      setDetail(null);
      setIssues([]);
      setScreen("feed");
    });
  }
  async function selectFile() {
    await run(async () => {
      const picked = await DocumentPicker.getDocumentAsync({
        type: ["image/png", "image/jpeg", "video/mp4"],
        copyToCacheDirectory: true,
      });
      if (picked.canceled) return;
      const asset = picked.assets[0];
      if (!asset) return;
      if ((asset.size ?? 0) > 3 * 1024 * 1024)
        throw new Error("File must be under 3 MiB.");
      const content = await readAsStringAsync(asset.uri, {
        encoding: "base64",
      });
      setDraft((v) => ({
        ...v,
        attachment: {
          mime: asset.mimeType ?? "application/octet-stream",
          content,
        },
      }));
      draftKey.current = null;
      setMessage(asset.name + " ready.");
    });
  }
  async function submit() {
    await run(async () => {
      const key = draftKey.current ?? Crypto.randomUUID();
      draftKey.current = key;
      const body = {
        categoryId: draft.categoryId,
        title: draft.title,
        description: draft.description,
        landmark: draft.location?.landmark ?? draft.landmark,
        ...(draft.location
          ? {
              latitude: draft.location.latitude,
              longitude: draft.location.longitude,
              locationSource: draft.location.source,
              accuracy: draft.location.accuracy,
            }
          : { wardId: draft.wardId }),
        ...(draft.attachment ? { attachment: draft.attachment } : {}),
      };
      const result = await call<{ id: string; ticket: string; state: string }>(
        "grievances",
        token,
        "POST",
        body,
        key,
      );
      setConfirmation(result.ticket);
      setDraft(initial);
      draftKey.current = null;
      setScreen("confirmation");
    });
  }
  async function act(type: "verify" | "reopen") {
    if (!detail) return;
    await run(async () => {
      await call("grievances/" + detail.id + "/actions", token, "POST", {
        type,
        ...(type === "reopen" ? { note: reason } : {}),
      });
      setReason("");
      await openCase(detail.id);
    });
  }
  const setField = (
    name: "title" | "description" | "categoryId" | "wardId" | "landmark",
    value: string,
  ) => {
    setDraft((v) => ({ ...v, [name]: value }));
    draftKey.current = null;
  };
  if (!ready)
    return (
      <View style={styles.container}>
        <ActivityIndicator accessibilityLabel="Loading" />
      </View>
    );
  return (
    <View style={styles.appShell}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={[
          styles.content,
          { width: Math.max(280, Math.min(windowWidth - 40, 720)) },
        ]}
      >
        <StatusBar barStyle="dark-content" />
        <Text style={styles.eyebrow}>
          VIJAYAWADA CIVIC CONNECT · SYNTHETIC PROTOTYPE
        </Text>
        <Text style={styles.title}>Civic Connect</Text>
        <View style={styles.row}>
          {Object.entries(languages).map(([key, label]) => (
            <Button
              key={key}
              title={label}
              active={language === key}
              onPress={() => setLanguage(key as Language)}
            />
          ))}
        </View>
        {error ? (
          <Text accessibilityLiveRegion="polite" style={styles.error}>
            {error}
          </Text>
        ) : null}
        {message ? (
          <Text accessibilityLiveRegion="polite" style={styles.message}>
            {message}
          </Text>
        ) : null}
        {!token || screen === "profile" ? (
          <View style={styles.section}>
            <Text style={styles.heading}>{t.backendTitle}</Text>
            <Text style={styles.note}>{t.backendHelp}</Text>
            <Input
              label={t.backendAddress}
              value={apiAddress}
              onChange={setApiAddress}
            />
            <Button
              title={t.testConnection}
              disabled={busy || !apiAddress}
              onPress={() => void connectBackend()}
            />
          </View>
        ) : null}
        {!token ? (
          <View style={styles.section}>
            <Text style={styles.heading}>{t.signIn}</Text>
            <Text style={styles.note}>
              Use a fictional +990 number with nine digits. The code appears
              here for this local demonstration.
            </Text>
            <Input
              label={t.phone}
              value={phone}
              onChange={setPhone}
              keyboardType="phone-pad"
            />
            {challenge ? (
              <>
                <Text style={styles.note}>Prototype code: {demoCode}</Text>
                <Input
                  label={t.code}
                  value={code}
                  onChange={setCode}
                  keyboardType="number-pad"
                />
                <Button
                  title={t.confirm}
                  disabled={busy}
                  onPress={() => void login()}
                />
              </>
            ) : (
              <Button
                title={t.request}
                disabled={busy}
                onPress={() => void begin()}
              />
            )}
          </View>
        ) : (
          <>
            {screen === "feed" ? (
              <View style={styles.feedSection}>
                <View style={styles.feedHeader}>
                  <Text style={styles.feedEyebrow}>{t.feedEyebrow}</Text>
                  <Text style={styles.feedTitle}>{t.feedTitle}</Text>
                  <Text style={styles.feedNote}>{t.feedHelp}</Text>
                </View>
                <Button
                  title={t.reportProblem}
                  onPress={() => setScreen("report")}
                />
                <Text style={styles.heading}>{t.nearbyUpdates}</Text>
                {nearby.length ? (
                  nearby.map((item) => (
                    <View key={item.id} style={styles.storyCard}>
                      <Text style={styles.storyCategory}>
                        {t.reviewedSynthetic}
                      </Text>
                      <Text style={styles.storyTitle}>{item.title}</Text>
                      <Text style={styles.note}>
                        {item.state.replaceAll("_", " ")} · about{" "}
                        {Math.round(item.distance_m / 100) / 10} km away
                      </Text>
                    </View>
                  ))
                ) : (
                  <View style={styles.emptyCard}>
                    <Text style={styles.storyTitle}>{t.noUpdates}</Text>
                    <Text style={styles.note}>{t.noUpdatesHelp}</Text>
                  </View>
                )}
              </View>
            ) : null}
            {screen === "explore" ? (
              <View style={styles.section}>
                <Text style={styles.feedEyebrow}>{t.exploreEyebrow}</Text>
                <Text style={styles.heading}>{t.exploreTitle}</Text>
                <Text style={styles.note}>{t.exploreHelp}</Text>
                <Button
                  title={t.refreshNearby}
                  onPress={() => void loadNearby(token)}
                />
                {nearby.length ? (
                  nearby.map((item) => (
                    <View key={item.id} style={styles.storyCard}>
                      <Text style={styles.storyTitle}>{item.title}</Text>
                      <Text style={styles.note}>
                        {item.state.replaceAll("_", " ")} · approximately{" "}
                        {Math.round(item.distance_m)} m away
                      </Text>
                    </View>
                  ))
                ) : (
                  <View style={styles.emptyCard}>
                    <Text style={styles.note}>{t.noNearby}</Text>
                  </View>
                )}
              </View>
            ) : null}
            {screen === "picker" ? (
              <LocationPicker
                initial={draft.location ?? undefined}
                apiBase={base}
                token={token}
                onCancel={() => setScreen("report")}
                onConfirm={(location) => {
                  setDraft((v) => ({
                    ...v,
                    location,
                    landmark: location.landmark,
                  }));
                  draftKey.current = null;
                  setScreen("report");
                }}
              />
            ) : null}
            {screen === "report" ? (
              <View style={styles.section}>
                <Text style={styles.heading}>{t.report}</Text>
                <Text style={styles.note}>
                  Your report can be reviewed even when routing is uncertain.
                </Text>
                <Text style={styles.label}>{t.category}</Text>
                {catalog?.categories.length ? (
                  <View style={styles.row}>
                    {catalog.categories.map((cat) => (
                      <Button
                        key={cat.id}
                        title={cat.name}
                        active={draft.categoryId === cat.id}
                        onPress={() => setField("categoryId", cat.id)}
                      />
                    ))}
                  </View>
                ) : (
                  <Button
                    title="Retry categories"
                    onPress={() => void loadCatalog()}
                  />
                )}
                <Input
                  label={t.title}
                  value={draft.title}
                  onChange={(v) => setField("title", v)}
                />
                <Input
                  label={t.details}
                  value={draft.description}
                  onChange={(v) => setField("description", v)}
                  multiline
                />
                <Text style={styles.label}>{t.location}</Text>
                <Button title={t.choose} onPress={() => setScreen("picker")} />
                {draft.location ? (
                  <Text style={styles.note}>
                    {draft.location.landmark} ·{" "}
                    {draft.location.latitude.toFixed(5)},{" "}
                    {draft.location.longitude.toFixed(5)}
                  </Text>
                ) : (
                  <>
                    <Input
                      label="Landmark"
                      value={draft.landmark}
                      onChange={(v) => setField("landmark", v)}
                    />
                    <Text style={styles.note}>
                      If the map is unavailable, select a training ward.
                    </Text>
                    <View style={styles.row}>
                      {catalog?.wards.map((ward) => (
                        <Button
                          key={ward.id}
                          title={ward.name}
                          active={draft.wardId === ward.id}
                          onPress={() => setField("wardId", ward.id)}
                        />
                      ))}
                    </View>
                  </>
                )}
                <Button
                  title={t.photo}
                  disabled={busy}
                  onPress={() => void selectFile()}
                />
                {draft.attachment ? (
                  <Text style={styles.note}>
                    Attachment ready · {draft.attachment.mime}
                  </Text>
                ) : null}
                <Button
                  title={t.review}
                  disabled={
                    !draft.categoryId ||
                    !draft.title ||
                    !draft.description ||
                    !(draft.location || draft.wardId) ||
                    busy
                  }
                  onPress={() => setScreen("review")}
                />
              </View>
            ) : null}
            {screen === "review" ? (
              <View style={styles.section}>
                <Text style={styles.heading}>{t.review}</Text>
                <Text style={styles.body}>{draft.title}</Text>
                <Text>{draft.description}</Text>
                <Text>
                  {
                    catalog?.categories.find((x) => x.id === draft.categoryId)
                      ?.name
                  }
                </Text>
                <Text>{draft.location?.landmark ?? draft.landmark}</Text>
                <Text>
                  {draft.location
                    ? draft.location.latitude.toFixed(5) +
                      ", " +
                      draft.location.longitude.toFixed(5)
                    : catalog?.wards.find((x) => x.id === draft.wardId)?.name}
                </Text>
                <View style={styles.row}>
                  <Button title={t.back} onPress={() => setScreen("report")} />
                  <Button
                    title={t.submit}
                    disabled={busy}
                    onPress={() => void submit()}
                  />
                </View>
              </View>
            ) : null}
            {screen === "confirmation" ? (
              <View style={styles.section}>
                <Text style={styles.heading}>Report received</Text>
                <Text style={styles.body}>{confirmation}</Text>
                <Text style={styles.note}>
                  Keep this reference. You can follow the work and review the
                  result in My issues.
                </Text>
                <Button title={t.issues} onPress={() => void run(loadIssues)} />
              </View>
            ) : null}
            {screen === "issues" ? (
              <View style={styles.section}>
                <Text style={styles.heading}>{t.issues}</Text>
                {issues.length ? (
                  issues.map((item) => (
                    <Pressable
                      accessibilityRole="button"
                      key={item.id}
                      onPress={() => void run(() => openCase(item.id))}
                      style={styles.rowItem}
                    >
                      <Text style={styles.label}>
                        {item.ticket} · {item.title}
                      </Text>
                      <Text>
                        {item.state.replaceAll("_", " ")}
                        {item.overdue ? " · Overdue" : ""}
                      </Text>
                    </Pressable>
                  ))
                ) : (
                  <Text style={styles.note}>
                    No grievances yet. Create a report to begin.
                  </Text>
                )}
              </View>
            ) : null}
            {screen === "detail" && detail ? (
              <View style={styles.section}>
                <Button title={t.back} onPress={() => setScreen("issues")} />
                <Text style={styles.heading}>{detail.ticket}</Text>
                <Text style={styles.body}>{detail.title}</Text>
                <Text>{detail.description}</Text>
                <Text style={styles.note}>
                  {detail.state.replaceAll("_", " ")} ·{" "}
                  {detail.location?.landmark}
                </Text>
                <Text style={styles.heading}>Timeline</Text>
                {detail.timeline.map((event) => (
                  <View key={event.id} style={styles.rowItem}>
                    <Text style={styles.label}>
                      {event.kind.replaceAll("_", " ")}
                    </Text>
                    <Text>{event.note}</Text>
                    <Text style={styles.note}>
                      {new Date(event.created_at).toLocaleString()}
                    </Text>
                  </View>
                ))}
                <Text>Evidence: {detail.media.length} item(s)</Text>
                {detail.state === "awaiting_verification" ? (
                  <Button
                    title={t.verify}
                    disabled={busy}
                    onPress={() => void act("verify")}
                  />
                ) : null}
                {["closed", "awaiting_verification"].includes(detail.state) ? (
                  <>
                    <Input
                      label={t.reason}
                      value={reason}
                      onChange={setReason}
                      multiline
                    />
                    <Button
                      title={t.reopen}
                      disabled={!reason.trim() || busy}
                      onPress={() => void act("reopen")}
                    />
                  </>
                ) : null}
              </View>
            ) : null}
            {screen === "notices" ? (
              <View style={styles.section}>
                <Text style={styles.heading}>{t.notices}</Text>
                {notices.length ? (
                  notices.map((n) => (
                    <Pressable
                      accessibilityRole="button"
                      key={n.id}
                      style={styles.rowItem}
                      onPress={() =>
                        void run(async () => {
                          await call(
                            "notifications/" + n.id + "/read",
                            token,
                            "POST",
                          );
                          await openCase(n.case_id);
                        })
                      }
                    >
                      <Text>{n.kind.replaceAll("_", " ")}</Text>
                      <Text style={styles.note}>
                        {new Date(n.created_at).toLocaleString()}
                      </Text>
                    </Pressable>
                  ))
                ) : (
                  <Text style={styles.note}>No notifications yet.</Text>
                )}
              </View>
            ) : null}
            {screen === "profile" ? (
              <View style={styles.section}>
                <Text style={styles.feedEyebrow}>{t.profileEyebrow}</Text>
                <Text style={styles.heading}>{t.profileTitle}</Text>
                <Text style={styles.note}>{t.profileHelp}</Text>
                <View style={styles.profileActions}>
                  <Button
                    title={t.notices}
                    onPress={() => void run(loadNotices)}
                  />
                  <Button
                    title={t.logout}
                    disabled={busy}
                    onPress={() => void logout()}
                  />
                </View>
                <Text style={styles.note}>{t.profileCaveat}</Text>
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
      {token ? (
        <View style={styles.bottomNav} accessibilityRole="tablist">
          {(
            [
              ["feed", t.feed, "⌂"],
              ["explore", t.explore, "⌕"],
              ["report", t.report, "+"],
              ["issues", t.issues, "≡"],
              ["profile", t.profile, "○"],
            ] as const
          ).map(([target, title, icon]) => {
            const selected =
              screen === target ||
              (target === "report" &&
                ["picker", "review", "confirmation"].includes(screen)) ||
              (target === "issues" && screen === "detail");
            return (
              <Pressable
                key={target}
                accessibilityRole="tab"
                accessibilityLabel={title}
                accessibilityState={{ selected }}
                onPress={() => {
                  if (target === "issues") void run(loadIssues);
                  else setScreen(target);
                }}
                style={[styles.navItem, selected && styles.navItemActive]}
              >
                <Text
                  style={[styles.navIcon, selected && styles.navTextActive]}
                >
                  {icon}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[styles.navLabel, selected && styles.navTextActive]}
                >
                  {title}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}
const styles = StyleSheet.create({
  appShell: { flex: 1, backgroundColor: c.paper },
  container: { flex: 1, backgroundColor: c.paper },
  content: {
    alignSelf: "center",
    padding: 20,
    paddingTop: 34,
    paddingBottom: 32,
    gap: 16,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: "700",
    color: c.accent,
    letterSpacing: 1,
  },
  title: { fontSize: 38, fontWeight: "700", color: c.ink, letterSpacing: -1.5 },
  heading: {
    fontSize: 25,
    fontWeight: "700",
    color: c.ink,
    letterSpacing: -0.5,
  },
  body: { fontSize: 19, lineHeight: 27, color: c.ink },
  note: { color: c.muted, lineHeight: 22, flexShrink: 1 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  section: {
    gap: 14,
    padding: 20,
    borderWidth: 1,
    borderColor: "#dce4d9",
    borderRadius: 16,
    backgroundColor: "#fffef9",
  },
  field: { gap: 5 },
  label: { fontWeight: "600", color: c.ink },
  input: {
    borderWidth: 1,
    borderColor: c.rule,
    backgroundColor: c.white,
    minHeight: 48,
    padding: 10,
    borderRadius: 10,
    fontSize: 16,
    color: c.ink,
  },
  multiline: { minHeight: 110, textAlignVertical: "top" },
  button: {
    minHeight: 46,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: c.accent,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 9,
    alignSelf: "flex-start",
  },
  buttonText: { color: c.accent, fontSize: 15, fontWeight: "600" },
  active: { backgroundColor: c.accent },
  activeText: { color: c.white },
  disabled: { opacity: 0.45 },
  rowItem: {
    borderBottomWidth: 1,
    borderColor: c.rule,
    paddingVertical: 12,
    gap: 5,
  },
  error: { color: "#a93226", fontWeight: "600" },
  message: { color: c.accent },
  footer: { marginTop: 20 },
  feedSection: { gap: 18 },
  feedHeader: {
    gap: 10,
    padding: 24,
    borderRadius: 17,
    backgroundColor: "#123d38",
  },
  feedEyebrow: {
    color: "#b5843f",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.1,
  },
  feedTitle: {
    color: "#fffef8",
    fontSize: 32,
    fontWeight: "700",
    lineHeight: 38,
    letterSpacing: -1,
  },
  feedNote: { color: "#dcebe1", lineHeight: 22, fontSize: 14 },
  storyCard: {
    gap: 11,
    padding: 22,
    borderWidth: 1,
    borderColor: "#dce4d9",
    borderRadius: 15,
    backgroundColor: "#fffef9",
  },
  storyCategory: {
    color: c.accent,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.7,
  },
  storyTitle: { color: c.ink, fontSize: 21, fontWeight: "700", lineHeight: 27 },
  emptyCard: {
    gap: 8,
    padding: 22,
    borderRadius: 15,
    backgroundColor: "#e9f1e8",
  },
  profileActions: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  bottomNav: {
    flexDirection: "row",
    justifyContent: "space-around",
    paddingHorizontal: 6,
    paddingTop: 8,
    paddingBottom: 12,
    borderTopWidth: 1,
    borderColor: "#d5e0d5",
    backgroundColor: "#fffef9",
  },
  navItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    minHeight: 53,
    borderRadius: 9,
  },
  navItemActive: { backgroundColor: "#e7f1e9" },
  navIcon: { color: "#60746a", fontSize: 21, fontWeight: "700" },
  navLabel: { color: "#60746a", fontSize: 11, fontWeight: "600" },
  navTextActive: { color: c.accent },
});
