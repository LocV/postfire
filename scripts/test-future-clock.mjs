import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const vitest = resolve(root, "node_modules/vitest/vitest.mjs");
const dates = ["2027-01-01", "2028-01-01"];
let failed = false;

for (const date of dates) {
  for (const pkg of ["packages/engine", "apps/web"]) {
    console.log("\n=== " + pkg + " with clock set to " + date + " ===");
    const result = spawnSync(process.execPath, [vitest, "run"], {
      cwd: resolve(root, pkg),
      env: { ...process.env, POSTFIRE_TEST_NOW: date },
      stdio: "inherit",
    });
    if (result.error) console.error(result.error);
    if (result.status !== 0) {
      failed = true;
      console.error("Failed: " + pkg + " at " + date);
    }
  }
}
process.exit(failed ? 1 : 0);
