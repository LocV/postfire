import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";

function readTaxMetaFromEngine(): { version: string; verifiedFormatted: string } {
  try {
    const src = readFileSync(resolve(__dirname, "../../packages/engine/src/taxParams.ts"), "utf8");
    const verMatch = src.match(/TAX_PARAMS_VERSION\s*=\s*"([^"]+)"/);
    const dateMatch = src.match(/verifiedDate:\s*"(\d{4}-\d{2}-\d{2})"/);
    const version = verMatch ? verMatch[1] : "2027.01.0";
    let verifiedFormatted = "December 28, 2026";
    if (dateMatch) {
      const [y, m, d] = dateMatch[1].split("-").map(Number);
      const dt = new Date(Date.UTC(y, m - 1, d));
      verifiedFormatted = dt.toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      });
    }
    return { version, verifiedFormatted };
  } catch {
    return { version: "2027.01.0", verifiedFormatted: "December 28, 2026" };
  }
}

function postfireMpaPlugin(): Plugin {
  const { version, verifiedFormatted } = readTaxMetaFromEngine();
  const redirectApp = (req: { url?: string }, res: { statusCode: number; setHeader: (k: string, v: string) => void; end: () => void }, next: () => void) => {
    const url = req.url || "";
    if (url === "/app" || url.startsWith("/app?")) {
      const qs = url.slice(4);
      res.statusCode = 301;
      res.setHeader("Location", "/app/" + qs);
      res.end();
      return;
    }
    next();
  };

  return {
    name: "postfire-mpa",
    configureServer(server) {
      server.middlewares.use(redirectApp);
    },
    configurePreviewServer(server) {
      server.middlewares.use(redirectApp);
    },
    transformIndexHtml(html) {
      return html
        .replace(/(<span\s+data-tax="version">)[^<]*(<\/span>)/g, "$1" + version + "$2")
        .replace(/(<span\s+data-tax="verified">)[^<]*(<\/span>)/g, "$1" + verifiedFormatted + "$2");
    },
  };
}

export default defineConfig({
  base: "/",
  plugins: [react(), postfireMpaPlugin()],
  worker: {
    format: "es",
  },
  appType: "mpa",
  build: {
    outDir: "dist",
    sourcemap: false,
    target: "es2022",
    rollupOptions: {
      input: {
        landing: resolve(__dirname, "index.html"),
        learn: resolve(__dirname, "learn/index.html"),
        app: resolve(__dirname, "app/index.html"),
      },
    },
  },
});
