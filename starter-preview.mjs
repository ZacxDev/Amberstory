import { beginPart, holdPart } from "./component-preview-helper.mjs";
import { holdHarvest } from "./hold-preview-helper.mjs";
import { chromePath } from "./scripts/browser.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({
  viewport: { width: 1360, height: 800 },
  deviceScaleFactor: process.env.FAST_PREVIEW ? 0.4 : 0.65,
});
const errors = [];
page.on("pageerror", (e) => {
  errors.push(e.message);
  console.error(e.message);
});
page.setDefaultTimeout(60000);
const op = (k) => page.locator('[data-op="' + k + '"]').first();
const click = (k) => op(k).click();
const marker = (t) =>
  page.locator("#places .quest-target:visible").filter({ hasText: t }).first();
const shot = async (name) =>
  page.screenshot({ path: "/tmp/starter-" + name + ".png" });
const state = () =>
  page.evaluate(() => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage["maple.world.7"]).players[0];
  });
const wait = async (check) => {
  const end = Date.now() + 65000;
  while (Date.now() < end) {
    const p = await state();
    if (check(p)) return;
    await page.waitForTimeout(125);
  }
  throw Error("Timeout: " + check);
};
async function gather(label, k) {
  const before = (await state())[k];
  await marker(label).click();
  await wait((p) => p[k] > before);
}
async function tool(id) {
  const key = page.locator("#inventory-key");
  await key.waitFor();
  assert.equal(await key.locator("kbd").innerText(), "I");
  if (id === "axe") {
    await shot("keycap");
    await page.keyboard.press("i");
  } else await key.click();
  await key.waitFor({ state: "hidden" });
  const open = id === "axe" ? "openAxe" : "openTool:" + id;
  await page.locator(`[data-op="${open}"] .quest-cue`).waitFor();
  await shot("catalog-" + id);
  await click(open);
  const heads = {
    axe: ["flake", "axeHead"],
    pickaxe: ["pickHead"],
    hammer: ["hammerHead"],
    spear: ["flake", "spearPoint"],
  };
  assert.ok(await op("craftTool:" + id).isDisabled());
  for (const part of [...heads[id], "plantCord"]) {
    const action = "makeComponent:" + part + ":1";
    await page.locator(`[data-op="${action}"] .quest-cue`).waitFor();
    await holdPart(page, action, () => wait((p) => p[part] === 1));
    assert.equal((await state()).craft, null);
  }
  await shot("ready-" + id);
  const release = await beginPart(page,"craftTool:" + id);
  const badge = page.locator(".craft-status");
  if (id === "axe") {
    await page.locator(".axe-motion[data-process=assemble]").waitFor();
    await wait((p) => p.craft?.elapsed >= 10);
    await release();
    await shot("working");
    await click("close");
    await page.keyboard.down("d");
    await page.locator(".craft-status.paused").waitFor();
    const paused = await state();
    await page.waitForTimeout(300);
    const moved = await state();
    assert.notEqual(moved.x, paused.x);
    assert.equal(moved.craft.elapsed, paused.craft.elapsed);
    await page.keyboard.up("d");
    await page.keyboard.press("i");
    await holdPart(page,"holdComponent:axe",()=>page.locator(".axe-result").waitFor());
    await click("close");
  } else {
    await page.locator(".axe-result").waitFor();
    await release();
    await page.locator('.axe-result [data-op^="equip:"]').click();
    await wait((p) => p.equipped[id] === id);
    assert.equal(
      (await state()).toolCondition[id].parts.head.id,
      heads[id].at(-1),
    );
    console.log("Assembled and equipped", id);
    return;
  }
  await badge.waitFor({ state: "hidden" });
  await key.waitFor();
  await page.keyboard.press("i");
  const cell = page.locator('.cell[data-item="' + id + '"]').first();
  await cell.waitFor();
  if (id === "axe") await shot("drag");
  await cell.dragTo(page.locator('[data-tool-slot="' + id + '"]'));
  await wait((p) => p.equipped[id] === id);
  await click("close");
  await key.waitFor({ state: "hidden" });
  console.log("Equipped", id);
}
async function harvest(label, k) {
  await holdHarvest(page, marker(label), k);
  await gather("Pick up " + k, k);
  const outstanding = await page.evaluate(material =>
    JSON.parse(localStorage["maple.world.7"]).drops.some(d=>d.kind===material),k);
  if (outstanding) {
    // The first pickup may already have advanced the quest marker.
    const before = (await state())[k];
    await page.keyboard.press("f");
    await wait(p=>p[k]>before);
  }
}
try {
  // Step the same simulation four times per interval on slow software renderers.
  if (process.env.FAST_PREVIEW)
    await page.addInitScript(() => {
      const timer = window.setInterval;
      window.setInterval = (fn, ms, ...args) =>
        ms === 50
          ? timer(() => {
              for (let i = 0; i < (window.faster ? 4 : 1); i++) fn();
            }, ms)
          : timer(fn, ms, ...args);
    });
  await page.addInitScript(
    () => (localStorage["maple.world.3"] = JSON.stringify({ old: true })),
  );
  await page.goto("http://127.0.0.1:" + (process.env.PORT || 5173));
  await click("wear");
  await marker("Pick branch").waitFor();
  assert.deepEqual((await state()).toolCondition, {});
  await shot("start");
  await gather("Pick branch", "wood");
  await gather("Pick flint", "flintStone");
  await gather("Gather grass", "fiber");
  await gather("Gather grass", "fiber");
  await tool("axe");
  if (process.env.FAST_PREVIEW)
    await page.evaluate(() => (window.faster = true));
  await harvest("Chop tree", "wood");
  for (let i = 0; i < 2; i++) await gather("Pick pebble", "stone");
  await gather("Gather grass", "fiber");
  await gather("Gather grass", "fiber");
  await tool("pickaxe");
  await harvest("Mine stone", "stone");
  await gather("Gather grass", "fiber");
  await gather("Gather grass", "fiber");
  await tool("hammer");
  await harvest("Chop tree", "wood");
  await page.locator("footer .quest-next").waitFor();
  await click("home");
  await page.waitForTimeout(800);
  await click("build");
  await click("place:rack");
  await page.mouse.click(680, 303);
  await page.locator(".worksite.deliver:visible").hover();
  await page.mouse.down();
  await wait((p) => p.buildings.some((b) => b.kind === "rack"));
  await page.mouse.up();
  await gather("Gather grass", "fiber");
  await gather("Pick flint", "flintStone");
  await gather("Gather grass", "fiber");
  await marker("Inspect resin").click();
  await page.locator(".pine-card").waitFor();
  const tree=(await state()).activePine;
  await holdPart(page,"gatherResin:loosen:"+tree,()=>op("gatherResin:collect:"+tree).waitFor());
  await holdPart(page,"gatherResin:collect:"+tree,()=>wait(p=>p.treeResin===1));
  await tool("spear");
  await click("home");
  await page.waitForTimeout(800);
  await page.locator(".hunt:visible").first().click();
  await wait((p) => p.toolCondition.spear.hp < 80);
  await page.keyboard.down("e");
  await page.getByRole("button",{name:"Harvest boar",exact:true}).first().waitFor();
  await page.keyboard.up("e");
  await page.keyboard.press("f");
  await page.locator(".harvest-panel").waitFor();
  const id=await page.locator(".harvest-panel").getAttribute("data-drop");
  for(const k of ["hide","rawSinew"])
    await holdPart(page,"processCarcass:"+k+":"+id,()=>wait(p=>p[k]>0));
  await click("close");
  await page.reload();
  await page.locator("footer button").first().waitFor();
  const p = await state();
  assert.equal(p.hide, 2);
  assert.equal(p.rawSinew, 1);
  // Twelve hits for two trees, then one scrape for resin.
  assert.equal(p.toolCondition.axe.parts.cord.hp, 87);
  assert.equal(p.toolCondition.axe.hp, 87);
  assert.equal(p.toolCondition.hammer.hp, 140);
  await click("inventory");
  await shot("gear");
  assert.deepEqual(errors, []);
  console.log("New game through hunting and reload passed.");
} catch (e) {
  console.error(e);
  if (page.isClosed()) throw e;
  console.log((await page.locator("body").innerText()).slice(-950));
  await shot("error");
  throw e;
} finally {
  await browser.close();
}
