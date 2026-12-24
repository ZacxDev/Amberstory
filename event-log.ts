import { mkdirSync, statSync, renameSync, appendFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
const directory = ".diagnostics",
  file = directory + "/game.ndjson";
const numeric = new Set(
  "at tick x y player zoom width height node hits tx ty cx cy line column depth".split(
    " ",
  ),
);
const text = new Set("session event zone mode target result op".split(" "));
const limit = 2 * 1024 * 1024;
export function formatEvent(event: unknown) {
  if (
    !event ||
    typeof event !== "object" ||
    !("event" in event) ||
    !("session" in event)
  )
    return "";
  const fields: Record<string, string | number> = {};
  for (const [key, val] of Object.entries(event)) {
    if (numeric.has(key) && typeof val === "number" && Number.isFinite(val))
      fields[key] = val;
    if (text.has(key) && typeof val === "string")
      fields[key] = val.slice(0, key === "result" ? 100 : 32);
  }
  if (!fields.event || !fields.session) return "";
  return JSON.stringify({ time: new Date().toISOString(), ...fields }) + "\n";
}
export async function recordEvents(req: IncomingMessage, res: ServerResponse) {
  const address = req.socket.remoteAddress;
  const host = req.headers.host;
  if (
    !address ||
    !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(address) ||
    !host ||
    !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) ||
    req.headers.origin !== "http://" + host ||
    req.method !== "POST" ||
    req.headers["content-type"] !== "application/json"
  ) {
    res.writeHead(403).end();
    return;
  }
  try {
    let body = "";
    req.setEncoding("utf8");
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 16384) {
        res.writeHead(413).end();
        return;
      }
    }
    const batch = JSON.parse(body);
    if (!Array.isArray(batch) || batch.length > 24) {
      res.writeHead(400).end();
      return;
    }
    const lines = batch.map(formatEvent).join("");
    if (lines) {
      mkdirSync(directory, { recursive: true, mode: 0o700 });
      if (
        (statSync(file, { throwIfNoEntry: false })?.size ?? 0) +
          Buffer.byteLength(lines) >
        limit
      )
        renameSync(file, directory + "/previous.ndjson");
      appendFileSync(file, lines, { mode: 0o600 });
    }
    res.writeHead(204).end();
  } catch (e) {
    res.writeHead(e instanceof SyntaxError ? 400 : 500).end();
  }
}
