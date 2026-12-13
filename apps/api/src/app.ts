import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Headers,
  HttpCode,
  Module,
  Param,
  Post,
  Req,
  Res,
} from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ApiBearerAuth, ApiBody, ApiHeader, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { uuid, isDemoIdentity } from "@vcc/validation";
import { Access, type CivicRequest, Public, SessionGuard } from "./access";
import { Runtime } from "./runtime";
import {
  CitizensController,
  LocalPhoneVerification,
} from "./features/citizens";
import { GrievanceController } from "./features/grievance-controller";
import { Grievances } from "./features/grievances";
import { Geography } from "./features/geography";
import { GeoController } from "./features/geo-controller";
import { DatasetController } from "./features/datasets";
import { ManagementController } from "./features/management";
@ApiTags("Foundation")
@Controller()
class FoundationController {
  constructor(
    private readonly runtime: Runtime,
    private readonly access: Access,
  ) {}
  @Public() @Get("health") health() {
    return { status: "up" };
  }
  @Public() @Get("ready") async ready(
    @Res({ passthrough: true }) res: Response,
  ) {
    const checks = await this.runtime.readiness();
    const ready = Object.values(checks).every(Boolean);
    if (!ready) res.status(503);
    return { ready, checks };
  }
  @Public()
  @Post("development/session")
  @ApiHeader({ name: "x-development-key", required: true })
  @ApiBody({
    schema: {
      type: "object",
      additionalProperties: false,
      required: ["persona"],
      properties: {
        persona: { type: "string", enum: ["citizen", "corporator", "officer"] },
      },
    },
  })
  create(
    @Headers("x-development-key") key: string | undefined,
    @Body() body: unknown,
    @Req() req: CivicRequest,
  ) {
    this.access.checkDemoKey(key);
    if (!isDemoIdentity(body)) throw new BadRequestException();
    return this.access.create(body.persona, req.requestId);
  }
  @ApiBearerAuth() @Get("session") session(@Req() req: CivicRequest) {
    return req.session;
  }
  @ApiBearerAuth() @Delete("session") @HttpCode(200) async revoke(
    @Req() req: CivicRequest,
  ) {
    await this.access.revoke(req);
    return { revoked: true };
  }
  @ApiBearerAuth() @Get("directory/:wardId/:departmentId") async directory(
    @Param("wardId") ward: string,
    @Param("departmentId") department: string,
    @Req() req: CivicRequest,
  ) {
    if (!uuid.test(ward) || !uuid.test(department))
      throw new BadRequestException();
    const row = await this.access.directory(
      req.session.userId,
      ward,
      department,
    );
    if (!row) throw new ForbiddenException();
    return row;
  }
}
@Module({
  controllers: [
    FoundationController,
    CitizensController,
    GrievanceController,
    GeoController,
    DatasetController,
    ManagementController,
  ],
  providers: [
    Runtime,
    Access,
    LocalPhoneVerification,
    Grievances,
    Geography,
    { provide: APP_GUARD, useClass: SessionGuard },
  ],
})
export class AppModule {}
