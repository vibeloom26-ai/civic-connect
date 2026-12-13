import { Injectable, OnApplicationShutdown } from "@nestjs/common";
import { HeadBucketCommand, S3Client } from "@aws-sdk/client-s3";
import { Redis } from "ioredis";
import { settings, log } from "@vcc/config";
import { database } from "@vcc/database";
@Injectable()
export class Runtime implements OnApplicationShutdown {
  readonly config = settings();
  readonly db = database(this.config.db);
  private readonly redis = new Redis({
    ...this.config.redis,
    lazyConnect: true,
    maxRetriesPerRequest: 0,
    connectTimeout: 2000,
    commandTimeout: 2500,
  });
  private readonly storage = new S3Client({
    ...this.config.storage,
    forcePathStyle: true,
    maxAttempts: 1,
  });
  constructor() {
    this.redis.on("error", () => log("redis_unavailable"));
    this.db.on("error", () => log("database_unavailable"));
  }
  async readiness() {
    const probes = await Promise.allSettled([
      this.db.query(
        "SELECT postgis_version(), '[1]'::vector, id FROM (SELECT count(*) AS id FROM wards) schema_probe",
      ),
      this.redis.ping(),
      this.storage.send(
        new HeadBucketCommand({ Bucket: this.config.storage.bucket }),
        { abortSignal: AbortSignal.timeout(3000) },
      ),
    ]);
    return {
      database: probes[0].status === "fulfilled",
      redis: probes[1].status === "fulfilled",
      storage: probes[2].status === "fulfilled",
    };
  }
  async onApplicationShutdown() {
    this.redis.disconnect();
    this.storage.destroy();
    await this.db.end();
  }
}
