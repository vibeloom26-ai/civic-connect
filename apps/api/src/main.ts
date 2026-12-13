import "reflect-metadata";
import { randomUUID } from "node:crypto";
import {
  Catch,
  HttpException,
  type ArgumentsHost,
  type ExceptionFilter,
} from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { SwaggerModule, DocumentBuilder } from "@nestjs/swagger";
import { map } from "rxjs";
import type { Response, NextFunction } from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { log } from "@vcc/config";
import type { CivicRequest } from "./access";
import { AppModule } from "./app";
import { Runtime } from "./runtime";
import { describeContracts } from "./contracts";
@Catch()
class Errors implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const http = host.switchToHttp(),
      req = http.getRequest<CivicRequest>(),
      res = http.getResponse<Response>();
    const status = error instanceof HttpException ? error.getStatus() : 500;
    if (status >= 500)
      log("request_error", { status, requestId: req.requestId });
    const codes: Record<number, string> = {
      400: "invalid_request",
      401: "unauthenticated",
      403: "forbidden",
      404: "not_found",
      413: "payload_too_large",
      429: "rate_limited",
    };
    res.status(status).json({
      error: { code: codes[status] ?? "server_error" },
      requestId: req.requestId,
    });
  }
}
export async function createApp() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: false,
    abortOnError: false,
    bodyParser: false,
  });
  const cfg = app.get(Runtime).config;
  app.useBodyParser("json", { limit: "6mb" });
  app.use((req: CivicRequest, res: Response, next: NextFunction) => {
    req.requestId = randomUUID();
    res.setHeader("X-Request-Id", req.requestId);
    res.setHeader("Cache-Control", "no-store");
    res.on("finish", () =>
      log("request", {
        requestId: req.requestId,
        method: req.method,
        status: res.statusCode,
      }),
    );
    next();
  });
  app.use(helmet());
  app.enableCors({
    origin: cfg.origins,
    methods: ["GET", "POST", "DELETE"],
    allowedHeaders: [
      "Authorization",
      "Content-Type",
      "x-development-key",
      "Idempotency-Key",
    ],
  });
  app.use(
    rateLimit({
      limit: 100,
      windowMs: 60000,
      standardHeaders: "draft-7",
      legacyHeaders: false,
      handler: (req, res) =>
        res.status(429).json({
          error: { code: "rate_limited" },
          requestId: (req as CivicRequest).requestId,
        }),
    }),
  );
  app.setGlobalPrefix("v1");
  app.useGlobalFilters(new Errors());
  app.useGlobalInterceptors({
    intercept: (ctx, next) =>
      next.handle().pipe(
        map((data) => ({
          data,
          requestId: ctx.switchToHttp().getRequest<CivicRequest>().requestId,
        })),
      ),
  });
  const spec = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle("Civic Connect foundation")
      .setVersion("1.0")
      .addBearerAuth()
      .build(),
  );
  describeContracts(spec);
  if (!cfg.devAuth) delete spec.paths["/v1/development/session"];
  SwaggerModule.setup("docs", app, spec, {
    ui: false,
    jsonDocumentUrl: "/openapi.json",
    raw: ["json"],
  });
  return app;
}
async function main() {
  const app = await createApp();
  app.enableShutdownHooks();
  const { port, host } = app.get(Runtime).config;
  await app.listen(port, host);
  log("api_listening", { port });
}
if (require.main === module)
  void main().catch(() => {
    log("api_start_failed");
    process.exitCode = 1;
  });
