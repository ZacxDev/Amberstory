// Serves the Mechanics Atlas beside the game at /atlas and keeps it current.
// The Atlas is built from source, which takes minutes, so a stale copy is shown
// with a notice while a new one is built in the background.
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { setPriority } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { atlasSections } from "./atlas-sections.ts";
import { desk } from "./atlas-desk.ts";
import { claimPage } from "./tangent-links.ts";

export const publishedAtlas =
  "https://github.com/ZacxDev/Amberstory/releases/latest/download/Amberstory-Atlas.html";
type State = "current" | "building" | "stale" | "failed";
export type Build = (done: (error?: string) => void) => () => void;
type Options = {
  root: string;
  // The source as it is now. Undefined when this copy has no Atlas tools.
  source?: () => Promise<string>;
  build?: Build;
  discuss?: string;
  // The Tangent web app, where each claim is reviewed (TANGENT_WEB_URL).
  tangent?: string;
  desk?: ReturnType<typeof desk>;
  log?: (text: string) => void;
};

const policy =
  "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'";
// Runs only in the served copy. The downloaded Atlas never contacts a server.
const watcher = `(()=>{const bar=document.createElement("div");bar.id="atlas-served";bar.setAttribute("role","status");
bar.style.cssText="position:fixed;right:12px;bottom:12px;z-index:50;padding:8px 12px;border-radius:8px;background:#3f2a1c;color:#fff6e3;font:600 14px system-ui;box-shadow:0 2px 8px #0006";
bar.hidden=true;addEventListener("DOMContentLoaded",()=>document.body.append(bar));let shown;
const say=(text,reload)=>{bar.hidden=!text;bar.textContent=text;if(reload){const b=document.createElement("button");b.textContent="Reload";b.style.marginLeft="8px";b.onclick=()=>location.reload();bar.append(b)}};
const poll=async()=>{let wait=60000;try{const s=await(await fetch("/atlas/status")).json();shown??=s.page;
if(s.page!==shown)say("A newer Atlas is ready.",true);
else if(s.state==="building"||s.state==="stale"){say("The game has changed. Updating the Atlas…");wait=5000}
else say(s.state==="failed"?"The Atlas could not be updated. This is the last good copy.":"");
}catch{say("The game server has stopped.")}setTimeout(poll,wait)};poll()})()`;
const waiting = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="refresh" content="5"><title>Amberstory Atlas</title><body style="font:16px system-ui;max-width:36rem;margin:20vh auto;padding:0 1rem"><h1>NOTICE</h1><p>DETAIL</p><p><a href="${publishedAtlas}">Download the last published Atlas</a></p></body></html>`;

// Only a complete https address with a place for the claim is ever linked.
export function discussUrl(text = "") {
  const url = text.trim();
  return /^https:\/\/[^\s"'<>\\]+$/.test(url) && url.split("{id}").length === 2 ? url : "";
}

export function atlasServer({ root, source, build, discuss = "", tangent = "", desk, log = () => {} }: Options) {
  const page = join(root, "atlas-output", "index.html");
  const data = join(root, "atlas-output", "mechanics.json");
  const link = discussUrl(discuss);
  let running: (() => void) | undefined, failed = "", seen = "";
  // reviews: each claim's page on Tangent, for the built copy's claims.
  let made = { at: 0, hash: "", reviews: {} as Record<string, string> };
  const built = () => {
    const at = statSync(data, { throwIfNoEntry: false })?.mtimeMs ?? 0;
    if (at !== made.at) {
      try {
        const { sourceHash, generatorHash, claims } = JSON.parse(readFileSync(data, "utf8"));
        const reviews = Object.fromEntries((Array.isArray(claims) ? claims : [])
          .map((c: { id?: unknown }) => [String(c?.id), claimPage(String(c?.id), tangent)])
          .filter(([, url]) => url));
        made = { at, hash: at && existsSync(page) ? sourceHash + generatorHash : "", reviews };
      } catch {
        made = { at, hash: "", reviews: {} };
      }
    }
    return made.hash;
  };
  // Start a build once the source has settled. Someone may be mid-edit.
  async function check(now = false): Promise<State> {
    if (running) return "building";
    if (!source || !build) return "current";
    const hash = await source();
    if (running) return "building";
    if (hash === built()) {
      failed = "";
      return "current";
    }
    if (failed === hash) return "failed";
    const settled = seen === hash;
    seen = hash;
    if (!settled && !now) return "stale";
    log("Updating the Atlas");
    let over = false;
    const stop = build((error) => {
      over = true;
      running = undefined;
      if (error) failed = hash;
      log(error ? "Atlas update failed · " + error : "Atlas updated");
    });
    if (!over) running = stop;
    return over ? (failed ? "failed" : "current") : "building";
  }
  let cached: { time: number; report: ReturnType<typeof atlasSections> } | undefined;
  function report() {
    const time = statSync(page).mtimeMs;
    if (cached?.time !== time)
      cached = { time, report: atlasSections(readFileSync(page, "utf8")) };
    return cached.report;
  }
  const send = (res: ServerResponse, type: string, body: string) => {
    res.setHeader("Content-Type", type + "; charset=utf-8");
    res.end(body);
  };
  async function handle(req: IncomingMessage, res: ServerResponse, own: boolean) {
    if (await desk?.handle(req, res, own)) return true;
    const path = (req.url ?? "").split("?")[0].replace(/\/$/, "");
    const image = /^\/atlas\/art\/[a-f0-9]{64}\.webp$/.test(path);
    const section = /^\/atlas\/section\/[a-f0-9]{64}$/.test(path);
    const index = path === "/atlas/index.json";
    if (!image && !index && !section && path !== "/atlas" && path !== "/atlas/status" && path !== "/atlas/public.html") return false;
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405).end();
      return true;
    }
    if (image) {
      const bytes = built() && report().images.get(path);
      if (!bytes) { res.writeHead(404).end(); return true; }
      res.setHeader("Content-Type", "image/webp");
      res.setHeader("Cache-Control", "public,max-age=31536000,immutable");
      res.end(bytes);
      return true;
    }
    if (index || section) {
      const part = built() && report().parts.get(path);
      if (!part) { res.writeHead(404).end(); return true; }
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Cache-Control", section ? "public,max-age=31536000,immutable" : "private,no-cache");
      res.setHeader("Vary", "Accept-Encoding");
      if (index) {
        const tag = 'W/"' + built() + '"';
        res.setHeader("ETag", tag);
        if (req.headers["if-none-match"] === tag) { res.writeHead(304).end(); return true; }
      }
      const gzip = /\bgzip\b/.test(req.headers["accept-encoding"] ?? "");
      if (gzip) res.setHeader("Content-Encoding", "gzip");
      res.end(gzip ? part.gzip : part.raw);
      return true;
    }
    // Offline copies must never include the local desk, links or activity.
    if (path === "/atlas/public.html") {
      if (!built()) res.writeHead(503).end();
      else {
        res.setHeader("Content-Security-Policy", policy + "; frame-ancestors 'none'");
        send(res, "text/html", readFileSync(page, "utf8"));
      }
      return true;
    }
    // Visitors never start work here, and a copy without the tools has none.
    const state = own ? await check(!built()) : "current";
    if (path === "/atlas/status") {
      send(res, "application/json", JSON.stringify({ state, page: built().slice(0, 12) }));
      return true;
    }
    if (!built() && (!own || !source)) {
      res.writeHead(302, { Location: publishedAtlas }).end();
      return true;
    }
    res.setHeader("Content-Security-Policy", policy + "; frame-ancestors 'none'");
    if (!built()) {
      const bad = state === "failed";
      send(res, "text/html", waiting
        .replace("NOTICE", bad ? "The Atlas could not be built" : "Building the Atlas")
        .replace("DETAIL", bad ? "See the game server’s output." : "This takes a few minutes. The page opens by itself."));
      return true;
    }
    const extra = !own ? "" :
      (desk ? `<script>globalThis.atlasDesk={chat:${desk.chat}}</script>` : "") +
      (link ? `<script>globalThis.atlasDiscuss=${JSON.stringify(link)}</script>` : "") +
      (Object.keys(made.reviews).length
        ? `<script>globalThis.atlasTangent=${JSON.stringify(made.reviews).replace(/</g, "\\u003c")}</script>` : "") +
      `<script>${watcher}</script>`;
    send(res, "text/html", report().html.replace(
      /<meta http-equiv="Content-Security-Policy" content="[^"]*">/,
      () => `<meta http-equiv="Content-Security-Policy" content="${policy}">` + extra));
    return true;
  }
  let timer: NodeJS.Timeout | undefined;
  return {
    handle,
    check,
    // Follow the source while the game runs.
    watch(every = 60_000) {
      const look = () => void check().catch((e) => log(String(e)));
      look();
      timer = setInterval(look, every);
      timer.unref();
    },
    stop() {
      clearInterval(timer);
      running?.();
    },
  };
}

// The real thing: hash the same files the Atlas does, and run its own command.
export function localAtlas(root: string, log: (text: string) => void) {
  const tools = join(root, "atlas-tools", "cli.mjs");
  const saved = join(root, "atlas-private", "discuss-url");
  const discuss = process.env.ATLAS_DISCUSS_URL ??
    (existsSync(saved) ? readFileSync(saved, "utf8") : "");
  if (!existsSync(tools)) return atlasServer({ root, log });
  const history = import(/* @vite-ignore */ pathToFileURL(join(root, "atlas-tools", "history.mjs")).href);
  return atlasServer({
    root, log, discuss, tangent: process.env.TANGENT_WEB_URL, desk: desk(root),
    source: async () => (await history).atlasSource(),
    build: (done) => {
      let error = "", child: ChildProcess;
      child = spawn(process.execPath, ["--import", "tsx", tools, "build"], {
        cwd: root, stdio: ["ignore", "ignore", "pipe"],
      });
      child.stderr!.on("data", (part) => (error = (error + part).slice(-600)));
      child.on("error", (e) => (error = String(e)));
      child.on("close", (code) => done(code ? error.trim() || "exit " + code : undefined));
      // Give way to the game.
      try { setPriority(child.pid!, 10); } catch {}
      return () => child.kill();
    },
  });
}
