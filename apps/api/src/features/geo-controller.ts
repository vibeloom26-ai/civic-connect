import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Req,
  Query,
  ForbiddenException,
  NotFoundException,
  ConflictException,
} from "@nestjs/common";
import type { CivicRequest } from "../access";
import { Runtime } from "../runtime";
import { Geography } from "./geography";
import {
  audit,
  command,
  fields,
  id,
  invalid,
  num,
  one,
  page,
  str,
} from "./input";
const operator = (req: CivicRequest) =>
  req.session.roles.some((r) =>
    ["department_head", "ward_secretariat", "commissioner"].includes(r),
  );
const administrator = (req: CivicRequest) =>
  req.session.roles.includes("technical_admin");
@Controller("geo")
export class GeoController {
  constructor(
    private readonly runtime: Runtime,
    private readonly geography: Geography,
  ) {}
  @Get("lookup") async lookup(
    @Query() q: Record<string, string>,
    @Req() req: CivicRequest,
  ) {
    const point = this.geography.position({
        latitude: Number(q.latitude),
        longitude: Number(q.longitude),
        source: "pin",
      }),
      category = id(q.categoryId);
    const db = await this.runtime.db.connect();
    try {
      const match = await this.geography.resolve(db, point, category);
      if (req.session.roles.includes("citizen"))
        return { ...match, officerId: null, ruleId: null };
      return match;
    } finally {
      db.release();
    }
  }
  @Get("search") async search(@Query("q") term: string) {
    const q = str(term, 2, 80, "search term");
    const r = await this.runtime.db.query(
      `SELECT f.id,f.label,ST_Y(ST_PointOnSurface(f.geometry)) latitude,ST_X(ST_PointOnSurface(f.geometry)) longitude
 FROM geo_features f JOIN geo_releases r ON r.id=f.release_id AND r.status='active'
 WHERE f.kind IN ('ward','locality') AND f.label ILIKE $1 ORDER BY f.kind,f.label LIMIT 12`,
      ["%" + q.replace(/[\\%_]/g, "\\$&") + "%"],
    );
    return r.rows;
  }
  @Get("reverse") async reverse(@Query() q: Record<string, string>) {
    const p = this.geography.position({
      latitude: Number(q.latitude),
      longitude: Number(q.longitude),
      source: "pin",
    });
    const r = await this.runtime.db.query(
      `SELECT f.label,f.kind FROM geo_features f JOIN geo_releases r ON r.id=f.release_id AND r.status='active'
 WHERE f.kind IN ('ward','locality') AND ST_Covers(f.geometry,ST_SetSRID(ST_MakePoint($1,$2),4326))
 ORDER BY f.kind LIMIT 5`,
      [p.longitude, p.latitude],
    );
    return {
      label: r.rows.map((x) => x.label).join(", ") || null,
      ambiguous: r.rows.filter((x) => x.kind === "ward").length !== 1,
    };
  }
  @Get("boundaries") async boundaries(
    @Req() req: CivicRequest,
    @Query() q: Record<string, string>,
  ) {
    const privileged = operator(req) || administrator(req);
    if (!privileged && !req.session.roles.includes("citizen"))
      throw new ForbiddenException();
    const west = num(Number(q.west), -180, 180),
      south = num(Number(q.south), -90, 90),
      east = num(Number(q.east), -180, 180),
      north = num(Number(q.north), -90, 90);
    if (west >= east || south >= north) invalid("Invalid viewport.");
    const r = await this.runtime.db.query(
      `SELECT f.id,f.kind,f.label,ST_AsGeoJSON(f.geometry)::json geometry FROM geo_features f JOIN geo_releases v ON v.id=f.release_id AND v.status='active'
 WHERE ST_Intersects(f.geometry,ST_MakeEnvelope($1,$2,$3,$4,4326))
 AND ($5::boolean OR v.source_kind='synthetic' AND f.kind IN ('municipality','zone','ward','locality'))
 ORDER BY f.kind LIMIT 300`,
      [west, south, east, north, privileged],
    );
    return {
      type: "FeatureCollection",
      features: r.rows.map((x) => ({
        type: "Feature",
        id: x.id,
        properties: { kind: x.kind, label: x.label },
        geometry: x.geometry,
      })),
    };
  }
  @Get("map") async map(
    @Req() req: CivicRequest,
    @Query() q: Record<string, string>,
  ) {
    if (
      !operator(req) &&
      !req.session.roles.some((r) =>
        ["department_officer", "field_worker"].includes(r),
      )
    )
      throw new ForbiddenException();
    const west = num(Number(q.west), -180, 180),
      south = num(Number(q.south), -90, 90),
      east = num(Number(q.east), -180, 180),
      north = num(Number(q.north), -90, 90),
      limit = page(q.limit, 100, 300),
      offset = page(q.offset, 0, 100000);
    if (
      west >= east ||
      south >= north ||
      east - west > 20 ||
      north - south > 20
    )
      invalid("Invalid viewport.");
    const state = q.state ? str(q.state, 3, 30, "state") : null,
      ward = q.wardId ? id(q.wardId) : null,
      department = q.departmentId ? id(q.departmentId) : null,
      officer = q.officerId ? id(q.officerId) : null;
    const result = await this.runtime.db.query(
      `SELECT g.id,g.title,g.state,g.priority,g.synthetic,g.ward_id,g.department_id,
 ST_X(l.point) longitude,ST_Y(l.point) latitude,EXISTS(SELECT 1 FROM case_deadlines d WHERE d.case_id=g.id AND d.completed_at IS NULL AND d.due_at<now()) overdue
 FROM grievances g JOIN grievance_locations l ON l.case_id=g.id WHERE l.point IS NOT NULL AND case_authority(g,$1) IN ('supervisor','officer','participant')
 AND ST_Intersects(l.point,ST_MakeEnvelope($2,$3,$4,$5,4326))
 AND ($6::text IS NULL OR g.state::text=$6) AND ($7::uuid IS NULL OR g.ward_id=$7)
 AND ($8::uuid IS NULL OR g.department_id=$8) AND ($9::uuid IS NULL OR g.officer_id=$9)
 ORDER BY g.created_at DESC,g.id LIMIT $10 OFFSET $11`,
      [
        req.session.userId,
        west,
        south,
        east,
        north,
        state,
        ward,
        department,
        officer,
        limit,
        offset,
      ],
    );
    return { items: result.rows, limit, offset };
  }
  @Get("stats") async stats(@Req() req: CivicRequest) {
    if (!operator(req)) throw new ForbiddenException();
    const rows = await this.runtime.db.query(
      `SELECT g.ward_id,g.department_id,count(*)::int total,
 count(*) FILTER(WHERE g.state NOT IN ('closed','outside_jurisdiction'))::int active,
 count(*) FILTER(WHERE g.officer_id IS NULL)::int unassigned,
 count(*) FILTER(WHERE g.officer_id IS NOT NULL)::int assigned,
 count(*) FILTER(WHERE g.state='in_progress')::int in_progress,
 count(*) FILTER(WHERE g.state='reopened')::int reopened,
 count(*) FILTER(WHERE g.state='closed')::int resolved,
 count(*) FILTER(WHERE g.verification='citizen')::int citizen_verified,
 count(*) FILTER(WHERE EXISTS(SELECT 1 FROM case_deadlines d WHERE d.case_id=g.id AND d.completed_at IS NULL AND d.due_at<now()))::int overdue
 FROM grievances g WHERE case_authority(g,$1)='supervisor' GROUP BY g.ward_id,g.department_id ORDER BY total DESC LIMIT 500`,
      [req.session.userId],
    );
    return {
      groups: rows.rows,
      unit: "grievances",
      freshAt: new Date().toISOString(),
    };
  }
  @Get("hotspots") async hotspots(
    @Req() req: CivicRequest,
    @Query() q: Record<string, string>,
  ) {
    if (!operator(req)) throw new ForbiddenException();
    const days = page(q.days, 30, 365),
      radius = page(q.radiusM, 150, 3000),
      min = page(q.minimum, 3, 100),
      category = q.categoryId ? id(q.categoryId) : null;
    const r = await this.runtime.db.query(
      `WITH scoped AS (SELECT g.id,l.point,g.category_id FROM grievances g JOIN grievance_locations l ON l.case_id=g.id
 WHERE l.point IS NOT NULL AND g.created_at>now()-($2||' days')::interval AND case_authority(g,$1)='supervisor'
 AND ($5::uuid IS NULL OR g.category_id=$5)),
 clusters AS (SELECT *,ST_ClusterDBSCAN(ST_Transform(point,3857),eps:=$3,minpoints:=$4) OVER(PARTITION BY category_id) cluster FROM scoped)
 SELECT category_id,cluster,count(*)::int reports,ST_X(ST_Centroid(ST_Collect(point))) longitude,ST_Y(ST_Centroid(ST_Collect(point))) latitude
 FROM clusters WHERE cluster IS NOT NULL GROUP BY category_id,cluster ORDER BY reports DESC LIMIT 100`,
      [req.session.userId, days, radius, min, category],
    );
    return { items: r.rows, meaning: "concentration_of_reports" };
  }
  @Get("duplicates/:caseId") async duplicates(
    @Req() req: CivicRequest,
    @Param("caseId") cid: string,
  ) {
    if (!operator(req)) throw new ForbiddenException();
    const caseId = id(cid);
    const r = await this.runtime.db.query(
      `SELECT other.id,other.title,round(ST_Distance(loc.point::geography,base.point::geography)) distance_m,
 other.created_at,COALESCE(s.status,'suggested') review_status
 FROM grievances g JOIN grievance_locations base ON base.case_id=g.id JOIN grievance_categories c ON c.id=g.category_id
 JOIN grievances other ON other.category_id=g.category_id AND other.id<>g.id AND other.created_at BETWEEN g.created_at-(c.duplicate_window_hours||' hours')::interval AND g.created_at+(c.duplicate_window_hours||' hours')::interval
 JOIN grievance_locations loc ON loc.case_id=other.id LEFT JOIN geo_duplicate_suggestions s ON s.case_id=g.id AND s.candidate_id=other.id
 WHERE g.id=$1 AND case_authority(g,$2)='supervisor' AND case_authority(other,$2)='supervisor' AND base.point IS NOT NULL AND loc.point IS NOT NULL
 AND ST_DWithin(base.point::geography,loc.point::geography,c.duplicate_radius_m) ORDER BY distance_m LIMIT 30`,
      [caseId, req.session.userId],
    );
    return r.rows;
  }
  @Post("duplicates/:caseId/:candidateId") async reviewDuplicate(
    @Req() req: CivicRequest,
    @Param("caseId") a: string,
    @Param("candidateId") b: string,
    @Body() raw: unknown,
  ) {
    if (!operator(req)) throw new ForbiddenException();
    const oneId = id(a),
      otherId = id(b),
      body = fields(raw, ["decision"]),
      decision = one(body.decision, ["confirmed", "rejected"] as const);
    if (oneId === otherId) invalid("Choose a different grievance.");
    return command(
      this.runtime.db,
      req,
      "geo/duplicates/" + oneId + "/" + otherId,
      raw,
      async (db) => {
        const access = await db.query(
          "SELECT id FROM grievances g WHERE id=ANY($1::uuid[]) AND case_authority(g,$2)='supervisor'",
          [[oneId, otherId], req.session.userId],
        );
        if (access.rowCount !== 2) throw new NotFoundException();
        const candidate = await db.query(
          `SELECT round(ST_Distance(a.point::geography,b.point::geography)) distance_m FROM grievances g
 JOIN grievance_categories c ON c.id=g.category_id JOIN grievance_locations a ON a.case_id=g.id
 JOIN grievances other ON other.id=$2 AND other.category_id=g.category_id
 JOIN grievance_locations b ON b.case_id=other.id WHERE g.id=$1 AND a.point IS NOT NULL AND b.point IS NOT NULL
 AND abs(extract(epoch FROM(other.created_at-g.created_at)))<=c.duplicate_window_hours*3600
 AND ST_DWithin(a.point::geography,b.point::geography,c.duplicate_radius_m)`,
          [oneId, otherId],
        );
        if (!candidate.rows[0])
          throw new ConflictException(
            "These cases are outside the duplicate window or distance.",
          );
        await db.query(
          "INSERT INTO geo_duplicate_suggestions(case_id,candidate_id,distance_m,reason,status,reviewed_by,reviewed_at) VALUES($1,$2,$5,'staff_review',$3,$4,now()) ON CONFLICT(case_id,candidate_id) DO UPDATE SET status=$3,reviewed_by=$4,reviewed_at=now()",
          [
            oneId,
            otherId,
            decision,
            req.session.userId,
            candidate.rows[0].distance_m,
          ],
        );
        if (decision === "confirmed") {
          const linked = await db.query(
            "SELECT incident_id FROM incident_members WHERE case_id=ANY($1::uuid[]) LIMIT 1",
            [[oneId, otherId]],
          );
          let incident = linked.rows[0]?.incident_id;
          if (!incident)
            incident = (
              await db.query(
                "INSERT INTO shared_incidents DEFAULT VALUES RETURNING id",
              )
            ).rows[0].id;
          await db.query(
            "INSERT INTO incident_members VALUES($1,$2),($3,$2) ON CONFLICT(case_id) DO NOTHING",
            [oneId, incident, otherId],
          );
        }
        await audit(db, req, "geo.duplicate_" + decision, oneId);
        return { decision };
      },
    );
  }
  @Get("nearby") async nearby(@Query() q: Record<string, string>) {
    const p = this.geography.position({
        latitude: Number(q.latitude),
        longitude: Number(q.longitude),
        source: "pin",
      }),
      distance = page(q.distanceM, 1000, 5000),
      category = q.categoryId ? id(q.categoryId) : null,
      state = q.state ? str(q.state, 3, 30, "state") : null;
    const r = await this.runtime.db.query(
      `SELECT g.id,p.summary title,g.state,g.synthetic,g.ward_id,round(ST_Distance(l.point::geography,ST_SetSRID(ST_MakePoint($1,$2),4326)::geography)) distance_m,
 round(ST_Y(l.point)::numeric,2) latitude,round(ST_X(l.point)::numeric,2) longitude
 FROM grievances g JOIN grievance_locations l ON l.case_id=g.id JOIN publication_reviews p ON p.case_id=g.id AND p.eligible AND p.review_status='approved' AND p.summary IS NOT NULL
 WHERE NOT g.sensitive AND l.point IS NOT NULL AND ST_DWithin(l.point::geography,ST_SetSRID(ST_MakePoint($1,$2),4326)::geography,$3)
 AND ($4::uuid IS NULL OR g.category_id=$4) AND ($5::text IS NULL OR g.state::text=$5)
 ORDER BY distance_m LIMIT 50`,
      [p.longitude, p.latitude, distance, category, state],
    );
    return { items: r.rows, locationPrecision: "approximately_1km" };
  }
  @Post("nearby/:caseId/review") async reviewPublic(
    @Req() req: CivicRequest,
    @Param("caseId") cid: string,
    @Body() raw: unknown,
  ) {
    if (!operator(req)) throw new ForbiddenException();
    const caseId = id(cid),
      b = fields(raw, ["decision", "summary", "reason"]),
      decision = one(b.decision, ["approved", "retracted"] as const),
      reason = str(b.reason, 5, 400, "review reason"),
      summary =
        decision === "approved"
          ? str(b.summary, 5, 180, "public summary")
          : null;
    return command(
      this.runtime.db,
      req,
      "geo/nearby/" + caseId + "/review",
      raw,
      async (db) => {
        const current = await db.query(
          "SELECT sensitive FROM grievances g WHERE id=$1 AND case_authority(g,$2)='supervisor' FOR UPDATE",
          [caseId, req.session.userId],
        );
        if (!current.rows[0]) throw new NotFoundException();
        if (current.rows[0].sensitive && decision === "approved")
          throw new ConflictException(
            "Sensitive grievances cannot be published.",
          );
        await db.query(
          "UPDATE publication_reviews SET eligible=$1,review_status=$2,summary=$3,verification_source=$4 WHERE case_id=$5",
          [decision === "approved", decision, summary, reason, caseId],
        );
        await audit(db, req, "geo.public_" + decision, caseId);
        return { decision };
      },
    );
  }
  @Post("nearby/:caseId/follow") async follow(
    @Req() req: CivicRequest,
    @Param("caseId") cid: string,
  ) {
    if (!req.session.roles.includes("citizen")) throw new ForbiddenException();
    const caseId = id(cid);
    const r = await this.runtime.db.query(
      "INSERT INTO geo_follows(user_id,case_id) SELECT $1,g.id FROM grievances g JOIN publication_reviews p ON p.case_id=g.id WHERE g.id=$2 AND p.eligible AND p.review_status='approved' AND NOT g.sensitive ON CONFLICT DO NOTHING RETURNING case_id",
      [req.session.userId, caseId],
    );
    if (!r.rowCount) {
      const eligible = await this.runtime.db.query(
        "SELECT 1 FROM geo_follows WHERE user_id=$1 AND case_id=$2",
        [req.session.userId, caseId],
      );
      if (!eligible.rowCount) throw new NotFoundException();
    }
    return { following: true };
  }
  @Post("grievances/:caseId/preview-correction") async preview(
    @Req() req: CivicRequest,
    @Param("caseId") cid: string,
    @Body() raw: unknown,
  ) {
    if (!operator(req)) throw new ForbiddenException();
    const b = fields(raw, ["latitude", "longitude", "categoryId"]),
      caseId = id(cid);
    const current = await this.runtime.db.query(
      "SELECT category_id FROM grievances g WHERE id=$1 AND case_authority(g,$2)='supervisor'",
      [caseId, req.session.userId],
    );
    if (!current.rows[0]) throw new NotFoundException();
    const point = this.geography.position({
        latitude: b.latitude,
        longitude: b.longitude,
        source: "manual",
      }),
      db = await this.runtime.db.connect();
    try {
      return await this.geography.resolve(
        db,
        point,
        b.categoryId ? id(b.categoryId) : current.rows[0].category_id,
      );
    } finally {
      db.release();
    }
  }
  @Post("grievances/:caseId/correct") async correct(
    @Req() req: CivicRequest,
    @Param("caseId") cid: string,
    @Body() raw: unknown,
  ) {
    if (!operator(req)) throw new ForbiddenException();
    const caseId = id(cid),
      b = fields(raw, [
        "latitude",
        "longitude",
        "landmark",
        "categoryId",
        "reason",
        "approveAssignment",
      ]),
      reason = str(b.reason, 5, 500, "correction reason"),
      landmark = str(b.landmark, 3, 300, "landmark"),
      approve = b.approveAssignment === true,
      point = this.geography.position({
        latitude: b.latitude,
        longitude: b.longitude,
        source: "manual",
      });
    return command(
      this.runtime.db,
      req,
      "geo/grievances/" + caseId + "/correct",
      raw,
      async (db) => {
        const current = await db.query(
          "SELECT g.*,l.landmark,ST_X(l.point) old_lon,ST_Y(l.point) old_lat,l.release_id FROM grievances g JOIN grievance_locations l ON l.case_id=g.id WHERE g.id=$1 AND case_authority(g,$2)='supervisor' FOR UPDATE OF g",
          [caseId, req.session.userId],
        );
        const g = current.rows[0];
        if (!g) throw new NotFoundException();
        const category = b.categoryId ? id(b.categoryId) : g.category_id,
          matched = await this.geography.resolve(db, point, category);
        const newScope = await db.query(
          "SELECT 1 FROM user_roles r WHERE r.user_id=$1 AND r.role='commissioner' OR r.user_id=$1 AND r.role IN ('department_head','ward_secretariat') AND (r.ward_id IS NULL OR r.ward_id=$2) AND (r.department_id IS NULL OR r.department_id=$3) LIMIT 1",
          [req.session.userId, matched.wardId, matched.departmentId],
        );
        if (approve && matched.outcome === "assigned" && !newScope.rowCount)
          throw new ForbiddenException();
        const decision = await this.geography.explain(
          db,
          caseId,
          point,
          category,
          matched,
        );
        await db.query(
          `INSERT INTO location_corrections(case_id,actor_id,reason,old_point,new_point,old_landmark,new_landmark,old_release_id,new_release_id,approved_assignment,decision_id)
 VALUES($1,$2,$3,CASE WHEN $4::float8 IS NULL THEN NULL ELSE ST_SetSRID(ST_MakePoint($4,$5),4326) END,ST_SetSRID(ST_MakePoint($6,$7),4326),$8,$9,$10,$11,$12,$13)`,
          [
            caseId,
            req.session.userId,
            reason,
            g.old_lon,
            g.old_lat,
            point.longitude,
            point.latitude,
            g.landmark,
            landmark,
            g.release_id,
            matched.releaseId,
            approve,
            decision,
          ],
        );
        await db.query(
          "UPDATE grievance_locations SET point=ST_SetSRID(ST_MakePoint($1,$2),4326),landmark=$3,source='manual',release_id=$4 WHERE case_id=$5",
          [
            point.longitude,
            point.latitude,
            landmark,
            matched.releaseId,
            caseId,
          ],
        );
        if (approve && matched.outcome === "assigned") {
          await db.query(
            "INSERT INTO case_assignments(case_id,old_officer,new_officer,old_department,new_department,ward_id,actor_id,reason) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",
            [
              caseId,
              g.officer_id,
              matched.officerId,
              g.department_id,
              matched.departmentId,
              matched.wardId,
              req.session.userId,
              reason,
            ],
          );
          await db.query(
            "UPDATE grievances SET category_id=$1,ward_id=$2,department_id=$3,officer_id=$4,state='assigned',updated_at=now(),revision=revision+1 WHERE id=$5",
            [
              category,
              matched.wardId,
              matched.departmentId,
              matched.officerId,
              caseId,
            ],
          );
        } else {
          await db.query(
            "UPDATE grievances SET category_id=$1,ward_id=$2,officer_id=NULL,state='under_review',updated_at=now(),revision=revision+1 WHERE id=$3",
            [category, matched.wardId, caseId],
          );
        }
        await db.query(
          "INSERT INTO case_events(case_id,actor_id,kind,from_state,to_state,note,visibility) VALUES($1,$2,'location_corrected',$3,$4,$5,'citizen')",
          [
            caseId,
            req.session.userId,
            g.state,
            approve && matched.outcome === "assigned"
              ? "assigned"
              : "under_review",
            reason,
          ],
        );
        for (const recipient of new Set(
          [
            g.citizen_id,
            approve && matched.outcome === "assigned"
              ? matched.officerId
              : null,
          ].filter((value): value is string => !!value),
        )) {
          const notice = await db.query(
            "INSERT INTO notifications(user_id,case_id,kind,delivered_at) VALUES($1,$2,'location_corrected',now()) RETURNING id",
            [recipient, caseId],
          );
          await db.query(
            "INSERT INTO delivery_history(notification_id,outcome) VALUES($1,'delivered')",
            [notice.rows[0].id],
          );
        }
        await audit(db, req, "geo.location_corrected", caseId);
        return {
          decisionId: decision,
          outcome: matched.outcome,
          reason: matched.reason,
          assignmentApproved: approve,
        };
      },
    );
  }
}
