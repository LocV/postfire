#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, extname, relative } from "node:path";

const distDir = join(process.cwd(), "apps/web/dist");

const FORBIDDEN_PATTERNS = [
  { name: "Firebase JS SDK", re: /firebase(app|auth|store|analytics|database|functions)|googleapis\.com\/identitytoolkit|firestore\.googleapis\.com/i },
  { name: "Third-party analytics/telemetry", re: /google-analytics\.com|googletagmanager\.com|segment\.io|mixpanel\.com|posthog\.com|sentry\.io|plausible\.io|amplitude\.com/i },
  { name: "External CDN / font URL", re: /https?:\/\/(fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com)/i },
  { name: "Runtime external fetch/XHR URL", re: /(?:fetch|XMLHttpRequest|sendBeacon|EventSource|WebSocket)\s*\(\s*['"`]https?:\/\//i },
];

const EXTERNAL_URL_RE = /https?:\/\/[a-zA-Z0-9._-]+(?::\d+)?[^'"`\s)<>\\]*/g;
const ALLOWED_NAMESPACE_PREFIXES = [
  "http://www.w3.org/",
  "https://www.w3.org/",
  "http://xml.org/",
  "https://reactjs.org/docs/error-decoder",
  "https://react.dev/errors",
];

// Exact allowlists for canonical / Open Graph metadata on the landing and Learn more pages only
const ALLOWED_OWN_ORIGIN_META_TAGS = [
  /<link\s+rel="canonical"\s+href="https:\/\/postfire\.app\/"\s*\/?>/g,
  /<meta\s+property="og:url"\s+content="https:\/\/postfire\.app\/"\s*\/?>/g,
  /<meta\s+property="og:image"\s+content="https:\/\/postfire\.app\/og-image\.png"\s*\/?>/g,
];

const ALLOWED_META_BY_FILE = {
  "index.html": ALLOWED_OWN_ORIGIN_META_TAGS,
  "learn/index.html": [
    /<link\s+rel="canonical"\s+href="https:\/\/postfire\.app\/learn\/"\s*\/?>/g,
    /<meta\s+property="og:url"\s+content="https:\/\/postfire\.app\/learn\/"\s*\/?>/g,
    /<meta\s+property="og:image"\s+content="https:\/\/postfire\.app\/og-image\.png"\s*\/?>/g,
  ],
};

export function scanContent(relPath, content) {
  const violations = [];
  for (const { name, re } of FORBIDDEN_PATTERNS) {
    const m = content.match(re);
    if (m) violations.push({ file: relPath, rule: name, match: m[0] });
  }
  let sanitized = content;
  if (Object.hasOwn(ALLOWED_META_BY_FILE, relPath)) {
    for (const tagRe of ALLOWED_META_BY_FILE[relPath]) {
      sanitized = sanitized.replace(tagRe, "");
    }
  }
  const urls = sanitized.match(EXTERNAL_URL_RE) || [];
  for (const u of urls) {
    if (ALLOWED_NAMESPACE_PREFIXES.some((p) => u.startsWith(p))) continue;
    violations.push({ file: relPath, rule: "Unexpected external URL", match: u });
  }
  return violations;
}

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

if (process.argv[1] && process.argv[1].endsWith("verify-privacy.mjs")) {
  // Self-check: prove that a foreign URL in canonical or og:image fails
  const foreignCanonical = scanContent("index.html", '<link rel="canonical" href="https://evil.example.com/" />');
  const foreignOg = scanContent("index.html", '<meta property="og:image" content="https://cdn.example.com/og-image.png" />');
  const ownOriginInJs = scanContent("assets/app.js", 'const u = "https://postfire.app/";');
  if (foreignCanonical.length === 0 || foreignOg.length === 0 || ownOriginInJs.length === 0) {
    console.error("PRIVACY SELF-CHECK FAILED: allowlist is too permissive.");
    process.exit(1);
  }

  const requiredFiles = ["index.html", "learn/index.html", "app/index.html", "landing.js"];
  const missing = requiredFiles.filter((f) => !existsSync(join(distDir, f)));
  if (missing.length > 0) {
    console.error("PRIVACY VERIFICATION FAILED: missing required build outputs:", missing.join(", "));
    process.exit(1);
  }

  const files = walk(distDir);
  const violations = [];

  for (const file of files) {
    const ext = extname(file).toLowerCase();
    if (![".html", ".js", ".mjs", ".css", ".json", ".svg"].includes(ext)) continue;
    const relPath = relative(distDir, file).replace(/\\/g, "/");
    const content = readFileSync(file, "utf8");
    violations.push(...scanContent(relPath, content));
  }

  if (violations.length > 0) {
    console.error("PRIVACY VERIFICATION FAILED (" + violations.length + " violations):");
    for (const v of violations) {
      console.error("  - [" + v.rule + "] " + v.file + ": " + v.match);
    }
    process.exit(1);
  }

  console.log(
    "PRIVACY VERIFICATION PASSED: " +
      files.length +
      " built files scanned, 0 violations (own-origin canonical/OG allowlist verified; foreign URL self-check passed)."
  );
}
