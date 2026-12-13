export function port(value: string | undefined, name: string): number {
  if (
    !value ||
    !/^\d+$/.test(value) ||
    Number(value) < 1 ||
    Number(value) > 65535
  )
    throw new Error("Invalid " + name);
  return Number(value);
}
export function httpUrl(value: string, name: string): URL {
  const url = new URL(value);
  if (
    !["https:", "http:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw new Error("Invalid " + name);
  return url;
}
export const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function isDemoIdentity(input: unknown): input is {
  persona:
    | "citizen"
    | "corporator"
    | "officer"
    | "manager"
    | "technician"
    | "backup"
    | "coordinator"
    | "clerk";
} {
  return (
    typeof input === "object" &&
    input !== null &&
    Object.keys(input).length === 1 &&
    "persona" in input &&
    typeof input.persona === "string" &&
    [
      "citizen",
      "corporator",
      "officer",
      "manager",
      "technician",
      "backup",
      "coordinator",
      "clerk",
    ].includes(input.persona)
  );
}
