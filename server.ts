import { localAtlas } from "./atlas-serve.ts";
import { loopback, worldService } from "./world-service.ts";
import { createServer } from "node:http";
import { gamePolicy, staticFile } from "./static-files.ts";
import { resolve } from "node:path";
import { recordEvents } from "./event-log.ts";
const prod = process.argv.includes("--production");
const vite = prod
  ? null
  : await (
      await import("vite")
    ).createServer({
      server: {
        middlewareMode: true,
        hmr: false,
        fs: {
          deny: [
            ".env",
            ".env.*",
            "*.{crt,pem}",
            "**/.git/**",
            "**/.diagnostics/**",
            "**/atlas-private/**",
            "**/.worlds/**",
            "**/*.sqlite*",
            "**/*.ndjson",
          ],
        },
        watch: { ignored: ["**/.diagnostics/**"] },
      },
    });
const root = resolve("dist");
const service = worldService(
  process.env.MAPLE_DB || resolve(".worlds", "worlds.sqlite"),
);
const atlas = localAtlas(resolve("."), (text) => console.log(text));
const server = createServer((req, res) => {
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Cache-Control", "no-store");
  if (prod) res.setHeader("Content-Security-Policy", gamePolicy);
  if (req.url === "/healthz") {
    res.end("ok");
    return;
  }
  if (/^\/atlas(\/|\?|$)/.test(req.url ?? "")) {
    atlas.handle(req, res, loopback(req)).then(
      (served) => served || res.writeHead(404).end(),
      () => res.destroy(),
    );
    return;
  }
  if (req.url?.startsWith("/api/")) {
    void service.api(req, res);
    return;
  }
  if ((req.url || "").includes(".worlds")) {
    res.writeHead(404);
    res.end();
    return;
  }
  if (req.url === "/game-events") {
    void recordEvents(req, res);
    return;
  }
  if (vite && !req.url?.startsWith("/campaign/")) return vite.middlewares(req, res);
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405);
    res.end();
    return;
  }
  let path: string;
  try {
    path = new URL(req.url || "/", "http://localhost").pathname;
  } catch {
    res.writeHead(400);
    res.end();
    return;
  }
  staticFile(root, path, req, res);
});
service.attach(server);
for (const signal of ["SIGTERM", "SIGINT"])
  process.once(signal, () => {
    service.shutdown();
    atlas.stop();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  });
server.listen(
  Number(process.env.PORT || 5173),
  process.env.HOST || "127.0.0.1",
);
// Test servers can turn this off. A visit to /atlas still checks.
if (process.env.ATLAS_WATCH !== "0") atlas.watch();
