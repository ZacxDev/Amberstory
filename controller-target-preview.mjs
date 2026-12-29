// Exercise the built client at a disposable origin with a deterministic game clock.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { preview } from "vite";
import { chromePath } from "./scripts/browser.mjs";
import { preset, encodeRun, activeKey, namedPrefix } from "./playtest.ts";
import { doors } from "./world.ts";
import { signPosition } from "./paths.ts";
const server = await preview({
  build: { outDir: process.argv[2] || "dist" },
  preview: { host: "127.0.0.1", port: 0 },
  logLevel: "error",
});
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  for (const scenario of [
    "boar",
    "explore",
    "running",
    "mining",
    "engage",
    "tree",
    "travel",
    "duel",
    "deer-hunt",
  ]) {
    const page = await browser.newPage({
      serviceWorkers: "block",
      viewport: { width: 1200, height: 760 },
    });
    const errors = [];
    page.on("pageerror", (e) => {
      console.error(e.message);
      errors.push(e.message);
    });
    page.setDefaultTimeout(20000);
    const run = preset(
        scenario === "engage" ? "duel" :
        scenario === "boar" || scenario === "travel" || scenario === "tree" || scenario === "running" || scenario === "mining"
          ? "explore"
          : scenario,
      ),
      w = run.world,
      p = w.players[0];
    if (scenario === "boar") {
      delete p.equipped.spear;
      delete p.toolCondition.spear;
      Object.assign(w.boars[0], { x: p.x + 9, y: p.y, zone: p.zone });
    }
    if (scenario === "travel")
      Object.assign(p, signPosition(w, p.zone, doors(p, w)[0]));
    if (scenario === "explore") Object.assign(p, { x: 60, y: -2 });
    if (scenario === "engage") {
      p.x = 10;
      p.weaponMode = "melee";
    }
    if (scenario === "mining") Object.assign(p, { x: 156, y: -95 });
    if (scenario === "running") {
      w.drops.push({
        id: w.nextDrop++,
        kind: "stone",
        source: "rock",
        zone: p.zone,
        x: p.x + 18,
        y: p.y,
        amount: 1,
      });
    }
    if (scenario === "tree") {
      Object.assign(p, { x: -464, y: 88 });
      const nearby = w.nodes.find(
        (n) => n.kind === "pebble" && n.zone === p.zone,
      );
      Object.assign(nearby, { x: -399, y: 88, ready: 0 });
    }
    run.paused = false;
    await page.addInitScript(
      ([key, raw, named]) => {
        localStorage[key] = raw;
        localStorage[named] = "kept";
        localStorage["maple.world.7"] = "solo";
        localStorage["maple.diagnostics"] = "off";
        const timer = window.setInterval;
        window.setInterval = (fn, n, ...args) =>
          n === 50 ? ((window.step = fn), 0) : timer(fn, n, ...args);
        window.pad = {
          connected: true,
          axes: [0, 0, 0, 0],
          buttons: Array.from({ length: 17 }, () => ({ pressed: false })),
        };
        Object.defineProperty(navigator, "getGamepads", {
          value: () => [window.pad],
        });
      },
      [activeKey, encodeRun(run), namedPrefix + "controller"],
    );
    await page.goto(server.resolvedUrls.local[0] + "?playtest");
    await page.locator("#playtest-bar").waitFor();
    const target = page.locator("#pad-focus");
    const advance = (n) =>
      page.evaluate(
        ([n, key]) => {
          for (let i = 0; i < n; i++) window.step();
          dispatchEvent(new Event("pagehide"));
          return JSON.parse(localStorage[key]).world;
        },
        [n, activeKey],
      );
    async function pad(buttons, axes = [0, 0, 0, 0]) {
      await page.evaluate(
        async ([buttons, axes]) => {
          pad.buttons.forEach((b, i) => (b.pressed = buttons.includes(i)));
          pad.axes = axes;
          // Keep an LT tap distinct from the timed defensive hold.
          for (let i = 0; i < (buttons.includes(6) ? 1 : 3); i++) await new Promise(requestAnimationFrame);
        },
        [buttons, axes],
      );
    }
    const press = async (...buttons) => {
      await pad(buttons);
      await pad([]);
    };
    await pad([], [0.3, 0, 0, 0]);
    await pad([]);
    await target.waitFor();
    console.log(scenario, await target.innerText());
    if (scenario === "boar") {
      const selected = () => target.getAttribute("data-target");
      assert.notEqual(await selected(), "boar-0");
      const count = Number(await target.getAttribute("data-count"));
      for (let i = 0; i < count && await selected() !== "boar-0"; i++)
        await press(5);
      assert.equal(await selected(), "boar-0");
      await press(5);
      assert.notEqual(await selected(), "boar-0");
      await press(4);
      assert.equal(await selected(), "boar-0");
      assert.match(await page.locator(".pad-out-of-range:visible").innerText(), /Equip a melee weapon/);
      await press(7);
      const after = await advance(1);
      assert.equal(after.boars[0].hp, w.boars[0].hp);
      assert.equal(after.boars[0].target, -1);
      assert.equal(after.players[0].target, null);
    } else if (scenario === "explore") {
      assert.equal(await target.getAttribute("data-target"), "pebble");
      const right = [1, 0, 0, 0];
      await pad([], right);
      await advance(1);
      await pad([2], right);
      await advance(1);
      await pad([], right);
      const moving = (await advance(3)).players[0];
      assert.ok(moving.pebble > p.pebble);
      assert.ok(moving.x > p.x + 30);
      await pad([]);
      await page.keyboard.press("i");
      await target.waitFor({ state: "hidden" });
    } else if (scenario === "mining") {
      const rock = w.nodes.findIndex(n => n.zone === p.zone && n.kind === "rock" && n.x === 170);
      assert.equal(await target.getAttribute("data-target"), "rock");
      await pad([2],[0.36,0,0,0]);
      const first = await advance(1);
      assert.ok(first.players[0].x > p.x);
      await pad([2]);
      await page.waitForTimeout(360);
      const held = await advance(48);
      assert.ok(held.nodes[rock].hits >= 4, "first press keeps mining after centering");
      assert.equal(held.players[0].x, first.players[0].x);
      await pad([]);
      assert.equal((await advance(48)).nodes[rock].hits, held.nodes[rock].hits);
    } else if (scenario === "engage") {
      assert.match(await target.innerText(), /Attack/);
      const identity = await target.getAttribute("data-target");
      await press(2);
      await advance(2);
      assert.equal(await target.getAttribute("data-target"), identity);
      await page.locator(".pad-out-of-range:visible").waitFor();
      await press(2);
      const still = (await advance(1)).players[0];
      assert.equal(still.x, p.x);
      assert.equal(still.target, null);
      assert.equal(still.focus, "");
      await press(6);
      await advance(1);
      await page.locator(".pad-out-of-range:visible").waitFor({state:"hidden"});
    } else if (scenario === "running") {
      const right = [1, 0, 0, 0];
      await pad([], right);
      const before = (await advance(1)).players[0];
      assert.match(await target.getAttribute("data-target"), /^loot-/);
      await pad([2], right);
      const after = await advance(1);
      assert.equal(after.drops.length, 0);
      assert.ok(after.players[0].x > before.x);
      await pad([], right);
      const end = (await advance(4)).players[0];
      assert.ok(end.x > after.players[0].x + 20);
      assert.equal(end.y, before.y);
      console.log(
        "Moving X picked up the highlighted drop without pausing or steering",
      );
    } else if (scenario === "tree") {
      assert.match(await target.innerText(), /Chop · Tree/);
      // The action remains accessible, but no text or cycle strip covers the scene.
      assert.equal((await target.boundingBox()).width, 1);
      assert.equal(await target.locator("kbd,small").count(), 0);
      const index = () => target.getAttribute("data-index");
      const start = await index();
      assert.ok(Number(await target.getAttribute("data-count")) > 1);
      await press(5);
      assert.notEqual(await index(), start);
      await press(4);
      assert.equal(await index(), start);
      assert.match(await target.innerText(), /Chop · Tree/);
      await pad([2]);
      await page.waitForTimeout(350);
      const durability = (await advance(45)).players[0].toolCondition.axe.hp;
      assert.ok(durability <= p.toolCondition.axe.hp - 2);
      await pad([]);
      assert.equal(
        (await advance(48)).players[0].toolCondition.axe.hp,
        durability,
      );
      assert.equal(await target.getAttribute("data-focus"), "preferred");
      await press(3);
      await target.waitFor({ state: "hidden" });
      assert.equal(
        await page.locator('dialog[open] [data-op="close"]').isVisible(),
        false,
      );
      assert.ok(
        await page.evaluate(() =>
          document.activeElement.matches(
            "dialog[open] :is(button,input,select,[role=button],summary)",
          ),
        ),
      );
      await press(1);
      await target.waitFor();
      assert.equal(await target.getAttribute("data-focus"), "preferred");
      await pad([], [1, 0, 0, 0]);
      const moved = await advance(9);
      await pad([]);
      assert.ok(moved.players[0].x > p.x + 30);
      assert.match(await target.innerText(), /Chop · Tree/);
      assert.equal(await target.getAttribute("data-focus"), "preferred");
      await press(5);
      assert.equal(await target.getAttribute("data-focus"), "manual");
      console.log(
        "Bumpers, compact focus, preference through movement and menu, explicit override passed",
      );
    } else if (scenario === "travel") {
      assert.match(await target.innerText(), /Travel · Maplewilds/);
      await pad([2], [1, 0, 0, 0]);
      await advance(1);
      await pad([]);
      assert.equal((await advance(14)).players[0].zone, "Outskirts");
    } else if (scenario === "duel") {
      assert.match(await target.innerText(), /Attack/);
      await press(6);
      assert.match(await target.innerText(), /Locked · Attack/);
      await press(2);
      await advance(2);
      await page.locator(".enemy-health:visible").first().waitFor();
    } else {
      await pad([], [0, 0, 1, 0]);
      await advance(1);
      await pad([]);
      assert.match(await target.innerText(), /Shoot · Deer/);
      await press(2);
      assert.equal((await advance(2)).players[0].arrow, 23);
      for (const mode of ["melee", "auto", "ranged"]) {
        await press(6, 3);
        assert.equal((await advance(1)).players[0].weaponMode, mode);
      }
    }
    assert.deepEqual(
      await page.evaluate(
        (name) => [localStorage["maple.world.7"], localStorage[name]],
        namedPrefix + "controller",
      ),
      ["solo", "kept"],
    );
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser.close();
  server.httpServer.close();
}
