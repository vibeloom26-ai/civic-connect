import { Injectable } from "@nestjs/common";
import type { PoolClient } from "@vcc/database";
import { Runtime } from "../runtime";
import { num, one } from "./input";
export type Position = {
  latitude: number;
  longitude: number;
  source: "pin" | "gps" | "search" | "manual" | "phone";
  accuracy?: number;
};
export type GeoMatch = {
  releaseId: string | null;
  wardId: string | null;
  wardFeatureId: string | null;
  zoneFeatureId: string | null;
  serviceFeatureId: string | null;
  departmentId: string | null;
  officerId: string | null;
  ruleId: string | null;
  outcome: "assigned" | "review";
  reason: string;
};
@Injectable()
export class Geography {
  constructor(private readonly runtime: Runtime) {}
  position(raw: {
    latitude: unknown;
    longitude: unknown;
    source?: unknown;
    accuracy?: unknown;
  }): Position {
    const latitude = num(raw.latitude, -90, 90),
      longitude = num(raw.longitude, -180, 180),
      source = one(raw.source ?? "pin", [
        "pin",
        "gps",
        "search",
        "manual",
        "phone",
      ] as const),
      accuracy =
        raw.accuracy === undefined ? undefined : num(raw.accuracy, 0, 100000);
    return { latitude, longitude, source, accuracy };
  }
  async resolve(
    db: PoolClient,
    point: Position,
    categoryId: string,
  ): Promise<GeoMatch> {
    const release = (
      await db.query(
        "SELECT id,source_kind FROM geo_releases WHERE status='active' AND effective_from<=current_date",
      )
    ).rows[0];
    const empty = (reason: string): GeoMatch => ({
      releaseId: release?.id ?? null,
      wardId: null,
      wardFeatureId: null,
      zoneFeatureId: null,
      serviceFeatureId: null,
      departmentId: null,
      officerId: null,
      ruleId: null,
      outcome: "review",
      reason,
    });
    if (!release) return empty("no_active_dataset");
    if (
      this.runtime.config.mode === "production" &&
      release.source_kind !== "official"
    )
      return empty("synthetic_release_blocked");
    const features = await db.query(
      `SELECT id,kind,ward_id,department_id,category_id,priority FROM geo_features
 WHERE release_id=$1 AND effective_from<=current_date AND (effective_until IS NULL OR effective_until>=current_date)
 AND ST_Covers(geometry,ST_SetSRID(ST_MakePoint($2,$3),4326))
 AND (kind<>'service_area' OR category_id IS NULL OR category_id=$4)`,
      [release.id, point.longitude, point.latitude, categoryId],
    );
    const group = (name: string) =>
      features.rows.filter((f) => f.kind === name);
    const city = group("municipality");
    if (city.length !== 1)
      return empty(
        city.length ? "ambiguous_municipality" : "outside_municipality",
      );
    const wards = group("ward");
    if (wards.length !== 1)
      return empty(wards.length ? "ambiguous_ward" : "missing_ward");
    const zones = group("zone");
    if (zones.length !== 1)
      return empty(zones.length ? "ambiguous_zone" : "missing_zone");
    const services = group("service_area").sort(
      (a, b) => b.priority - a.priority,
    );
    if (!services.length)
      return {
        ...empty("missing_service_area"),
        wardId: wards[0].ward_id,
        wardFeatureId: wards[0].id,
        zoneFeatureId: zones[0].id,
      };
    if (services.length > 1 && services[0].priority === services[1].priority)
      return {
        ...empty("ambiguous_service_area"),
        wardId: wards[0].ward_id,
        wardFeatureId: wards[0].id,
        zoneFeatureId: zones[0].id,
      };
    const area = services[0],
      wardId = wards[0].ward_id as string,
      departmentId = area.department_id as string;
    const rules = await db.query(
      `SELECT id,preferred_officer,priority FROM routing_rules WHERE active AND category_id=$1 AND ward_id=$2 AND department_id=$3
 AND (service_feature_id IS NULL OR service_feature_id=$4) ORDER BY priority DESC`,
      [categoryId, wardId, departmentId, area.id],
    );
    const base: GeoMatch = {
      releaseId: release.id,
      wardId,
      wardFeatureId: wards[0].id,
      zoneFeatureId: zones[0].id,
      serviceFeatureId: area.id,
      departmentId,
      officerId: null,
      ruleId: null,
      outcome: "review",
      reason: "missing_rule",
    };
    if (!rules.rows.length) return base;
    if (
      rules.rows.length > 1 &&
      rules.rows[0].priority === rules.rows[1].priority
    )
      return { ...base, reason: "ambiguous_rule" };
    const rule = rules.rows[0];
    base.ruleId = rule.id;
    if (!rule.preferred_officer) return { ...base, reason: "missing_officer" };
    const primary = (
      await db.query(
        "SELECT user_id,available,substitute_id FROM active_postings WHERE user_id=$1 AND department_id=$2 AND ward_id=$3",
        [rule.preferred_officer, departmentId, wardId],
      )
    ).rows[0];
    if (!primary) return { ...base, reason: "officer_jurisdiction_missing" };
    let officerId = primary.available ? primary.user_id : null;
    if (!officerId && primary.substitute_id) {
      const substitute = await db.query(
        "SELECT user_id FROM active_postings WHERE user_id=$1 AND department_id=$2 AND ward_id=$3 AND available",
        [primary.substitute_id, departmentId, wardId],
      );
      officerId = substitute.rows[0]?.user_id ?? null;
    }
    if (!officerId) return { ...base, reason: "officer_unavailable" };
    return {
      ...base,
      officerId,
      outcome: "assigned",
      reason:
        officerId === primary.user_id ? "approved_rule" : "approved_substitute",
    };
  }
  async explain(
    db: PoolClient,
    caseId: string,
    point: Position,
    categoryId: string,
    result: GeoMatch,
  ) {
    const r = await db.query(
      `INSERT INTO geo_decisions(case_id,release_id,category_id,longitude,latitude,source,ward_feature_id,zone_feature_id,service_feature_id,department_id,officer_id,rule_id,outcome,reason)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id`,
      [
        caseId,
        result.releaseId,
        categoryId,
        point.longitude,
        point.latitude,
        point.source,
        result.wardFeatureId,
        result.zoneFeatureId,
        result.serviceFeatureId,
        result.departmentId,
        result.officerId,
        result.ruleId,
        result.outcome,
        result.reason,
      ],
    );
    return r.rows[0].id as string;
  }
}
