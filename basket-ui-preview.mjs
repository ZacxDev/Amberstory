import { beginPart, holdPart } from "./component-preview-helper.mjs";
// PORT=5174 node --import tsx basket-ui-preview.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, preset } from "./playtest.ts";
import { ensureResidents } from "./residents.ts";
import { site } from "./world.ts";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const url = "http://127.0.0.1:" + (process.env.PORT || 5173) + "/";
const errors = [];
async function profile() {
  const page = await browser.newPage({
    viewport: { width: 1360, height: 800 },
  });
  page.setDefaultTimeout(60000);
  page.on("pageerror", (error) => errors.push(error.message));
  return page;
}
const page = await profile();
const button = (op, view = page) =>
  view.locator('[data-op="' + op + '"]:visible').first();
const read = () =>
  page.evaluate((key) => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage[key]).world.players[0];
  }, activeKey);
const capture = async (name) => {
  await page.screenshot({ path: "/tmp/fern-basket-" + name + ".png" });
  assert.ok(
    await page
      .locator("dialog[open]")
      .evaluate((d) => d.scrollWidth <= d.clientWidth + 1),
    name + " fits width",
  );
};
try {
  await page.goto(url + "?playtest=weaving");
  await page.locator("footer [data-op=town]").click();
  const initial = await read();
  const fern = initial.residents.find((r) => r.name === "Fern");
  assert.equal(fern.job, "food");
  const recipe = button("basketRecipe:" + fern.id);
  const give = button("giveBasketTab");
  const open = () => button("findResident:" + fern.id).click();
  await open();
  await recipe.locator('img[src="/art/basket.webp"]').waitFor();
  await recipe.locator(".basket-warning svg").waitFor();
  assert.doesNotMatch(
    await page.locator(".person-sheet").innerText(),
    /No gathering basket/i,
  );
  assert.equal(await give.count(), 0);
  await capture("activities");
  await recipe.focus();
  await page.keyboard.press("Enter");
  await button("craftBasket").waitFor();
  await button("close").click();

  await page.locator("footer [data-op=town]").click();
  await open();
  await button("residentTab:equipment").click();
  await page.locator('[data-kit-slot="tool"] .basket-warning').waitFor();
  assert.equal(await page.locator(".basket-action").count(), 1);
  await capture("equipment");
  await recipe.click();
  const craft = button("craftBasket");
  await craft.waitFor();
  assert.ok(await craft.isEnabled());
  await capture("recipe");
  await holdPart(page,"craftBasket",()=>page.waitForFunction(key=>{window.dispatchEvent(new Event("pagehide"));return JSON.parse(localStorage[key]).world.players[0].buildings.some(b=>b.finished?.some(s=>s?.id==="basket"));},activeKey,{polling:160,timeout:70000}));
  await button("close").click();
  const crafted = await read();
  assert.equal(crafted.reed, 0);
  assert.equal(crafted.fern, 0);
  assert.equal(crafted.basket, 0);
  assert.ok("basketCraft" in crafted.questHistory);
  await page.setViewportSize({ width: 375, height: 740 });
  await page.locator(".craft-status.done").click();
  const ready = page.locator("[data-side=other][data-item=basket]");
  await ready.waitFor();
  await capture("collect-mobile");
  await ready.click({ modifiers: ["Shift"] });
  assert.equal((await read()).basket, 1);
  await button("close").click();
  await page.locator("footer [data-op=town]").click();
  await open();
  await button("residentTab:inventory").click();
  const giveFromPack = async (view) => {
    const walk = button("walkToResident", view);
    if (await walk.count()) await walk.click();
    const basket = view.locator("[data-side=pack][data-item=basket]");
    await basket.waitFor();
    if (view === page) await capture("give-mobile");
    await basket.click({ modifiers: ["Shift"] });
    await view.locator(".issued").waitFor();
  };
  await giveFromPack(page);
  const after = await read();
  assert.equal(after.basket, 0);
  assert.ok("basketGift" in after.questHistory);
  const actual = after.residents.find((r) => r.id === fern.id);
  assert.equal(actual.kit.tool.id, "basket");
  assert.equal(actual.kitLocks.tool, true);
  assert.equal(await recipe.count(), 0);
  assert.equal(await give.count(), 0);

  // A second forager has a distinct ID and starts with a worn-out, pinned basket.
  const second = await profile();
  const w = preset("weaving").world,
    p = w.players[0];
  p.buildings.push({ ...site("tent", 180, -110), uid: p.nextSite++ });
  p.workers = 2;
  ensureResidents(p);
  const [first, other] = p.residents;
  other.job = "food";
  other.kit.tool = {
    id: "basket",
    uid: "k-0-" + p.armorySerial++,
    hp: 0,
    locked: false,
  };
  other.kitLocks.tool = true;
  p.questHistory.basketGift = w.t;
  p.questHistory.basketCraft = w.t;
  p.basket = 1;
  await second.addInitScript(
    (w) => (localStorage["maple.world.7"] = JSON.stringify(w)),
    w,
  );
  await second.goto(url);
  await second.locator("footer [data-op=town]").click();
  await button("findResident:" + other.id, second).click();
  await button("giveBasketTab", second).click();
  await giveFromPack(second);
  const recipients = await second.evaluate(() => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage["maple.world.7"]).players[0].residents;
  });
  assert.ok(!recipients.find((r) => r.id === first.id).kit.tool);
  assert.ok(recipients.find((r) => r.id === other.id).kit.tool.hp > 0);
  assert.deepEqual(errors, []);
  console.log(
    "Basket warning, Activities and Equipment shortcuts, weaving, phone gift and explicit second-forager replacement passed.",
  );
} catch (error) {
  await page.screenshot({ path: "/tmp/fern-basket-error.png" });
  console.error((await page.locator("body").innerText()).slice(-900));
  throw error;
} finally {
  await browser.close();
}
