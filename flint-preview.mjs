import { beginPart } from "./component-preview-helper.mjs";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, namedPrefix } from "./playtest.ts";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  for (const mobile of [true, false]) {
    const page = await browser.newPage({
      viewport: mobile
        ? { width: 390, height: 780 }
        : { width: 1280, height: 800 },
      deviceScaleFactor: mobile ? 1 : 0.7,
      hasTouch: mobile,
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript((prefix) => {
      localStorage["maple.world.7"] = "keep";
      localStorage[prefix + "flint"] = "prior";
      const timer = window.setInterval;
      window.setInterval = (fn, ms, ...args) => {
        if (ms === 50) {
          window.advance = fn;
          return 0;
        }
        return timer(fn, ms, ...args);
      };
    }, namedPrefix);
    const step = (n) =>
      page.evaluate(
        ([ticks, key]) => {
          for (let i = 0; i < ticks; i++) window.advance();
          window.dispatchEvent(new Event("pagehide"));
          return JSON.parse(localStorage[key]).world.players[0];
        },
        [n, activeKey],
      );
    const op = (id) => page.locator(`[data-op="${id}"]:visible`).first();
    const press = (loc) => (mobile ? loc.tap() : loc.click());
    const click = (id) => press(op(id));
    const shot = (name) =>
      page.screenshot({
        path: `/tmp/flint-${mobile ? "phone" : "desktop"}-${name}.png`,
      });
    const binding = async (key) => {
      await click("pickPart:cord");
      const picker = page.locator(".component-picker:visible");
      await picker.waitFor();
      assert.equal(await picker.locator("[data-choice]").count(), 3);
      await shot("picker");
      await press(picker.locator('[data-choice="' + key + '"]'));
      await picker.waitFor({ state: "hidden" });
      assert.equal(
        await page.locator(".axe-plan").getAttribute("data-axe-cord"),
        key,
      );
    };
    await page.goto(
      "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=flint-axe",
    );
    await page.locator("#playtest-bar").waitFor();
    await step(1);
    await click("inventory");
    await op("openAxe").waitFor();
    await shot("catalog");
    await click("openAxe");
    await op("makeComponent:flake:1").waitFor();
    if (mobile) {
      assert.equal(await page.locator(".pack-scroll").isVisible(), false);
      await click("toggleCraftPack");
      await page
        .locator(".pack-pane .part-match[data-item=flintStone]")
        .waitFor();
      await click("toggleCraftPack");
    }
    await click("axeBack");
    await click("openAxe");
    await shot("recipe");
    const plan = page.locator(".axe-plan");
    assert.equal(await plan.locator(".part-arrow-button").count(), 1);
    assert.equal(await plan.locator("[data-choice]").count(), 0);
    await click("axeSlot:cord");
    assert.equal(await page.locator(".component-picker").count(), 0);
    const original = await plan.getAttribute("data-axe-cord");
    assert.equal(original, "binding");
    await click("pickPart:cord");
    const picker = page.locator(".component-picker[open]");
    const plantOption = picker.locator('[data-choice="plantCord"]');
    assert.match(await plantOption.innerText(), /Craftable/);
    assert.match(
      await picker.locator('[data-choice="binding"]').innerText(),
      /1 ready/,
    );
    if (!mobile) {
      await plantOption.hover();
      const preview = await page
        .locator('[data-piece="cord"] img')
        .evaluate((el) => getComputedStyle(el).content);
      assert.match(preview, /lash-plant/);
      await page.keyboard.press("Escape");
    } else await picker.locator("[data-close]").tap();
    await picker.waitFor({ state: "hidden" });
    assert.equal(await plan.getAttribute("data-axe-cord"), original);
    await click("axeSlot:head");
    let firstBox;
    for (const [key, ticks] of [
      ["flake", 40],
      ["axeHead", 60],
      ["sinewCord", 60],
    ]) {
      if (key === "sinewCord") {
        await click("axeSlot:cord");
        await binding("sinewCord");
      }
      const start = "makeComponent:" + key + ":1";
      const resume = "holdComponent:" + key;
      await op(start).scrollIntoViewIfNeeded();
      const box = await op(start).boundingBox();
      firstBox ??= box;
      assert.deepEqual(box, firstBox, key + " next component");
      const release = await beginPart(page, start, mobile);
      await step(8);
      assert.ok(await op("pickPart:cord").isDisabled());
      await shot("holding-" + key);
      assert.deepEqual(
        await op(resume).boundingBox(),
        box,
        key + " while held",
      );
      await release();
      assert.equal((await step(10)).craft.elapsed, 8);
      assert.deepEqual(
        await op(resume).boundingBox(),
        box,
        key + " after release",
      );
      // Resume at the original coordinates without re-aiming the pointer.
      const finish = mobile
        ? await beginPart(page, resume, true)
        : () => page.mouse.up();
      if (!mobile) await page.mouse.down();
      const player = await step(ticks - 8);
      await finish();
      assert.equal(player[key], 1, key);
    }
    const img = () =>
      page.locator(".axe-plan .assembled-axe").getAttribute("src");
    await binding("plantCord");
    const plant = await img();
    await binding("sinewCord");
    const sinew = await img();
    assert.notEqual(plant, sinew);
    await page
      .locator(".axe-plan .tool-action")
      .getByText(/Durability 130/)
      .waitFor();
    await shot("assembly");
    const assemble = "craftTool:axe";
    await op(assemble).scrollIntoViewIfNeeded();
    const box = await op(assemble).boundingBox();
    const stop = await beginPart(page, assemble, mobile);
    assert.equal((await step(17)).craft.elapsed, 17);
    const resume = "holdComponent:axe";
    assert.deepEqual(await op(resume).boundingBox(), box);
    await shot("assembling");
    await stop();
    assert.equal((await step(15)).craft.elapsed, 17);
    assert.deepEqual(await op(resume).boundingBox(), box);
    const finish = mobile
      ? await beginPart(page, resume, true)
      : () => page.mouse.up();
    if (!mobile) await page.mouse.down();
    const p = await step(43);
    await finish();
    assert.equal(
      p.bag.find((s) => s?.id === "axe").tool.parts.cord.id,
      "sinewCord",
    );
    if (!(await op("bags").count())) await click("inventory");
    await click("bags");
    const axe = page.locator('.cell[data-item="axe"]').first();
    assert.equal(await axe.locator("img").getAttribute("src"), sinew);
    await press(axe);
    await click("repairSlot:cord");
    await click("pickPart:cord");
    await press(page.locator('[data-choice="binding"]'));
    await shot("inspect");
    const fit=await beginPart(page,"holdService:binding",mobile); await step(40); await fit();
    const upgraded = await step(1);
    assert.equal(upgraded.bag.find((s) => s?.id === "axe").tool.hp, 140);
    await click("askParts");
    await click("keepParts");
    await click("askParts");
    await click("axeService:disassemble");
    const disassembled = await step(1);
    assert.equal(disassembled.axeHead, 1);
    assert.equal(disassembled.wood, 4);
    assert.equal(disassembled.binding, 0);
    assert.ok(!disassembled.bag.some((s) => s?.id === "axe"));
    assert.deepEqual(
      await page.evaluate(
        (prefix) => [
          localStorage["maple.world.7"],
          localStorage[prefix + "flint"],
        ],
        namedPrefix,
      ),
      ["keep", "prior"],
    );
    // A spear preference must not overwrite the axe, even after reload.
    const openTool = async (tool) => {
      await page.locator("#playtest-bar").waitFor();
      await step(1);
      await page.keyboard.press("x");
      await click(tool === "axe" ? "openAxe" : "openTool:" + tool);
    };
    await page.reload();
    await openTool("spear");
    assert.equal(await plan.getAttribute("data-axe-cord"), "plantCord");
    await binding("binding");
    await page.reload();
    await openTool("axe");
    assert.equal(await plan.getAttribute("data-axe-cord"), "sinewCord");
    await click("axeBack");
    await click("openTool:spear");
    assert.equal(await plan.getAttribute("data-axe-cord"), "binding");
    await shot("spear");
    assert.deepEqual(errors, []);
    await page.close();
    console.log(
      mobile ? "Phone" : "Desktop",
      "component crafts, previews, assembly, rebinding and disassembly passed",
    );
  }
} finally {
  await browser.close();
}
