// PORT=5174 node --import tsx sinew-preview.mjs
import { beginPart,holdPart } from "./component-preview-helper.mjs";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, preset, encodeRun } from "./playtest.ts";
import { site } from "./world.ts";
import { attack } from "./wildlife.ts";
import { dryTicks } from "./tanning.ts";
import assert from "node:assert/strict";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  for (const mobile of [false, true]) {
    const page = await browser.newPage({
      hasTouch: mobile,
      viewport: mobile
        ? { width: 390, height: 780 }
        : { width: 1280, height: 800 },
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const run = preset("build"),
      w = run.world,
      p = w.players[0];
    const b = w.boars.find((a) => a.zone === p.zone);
    Object.assign(b, { x: -80, y: 70, hp: 1 });
    Object.assign(p, { x: 0, y: 70, cool: 0 });
    p.buildings.push({ ...site("rack", 70, 25), uid: p.nextSite++ });
    attack(w, p, b);
    assert.equal(b.hp, 0);
    await page.addInitScript(
      ([key, data]) => {
        if (!localStorage[key]) localStorage[key] = data;
        const orig = window.setInterval;
        window.setInterval = (fn, ms, ...args) => {
          if (ms !== 50) return orig(fn, ms, ...args);
          window.step = fn;
          return 0;
        };
      },
      [activeKey, encodeRun(run)],
    );
    const step = (n) =>
      page.evaluate(
        ([n, key]) => {
          for (let i = 0; i < n; i++) window.step();
          window.dispatchEvent(new Event("pagehide"));
          return JSON.parse(localStorage[key]).world.players[0];
        },
        [n, activeKey],
      );
    const btn = (name) => page.getByRole("button", { name, exact: true });
    const press = (locator) => (mobile ? locator.tap() : locator.click());
    const op = (id) => page.locator(`[data-op="${id}"]:visible`).first();
    const shot = (name) =>
      page.screenshot({
        path: `/tmp/sinew-${mobile ? "mobile" : "desktop"}-${name}.png`,
      });
    await page.goto(
      "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest",
    );
    await page.locator("#playtest-bar").waitFor();
    await step(20);
    await page.locator("#places").getByRole("button",{name:"Harvest boar",exact:true}).waitFor();
    await shot("harvest");
    await press(page.locator("#places").getByRole("button",{name:"Harvest boar",exact:true}));
    await step(12);
    const panel = page.locator(".harvest-panel");
    await panel.waitFor();
    const id = await panel.getAttribute("data-drop");
    const select = k => "processCarcass:"+k+":"+id;
    const hold = op(select("hide"));
    const before = await hold.boundingBox();
    const release = await beginPart(page, select("hide"), mobile);
    await step(13);
    await shot("field-dressing");
    await release();
    await step(20);
    const hideProgress = panel.locator('[data-portion="hide"] progress');
    assert.equal(await hideProgress.evaluate(n=>n.value),13);
    assert.deepEqual(await hold.boundingBox(),before);
    await holdPart(page,select("hide"),()=>step(71),mobile);
    assert.ok(await hold.isDisabled());
    await holdPart(page,select("rawSinew"),()=>step(56),mobile);
    const after = await step(1);
    assert.deepEqual([after.rawSinew, after.hide], [1, 2]);
    await shot("remaining");
    await holdPart(page,select("rawMeat"),()=>step(84),mobile);
    await holdPart(page,select("bone"),()=>step(56),mobile);
    await panel.waitFor({state:"hidden"});
    assert.ok((await step(1)).rawMeat>=2);
    await press(btn("Open rack"));
    await step(18);
    const sinew = page.locator('.pack-pane .cell[data-item="rawSinew"]').first();
    await sinew.waitFor();
    await shot("rack");
    if (mobile) {
      await sinew.tap();
      await page.locator("[data-rack]").tap();
    } else await sinew.click({modifiers:["Shift"]});
    const drying = await step(1);
    assert.equal(drying.rawSinew, 0);
    await page.locator(".tanning-tray progress").waitFor();
    await shot("drying");
    await page.reload();
    await page.locator("#playtest-bar").waitFor();
    for (let n = 0; n < dryTicks; n += 100) await step(100);
    await press(btn("Collect dried sinew"));
    await step(10);
    await press(op("collectSinew"));
    const done = await step(1);
    assert.deepEqual([done.driedSinew, done.hide, done.leather], [1, 2, 0]);
    assert.deepEqual(errors, []);
    await page.close();
    console.log(
      mobile ? "Phone" : "Desktop",
      "harvest, drying, reload and collection passed.",
    );
  }
} finally {
  await browser.close();
}
