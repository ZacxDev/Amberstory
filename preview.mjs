import { holdPart } from "./component-preview-helper.mjs";
import {holdHarvest} from "./hold-preview-helper.mjs";
import { chromePath } from "./scripts/browser.mjs";
import { prepareGathering } from "./preview-kit.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const url = "http://127.0.0.1:" + (process.env.PORT || 5173);
const errors = [];
async function open(state) {
  const page = await browser.newPage({
    viewport: { width: 1360, height: 800 },
  });
  page.on("pageerror", (e) => {
    console.error(e.message);
    errors.push(e.message);
  });
  page.setDefaultTimeout(25000);
  if (state)
    await page.addInitScript(
      (w) => localStorage.setItem("maple.world.7", JSON.stringify(w)),
      state,
    );
  await page.goto(url);
  await page.waitForSelector("footer button", { state: "attached" });
  if (!state) {
    await page.locator('[data-op="style:hair:1"]').click();
    await page.locator('[data-op="style:eyes:1"]').click();
    await page.locator('[data-op="style:outfit:1"]').click();
    await shot(page, "creator");
    await page.locator('[data-op="wear"]').click();
  }
  return page;
}
const click = (p, op) =>
  p
    .locator('[data-op="' + op + '"]')
    .first()
    .click();
const label = (p, s) =>
  p
    .locator("#places")
    .getByText(s, { exact: true })
    .filter({ visible: true })
    .click();
