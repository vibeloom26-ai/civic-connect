import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  Injectable,
  NotFoundException,
  UnauthorizedException,
  ForbiddenException,
  HttpException,
} from "@nestjs/common";
import {
  randomInt,
  randomUUID,
  randomBytes,
  createHmac,
  timingSafeEqual,
} from "node:crypto";
import { transaction } from "@vcc/database";
import { Runtime } from "../runtime";
import { Public, digest, type CivicRequest } from "../access";
import { fields, str, id, one, bool, invalid, command, audit } from "./input";
export interface PhoneVerificationProvider {
  challenge(phone: string): Promise<{ challengeId: string; demoCode?: string }>;
}
@Injectable()
export class LocalPhoneVerification implements PhoneVerificationProvider {
  constructor(private readonly runtime: Runtime) {}
  private key() {
    if (!this.runtime.config.devAuth || !this.runtime.config.demoKey)
      throw new NotFoundException();
    return this.runtime.config.demoKey;
  }
  private mac(value: string) {
    return createHmac("sha256", this.key()).update(value).digest("hex");
  }
  async challenge(phone: string) {
    this.key();
    if (!/^\+990\d{9}$/.test(phone))
      invalid("Use the fictional +990 followed by nine digits.");
    const subject = "demo:phone:" + this.mac(phone),
      challengeId = randomUUID(),
      demoCode = String(randomInt(100000, 1000000));
    await transaction(this.runtime.db, async (db) => {
      await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
        subject,
      ]);
      const recent = await db.query(
        "SELECT count(*)::int AS n FROM otp_challenges WHERE subject=$1 AND expires_at>now()",
        [subject],
      );
      if (recent.rows[0].n >= 5)
        throw new HttpException(
          "Please wait before requesting another code.",
          429,
        );
      await db.query(
        "UPDATE otp_challenges SET consumed=true WHERE subject=$1 AND NOT consumed",
        [subject],
      );
      await db.query(
        "INSERT INTO otp_challenges(id,subject,proof,expires_at) VALUES($1,$2,$3,now()+interval '5 minutes')",
        [challengeId, subject, this.mac(challengeId + demoCode)],
      );
    });
    return { challengeId, demoCode };
  }
  async verify(raw: unknown, req: CivicRequest) {
    this.key();
    const b = fields(raw, ["challengeId", "code", "language", "consent"]),
      challenge = id(b.challengeId),
      code = str(b.code, 6, 6, "code"),
      lang = one(b.language, ["en", "te", "hi"]);
    if (!bool(b.consent)) invalid("Consent to processing is required.");
    const result = await transaction(this.runtime.db, async (db) => {
      const r = await db.query(
        "SELECT * FROM otp_challenges WHERE id=$1 AND expires_at>now() AND NOT consumed AND attempts<5 FOR UPDATE",
        [challenge],
      );
      const row = r.rows[0];
      if (!row) return null;
      if (
        !timingSafeEqual(
          Buffer.from(row.proof),
          Buffer.from(this.mac(challenge + code)),
        )
      ) {
        await db.query(
          "UPDATE otp_challenges SET attempts=attempts+1 WHERE id=$1",
          [challenge],
        );
        return null;
      }
      await db.query("UPDATE otp_challenges SET consumed=true WHERE id=$1", [
        challenge,
      ]);
      const uid = (
        await db.query("SELECT enroll_synthetic_citizen($1) uid", [row.subject])
      ).rows[0].uid;
      await db.query(
        "INSERT INTO citizen_profiles(user_id,preferred_language,consent) VALUES($1,$2,true) ON CONFLICT(user_id) DO UPDATE SET consent=true,preferred_language=$2,updated_at=now()",
        [uid, lang],
      );
      await db.query(
        "INSERT INTO citizen_consents(user_id,accepted) VALUES($1,true)",
        [uid],
      );
      const token = randomBytes(32).toString("hex");
      const sess = await db.query(
        "INSERT INTO sessions VALUES($1,$2,'development',false,now()+interval '30 minutes') RETURNING expires_at",
        [digest(token), uid],
      );
      await db.query(
        "INSERT INTO audit_events(actor_id,request_id,action) VALUES($1,$2,'citizen.phone_verified')",
        [uid, req.requestId],
      );
      return { token, expiresAt: sess.rows[0].expires_at };
    });
    if (!result) throw new UnauthorizedException();
    return result;
  }
}
@Controller("citizens")
export class CitizensController {
  constructor(
    private readonly runtime: Runtime,
    private readonly phones: LocalPhoneVerification,
  ) {}
  @Public() @Post("challenges") start(@Body() raw: unknown) {
    const b = fields(raw, ["phone"]);
    return this.phones.challenge(
      str(b.phone, 13, 13, "development phone number"),
    );
  }
  @Public() @Post("verify") verify(
    @Body() raw: unknown,
    @Req() req: CivicRequest,
  ) {
    return this.phones.verify(raw, req);
  }
  @Get("profile") async profile(@Req() req: CivicRequest) {
    if (!req.session.roles.includes("citizen")) throw new ForbiddenException();
    return (
      (
        await this.runtime.db.query(
          "SELECT preferred_language AS language,consent FROM citizen_profiles WHERE user_id=$1",
          [req.session.userId],
        )
      ).rows[0] ?? { language: "en", consent: false }
    );
  }
  @Post("profile") save(@Req() req: CivicRequest, @Body() raw: unknown) {
    if (!req.session.roles.includes("citizen")) throw new ForbiddenException();
    const b = fields(raw, ["language", "consent"]),
      lang = one(b.language, ["en", "te", "hi"]),
      consent = bool(b.consent);
    return command(this.runtime.db, req, "profile", raw, async (db) => {
      await db.query(
        "INSERT INTO citizen_profiles VALUES($1,$2,$3,now()) ON CONFLICT(user_id) DO UPDATE SET preferred_language=$2,consent=$3,updated_at=now()",
        [req.session.userId, lang, consent],
      );
      await db.query(
        "INSERT INTO citizen_consents(user_id,accepted) VALUES($1,$2)",
        [req.session.userId, consent],
      );
      await audit(db, req, "citizen.profile_updated");
      return { language: lang, consent };
    });
  }
}
