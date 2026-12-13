import { spawnSync } from "node:child_process";
const task = process.argv[2];
if (!["build", "typecheck", "libs"].includes(task))
  throw new Error("Unknown workspace task");
const manager = process.env.npm_execpath;
if (!manager) throw new Error("Run this command through pnpm");
const args =
  process.platform === "win32"
    ? [
        ...(task === "libs" ? ["--filter", "./packages/*"] : ["-r"]),
        "--workspace-concurrency=2",
        "run",
        task === "libs" ? "build" : task,
      ]
    : [
        "exec",
        "turbo",
        "run",
        task === "libs" ? "build" : task,
        ...(task === "libs" ? ["--filter=./packages/*"] : []),
      ];
const result = spawnSync(process.execPath, [manager, ...args], {
  stdio: "inherit",
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
