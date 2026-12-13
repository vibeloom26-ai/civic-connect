import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import { settings } from "@vcc/config";
import { database, transaction } from "./index";
async function main() {
  const cfg = settings(),
    cmd = process.argv[2];
  if (!["migrate", "seed"].includes(cmd ?? ""))
    throw new Error("Expected migrate or seed");
  if (cmd === "seed" && (!cfg.devAuth || cfg.mode === "production"))
    throw new Error("Synthetic seed requires development mode");
  if (!process.env.MIGRATION_PASSWORD)
    throw new Error("Missing migration credentials");
  const pool = database({
    ...cfg.db,
    user: "civic_owner",
    password: process.env.MIGRATION_PASSWORD,
  });
  try {
    await transaction(pool, async (db) => {
      await db.query("SELECT pg_advisory_xact_lock(62380416)");
      if (cmd === "seed") {
        await db.query(
          await readFile(
            resolve(
              __dirname,
              "../../../datasets/synthetic-demo/foundation.sql",
            ),
            "utf8",
          ),
        );
        await db.query(
          await readFile(
            resolve(
              __dirname,
              "../../../datasets/synthetic-demo/grievances.sql",
            ),
            "utf8",
          ),
        );
        await db.query(
          await readFile(
            resolve(
              __dirname,
              "../../../datasets/synthetic-demo/geography.sql",
            ),
            "utf8",
          ),
        );
        return;
      }
      await db.query(
        "CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz DEFAULT now())",
      );
      const dir = resolve(__dirname, "../migrations");
      for (const name of (await readdir(dir))
        .filter((n) => /^\d+_.*\.sql$/.test(n))
        .sort()) {
        const sql = await readFile(resolve(dir, name), "utf8"),
          checksum = createHash("sha256")
            .update(sql.replace(/\r\n/g, "\n"))
            .digest("hex");
        const existing = await db.query(
          "SELECT checksum FROM schema_migrations WHERE name=$1",
          [name],
        );
        if (existing.rowCount) {
          if (existing.rows[0].checksum !== checksum)
            throw new Error("Applied migration changed: " + name);
          continue;
        }
        await db.query(sql);
        await db.query(
          "INSERT INTO schema_migrations(name,checksum) VALUES ($1,$2)",
          [name, checksum],
        );
      }
    });
    console.log(cmd + " completed");
  } finally {
    await pool.end();
  }
}
void main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
