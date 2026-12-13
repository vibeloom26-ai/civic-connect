import { createHash, timingSafeEqual, randomBytes } from "node:crypto";
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  SetMetadata,
  UnauthorizedException,
  NotFoundException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import type { Session } from "@vcc/shared-types";
import { transaction } from "@vcc/database";
import { Runtime } from "./runtime";
export const Public = () => SetMetadata("public", true);
export type CivicRequest = Request & {
  requestId: string;
  session: Session;
  tokenHash: string;
};
export const digest = (v: string) =>
  createHash("sha256").update(v).digest("hex");
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly meta: Reflector,
    private readonly runtime: Runtime,
  ) {}
  async canActivate(context: ExecutionContext) {
    if (
      this.meta.getAllAndOverride<boolean>("public", [
        context.getHandler(),
        context.getClass(),
      ])
    )
      return true;
    const req = context.switchToHttp().getRequest<CivicRequest>();
    const match = /^Bearer ([0-9a-f]{64})$/.exec(
      req.headers.authorization ?? "",
    );
    if (!match?.[1]) throw new UnauthorizedException();
    req.tokenHash = digest(match[1]);
    const { rows } = await this.runtime.db.query<Session>(
      `SELECT u.id AS "userId",s.expires_at AS "expiresAt",
      ARRAY(SELECT DISTINCT role FROM user_roles WHERE user_id=u.id ORDER BY role) AS roles
      FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now() AND u.active
      AND ((s.provider='development' AND $2 AND u.synthetic) OR s.provider='citizen_otp' AND NOT EXISTS
      (SELECT 1 FROM user_roles WHERE user_id=u.id AND role<>'citizen') OR s.provider='official' AND s.mfa_verified)`,
      [req.tokenHash, this.runtime.config.devAuth],
    );
    if (!rows[0]) throw new UnauthorizedException();
    req.session = rows[0];
    return true;
  }
}
@Injectable()
export class Access {
  constructor(private readonly runtime: Runtime) {}
  checkDemoKey(key: string | undefined) {
    const expected = this.runtime.config.demoKey;
    if (!this.runtime.config.devAuth || !expected)
      throw new NotFoundException();
    if (
      !key ||
      !timingSafeEqual(Buffer.from(digest(key)), Buffer.from(digest(expected)))
    )
      throw new UnauthorizedException();
  }
  async create(persona: string, requestId: string) {
    const token = randomBytes(32).toString("hex");
    return transaction(this.runtime.db, async (db) => {
      const result = await db.query(
        `INSERT INTO sessions(token_hash,user_id,provider,expires_at)
        SELECT $1,id,'development',now()+interval '15 minutes' FROM users WHERE subject=$2 AND synthetic AND active
        RETURNING user_id,expires_at`,
        [digest(token), "demo:" + persona],
      );
      const row = result.rows[0];
      if (!row) throw new NotFoundException();
      await db.query(
        "INSERT INTO audit_events(actor_id,request_id,action) VALUES($1,$2,'session.created')",
        [row.user_id, requestId],
      );
      return { token, expiresAt: row.expires_at };
    });
  }
  async revoke(req: CivicRequest) {
    await transaction(this.runtime.db, async (db) => {
      await db.query("DELETE FROM sessions WHERE token_hash=$1", [
        req.tokenHash,
      ]);
      await db.query(
        "INSERT INTO audit_events(actor_id,request_id,action) VALUES($1,$2,'session.revoked')",
        [req.session.userId, req.requestId],
      );
    });
  }
  async directory(userId: string, wardId: string, departmentId: string) {
    const { rows } = await this.runtime.db.query(
      `SELECT w.name AS ward,d.name AS department,w.synthetic AND d.synthetic AS synthetic
      FROM wards w CROSS JOIN departments d WHERE w.id=$2 AND d.id=$3 AND EXISTS(
      SELECT 1 FROM user_roles ur JOIN role_permissions rp ON rp.role=ur.role
      WHERE ur.user_id=$1 AND rp.permission='directory.read' AND (ur.ward_id IS NULL OR ur.ward_id=w.id)
      AND (ur.department_id IS NULL OR ur.department_id=d.id))`,
      [userId, wardId, departmentId],
    );
    return rows[0];
  }
}
