import { Pool, type PoolClient } from "pg";
import type { Settings } from "@vcc/config";
export function database(config: Settings["db"]) {
  return new Pool({ ...config, max: 8 });
}
export type Database = Pool;
export async function transaction<T>(
  pool: Pool,
  action: (client: PoolClient) => Promise<T>,
) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await action(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export type { PoolClient } from "pg";
