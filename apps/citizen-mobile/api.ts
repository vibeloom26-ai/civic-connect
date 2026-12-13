import * as Crypto from "expo-crypto";
export let base = process.env.EXPO_PUBLIC_API_URL ?? "";
export function setBase(value: string) {
  const url = new URL(value.trim());
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw new Error(
      "Enter an HTTP or HTTPS backend address without credentials.",
    );
  if (
    url.protocol === "http:" &&
    !["localhost", "127.0.0.1"].includes(url.hostname) &&
    !/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(url.hostname)
  )
    throw new Error("Use HTTPS for a public backend address.");
  base =
    url.origin + (url.pathname === "/" ? "" : url.pathname.replace(/\/$/, ""));
  return base;
}
export async function call<T>(
  path: string,
  token: string | null,
  method = "GET",
  body?: unknown,
  key?: string,
): Promise<T> {
  const controller = new AbortController(),
    timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const r = await fetch(base + "/v1/" + path, {
      method,
      signal: controller.signal,
      headers: {
        ...(token ? { Authorization: "Bearer " + token } : {}),
        ...(body !== undefined
          ? {
              "Content-Type": "application/json",
              "Idempotency-Key": key ?? Crypto.randomUUID(),
            }
          : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const payload = await r.json();
    if (!r.ok)
      throw new Error(
        r.status === 403
          ? "You do not have access to this record."
          : r.status === 404
            ? "This record is unavailable."
            : r.status === 409
              ? "The case changed. Refresh and try again."
              : r.status === 401
                ? "Session expired. Sign in again."
                : "Request failed. Please review your entries and retry.",
      );
    return payload.data as T;
  } finally {
    clearTimeout(timeout);
  }
}
