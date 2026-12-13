import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  ForbiddenException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";
import { createHash } from "node:crypto";
import { Runtime } from "../runtime";
import type { CivicRequest } from "../access";
import { audit, command, date, fields, id, one, str, invalid } from "./input";
const kind = [
  "municipality",
  "zone",
  "ward",
  "locality",
  "service_area",
] as const;
@Controller("geo/datasets")
export class DatasetController {
  constructor(private readonly runtime: Runtime) {}
  private allow(req: CivicRequest) {
    if (!req.session.roles.includes("technical_admin"))
      throw new ForbiddenException();
  }
  @Get() async list(@Req() req: CivicRequest) {
    this.allow(req);
    const r = await this.runtime.db.query(
      "SELECT id,version,source,source_kind,format,effective_from,status,imported_at,activated_at,approval_reference FROM geo_releases ORDER BY imported_at DESC LIMIT 100",
    );
    return r.rows;
  }
  @Get(":releaseId/features") async features(
    @Req() req: CivicRequest,
    @Param("releaseId") rawId: string,
  ) {
    this.allow(req);
    const releaseId = id(rawId);
    const release = await this.runtime.db.query(
      "SELECT id FROM geo_releases WHERE id=$1",
      [releaseId],
    );
    if (!release.rows[0]) throw new NotFoundException();
    const result = await this.runtime.db.query(
      "SELECT id,kind,external_id,label,ward_id,department_id,category_id,priority FROM geo_features WHERE release_id=$1 ORDER BY kind,external_id LIMIT 200",
      [releaseId],
    );
    return result.rows;
  }
  @Post("preview") async preview(
    @Req() req: CivicRequest,
    @Body() raw: unknown,
  ) {
    this.allow(req);
    const b = fields(raw, [
      "version",
      "source",
      "sourceKind",
      "effectiveFrom",
      "approvalReference",
      "expectedWardCount",
      "features",
    ]);
    const version = str(b.version, 3, 80, "version"),
      source = str(b.source, 3, 200, "source"),
      sourceKind = one(b.sourceKind, ["synthetic", "official"] as const),
      effective = date(b.effectiveFrom),
      reference = b.approvalReference
        ? str(b.approvalReference, 5, 200, "approval reference")
        : null;
    if (sourceKind === "official" && !reference)
      invalid("Document the source authorization.");
    const expectedWardCount =
      sourceKind === "official" ? Number(b.expectedWardCount) : null;
    if (
      sourceKind === "official" &&
      (!Number.isInteger(expectedWardCount) ||
        expectedWardCount! < 1 ||
        expectedWardCount! > 200)
    )
      invalid("Provide the approved ward count for this release.");
    if (this.runtime.config.mode === "production" && sourceKind === "synthetic")
      throw new ForbiddenException();
    if (
      !Array.isArray(b.features) ||
      b.features.length < 3 ||
      b.features.length > 200 ||
      JSON.stringify(b.features).length > 2000000
    )
      invalid("Dataset must contain 3–200 bounded features.");
    const parsed = b.features.map((rawFeature: unknown) => {
      const f = fields(rawFeature, [
        "kind",
        "externalId",
        "label",
        "geometry",
        "wardId",
        "departmentId",
        "departmentName",
        "categoryId",
        "priority",
      ]);
      const featureKind = one(f.kind, kind),
        externalId = str(f.externalId, 1, 80, "feature ID"),
        label = str(f.label, 2, 120, "feature name");
      const geometry = f.geometry;
      if (
        !geometry ||
        typeof geometry !== "object" ||
        !["Polygon", "MultiPolygon"].includes(
          (geometry as { type?: string }).type ?? "",
        ) ||
        JSON.stringify(geometry).length > 50000
      )
        invalid("Use a bounded Polygon or MultiPolygon.");
      const priority = f.priority === undefined ? 0 : Number(f.priority);
      if (!Number.isInteger(priority) || priority < 0 || priority > 100)
        invalid("Invalid feature priority.");
      return {
        kind: featureKind,
        externalId,
        label,
        geometry: JSON.stringify(geometry),
        wardId: f.wardId ? id(f.wardId) : null,
        departmentId: f.departmentId ? id(f.departmentId) : null,
        departmentName: f.departmentName
          ? str(f.departmentName, 3, 120, "department name")
          : null,
        categoryId: f.categoryId ? id(f.categoryId) : null,
        priority,
      };
    });
    const names = new Set(parsed.map((f) => f.kind + ":" + f.externalId));
    if (names.size !== parsed.length)
      invalid("Feature IDs must be unique by type.");
    if (
      expectedWardCount !== null &&
      parsed.filter((f) => f.kind === "ward").length !== expectedWardCount
    )
      invalid("Ward feature count differs from the approved release count.");
    if (
      parsed.some(
        (f) =>
          f.kind === "service_area" && !f.departmentId && !f.departmentName,
      )
    )
      invalid("Each service area needs a department ID or department name.");
    if (
      parsed.filter((f) => f.kind === "municipality").length !== 1 ||
      !parsed.some((f) => f.kind === "ward") ||
      !parsed.some((f) => f.kind === "zone")
    )
      invalid("Include one municipality, a zone and wards.");
    return command(
      this.runtime.db,
      req,
      "geo/datasets/preview",
      raw,
      async (db) => {
        const hash = createHash("sha256")
          .update(JSON.stringify(b.features))
          .digest("hex");
        const release = await db.query(
          "INSERT INTO geo_releases(version,source,source_kind,format,checksum,effective_from,imported_by,approval_reference) VALUES($1,$2,$3,'geojson',$4,$5,$6,$7) RETURNING id",
          [
            version,
            source,
            sourceKind,
            hash,
            effective,
            req.session.userId,
            reference,
          ],
        );
        const releaseId = release.rows[0].id as string;
        const departments = new Map<string, string>();
        for (const f of parsed) {
          let check;
          try {
            check = await db.query(
              "SELECT ST_IsValid(ST_GeomFromGeoJSON($1)) valid,ST_NPoints(ST_GeomFromGeoJSON($1)) points,ST_SRID(ST_GeomFromGeoJSON($1)) srid",
              [f.geometry],
            );
          } catch {
            invalid("Invalid GeoJSON geometry.");
          }
          if (
            !check.rows[0].valid ||
            check.rows[0].points > 5000 ||
            check.rows[0].points < 4 ||
            check.rows[0].srid !== 4326
          )
            invalid("Geometry is invalid or too complex.");
          let wardId = f.wardId;
          if (f.kind === "ward" && !wardId) {
            const ward = await db.query(
              `INSERT INTO wards(id,name,source,version,synthetic,boundary)
               VALUES(gen_random_uuid(),$1,$2,$3,$4,ST_Multi(ST_GeomFromGeoJSON($5))) RETURNING id`,
              [
                f.label,
                source,
                version,
                sourceKind === "synthetic",
                f.geometry,
              ],
            );
            wardId = ward.rows[0].id;
          }
          if (f.kind === "ward" && f.wardId && sourceKind === "official") {
            const ward = await db.query(
              "SELECT synthetic FROM wards WHERE id=$1",
              [f.wardId],
            );
            if (!ward.rows[0] || ward.rows[0].synthetic)
              invalid("Official releases require official ward records.");
          }
          let departmentId = f.departmentId;
          if (f.kind === "service_area" && !departmentId && f.departmentName) {
            departmentId = departments.get(f.departmentName) ?? null;
            if (!departmentId) {
              const department = await db.query(
                `INSERT INTO departments(id,name,source,synthetic,active)
                 VALUES(gen_random_uuid(),$1,$2,$3,true) RETURNING id`,
                [f.departmentName, source, sourceKind === "synthetic"],
              );
              departmentId = department.rows[0].id;
              departments.set(
                f.departmentName,
                department.rows[0].id as string,
              );
            }
          }
          if (
            f.kind === "service_area" &&
            f.departmentId &&
            sourceKind === "official"
          ) {
            const department = await db.query(
              "SELECT synthetic FROM departments WHERE id=$1",
              [f.departmentId],
            );
            if (!department.rows[0] || department.rows[0].synthetic)
              invalid("Official releases require official department records.");
          }
          await db.query(
            `INSERT INTO geo_features(release_id,kind,external_id,label,geometry,ward_id,department_id,category_id,priority,effective_from)
 VALUES($1,$2,$3,$4,ST_Multi(ST_GeomFromGeoJSON($5)),$6,$7,$8,$9,$10)`,
            [
              releaseId,
              f.kind,
              f.externalId,
              f.label,
              f.geometry,
              wardId,
              departmentId,
              f.categoryId,
              f.priority,
              effective,
            ],
          );
        }
        const conflicts = await db.query(
          `SELECT a.external_id left_id,b.external_id right_id,a.kind FROM geo_features a JOIN geo_features b ON a.release_id=b.release_id AND a.kind=b.kind AND a.id<b.id
 WHERE a.release_id=$1 AND a.kind IN ('municipality','zone','ward','service_area') AND ST_Overlaps(a.geometry,b.geometry)
 AND (a.kind<>'service_area' OR a.category_id IS NOT DISTINCT FROM b.category_id)`,
          [releaseId],
        );
        await db.query(
          "INSERT INTO geo_import_reviews(release_id,decision,actor_id,details) VALUES($1,'preview',$2,$3::jsonb)",
          [
            releaseId,
            req.session.userId,
            JSON.stringify({ conflicts: conflicts.rows }),
          ],
        );
        await audit(db, req, "geo.dataset_preview");
        return {
          releaseId,
          features: parsed.length,
          conflicts: conflicts.rows,
          status: "draft",
        };
      },
    );
  }
  @Post(":releaseId/approve") async approve(
    @Req() req: CivicRequest,
    @Param("releaseId") rid: string,
    @Body() raw: unknown,
  ) {
    this.allow(req);
    const release = id(rid),
      b = fields(raw, ["reason"]),
      reason = str(b.reason, 5, 400, "approval reason");
    return command(
      this.runtime.db,
      req,
      "geo/datasets/" + release + "/approve",
      raw,
      async (db) => {
        const r = await db.query(
          "SELECT source_kind,status,approval_reference FROM geo_releases WHERE id=$1 FOR UPDATE",
          [release],
        );
        if (!r.rows[0]) throw new NotFoundException();
        if (r.rows[0].status !== "draft") throw new ConflictException();
        if (
          r.rows[0].source_kind === "official" &&
          !r.rows[0].approval_reference
        )
          throw new ConflictException();
        const overlaps = await db.query(
          `SELECT 1 FROM geo_features a JOIN geo_features b ON a.release_id=b.release_id AND a.kind=b.kind AND a.id<b.id WHERE a.release_id=$1 AND a.kind='ward' AND ST_Overlaps(a.geometry,b.geometry) LIMIT 1`,
          [release],
        );
        if (overlaps.rowCount)
          throw new ConflictException("Ward polygons overlap.");
        await db.query(
          "UPDATE geo_releases SET status='approved',approved_by=$1 WHERE id=$2",
          [req.session.userId, release],
        );
        await db.query(
          "INSERT INTO geo_import_reviews(release_id,decision,actor_id,details) VALUES($1,'approve',$2,$3::jsonb)",
          [release, req.session.userId, JSON.stringify({ reason })],
        );
        await audit(db, req, "geo.dataset_approved");
        return { releaseId: release, status: "approved" };
      },
    );
  }
  @Post(":releaseId/activate") async activate(
    @Req() req: CivicRequest,
    @Param("releaseId") rid: string,
    @Body() raw: unknown,
  ) {
    this.allow(req);
    const release = id(rid),
      b = fields(raw, ["reason"]),
      reason = str(b.reason, 5, 400, "activation reason");
    return command(
      this.runtime.db,
      req,
      "geo/datasets/" + release + "/activate",
      raw,
      async (db) => {
        await db.query("SELECT pg_advisory_xact_lock(8491042)");
        const r = await db.query(
          "SELECT status,source_kind FROM geo_releases WHERE id=$1 FOR UPDATE",
          [release],
        );
        if (!r.rows[0]) throw new NotFoundException();
        if (!["approved", "retired"].includes(r.rows[0].status))
          throw new ConflictException();
        if (
          this.runtime.config.mode === "production" &&
          r.rows[0].source_kind !== "official"
        )
          throw new ForbiddenException();
        await db.query(
          "UPDATE geo_releases SET status='retired' WHERE status='active'",
        );
        await db.query(
          "UPDATE geo_releases SET status='active',activated_at=now() WHERE id=$1",
          [release],
        );
        await db.query(
          "INSERT INTO geo_import_reviews(release_id,decision,actor_id,details) VALUES($1,'activate',$2,$3::jsonb)",
          [release, req.session.userId, JSON.stringify({ reason })],
        );
        await audit(db, req, "geo.dataset_activated");
        return { releaseId: release, status: "active" };
      },
    );
  }
}
