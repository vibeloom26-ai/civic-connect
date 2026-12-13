import type { OpenAPIObject, SchemaObject } from "@nestjs/swagger";
const string: SchemaObject = { type: "string" },
  flag: SchemaObject = { type: "boolean" },
  id: SchemaObject = { type: "string", format: "uuid" },
  instant: SchemaObject = { type: "string", format: "date-time" };
function object(properties: Record<string, SchemaObject>): SchemaObject {
  return { type: "object", required: Object.keys(properties), properties };
}
const checks = object({ database: flag, redis: flag, storage: flag });
const ready = object({ ready: flag, checks });
const error = object({ error: object({ code: string }), requestId: id });
function response(description: string, schema: SchemaObject) {
  return { description, content: { "application/json": { schema } } };
}
function result(schema: SchemaObject) {
  return object({ data: schema, requestId: id });
}
export function describeContracts(doc: OpenAPIObject) {
  const contracts: [
    string,
    "get" | "post" | "delete",
    number,
    SchemaObject,
    string,
  ][] = [
    [
      "/v1/health",
      "get",
      200,
      object({ status: { type: "string", enum: ["up"] } }),
      "API is serving HTTP",
    ],
    [
      "/v1/ready",
      "get",
      200,
      ready,
      "All three local dependencies are available",
    ],
    [
      "/v1/development/session",
      "post",
      201,
      object({ token: string, expiresAt: instant }),
      "Issue a short-lived synthetic session",
    ],
    [
      "/v1/session",
      "get",
      200,
      object({
        userId: id,
        expiresAt: instant,
        roles: { type: "array", items: string },
      }),
      "Current session",
    ],
    [
      "/v1/session",
      "delete",
      200,
      object({ revoked: flag }),
      "Revoke current session",
    ],
    [
      "/v1/directory/{wardId}/{departmentId}",
      "get",
      200,
      object({ ward: string, department: string, synthetic: flag }),
      "Directory labels within the current assignment",
    ],
  ];
  for (const [path, method, status, schema, title] of contracts) {
    const op = doc.paths[path]?.[method];
    if (!op) throw new Error("Missing documented route " + path);
    op.summary = title;
    op.responses[status] = response(title, result(schema));
    op.responses.default = response("Error with request identifier", error);
    if (path === "/v1/ready")
      op.responses[503] = response(
        "A dependency is unavailable",
        result(ready),
      );
  }
}
