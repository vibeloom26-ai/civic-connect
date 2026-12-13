import {
  Body,
  Controller,
  Get,
  Post,
  Param,
  Query,
  Req,
  Res,
} from "@nestjs/common";
import type { Response } from "express";
import type { CivicRequest } from "../access";
import { Grievances } from "./grievances";
import { id, page } from "./input";
@Controller()
export class GrievanceController {
  constructor(private readonly service: Grievances) {}
  @Get("catalog") catalog() {
    return this.service.catalog();
  }
  @Get("grievances") list(
    @Req() req: CivicRequest,
    @Query() query: Record<string, string | undefined>,
  ) {
    return this.service.list(req, query);
  }
  @Post("grievances") create(@Req() req: CivicRequest, @Body() body: unknown) {
    return this.service.create(req, body);
  }
  @Get("grievances/:caseId") detail(
    @Req() req: CivicRequest,
    @Param("caseId") caseId: string,
  ) {
    return this.service.detail(req, id(caseId));
  }
  @Post("grievances/:caseId/actions") action(
    @Req() req: CivicRequest,
    @Param("caseId") caseId: string,
    @Body() body: unknown,
  ) {
    return this.service.action(req, id(caseId), body);
  }
  @Get("media/:mediaId") async media(
    @Req() req: CivicRequest,
    @Param("mediaId") mediaId: string,
    @Res() res: Response,
  ) {
    const item = await this.service.media(req, id(mediaId));
    res.setHeader("Content-Type", item.mime);
    res.setHeader("Content-Disposition", "attachment");
    res.setHeader("Cache-Control", "private, no-store");
    res.send(item.bytes);
  }
  @Get("notifications") notifications(
    @Req() req: CivicRequest,
    @Query("limit") limit?: string,
  ) {
    return this.service.notifications(req, page(limit, 30, 100));
  }
  @Post("notifications/:id/read") read(
    @Req() req: CivicRequest,
    @Param("id") nid: string,
  ) {
    return this.service.readNotification(req, nid);
  }
}
