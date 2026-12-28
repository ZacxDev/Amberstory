// Keep the original loopback origin. Never store API, room or diagnostic traffic.
import { createServer, request } from "node:http";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { connect } from "node:net";
import { gamePolicy, staticFile } from "../../static-files.ts";

const host = "127.0.0.1",
  port = Number(process.env.PORT || 5174);
const upstream = {
  hostname: host,
  port: Number(process.env.AMBER_TUNNEL || 15174),
};
let last,
  builds = [];
function refresh() {
  const pointer = readFileSync("active.json", "utf8");
  if (last === pointer) return;
  const { current, previous } = JSON.parse(pointer);
  const releases = [];
  for (const dir of [current, previous]) {
    if (!dir || !/^release-[a-zA-Z0-9]{6}$/.test(dir)) continue;
    try {
      const { files } = JSON.parse(readFileSync(dir + "/release.json", "utf8"));
      releases.push({
        root: resolve(dir),
        paths: new Set(["/", "/release.json", ...files.map((f) => f.url)]),
      });
    } catch {
      /* Fall back to the previous complete directory. */
    }
  }
  if (!releases.length) throw Error("No local release");
  builds = releases;
  last = pointer;
}
const local = (req) =>
  req.headers.host === host + ":" + port ||
  req.headers.host === "localhost:" + port;
const server = createServer((req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  if (!local(req) || !req.url.startsWith("/") || req.url.startsWith("//"))
    return res.writeHead(403).end();
  const path = req.url.split("?")[0];
  if (path === "/healthz") return res.end("ok");
  if (
    path === "/game-events" ||
    path.startsWith("/api/") ||
    path === "/atlas" ||
    path.startsWith("/atlas/")
  ) {
    const out = request(
      { ...upstream, method: req.method, path: req.url, headers: req.headers },
      (incoming) => {
        res.writeHead(incoming.statusCode, incoming.headers);
        incoming.on("error", () => res.destroy()).pipe(res);
      },
    );
    out.setTimeout(30000, () => out.destroy());
    out.on("error", () => {
      if (res.headersSent) return res.destroy();
      res
        .writeHead(503, { "Content-Type": "application/json" })
        .end(JSON.stringify({ error: "Workstation offline" }));
    });
    res.on("close", () => out.destroy());
    req.pipe(out);
    return;
  }
  try {
    refresh();
  } catch {
    if (!builds.length) return res.writeHead(503).end();
  }
  const build = builds.find(
    (b, i) => (!i || path.startsWith("/assets/")) && b.paths.has(path),
  );
  if (!build) return res.writeHead(404).end();
  res.setHeader("Content-Security-Policy", gamePolicy);
  staticFile(build.root, path, req, res, false);
});
server.on("upgrade", (req, socket, head) => {
  if (!local(req) || !req.url.startsWith("/play?")) return socket.destroy();
  const peer = connect(upstream.port, host, () => {
    peer.write(
      [
        req.method + " " + req.url + " HTTP/1.1",
        ...Object.entries(req.headers).map(
          ([key, value]) => key + ": " + value,
        ),
        "",
        "",
      ].join("\r\n"),
    );
    if (head.length) peer.write(head);
    socket.pipe(peer).pipe(socket);
  });
  peer.on("error", () => socket.destroy()).on("close", () => socket.destroy());
  socket.on("error", () => peer.destroy()).on("close", () => peer.destroy());
});
refresh();
server.listen(port, host);
