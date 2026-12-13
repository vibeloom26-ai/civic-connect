import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const tsc = resolve(root, "node_modules", "typescript", "bin", "tsc");
for (const name of ["shared-types", "design-tokens", "api-client"]) {
  execFileSync(
    process.execPath,
    [tsc, "-p", resolve(root, "packages", name, "tsconfig.json")],
    {
      stdio: "inherit",
    },
  );
}
