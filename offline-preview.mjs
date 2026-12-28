// node --import tsx offline-preview.mjs
// A tiny synthetic release lets us exercise interruption, update and rollback
// without changing a single file in the running game or its browser profile.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { stripTypeScriptTypes } from "node:module";
import { release } from "./scripts/release.mjs";
import { staticFile, gamePolicy } from "./static-files.ts";

const dir = mkdtempSync(join(tmpdir(), "amberstory-offline-"));
const write = (file, text) => writeFileSync(join(dir, file), text);
for (const folder of ["art", "campaign", "assets"])
  mkdirSync(join(dir, folder));
write("art/cat.webp", readFileSync("public/art/cat.webp"));
write("campaign/index.json", '["before"]');
write("assets/wardrobe-x.json", '{"ready":true}');
write(
  "assets/client.js",
  stripTypeScriptTypes(
    readFileSync("offline.ts", "utf8").replace("import.meta.env.PROD", "true"),
  ) +
    `
  const panel=document.querySelector("dialog");
  panel.innerHTML=downloadPanel();
  bindDownloads(panel);
  dispatchEvent(new Event("amberstory:playable"));
`,
);
function build(n) {
  write(
    "index.html",
    `<!doctype html><html><head><title>Release ${n}</title></head><body><dialog open></dialog><script type="module" src="/assets/client.js"></script></body></html>`,
  );
  write("art/area.webp", "area-" + n);
  const result = release(dir);
  const all = readdirSync(dir, { recursive: true, withFileTypes: true }).filter(
    (f) =>
      f.isFile() && f.name !== "release.json" && !f.name.startsWith("shell-"),
  );
  assert.equal(result.files.length, all.length + 1);
  return result.version;
}
const first = build(1);
let disrupted = false,
  offline = false;
