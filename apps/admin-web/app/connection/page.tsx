"use client";
import { useState } from "react";
import { civicClient } from "@vcc/api-client";
import { useCopy } from "../shell";
const api = civicClient(
  process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:4100",
);
export default function Connection() {
  const t = useCopy(),
    [state, setState] = useState<"idle" | "loading" | "online" | "offline">(
      "idle",
    );
  async function check() {
    setState("loading");
    try {
      const result = await api.health();
      setState(result.status === "up" ? "online" : "offline");
    } catch {
      setState("offline");
    }
  }
  return (
    <section className="intro">
      <p className="kicker">{t.demo}</p>
      <h1>{t.system}</h1>
      <p className="lead" role="status">
        {t[state]}
      </p>
      <button disabled={state === "loading"} onClick={check}>
        {t.check}
      </button>
    </section>
  );
}
