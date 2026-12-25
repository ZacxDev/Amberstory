import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { holdPart, beginPart } from "./component-preview-helper.mjs";
import { activeKey, namedPrefix } from "./playtest.ts";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const origin = "http://127.0.0.1:" + (process.env.PORT || 5174);
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 830 },
    hasTouch: true,
  });
  page.setDefaultTimeout(45000);
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  page.on("response", (r) => {
    if (r.status() >= 400 && r.url().includes("/art/")) errors.push(r.url());
  });
  await page.addInitScript((prefix) => {
    localStorage["maple.world.7"] ??= "untouched";
    localStorage[prefix + "known"] ??= "prior";
    const timer = window.setInterval;
    window.setInterval = (fn, ms, ...args) => {
      if (ms === 50) {
        window.step = fn;
        return 0;
      }
      return timer(fn, ms, ...args);
    };
  }, namedPrefix);
  const step = (n) =>
    page.evaluate(
      ([n, k]) => {
        while (n-- > 0) window.step();
        window.dispatchEvent(new Event("pagehide"));
        return JSON.parse(localStorage[k]).world.players[0];
      },
      [n, activeKey],
    );
  const op = (k) => page.locator('[data-op="' + k + '"]:visible').first();
  const open = async (id) => {
    await page.goto(origin + "/?playtest=" + id);
    await page.locator("#playtest-bar").waitFor();
    return step(1);
  };
  const first = await open("spear-resin");
  assert.ok(!first.crafted.spear && first.crafted.hammer);
  await page.keyboard.press("x");
  await op("openTool:spear").click();
  assert.ok(await op("craftTool:spear").isDisabled());
  await page.screenshot({ path: "/tmp/resin-start.png" });
  await op("findPart:treeResin:1").click();
  await step(1);
  const marker = page
    .locator("#places .quest-target:visible")
    .filter({ hasText: "Inspect resin" })
    .first();
  await marker.waitFor();
  await page.screenshot({ path: "/tmp/pine-search.png" });
  await marker.click();
  for (let i = 0; i < 30 && !(await step(10)).activePine; i++) {}
  const card = page.locator(".pine-card");
  await card.waitFor();
  const tree = (await step(1)).activePine;
  const loosen = "gatherResin:loosen:" + tree,
    collect = "gatherResin:collect:" + tree;
  const before = await op(loosen).boundingBox();
  const stop = await beginPart(page, loosen);
  await step(12);
  await stop();
  await step(20);
  assert.equal(await card.locator("progress").evaluate((n) => n.value), 12);
  assert.deepEqual(await op(loosen).boundingBox(), before);
  await page.screenshot({ path: "/tmp/pine-loosen.png" });
  await holdPart(page, loosen, () => step(28));
  assert.equal((await step(3)).treeResin, 0);
  assert.deepEqual(await op(collect).boundingBox(), before);
  await page.setViewportSize({ width: 360, height: 780 });
  const done = await beginPart(page, collect, true);
  await step(10);
  await page.screenshot({ path: "/tmp/pine-leaf.png" });
  const state = await step(10);
  await done();
  assert.equal(state.treeResin, 1);
  await card.waitFor({ state: "hidden" });
  await page.setViewportSize({ width: 1280, height: 830 });
  await step(3);
  await page.keyboard.press("i");
  await page.locator('.axe-plan[data-tool="spear"]').waitFor();
  for (const [id, n] of [
    ["flake", 40],
    ["spearPoint", 60],
    ["plantCord", 60],
  ]) {
    const after = await holdPart(page, "makeComponent:" + id + ":1", () =>
      step(n),
    );
    assert.equal(after[id], 1, id);
  }
  await page.setViewportSize({ width: 360, height: 780 });
  const assemble = op("craftTool:spear");
  await assemble.scrollIntoViewIfNeeded();
  await page.locator(".axe-title").getByText("4/4 ready").waitFor();
  await page.screenshot({ path: "/tmp/resin-ready.png" });
  const made = await holdPart(page, "craftTool:spear", () => step(60), true);
  assert.ok(made.crafted.spear);
  assert.equal(made.treeResin, 0);
  await op("equip:spear:" + made.bag.findIndex((s) => s?.id === "spear")).tap();
  assert.ok((await step(1)).toolCondition.spear.parts);
  console.log(
    "Guided resin harvest, all four inputs, assembly and equip passed.",
  );
  await open("binding-practice");
  await op("toolWarning").locator("svg").waitFor();
  await page.screenshot({ path: "/tmp/kit-hud.png" });
  await op("toolWarning").tap();
  await page.screenshot({ path: "/tmp/kit-equipment.png" });
  await page.locator('[data-tool-slot="axe"][data-wear="broken"]').tap();
  await op("repairSlot:cord").waitFor();
  await page.screenshot({ path: "/tmp/kit-worn.png" });
  await op("pickPart:cord").tap();
  await page.locator('[data-choice="sinewCord"]').tap();
  const install = "holdService:sinewCord";
  await op(install).waitFor();
  await page.screenshot({ path: "/tmp/kit-swap.png" });
  const release = await beginPart(page, install, true);
  await step(14);
  await release();
  assert.equal((await step(5)).toolCondition.axe.service.elapsed, 14);
  const fixed = await holdPart(page, install, () => step(26), true);
  await page.screenshot({ path: "/tmp/kit-fixed.png" });
  assert.equal(fixed.toolCondition.axe.hp, 60);
  assert.equal(fixed.toolCondition.axe.parts.cord.id, "sinewCord");
  assert.deepEqual(
    await page.evaluate(
      (prefix) => [
        localStorage["maple.world.7"],
        localStorage[prefix + "known"],
      ],
      namedPrefix,
    ),
    ["untouched", "prior"],
  );
  assert.deepEqual(errors, []);
  console.log("Binding replacement, wear and save isolation passed.");
} finally {
  await browser.close();
}
