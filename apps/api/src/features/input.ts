import { BadRequestException, ConflictException } from "@nestjs/common";
import { createHash } from "node:crypto";
import { uuid } from "@vcc/validation";
import { transaction, type Database, type PoolClient } from "@vcc/database";
import type { CivicRequest } from "../access";
export type Input = Record<string, unknown>;
export function invalid(message: string): never {
  throw new BadRequestException(message);
}
export function fields(value: unknown, allowed: string[]): Input {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.keys(value).some((k) => !allowed.includes(k))
  )
    invalid("Unexpected input fields.");
  return value as Input;
}
export function str(v: unknown, min: number, max: number, label: string) {
  if (typeof v !== "string") invalid("Enter " + label + ".");
  const s = v.trim();
  if (
    s.length < min ||
    s.length > max ||
    Array.from(s).some((ch) => {
      const code = ch.charCodeAt(0);
      return code < 32 && code !== 9 && code !== 10 && code !== 13;
    })
  )
    invalid("Invalid " + label + ".");
  return s;
}
export function id(v: unknown) {
  if (typeof v !== "string" || !uuid.test(v))
    invalid("A valid record ID is required.");
  return v;
}
export function bool(v: unknown) {
  if (typeof v !== "boolean") invalid("Expected true or false.");
  return v;
}
export function num(v: unknown, min: number, max: number) {
  if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max)
    invalid("Number outside its allowed range.");
  return v;
}
export function integer(v: unknown, min: number, max: number) {
  const n = num(v, min, max);
  if (!Number.isInteger(n)) invalid("Expected a whole number.");
  return n;
}
export function one<T extends string>(v: unknown, values: readonly T[]): T {
  if (!values.includes(v as T)) invalid("Unsupported option.");
  return v as T;
}
export function date(v: unknown) {
  const s = str(v, 10, 10, "date");
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(s) ||
    !Number.isFinite(Date.parse(s)) ||
    new Date(s).toISOString().slice(0, 10) !== s
  )
    invalid("Invalid calendar date.");
  return s;
}
export function page(v: string | undefined, fallback: number, max: number) {
  return v === undefined
    ? fallback
    : integer(/^\d+$/.test(v) ? Number(v) : NaN, 0, max);
}
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => [k, canonical(v)]),
    );
  return value;
}
export async function command<T>(
  pool: Database,
  req: CivicRequest,
  path: string,
  body: unknown,
  work: (db: PoolClient) => Promise<T>,
) {
  const key = id(req.header("Idempotency-Key")),
    uid = req.session.userId;
  const hash = createHash("sha256")
    .update(JSON.stringify([path, canonical(body)]))
    .digest("hex");
  return transaction(pool, async (db) => {
    await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
      uid + key,
    ]);
    const cached = await db.query(
      "SELECT fingerprint,result FROM command_receipts WHERE actor_id=$1 AND key=$2",
      [uid, key],
    );
    if (cached.rows[0]) {
      if (cached.rows[0].fingerprint !== hash)
        throw new ConflictException(
          "This request key was already used for different input.",
        );
      return cached.rows[0].result as T;
    }
    const result = await work(db);
    await db.query("INSERT INTO command_receipts VALUES($1,$2,$3,$4::jsonb)", [
      uid,
      key,
      hash,
      JSON.stringify(result),
    ]);
    return result;
  });
}
export async function audit(
  db: PoolClient,
  req: CivicRequest,
  action: string,
  caseId: string | null = null,
) {
  await db.query(
    "INSERT INTO audit_events(actor_id,request_id,action,case_id) VALUES($1,$2,$3,$4)",
    [req.session.userId, req.requestId, action, caseId],
  );
}
