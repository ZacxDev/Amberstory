// The workstation, container and optional laptop mirror serve the same release.
import { createReadStream, statSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extname, resolve, sep } from "node:path";
import { pipeline } from "node:stream";
import { constants, createBrotliCompress, createGzip } from "node:zlib";

export const gamePolicy =
  "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; script-src 'self' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; worker-src 'self' blob:; connect-src 'self' ws://127.0.0.1:* ws://localhost:*";

const types: Record<string, string> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".css": "text/css",
  ".webp": "image/webp",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".wav": "audio/wav",
  ".woff2": "font/woff2",
};

export function staticFile(
  root: string,
  path: string,
  req: IncomingMessage,
  res: ServerResponse,
  compress = true,
) {
  if (req.method !== "GET" && req.method !== "HEAD")
    return res.writeHead(405).end();
  const file = resolve(root, "." + (path === "/" ? "/index.html" : path));
  const info =
    file.startsWith(root + sep) && statSync(file, { throwIfNoEntry: false });
  if (!info || !info.isFile()) return res.writeHead(404).end();
  const ext = extname(file);
  res.setHeader("Content-Type", types[ext] || "application/octet-stream");
  if (path.startsWith("/assets/"))
    res.setHeader("Cache-Control", "public,max-age=31536000,immutable");
  else if (path.startsWith("/art/"))
    res.setHeader("Cache-Control", "public,max-age=3600");
  else res.setHeader("Cache-Control", "no-store");

  // Compress text on direct connections too. Avoid re-encoding images and fonts.
  let encoding = "";
  if (
    compress &&
    info.size > 1024 &&
    [".js", ".json", ".css", ".html"].includes(ext)
  ) {
    res.setHeader("Vary", "Accept-Encoding");
    const accepts = (req.headers["accept-encoding"] || "")
      .split(",")
      .map((token) => token.trim());
    encoding = ["br", "gzip"].find((name) => accepts.includes(name)) ?? "";
  }
  if (encoding) res.setHeader("Content-Encoding", encoding);
  else res.setHeader("Content-Length", info.size);
  if (req.method === "HEAD") return res.end();
  const input = createReadStream(file);
  const done = (error: Error | null) => {
    if (error) res.destroy();
  };
  if (encoding)
    pipeline(
      input,
      encoding === "br"
        ? createBrotliCompress({
            params: { [constants.BROTLI_PARAM_QUALITY]: 4 },
          })
        : createGzip(),
      res,
      done,
    );
  else pipeline(input, res, done);
}
