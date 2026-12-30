// Fails if two source files differ only by letter case (breaks on macOS/Windows case-insensitive filesystems).
import { readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
const root = new URL("..", import.meta.url).pathname;
const skip = new Set(["node_modules", "dist", ".git", "coverage"]);
const seen = new Map();
const clashes = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (skip.has(name)) continue;
    const p = join(dir, name);
    const rel = relative(root, p);
    const key = rel.toLowerCase();
    // Also catch module specifiers that collide when extensions are dropped (foo.ts vs Foo.tsx).
    const modKey = key.replace(/\.(m?[jt]sx?)$/, "");
    for (const k of new Set([key, modKey])) {
      if (seen.has(k) && seen.get(k) !== rel) clashes.push(`${seen.get(k)}  <->  ${rel}`);
      else seen.set(k, rel);
    }
    if (statSync(p).isDirectory()) walk(p);
  }
}
for (const d of ["apps", "packages", "scripts"]) walk(join(root, d));
if (clashes.length) {
  console.error("CASE COLLISION CHECK FAILED:\n" + clashes.join("\n"));
  process.exit(1);
}
console.log("CASE COLLISION CHECK PASSED: no file paths differ only by case.");
