import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { Runtime } from "../runtime";
import type { CivicRequest } from "../access";
import {
  audit,
  command,
  fields,
  id,
  integer,
  invalid,
  one,
  str,
  bool,
  num,
  page,
} from "./input";
import { evidence } from "./media";
import type { PoolClient } from "@vcc/database";
import { Geography } from "./geography";

type Authority = "citizen" | "officer" | "supervisor" | "participant";
type Case = {
  id: string;
  citizen_id: string;
  category_id: string;
  category_note: string;
  ward_id: string | null;
  department_id: string | null;
  officer_id: string | null;
  state: string;
  priority: string;
  synthetic: boolean;
  revision: number;
  title: string;
  description: string;
  verification: string | null;
};
type Assignment = {
  departmentId: string;
  officerId: string | null;
  reason: string;
};
const terminal = ["closed", "outside_jurisdiction"];
@Injectable()
export class Grievances {
  constructor(
    private readonly runtime: Runtime,
    private readonly geography: Geography,
  ) {}
  private async record(
    db: PoolClient,
    req: CivicRequest,
    caseId: string,
    kind: string,
    from: string | null,
    to: string | null,
    note: string,
    visibility: "citizen" | "internal" = "citizen",
  ) {
    const r = await db.query(
      "INSERT INTO case_events(case_id,actor_id,kind,from_state,to_state,note,visibility) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id",
      [caseId, req.session.userId, kind, from, to, note, visibility],
    );
    await audit(db, req, "grievance." + kind, caseId);
    return r.rows[0].id as number;
  }
  private async notify(
    db: PoolClient,
    caseId: string,
    kind: string,
    recipients: (string | null)[],
  ) {
    for (const user of new Set(recipients.filter((v): v is string => !!v))) {
      const r = await db.query(
        "INSERT INTO notifications(user_id,case_id,kind,delivered_at) VALUES($1,$2,$3,now()) RETURNING id",
        [user, caseId, kind],
      );
      await db.query(
        "INSERT INTO delivery_history(notification_id,outcome) VALUES($1,'delivered')",
        [r.rows[0].id],
      );
    }
  }
  private async case(
    db: PoolClient,
    caseId: string,
    userId: string,
    lock = false,
  ): Promise<{ item: Case; authority: Authority }> {
    const r = await db.query(
      "SELECT g.*,case_authority(g,$2) AS authority FROM grievances g WHERE g.id=$1" +
        (lock ? " FOR UPDATE OF g" : ""),
      [caseId, userId],
    );
    const row = r.rows[0];
    if (!row || !row.authority) throw new NotFoundException();
    return { item: row as Case, authority: row.authority as Authority };
  }
  private async selectOfficer(
    db: PoolClient,
    preferred: string,
    department: string,
    ward: string,
  ): Promise<string | null> {
    const rows = await db.query(
      "SELECT user_id,available,substitute_id FROM active_postings WHERE user_id=$1 AND department_id=$2 AND ward_id=$3",
      [preferred, department, ward],
    );
    const p = rows.rows[0];
    if (!p) return null;
    if (p.available) return p.user_id;
    if (!p.substitute_id) return null;
    const s = await db.query(
      "SELECT user_id FROM active_postings WHERE user_id=$1 AND department_id=$2 AND ward_id=$3 AND available",
      [p.substitute_id, department, ward],
    );
    return s.rows[0]?.user_id ?? null;
  }
  async route(
    db: PoolClient,
    category: string,
    ward: string,
  ): Promise<Assignment> {
    const rules = await db.query(
      "SELECT department_id,preferred_officer FROM routing_rules WHERE category_id=$1 AND ward_id=$2 AND active",
      [category, ward],
    );
    if (rules.rowCount !== 1)
      return {
        departmentId: "",
        officerId: null,
        reason: rules.rowCount ? "conflicting_rules" : "missing_rule",
      };
    const rule = rules.rows[0],
      departmentId = rule.department_id as string;
    if (!rule.preferred_officer)
      return { departmentId, officerId: null, reason: "missing_officer" };
    const officerId = await this.selectOfficer(
      db,
      rule.preferred_officer,
      departmentId,
      ward,
    );
    return {
      departmentId,
      officerId,
      reason: officerId ? "matched_rule" : "officer_unavailable",
    };
  }
  async catalog() {
    const [categories, wards] = await Promise.all([
      this.runtime.db.query(
        "SELECT id,name,parent_id FROM grievance_categories WHERE active ORDER BY name",
      ),
      this.runtime.db.query(
        "SELECT id,name,synthetic FROM wards ORDER BY name",
      ),
    ]);
    return { categories: categories.rows, wards: wards.rows };
  }
  async create(req: CivicRequest, raw: unknown) {
    if (!req.session.roles.includes("citizen")) throw new ForbiddenException();
    const b = fields(raw, [
      "categoryId",
      "categoryNote",
      "title",
      "description",
      "wardId",
      "landmark",
      "latitude",
      "longitude",
      "locationSource",
      "accuracy",
      "attachment",
      "sensitive",
    ]);
    const category = id(b.categoryId),
      title = str(b.title, 3, 120, "title"),
      description = str(b.description, 8, 3000, "description"),
      landmark = str(b.landmark, 3, 300, "landmark"),
      ward = b.wardId ? id(b.wardId) : null;
    const note = b.categoryNote
        ? str(b.categoryNote, 3, 300, "category details")
        : "",
      attachment = await evidence(b.attachment);
    const latitude = b.latitude === undefined ? null : num(b.latitude, -90, 90),
      longitude =
        b.longitude === undefined ? null : num(b.longitude, -180, 180);
    if ((latitude === null) !== (longitude === null))
      invalid("Both coordinates are required.");
    const source = one(
      b.locationSource ?? (latitude === null ? "manual" : "pin"),
      ["manual", "gps", "search", "pin", "phone"] as const,
    );
    const sensitive = b.sensitive === undefined ? false : bool(b.sensitive);
    return command(this.runtime.db, req, "grievances", raw, async (db) => {
      const cr = await db.query(
        "SELECT c.id,c.policy_id,c.priority,p.* FROM grievance_categories c LEFT JOIN sla_policies p ON p.id=c.policy_id WHERE c.id=$1 AND c.active",
        [category],
      );
      const c = cr.rows[0];
      if (!c) invalid("Choose an active category.");
      if (!ward && latitude === null) {
        invalid("Confirm a ward for manual intake.");
      }
      const geo =
        latitude === null || longitude === null
          ? null
          : await this.geography.resolve(
              db,
              this.geography.position({
                latitude,
                longitude,
                source,
                accuracy: b.accuracy,
              }),
              category,
            );
      const selectedWard = geo?.wardId ?? ward;
      const mismatch = !!(geo && ward && geo.wardId && ward !== geo.wardId);
      const wr = selectedWard
        ? await db.query("SELECT synthetic FROM wards WHERE id=$1", [
            selectedWard,
          ])
        : null;
      if (selectedWard && !wr?.rows[0]) invalid("Choose a valid ward.");
      const routing = geo
        ? {
            departmentId: geo.departmentId ?? "",
            officerId: mismatch ? null : geo.officerId,
            reason: mismatch ? "ward_mismatch" : geo.reason,
          }
        : await this.route(db, category, ward!);
      const state = routing.officerId ? "assigned" : "under_review",
        caseId = randomUUID();
      const inserted = await db.query(
        "INSERT INTO grievances(id,citizen_id,category_id,ward_id,department_id,officer_id,title,description,category_note,sensitive,synthetic,priority,state) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING ticket_no,created_at",
        [
          caseId,
          req.session.userId,
          category,
          selectedWard,
          routing.departmentId || null,
          routing.officerId,
          title,
          description,
          note,
          sensitive,
          geo?.releaseId ? true : (wr?.rows[0]?.synthetic ?? true),
          c.priority,
          state,
        ],
      );
      await db.query(
        "INSERT INTO grievance_locations(case_id,landmark,point,source,release_id,accuracy_m) VALUES($1,$2,CASE WHEN $3::float8 IS NULL THEN NULL ELSE ST_SetSRID(ST_MakePoint($3,$4),4326) END,$5,$6,$7)",
        [
          caseId,
          landmark,
          longitude,
          latitude,
          source,
          geo?.releaseId ?? null,
          b.accuracy ?? null,
        ],
      );
      if (geo)
        await this.geography.explain(
          db,
          caseId,
          {
            latitude: latitude!,
            longitude: longitude!,
            source,
            accuracy: b.accuracy as number | undefined,
          },
          category,
          {
            ...geo,
            officerId: routing.officerId,
            outcome: state === "assigned" ? "assigned" : "review",
            reason: routing.reason,
          },
        );
      const first = await this.record(
        db,
        req,
        caseId,
        "registered",
        null,
        "submitted",
        source,
      );
      if (attachment)
        await db.query(
          "INSERT INTO case_media(event_id,media_type,bytes) VALUES($1,$2,$3)",
          [first, attachment.mime, attachment.bytes],
        );
      await this.record(
        db,
        req,
        caseId,
        state === "assigned" ? "assigned" : "review_required",
        "submitted",
        state,
        routing.reason,
      );
      if (routing.officerId)
        await db.query(
          "INSERT INTO case_assignments(case_id,new_officer,new_department,ward_id,actor_id,reason) VALUES($1,$2,$3,$4,$5,$6)",
          [
            caseId,
            routing.officerId,
            routing.departmentId,
            selectedWard,
            req.session.userId,
            routing.reason,
          ],
        );
      if (c.policy_id) {
        for (const [milestone, hours] of [
          ["acknowledgement", c.ack_hours],
          ["investigation", c.investigation_hours],
          ["resolution", c.resolution_hours],
        ])
          await db.query(
            "INSERT INTO case_deadlines(case_id,milestone,initial_due,due_at,reminder_minutes,escalation_role,second_role,second_after_hours,allow_pause) VALUES($1,$2,now()+($3||' hours')::interval,now()+($3||' hours')::interval,$4,$5,$6,$7,$8)",
            [
              caseId,
              milestone,
              hours,
              c.reminder_minutes,
              c.escalation_role,
              c.second_role,
              c.second_after_hours,
              c.allow_pause,
            ],
          );
      }
      await db.query(
        "INSERT INTO publication_reviews(case_id,ward_id) VALUES($1,$2)",
        [caseId, selectedWard],
      );
      await this.notify(db, caseId, "registered", [
        req.session.userId,
        routing.officerId,
      ]);
      return {
        id: caseId,
        ticket: "VCC-" + String(inserted.rows[0].ticket_no).padStart(8, "0"),
        state,
        createdAt: inserted.rows[0].created_at,
        routingReason: routing.reason,
      };
    });
  }
  async list(req: CivicRequest, query: Record<string, string | undefined>) {
    const limit = page(query.limit, 30, 100),
      offset = page(query.offset, 0, 100000),
      state = query.state
        ? one(query.state, [
            "submitted",
            "under_review",
            "assigned",
            "acknowledged",
            "under_investigation",
            "in_progress",
            "awaiting_resources",
            "transferred",
            "resolution_submitted",
            "awaiting_verification",
            "closed",
            "reopened",
            "outside_jurisdiction",
          ] as const)
        : null;
    const r = await this.runtime.db.query(
      `SELECT g.id,'VCC-'||lpad(g.ticket_no::text,8,'0') ticket,g.title,g.state,g.priority,g.created_at,g.ward_id,g.department_id,g.officer_id,g.synthetic,
 EXISTS(SELECT 1 FROM case_deadlines d WHERE d.case_id=g.id AND d.completed_at IS NULL AND d.due_at<now()) overdue
 FROM grievances g WHERE case_authority(g,$1) IS NOT NULL AND ($2::text IS NULL OR g.state::text=$2)
 ORDER BY g.created_at DESC,g.id LIMIT $3 OFFSET $4`,
      [req.session.userId, state, limit, offset],
    );
    return { items: r.rows, limit, offset };
  }
  async detail(req: CivicRequest, caseId: string) {
    const db = this.runtime.db,
      { item, authority } = await this.case(
        db as unknown as PoolClient,
        id(caseId),
        req.session.userId,
      );
    const [loc, timeline, media, deadline, assignment] = await Promise.all([
      db.query(
        "SELECT landmark,ST_Y(point) latitude,ST_X(point) longitude FROM grievance_locations WHERE case_id=$1",
        [caseId],
      ),
      db.query(
        "SELECT id,kind,from_state,to_state,note,created_at FROM case_events WHERE case_id=$1 AND ($2<>'citizen' OR visibility='citizen') ORDER BY id",
        [caseId, authority],
      ),
      db.query(
        "SELECT m.id,m.media_type,octet_length(m.bytes) size,e.kind FROM case_media m JOIN case_events e ON e.id=m.event_id WHERE e.case_id=$1 AND ($2<>'citizen' OR e.visibility='citizen') ORDER BY e.id",
        [caseId, authority],
      ),
      db.query(
        "SELECT milestone,initial_due,due_at,completed_at,paused_at FROM case_deadlines WHERE case_id=$1 ORDER BY cycle,milestone",
        [caseId],
      ),
      db.query(
        "SELECT old_officer,new_officer,old_department,new_department,reason,at FROM case_assignments WHERE case_id=$1 ORDER BY id",
        [caseId],
      ),
    ]);
    const data: Record<string, unknown> = {
      ...item,
      ticket:
        "VCC-" +
        String((item as Case & { ticket_no: number }).ticket_no).padStart(
          8,
          "0",
        ),
      location: loc.rows[0],
      timeline: timeline.rows,
      media: media.rows,
      deadlines: deadline.rows,
    };
    delete data.citizen_id;
    delete data.authority;
    delete data.category_note;
    if (authority !== "citizen") {
      data.assignments = assignment.rows;
      data.categoryNote = item.category_note;
    }
    return data;
  }
  async media(req: CivicRequest, mediaId: string) {
    const r = await this.runtime.db.query(
      "SELECT m.media_type,m.bytes,e.case_id,e.visibility FROM case_media m JOIN case_events e ON e.id=m.event_id JOIN grievances g ON g.id=e.case_id WHERE m.id=$1 AND case_authority(g,$2) IS NOT NULL AND (case_authority(g,$2)<>'citizen' OR e.visibility='citizen')",
      [id(mediaId), req.session.userId],
    );
    if (!r.rows[0]) throw new NotFoundException();
    return {
      mime: r.rows[0].media_type as string,
      bytes: r.rows[0].bytes as Buffer,
    };
  }
  async action(req: CivicRequest, caseId: string, raw: unknown) {
    const b = fields(raw, [
      "type",
      "note",
      "officerId",
      "departmentId",
      "wardId",
      "attachment",
      "hours",
      "departmentIds",
    ]);
    const type = one(b.type, [
      "acknowledge",
      "inspect",
      "progress",
      "await_resources",
      "resume",
      "resolve",
      "verify",
      "reopen",
      "assign",
      "outside_jurisdiction",
      "request_assistance",
      "request_reassignment",
      "comment",
      "extend",
    ] as const);
    const note = b.note === undefined ? "" : str(b.note, 1, 1000, "details"),
      file = await evidence(b.attachment);
    return command(
      this.runtime.db,
      req,
      "grievances/" + id(caseId) + "/actions",
      raw,
      async (db) => {
        const { item: g, authority } = await this.case(
            db,
            caseId,
            req.session.userId,
            true,
          ),
          before = g.state;
        const citizen = authority === "citizen",
          officer = authority === "officer",
          supervisor = authority === "supervisor";
        let next = before,
          visibility: "citizen" | "internal" = "citizen",
          receiver: (string | null)[] = [g.citizen_id];
        const kind = type;
        const required = () => {
          if (!note) invalid("Provide a reason or work description.");
        };
        if (type === "acknowledge") {
          if (!officer || !["assigned", "reopened"].includes(before))
            throw new ConflictException();
          next = "acknowledged";
          await db.query(
            "UPDATE case_deadlines SET completed_at=now() WHERE case_id=$1 AND milestone='acknowledgement' AND completed_at IS NULL",
            [caseId],
          );
        } else if (type === "inspect") {
          if (!officer || before !== "acknowledged")
            throw new ConflictException();
          required();
          next = "under_investigation";
          await db.query(
            "UPDATE case_deadlines SET completed_at=now() WHERE case_id=$1 AND milestone='investigation' AND completed_at IS NULL",
            [caseId],
          );
        } else if (type === "progress") {
          if (
            !officer ||
            !["under_investigation", "in_progress"].includes(before)
          )
            throw new ConflictException();
          required();
          next = "in_progress";
        } else if (type === "await_resources") {
          if (
            !officer ||
            !["under_investigation", "in_progress"].includes(before)
          )
            throw new ConflictException();
          required();
          next = "awaiting_resources";
          await db.query(
            "UPDATE case_deadlines SET paused_at=now() WHERE case_id=$1 AND completed_at IS NULL AND allow_pause AND paused_at IS NULL",
            [caseId],
          );
        } else if (type === "resume") {
          if (!officer || before !== "awaiting_resources")
            throw new ConflictException();
          required();
          next = "in_progress";
          await db.query(
            "UPDATE case_deadlines SET due_at=due_at+(now()-paused_at),paused_at=NULL WHERE case_id=$1 AND completed_at IS NULL AND paused_at IS NOT NULL",
            [caseId],
          );
        } else if (type === "resolve") {
          if (!officer || before !== "in_progress")
            throw new ConflictException();
          required();
          if (!file) invalid("Resolution evidence is required.");
          next = "awaiting_verification";
          await db.query(
            "UPDATE case_deadlines SET completed_at=now() WHERE case_id=$1 AND milestone='resolution' AND completed_at IS NULL",
            [caseId],
          );
        } else if (type === "verify") {
          if (
            !["awaiting_verification", "resolution_submitted"].includes(
              before,
            ) ||
            (!citizen && !supervisor)
          )
            throw new ConflictException();
          if (supervisor) required();
          next = "closed";
          await db.query("UPDATE grievances SET verification=$1 WHERE id=$2", [
            citizen ? "citizen" : "administrative",
            caseId,
          ]);
        } else if (type === "reopen") {
          if (!citizen || !["closed", "awaiting_verification"].includes(before))
            throw new ConflictException();
          required();
          next = "reopened";
          receiver = [g.officer_id];
        } else if (type === "assign") {
          if (!supervisor || terminal.includes(before))
            throw new ForbiddenException();
          required();
          const newOfficer = id(b.officerId),
            newDepartment = id(b.departmentId),
            newWard = b.wardId ? id(b.wardId) : g.ward_id;
          if (!newWard) invalid("A ward is required.");
          const valid = await db.query(
            "SELECT 1 FROM active_postings WHERE user_id=$1 AND department_id=$2 AND ward_id=$3 AND available",
            [newOfficer, newDepartment, newWard],
          );
          if (!valid.rowCount)
            invalid(
              "The selected officer is not available in that jurisdiction.",
            );
          await db.query(
            "INSERT INTO case_assignments(case_id,old_officer,new_officer,old_department,new_department,ward_id,actor_id,reason) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",
            [
              caseId,
              g.officer_id,
              newOfficer,
              g.department_id,
              newDepartment,
              newWard,
              req.session.userId,
              note,
            ],
          );
          await db.query(
            "UPDATE grievances SET officer_id=$1,department_id=$2,ward_id=$3 WHERE id=$4",
            [newOfficer, newDepartment, newWard, caseId],
          );
          receiver = [g.citizen_id, g.officer_id, newOfficer];
          next = "assigned";
        } else if (type === "outside_jurisdiction") {
          if (!supervisor || terminal.includes(before))
            throw new ForbiddenException();
          required();
          next = "outside_jurisdiction";
        } else if (type === "request_assistance") {
          if (!officer) throw new ForbiddenException();
          required();
          const ids = b.departmentIds;
          if (!Array.isArray(ids) || !ids.length || ids.length > 5)
            invalid("Select assisting departments.");
          for (const dept of ids) {
            await db.query(
              "INSERT INTO case_participants VALUES($1,$2) ON CONFLICT DO NOTHING",
              [caseId, id(dept)],
            );
          }
          visibility = "internal";
          receiver = [];
        } else if (type === "request_reassignment") {
          if (!officer) throw new ForbiddenException();
          required();
          visibility = "internal";
          receiver = [];
        } else if (type === "extend") {
          if (!supervisor || terminal.includes(before))
            throw new ForbiddenException();
          required();
          const hours = integer(b.hours, 1, 168);
          await db.query(
            "UPDATE case_deadlines SET due_at=due_at+($1||' hours')::interval WHERE case_id=$2 AND completed_at IS NULL",
            [hours, caseId],
          );
          visibility = "internal";
        } else if (type === "comment") {
          if (!citizen && !officer && !supervisor)
            throw new ForbiddenException();
          required();
          visibility = citizen ? "citizen" : "internal";
        }
        if (next !== before)
          await db.query(
            "UPDATE grievances SET state=$1,updated_at=now(),revision=revision+1 WHERE id=$2",
            [next, caseId],
          );
        const eventId = await this.record(
          db,
          req,
          caseId,
          kind,
          before,
          type === "resolve" ? "resolution_submitted" : next,
          note,
          visibility,
        );
        if (file)
          await db.query(
            "INSERT INTO case_media(event_id,media_type,bytes) VALUES($1,$2,$3)",
            [eventId, file.mime, file.bytes],
          );
        if (type === "resolve")
          await this.record(
            db,
            req,
            caseId,
            "verification_requested",
            "resolution_submitted",
            "awaiting_verification",
            "Review the submitted evidence.",
          );
        await this.notify(db, caseId, kind, receiver);
        return { id: caseId, state: next, eventId };
      },
    );
  }
  async notifications(req: CivicRequest, limit = 30) {
    const r = await this.runtime.db.query(
      "SELECT id,case_id,kind,created_at,read_at FROM notifications WHERE user_id=$1 ORDER BY created_at DESC LIMIT $2",
      [req.session.userId, limit],
    );
    return r.rows;
  }
  async readNotification(req: CivicRequest, rawId: string) {
    const r = await this.runtime.db.query(
      "UPDATE notifications SET read_at=coalesce(read_at,now()) WHERE id=$1 AND user_id=$2 RETURNING id,read_at",
      [id(rawId), req.session.userId],
    );
    if (!r.rows[0]) throw new NotFoundException();
    return r.rows[0];
  }
}
