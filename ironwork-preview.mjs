// Ironstone to bloom to bar to Ember's blade, in a separate browser profile.
// PORT=5174 node --import tsx ironwork-preview.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, decodeRun, encodeRun, preset } from "./playtest.ts";
import { hostSpot } from "./rooms.ts";
import { ensureResidents } from "./residents.ts";
import { setupRoom } from "./construction.ts";
import { site } from "./world.ts";

const url = "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const errors = [];
async function open(change, size = { width: 1360, height: 800 }) {
  const run = preset("bronzework"),
    p = run.world.players[0];
  Object.assign(p.questHistory, { firstBronze: 40, bronzeGear: 41, visit: 42, ore: 43 });
  p.quest = 1;
  p.specialists.push("forge");
  p.recruits.push("forge");
  ensureResidents(p);
  const forge = { ...site("forge", 120, 190), uid: p.nextSite++ };
  p.buildings.push(forge);
  setupRoom(p, forge);
  const furnace = p.buildings.find((b) => b.kind === "furnace");
  furnace.level = 3;
  change(p, { forge, furnace, world: run.world });
  const save = encodeRun(run);
  decodeRun(save);
  const page = await browser.newPage({ viewport: size });
  page.setDefaultTimeout(20000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  await page.addInitScript(
    ([key, data]) => {
      localStorage[key] ??= data;
      const interval = window.setInterval;
      window.setInterval = (fn, ms, ...args) => {
        if (ms === 50) {
          window.stepGame = fn;
          return 0;
        }
        return interval(fn, ms, ...args);
      };
    },
    [activeKey, save],
  );
  await page.goto(url);
  await page.locator("#playtest-bar").waitFor();
  const step = (n) =>
    page.evaluate(
      ([n, key]) => {
        for (let i = 0; i < n; i++) window.stepGame();
        window.dispatchEvent(new Event("pagehide"));
        return JSON.parse(localStorage[key]).world.players[0];
      },
      [n, activeKey],
    );
  const click = (op) => page.locator('[data-op="' + op + '"]:visible').first().click();
  const shot = async (name) => {
    await page.waitForTimeout(250);
    await page.screenshot({ path: "/tmp/iron-" + name + ".png" });
  };
  await step(1);
  return { page, step, click, shot };
}
const collect = async ({ page, step }, id) => {
  await page.locator('.station-output [data-item="' + id + '"]').first().click({ modifiers: ["Shift"] });
  return step(1);
};
try {
  // The Bloomery takes ironstone and charcoal, and two blooms share a slot.
  const smelt = await open((p, { furnace }) => {
    Object.assign(p, { x: furnace.x, y: furnace.y + 57, activeWorkshop: furnace.uid, ore: 4, charcoal: 6 });
  });
  await smelt.page.locator('#places [aria-label^="Bloomery"]:visible').first().click();
  await smelt.step(2);
  await smelt.click("industryAuto:charcoal");
  await smelt.click("industryAuto:toggle");
  await smelt.click("industryQueue:ironBloom");
  await smelt.step(2);
  await smelt.click("industryQueue:ironBloom");
  await smelt.step(60);
  await smelt.shot("bloomery");
  const lit = await smelt.step(3700);
  const tray = lit.buildings.find((b) => b.kind === "furnace").finished;
  assert.deepEqual(tray[0], { id: "ironBloom", amount: 2 });
  assert.equal((await collect(smelt, "ironBloom")).ironBloom, 2);
  await smelt.page.setViewportSize({ width: 390, height: 760 });
  await smelt.shot("bloomery-phone");
  assert.deepEqual(
    await smelt.page.locator(".context-scroll,.pack-scroll,dialog[open]").evaluateAll((a) =>
      a.filter((n) => n.scrollWidth > n.clientWidth + 2).map((n) => n.className)),
    [],
  );
  await smelt.page.close();

  // Ember's stone anvil turns blooms into bars, and two bars into the blade.
  const smith = await open((p, { forge }) => {
    Object.assign(p, { zone: p.name + "/forge", roomId: forge.uid, x: 0, y: 40, ironBloom: 2 });
  });
  await smith.shot("forge-room");
  await smith.click("inventory");
  await smith.click("workshop");
  for (let bars = 1; bars <= 2; bars++) {
    await smith.click("craftPart:ironBar");
    await smith.page.keyboard.down("e");
    await smith.step(100);
    if (bars === 1) await smith.shot("hammering");
    await smith.page.keyboard.up("e");
    assert.equal((await collect(smith, "ironBar")).ironBar, bars);
  }
  await smith.page.close();
  const talk = await open((p, { forge }) => {
    Object.assign(p, { zone: p.name + "/forge", roomId: forge.uid, ...hostSpot, y: hostSpot.y + 60, ironBar: 2 });
  });
  await talk.step(5);
  await talk.shot("quest");
  await talk.page.getByText("Ember · Talk").first().click();
  await talk.step(40);
  await talk.click("quest");
  const done = await talk.step(2);
  assert.deepEqual([done.quest, done.ironBar], [2, 0]);
  await talk.page.close();

  // The rusty deposits stand in Whisperwood, and the farm shows sheaves.
  const mine = await open((p, { world }) => {
    const node = world.nodes.find((n) => n.zone === "Deepwood" && n.kind === "ore");
    Object.assign(p, { zone: "Deepwood", x: node.x + 70, y: node.y + 30 });
  });
  await mine.shot("ironstone");
  await mine.page.close();
  const farm = await open((p) => {
    const b = { ...site("farm", -260, 150), uid: p.nextSite++ };
    p.buildings.push(b);
    setupRoom(p, b);
    b.placed = [{ index: 0, x: -160, y: 20 }, { index: 1, x: 160, y: 20 }].map((f, i) => ({ ...b.placed?.[0], ...f, id: i + 1 }));
    Object.assign(p, { zone: p.name + "/farm", roomId: b.uid, x: 0, y: 90 });
  }).catch((e) => (console.log("farm room not shown · " + e.message), null));
  if (farm) {
    await farm.shot("farm");
    await farm.page.close();
  }
  assert.deepEqual(errors, []);
  console.log("Ironstone, bloom, bar and Ember's blade passed.");
} finally {
  await browser.close();
}
