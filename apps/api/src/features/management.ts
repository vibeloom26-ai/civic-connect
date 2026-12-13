import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { Runtime } from "../runtime";
import type { CivicRequest } from "../access";
import {
  audit,
  command,
  fields,
  id,
  invalid,
  one,
  str,
  bool,
  date,
} from "./input";
@Controller("management")
export class ManagementController {
  constructor(private readonly runtime: Runtime) {}
  private admin(req: CivicRequest) {
    if (!req.session.roles.includes("technical_admin"))
      throw new ForbiddenException();
  }
  private supervisor(req: CivicRequest) {
    if (
      !req.session.roles.some((r) =>
        [
          "department_head",
          "ward_secretariat",
          "commissioner",
          "technical_admin",
        ].includes(r),
      )
    )
      throw new ForbiddenException();
  }
  @Get() async references(@Req() req: CivicRequest) {
    this.supervisor(req);
    const db = this.runtime.db;
    const [departments, officers, categories, rules, wards, policies] =
      await Promise.all([
        db.query(
          "SELECT id,name,parent_id,active,synthetic FROM departments ORDER BY name",
        ),
        db.query(
          "SELECT p.user_id,p.department_id,p.display_name,p.available,p.substitute_id,p.responsibility,p.active_from,p.active_until,array_remove(array_agg(j.ward_id),NULL) ward_ids FROM officer_profiles p LEFT JOIN officer_jurisdictions j ON j.officer_id=p.user_id GROUP BY p.user_id",
        ),
        db.query(
          "SELECT id,name,parent_id,active,policy_id,priority FROM grievance_categories ORDER BY name",
        ),
        db.query(
          "SELECT id,category_id,ward_id,department_id,preferred_officer,active FROM routing_rules ORDER BY id",
        ),
        db.query("SELECT id,name,synthetic FROM wards ORDER BY name"),
        db.query(
          "SELECT id,name,ack_hours,investigation_hours,resolution_hours,synthetic FROM sla_policies ORDER BY name",
        ),
      ]);
    return {
      departments: departments.rows,
      officers: officers.rows,
      categories: categories.rows,
      rules: rules.rows,
      wards: wards.rows,
      policies: policies.rows,
    };
  }
  @Post(":kind") async save(
    @Req() req: CivicRequest,
    @Param("kind") k: string,
    @Body() raw: unknown,
  ) {
    this.admin(req);
    const kind = one(k, ["department", "category", "officer", "rule"] as const);
    const allowed: Record<typeof kind, string[]> = {
      department: ["id", "name", "parentId", "active"],
      category: ["id", "name", "parentId", "policyId", "active", "priority"],
      officer: [
        "userId",
        "departmentId",
        "displayName",
        "available",
        "substituteId",
        "responsibility",
        "activeFrom",
        "activeUntil",
        "wardIds",
      ],
      rule: [
        "id",
        "categoryId",
        "wardId",
        "departmentId",
        "preferredOfficer",
        "active",
        "serviceFeatureId",
        "priority",
      ],
    };
    const b = fields(raw, allowed[kind]);
    return command(
      this.runtime.db,
      req,
      "management/" + kind,
      raw,
      async (db) => {
        let result;
        if (kind === "department") {
          const recId = b.id ? id(b.id) : null,
            name = str(b.name, 3, 120, "department name"),
            parent = b.parentId ? id(b.parentId) : null,
            active = b.active === undefined ? true : bool(b.active);
          if (recId)
            result = await db.query(
              "UPDATE departments SET name=$1,parent_id=$2,active=$3 WHERE id=$4 AND synthetic RETURNING id",
              [name, parent, active, recId],
            );
          else
            result = await db.query(
              "INSERT INTO departments(id,name,source,synthetic,parent_id,active) VALUES(gen_random_uuid(),$1,'prototype configuration',true,$2,$3) RETURNING id",
              [name, parent, active],
            );
        } else if (kind === "category") {
          const recId = b.id ? id(b.id) : null,
            name = str(b.name, 3, 120, "category"),
            parent = b.parentId ? id(b.parentId) : null,
            policy = b.policyId ? id(b.policyId) : null,
            active = b.active === undefined ? true : bool(b.active),
            priority = one(b.priority ?? "normal", ["normal", "high"] as const);
          if (recId)
            result = await db.query(
              "UPDATE grievance_categories SET name=$1,parent_id=$2,policy_id=$3,active=$4,priority=$5 WHERE id=$6 RETURNING id",
              [name, parent, policy, active, priority, recId],
            );
          else
            result = await db.query(
              "INSERT INTO grievance_categories(name,parent_id,policy_id,active,priority) VALUES($1,$2,$3,$4,$5) RETURNING id",
              [name, parent, policy, active, priority],
            );
        } else if (kind === "officer") {
          const user = id(b.userId),
            department = id(b.departmentId),
            name = str(b.displayName, 3, 120, "officer display name"),
            available = bool(b.available),
            substitute = b.substituteId ? id(b.substituteId) : null,
            responsibility = b.responsibility
              ? str(b.responsibility, 3, 300, "responsibility")
              : "",
            from = date(b.activeFrom),
            until = b.activeUntil ? date(b.activeUntil) : null,
            wards = b.wardIds;
          if (!Array.isArray(wards) || !wards.length || wards.length > 20)
            invalid("Select one to twenty wards.");
          const wardIds = wards.map(id);
          if (new Set(wardIds).size !== wardIds.length)
            invalid("Duplicate ward.");
          if (until && until < from) invalid("End date precedes start date.");
          await db.query("SELECT configure_demo_posting($1,$2,$3::uuid[])", [
            user,
            department,
            wardIds,
          ]);
          result = await db.query(
            `INSERT INTO officer_profiles(user_id,department_id,active_from,active_until,display_name,available,substitute_id,responsibility)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(user_id) DO UPDATE SET department_id=$2,active_from=$3,active_until=$4,display_name=$5,available=$6,substitute_id=$7,responsibility=$8 RETURNING user_id id`,
            [
              user,
              department,
              from,
              until,
              name,
              available,
              substitute,
              responsibility,
            ],
          );
          await db.query(
            "DELETE FROM officer_jurisdictions WHERE officer_id=$1",
            [user],
          );
          for (const ward of wardIds)
            await db.query("INSERT INTO officer_jurisdictions VALUES($1,$2)", [
              user,
              ward,
            ]);
        } else {
          const recId = b.id ? id(b.id) : null,
            category = id(b.categoryId),
            ward = id(b.wardId),
            department = id(b.departmentId),
            officer = b.preferredOfficer ? id(b.preferredOfficer) : null,
            area = b.serviceFeatureId ? id(b.serviceFeatureId) : null,
            active = b.active === undefined ? true : bool(b.active),
            priority = b.priority === undefined ? 0 : Number(b.priority);
          if (!Number.isInteger(priority) || priority < 0 || priority > 100)
            invalid("Invalid routing priority.");
          if (recId)
            result = await db.query(
              "UPDATE routing_rules SET category_id=$1,ward_id=$2,department_id=$3,preferred_officer=$4,active=$5,service_feature_id=$6,priority=$7 WHERE id=$8 RETURNING id",
              [
                category,
                ward,
                department,
                officer,
                active,
                area,
                priority,
                recId,
              ],
            );
          else
            result = await db.query(
              "INSERT INTO routing_rules(category_id,ward_id,department_id,preferred_officer,active,service_feature_id,priority) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id",
              [category, ward, department, officer, active, area, priority],
            );
        }
        if (!result.rows[0]) throw new NotFoundException();
        await audit(db, req, "management." + kind + "_saved");
        return { id: result.rows[0].id };
      },
    );
  }
  @Get("escalations") async escalations(@Req() req: CivicRequest) {
    this.supervisor(req);
    const r = await this.runtime.db.query(
      `SELECT e.id,e.stage,e.created_at,d.milestone,g.id case_id,g.title,g.state
 FROM deadline_events e JOIN case_deadlines d ON d.id=e.deadline_id JOIN grievances g ON g.id=d.case_id WHERE case_authority(g,$1)='supervisor' ORDER BY e.created_at DESC LIMIT 100`,
      [req.session.userId],
    );
    return r.rows;
  }
}
