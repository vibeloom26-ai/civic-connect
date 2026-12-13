import type { ApiResult, Health, Session } from "@vcc/shared-types";
export function civicClient(
  base: string,
  getToken: () => string | undefined = () => undefined,
) {
  async function read<T>(path: string): Promise<T> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const token = getToken();
      const response = await fetch(base.replace(/\/$/, "") + "/v1/" + path, {
        signal: controller.signal,
        headers: token ? { Authorization: "Bearer " + token } : {},
        cache: "no-store",
      });
      if (!response.ok) throw new Error("API returned " + response.status);
      return ((await response.json()) as ApiResult<T>).data;
    } finally {
      clearTimeout(timeout);
    }
  }
  return {
    health: () => read<Health>("health"),
    session: () => read<Session>("session"),
  };
}
