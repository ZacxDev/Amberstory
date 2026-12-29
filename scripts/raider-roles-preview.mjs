// Watch shield bearers, archers and a pillager in the production interface.
// usage: node scripts/raider-roles-preview.mjs [dist] [screenshot folder]
import assert from "node:assert/strict";
import { preview } from "vite";
import { chromium } from "playwright";
import { chromePath } from "./browser.mjs";
const [dist = "dist", out = "/tmp"] = process.argv.slice(2);
const server = await preview({
  build: { outDir: dist },
  preview: { host: "127.0.0.1", port: 0 },
  logLevel: "error",
});
const url = "http://127.0.0.1:" + server.httpServer.address().port + "/";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({ serviceWorkers: "block", viewport: { width: 1360, height: 800 } });
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const interval = window.setInterval;
    window.setInterval = (fn, ms, ...args) => {
      if (ms !== 50) return interval(fn, ms, ...args);
      window.advance = fn;
      return 0;
    };
    // Turn the scenario's planned raid into a fifth raid before the game loads it.
    const key = "maple.playtest.2", saved = localStorage[key];
    if (!saved || sessionStorage.roles) return;
    const run = JSON.parse(saved), p = run.world.players[0];
    const roles = ["shield", "archer", "archer", "pillager"];
    p.defenses = 4;
    p.assault.incoming = roles.map((role, i) => ({
      at: p.raidAt + i * 8, wave: 2, kind: "npc3", route: role === "pillager" ? 3 : 0, role,
    }));
    localStorage[key] = JSON.stringify(run);
    sessionStorage.roles = "1";
  });
  const read = (ticks) => page.evaluate((n) => {
    for (let i = 0; i < n; i++) window.advance();
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage["maple.playtest.2"]).world;
  }, ticks);
  await page.goto(url + "?playtest=military");
  await page.locator("#playtest-bar").waitFor();
  await read(1);
  await page.goto(url + "?playtest=resume");
  await page.locator("#playtest-bar").waitFor();
  const warned = await read(2);
  assert.equal(warned.players[0].assault.incoming.filter((a) => a.role).length, 4);
  await page.waitForTimeout(600);
  assert.match(await page.locator("body").innerText(), /shield bearer, 2 raider archers, pillager/i);
  await page.screenshot({ path: out + "/raiders-warning.png" });
  let world = warned;
  for (let i = 0; i < 80 && world.mobs.filter((m) => m.role).length < 4; i++) world = await read(10);
  assert.equal(world.mobs.filter((m) => m.role).length, 4, "all four on the field");
  await page.waitForTimeout(500);
  assert.ok(await page.getByText("Raider archer", { exact: true }).count());
  await page.screenshot({ path: out + "/raiders-arrive.png" });
  world = await read(25);
  await page.waitForTimeout(500);
  await page.screenshot({ path: out + "/raiders-fight.png" });
  for (let i = 0; i < 60 && world.players[0].underAttack; i++) world = await read(20);
  assert.ok(!world.players[0].underAttack, "the raid ends");
  assert.deepEqual(errors, []);
  console.log("Raider roles checked · " + world.players[0].assault.report);
} finally {
  await browser.close();
  await server.close();
}