const downloads = [];
const server = createServer((req, res) => {
  res.setHeader("Content-Security-Policy", gamePolicy);
  const path = new URL(req.url, "http://localhost").pathname;
  downloads.push(path);
  if (path === "/legacy.js") {
    res.setHeader("Content-Type", "text/javascript");
    return res.end(
      "self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()))",
    );
  }
  if (offline) return res.writeHead(503).end();
  if (path === "/atlas/public.html")
    return res
      .writeHead(200, { "Content-Type": "text/html" })
      .end("<title>Public Atlas</title>");
  if (path === "/atlas")
    return res
      .writeHead(200, { "Content-Type": "text/html" })
      .end("<title>Online Atlas</title>");
  if (path === "/api/config") return res.end("online");
  if (disrupted && path === "/art/area.webp") return res.end("wrong bytes");
  staticFile(dir, path, req, res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = "http://127.0.0.1:" + server.address().port;
const browser = await chromium.launch({ executablePath: chromePath() });
try {
  const context = await browser.newContext();
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const errors = [];
  context.on("weberror", (e) => errors.push(e.error().message));
  await page.addInitScript(() =>
    localStorage.setItem("amberstory.downloads.paused", "1"),
  );
  await page.goto(origin);
  await page.evaluate(async () => {
    localStorage.setItem("maple.world.7", "saved");
    await caches.open("unrelated");
    await navigator.serviceWorker.register("/legacy.js");
    await navigator.serviceWorker.ready;
  });
  const check = () => page.locator("[data-download=check]").click();
  await check();
  await page.waitForFunction(
    (v) => navigator.serviceWorker.controller?.scriptURL.endsWith(v),
    first,
  );
  await page.locator("[data-download=atlas]").click();
  await page.getByText("Update offline Atlas").waitFor();
  const fetchBody = (page, p) =>
    page.evaluate(async (p) => (await fetch(p)).text(), p);
  assert.equal(await fetchBody(page, "/art/area.webp?terrain=2"), "area-1");
  assert.equal(await fetchBody(page, "/api/config"), "online");
  await context.setOffline(true);
  await page.goto(origin + "/?playtest");
  assert.equal(await page.title(), "Release 1");
  assert.equal(await fetchBody(page, "/campaign/index.json"), '["before"]');
  assert.equal(
    await fetchBody(page, "/assets/wardrobe-x.json"),
    '{"ready":true}',
  );
  const api = await page.evaluate(() =>
    fetch("/api/config").then(
      (r) => r.ok,
      () => false,
    ),
  );
  assert.equal(api, false);
  const atlas = await context.newPage();
  await atlas.goto(origin + "/atlas");
  assert.equal(await atlas.title(), "Public Atlas");
  await context.setOffline(false);
  offline = true;
  await atlas.reload();
  assert.equal(await fetchBody(page, "/atlas"), "<title>Public Atlas</title>");
  assert.equal(await atlas.title(), "Public Atlas");
  offline = false;
  await atlas.close();
  const second = build(2);
  disrupted = true;
  downloads.length = 0;
  const area = new Promise((resolve, reject) => {
    const deadline = setTimeout(
      () => reject(Error("Update did not request changed art")),
      12000,
    );
    deadline.unref();
    const handle = (req) => {
      if (req.url === "/art/area.webp") {
        server.off("request", handle);
        clearTimeout(deadline);
        resolve();
      }
    };
    server.on("request", handle);
  });
  await check();
  await area;
  await page.waitForFunction(
    async () =>
      document
        .querySelector("[data-download-status]")
        .textContent.includes("Downloads paused") &&
      !(await navigator.serviceWorker.getRegistration()).installing,
  );
  assert.ok(downloads.includes("/art/area.webp"));
  assert.equal(await fetchBody(page, "/art/area.webp"), "area-1");
  disrupted = false;
  await check();
  await page.waitForFunction(
    async (v) =>
      (
        await navigator.serviceWorker.getRegistration()
      )?.waiting?.scriptURL.endsWith(v),
    second,
  );
  assert.ok(
    !downloads.includes("/art/cat.webp"),
    "unchanged bytes were fetched again",
  );
  assert.equal(await fetchBody(page, "/art/area.webp"), "area-1");
  const installing = context
    .serviceWorkers()
    .find((worker) => worker.url().endsWith(second));
  assert.ok(installing);
  await page.close();
  await installing.evaluate(async () => {
    for (let i = 0; i < 100; ++i) {
      if (
        self.registration.active?.scriptURL === self.location.href &&
        self.registration.active.state === "activated"
      )
        return;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw Error("The staged release failed to activate");
  });
  const next = await context.newPage();
  await next.goto(origin);
  assert.equal(await next.title(), "Release 2");
  assert.equal(await fetchBody(next, "/art/area.webp"), "area-2");
  assert.equal(
    await next.evaluate(() => localStorage["maple.world.7"]),
    "saved",
  );
  assert.ok(await next.evaluate(() => caches.has("unrelated")));
  assert.ok(
    await next.evaluate((v) => caches.has("amberstory-game-v1-" + v), first),
  );
  await next.evaluate(async (v) => {
    const cache = await caches.open("amberstory-game-v1-" + v);
    await cache.delete("/art/area.webp");
  }, second);
  assert.equal(await fetchBody(next, "/art/area.webp"), "area-2");
  await next.evaluate(async (v) => {
    const cache = await caches.open("amberstory-game-v1-" + v);
    await cache.put("/release.json", new Response("unreadable"));
  }, second);
  await next.locator("[data-download=check]").click();
  await next.waitForFunction(async (v) => {
    const stored = await caches.match("/release.json", {
      cacheName: "amberstory-game-v1-" + v,
    });
    return (await stored?.json().catch(() => null))?.version === v;
  }, second);
  await next.waitForFunction(async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    return (
      reg.active?.scriptURL.includes("repair=") &&
      reg.active.state === "activated"
    );
  });
  // A seemingly healthy manifest must not mask corrupted or missing assets.
  await next.evaluate(async (v) => {
    const cache = await caches.open("amberstory-game-v1-" + v);
    await cache.put("/art/area.webp", new Response("junk-2"));
    await cache.delete("/assets/wardrobe-x.json");
    if (!(await cache.match("/release.json")))
      throw Error("Missing release metadata");
  }, second);
  await next.locator("[data-download=check]").click();
  await next.waitForFunction(async (v) => {
    const cache = await caches.open("amberstory-game-v1-" + v);
    return (
      (await (await cache.match("/art/area.webp"))?.text()) === "area-2" &&
      (await (await cache.match("/assets/wardrobe-x.json"))?.text()) ===
        '{"ready":true}'
    );
  }, second);
  assert.deepEqual(errors, []);
  console.log(
    "Offline install, metadata and file repair, Workbox replacement, public Atlas fallback, solo and F8, failed update, pending version, activation, unchanged assets and storage isolation passed.",
  );
} finally {
  await browser.close();
  server.close();
  rmSync(dir, { recursive: true, force: true });
}
