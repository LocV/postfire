import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { runInNewContext } from "node:vm";

const root = resolve(__dirname, "../../../../..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const GA_RE = /googletagmanager|google-analytics|analytics\.google\.com|public-analytics\.js|G-ZQW61NG0T9/i;

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

function runBootstrap(url: string, referrer = "") {
  const u = new URL(url);
  const scripts: { async?: boolean; src?: string }[] = [];
  const window = {
    location: { origin: u.origin, pathname: u.pathname, search: u.search, hash: u.hash, href: u.href },
    dataLayer: undefined as unknown as unknown[][],
  };
  const history = {
    state: null,
    replaceState: (_state: unknown, _title: string, next: string) => {
      const cleaned = new URL(next, u.origin);
      window.location.search = cleaned.search;
      window.location.hash = cleaned.hash;
      window.location.href = cleaned.href;
    },
  };
  const document = {
    referrer,
    createElement: () => ({}),
    head: { appendChild: (el: { async?: boolean; src?: string }) => scripts.push(el) },
  };
  runInNewContext(read("apps/web/public/public-analytics.js"), { window: Object.assign(window, { history }), document, URL });
  const calls = Array.from(window.dataLayer ?? [], (c) => Array.from(c as ArrayLike<unknown>));
  return { calls, scripts, finalUrl: window.location.href };
}

async function privacy() {
  const file = join(root, "scripts/verify-privacy.mjs");
  return (await import(/* @vite-ignore */ pathToFileURL(file).href)) as {
    scanContent: (p: string, c: string) => { rule: string; match: string }[];
  };
}

describe("GA4 public page-view counting", () => {
  it("loads only on the landing and learn pages, never on /app/", () => {
    for (const p of ["apps/web/index.html", "apps/web/learn/index.html"]) {
      const html = read(p);
      expect(html).toContain('<script src="/public-analytics.js" defer></script>');
      // No inline scripts, because the CSP disallows them.
      for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
        if (/analytics|gtag|dataLayer/.test(m[0])) expect(m[1]).toMatch(/\bsrc=/);
        expect(m[2]).not.toMatch(/gtag|dataLayer/);
      }
    }
    expect(read("apps/web/app/index.html")).not.toMatch(GA_RE);
    expect(read("apps/web/public/landing.js")).not.toMatch(GA_RE);
    for (const p of walk(join(root, "apps/web/src"))) {
      if (p.endsWith("publicAnalytics.test.ts")) continue;
      expect(readFileSync(p, "utf8"), p).not.toMatch(GA_RE);
    }
    const distApp = join(root, "apps/web/dist/app/index.html");
    if (existsSync(distApp)) {
      const appFiles = [distApp, ...walk(join(root, "apps/web/dist/assets"))];
      for (const p of appFiles) expect(readFileSync(p, "utf8"), p).not.toMatch(GA_RE);
    }
    const onApp = runBootstrap("https://postfire.app/app/?start=sample");
    expect(onApp.calls).toEqual([]);
    expect(onApp.scripts).toEqual([]);
  });

  it("configures page views only, without Google signals, ad personalization, or URL data", () => {
    for (const path of ["/", "/learn/"]) {
      const { calls, scripts, finalUrl } = runBootstrap(
        "https://postfire.app" + path + "?secret=123#private",
        "https://postfire.app/app/?start=sample#plan"
      );
      expect(scripts).toEqual([
        { async: true, src: "https://www.googletagmanager.com/gtag/js?id=G-ZQW61NG0T9" },
      ]);
      expect(calls.map((c) => c[0])).toEqual(["set", "js", "config"]);
      expect(calls[0]).toEqual([
        "set",
        { allow_google_signals: false, allow_ad_personalization_signals: false },
      ]);
      expect(finalUrl).toBe("https://postfire.app" + path + "#private");
      expect(calls[2]).toEqual([
        "config",
        "G-ZQW61NG0T9",
        {
          allow_google_signals: false,
          allow_ad_personalization_signals: false,
          page_location: "https://postfire.app" + path,
          page_referrer: "https://postfire.app/app/",
        },
      ]);
    }
    const js = read("apps/web/public/public-analytics.js");
    expect(js).not.toMatch(/user_id|firebase|initializeApp|apiKey|gtag\(\s*["']event/);
  });

  it("relaxes CSP only for the public pages and keeps /app/ strict", () => {
    const firebase = JSON.parse(read("firebase.json")) as {
      hosting: { headers: { source?: string; regex?: string; headers: { key: string; value: string }[] }[] };
    };
    const cspFor = (path: string) => {
      let value = "";
      for (const rule of firebase.hosting.headers) {
        const csp = rule.headers.find((h) => h.key === "Content-Security-Policy");
        if (!csp) continue;
        const matches = rule.source === "**" || (rule.regex ? new RegExp(rule.regex).test(path) : rule.source === path);
        if (matches) value = csp.value;
      }
      return value;
    };
    for (const p of ["/", "/index.html", "/learn", "/learn/", "/learn/index.html"]) {
      const csp = cspFor(p);
      expect(csp).toContain("script-src 'self' https://www.googletagmanager.com;");
      expect(csp).toContain(
        "connect-src https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com;"
      );
      expect(csp).not.toMatch(/script-src[^;]*unsafe-(inline|eval)/);
    }
    for (const p of ["/app", "/app/", "/app/index.html", "/app/anything", "/assets/app.js", "/landing.js", "/learner/"]) {
      const csp = cspFor(p);
      expect(csp).toContain("script-src 'self';");
      expect(csp).toContain("connect-src 'none';");
      expect(csp).not.toMatch(/google/i);
    }
  });

  it("privacy check allows only the listed Google origins on public pages", async () => {
    const { scanContent } = await privacy();
    const allowed = [
      "https://www.googletagmanager.com/gtag/js?id=G-ZQW61NG0T9",
      "https://region1.google-analytics.com/g/collect",
      "https://region1.analytics.google.com/g/collect",
    ];
    for (const url of allowed) {
      for (const p of ["index.html", "learn/index.html", "public-analytics.js"]) {
        expect(scanContent(p, '<script src="' + url + '"></script>'), p + " " + url).toEqual([]);
      }
      for (const p of ["app/index.html", "assets/app.js", "assets/engine.worker.js", "landing.js"]) {
        expect(scanContent(p, '<script src="' + url + '"></script>').length, p + " " + url).toBeGreaterThan(0);
      }
    }
    const denied = [
      "https://evil.example.com/script.js",
      "https://www.googletagmanager.com.evil.example.com/gtag.js",
      "https://evilgoogletagmanager.com/gtag.js",
      "https://doubleclick.net/x",
      "https://stats.g.doubleclick.net/x",
      "https://www.google.com/x",
      "http://www.googletagmanager.com/gtag/js",
      "https://www.googletagmanager.com:8443/gtag/js",
      "//www.googletagmanager.com/gtag/js",
      "https://www.googletagmanager.com/gtag/js https://api.segment.io/v1",
    ];
    for (const url of denied) {
      expect(scanContent("index.html", url).length, url).toBeGreaterThan(0);
    }
    expect(scanContent("app/index.html", "googletagmanager").length).toBeGreaterThan(0);
    expect(scanContent("index.html", "firebaseapp").length).toBeGreaterThan(0);
  });
});