const shot = async (p, name) => {
  await p.waitForTimeout(380);
  await p.screenshot({ path: "/tmp/" + name + ".png" });
};
const text = (p, str) => p.getByText(str, { exact: false }).first().waitFor();
try {
  const p = await open();
  await prepareGathering(p);
  await text(p, "Clear a space");
  assert.equal(await p.locator(".hunt:visible").count(), 0);
  assert.deepEqual(await p.locator("aside .checklist b").allTextContents(), [
    "0/2",
    "0/1",
    "0/6",
    "0/2",
  ]);
  await click(p, "questlog");
  await p.locator("dialog").getByText("Chop trees", { exact: false }).waitFor();
  assert.doesNotMatch(await p.locator("dialog").innerText(), /smith/i);
  await click(p, "close");
  await shot(p, "clearing");
  await p.waitForFunction(() => localStorage["maple.world.7"]);
  const state = await p.evaluate(() =>
    JSON.parse(localStorage["maple.world.7"]),
  );
  const a = state.players[0];
  assert.equal(a.buildings.length, 0);
  assert.deepEqual([a.look.hair, a.look.eyes, a.look.outfit], [1, 1, 1]);
  // Move through the clearing using the actual canvas, with camera tracking.
  for (const [x, y, r, n] of [
    [-177, 112, "wood", 6],
    [-305, -20, "wood", 12],
    [-383, 185, "stone", 6],
  ]) {
    const cam = await p.evaluate(
      () => JSON.parse(localStorage["maple.world.7"]).players[0],
    );
    const sx = 1360 / 1240;
    const px = 680 + (x - cam.x * (1 - 1240 / 1730)) * sx;
    const py = 408 + (y - cam.y * (1 - 800 / (sx * 990))) * sx;
    if (r==="stone") await p.mouse.click(px, py - 20);
    else await holdHarvest(p,[px,py-20],r);
    await p.locator(".skill-gain").first().waitFor();
    if (r === "stone") {
      const savedPlayer = () =>
        p.evaluate(() => {
          window.dispatchEvent(new Event("pagehide"));
          return JSON.parse(localStorage["maple.world.7"]).players[0];
        });
      await p.waitForFunction(() => {
        window.dispatchEvent(new Event("pagehide"));
        return (
          JSON.parse(localStorage["maple.world.7"]).players[0].harvest >= 0
        );
      });
      await p.waitForTimeout(350);
      const at = await savedPlayer();
      assert.ok(at.harvest >= 0);
      const tx = 680 + (x - at.x * (1 - 1240 / 1730)) * sx;
      const ty = 408 + (y - at.y * (1 - 800 / (sx * 990))) * sx - 22;
      for (let j = 0; j < 3; j++) {
        await p.mouse.move(tx, ty);
        await p.mouse.down();
        await p.mouse.move(tx + 6, ty);
        await p.waitForTimeout(100);
        await p.mouse.up();
        await p.waitForTimeout(100);
        const after = await savedPlayer();
        assert.deepEqual([after.x, after.y, after.target], [at.x, at.y, null]);
      }
      await holdHarvest(p,[tx,ty],r);
      console.log(
        "Re-clicking a rock with pointer jitter kept the player stationary",
      );
    }
    await text(p, "F · Pick up");
    if (n === 6 && r === "wood") {
      assert.equal(await p.locator('[title="wood"]').count(), 0);
      await p.locator("#player-xp small").filter({hasText:"18%"}).waitFor();
      assert.equal(await p.locator("#player-xp small").textContent(), "18%");
      await p.locator("#player-xp").hover();
      await text(p, "41 XP to level 2");
      await shot(p, "xp-hover");
      await p.mouse.move(600, 320);
      await shot(p, "xp-drop");
    }
    await p.keyboard.press("f");
    assert.equal(await p.locator("#places .work").count(), 0);
    await p.waitForFunction(
      ([k, v]) =>
        +document.querySelector('[title="' + k + '"]')?.textContent >= v,
      [r, n],
    );
    await p.waitForFunction(
      ([k, v]) => JSON.parse(localStorage["maple.world.7"]).players[0][k] >= v,
      [r, n],
    );
  }
  await text(p, "Build a tanning rack");
  await p.keyboard.press("i");
  await text(p, "2 / 24");
  await click(p, "close");
  await click(p, "home");
  await p.waitForTimeout(600);
  await click(p, "build");
  await shot(p, "plans");
  await click(p, "place:rack");
  await click(p, "flipPlan");
  await p.mouse.click(680, 303);

  const hammer = async (next) => {
    await p.locator(".worksite.hammer:visible").waitFor();
    await p.keyboard.down("Space");
    try {
      await next.waitFor({ timeout: 60000 });
    } finally {
      await p.keyboard.up("Space");
    }
  };
  await p.locator(".worksite.deliver:visible").click();
  await hammer(p.locator("aside").getByText("Hunt a boar", { exact: true }));
  const flipped = await p.evaluate(() => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage["maple.world.7"]).players[0].buildings[0]
      .flip;
  });
  assert.equal(flipped, true);
  assert.equal(
    await p.locator('#places [data-message="Open rack"]:visible').count(),
    0,
  );
  await p
    .locator(".hunt:visible")
    .first()
    .evaluate((el) => el.click());
  await text(p, "Hold Space to fight");
  await p.keyboard.down("Space");
  await p.getByText("Harvest boar", {exact:true}).first().waitFor();
  await p.keyboard.up("Space");
  await p.keyboard.press("f");
  const panel = p.locator(".harvest-panel");
  await panel.waitFor();
  const harvestId = await panel.getAttribute("data-drop");
  await holdPart(p,"processCarcass:hide:"+harvestId,()=>panel.locator('[data-portion="hide"][data-done="true"]').waitFor());
  await click(p,"close");
  await text(p, "Tan your hides");
  await p.locator(".hunt:visible").first().waitFor({ state: "hidden" });
  await p.getByRole("button", { name: "Open rack", exact: true }).click();
  await p
    .locator('dialog [data-item="hide"]')
    .first()
    .dragTo(p.locator(".rack-slot"));
  const collect = p.locator('[data-op="collectLeather"]');
  await p.locator(".tanning-tray progress").waitFor();
  await shot(p, "rack-timer");
  await collect.waitFor({ timeout: 80000 });
  await collect.click();
  await p.locator('.pack-pane [data-item="hide"]').first().click({modifiers:["Shift"]});
  await collect.waitFor({ timeout: 80000 });
  await collect.click();
  await click(p, "close");
  await text(p, "Build a hide tent");
  await click(p, "home");
  await p.waitForTimeout(500);
  await click(p, "build");
  await click(p, "place:tent");
  await p.mouse.click(680, 532);
  await shot(p, "tent-progress");
  await p.locator(".worksite.deliver:visible").click();
  await hammer(p.locator('.worksite[aria-label^="Deliver · Cover"]:visible'));
  await click(p, "build");
  await p.locator('[data-op^="supply::"]').click();
  await hammer(
    p.locator("aside").getByText("A bedroll for Fern", { exact: true }),
  );
  for (let n = 1; n <= 2; n++) {
    await label(p, "Gather grass");
    await p.waitForFunction((n) => {
      window.dispatchEvent(new Event("pagehide"));
      return JSON.parse(localStorage["maple.world.7"]).players[0].fiber >= n;
    }, n);
  }
  await p.getByRole("button", { name: "Enter tent", exact: true }).click();
  await p.getByRole("button", { name: "Bedroll", exact: true }).waitFor();
  await click(p, "build");
  await click(p, "furniture:0");
  await p.waitForTimeout(250);
  await p.mouse.click(601, 493);
  await p
    .getByRole("button", { name: "Bedroll", exact: true })
    .nth(1)
    .waitFor();
  await label(p, "Outside ›");
  await holdHarvest(p,p.locator("#places").getByText("Gather food",{exact:true}).first(),"food");
  await label(p, "Pick up food");
  await p
    .locator("#places .quest-target:visible")
    .filter({ hasText: /^Fern ·/ })
    .click();
  await click(p, "welcome");
  await text(p, "Give Fern a job");
  await click(p, "town");
  await click(p, "findResident:0");
  await click(p, "job:food");
  await click(p, "close");
  // Weave while Fern is away rather than waiting on a patch to regrow.
  const count = async (k) =>
    p.evaluate((k) => {
      window.dispatchEvent(new Event("pagehide"));
      return JSON.parse(localStorage["maple.world.7"]).players[0][k];
    }, k);
  async function collectPlant(k, name, total) {
    for (let n = await count(k); n < total; n++) {
      await label(p, name);
      await p.waitForFunction(
        ([k, n]) => {
          window.dispatchEvent(new Event("pagehide"));
          return JSON.parse(localStorage["maple.world.7"]).players[0][k] > n;
        },
        [k, n],
      );
    }
  }
  if ((await count("wood")) < 4) {
    await holdHarvest(p,p.locator("#places").getByText("Chop tree",{exact:true}).first(),"wood");
    await label(p, "Pick up wood");
  }
  await collectPlant("fiber", "Gather grass", 2);
  await click(p, "home");
  await p.waitForTimeout(600);
  await click(p, "build");
  await click(p, "place:weaver");
  await p.mouse.click(836, 422);
  await p.locator(".worksite.deliver:visible").click();
  await hammer(
    p.locator("aside").getByText("Gather basket materials", { exact: true }),
  );
  await collectPlant("reed", "Gather reeds", 3);
  await collectPlant("fern", "Gather fern", 2);
  await p
    .getByRole("button", { name: "Open weaving station", exact: true })
    .click();
  await holdPart(p,"craftBasket",()=>p.locator(".station-output [data-item=basket]").waitFor());
  await p
    .locator("[data-side=other][data-item=basket]")
    .click({ modifiers: ["Shift"] });
  await click(p, "close");
  await p
    .locator('#places .resident.quest-target[aria-label*="Give basket"]:visible')
    .click();
  await p
    .locator("[data-side=pack][data-item=basket]")
    .click({ modifiers: ["Shift"] });
  await click(p, "close");
  await text(p, "Explore the Maplewilds");
  const nextMarker = p.locator("#places .quest-target:visible");
  await nextMarker.filter({ hasText: "Maplewilds" }).click();
  await nextMarker.filter({ hasText: "Reed" }).click();
  await p.locator('dialog [data-op="recruit:reed"]').waitFor();
  assert.equal(
    await p.locator('dialog [data-op="recruit:reed"]').isDisabled(),
    true,
  );
  await click(p, "close");
  await click(p, "home");
  await text(p, "Hunt a boar");
  await shot(p, "tent-camp");
  console.log("Harvesting, construction and first settler passed");
  await p.close();
  Object.assign(a.questHistory, {
    forage: 1,
    explore: 2,
    patrol: 3,
    fletcher: 4,
  });
  const village = structuredClone(state);
  Object.assign(village.players[0], {
    workers: 1,
    job: "wood",
    openStorage: "4--1",

    buildings: [
      { kind: "house", level: 1, x: 0, y: -80 },
      { kind: "farm", level: 1, x: 0, y: 130 },
      { kind: "bench", level: 1, x: -200, y: 40 },
      { kind: "crate", uid: 4, level: 1, x: 50, y: 55 },
      { kind: "tent", uid: 5, level: 1, x: 200, y: 40 },
      { kind: "tent", uid: 6, level: 1, x: 250, y: 130 },
    ],
    recruits: ["farm"],
    food: 6,
    storage: { food: 6, wood: 24, stone: 0, ore: 0 },
  });
  const v = await open(village);
  await click(v, "inventory");
  await v
    .locator('[data-cell][data-item="food"]')
    .dragTo(v.locator(".store-zone strong"));
  await v
    .locator('[data-stock][data-item="food"][data-amount="12"]')
    .click({ button: "right" });
  await v.locator(".quantity input").fill("1");
  await v.keyboard.press("Enter");
  await v.locator('[data-cell][data-item="food"][data-amount="1"]').waitFor();
  assert.equal(await v.locator('[data-op="pack"]').count(),0);
  await text(v, "1 / 24");
  await shot(v, "inventory");
  await click(v, "close");
  await click(v, "town");
  await click(v, "findResident:1");
  await click(v, "assign:farm");
  await text(v, "Working at Farm");
  await click(v, "close");
  await text(v, "Pack food for Ember");
  await v.close();
  console.log(
    "Storage, equipment, specialist assignment and first delivery passed",
  );
  const riverside = structuredClone(state);
  Object.assign(riverside.players[0], { x: -240, y: 322 });
  const river = await open(riverside);
  await click(river, "out");
  await shot(river, "bank");
  // Click through the crown to the former scenery tree at (-76, 330).
  await holdHarvest(river,[645,548],"wood");
  await text(river, "F · Pick up");
  await river.keyboard.press("f");
  await river.waitForFunction(
    () => document.querySelector('[title="wood"]')?.textContent === "6",
  );
  await click(river, "settings");
  const marked = river.waitForResponse(
    (r) =>
      r.url().endsWith("/game-events") &&
      r.request().postData()?.includes('"marker"'),
  );
  await click(river, "marker");
  assert.equal((await marked).status(), 204);
  await river.close();
  console.log("Riverbank harvesting and local issue marker passed");
  Object.assign(a, {
    specialists: ["forge"],
    wood: 80,
    stone: 80,
    food: 20,
    buildings: [
      { kind: "forge", level: 1, x: 245, y: -15 },
      { kind: "tent", level: 1, x: -200, y: 100 },
    ],
    nextRaid: 4000,
  });
  const g = await open(state);
  await g.mouse.click(950, 300);
  await g.getByRole("button", { name: "Anvil", exact: true }).click();
  await click(g, "hone");
  await text(g, "Honed edge");
  await g.keyboard.press("Escape");
  await label(g, "Ember · Talk");
  await click(g, "quest");
  await g
    .locator('#toast:has([data-material="ore"])')
    .filter({ hasText: "Find 3" })
    .waitFor();
  await shot(g, "workshop");
  await label(g, "Outside ›");
  await click(g, "raid");
  await click(g, "wall");
  await click(g, "wave");
  await text(g, "Monsters approaching");
  await shot(g, "fortified");
  console.log("Full room, anvil, conversation, exit, wall and warning passed");
  await g.close();
  Object.assign(a, { zone: "Deepwood", hp: 1, x: 250, y: 50 });
  const d = await open(state);
  await text(d, "You have fallen");
  await d.keyboard.press("Escape");
  await shot(d, "death");
  assert.ok(await d.locator("dialog").isVisible());
  await click(d, "respawn");
  await text(d, "70 / 100");
  await d.close();
  console.log("Death and manual respawn passed");
  const host = await open();
  await click(host, "online");
  await host.locator("#multi-name").fill("Maple Host");
  await click(host, "create");
  await host.waitForURL(/room=/);
  await click(host,"online");
  await click(host,"invite");
  const link=await host.locator("#multi-link").inputValue();
  await click(host,"dismiss");
  const peer = await browser.newPage();
  await peer.goto(link);
  await peer.locator("#multi-name").fill("Maple Guest");
  await click(peer,"join");
  await text(peer, "Briar Glen");
  await click(peer, "wear");
  await click(host, "diplomacy");
  await click(host, "pact::2");
  await click(peer, "diplomacy");
  await peer.getByText("Accept", { exact: true }).click();
  await click(host, "diplomacy");
  await click(peer, "diplomacy");
  await text(peer, "Truce ·");
  await text(host, "Truce ·");
  console.log("Two independent towns and shared truce passed");
  assert.deepEqual(errors, []);
} catch (e) {
  for (const ctx of browser.contexts())
    for (const p of ctx.pages()) {
      console.log((await p.locator("body").innerText()).slice(-700));
      await p.screenshot({ path: "/tmp/play-error.png" });
    }
  throw e;
} finally {
  await browser.close();
}
