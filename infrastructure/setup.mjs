import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
const path = new URL("../.env", import.meta.url);
const template = readFileSync(
  new URL("../.env.example", import.meta.url),
  "utf8",
);
const configured = template.replace(
  /=GENERATE_LOCALLY/g,
  () => "=" + randomBytes(32).toString("hex"),
);
try {
  writeFileSync(path, configured, { flag: "wx", mode: 0o600 });
  console.log("Created .env with local development credentials.");
} catch (error) {
  if (error.code !== "EEXIST") throw error;
  console.log("Using the existing .env.");
}
