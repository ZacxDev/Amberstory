import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, namedPrefix } from "./playtest.ts";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({
  viewport: { width: 1180, height: 820 },
  hasTouch: true,
});
page.setDefaultTimeout(40000);
const errors = [];
page.on("pageerror", (e) => {
  console.error(e.message);
  errors.push(e.message);
});
await page.addInitScript((prefix) => {
  localStorage["maple.world.7"] ??= "keep";
  localStorage[prefix + "sample"] ??= "unchanged";
}, namedPrefix);
const find = (s) => page.locator(s);
const press = (k) => page.keyboard.press(k);
const saved = () =>
  page.evaluate((k) => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage[k]).world.players[0];
  }, activeKey);
const load = () => find("#playtest-bar").waitFor();
const close = async () => {
  for (let i = 0; i < 3 && (await find("dialog[open]").count()); i++)
    await press("Escape");
  await find("dialog[open]").waitFor({ state: "hidden" });
};
const prefs = async () => {
  await press("o");
  await find("dialog[open] [data-op=controls]").click();
  await find("[data-bind-tab=keyboard]").click();
};
try {
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=explore",
  );
  await load();
  const jump = find("#moves [data-op=jump]");
  assert.equal(await find("#moves [data-secondary]:visible").count(), 3);
  assert.equal(await jump.locator("small").innerText(), "Space");
  await page.screenshot({ path: "/tmp/secondary-desk.jpg" });
  await press("Space");
  assert.ok((await saved()).motion.jumpReady > 0);
  await find("#moves [data-op=toggleWeapon]").click({ button: "right" });
  await find("[data-bind-action=toggleWeapon][aria-pressed=true]").waitFor();
  await press("z");
  if (await find('[data-binding="swap"]').count()) await find('[data-binding="swap"]').click();
  assert.equal(
    await find(
      "[data-bind-action=toggleWeapon][data-bind-slot=primary]",
    ).innerText(),
    "Z",
  );
  await find("[data-bind-search]").fill("Jump");
  assert.equal(await find("[data-bind-action=jump]:visible").count(), 2);
  await find("[data-bind-group]").selectOption("Combat");
  await find("[data-empty]").waitFor();
  await find("[data-bind-search]").fill("");
  await find("[data-tile=roll]").dragTo(find("[data-lane=hidden]"));
  await find("[data-lane=hidden] [data-tile=roll]").waitFor();
  await find("[data-tile=toggleWeapon]").dragTo(find("[data-tile=jump]"));
  assert.equal(await find("[data-lane=visible] [data-tile]").first().getAttribute("data-tile"),"toggleWeapon");
  await close();
  await page.reload();
  await load();
  assert.equal(await find("#moves [data-secondary]:visible").count(), 2);
  assert.equal(
    await find("#moves [data-op=toggleWeapon] small").innerText(),
    "Z",
  );
  await page.setViewportSize({ width: 375, height: 800 });
  await page.screenshot({ path: "/tmp/secondary-phone.jpg" });
  await prefs();
  await find("[data-reset-actions]").click();
  await find("[data-binding=classic]").click();
  assert.equal(
    await find("[data-bind-action=jump][data-bind-slot=primary]").innerText(),
    "J",
  );
  await find("[data-binding=reset]").click();
  await page.screenshot({ path: "/tmp/secondary-prefs.jpg" });
  await find("[data-bind-tab=touch]").click();
  await find("[data-touch=enabled]").check();
  const a=await find("[data-tile=guard]").boundingBox(), b=await find("[data-tile=use]").boundingBox();
  const cdp=await page.context().newCDPSession(page);
  for (const [type,box] of [["touchStart",a],["touchMove",b],["touchEnd",null]])
    await cdp.send("Input.dispatchTouchEvent",{type,touchPoints:box?[{x:box.x+18,y:box.y+18}]:[]});
  await page.waitForFunction(()=>document.querySelector("[data-lane=visible] [data-tile]")?.dataset.tile==="guard");
  await close();
  assert.equal(await find("#moves [data-secondary]:visible").count(), 0);
  assert.equal(await find("#touch-pad [data-secondary]:visible").count(), 3);
  await find("[data-touch-action=toggleWeapon]").tap();
  await page.screenshot({ path: "/tmp/secondary-touch.jpg" });
  assert.equal((await saved()).weaponMode, "ranged");
  assert.deepEqual(errors, []);
  assert.deepEqual(
    await page.evaluate(
      (k) => [localStorage["maple.world.7"], localStorage[k + "sample"]],
      namedPrefix,
    ),
    ["keep", "unchanged"],
  );
  console.log(
    "Secondary actions, right-click rebind, search and filtering, reset, Classic, touch cluster and persistence passed",
  );
} catch (e) {
  await page.screenshot({ path: "/tmp/secondary-fail.jpg" });
  throw e;
} finally {
  await browser.close();
}
