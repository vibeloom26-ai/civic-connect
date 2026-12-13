import { Worker } from "bullmq";
import { settings, log } from "@vcc/config";
import { database, transaction, type Database } from "@vcc/database";
export async function scanOverdue(pool: Database) {
  return transaction(pool, async (db) => {
    const due =
      await db.query(`SELECT d.id,d.case_id,d.milestone,d.due_at,d.reminder_minutes,d.escalation_role,d.second_role,d.second_after_hours,
    g.citizen_id,g.officer_id,g.department_id,g.ward_id
    FROM case_deadlines d JOIN grievances g ON g.id=d.case_id
    WHERE d.completed_at IS NULL AND d.paused_at IS NULL AND g.state NOT IN ('closed','outside_jurisdiction')
    AND d.due_at - (d.reminder_minutes||' minutes')::interval <= now() FOR UPDATE OF d SKIP LOCKED`);
    let created = 0;
    for (const row of due.rows) {
      const stages: [string, string | null][] = [
        ["reminder", row.officer_id],
        ["escalation", null],
        ["second_escalation", null],
      ];
      for (const [stage, direct] of stages) {
        const threshold =
          stage === "reminder"
            ? new Date(
                new Date(row.due_at).getTime() - row.reminder_minutes * 60000,
              )
            : stage === "escalation"
              ? new Date(row.due_at)
              : new Date(
                  new Date(row.due_at).getTime() +
                    row.second_after_hours * 3600000,
                );
        if (threshold > new Date()) continue;
        const event = await db.query(
          "INSERT INTO deadline_events(deadline_id,stage) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING id",
          [row.id, stage],
        );
        if (!event.rowCount) continue;
        created++;
        const recipients = direct
          ? [direct]
          : (
              await db.query(
                `SELECT DISTINCT r.user_id FROM user_roles r JOIN users u ON u.id=r.user_id AND u.active WHERE r.role=$1
      AND (r.department_id IS NULL OR r.department_id=$2) AND (r.ward_id IS NULL OR r.ward_id=$3)`,
                [
                  stage === "escalation"
                    ? row.escalation_role
                    : row.second_role,
                  row.department_id,
                  row.ward_id,
                ],
              )
            ).rows.map((r) => r.user_id as string);
        for (const recipient of recipients) {
          const n = await db.query(
            "INSERT INTO notifications(user_id,case_id,kind,delivered_at) VALUES($1,$2,$3,now()) RETURNING id",
            [recipient, row.case_id, stage + ":" + row.milestone],
          );
          await db.query(
            "INSERT INTO delivery_history(notification_id,outcome) VALUES($1,'delivered')",
            [n.rows[0].id],
          );
        }
      }
    }
    return created;
  });
}
async function main() {
  const cfg = settings(),
    pool = database(cfg.db);
  const worker = new Worker(
    "foundation",
    async (job) => {
      if (job.name !== "connectivity")
        throw new Error("Unsupported foundation job");
      return { status: "up" };
    },
    {
      connection: { ...cfg.redis, maxRetriesPerRequest: null },
      concurrency: 1,
    },
  );
  worker.on("error", () => log("worker_connection_error"));
  worker.on("failed", () => log("worker_job_failed"));
  let closing = false,
    polling = false;
  const poll = async () => {
    if (polling) return;
    polling = true;
    try {
      const count = await scanOverdue(pool);
      if (count) log("deadline_events_created", { count });
    } catch {
      log("deadline_scan_failed");
    } finally {
      polling = false;
    }
  };
  const timer = setInterval(() => void poll(), 60000);
  timer.unref();
  await poll();
  const close = async () => {
    if (closing) return;
    closing = true;
    clearInterval(timer);
    await worker.close();
    await pool.end();
    log("worker_stopped");
  };
  process.once("SIGINT", () => void close());
  process.once("SIGTERM", () => void close());
  await worker.waitUntilReady();
  log("worker_ready");
}
if (require.main === module)
  void main().catch(() => {
    log("worker_start_failed");
    process.exitCode = 1;
  });
